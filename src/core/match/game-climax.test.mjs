// 1局の山場と名前(docs/design/game-climax-design.md)。
import { describe, expect, it } from 'vitest';
import {
  canShowClimax, climaxRates, emptyClimax, isReversal, longestSiege, noteClimaxRate, restoreClimax, settleSiege, siegesOf, trimClimax,
} from './game-climax.mjs';
import { gameNameById, gameNameOf, NAME_MIN_PLIES } from './game-name.mjs';
import { GAME_NAMES } from '../../data/game-name-lines.mjs';
import { writeArticle } from '../relay/kansenki-writer.mjs';
import { KIFU_DEX_GAMES } from '../../data/kifu-dex-games.mjs';

const withRates = (points, line = 'read') => points.reduce((state, [ply, rate]) => noteClimaxRate(state, line, ply, rate), emptyClimax());
/** 相手だけが王手をかける手の並び。 */
const checks = (...flags) => flags.flatMap((check, index) => [
  { ply: index * 2 + 1, side: 'opp', check }, { ply: index * 2 + 2, side: 'user', check: false },
]);

describe('勝率の線と逆転', () => {
  it('苦しくなってから、指したあとに60%以上なら逆転。同じ逆転は1回だけ', () => {
    let state = withRates([[20, 50], [30, 40], [40, 20], [50, 45]]);
    expect(isReversal(state, 51, 59)).toBe(false);
    expect(isReversal(state, 51, 60)).toBe(true);
    state = { ...state, reversals: [51] };
    expect(isReversal(state, 53, 80)).toBe(false);
    // もう一度苦しくなってからなら、また逆転。
    state = noteClimaxRate(state, 'read', 60, 20);
    expect(isReversal(state, 63, 70)).toBe(true);
  });
  it('序盤の揺れと、点の少ない線では逆転と言わない', () => {
    expect(isReversal(withRates([[4, 50], [10, 20], [16, 50], [20, 50]]), 25, 80)).toBe(false);
    expect(isReversal(withRates([[30, 20], [40, 50]]), 41, 80)).toBe(false);
    expect(isReversal(withRates([[20, 50], [30, 40], [40, 20], [50, 45]]), 51, null)).toBe(false);
  });
  it('やこび姫の読みが足りなければ、CPUの探索の線を使う', () => {
    const after = withRates([[21, 50], [31, 20], [41, 40], [51, 50]], 'after');
    expect(climaxRates(after)).toHaveLength(4);
    expect(climaxRates(noteClimaxRate(after, 'read', 52, 50))[0][0]).toBe(21);
  });
  it('待ったで、戻した手より後の控えが消え、出した帯は戻らない', () => {
    const state = { ...withRates([[20, 50], [30, 40], [40, 20], [50, 45]]), reversals: [51], clock: [41, 51], siege: { ply: 50, checks: 4 }, shown: /** @type {const} */ (['reversal']) };
    const back = trimClimax({ ...state, shown: [...state.shown] }, 49);
    expect(back.read.map(([ply]) => ply)).toEqual([20, 30, 40]);
    expect(back).toMatchObject({ reversals: [], clock: [41], siege: null, shown: ['reversal'] });
    expect(canShowClimax(back, 'reversal')).toBe(false);
    expect(canShowClimax(back, 'siege')).toBe(true);
    expect(canShowClimax({ ...back, shown: ['reversal', 'clock'] }, 'siege')).toBe(false);
    // 羽生マジックは、数の上限とは別に1局に1回。
    expect(canShowClimax({ ...back, shown: ['reversal', 'clock'] }, 'magic')).toBe(true);
    expect(canShowClimax({ ...back, shown: ['magic'] }, 'magic')).toBe(false);
    expect(canShowClimax({ ...back, shown: ['magic', 'clock'] }, 'reversal')).toBe(true);
  });
  it('保存から戻しても同じ。壊れた値は捨てる', () => {
    const state = { ...withRates([[20, 50], [30, 40]]), reversals: [31], clock: [29], shown: /** @type {('clock')[]} */ (['clock']), name: 'comeback' };
    expect(restoreClimax(JSON.parse(JSON.stringify(state)), 40)).toEqual(state);
    expect(restoreClimax(undefined, 40)).toEqual(emptyClimax());
    expect(restoreClimax({ read: [[50, 20], ['x', 1], [10, 'y']], reversals: [99], shown: ['boo'], siege: 3, name: 7 }, 40)).toEqual(emptyClimax());
  });
});

describe('しのぎ', () => {
  it('4回続いた王手が途切れたら、しのいだ。3回なら数えない', () => {
    expect(siegesOf(checks(true, true, true, true, false))).toEqual([{ from: 1, checks: 4, answer: 8 }]);
    expect(siegesOf(checks(true, true, true, false))).toEqual([]);
    // 王手のまま終わった(詰まされた)ときは入れない。
    expect(siegesOf(checks(true, true, true, true))).toEqual([]);
    expect(longestSiege([...checks(true, true, true, true, false), ...checks(true, true, true, true, true, false)])?.checks).toBe(5);
  });
  it('途切れたあとの勝率が低ければ言わない。遅れて届いた値でも言わない', () => {
    const state = { ...emptyClimax(), siege: { ply: 60, checks: 5 } };
    expect(settleSiege(state, 59, 90)).toEqual({ done: false, shown: false });
    expect(settleSiege(state, 60, 50)).toEqual({ done: true, shown: true });
    expect(settleSiege(state, 61, 20)).toEqual({ done: true, shown: false });
    expect(settleSiege(state, 64, 90)).toEqual({ done: true, shown: false });
  });
});

describe('1局の名前', () => {
  const moves = KIFU_DEX_GAMES[0].usi.split(' ');
  const base = { moves, userColor: /** @type {const} */ ('black') };
  const good = [[30, 60], [40, 70], [60, 80], [80, 95]];
  const low = [[30, 50], [40, 20], [60, 40], [80, 85]];
  it('出来事の重い順に決まる', () => {
    const line = (count, rate) => [...Array.from({ length: count }, (_, index) => [30 + index * 2, rate]), [70, 40], [80, 85], [82, 90], [84, 95]];
    expect(gameNameOf({ ...base, win: true, rates: low })?.id).toBe('quick-comeback');
    expect(gameNameOf({ ...base, win: true, rates: line(4, 20) })?.id).toBe('comeback');
    expect(gameNameOf({ ...base, win: true, rates: line(11, 5) })?.id).toBe('comeback');
    expect(gameNameOf({ ...base, win: true, rates: line(12, 5) })?.id).toBe('big-comeback');
    expect(gameNameOf({ ...base, win: true, rates: good, clockMoves: 5 })?.id).toBe('clock-win');
    expect(gameNameOf({ ...base, win: true, rates: low, clockMoves: 5 })?.id).toBe('quick-comeback');
    expect(gameNameOf({ ...base, win: false, rates: good })?.id).toBe('scene');
    expect(gameNameOf({ ...base, win: false, rates: [...good, ...[82, 84, 86, 88, 90, 92].map((ply) => [ply, 95])] })?.id).toBe('one-step');
    expect(gameNameOf({ ...base, win: null })?.id).toBe('draw');
    expect(gameNameOf({ ...base, moves: moves.slice(0, NAME_MIN_PLIES - 1), win: true })).toBeNull();
  });
  it('対局中に逆転と伝えた1局に勝ったら、線がどう見えても逆転の名前になる', () => {
    expect(gameNameOf({ ...base, win: true, rates: good, reversal: true })?.name).toMatch(/逆転/);
    expect(gameNameOf({ ...base, win: false, rates: low, reversal: true })?.name).not.toMatch(/逆転/);
  });
  it('観戦記は同じ見立てから書き、出来事の名前なら見出しも同じ組から選ぶ', () => {
    const article = (input) => writeArticle({ eventText: '竜王戦', label: '1回戦', userName: 'やこび', opponentName: '中村大輔', formations: { black: '', white: '' }, plies: moves.length, ...base, ...input });
    for (const input of [{ win: true, rates: low }, { win: true, rates: good, reversal: true }]) {
      expect(article({ ...input, name: gameNameOf({ ...base, ...input }) }).story).toBe('comeback');
    }
    const name = gameNameOf({ ...base, win: true, rates: good, clockMoves: 6 });
    const text = article({ win: true, rates: good, name });
    expect(text).toMatchObject({ name: '秒読みを戦い抜いた一局' });
    expect(text.headline).toMatch(/秒読み|時間/);
    expect(article({ win: true, rates: good, name, decided: '竜王獲得' }).headline).toBe('やこび、竜王獲得');
  });
  it('負けた1局の名前と一言は、責める言葉を使わない', () => {
    for (const { name, line } of Object.values(GAME_NAMES)) {
      expect(name).toMatch(/一局$/);
      expect(`${name}${line}`).not.toMatch(/惨敗|完敗|逆転負け|ミス|悪手|負け|失敗|[！!]/);
    }
    expect(gameNameById('comeback')?.name).toBe('逆転の一局');
    expect(gameNameById('constructor')).toBeNull();
    expect(gameNameById(undefined)).toBeNull();
  });
});
