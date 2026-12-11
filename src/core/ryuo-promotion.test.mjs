import { describe, expect, it } from 'vitest';
import { deciderTakesRunnerUp, groupPromoteCount, sixthDecider } from './ryuo-promotion.mjs';
import { createCareer, applySeason, nextEntry } from './ryuo-career.mjs';
import { createSeason, recordUserGame, scaleById } from './ryuo.mjs';
import { applySeasonToRoster, createRoster } from './ryuo-roster.mjs';

describe('6組の昇級者決定戦(2026-12-11の案B)', () => {
  it('規模の昇級が2名以下で、敗者復活ありのときだけ、6組の昇級が1名増える', () => {
    expect(sixthDecider(1, true)).toBe(true);
    expect(sixthDecider(2, true)).toBe(true);
    expect(sixthDecider(3, true)).toBe(false);
    expect(sixthDecider(2, false)).toBe(false);
    expect(groupPromoteCount(6, 2, true)).toBe(3);
    expect(groupPromoteCount(6, 1, true)).toBe(2);
    expect(groupPromoteCount(5, 2, true)).toBe(2);
    expect(groupPromoteCount(6, 2, false)).toBe(2);
    expect(groupPromoteCount(6, 4, true)).toBe(4);
    expect(deciderTakesRunnerUp(6, 1, true)).toBe(true);
    expect(deciderTakesRunnerUp(6, 2, true)).toBe(false);
  });

  it('名簿でも、6組から昇級者決定戦の優勝者が上がる(プレイヤーのいない6組も)', () => {
    const roster = createRoster({ seed: 21 });
    const career = { ...createCareer(), group: 3, bestGroup: 3 };
    let season = createSeason({ ...nextEntry(career), settings: { difficulty: 9, scale: 3, revival: true }, userLevel: 25, career, roster, seed: 21 });
    for (let guard = 0; season.phase !== 'done' && guard < 400; guard += 1) season = recordUserGame(season, 'loss');
    // プレイヤーのいない6組にも、昇級者決定戦の表がある。
    expect(Object.keys(season.groupBrackets)).toContain('6-r1');
    const standings = season.groupStandings[6];
    const applied = applySeason(career, season);
    const next = applySeasonToRoster(roster, season, { userGroup: applied.career.group, promote: scaleById(3).promote });
    // 6組の上位3名(優勝・準優勝・決定戦の優勝)が5組へ。名簿に残っている人だけを数える(引退・特別枠の入れ替えがある)。
    const moved = standings.slice(0, 3).filter((id) => next.players[id]);
    expect(moved.length).toBeGreaterThan(0);
    for (const id of moved) expect(next.players[id].group, id).toBeLessThanOrEqual(5);
  });
});
