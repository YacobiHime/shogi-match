import { describe, expect, it, vi } from 'vitest';
import { LESSON_CANDIDATES, dropsOf, findLessonPoint, lessonKind } from './lesson-point.mjs';
import { LESSON_LINES, LESSON_NOTES, lessonWords } from '../../data/lesson-lines.mjs';

const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
const cp = (value, pv = []) => ({ score: { type: 'cp', value }, pv });
const mate = (value, pv = []) => ({ score: { type: 'mate', value }, pv });
const moves = Array.from({ length: 60 }, () => '7g7f');
// 自分(先に指した側)の手番に勝率が残っている対局。手数dropで大きく下がる。
const ratesWith = (drops) => {
  let rate = 80;
  return Array.from({ length: 30 }, (_, index) => {
    const ply = index * 2;
    rate -= drops[ply - 2] ?? 0;
    return [ply, rate];
  });
};
const base = { moves, first: true, sfenAt: () => START, now: () => 0 };

describe('感想戦の1か所', () => {
  it('自分の1手で大きく下がった所を、下がった順に並べる', () => {
    expect(dropsOf(ratesWith({ 20: 15, 40: 30, 50: 5 }))).toEqual([{ ply: 40, drop: 30 }, { ply: 20, drop: 15 }]);
    // もう苦しかった所は選ばない
    expect(dropsOf([[40, 24], [42, 2]])).toEqual([]);
    // 間が抜けた所は、どの手で下がったか分からないので選ばない
    expect(dropsOf([[40, 80], [46, 10]])).toEqual([]);
  });

  it('記録があれば、深い読みだけで差の最大の所を選ぶ', async () => {
    const read = vi.fn(async (ply, played) => {
      if (ply === 20) return played ? cp(0) : cp(400, ['2g2f']);
      return played ? cp(900) : cp(300, ['2g2f']);
    });
    const point = await findLessonPoint({ ...base, rates: ratesWith({ 20: 15, 40: 30 }), read });
    expect(point).toMatchObject({ ply: 41, played: '7g7f', best: '2g2f', sfen: START, lastMove: '7g7f' });
    expect(read).toHaveBeenCalledTimes(4);
    expect(read.mock.calls.every(([, , { nodes }]) => nodes === 300_000)).toBe(true);
    expect(point.before).toBeUndefined();
  });

  it('最善手を指していた所と、読み直すと差が小さい所は選ばない', async () => {
    const rates = ratesWith({ 20: 15, 40: 30 });
    expect(await findLessonPoint({ ...base, rates, read: async () => cp(300, ['7g7f']) })).toBeNull();
    expect(await findLessonPoint({ ...base, rates, read: async (_, played) => (played ? cp(-280) : cp(300, ['2g2f'])) })).toBeNull();
  });

  it('読み直すのは3か所まで。スマホは局面の数を減らす', async () => {
    const read = vi.fn(async () => cp(300, ['7g7f']));
    await findLessonPoint({ ...base, compact: true, rates: ratesWith({ 10: 12, 20: 12, 30: 12, 40: 12, 50: 12 }), read });
    expect(read).toHaveBeenCalledTimes(LESSON_CANDIDATES);
    expect(read.mock.calls[0][2].nodes).toBe(120_000);
  });

  it('記録がなければ、後ろ6割の自分の手番を浅く読んで探す', async () => {
    // 41手目(40手指したあとの手番)で悪くなった対局を、後手の番で確かめる
    const read = vi.fn(async (ply, played) => {
      if (played) return cp(800);
      return ply <= 41 ? cp(500, ['2g2f']) : cp(-900, ['2g2f']);
    });
    const point = await findLessonPoint({ ...base, first: false, rates: [], read });
    expect(point?.ply).toBe(42);
    const scans = read.mock.calls.filter(([, , { nodes }]) => nodes === 30_000).map(([ply]) => ply);
    expect(scans.every((ply) => ply % 2 === 1 && ply >= 24)).toBe(true);
    expect(scans.length).toBeLessThan(20);
  });

  it('後ろ6割の始まりで、もう苦しかったら、その前を探す', async () => {
    const read = async (ply, played) => (played ? cp(900) : ply <= 10 ? cp(200, ['2g2f']) : cp(-1500, ['2g2f']));
    expect((await findLessonPoint({ ...base, rates: [], read }))?.ply).toBe(11);
  });

  it('時間が来たら打ち切る。やめたら何も返さない', async () => {
    let clock = 0;
    const read = vi.fn(async () => { clock += 2500; return cp(300, ['2g2f']); });
    // 1か所を読み終えたところで時間切れ。読めた分で答える
    expect((await findLessonPoint({ ...base, now: () => clock, rates: ratesWith({ 20: 15, 40: 30 }), read }))?.ply).toBe(41);
    expect(read).toHaveBeenCalledTimes(2);
    // 遅い端末で、渡した時間を使い切っても、1か所は読み終える
    let slow = 0;
    const slowly = async (_, played, { maxTimeMs }) => { slow += maxTimeMs; return played ? cp(900) : cp(300, ['2g2f']); };
    expect((await findLessonPoint({ ...base, now: () => slow, rates: ratesWith({ 20: 15, 40: 30 }), read: slowly }))?.ply).toBe(41);
    let stop = false;
    const stopping = vi.fn(async (_, played) => { stop = true; return played ? cp(900) : cp(300, ['2g2f']); });
    expect(await findLessonPoint({ ...base, cancelled: () => stop, rates: ratesWith({ 40: 30 }), read: stopping })).toBeNull();
    expect(stopping).toHaveBeenCalledTimes(1);
  });

  it('短い対局は調べない', async () => {
    const read = vi.fn();
    expect(await findLessonPoint({ ...base, moves: moves.slice(0, 29), rates: [], read })).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('何を教わるか', () => {
  const spot = { sfen: START, ply: 90, played: '7g7f', best: '2g2f', before: cp(300), after: cp(300) };
  it('詰みが先', () => {
    expect(lessonKind({ ...spot, before: mate(5) }).kind).toBe('missed-mate');
    expect(lessonKind({ ...spot, after: mate(7) }).kind).toBe('allowed-mate');
    // 自分が詰まされる・相手が詰まされる読みは、別の話
    expect(lessonKind({ ...spot, before: mate(-5), after: mate(-7) }).kind).toBe('ending');
  });
  it('ただで取られる駒と、取れた駒', () => {
    // 5五の浮いた飛を取れたのに、取らなかった
    const board = '4k4/9/9/9/4r4/9/9/4R4/4K4 b - 1';
    expect(lessonKind({ ...spot, sfen: board, played: '9i9h', best: '5h5e' }).kind).toBe('missed-free');
    // 飛を、守りのないまま相手の飛の前へ動かした
    const hanging = '4k4/9/9/4r4/9/9/9/7R1/K8 b - 1';
    expect(lessonKind({ ...spot, sfen: hanging, played: '2h5h', best: '9i9h', after: cp(900, ['5d5h']) }).kind).toBe('left-free');
  });
  it('当てはまらなければ、時期の分かれ目', () => {
    expect(lessonKind({ ...spot, ply: 10 }).kind).toBe('opening');
    expect(lessonKind({ ...spot, ply: 60 }).kind).toBe('middle');
    expect(lessonKind(spot).kind).toBe('ending');
  });
});

describe('感想戦の言葉', () => {
  it('相手の口調で、手数と手を言う', () => {
    expect(lessonWords({ kind: 'middle', ply: 62 }, { voice: 'balance', move: '4五桂' })).toEqual({
      text: '62手目に4五桂と指されたら、こちらが困っていました', spoken: true, note: '中盤の分かれ目は、4五桂だった',
    });
    expect(lessonWords({ kind: 'tesuji', tesuji: '割り打ちの銀', ply: 62 }, { voice: 'disciple', move: '4一銀' }).note).toBe('割り打ちの銀の形を探す');
    expect(lessonWords({ kind: 'missed-mate', ply: 98 }, { voice: 'attack', move: '2二金' }).text).toContain('詰みがありました');
  });
  it('羽音と善彦は台詞を作らず、語り手の文にする', () => {
    for (const voice of ['hanane', 'yoshihiko']) {
      expect(LESSON_LINES[voice]).toEqual({ move: '', mate: '' });
      const words = lessonWords({ kind: 'ending', ply: 80 }, { voice, move: '3三角成' });
      expect(words).toMatchObject({ text: '80手目、3三角成なら、相手が困る局面だった。', spoken: false });
    }
  });
  it('責める言葉と「！」を使わない', () => {
    const all = [...Object.values(LESSON_LINES).flatMap((lines) => Object.values(lines)), ...Object.values(LESSON_NOTES)].join('');
    expect(all).not.toMatch(/悪手|敗因|原因|ミス|！/);
  });
});
