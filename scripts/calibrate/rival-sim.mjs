// 好敵手(docs/design/rival-design.mdの2章)が、何局目にできるかを数える。棋力の違う人が、棋力に合った世界で大会を何期も指したとする。
// 勝ち負けは2人のLvの差から決め、接戦は一定の割合で起きるとする(エンジンは動かさない)。組み合わせは、ゲームと同じくじ。
// 使い方: node scripts/calibrate/rival-sim.mjs [人数] [局数] [--write]   (--writeで docs/results/rival-pace.json へ書く)

import { writeFileSync } from 'node:fs';
import { applySeason, createCareer, nextEntry } from '../../src/core/events/ryuo/ryuo-career.mjs';
import { createSeason, recordUserGame, scaleById } from '../../src/core/events/ryuo/ryuo.mjs';
import { createRng } from '../../src/core/events/ryuo/ryuo-random.mjs';
import { applySeasonToRoster, createRoster } from '../../src/core/events/ryuo/ryuo-roster.mjs';
import { recommendedDifficulty, recommendedWorldLevel, winProbability } from '../../src/core/events/ryuo/ryuo-strength.mjs';
import { applyMeijinSeasonToRoster, autoJunniYear, joinJunni } from '../../src/core/world/junni-world.mjs';
import { createMeijinSeason, recordMeijinGame } from '../../src/core/events/meijin.mjs';
import { createTodayMatch, recordTodayGame, syncToday } from '../../src/core/events/today/today-match.mjs';
import { gamesOf, headToHead } from '../../src/core/events/head-to-head.mjs';
import { RIVAL_LIMIT, RIVAL_MARKS, RIVAL_SWAP_MARGIN, canBeRival, emptyRivals, isRival, isSeriesGame, noteRivalGame, syncRivals } from '../../src/core/events/rival.mjs';

const [PEOPLE = 40, GAMES = 120] = process.argv.slice(2).filter((arg) => /^\d+$/.test(arg)).map(Number);
/** 接戦になる割合(仮定)。 */
const CLOSE = 0.3;
const RATING = 60;
const START = '2027-01-02';

/** 1人が、ある遊び方でGAMES局指したときの好敵手。 @param {'ryuo' | 'meijin' | 'both' | 'today'} kind @param {number} person */
function play(kind, person) {
  const seed = 1000 + person * 37;
  const level = 5 + ((person * 7) % 30);
  const world = { difficulty: recommendedDifficulty(level), world: recommendedWorldLevel(level) };
  const rng = createRng(seed);
  let roster = createRoster({ seed, userGroup: 6 });
  let rivals = emptyRivals();
  const out = { first: 0, second: 0, at30: 0, at60: 0, atEnd: 0, swaps: 0, rivalGames: 0, left: 0, games: 0 };
  /** @type {Set<string>} */
  const everRival = new Set();
  /** 1局指す。 @param {any} season @param {string} event @param {Record<string, any>} seasons */
  const game = (season, event, seasons) => {
    const { pending } = season;
    const member = season.players[pending.opponentId];
    const win = rng.next() < winProbability(level * RATING, member.level * RATING);
    const record = (/** @type {string} */ id) => headToHead({ roster, ...seasons, rivals }, id);
    out.games += 1;
    if (gamesOf(record(member.id)) === 1 && !out.second && canBeRival(member)) out.second = out.games;
    if (isRival(rivals, member.id)) out.rivalGames += 1;
    const full = rivals.rivals.length === RIVAL_LIMIT;
    rivals = noteRivalGame(rivals, { member, event, win, close: rng.next() < CLOSE, series: isSeriesGame(pending), at: out.games, record });
    if (rivals.rivals.length && !out.first) out.first = out.games;
    for (const { id } of rivals.rivals) if (!everRival.has(id)) { everRival.add(id); out.swaps += Number(full); }
    if (out.games === 30) out.at30 = rivals.rivals.length;
    if (out.games === 60) out.at60 = rivals.rivals.length;
    return win ? 'win' : 'loss';
  };
  const settle = (/** @type {any} */ next, /** @type {Record<string, any>} */ seasons) => {
    const before = rivals.rivals.length;
    rivals = syncRivals(rivals, roster, next, (id) => headToHead({ roster, ...seasons, rivals }, id));
    out.left += before - rivals.rivals.length;
    roster = next;
  };
  if (kind === 'today') {
    const shared = { roster, world, userLevel: level };
    let state = createTodayMatch({ weekday: 6, today: START, seed, ...shared });
    while (out.games < GAMES) {
      const { date } = state.schedule;
      state = syncToday(state, { today: date, seed: seed * 7 + out.games, ...shared });
      state = recordTodayGame(state, game(state.run, 'today', {}), { day: date }).state;
    }
  } else {
    let career = createCareer();
    for (let no = 1; out.games < GAMES && no < 300; no += 1) {
      if (kind !== 'meijin') {
        let ryuo = createSeason({ ...nextEntry(career), settings: { ...world, scale: 3, revival: true }, userLevel: level, career, roster, seed: seed * 100 + no });
        while (ryuo.phase !== 'done' && out.games < GAMES) ryuo = recordUserGame(ryuo, game(ryuo, 'ryuo', { ryuo }));
        if (ryuo.phase !== 'done') break;
        career = applySeason(career, ryuo).career;
        const next = applySeasonToRoster(roster, ryuo, { userGroup: career.group, promote: scaleById(ryuo.settings.scale).promote });
        settle(autoJunniYear(next, createRng(seed + no)).roster, { ryuo });
      }
      if (kind !== 'ryuo') {
        roster = joinJunni(roster);
        let meijin = createMeijinSeason({ no: (roster.junni?.no ?? 0) + 1, league: roster.junni, roster, settings: { ...world, scale: 1 }, userLevel: level, seed: seed * 100 + no });
        while (meijin.phase !== 'done' && out.games < GAMES) meijin = recordMeijinGame(meijin, game(meijin, 'meijin', { meijin }));
        if (meijin.phase !== 'done') break;
        settle(applyMeijinSeasonToRoster(roster, meijin), { meijin });
      }
    }
  }
  out.atEnd = rivals.rivals.length;
  return out;
}

const pick = (/** @type {number[]} */ list, /** @type {number} */ share) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))];
const mean = (/** @type {number[]} */ list) => Math.round((list.reduce((sum, value) => sum + value, 0) / list.length) * 10) / 10;
/** @type {Record<string, any>} */
const result = { people: PEOPLE, games: GAMES, closeShare: CLOSE, rule: { marks: RIVAL_MARKS, limit: RIVAL_LIMIT, swapMargin: RIVAL_SWAP_MARGIN }, kinds: {} };
for (const kind of /** @type {const} */ (['ryuo', 'meijin', 'both', 'today'])) {
  const rows = Array.from({ length: PEOPLE }, (_, person) => play(kind, person));
  const first = rows.map((row) => row.first || GAMES + 1);
  result.kinds[kind] = {
    secondMeeting: pick(rows.map((row) => row.second || GAMES + 1), 0.5),
    firstRival: { fast10: pick(first, 0.1), median: pick(first, 0.5), slow10: pick(first, 0.9), none: rows.filter((row) => !row.first).length },
    rivalsAt30: mean(rows.map((row) => row.at30)), rivalsAt60: mean(rows.map((row) => row.at60)), rivalsAtEnd: mean(rows.map((row) => row.atEnd)),
    swaps: mean(rows.map((row) => row.swaps)), left: mean(rows.map((row) => row.left)),
    rivalGameShare: mean(rows.map((row) => (row.rivalGames / row.games) * 100)),
  };
  console.log(kind, JSON.stringify(result.kinds[kind]));
}
if (process.argv.includes('--write')) writeFileSync(new URL('../../docs/results/rival-pace.json', import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
