// 大会の部品の一覧(docs/design/tournament-parts-design.md)。新しい大会は、部品を1つ書いてここへ足し、shared.mjsのTOURNAMENT_EVENTSに名前を足す。
import { currentDifficulty } from '../../world/world-change.mjs';
import { friendlyPart } from './friendly.mjs';
import { goninPart } from './gonin.mjs';
import { kenshukaiPart } from './kenshukai.mjs';
import { meijinPart } from './meijin.mjs';
import { pairPart } from './pair.mjs';
import { proYearPart } from './pro-year.mjs';
import { ryuoPart } from './ryuo.mjs';
import { TOURNAMENT_EVENTS } from './shared.mjs';
import { shoreikaiPart } from './shoreikai.mjs';
import { teamPart } from './team.mjs';
import { todayPart } from './today.mjs';
import { weeklyPart } from './weekly.mjs';

export { TOURNAMENT_EVENTS };

/** @type {Readonly<Record<'ryuo' | 'meijin' | 'shoreikai' | 'kenshukai' | 'team' | 'pro-year' | 'today' | 'pair' | 'weekly' | 'gonin' | 'friendly', import('./shared.mjs').TournamentPart>>} */
export const EVENT_PARTS = Object.freeze({
  ryuo: ryuoPart, meijin: meijinPart, shoreikai: shoreikaiPart, kenshukai: kenshukaiPart, team: teamPart, 'pro-year': proYearPart, today: todayPart, pair: pairPart, weekly: weeklyPart, gonin: goninPart, friendly: friendlyPart,
});

/** 途中で変えられる大会の、いまの難易度の番号(終わった期・挑戦のない大会はnull。札を出さない)。 @param {string} event @param {any} state */
export const activeDifficulty = (event, state) => currentDifficulty(EVENT_PARTS[event].holder(state));

/**
 * 中断した対局が、いまの次の一局と同じ相手なら、その手数(その大会の画面の「対局を再開」)。違えばnull。
 * @param {{ event?: string, ryuoOpponentId?: string, moves: number } | null | undefined} suspended @param {string} event @param {any} state
 */
export function suspendedMovesOf(suspended, event, state) {
  if (!suspended?.ryuoOpponentId || (suspended.event ?? 'ryuo') !== event) return null;
  return EVENT_PARTS[event].season(state)?.pending?.opponentId === suspended.ryuoOpponentId ? suspended.moves : null;
}
