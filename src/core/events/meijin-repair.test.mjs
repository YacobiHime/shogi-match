import { describe, expect, it } from 'vitest';
import { createLeague, createMeijinSeason, describeMeijinSeason, recordMeijinGame } from './meijin.mjs';
import { fillMeijinPlayers, unrecordedMeijinOutcome } from './meijin-repair.mjs';
import { meijinFinalDay } from './meijin-final-day.mjs';
import { createRoster } from './ryuo/ryuo-roster.mjs';
import { USER_ID } from './ryuo/ryuo.mjs';

const roster = createRoster({ seed: 31 });
const settings = { difficulty: 9, scale: 'full', coachLevel: 'detailed', hintLimit: 3, undoLimit: 3 };

/** 2026-10-28より前に始めた形の、C級2組の期(A級と名人の写しがない)。順位戦の最終局の前まで進める。 */
function oldSeasonAtLastRound(seed = 5) {
  let season = createMeijinSeason({ no: 1, league: createLeague(roster), roster, settings, userLevel: 10, seed });
  for (const id of [season.league.holder, ...season.league.classes.A]) delete season.players[id];
  while (season.pending?.round < season.rounds - 1) season = recordMeijinGame(season, season.pending.round === 2 ? 'loss' : 'win');
  return season;
}
const gameOf = (season, { at = Number(season.id) + 1000, win = true, ...rest } = {}) => ({
  at, event: 'meijin', opponent: { id: season.pending.opponentId }, userColor: season.pending.color,
  winner: win ? season.pending.color : season.pending.color === 'black' ? 'white' : 'black', ...rest,
});

describe('前に始めた名人戦の期の手当て(docs/design/meijin-design.mdの18章)', () => {
  it('A級の写しがない期でも、最終局の結果が記録され、期が終わる(同じ対局をくり返さない)', () => {
    const season = oldSeasonAtLastRound();
    expect(season.pending.label).toBe('C級2組 最終局');
    const next = recordMeijinGame(season, 'win');
    expect(next.phase).toBe('done');
    expect(next.pending).toBeNull();
    expect(next.result).toMatchObject({ wins: season.rounds - 1, losses: 1 });
    expect(next.finals.winner).toBeTruthy();
    expect(meijinFinalDay(next)?.win).toBe(true);
    expect(() => describeMeijinSeason(next)).not.toThrow();
  });

  it('写しのない棋士を名簿から足す。足りていれば、同じ期をそのまま返す', () => {
    const season = oldSeasonAtLastRound();
    const filled = fillMeijinPlayers(season, roster);
    for (const id of [season.league.holder, ...season.league.classes.A]) expect(filled.players[id].name).toBe(roster.players[id].name);
    expect(filled.players[USER_ID]).toBe(season.players[USER_ID]);
    expect(fillMeijinPlayers(filled, roster)).toBe(filled);
    expect(fillMeijinPlayers(null, roster)).toBeNull();
    // 名簿にもいない棋士は足さない(期を進めるときに、仮の棋士にする)。
    const gone = structuredClone(roster);
    delete gone.players[season.league.classes.A[0]];
    const partial = fillMeijinPlayers(season, gone);
    expect(partial.players[season.league.classes.A[0]]).toBeUndefined();
    expect(recordMeijinGame(partial, 'win').phase).toBe('done');
  });

  it('記録されなかった対局を、残した棋譜から見つける。何度か指していたら、初めの結果にする', () => {
    const season = oldSeasonAtLastRound();
    expect(unrecordedMeijinOutcome(season, [])).toBeNull();
    expect(unrecordedMeijinOutcome(season, [gameOf(season)])).toBe('win');
    expect(unrecordedMeijinOutcome(season, [gameOf(season, { at: season.id + 9000, win: false }), gameOf(season)])).toBe('win');
    expect(unrecordedMeijinOutcome(season, [gameOf(season, { win: false })])).toBe('loss');
  });

  it('前の期・ほかの大会・ほかの相手・分身の期の対局は、拾わない', () => {
    const season = oldSeasonAtLastRound();
    expect(unrecordedMeijinOutcome(season, [gameOf(season, { at: season.id - 1 })])).toBeNull();
    expect(unrecordedMeijinOutcome(season, [gameOf(season, { event: 'ryuo' })])).toBeNull();
    expect(unrecordedMeijinOutcome(season, [gameOf(season, { opponent: { id: 'someone' } })])).toBeNull();
    expect(unrecordedMeijinOutcome({ ...season, spectator: true }, [gameOf(season)])).toBeNull();
    expect(unrecordedMeijinOutcome({ ...season, pending: null }, [gameOf(season)])).toBeNull();
  });
});
