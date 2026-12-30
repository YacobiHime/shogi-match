import { describe, expect, test } from 'vitest';

import {
  GUIDED_REVIEW_COMMENT_MS,
  GUIDED_REVIEW_SPEEDS,
  GUIDED_REVIEW_STEP_MS,
  buildGuidedReview,
  guidedReviewDelay,
  guidedReviewSummary,
  nextGuidedReviewSpeed,
  normalizeCpuNotes,
  normalizeGuidedReviewSpeed,
  oversightReason,
  winRateFor,
} from './guided-review.mjs';

const cp = (value) => ({ type: 'cp', value });
const mate = (value) => ({ type: 'mate', value });
const point = (ply, score, extra = {}) => ({ ply, score, bestMove: `best${ply}`, pv: [`best${ply}`], ...extra });
const annotated = (kind, mover) => ({ annotation: { kind, label: kind, mover } });
const movesOf = (count) => Array.from({ length: count }, (_, index) => `move${index + 1}`);

describe('振り返りの台本', () => {
  test('勝率は指した側から見る', () => {
    expect(winRateFor(cp(0), 'black')).toBe(0.5);
    expect(winRateFor(cp(600), 'black')).toBeGreaterThan(0.7);
    expect(winRateFor(cp(600), 'white')).toBeLessThan(0.3);
    expect(winRateFor(mate(3), 'white')).toBe(0);
  });

  test('プレイヤーの敗着の前で止まって考えさせる', () => {
    const points = [
      point(0, cp(0)), point(1, cp(50)), point(2, cp(30)),
      point(3, cp(-1500), annotated('mistake', 'black')), point(4, cp(-1600)),
    ];
    const review = buildGuidedReview(points, { playerColor: 'black', winner: 'white', moves: movesOf(4) });
    expect(review.losingPly).toBe(3);
    const quiz = review.steps.get(2)?.quiz;
    expect(quiz?.type).toBe('losing');
    expect(quiz?.question).toContain('敗着');
    expect(quiz?.question).toContain('ほかにいい手はなかったかな');
    expect(quiz?.bestMove).toBe('best2');
    expect(review.steps.get(3)?.comment).toContain('敗着');
  });

  test('見逃した詰みは手数を伝えて考えさせる', () => {
    const points = [point(0, cp(0)), point(1, cp(100)), point(2, mate(5)), point(3, cp(400)), point(4, cp(500))];
    const review = buildGuidedReview(points, { playerColor: 'black', winner: 'black', moves: movesOf(4) });
    const quiz = review.steps.get(2)?.quiz;
    expect(quiz?.type).toBe('mate');
    expect(quiz?.question).toBe('ここに5手詰めがあったよ！ 詰ませてみよう！');
  });

  test('最善手で詰ませたなら詰みの見逃しにしない', () => {
    const points = [point(0, cp(0)), point(1, cp(100)), point(2, mate(5)), point(3, mate(4))];
    const review = buildGuidedReview(points, { playerColor: 'black', winner: 'black', moves: ['m1', 'm2', 'best2'] });
    expect(review.steps.get(2)?.quiz).toBeUndefined();
  });

  test('勝った側の好手を決め手として止まる', () => {
    const points = [
      point(0, cp(0)), point(1, cp(100)), point(2, cp(80)),
      point(3, cp(1200), annotated('good', 'black')), point(4, cp(1300)), point(5, cp(2000)),
    ];
    const review = buildGuidedReview(points, { playerColor: 'black', winner: 'black', moves: movesOf(5) });
    expect(review.decisivePly).toBe(3);
    expect(review.steps.get(3)).toMatchObject({ comment: 'この一手が勝負の決め手だったよ！', pause: true });
  });

  test('相手の手では考えさせず、説明だけする', () => {
    const points = [
      point(0, cp(0)), point(1, cp(30)), point(2, cp(1500), annotated('blunder', 'white')), point(3, cp(1600)),
    ];
    const review = buildGuidedReview(points, { playerColor: 'black', winner: 'black', moves: movesOf(3) });
    expect(review.steps.get(1)?.quiz).toBeUndefined();
    expect(review.steps.get(2)).toMatchObject({ pause: true });
    expect(review.steps.get(2)?.comment).toContain('相手のここが敗着');
  });

  test('考えさせる局面は上限までに絞り、敗着は必ず残す', () => {
    const points = [point(0, cp(0))];
    let value = 0;
    for (let ply = 1; ply <= 20; ply += 1) {
      // 先手（プレイヤー）が毎手少しずつ悪手を指す。
      if (ply % 2 === 1) value -= ply === 9 ? 1200 : 100;
      points.push(point(ply, cp(value), ply % 2 === 1 ? annotated('mistake', 'black') : {}));
    }
    const review = buildGuidedReview(points, { playerColor: 'black', winner: 'white', moves: movesOf(20), quizLimit: 3 });
    const quizzes = [...review.steps.values()].filter((step) => step.quiz);
    expect(quizzes).toHaveLength(3);
    expect(review.losingPly).toBe(9);
    expect(review.steps.get(8)?.quiz?.type).toBe('losing');
  });

  test('敗着の直後の手は決め手にしない', () => {
    const points = [
      point(0, cp(0)), point(1, cp(30)), point(2, cp(20)),
      point(3, cp(-1500), annotated('blunder', 'black')), point(4, cp(-1500)), point(5, cp(-1600)), point(6, cp(-1700)),
    ];
    const review = buildGuidedReview(points, { playerColor: 'black', winner: 'white', moves: movesOf(6) });
    expect(review.losingPly).toBe(3);
    expect(review.decisivePly).toBeNull();
  });

  test('最後の一言', () => {
    expect(guidedReviewSummary({ quizCount: 0 })).toContain('ナイス対局');
    expect(guidedReviewSummary({ quizCount: 3, solved: 1 })).toContain('3問のうち1問');
  });
});

describe('guided review speed', () => {
  test('keeps the current interval at the normal speed and shortens it when faster', () => {
    expect(guidedReviewDelay(false, 'normal')).toBe(GUIDED_REVIEW_STEP_MS);
    expect(guidedReviewDelay(true, 'normal')).toBe(GUIDED_REVIEW_COMMENT_MS);
    const delays = GUIDED_REVIEW_SPEEDS.map(({ id }) => guidedReviewDelay(false, id));
    expect(delays).toEqual([...delays].sort((a, b) => b - a));
    expect(guidedReviewDelay(true, 'fastest')).toBeLessThan(guidedReviewDelay(true, 'normal'));
  });

  test('falls back to normal for unknown ids and cycles through every speed', () => {
    expect(normalizeGuidedReviewSpeed(null)).toBe('normal');
    expect(normalizeGuidedReviewSpeed('warp')).toBe('normal');
    expect(guidedReviewDelay(false, 'warp')).toBe(GUIDED_REVIEW_STEP_MS);
    const seen = [];
    let id = 'slow';
    for (let i = 0; i < GUIDED_REVIEW_SPEEDS.length; i += 1) {
      seen.push(id);
      id = nextGuidedReviewSpeed(id);
    }
    expect(id).toBe('slow');
    expect(seen).toEqual(GUIDED_REVIEW_SPEEDS.map((speed) => speed.id));
  });
});

describe('CPUが間違えた理由(13-4)', () => {
  // CPU(先手)が▲3六歩と突き、後手の飛車(4二)に4八の金をタダで取られる形にする。プレイヤーは後手。
  const GOLD = '8k/5r3/9/9/9/9/2P3P2/2B2G3/K8 b - 1';
  const hanging = { kind: 'hanging', square: '4h', piece: 'G', attacker: 'R', hard: ['far'] };
  const reviewWith = (cpuNotes) => buildGuidedReview(
    [{ ply: 0, score: cp(0), bestMove: '4h3h' }, { ply: 1, score: cp(-600), bestMove: '4b4h+' }, { ply: 2, score: cp(-700), bestMove: '9i8h' }],
    { playerColor: 'white', moves: ['3g3f', '4b4h+'], initialSfen: GOLD, cpuNotes },
  );

  test('駒をタダで取られる形にした手に、気づかなかった当たりの理由を足す', () => {
    expect(reviewWith({}).steps.get(1)?.comment).toBe('相手の金がタダ取りできる形になったよ！');
    expect(reviewWith({ 1: [hanging] }).steps.get(1)?.comment).toBe('相手の金がタダ取りできる形になったよ！遠くの飛車の利きに気づかなかったみたいだよ！');
    // 記録の升が盤の事実と合わなければ、言わない。
    expect(reviewWith({ 1: [{ ...hanging, square: '5h' }] }).steps.get(1)?.comment).toBe('相手の金がタダ取りできる形になったよ！');
  });

  test('見えにくさごとの言い方', () => {
    const info = { leftFree: { square: '4h', name: '金' } };
    expect(oversightReason(info, null, [{ ...hanging, hard: ['away'] }])).toBe('離れた所の金の当たりに気づかなかったみたい！');
    expect(oversightReason(info, null, [{ ...hanging, hard: [] }])).toBe('相手は金の当たりに気づかなかったみたい！');
    expect(oversightReason({ allowedMate: true }, null, [{ kind: 'mate', plies: 7 }])).toBe('相手は詰み筋に気づかなかったみたいだよ！');
    expect(oversightReason({ missedMate: 7 }, null, [{ kind: 'own-mate', plies: 7 }])).toBe('長い詰みは相手にも見えにくかったみたいだね！');
    // 短い詰みの見逃しは、見逃しの一言で足りる。
    expect(oversightReason({ missedMate: 3 }, null, [{ kind: 'own-mate', plies: 3 }])).toBe('');
    const previous = { leftFree: { square: '5e', name: '銀' } };
    expect(oversightReason({ tookFree: null }, previous, [{ kind: 'free', square: '5e', piece: 'S', hard: ['back'] }])).toBe('後ろに下がって取る手は見落としやすいんだよね！');
    expect(oversightReason({ tookFree: null }, previous, [{ kind: 'free', square: '5e', piece: 'S', hard: [] }])).toBe('');
  });

  test('大会の相手なら、その間違いに当たる能力が低いとき(D以下)だけ、ランクを添える', () => {
    const info = { leftFree: { square: '4h', name: '金' } };
    const low = { name: '中村', ranks: { vision: 'D', defense: 'B', attack: 'E' } };
    expect(oversightReason(info, null, [hanging], low)).toBe('遠くの飛車の利きに気づかなかったみたいだよ！中村さんは視野がDなんだよね！');
    expect(oversightReason({ allowedMate: true }, null, [{ kind: 'mate', plies: 7 }], low)).toBe('相手は詰み筋に気づかなかったみたいだよ！');
    expect(oversightReason({ missedMate: 7 }, null, [{ kind: 'own-mate', plies: 7 }], low)).toBe('長い詰みは相手にも見えにくかったみたいだね！中村さんは寄せがEなんだよね！');
    expect(oversightReason(info, null, [hanging], { name: '中村', ranks: { vision: 'C' } })).toBe('遠くの飛車の利きに気づかなかったみたいだよ！');
  });

  test('保存から戻す記録は、形をそろえ、待ったで戻した手を捨てる', () => {
    expect(normalizeCpuNotes({ 1: [hanging, { kind: 'x' }], 3: [{ kind: 'mate', plies: 5 }], 9: [hanging], a: [hanging] }, 4))
      .toEqual({ 1: [hanging], 3: [{ kind: 'mate', plies: 5 }] });
    expect(normalizeCpuNotes(null, 4)).toEqual({});
    expect(normalizeCpuNotes({ 2: [{ ...hanging, square: 'zz' }] }, 4)).toEqual({});
  });
});

describe('羽生マジックの振り返り(docs/design/magic-move-design.mdの10章)', () => {
  const magic = (mover) => ({ annotation: { kind: 'magic', label: '羽生マジック', mover, base: 'mistake', probability: 0.01, revealPly: 4 } });
  const points = [
    point(0, cp(0)), point(1, cp(-500), magic('black')), point(2, cp(-500)), point(3, cp(-500)),
    point(4, cp(1500), { ...annotated('blunder', 'white'), magicFrom: 1 }), point(5, cp(1600)),
  ];

  test('指した手では名前を言わず、形勢が良くなった手で止めて明かす', () => {
    const { steps } = buildGuidedReview(points, { playerColor: 'black', winner: 'black', moves: movesOf(5) });
    expect(steps.get(1).comment).not.toContain('羽生マジック');
    expect(steps.get(1).pause).toBe(false);
    expect(steps.get(4).comment).toMatch(/1手目.*羽生マジック|羽生マジック.*1手目/);
    expect(steps.get(4).pause).toBe(true);
    // 勝ちに行けた手なので、最善手を探させる問題にはしない。
    expect(steps.get(0)?.quiz).toBeUndefined();
  });

  test('直前の手の種明かしは、「さっき」の手と言う', () => {
    const near = [
      point(0, cp(0)), point(1, cp(-500), magic('black')),
      point(2, cp(1500), { ...annotated('blunder', 'white'), magicFrom: 1 }), point(3, cp(1600)),
    ];
    const said = (playerColor) => buildGuidedReview(near, { playerColor, winner: 'black', moves: movesOf(3) }).steps.get(2).comment;
    expect(said('black')).toMatch(/^さっきのあなたの手、羽生マジック/);
    expect(said('white')).toMatch(/^相手のさっきの手、羽生マジック/);
  });

  test('相手の羽生マジックにかかったときは、強い人でも間違えると伝える', () => {
    const { steps } = buildGuidedReview(points, { playerColor: 'white', winner: 'black', moves: movesOf(5) });
    expect(steps.get(4).comment).toContain('羽生マジック');
    expect(steps.get(4).comment).toContain('強い人');
  });
});
