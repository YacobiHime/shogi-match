import { describe, expect, it } from 'vitest';
import {
  advanceTurningPoints,
  classifyMoveQuality,
  createTurningPointState,
  TESUJI_PRAISE,
  getMovePraise,
  materialGain,
  movePraiseNeedsMateThreatCheck,
  rewindTurningPointState,
} from './move-praise.mjs';
import { coachExpressionForText, coachPlainText, coachTextSegments } from './coach-expression.mjs';
import { coachAdvicePriority } from './coach-advice-scheduler.mjs';
import { formatSpokenMove } from './match-assists.mjs';
import { TESUJI_NAMES } from './move-tesuji.mjs';

const cp = (value) => ({ type: 'cp', value });

describe('classifyMoveQuality', () => {
  // 指した手だけが勝ちにつながる(+900)。次善手では互角(0)。
  const deep = [
    { rank: 1, move: '5c5d', score: cp(900) },
    { rank: 2, move: '7g7f', score: cp(0) },
  ];

  it('浅い読みでも最善なら好手', () => {
    const quality = classifyMoveQuality({
      move: '5c5d',
      deepCandidates: deep,
      shallowCandidates: [{ rank: 1, move: '5c5d', score: cp(700) }],
    });
    expect(quality).toMatchObject({ kind: 'good', gap: 900 });
  });

  it('浅い読みで見落とす最善手は神の一手', () => {
    expect(classifyMoveQuality({
      move: '5c5d',
      deepCandidates: deep,
      shallowCandidates: [
        { rank: 1, move: '7g7f', score: cp(300) },
        { rank: 2, move: '2g2f', score: cp(250) },
      ],
    })?.kind).toBe('god');
    expect(classifyMoveQuality({
      move: '5c5d',
      deepCandidates: deep,
      shallowCandidates: [
        { rank: 1, move: '7g7f', score: cp(300) },
        { rank: 2, move: '5c5d', score: cp(-50) },
      ],
    })?.kind).toBe('god');
  });

  it('人の予測を使えるときは、強い人がまず選ばない最善手だけが神の一手。強い人でもあまり選ばない手は「見つけにくい最善手」、多くが選ぶ手は好手', () => {
    const base = { move: '5c5d', deepCandidates: deep, shallowCandidates: [{ rank: 1, move: '7g7f', score: cp(300) }] };
    const god = { probability: 0.0004, gain: 30, unseen: true };
    expect(classifyMoveQuality({ ...base, human: { god, chance: 0.0004, score: cp(900) } })).toMatchObject({ kind: 'god', probability: 0.0004, score: cp(900) });
    expect(classifyMoveQuality({ ...base, human: { god: null, chance: 0.1 } })?.kind).toBe('hard');
    expect(classifyMoveQuality({ ...base, human: { god: null, chance: 0.9 } })?.kind).toBe('good');
    // 予測が間に合わなかった手は、名前を甘くしない。
    expect(classifyMoveQuality({ ...base, human: { god: null } })?.kind).toBe('good');
    // 前の判定では神の一手にならない手(勝っている局面の▲5二銀など)も、予測で決められる。
    expect(classifyMoveQuality({ move: '5c5d', human: { god } })?.kind).toBe('god');
  });

  it('駒を取る・逃げるといった当たり前の手は、浅い読みで見落としても神の一手にしない', () => {
    expect(classifyMoveQuality({
      move: '5c5d',
      deepCandidates: deep,
      shallowCandidates: [{ rank: 1, move: '7g7f', score: cp(300) }],
      obvious: true,
    })?.kind).toBe('good');
  });

  it('勝敗に関わらない序盤の差では、神の一手にしない', () => {
    expect(classifyMoveQuality({
      move: '5c5d',
      deepCandidates: [
        { rank: 1, move: '5c5d', score: cp(300) },
        { rank: 2, move: '7g7f', score: cp(-100) },
      ],
      shallowCandidates: [{ rank: 1, move: '7g7f', score: cp(300) }],
    })?.kind).toBe('good');
  });

  it('浅い読みとの差が小さければ好手に留める', () => {
    expect(classifyMoveQuality({
      move: '5c5d',
      deepCandidates: deep,
      shallowCandidates: [
        { rank: 1, move: '7g7f', score: cp(300) },
        { rank: 2, move: '5c5d', score: cp(250) },
      ],
    })?.kind).toBe('good');
  });

  it('最善手でない手や次善手との差が小さい手は褒めない', () => {
    expect(classifyMoveQuality({ move: '7g7f', deepCandidates: deep })).toBeNull();
    expect(classifyMoveQuality({
      move: '5c5d',
      deepCandidates: [deep[0], { rank: 2, move: '7g7f', score: cp(600) }],
    })).toBeNull();
    expect(classifyMoveQuality({ move: '5c5d', deepCandidates: [deep[0]] })).toBeNull();
  });
});

describe('materialGain', () => {
  it('取られていない駒の取得は駒の価値だけ得をする', () => {
    expect(materialGain({ capturedPieceType: 'bishop', moverPieceType: 'pawn' })).toBe(8);
  });

  it('直前に取られた駒と、取り返される駒を差し引く', () => {
    expect(materialGain({
      capturedPieceType: 'silver', moverPieceType: 'pawn', opponentPreviousCapture: 'silver',
    })).toBe(0);
    expect(materialGain({
      capturedPieceType: 'silver', moverPieceType: 'pawn', destinationAttacked: true,
    })).toBe(4);
    expect(materialGain({
      capturedPieceType: 'pawn', moverPieceType: 'rook', destinationAttacked: true,
    })).toBeLessThan(0);
    expect(materialGain({})).toBe(0);
  });
});

describe('advanceTurningPoints', () => {
  function play(values) {
    let state = createTurningPointState();
    const advices = [];
    values.forEach((value, index) => {
      const ply = (index + 1) * 2;
      const result = advanceTurningPoints(state, {
        ply,
        afterScore: cp(value),
        beforeScore: cp(index ? values[index - 1] : value),
      });
      state = result.state;
      advices.push(result.advice?.key ?? null);
    });
    return { state, advices };
  }

  it('劣勢から優勢へ変わったら逆転を1回だけ伝える', () => {
    const { advices } = play([-700, -600, 400, 500]);
    expect(advices).toEqual([null, null, 'praise-reversal', null]);
  });

  it('大差から縮まったら伝え、同じ底からは繰り返さない', () => {
    const { advices } = play([-1500, -1400, -800, -700]);
    expect(advices).toEqual([null, null, 'praise-narrowing', null]);
  });

  it('苦しい局面で評価を落とさず指し続けたら粘りを褒める', () => {
    const { advices } = play([-1000, -1000, -1000, -1000]);
    expect(advices).toEqual([null, null, 'praise-endurance', null]);
  });

  it('待ったで取り消した手の評価を忘れる', () => {
    const { state } = play([-700, -600, 400]);
    expect(rewindTurningPointState(state, 4).entries.map(({ ply }) => ply)).toEqual([2, 4]);
  });
});

describe('getMovePraise', () => {
  const base = { level: 'detailed', beforeScore: cp(300), afterScore: cp(280) };

  it('手筋の名前でほめる(両取り・王手の形はいつも、ほかは好手か駒得のとき)', () => {
    expect(getMovePraise({ ...base, tesuji: ['knight-fork'] })).toEqual({ key: 'praise-tesuji-knight-fork', text: 'ふんどしの桂だ！ 鮮やかな両取りだよ！' });
    expect(getMovePraise({ ...base, tesuji: ['tapping-pawn'] })).toBeNull();
    expect(getMovePraise({ ...base, tesuji: ['tapping-pawn'], quality: { kind: 'good', score: cp(300), gap: 400 } })?.key).toBe('praise-tesuji-tapping-pawn');
    expect(getMovePraise({ ...base, tesuji: ['gold-bottom-pawn'], materialGain: 3 })?.key).toBe('praise-tesuji-gold-bottom-pawn');
    // 損をする手は、手筋の形でもほめない。神の一手と詰めろの受けは、手筋より先。
    expect(getMovePraise({ ...base, afterScore: cp(-200), tesuji: ['knight-fork'] })).toBeNull();
    expect(getMovePraise({ ...base, tesuji: ['knight-fork'], quality: { kind: 'god', score: cp(900), gap: 800 } })?.key).toBe('praise-god-move');
    expect(getMovePraise({ ...base, tesuji: ['knight-fork'], defendedMateThreat: true })?.key).toBe('praise-mate-defense');
    expect(getMovePraise({ ...base, tesuji: ['knight-fork'], gaveMateThreat: true })?.key).toBe('praise-tesuji-knight-fork');
  });

  it('見分けるすべての手筋に、ほめる一言がある', () => {
    for (const id of Object.keys(TESUJI_NAMES)) {
      expect(TESUJI_PRAISE[id], id).toMatch(new RegExp(`^${TESUJI_NAMES[id]}(?:|だ|だよ|だね)！ `));
    }
  });

  it('人の予測で決めた神の一手は、どれくらい珍しいかを言う。勝っている局面で評価値が下がっても取り消さない', () => {
    const praise = getMovePraise({ level: 'detailed', beforeScore: cp(4000), afterScore: cp(2500), quality: { kind: 'god', score: cp(2500), gap: 20, ugly: ['sacrifice'], probability: 0.0004, unseen: true } });
    expect(praise.key).toBe('praise-god-move');
    expect(coachPlainText(praise.text)).toMatch(/強い人.*選.*1000人に1人もいない手.*正に神の一手だよ！$/);
    expect(praise.evalText).toBe('+2500');
    expect(coachExpressionForText(praise.text)).toBe('neutral');
  });
  it('見つけにくい最善手は、神の一手と言わずにほめる', () => {
    const praise = getMovePraise({ level: 'detailed', beforeScore: cp(900), afterScore: cp(900), quality: { kind: 'hard', score: cp(900), gap: 40 } });
    expect(praise.key).toBe('praise-hard-move');
    expect(praise.text).toContain('最善手');
    expect(praise.text).not.toContain('神の一手');
    expect(coachExpressionForText(praise.text)).toBe('neutral');
  });
  it('神の一手は評価値とルビ付きで伝える', () => {
    const praise = getMovePraise({ ...base, quality: { kind: 'god', score: cp(1234), gap: 800 } });
    expect(praise).toEqual({ key: 'praise-god-move', text: '評価値+1234、｜正《まさ》に神の一手だよ！', lead: '', evalText: '+1234' });
    expect(coachPlainText(praise.text)).toBe('評価値+1234、正に神の一手だよ！');
  });

  it('要望どおりの台詞を優先度順に返す', () => {
    expect(getMovePraise({ ...base, quality: { kind: 'good', score: cp(300), gap: 400 } })?.text)
      .toBe('ナイス好手！ 調子いいね！');
    expect(getMovePraise({ ...base, gaveMateThreat: true })?.text)
      .toBe('詰めろをかけたよ！ すごくいい手！');
    expect(getMovePraise({ ...base, defendedMateThreat: true, gaveMateThreat: true })?.text)
      .toBe('相手の詰めろを受け切ったね！ これで一安心だよ！');
    expect(getMovePraise({ ...base, materialGain: 5 })?.text).toBe('駒得ザクザクだよ～♪');
    expect(getMovePraise({
      ...base,
      materialGain: 5,
      turningAdvice: { key: 'praise-reversal', text: '逆転だよ！ この勢いで！' },
    })?.key).toBe('praise-reversal');
  });

  it('評価を大きく落とした手は褒めない', () => {
    expect(getMovePraise({
      ...base,
      afterScore: cp(-100),
      quality: { kind: 'good', score: cp(300), gap: 400 },
      materialGain: 5,
    })).toBeNull();
  });

  it('かち込みは好手系より後、粘りより前', () => {
    const fallback = { key: 'enter-enemy-camp', text: '敵陣へかち込みだー！' };
    const endurance = { key: 'praise-endurance', text: '苦しいけど粘り強いね！ その調子で踏ん張ろう！' };
    expect(getMovePraise({ ...base, fallback, turningAdvice: endurance })).toBe(fallback);
    expect(getMovePraise({ ...base, turningAdvice: endurance })).toBe(endurance);
  });

  it('応援のみでは形勢の転換点だけを伝える', () => {
    const turningAdvice = { key: 'praise-narrowing', text: 'ぐっと縮まったよ！ まだいける！' };
    expect(getMovePraise({ ...base, level: 'encourage', materialGain: 5 })).toBeNull();
    expect(getMovePraise({ ...base, level: 'encourage', turningAdvice })).toBe(turningAdvice);
    expect(getMovePraise({ ...base, level: 'off', turningAdvice })).toBeNull();
  });
});

describe('movePraiseNeedsMateThreatCheck', () => {
  const base = {
    level: 'detailed', historyLength: 20, beforeScore: cp(300), afterScore: cp(280),
  };

  it('詰めろが次の優先候補になる健全な20手目以降だけ判定する', () => {
    expect(movePraiseNeedsMateThreatCheck(base)).toBe(true);
    expect(movePraiseNeedsMateThreatCheck({ ...base, historyLength: 19 })).toBe(false);
    expect(movePraiseNeedsMateThreatCheck({ ...base, level: 'encourage' })).toBe(false);
    expect(movePraiseNeedsMateThreatCheck({ ...base, afterScore: cp(0) })).toBe(false);
  });

  it('神の一手・逆転・詰めろ受けが優先される場合は判定しない', () => {
    expect(movePraiseNeedsMateThreatCheck({
      ...base, quality: { kind: 'god', score: cp(1200), gap: 800 },
    })).toBe(false);
    expect(movePraiseNeedsMateThreatCheck({
      ...base, turningAdvice: { key: 'praise-reversal', text: '逆転！' },
    })).toBe(false);
    expect(movePraiseNeedsMateThreatCheck({ ...base, defendedMateThreat: true })).toBe(false);
  });
});

describe('褒め言葉の表示', () => {
  it('ルビ指定を区切る', () => {
    expect(coachTextSegments('評価値+1、｜正《まさ》に神の一手だよ！')).toEqual([
      { text: '評価値+1、' },
      { text: '正', ruby: 'まさ' },
      { text: 'に神の一手だよ！' },
    ]);
    expect(coachTextSegments('ふつうの台詞')).toEqual([{ text: 'ふつうの台詞' }]);
  });

  it('「苦しい」「詰めろ」を含む褒め言葉でも心配顔にしない', () => {
    expect(coachExpressionForText('苦しいけど粘り強いね！ その調子で踏ん張ろう！')).toBe('neutral');
    expect(coachExpressionForText('詰めろをかけたよ！ すごくいい手！')).toBe('neutral');
    expect(coachExpressionForText('相手の詰めろを受け切ったね！ これで一安心だよ！')).toBe('neutral');
    expect(coachExpressionForText('詰めろだね。受けないと負けちゃう…')).toBe('worried');
    expect(coachExpressionForText('自玉が詰めろだよ！ まずはしっかり受けよう！')).toBe('worried');
    expect(coachExpressionForText('相手の銀が飛車を狙ってるよ！ 安全な升へ逃がそう！')).toBe('worried');
    expect(coachExpressionForText('読みが深い相手だよ！ 焦らずじっくり戦おう！')).toBe('neutral');
  });

  it('褒め言葉は通常助言に上書きされない優先度を持つ', () => {
    expect(coachAdvicePriority({ key: 'praise-good-move' }))
      .toBeGreaterThan(coachAdvicePriority({ key: 'middle-good' }));
    expect(coachAdvicePriority({ key: 'praise-good-move' }))
      .toBeLessThan(coachAdvicePriority({ key: 'move-blunder-1' }));
  });

  it('閃きの最善手は駒名を略さず読み上げる', () => {
    const sfen = 'lnsgkgsnl/1r5b1/pppppp1pp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
    expect(formatSpokenMove('2h2c+', sfen)).toBe('2三飛車成');
    expect(formatSpokenMove('2i1g', 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1'))
      .toBe('1七桂馬');
    expect(formatSpokenMove('B*5e', 'lnsgkgsnl/1r7/ppppppppp/9/9/9/PPPPPPPPP/7R1/LNSGKGSNL b B 1'))
      .toBe('5五角打');
  });
});
