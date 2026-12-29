import { describe, expect, it, vi } from 'vitest';
import { coachExpressionForText } from './coach-expression.mjs';
import {
  emptyRareWatch, findGodMove, magicCandidates, magicReveal, noteRareChance, noteRareRead, restoreRareWatch, settleMagic, strongHumanChance, trimRareWatch, worthGodRead,
} from './rare-move-watch.mjs';

const cp = (value) => ({ type: 'cp', value });
/** 手数と、あなたから見た評価値の並びから、控えを作る。 */
const watchOf = (reads, chances = []) => {
  let watch = reads.reduce((state, [ply, value]) => noteRareRead(state, ply, cp(value)), emptyRareWatch());
  for (const [ply, chance] of chances) watch = noteRareChance(watch, ply, chance);
  return watch;
};
// 41手目で600点の損をし、42手目(相手)は最善、44手目で相手が大きく間違えて良くなる。
const LINE = [[40, 0], [41, -600], [42, -600], [43, -600], [44, 900]];

describe('対局中の羽生マジック', () => {
  it('強い人がほとんど選ばない損な手のあと、相手が自然に間違えて形勢が良くなったら、そこで決まる', () => {
    const watch = watchOf(LINE, [[41, 0.004]]);
    expect(magicCandidates(watch, 42)).toEqual([]);
    expect(magicCandidates(watch, 44)).toEqual([{ ply: 41, probability: 0.004 }]);
    expect(settleMagic(watch, 44, 0.3).magic).toEqual({ ply: 41, revealPly: 44, probability: 0.004 });
  });
  it('相手のただのうっかり・予測できない返し・人が選びそうな手では、名前を付けない', () => {
    const watch = watchOf(LINE, [[41, 0.004]]);
    expect(settleMagic(watch, 44, 0.02).magic).toBeNull();
    expect(settleMagic(watch, 44, undefined).magic).toBeNull();
    expect(magicCandidates(watchOf(LINE, [[41, 0.3]]), 44)).toEqual([]);
    expect(magicCandidates(watchOf(LINE), 44)).toEqual([]);
  });
  it('間に読んでいない局面があるときと、自分がまた大きく間違えたあとは決めない', () => {
    expect(magicCandidates(watchOf([[40, 0], [41, -600], [44, 900]], [[41, 0.004]]), 44)).toEqual([]);
    expect(magicCandidates(watchOf([[40, 0], [41, -400], [42, -400], [43, -900], [44, 900]], [[41, 0.004]]), 44)).toEqual([]);
  });
  it('1局に1回だけ', () => {
    const watch = settleMagic(watchOf(LINE, [[41, 0.004]]), 44, 0.3);
    const again = [[45, 100], [46, 1500]].reduce((state, [ply, value]) => noteRareRead(state, ply, cp(value)), watch);
    expect(magicCandidates(noteRareChance(again, 45, 0.001), 46)).toEqual([]);
  });
  it('待ったで、戻した先より後の値と、明かした羽生マジックを消す', () => {
    const watch = settleMagic(watchOf(LINE, [[41, 0.004]]), 44, 0.3);
    expect(trimRareWatch(watch, 42)).toEqual({ reads: [[40, cp(0)], [41, cp(-600)], [42, cp(-600)]], chances: [[41, 0.004]], magic: null, finds: [] });
    expect(trimRareWatch(watch, 44)).toEqual(watch);
  });
  it('保存して読み直すと続きから進み、壊れた値は捨てる', () => {
    const watch = settleMagic(watchOf(LINE, [[41, 0.004]]), 44, 0.3);
    expect(restoreRareWatch(JSON.parse(JSON.stringify(watch)), 44)).toEqual(watch);
    expect(restoreRareWatch(undefined, 10)).toEqual(emptyRareWatch());
    expect(restoreRareWatch({ reads: [[99, cp(1)], [3, null], 'x'], chances: [[3, 7]], magic: { ply: 5, revealPly: 4, probability: 0.1 } }, 10)).toEqual(emptyRareWatch());
  });
  it('気づきにくい好手とほめた手は、保存から戻り、待ったで消える', () => {
    const watch = { ...emptyRareWatch(), finds: [21, 41] };
    expect(restoreRareWatch(JSON.parse(JSON.stringify(watch)), 44).finds).toEqual([21, 41]);
    expect(restoreRareWatch({ finds: ['x', 99, 21] }, 44).finds).toEqual([21]);
    expect(trimRareWatch(watch, 40).finds).toEqual([21]);
  });
  it('古い手の値は残さない(保存を大きくしない)', () => {
    let watch = emptyRareWatch();
    for (let ply = 0; ply < 120; ply += 1) watch = noteRareRead(watch, ply, cp(0));
    expect(watch.reads.length).toBeLessThan(20);
  });
  it('明かす一言は、どの手か・何が起きたかを短く言う', () => {
    expect(magicReveal('☗9八角').key).toBe('praise-magic');
    expect(magicReveal('☗9八角').text).toMatch(/☗9八角.*羽生マジック|羽生マジック.*☗9八角/);
    expect(coachExpressionForText(magicReveal('☗9八角').text)).toBe('neutral');
    // 小さいスマホの吹き出しは2行(1行16字ほど)しか見えない。
    expect([...magicReveal('☗9八角').text].length).toBeLessThanOrEqual(32);
  });
});

describe('対局中の神の一手', () => {
  const human = { played: 0.0005, top: [{ usi: '7g7f', probability: 0.7 }, { usi: '2g2f', probability: 0.2 }] };
  const read = [{ move: '5b5a', score: cp(700) }, { move: '7g7f', score: cp(-300) }, { move: '2g2f', score: cp(-300) }];
  it('強い人がまず選ばない最善手だけを、人が指しそうな手と並べて読んで決める', async () => {
    const readMoves = vi.fn(async () => read);
    const god = await findGodMove({ move: '5b5a', human, before: cp(700), after: cp(700), best: '5b5a', readMoves });
    expect(readMoves).toHaveBeenCalledWith(['5b5a', '7g7f', '2g2f']);
    expect(god).toMatchObject({ byHuman: true, probability: 0.0005 });
  });
  it('人が選びそうな手・損な手・負けの局面・どの手でも勝つ局面では、読みを足さない', async () => {
    const readMoves = vi.fn(async () => read);
    const base = { move: '5b5a', human, before: cp(700), after: cp(700), readMoves };
    expect(await findGodMove({ ...base, human: { ...human, played: 0.05 } })).toBeNull();
    expect(await findGodMove({ ...base, after: cp(0) })).toBeNull();
    expect(await findGodMove({ ...base, before: cp(-900), after: cp(-900) })).toBeNull();
    expect(await findGodMove({ ...base, decided: true })).toBeNull();
    expect(readMoves).not.toHaveBeenCalled();
    expect(worthGodRead({ probability: 0.0005, before: cp(700), after: cp(650) })).toBe(true);
  });
  it('最初の20手は定跡なので見ない。初めから途中の局面なら、1手目から見る', async () => {
    const predict = vi.fn(async ({ legalMoves }) => [{ usi: '2g2f', probability: 0.6 }, { usi: '9g9f', probability: 0.4 / legalMoves.length }]);
    expect(await strongHumanChance({ ply: 1, moves: ['7g7f'], predict })).toBeNull();
    const sfen = '4k4/9/9/9/9/9/2P4P1/9/4K4 b - 1';
    expect(await strongHumanChance({ ply: 1, moves: ['2g2f'], initialSfen: sfen, predict })).toMatchObject({ played: 0.6 });
    expect(await strongHumanChance({ ply: 1, moves: ['7g7f'], initialSfen: sfen, predict })).toMatchObject({ played: 0 });
    expect(await strongHumanChance({ ply: 1, moves: ['7g7f'], initialSfen: sfen, predict: async () => null })).toBeNull();
  });
});
