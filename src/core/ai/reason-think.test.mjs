import { describe, expect, it } from 'vitest';
import { chooseThinkingMove, thinkProfile } from './reason-think.mjs';
import { FastBoard } from '../rules/fast-board.mjs';
import { createRng } from '../events/ryuo/ryuo-random.mjs';

const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
const strong = thinkProfile({ reading: 49, plan: 49, steady: 49, mate: 49 });
const never = () => 0.99;

describe('理由で指す棋士の考え方(34-16)', () => {
  it('能力値で読みの手数・大局観・うっかり・詰みの手数が変わる', () => {
    expect(thinkProfile({ reading: 12, plan: 12, steady: 12, mate: 12 })).toMatchObject({ depth: 1, qdepth: 1, shapeScale: 0, skip: 0.2, skipOpen: 0.25, skipEnd: 0.25, bookUse: 0.35, mateDepth: 1, mateMs: 100 });
    expect(thinkProfile({ reading: 18 }).depth).toBe(1);
    expect(strong).toMatchObject({ depth: 6, shapeScale: 1, skip: 0.02, skipOpen: 0.02, skipEnd: 0.02, bookUse: 1, mateDepth: 9, mateMs: 400 });
  });
  it('序盤のうっかりとプロの序盤の手は作戦の力で決まる(41-4)', () => {
    const planHigh = thinkProfile({ reading: 30, plan: 49, steady: 30, mate: 30 });
    const steadyHigh = thinkProfile({ reading: 30, plan: 30, steady: 49, mate: 30 });
    expect(planHigh.skipOpen).toBeLessThan(steadyHigh.skipOpen);
    expect(planHigh.bookUse).toBeGreaterThan(steadyHigh.bookUse);
  });
  it('終盤のうっかりは詰みの力を主に決まる(41-3)', () => {
    const mateHigh = thinkProfile({ reading: 30, plan: 30, steady: 30, mate: 49 });
    const steadyHigh = thinkProfile({ reading: 30, plan: 30, steady: 49, mate: 30 });
    expect(mateHigh.skipEnd).toBeLessThan(steadyHigh.skipEnd);
    expect(steadyHigh.skip).toBeLessThan(mateHigh.skip);
  });
  it('詰みがあれば詰ます', () => {
    const got = chooseThinkingMove({ sfen: '8k/9/7G1/9/9/9/9/9/K8 b G 1', profile: strong, random: never });
    expect(got).toMatchObject({ stage: 'mate', reason: 'mate' });
    const board = FastBoard.fromSfen('8k/9/7G1/9/9/9/9/9/K8 b G 1');
    board.make(board.fromUsi(got.move));
    expect(board.inCheck() && !board.hasLegal()).toBe(true);
  });
  it('ただの駒を取る(読みの最善で、理由は駒得)', () => {
    const got = chooseThinkingMove({ sfen: 'k8/9/9/9/4s4/9/9/4R4/K8 b - 1', profile: { ...strong, depth: 3 }, random: never });
    expect(got).toMatchObject({ move: '5h5e', stage: 'read', reason: 'material' });
  });
  it('定跡の手は、最善より大きく劣らなければ指す', () => {
    const got = chooseThinkingMove({ sfen: START, profile: { ...strong, depth: 3 }, planMove: '2g2f', random: never });
    expect(got).toMatchObject({ move: '2g2f', stage: 'book' });
  });
  it('うっかりした手は、思考の記録に残る', () => {
    const got = chooseThinkingMove({ sfen: START, profile: { ...strong, depth: 3 }, random: () => 0 });
    expect(got.skipped).toContain('hanging');
  });
});

describe('終盤の見分け(41-3)', () => {
  it('81手目からか、持ち駒が6枚以上なら終盤', async () => {
    const { isEnding } = await import('./reason-think.mjs');
    expect(isEnding('lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1')).toBe(false);
    expect(isEnding('4k4/9/9/9/9/9/9/9/4K4 b - 81')).toBe(true);
    expect(isEnding('4k4/9/9/9/9/9/9/9/4K4 b 2P2Sg2p 40')).toBe(true);
    expect(isEnding('4k4/9/9/9/9/9/9/9/4K4 b 2Pp 40')).toBe(false);
  });
});

describe('自分の駒の往復を選ばない(docs/design/magic-move-design.mdの6章の1)', () => {
  it('直前の自分の手を戻す手と、直近4手で同じ駒が元にいた升へ戻る手を見分ける', async () => {
    const { isOwnShuffle } = await import('./move-shuffle.mjs');
    // 自分の4八銀→3七銀、相手の手のあと、3七銀→4八銀は往復。
    expect(isOwnShuffle(['4i4h', '3c3d', '4h3g', '8c8d'], '3g4h')).toBe(true);
    // 同じ駒が4九→4八→3七と来て、4九へ戻るのも往復(4手以内)。
    expect(isOwnShuffle(['4i4h', '3c3d', '4h3g', '8c8d'], '3g4i')).toBe(true);
    // 別の升へ進むのは往復ではない。打った駒・成る手も往復にしない。
    expect(isOwnShuffle(['4i4h', '3c3d', '4h3g', '8c8d'], '3g2f')).toBe(false);
    expect(isOwnShuffle(['S*3g', '8c8d'], '3g4h')).toBe(false);
    expect(isOwnShuffle(['4i4h', '3c3d'], '4h4i+')).toBe(false);
    expect(isOwnShuffle(null, '3g4h')).toBe(false);
  });
  it('何もない局面で、低いLvの棋士は往復をしない', () => {
    const weak = thinkProfile({ reading: 12, plan: 12, steady: 12, mate: 12 });
    // 先手が4八銀・3七銀と出た局面で、先手が3七銀を4八・3九へ戻さないかを、12通りの乱数で見る。
    const history = ['3i4h', '3c3d', '4h3g', '8c8d'];
    const sfen = 'lnsgkgsnl/1r5b1/p1pppp1pp/1p4p2/9/9/PPPPPPPPP/1B4SR1/LNSGKG1NL b - 5';
    let shuffles = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      let x = seed;
      const random = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
      const pick = chooseThinkingMove({ sfen, profile: { ...weak, timeMs: 80, bookUse: 0 }, random, lastMove: '8c8d', history });
      if (pick && ['3g4h', '3g3i'].includes(pick.move)) shuffles += 1;
    }
    expect(shuffles).toBe(0);
  });
  it('序盤は角を手に持っておき、角換わりのあとの▽9五角・▽6五角を毎回は打たない(cpu-human-model-designの15章)', () => {
    // ▲7六歩▽3四歩▲2二角成▽同銀▲8八銀のあと(後手番)。前は能力Lv12が王手の▽9五角、Lv40〜49が▽6五角を打っていた。
    const sfen = 'lnsgkg1nl/1r5s1/pppppp1pp/6p2/9/2P6/PP1PPPPPP/1S5R1/LN1GKGSNL w Bb 1';
    for (const lv of [12, 49]) {
      const profile = { ...thinkProfile({ reading: lv, plan: lv, steady: lv, mate: lv }), bookUse: 0, skip: 0, skipOpen: 0 };
      for (let seed = 1; seed <= 3; seed += 1) {
        const rng = createRng(seed);
        const got = chooseThinkingMove({ sfen, profile, random: () => rng.next(), ply: 6 });
        expect(got.move, `Lv${lv}`).not.toMatch(/^[BR]\*/);
      }
    }
  }, 60000);
});
