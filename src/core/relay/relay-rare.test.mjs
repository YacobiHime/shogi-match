import { describe, expect, it } from 'vitest';
import { STANDARD_SFEN } from '../../board/game-state';
import {
  RELAY_FIRST_NODES, RELAY_GOD_LIMIT, RELAY_GOD_NODES, RELAY_GOD_SURE_NODES, RELAY_RARE_NODES, RELAY_SURE_NODES, createRelayRare, withRare,
} from './relay-rare.mjs';
import { packRelayGame, unpackRelayGame } from './relay-store.mjs';

const cp = (value) => ({ type: 'cp', value });
/** 手の中身は判定に使わないので、どの局面にも出る合法手の名前で並べる。 */
const line = (length) => Array.from({ length }, (_, index) => ['5i5h', '5a5b', '5h5i', '5b5a'][index % 4]);

/**
 * 作りものの見張り。values[ply]はply手目まで指した局面の、手番の側から見た値。sureは深く読み直したときだけの値。
 * chances[ply]は、強い人がその手を選ぶ確率。ほかの手はrivalで、並べて読むとrivalValueになる。
 */
function setup({ values = {}, sure = {}, chances = {}, own = 400, rivalValue = -600, firstRival = rivalValue }) {
  const reads = [];
  const search = async ({ moves, nodes, searchMoves }) => {
    reads.push({ ply: moves.length, nodes, side: Boolean(searchMoves) });
    if (searchMoves) {
      return { candidates: searchMoves.map((move, index) => ({ rank: index + 1, move, score: cp(move === 'rival' ? (nodes === RELAY_FIRST_NODES ? firstRival : rivalValue) : own) })) };
    }
    const value = (nodes === RELAY_SURE_NODES ? sure[moves.length] : undefined) ?? values[moves.length] ?? 0;
    return { candidates: [{ rank: 1, move: line(moves.length + 1).at(-1), score: cp(value) }] };
  };
  const asked = [];
  const predict = ({ moves }) => {
    asked.push(moves.length + 1);
    return [{ usi: 'rival', probability: 0.8 }, { usi: line(moves.length + 1).at(-1), probability: chances[moves.length + 1] ?? 0.5 }];
  };
  const watch = createRelayRare({ search, predict });
  const note = (ply, { best = 0, chosen = best, ...rest } = {}) => watch.note({
    ply, moves: line(ply), sfenBefore: STANDARD_SFEN, best: cp(best), chosen: cp(chosen), loss: best - chosen, legalOf: () => [], ...rest,
  });
  return { watch, note, reads, asked };
}

describe('観戦の神の一手(docs/design/magic-move-design.mdの13章)', () => {
  const god = { values: { 40: 400, 41: -400 }, chances: { 41: 0.002 } };

  it('強い人がまず選ばず、人の手よりはっきり良い最善手に名前を付ける', async () => {
    const { note, reads } = setup(god);
    expect(await note(41, { best: 400 })).toMatchObject({ k: 'god', p: 0.002 });
    // 名前を付ける前に、もう一度深く確かめる。
    expect(reads.map(({ nodes }) => nodes)).toEqual([
      RELAY_FIRST_NODES, RELAY_RARE_NODES, RELAY_RARE_NODES, RELAY_GOD_NODES, RELAY_SURE_NODES, RELAY_SURE_NODES, RELAY_GOD_SURE_NODES,
    ]);
  });

  it('人が選びそうな手も同じくらい良ければ、軽く比べただけで終わる', async () => {
    const { note, reads } = setup({ ...god, rivalValue: 390 });
    expect(await note(41, { best: 400 })).toBeNull();
    expect(reads.map(({ nodes }) => nodes)).toEqual([RELAY_FIRST_NODES]);
  });

  it('深く読み直すと最善手でなくなる手には、名前を付けない', async () => {
    const { note } = setup({ ...god, sure: { 40: 400, 41: 300 } });
    expect(await note(41, { best: 400 })).toBeNull();
  });

  it('強い人が選ぶ手・定跡の手・序盤の手・はっきり損な手・読みのない手では、読み直さない', async () => {
    const common = setup({ ...god, chances: { 41: 0.3 } });
    expect(await common.note(41, { best: 400 })).toBeNull();
    const other = setup({ values: god.values, chances: { 41: 0.002, 11: 0.002 } });
    expect(await other.note(41, { best: 400, planned: true })).toBeNull();
    expect(await other.note(41, { best: 400, common: 0.4 })).toBeNull();
    expect(await other.note(11, { best: 400 })).toBeNull();
    expect(await other.note(41, { best: 400, chosen: -300 })).toBeNull();
    expect(await other.note(41, { best: 400, chosen: undefined })).not.toBeUndefined();
    expect(common.reads).toEqual([]);
  });

  it('1局に決まった数まで。途中から指しても、もう付けた数を引き継ぐ', async () => {
    const { note, watch } = setup({ values: { 40: 400, 41: -400 }, chances: { 41: 0.002 } });
    for (let index = 0; index < RELAY_GOD_LIMIT; index += 1) watch.restore({ ply: 30 + index, loss: 0, evalCp: 100, rare: { k: 'god', p: 0.001 } });
    expect(await note(41, { best: 400 })).toBeNull();
  });
});

describe('観戦の羽生マジック', () => {
  // 41手目(先手)が400点の損。42手目(後手)がつい間違えて、先手の勝ちになる。
  const values = { 40: 100, 41: 300, 42: 1500 };
  const chances = { 41: 0.004, 42: 0.4 };

  it('損な手のときは何も言わず、相手がつい間違えた手で、もとの手を返す', async () => {
    const { note } = setup({ values, chances });
    expect(await note(41, { best: 100, chosen: -300 })).toBeNull();
    expect(await note(42, { best: 300, chosen: -1500 })).toEqual({ k: 'magic', from: 41, p: 0.004 });
  });

  it('途中から指したときは、保存していた手の値を使う', async () => {
    const { note, watch } = setup({ values, chances });
    watch.restore({ ply: 41, loss: 400, evalCp: -300 });
    expect(await note(42, { best: 300, chosen: -1500 })).toMatchObject({ k: 'magic', from: 41 });
  });

  it('深く読み直すと損でない手・相手のただのうっかり・強い人も選ぶ手には、名前を付けない', async () => {
    for (const input of [
      { values, chances, sure: { 40: 100, 41: -90 } },
      { values, chances: { 41: 0.004, 42: 0.02 } },
      { values, chances: { 41: 0.2, 42: 0.4 } },
    ]) {
      const { note } = setup(input);
      await note(41, { best: 100, chosen: -300 });
      expect(await note(42, { best: 300, chosen: -1500 })).toBeNull();
    }
  });
});

describe('名前の付いた手の保存', () => {
  const entry = { move: '7g7f', eval: 100, pv: '', best: '2g2f', loss: 210, time: 30, mark: 'error' };

  it('神の一手は疑問手の印と損を外し、羽生マジックは手の印を変えない', () => {
    expect(withRare(entry, null)).toBe(entry);
    expect(withRare(entry, { k: 'god', p: 0.001 })).toMatchObject({ best: '', loss: 0, mark: '', rare: { k: 'god' } });
    expect(withRare(entry, { k: 'magic', from: 3, p: 0.01 })).toMatchObject({ loss: 210, mark: 'error', rare: { from: 3 } });
  });

  it('保存して戻しても名前が残る。壊れた名前と、名前のない前の棋譜は、ふつうの手にする', () => {
    const plain = { ...entry, best: '', loss: 0, mark: '' };
    const end = { winner: /** @type {const} */ ('black'), reason: /** @type {const} */ ('resign'), plies: 3 };
    const game = { v: 9, key: 'k', end, entries: [plain, { ...plain, rare: { k: 'god', p: 0.0002, u: 1 } }, { ...plain, rare: { k: 'magic', from: 2, p: 0.01 } }] };
    const packed = JSON.parse(JSON.stringify(packRelayGame(game)));
    expect(unpackRelayGame('k', packed).entries).toEqual(game.entries);
    expect(unpackRelayGame('k', { ...packed, r: { 0: { k: 'magic', from: 5 }, 1: { k: 'x' }, 2: null } }).entries.every((item) => !('rare' in item))).toBe(true);
    expect('r' in packRelayGame({ ...game, entries: [plain] })).toBe(false);
  });
});
