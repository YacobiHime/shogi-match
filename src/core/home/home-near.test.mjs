import { describe, expect, it } from 'vitest';
import {
  HOME_NEAR_KEY, NEAR_ORDER, NEAR_START, farCount, homeGoal, loadHomeNear, nearNews, nearPlays, nextTarget, saveHomeNear, seeNear, sideTrip,
} from './home-near.mjs';

const memory = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};

describe('育つ景色', () => {
  it('はじめは3つだけで、対局の数で1つずつ増え、次のきっかけを言う', () => {
    expect(nearPlays()).toEqual({ near: [...NEAR_START], open: false, ahead: { id: 'pair', hint: 'あと1局指すと、近くに見えるよ' } });
    expect(nearPlays({ games: 1 })).toMatchObject({ near: ['ryuo', 'match', 'story', 'pair'], ahead: { id: 'weekly', hint: 'あと2局指すと、近くに見えるよ' } });
    expect(nearPlays({ games: 3 })).toMatchObject({ near: ['ryuo', 'match', 'story', 'pair', 'weekly'], ahead: { id: 'gonin', hint: 'あと2局指すと、近くに見えるよ' } });
    expect(nearPlays({ games: 5 })).toMatchObject({ near: ['ryuo', 'match', 'story', 'pair', 'weekly', 'gonin'], ahead: { id: 'today' } });
    expect(nearPlays({ games: 5, ryuoPlayed: true }).ahead).toEqual({ id: 'team', hint: 'あと1局指すと、近くに見えるよ' });
    const grown = nearPlays({ games: 6, ryuoPlayed: true });
    expect(grown.near).toHaveLength(8);
    expect(grown.ahead).toEqual({ id: 'meijin', hint: '竜王戦の期を終えると、全部見えるよ' });
  });

  it('遊んだものは順番を待たずに近くへ出し、竜王戦はいつも先頭', () => {
    const { near } = nearPlays({ touched: ['road', 'meijin'] });
    expect(near).toEqual(['ryuo', 'match', 'story', 'meijin', 'road']);
    expect(nearPlays({ problemsSolved: 10 }).near).toContain('tsume');
  });

  it('期を終えるか9つ見えたら、全部を見せる', () => {
    expect(nearPlays({ seasonDone: true })).toEqual({ near: [...NEAR_ORDER], open: true, ahead: null });
    expect(nearPlays({ games: 6, ryuoPlayed: true, problemsSolved: 10 }).open).toBe(true);
  });

  it('近くにない遊びの数は、棋士の道を4つに数える', () => {
    expect(farCount(NEAR_START)).toBe(11);
    expect(farCount(NEAR_START, NEAR_ORDER.filter((id) => id !== 'match' && id !== 'story'))).toBe(11);
    expect(farCount(NEAR_ORDER)).toBe(0);
  });

  it('印を付ける札は、つぎはこれの行き先の1つだけ', () => {
    expect(['tournament', 'ryuo-entry', 'ryuo-season', 'ryuo-counter'].map((id) => nextTarget({ id }))).toEqual(['ryuo', 'ryuo', 'ryuo', 'ryuo']);
    expect(nextTarget({ id: 'meijin-counter' })).toBe('meijin');
    expect(nextTarget({ id: 'tutorial' })).toBe('tutorial');
    expect(nextTarget({ id: 'today' })).toBe('today');
    expect(nextTarget({ id: 'practice', via: 'problems' })).toBe('problems');
    expect(nextTarget({ id: 'practice', via: 'play' })).toBe('');
    expect(nextTarget({ id: 'discover', discover: 'endgame' })).toBe('endgame');
    expect(nextTarget({ id: 'discover', discover: 'brain' })).toBe('');
    expect(nextTarget({ id: 'resume' })).toBe('');
  });

  it('めざす先は、竜王戦までの残りから、竜王までの組へ変わる', () => {
    expect(homeGoal({ current: 1 })).toEqual({ label: '竜王戦まで', note: 'あと3歩', done: 0, total: 3 });
    expect(homeGoal({ current: 3 })).toMatchObject({ note: 'あと1歩', done: 2 });
    expect(homeGoal({ current: 3, ready: true })).toMatchObject({ note: 'もう出られるよ' });
    expect(homeGoal({ current: 5, ryuoPlayed: true, group: 5 })).toEqual({ label: 'めざせ竜王', note: 'いま5組', done: 2, total: 6 });
    expect(homeGoal({ current: 5, ryuoPlayed: true, group: 1, champion: true })).toMatchObject({ label: '竜王', done: 6 });
  });

  it('全部見る形と、見たことのある遊びを覚える', () => {
    const store = memory();
    expect(loadHomeNear(store)).toBeNull();
    const first = { all: false, seen: [...NEAR_START] };
    expect(seeNear(first, NEAR_START)).toBe(first);
    const next = seeNear({ ...first, all: true }, ['pair']);
    saveHomeNear(store, next);
    expect(loadHomeNear(store)).toEqual({ all: true, seen: ['ryuo', 'match', 'story', 'pair'], told: [] });
    expect(loadHomeNear(memory({ [HOME_NEAR_KEY]: '{bad' }))).toBeNull();
    expect(loadHomeNear(memory({ [HOME_NEAR_KEY]: JSON.stringify({ seen: ['nazo', 'pair'] }) }))).toEqual({ all: false, seen: ['pair'], told: [] });
    saveHomeNear(store, { all: false, seen: ['ryuo'], told: ['pair', 'nazo'] });
    expect(loadHomeNear(store)).toEqual({ all: false, seen: ['ryuo'], told: ['pair'] });
  });

  it('結果の窓の1行は、新しく見えた遊びがあるときだけ', () => {
    expect(nearNews([])).toBeNull();
    expect(nearNews(['ペア将棋'])).toEqual({ label: 'ペア将棋', note: 'ホームに戻ると遊べるよ' });
    expect(nearNews(['名人戦', '棋士の道'], true).label).toBe('全部の遊び');
  });

  it('寄り道は、新しく見えたものを先に、なければ日ごとに替え、遊んだものとつぎの行き先は出さない', () => {
    const near = ['ryuo', 'match', 'story', 'pair', 'weekly', 'today'];
    expect(sideTrip({ near, fresh: ['weekly'] })).toEqual({ id: 'weekly', fresh: true });
    expect([0, 1, 2, 3].map((day) => sideTrip({ near, day }).id)).toEqual(['pair', 'weekly', 'today', 'pair']);
    expect(sideTrip({ near, touched: ['pair', 'weekly'], target: 'today' })).toBeNull();
    expect(sideTrip({ near: NEAR_START, target: 'tutorial' })).toEqual({ id: 'match', fresh: false });
    expect(sideTrip({ near: NEAR_START, target: 'match' })).toBeNull();
  });
});
