// 今日の対局(docs/design/today-match-design.mdの9-2・11-9)の、竜王戦と名人戦の1局ごとの勝率と、期ごとの結果を数える。
// 棋力の違う60人が、棋力に合った世界で2年(毎週1局)ずつ指したとする。勝ち負けは、2人のLvの差から決める(エンジンは動かさない)。
// 使い方: node scripts/calibrate/today-event-sim.mjs [人数] [--write]   (--writeで docs/results/today-meijin-strength.json へ書く)

import { writeFileSync } from 'node:fs';
import { createRng } from '../../src/core/events/ryuo/ryuo-random.mjs';
import { createRoster } from '../../src/core/events/ryuo/ryuo-roster.mjs';
import { recommendedDifficulty, recommendedWorldLevel, winProbability } from '../../src/core/events/ryuo/ryuo-strength.mjs';
import { levelRating } from '../../src/core/skill/player-rating.mjs';
import { createTodayMatch, recordTodayGame, syncToday } from '../../src/core/events/today/today-match.mjs';
import { addDays } from '../../src/core/events/today/today-schedule.mjs';

const PEOPLE = Number(process.argv.slice(2).find((arg) => /^\d+$/.test(arg)) ?? 60);
const START = '2027-01-02';
const END = addDays(START, 730);

/** @type {Record<string, { wins: number, games: number }>} */
const games = {};
/** @type {Record<string, Record<string, number>>} */
const seasons = {};
/** はじめて七番勝負に出た週。 @type {Record<string, number[]>} */
const first = { ryuo: [], meijin: [] };
const places = Array(6).fill(0);
/** 順位戦の始めの順位ごとの、期の数と挑戦者になった数。 */
const byRank = Array.from({ length: 6 }, () => ({ seasons: 0, challenger: 0 }));
/** 順位戦の回戦ごとの勝率と、最終局の前の見通し。 @type {{ wins: number, games: number }[]} */
const rounds = Array.from({ length: 5 }, () => ({ wins: 0, games: 0 }));
/** @type {Record<string, number>} */
const before = {};
let weeks = 0;

for (let person = 0; person < PEOPLE; person += 1) {
  const userLevel = 5 + (person % 30);
  const roster = createRoster({ seed: 1000 + person * 37, userGroup: 6 });
  const season = { roster, world: { difficulty: recommendedDifficulty(userLevel), world: recommendedWorldLevel(userLevel) }, userLevel };
  const rng = createRng(77 + person * 101);
  let state = createTodayMatch({ weekday: 6, today: START, seed: 5 + person * 31, ...season });
  const seen = new Set();
  while (state.schedule.date < END) {
    const { date } = state.schedule;
    state = syncToday(state, { today: date, seed: person * 9973 + state.history.length * 61 + 1, ...season });
    const { run } = state;
    const { pending } = run;
    const win = rng.next() < winProbability(levelRating(userLevel), levelRating(run.players[pending.opponentId].level));
    const key = `${run.event} ${run.mode === 'defense' ? 'defense' : pending.phase}`;
    games[key] ??= { wins: 0, games: 0 };
    games[key].games += 1;
    games[key].wins += Number(win);
    weeks += 1;
    if (pending.phase === 'junni') {
      rounds[pending.round - 1].games += 1;
      rounds[pending.round - 1].wins += Number(win);
      if (pending.round === 5) before[pending.stakes.goal] = (before[pending.stakes.goal] ?? 0) + 1;
    }
    if (pending.phase === 'finals' && run.mode === 'challenge' && !seen.has(run.event)) {
      seen.add(run.event);
      first[run.event].push(Math.round((Date.parse(date) - Date.parse(START)) / (7 * 86400000)) + 1);
    }
    state = recordTodayGame(state, win ? 'win' : 'loss', { day: date }).state;
    if (pending.phase === 'junni' && pending.round === 5) {
      const { place, rank } = state.last.closing.rows.find((/** @type {any} */ { you }) => you);
      places[place - 1] += 1;
      byRank[rank - 1].seasons += 1;
      byRank[rank - 1].challenger += Number(place === 1);
    }
    if (state.run.phase === 'done') {
      const group = `${run.event} ${run.mode}`;
      seasons[group] ??= {};
      const { outcome } = state.run.result;
      seasons[group][outcome] = (seasons[group][outcome] ?? 0) + 1;
    }
  }
}

const rate = (/** @type {{ wins: number, games: number }} */ item) => Math.round((item.wins / Math.max(1, item.games)) * 1000) / 10;
const median = (/** @type {number[]} */ list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? null;
const total = (/** @type {Record<string, number>} */ group) => Object.values(group).reduce((sum, value) => sum + value, 0);
const meijin = seasons['meijin challenge'] ?? {};
const result = {
  people: PEOPLE, years: 2, weeks,
  games: Object.fromEntries(Object.entries(games).map(([key, item]) => [key, { ...item, rate: rate(item) }])),
  rounds: rounds.map((item, index) => ({ round: index + 1, ...item, rate: rate(item) })),
  seasons,
  meijinChallengerRate: Math.round((1 - (meijin['junni-out'] ?? 0) / Math.max(1, total(meijin))) * 1000) / 10,
  places, byRank, beforeLast: before,
  firstFinalsWeek: Object.fromEntries(Object.entries(first).map(([key, list]) => [key, { people: list.length, median: median(list) }])),
  perPersonYear: Object.fromEntries(['ryuo', 'meijin'].map((event) => [event, {
    finals: Math.round((Object.entries(seasons).filter(([key]) => key.startsWith(event)).reduce((sum, [, group]) => sum + (group.champion ?? 0) + (group['finals-lost'] ?? 0) + (group.defense ?? 0) + (group['title-lost'] ?? 0), 0) / PEOPLE / 2) * 100) / 100,
    crowned: Math.round(((seasons[`${event} challenge`]?.champion ?? 0) / PEOPLE / 2) * 100) / 100,
  }])),
};
console.log(JSON.stringify(result, null, 1));
if (process.argv.includes('--write')) writeFileSync(new URL('../../docs/results/today-meijin-strength.json', import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
