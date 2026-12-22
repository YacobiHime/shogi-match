import { describe, expect, it } from 'vitest';
import { GOAL_TRACKS, crossGoals, ensureGoalMarks, nextGoalLine, reachedGoals, tournamentGoals } from './tournament-goals.mjs';
import { createCareer } from './ryuo/ryuo-career.mjs';
import { createMeijinCareer } from './meijin.mjs';

const storageOf = () => {
  const store = new Map();
  return { store, getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
};

describe('大会の棋士人生の目標(案D)', () => {
  it('はじめは何も越えていない。次は5組とC級1組', () => {
    const goals = tournamentGoals({ ryuo: createCareer(), meijin: createMeijinCareer() });
    expect(goals.reached).toEqual([]);
    expect(nextGoalLine(goals, 'ryuo')).toBe('次は5組へ昇級（竜王戦の道 0/8）');
    expect(nextGoalLine(goals, 'meijin')).toBe('次はC級1組へ昇級（名人戦の道 0/7）');
    // まだの段も名前は見せる(D:5-1)。
    expect(goals.tracks.find((track) => track.id === 'ryuo').tiers.at(-1)).toMatchObject({ label: '永世竜王', state: 'todo' });
  });

  it('キャリアから越えた段を決める。組が下がっても、記録にある段は越えたまま', () => {
    const ryuo = { ...createCareer(), group: 4, bestGroup: 3, challenges: 0 };
    const meijin = { ...createMeijinCareer(), best: 'B1', history: [{ no: 3, outcome: 'promote', next: 'B1' }] };
    expect([...reachedGoals({ ryuo, meijin })]).toEqual(['ryuo-g5', 'ryuo-g4', 'ryuo-g3', 'meijin-C1', 'meijin-B2', 'meijin-B1']);
    const goals = tournamentGoals({ ryuo: { ...ryuo, bestGroup: 6 }, meijin, marks: ['ryuo-g5', 'ryuo-g4', 'ryuo-g3'] });
    expect(nextGoalLine(goals, 'ryuo')).toBe('次は2組へ昇級（竜王戦の道 3/8）');
  });

  it('竜王と名人を同時に持てば二冠。永世を2つで永世二冠', () => {
    const ryuo = { ...createCareer(), group: 1, bestGroup: 1, titles: 2, champion: true, challenges: 1 };
    const meijin = { ...createMeijinCareer(), best: 'meijin', titles: 1, history: [{ no: 5, outcome: 'meijin', next: 'meijin' }] };
    const reached = reachedGoals({ ryuo, meijin });
    expect(reached.has('double')).toBe(true);
    expect(reached.has('meijin-challenger')).toBe(true);
    expect(reached.has('double-eternal')).toBe(false);
    expect(reachedGoals({ ryuo: { ...ryuo, eternal: true }, meijin: { ...meijin, eternal: true } }).has('double-eternal')).toBe(true);
  });

  it('新しく越えた段だけが判子になる。はじめて読むときは、前からの段を判子なしで記録する', () => {
    const storage = storageOf();
    const ryuo = { ...createCareer(), bestGroup: 4 };
    const marks = ensureGoalMarks(storage, { ryuo, meijin: createMeijinCareer() });
    expect(marks).toEqual(['ryuo-g5', 'ryuo-g4']);
    const { crossed, marks: next } = crossGoals({ ryuo: { ...ryuo, bestGroup: 3 }, meijin: createMeijinCareer(), marks });
    expect(crossed.map((tier) => tier.id)).toEqual(['ryuo-g3']);
    expect(crossed[0]).toMatchObject({ label: '3組', track: 'ryuo' });
    expect(next).toEqual(['ryuo-g5', 'ryuo-g4', 'ryuo-g3']);
    // 2回目からは、保存した記録を読む。
    expect(ensureGoalMarks(storage, { ryuo: { ...ryuo, bestGroup: 1 } })).toEqual(['ryuo-g5', 'ryuo-g4']);
  });

  it('3つの道の段の数', () => {
    expect(GOAL_TRACKS.map((track) => track.tiers.length)).toEqual([8, 7, 2]);
  });
});
