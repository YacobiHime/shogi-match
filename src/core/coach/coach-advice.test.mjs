import { describe, expect, test } from 'vitest';

import {
  getCoachAdvice,
  getCandidateRiskAdvice,
  getMoveFeedback,
  isSideToMoveInCheck,
  scoreAfterOpponentMove,
  scoreFromOpponentPerspective,
  scoreForPlayer,
} from './coach-advice.mjs';
import { coachAdvicePriority } from './coach-advice-scheduler.mjs';

describe('候補手ごとの危険度助言', () => {
  test('最善手でも被詰みなら、受けが無いことを伝えて最後まで指すよう励ます', () => {
    const advice = getCandidateRiskAdvice([
      { rank: 1, score: { type: 'mate', value: -7 } },
    ]);
    expect(advice?.key).toBe('forced-mate-loss-7');
    expect(advice?.text).toContain('受けがないね');
    expect(advice?.text).toContain('最後まで指し続けよう');
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'mate', value: -6 } },
    ], { inCheck: true })?.text).toContain('一番長く逃げよう');
  });

  test('王手と厳密な詰めろを区別して警告する', () => {
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 20 } },
    ], { inCheck: true })?.text).toBe('王手がきたーっ！！');
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 20 } },
    ], { mateThreat: true })?.text).toBe('間違えると詰みだよ！ 慎重に受けよう！');
  });

  test('4～5番手で被詰みになる場合は詰みの気配を伝える', () => {
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 20 } },
      { rank: 4, score: { type: 'mate', value: -5 } },
    ])?.text).toBe('手によっては詰まされちゃうよ！ 玉のまわりに注意！');
  });

  test('上位候補に大きな評価差があれば注意を促す', () => {
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 500 } },
      { rank: 2, score: { type: 'cp', value: -250 } },
    ])?.text).toBe('ここ勝負どころだよ、気を付けて！');
  });

  test('最善手が2番目よりはっきり良ければ、「何かあるよ」の代わりに中身を言う(N1)', () => {
    const insight = { key: 'candidate-evaluation-cliff-free-capture', text: 'タダで取れる駒があるよ！ 探してみよう！' };
    const cliff = [
      { rank: 1, score: { type: 'cp', value: 500 } },
      { rank: 2, score: { type: 'cp', value: -250 } },
    ];
    expect(getCandidateRiskAdvice(cliff, { bestMoveInsight: insight, insightAllowed: true })).toBe(insight);
    // 教える助言の間隔が空いていなければ、今までの知らせにする。
    expect(getCandidateRiskAdvice(cliff, { bestMoveInsight: insight, insightAllowed: false })?.text).toBe('ここ勝負どころだよ、気を付けて！');
    const gap = [
      { rank: 1, score: { type: 'cp', value: 500 } },
      { rank: 2, score: { type: 'cp', value: 150 } },
    ];
    expect(getCandidateRiskAdvice(gap, { bestMoveInsight: insight, insightAllowed: true })).toBe(insight);
    expect(getCandidateRiskAdvice(gap, { bestMoveInsight: insight, insightAllowed: false })).toBeNull();
    // 2番目の手も良い(下位にだけ悪い手がある)ときは、種類を言わず今までの知らせ。
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 500 } },
      { rank: 2, score: { type: 'cp', value: 450 } },
      { rank: 5, score: { type: 'cp', value: -400 } },
    ], { bestMoveInsight: insight, insightAllowed: true })?.text).toBe('ここ勝負どころだよ、気を付けて！');
  });
});

describe('対局中の応援・助言', () => {
  test('CPU視点の評価値を着手後のプレイヤー視点へ反転する', () => {
    expect(scoreAfterOpponentMove({ type: 'cp', value: 320 }))
      .toEqual({ type: 'cp', value: -320 });
    expect(scoreAfterOpponentMove({ type: 'mate', value: -8 }))
      .toEqual({ type: 'mate', value: 7 });
    expect(scoreFromOpponentPerspective({ type: 'cp', value: 1235 }))
      .toEqual({ type: 'cp', value: -1235 });
  });

  test('探索時の手番とプレイヤーの先後から評価値を明示的に正規化する', () => {
    expect(scoreForPlayer({ type: 'cp', value: 900 }, 'black', 'black'))
      .toEqual({ type: 'cp', value: 900 });
    expect(scoreForPlayer({ type: 'cp', value: 900 }, 'black', 'white'))
      .toEqual({ type: 'cp', value: -900 });
    expect(scoreForPlayer({ type: 'mate', value: 7 }, 'white', 'black', 1))
      .toEqual({ type: 'mate', value: -6 });
  });

  test('序盤の有利・不利に応じて応援する', () => {
    expect(getCoachAdvice({ score: { type: 'cp', value: 300 }, moveCount: 20 })?.text)
      .toBe('最高の出だしだよ！');
    expect(getCoachAdvice({ score: { type: 'cp', value: -300 }, moveCount: 20 })?.text)
      .toContain('ここから巻き返せるよ');
  });

  test('互角の局面と81手目以降にも助言する', () => {
    expect(getCoachAdvice({ score: { type: 'cp', value: 0 }, moveCount: 20 })?.key)
      .toBe('opening-even');
    expect(getCoachAdvice({ score: { type: 'cp', value: 0 }, moveCount: 50 })?.key)
      .toBe('middle-even');
    expect(getCoachAdvice({ score: { type: 'cp', value: 0 }, moveCount: 100 })?.key)
      .toBe('endgame-even');
    expect(getCoachAdvice({ score: { type: 'cp', value: -700 }, moveCount: 100 })?.key)
      .toBe('endgame-behind');
  });

  test('詳しい助言では、詰みの読み筋が王手の連続のときだけ「N手詰め」と言う', () => {
    expect(getCoachAdvice({ level: 'detailed', score: { type: 'mate', value: 7 }, mateByChecks: true })?.text)
      .toBe('7手詰めだよ！ 決めちゃおう！');
    expect(getCoachAdvice({ level: 'detailed', score: { type: 'mate', value: 19 }, mateByChecks: false })?.text)
      .toBe('19手で勝ち切れるよ！ 王手以外から迫る形だよ！');
    expect(getCoachAdvice({ level: 'detailed', score: { type: 'mate', value: 9 } })?.text)
      .toBe('9手で詰ませられるよ！ 決めよう！');
    // 負けの詰みは、どう受けても詰まされる(詰めろではない)。
    const loss = getCoachAdvice({ level: 'detailed', score: { type: 'mate', value: -5 } });
    expect(loss?.text).toContain('受けがないね');
    expect(coachAdvicePriority(loss)).toBe(100);
  });

  test('手番側の玉に王手がかかっているかを判定する', () => {
    expect(isSideToMoveInCheck('4r4/9/9/9/9/9/9/9/4K4 b - 1')).toBe(true);
    expect(isSideToMoveInCheck('4k4/9/9/9/9/9/9/9/4K4 b - 1')).toBe(false);
  });

  test('エルモ囲いの助言は未案内のときだけ返す', () => {
    expect(getCoachAdvice({
      level: 'detailed', opponentFormations: ['エルモ囲い'], advisedTopics: [],
    })?.text).toContain('上から攻める');
    expect(getCoachAdvice({
      level: 'detailed', opponentFormations: ['エルモ囲い'], advisedTopics: ['castle-elmo'],
    })).toBeNull();
  });

  test('大差で勝っている局面の王手は、思い出王手として扱う', () => {
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 2500 } },
    ], { inCheck: true, bestMoveIsKingMove: true })).toEqual({
      key: 'king-in-check-memorial', text: '思い出王手がきたよ～！',
    });
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'mate', value: 9 } },
    ], { inCheck: true })?.text).toBe('思い出王手がきたよ～！');
    // 勝っていても大差でなければ、普通の王手として受け方を考える。
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 1500 } },
    ], { inCheck: true })?.text).toBe('王手がきたーっ！！');
    // 思い出王手も、王手の助言と同じ最優先で表示する。
    expect(coachAdvicePriority({ key: 'king-in-check-memorial' })).toBe(100);
    // 相手の狙いは評価の崖より先、作戦の提案は形勢の一言より先、相手の棋風の一言は対策の台詞と同じ。
    expect(coachAdvicePriority({ key: 'threat-capture-2b8h+' })).toBeGreaterThan(coachAdvicePriority({ key: 'candidate-evaluation-cliff' }));
    expect(coachAdvicePriority({ key: 'plan-swing-shiken' })).toBeGreaterThan(coachAdvicePriority({ key: 'middle-even' }));
    expect(coachAdvicePriority({ key: 'opponent-style-tsume' })).toBe(coachAdvicePriority({ key: 'castle-yagura' }));
  });

  test('王手で最善手が玉の移動なら逃げる助言を優先する', () => {
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: -20 } },
    ], { inCheck: true, bestMoveIsKingMove: true })?.text)
      .toBe('うーん、王手だね…ここは玉を逃がそう！');
  });

  test('最善手で狙われた飛車を救える場合だけ逃がすよう勧める', () => {
    const candidates = [{ rank: 1, score: { type: 'cp', value: 50 } }];
    expect(getCandidateRiskAdvice(candidates, {
      rookUnderThreat: true, bestMoveSavesRook: true,
    })?.text).toBe('次で飛車が取られそうだよ……先に逃がそう！');
    expect(getCandidateRiskAdvice(candidates, {
      rookUnderThreat: true, bestMoveSavesRook: false,
    })?.key).not.toBe('save-threatened-rook');
  });

  test('劣勢時の最善手が王手なら攻めて手番を握るよう勧める', () => {
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: -1500 } },
    ], { bestMoveGivesCheck: true })?.text)
      .toBe('受け切るのは大変だから、王手で手番を奪おう！');
  });

  test('評価値と最善手の性質に応じて守備・攻め継続・励ましを選ぶ', () => {
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: -100 } },
    ], { bestMoveIsDefensive: true })?.text)
      .toBe('今は攻めるより守っておくのが安心だよ！');
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 100 } },
    ], {
      mateThreatChecked: true,
      bestMoveIsAttacking: true, opponentHasCheckingMove: true, moveCount: 50,
    })?.text).toBe('詰めろじゃないから大丈夫！ 受けずに攻めていけるよ！');
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: 100 } },
    ], {
      bestMoveIsAttacking: true, opponentHasCheckingMove: true, moveCount: 50,
    })?.key).not.toBe('not-mate-threat-keep-attacking');
    expect(getCandidateRiskAdvice([
      { rank: 1, score: { type: 'cp', value: -900 } },
    ])?.text).toBe('まだまだ粘れるよ！ 踏ん張ろう！');
  });

  test('連盟美濃には横から攻める助言を返す', () => {
    const advice = getCoachAdvice({
      level: 'detailed', opponentFormations: ['連盟美濃'], advisedTopics: [],
    });
    expect(advice?.topic).toBe('castle-renmei-mino');
    expect(advice?.text).toContain('ネタ');
    expect(advice?.text).toContain('飛車を横から');
  });

  test('無敵囲いはネタの囲いとして助言する', () => {
    const advice = getCoachAdvice({
      level: 'detailed', opponentFormations: ['無敵囲い'], advisedTopics: [],
    });
    expect(advice?.topic).toBe('castle-muteki');
    expect(advice?.text).toContain('ネタ');
  });

  test('相手の戦法には適した囲いを一度だけ提案する', () => {
    const first = getCoachAdvice({
      level: 'detailed', opponentFormations: ['ノーマル四間飛車', '本美濃'],
    });
    expect(first?.topic).toBe('strategy-swinging-rook');
    expect(first?.text).toContain('舟囲い');
    const next = getCoachAdvice({
      level: 'detailed', opponentFormations: ['ノーマル四間飛車', '本美濃'],
      advisedTopics: ['strategy-swinging-rook'],
    });
    expect(next?.topic).toBe('castle-mino');
    expect(next?.text).toContain('端攻め');
  });

  test('藤井システムには居飛車穴熊を急がない助言を返す', () => {
    const advice = getCoachAdvice({
      level: 'detailed', opponentFormations: ['藤井システム'], playerFormations: [],
    });
    expect(advice?.topic).toBe('strategy-fujii-system');
    expect(advice?.text).toContain('舟囲い');
  });

  test('こちらも振り飛車なら相振り向けの囲いを提案する', () => {
    expect(getCoachAdvice({
      level: 'detailed',
      opponentFormations: ['三間飛車'],
      playerFormations: ['四間飛車'],
    })?.text).toContain('金無双');
  });

  test('横歩取りには深く囲わず中住まいを提案する', () => {
    expect(getCoachAdvice({
      level: 'detailed', opponentFormations: ['横歩取り3三角戦法'],
    })?.text).toContain('中住まい');
  });

  test('助言なしでは何も表示しない', () => {
    expect(getCoachAdvice({ level: 'off', score: { type: 'mate', value: 7 } })).toBeNull();
  });

  test('詳しい助言では大きな評価低下を悪手として指摘する', () => {
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: 100 },
      afterScore: { type: 'cp', value: -500 },
    })?.text).toBe('今の私たち、ちょっと悪手だったね…評価値変動-600だよ。');
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: 200 },
      afterScore: { type: 'cp', value: -1235 },
    })?.text).toBe('あちゃー…今の私たち、やっちゃったね。評価値変動-1435だよ。');
  });

  test('着手後もプラス評価の場合も絶対値ではなく変動量を表示する', () => {
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: 2200 },
      afterScore: { type: 'cp', value: 1000 },
    })?.text).toBe('あちゃー…今の私たち、やっちゃったね。評価値変動-1200だよ。');
  });

  test('着手直後の評価だけでは勝敗を断定せず相対的な悪化を伝える', () => {
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: -500 },
      afterScore: { type: 'mate', value: -7 },
    })).toBeNull();
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: 1000 },
      afterScore: { type: 'cp', value: -3500 },
    })?.text).toBe('あちゃー…今の私たち、やっちゃったね。評価値変動-4500だよ。');
  });

  test('不利でも評価を改善した手は悪手扱いしない', () => {
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: -4000 },
      afterScore: { type: 'cp', value: -3000 },
    })).toBeNull();
  });

  test('評価を大きく損ねない成りや敵陣への駒打ちを盛り上げる', () => {
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: 100 },
      afterScore: { type: 'cp', value: 50 },
      wasPromotion: true,
    })?.text).toBe('敵陣へかち込みだー！');
    expect(getMoveFeedback({
      level: 'detailed',
      beforeScore: { type: 'cp', value: 0 },
      afterScore: { type: 'cp', value: -900 },
      wasEnemyCampDrop: true,
    })?.key).toBe('move-mistake--900');
  });
});

describe('相手の戦法への対策助言', () => {
  const advise = (opponentFormations, playerFormations = []) => getCoachAdvice({
    level: 'detailed', opponentFormations, playerFormations, advisedTopics: [],
  });

  test('早繰り銀には相性の良い腰掛け銀を教える', () => {
    const advice = advise(['早繰り銀']);
    expect(advice?.topic).toBe('strategy-hayakuri-gin');
    expect(advice?.text).toContain('腰掛け銀');
  });

  test('角換わりの銀の三すくみを教える', () => {
    expect(advise(['棒銀'])?.text).toContain('早繰り銀が相性');
    expect(advise(['腰掛け銀'])?.text).toContain('棒銀が相性');
    expect(advise(['角換わり'])?.text).toContain('棒銀→腰掛け銀→早繰り銀→棒銀の三すくみ');
  });

  test('奇襲戦法には受け方を教える', () => {
    expect(advise(['鬼殺し'])?.text).toContain('金銀で守って');
    expect(advise(['パックマン'])?.text).toContain('確かめてから取ろう');
    expect(advise(['筋違い角'])?.text).toContain('歩を1枚');
  });

  test('プレイヤーの戦型で受け方を変える', () => {
    expect(advise(['棒銀'])?.text).toContain('飛車先を守');
    expect(advise(['棒銀'], ['四間飛車'])?.text).toContain('飛車を浮いて');
    expect(advise(['右四間飛車'], ['ノーマル四間飛車'])?.text).toContain('四間飛車のまま');
  });

  test('居飛車穴熊には振り飛車側の攻略法を教える', () => {
    expect(advise(['居飛車穴熊'], ['四間飛車'])?.text).toContain('組まれる前');
    expect(advise(['居飛車穴熊'])?.text).toContain('外側の金銀');
  });

  test('派生の戦法を一般名より優先する', () => {
    expect(advise(['四間飛車', '藤井システム'])?.topic).toBe('strategy-fujii-system');
    expect(advise(['中飛車', 'ゴキゲン中飛車'])?.topic).toBe('strategy-gokigen');
  });
});

describe('形勢に合わせた方針', () => {
  const cp = (value) => ({ type: 'cp', value });
  const advice = (value, moveCount, materialBalance) => getCoachAdvice({ level: 'detailed', score: cp(value), moveCount, materialBalance });
  test('中盤は、勝っていて駒得なら単純に、負けていて駒損なら複雑に', () => {
    expect(advice(500, 50, 400)).toEqual({ key: 'middle-ahead-up', text: '駒得してるよ！ 駒を交換して局面をさっぱりさせよう！' });
    expect(advice(500, 50, -400)?.key).toBe('middle-ahead-down');
    expect(advice(-500, 50, -400)?.text).toBe('駒損してるね…。駒交換を避けて、複雑にして粘ろう！');
    expect(advice(-500, 50, 400)?.key).toBe('middle-behind-up');
  });
  test('終盤は500点の差から言う', () => {
    expect(advice(600, 100, 500)?.key).toBe('endgame-ahead-up');
    expect(advice(-600, 100, -500)?.text).toBe('駒損だけど、相手玉に迫る勝負手を探そう！');
    expect(advice(400, 100, 500)?.key).toBe('endgame-even');
  });
  test('駒の損得が小さい・分からない・序盤のときは、今までの一言', () => {
    expect(advice(500, 50, 100)?.key).toBe('middle-good');
    expect(advice(500, 50, null)?.key).toBe('middle-good');
    expect(advice(500, 20, 600)?.key).toBe('opening-good');
    expect(advice(100, 50, 600)?.key).toBe('middle-even');
  });
});
