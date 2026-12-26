import { describe, expect, it } from 'vitest';
import { FACT_BONDS, FACT_DAYS, FACT_MANNERS, FACT_ROOTS } from '../../data/rival-words.mjs';
import { headToHead } from './head-to-head.mjs';
import {
  FACT_GAMES, RIVALS_KEY, RIVAL_LIMIT, clearRivals, emptyRivals, isCloseGame, isRival, isSeriesGame, loadRivals, marksOf, noteRivalGame, repairRivals, rivalAhead, rivalArticle, rivalFacts,
  rivalTip, saveRivals, seedRivals, syncRivals,
} from './rival.mjs';

const member = (id, extra = {}) => ({ id, name: `棋士${id}`, dan: '五段', kind: 'pro', character: { attack: 0 }, ...extra });
const rosterOf = (...ids) => ({ season: 0, junni: { no: 0 }, players: Object.fromEntries(ids.map((id) => [id, member(id)])), vsUser: {} });
/** 今日の対局の形で続けて指す(通算は好敵手の記録だけから出る)。 */
function play(state, who, results, extra = {}) {
  return results.reduce((now, win) => noteRivalGame(now, { member: who, event: 'today', win, close: false, series: false, at: 1, record: (id) => headToHead({ roster: rosterOf(), rivals: now }, id), ...extra }), state);
}

describe('好敵手の決まり', () => {
  it('3局指すと好敵手になる。負けていても同じ', () => {
    const two = play(emptyRivals(), member('a'), [false, false]);
    expect(two.rivals).toEqual([]);
    const three = play(two, member('a'), [false]);
    expect(isRival(three, 'a')).toBe(true);
    expect(three.note).toMatchObject({ id: 'a', title: '好敵手', text: '棋士a五段が、あなたの好敵手に。通算0勝3敗' });
  });

  it('接戦か番勝負なら、少ない対局で好敵手になる', () => {
    expect(play(emptyRivals(), member('a'), [true], { close: true, series: true }).rivals).toHaveLength(1);
    expect(play(emptyRivals(), member('a'), [true, false], { series: true }).rivals).toHaveLength(1);
    expect(play(emptyRivals(), member('a'), [true], { close: true }).rivals).toHaveLength(0);
  });

  it('羽音・善彦・弟子は好敵手にならないが、通算は数える', () => {
    for (const extra of [{ story: 'hanane' }, { story: 'yoshihiko' }, { disciple: { no: 1 } }, { rivalDisciple: true }]) {
      const state = play(emptyRivals(), member('h', extra), [true, true, false, true]);
      expect(state.rivals).toEqual([]);
      expect(state.note).toBeNull();
      expect(state.people.h).toMatchObject({ today: { wins: 3, losses: 1 }, streak: 1 });
    }
  });

  it('3人まで。4人目は、印が2つ多いときだけ、いちばん少ない人と入れ替わる', () => {
    let state = emptyRivals();
    for (const id of ['a', 'b', 'c']) state = play(state, member(id), [true, true, true]);
    state = play(state, member('a'), [true]);
    state = play(state, member('d'), [true, true, true, true]);
    expect(state.rivals.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    state = play(state, member('d'), [false]);
    expect(state.rivals).toHaveLength(RIVAL_LIMIT);
    expect(state.rivals.map(({ id }) => id)).toEqual(['a', 'c', 'd']);
  });

  it('接戦は終盤の勝率で決め、勝率の記録がなければ手数で決める', () => {
    expect(isCloseGame([[60, 50], [90, 80]], 100)).toBe(false);
    expect(isCloseGame([[60, 80], [90, 55]], 100)).toBe(true);
    expect(isCloseGame([], 100)).toBe(false);
    expect(isCloseGame([], 170)).toBe(true);
    expect(['game', 'league', 'playoff', 'finals'].map((kind) => isSeriesGame({ kind }))).toEqual([false, false, true, true]);
    expect(isSeriesGame(null)).toBe(false);
  });
});

describe('引き継ぎと保存', () => {
  it('前からの成績を1回だけ引き継ぐ。今日の対局は多いほうの記録から、分身の対局は除く', () => {
    const roster = { ...rosterOf('a', 'b', 'c', 'd', 'e'), season: 5, vsUser: { a: { wins: 2, losses: 1, streak: 1, lastNo: 5 }, b: { wins: 0, losses: 2, streak: -2, lastNo: 4 }, d: { wins: 9, losses: 0, streak: 9, lastNo: 1 } } };
    roster.players.d.story = 'hanane';
    const memory = { b: { games: [{ event: 'today', win: true }, { event: 'ryuo', win: false }] }, c: { games: [{ event: 'today', win: true }] } };
    const todayRun = { userGames: [{ opponentId: 'c', win: false }, { opponentId: 'c', win: true }, { opponentId: 'e', win: true, proxy: true }] };
    const record = (rivals, id) => headToHead({ roster, rivals }, id);
    const state = seedRivals(emptyRivals(), { roster, memory, todayRun, record });
    expect(state.people.b.today).toEqual({ wins: 1, losses: 0 });
    expect(state.people.c.today).toEqual({ wins: 1, losses: 1 });
    expect(state.people.e).toBeUndefined();
    expect(state.rivals.map(({ id }) => id)).toEqual(['a', 'b']);
    expect(marksOf(state, 'b', record(state, 'b'))).toBe(3);
    expect(seedRivals(state, { roster, memory, todayRun, record })).toBe(state);
    expect(seedRivals(emptyRivals(), { roster: null, record }).seeded).toBe(false);
  });

  it('壊れた保存でも読める', () => {
    const read = (value) => loadRivals({ getItem: () => value });
    for (const value of [null, '{', '[]', '3', '"x"']) expect(read(value)).toEqual(emptyRivals());
    expect(repairRivals({ people: { a: { bonus: -1, today: { wins: 'x', losses: 2 }, streak: 1.5 }, b: 3 }, rivals: [null, { id: 'a' }, { id: 'a', name: '甲' }, { id: 'a', name: '乙' }], past: [{ id: 'z', name: '丙', wins: 1 }, 1], note: { id: 'a' } })).toEqual({
      seeded: false, people: { a: { bonus: 0, today: { wins: 0, losses: 2 }, streak: null, at: 0 } }, rivals: [{ id: 'a', name: '甲', dan: '' }], past: [{ id: 'z', name: '丙', dan: '', wins: 1, losses: 0, retired: false }], note: null,
    });
    const box = {};
    const storage = { getItem: (key) => box[key] ?? null, setItem: (key, value) => { box[key] = value; }, removeItem: (key) => { delete box[key]; } };
    const state = play(emptyRivals(), member('a'), [true, true, true]);
    saveRivals(storage, state);
    expect(loadRivals(storage)).toEqual(state);
    clearRivals(storage);
    expect(box[RIVALS_KEY]).toBeUndefined();
  });

  it('名鑑を離れた好敵手は、名前と成績を残して席を空ける', () => {
    const state = play(play(emptyRivals(), member('a'), [true, false, true]), member('b'), [true, true, true]);
    const before = rosterOf('a', 'b');
    const after = rosterOf('b');
    after.players.b.dan = '六段';
    const next = syncRivals(state, before, after, (id) => headToHead({ roster: after, rivals: state }, id));
    expect(next.rivals).toEqual([{ id: 'b', name: '棋士b', dan: '六段' }]);
    expect(next.past).toEqual([{ id: 'a', name: '棋士a', dan: '五段', wins: 2, losses: 1, retired: true }]);
  });
});

describe('この人のこと', () => {
  it('1・2・3・5局で1つずつ分かり、同じ人はいつも同じ', () => {
    const counts = [0, 1, 2, 3, 4, 5, 9].map((games) => rivalFacts(member('a'), games).filter(({ text }) => text).length);
    expect(counts).toEqual([0, 1, 2, 3, 3, 4, 4]);
    expect(rivalFacts(member('a'), 5)).toEqual(rivalFacts(member('a'), 5));
    expect(rivalFacts(member('a'), 5).map(({ at }) => at)).toEqual([...FACT_GAMES]);
    expect(rivalFacts(member('h', { story: 'hanane' }), 9)).toEqual([]);
  });

  it('棋風の決まった言葉は、その棋風の人だけが持つ', () => {
    const texts = (attack, style) => Array.from({ length: 200 }, (_, index) => rivalFacts(member(`p${index}`, { character: { attack } }), 1)[0].text).filter((text) => FACT_MANNERS.find((word) => word.text === text)?.style === style);
    expect(texts(0.8, 'defense')).toEqual([]);
    expect(texts(0.8, 'attack').length).toBeGreaterThan(0);
    expect(texts(0, 'attack')).toEqual([]);
  });

  it('仮の言葉は重ならず、札の1行に収まる', () => {
    const words = [FACT_MANNERS, FACT_DAYS, FACT_ROOTS, FACT_BONDS].flat().map(({ text }) => text);
    expect(new Set(words).size).toBe(words.length);
    for (const text of words) expect(text.length).toBeLessThanOrEqual(30);
  });
});

describe('言葉', () => {
  it('結果の1行は、節目を先に、なければこの人のこと・通算', () => {
    const lost = play(emptyRivals(), member('a'), [false]);
    expect(lost.note).toBeNull();
    expect(play(lost, member('a'), [false]).note).toMatchObject({ title: '棋士aのこと' });
    const first = play(lost, member('a'), [false, false, false, true]);
    expect(first.note).toMatchObject({ title: 'はじめての白星', text: '棋士a五段に、5局目で初勝利' });
    expect(play(first, member('a'), [true, true, true]).note).toMatchObject({ text: '棋士a五段と五分に戻した。通算4勝4敗' });
    expect(play(first, member('a'), [true, true, true, true]).note).toMatchObject({ text: '棋士a五段に勝ち越し。通算5勝4敗' });
  });

  it('次の相手の1行', () => {
    const who = { name: '石田太郎' };
    expect(rivalTip(who, null, false)).toBe('');
    expect(rivalTip(who, { wins: 1, losses: 0, streak: 1 }, false)).toBe('石田太郎さんとは2度目。通算1勝0敗だよ');
    expect(rivalTip(who, { wins: 1, losses: 3, streak: -3 }, true)).toBe('好敵手の石田太郎さん。3連敗中、今度こそ！');
    expect(rivalTip(who, { wins: 1, losses: 3, streak: -3 }, true, true)).toBe('通算1勝3敗。3連敗中、今度こそ！');
    expect(rivalTip(who, { wins: 1, losses: 2, streak: 1 }, true)).toContain('勝てば五分');
    expect(rivalTip(who, { wins: 3, losses: 1, streak: 1 }, true)).toContain('燃えている');
  });

  it('観戦記の1文は、2局目から', () => {
    const who = { user: 'あなた', opponent: '石田太郎', win: true, rival: false };
    expect(rivalArticle(who, { wins: 1, losses: 0 })).toBe('');
    expect(rivalArticle(who, { wins: 1, losses: 2 })).toContain('3局目で初めて勝った');
    expect(rivalArticle({ ...who, rival: true }, { wins: 2, losses: 2 })).toBe('好敵手の2人の対局は、これで4局目。通算はあなたから見て2勝2敗の五分となった。');
  });

  it('これから当たるかもしれない好敵手は、表を読むだけ', () => {
    const state = { ...emptyRivals(), rivals: [{ id: 'a', name: '石田太郎', dan: '五段' }] };
    const players = { a: {}, b: {}, c: {} };
    const league = { players, pending: { kind: 'league', opponentId: 'b' }, round: 0, schedule: [{ opponent: 'b' }, { opponent: 'c' }, { opponent: 'a' }] };
    expect(rivalAhead('meijin', league, state)).toBe('第3局に、好敵手の石田太郎さんが待っているよ');
    expect(rivalAhead('meijin', { ...league, round: 2, pending: { kind: 'league', opponentId: 'a' } }, state)).toBe('');
    const nodes = { n1: { a: { pid: 'user' }, b: { pid: 'b' }, winner: null }, n2: { a: { pid: 'a' }, b: { pid: 'c' }, winner: 'a' }, n3: { a: { from: 'n1' }, b: { from: 'n2' }, winner: null } };
    const ryuo = { players, phase: 'ranking', pending: { kind: 'game', opponentId: 'b' }, ranking: { nodes } };
    expect(rivalAhead('ryuo', ryuo, state)).toContain('石田太郎さんも勝ち残っている');
    nodes.n2.winner = 'c';
    expect(rivalAhead('ryuo', ryuo, state)).toBe('');
    expect(rivalAhead('ryuo', null, state)).toBe('');
  });
});
