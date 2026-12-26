/**
 * 1局の名前の割合と、対局中の山場の出る回数を数える(docs/design/game-climax-design.mdの6章)。近い強さのCPUどうしで詰みまで指し、
 * 先手と後手のそれぞれを「あなた」として名前を付ける。勝率は、対局画面のやこび姫の読みの代わりに、同じ深さの探索で全部の局面を読む。
 *
 *   node scripts/calibrate/game-names.mjs --seconds 300 [--low 5] [--high 40] [--gap 4] [--seed 1] [--save 対局の置き場所.jsonl]
 *   node scripts/calibrate/game-names.mjs --load 対局.jsonl [--load 対局2.jsonl]   (指し直さず、決まりを変えて数え直す)
 */
import '../lib/ts-register.mjs';
import fs from 'node:fs';
import { Position } from 'tsshogi';

const { createNodeEngine, legalMoves, search, seededRandom, STANDARD_SFEN } = await import('../lib/node-engine.mjs');
const { chooseLogicMove } = await import('../../src/core/ai/logic-ai.mjs');
const { chooseAwareMove } = await import('../../src/core/ai/aware-move-choice.mjs');
const { getStrengthSearchSettings, logicLevelOf } = await import('../../src/core/ai/strength-settings.mjs');
const { canBlunder, isBlunderChoice } = await import('../../src/core/ai/cpu-move-choice.mjs');
const { humanBlunderAllowance, noteHumanBlunder } = await import('../../src/core/ai/human-model.mjs');
const { strengthValueOfLevel } = await import('../../src/core/events/pair/pair-think.mjs');
const { playerWinRate } = await import('../../src/core/match/match-presence.mjs');
const { gameFacts } = await import('../../src/core/relay/kansenki-writer.mjs');
const climax = await import('../../src/core/match/game-climax.mjs');
const { gameNameOf } = await import('../../src/core/match/game-name.mjs');

const values = (name) => process.argv.flatMap((arg, index) => (arg === `--${name}` ? [process.argv[index + 1]] : []));
const option = (name, fallback) => values(name)[0] ?? fallback;
/** 局面を読む探索の量。 */
const READ_NODES = 12000;
const MAX_PLIES = 260;

/** ふだんのCPUの1手(対局画面と同じ選び方。weekly-selfplay.mjsと同じ)。 */
async function cpuMove(engine, level, blunders, sfen, moves, history, random) {
  const value = strengthValueOfLevel(level);
  const strength = getStrengthSearchSettings(value);
  const logic = logicLevelOf(value);
  if (logic !== null) return chooseLogicMove({ sfen, legalMoves: moves, moveHistory: history, level: logic, random }).move;
  const choice = await chooseAwareMove({
    strength, sfen, legalMoves: moves, moveHistory: history, random,
    search: await search(engine, sfen, strength),
    verify: (list, nodes) => search(engine, sfen, { nodes, multiPv: list.length, searchMoves: list }),
    probe: (list, { nodes, multiPv }) => search(engine, `${sfen} moves ${list.join(' ')}`, { nodes, multiPv }),
    blunderAllowed: canBlunder(strength, blunders.b, history.length),
    blunderAllowance: humanBlunderAllowance(strength.human?.limit, blunders.h, history.length),
  }) ?? chooseLogicMove({ sfen, legalMoves: moves, moveHistory: history, level: 10, random });
  if (isBlunderChoice(choice)) blunders.b.push(history.length);
  blunders.h = noteHumanBlunder(blunders.h, history.length, choice?.blunderKind);
  return choice.move;
}

/** 1局を詰みまで指す。scoresは、手数ごとの先手から見た勝率%。 */
async function play(engine, seed) {
  const random = seededRandom((seed + 1) * 7919);
  const low = Number(option('low', 5));
  const high = Number(option('high', 40));
  const gap = Number(option('gap', 4));
  const black = low + Math.floor(random() * (high - low + 1));
  const white = Math.max(0, Math.min(49, black + Math.round((random() * 2 - 1) * gap)));
  engine.newGame();
  const position = Position.newBySFEN(STANDARD_SFEN);
  const history = [];
  const scores = [];
  const blunders = [{ b: [], h: [] }, { b: [], h: [] }];
  const repeated = new Map();
  for (let ply = 0; ply < MAX_PLIES; ply += 1) {
    const { sfen } = position;
    const moves = legalMoves(position);
    if (!moves.length) return { seed, black, white, moves: history, scores, winner: ply % 2 ? 'black' : 'white' };
    const read = await search(engine, sfen, { nodes: READ_NODES, multiPv: 1 });
    const rate = playerWinRate(read.candidates[0]?.score);
    if (rate !== null) scores.push([ply, Math.round((ply % 2 ? 1 - rate : rate) * 1000) / 10]);
    const move = await cpuMove(engine, ply % 2 ? white : black, blunders[ply % 2], sfen, moves, history, random);
    position.doMove(position.createMoveByUSI(move));
    history.push(move);
    const key = position.sfen.split(' ').slice(0, 3).join(' ');
    repeated.set(key, (repeated.get(key) ?? 0) + 1);
    if (repeated.get(key) >= 4) return { seed, black, white, moves: history, scores, winner: null };
  }
  return null;
}

/** 片側を「あなた」として、対局中の山場をたどり、終局の名前を付ける。 */
function judge(game, color) {
  const mine = color === 'black' ? 0 : 1;
  const rates = new Map(game.scores.map(([ply, rate]) => [ply, color === 'black' ? rate : 100 - rate]));
  const facts = gameFacts(game.moves, { userColor: color }).moves;
  const siegeEnds = new Map(climax.siegesOf(facts).map((siege) => [siege.answer + 1, siege]));
  let state = climax.emptyClimax();
  const shown = [];
  const show = (kind, ply) => {
    if (!climax.canShowClimax(state, kind)) return;
    state = { ...state, shown: [...state.shown, kind] };
    shown.push([kind, ply]);
  };
  for (let ply = 1; ply < game.moves.length; ply += 1) {
    const rate = rates.get(ply) ?? null;
    if ((ply - 1) % 2 === mine) {
      if (climax.isReversal(state, ply, rate)) {
        state = { ...state, reversals: [...state.reversals, ply] };
        if (climax.hadPain(state, ply)) show('reversal', ply);
      }
      continue;
    }
    if (rate !== null) state = climax.noteClimaxRate(state, 'read', ply, rate);
    if (siegeEnds.has(ply) && rate !== null && climax.settleSiege({ ...state, siege: { ply, checks: siegeEnds.get(ply).checks } }, ply, rate).shown) show('siege', ply);
  }
  const win = game.winner ? game.winner === color : null;
  const name = gameNameOf({
    moves: game.moves, userColor: color, rates: climax.climaxRates(state), win, reason: game.winner ? 'checkmate' : 'repetition', reversal: state.reversals.length > 0,
  });
  return { win, name: name?.id ?? 'none', shown };
}

const games = values('load').flatMap((file) => fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((text) => JSON.parse(text)));
if (!games.length) {
  const engine = await createNodeEngine();
  const until = Date.now() + Number(option('seconds', 300)) * 1000;
  for (let seed = Number(option('seed', 1)); Date.now() < until; seed += 1) {
    const game = await play(engine, seed);
    if (!game) continue;
    games.push(game);
    if (option('save')) fs.appendFileSync(option('save'), `${JSON.stringify(game)}\n`);
  }
}
const count = { win: {}, loss: {}, draw: {} };
const bands = { 0: 0, 1: 0, 2: 0 };
const kinds = {};
let reversalWins = 0;
let reversalNamed = 0;
for (const game of games) {
  for (const color of /** @type {const} */ (['black', 'white'])) {
    const { win, name, shown } = judge(game, color);
    const side = count[win === null ? 'draw' : win ? 'win' : 'loss'];
    side[name] = (side[name] ?? 0) + 1;
    bands[shown.length] += 1;
    for (const [kind] of shown) kinds[kind] = (kinds[kind] ?? 0) + 1;
    if (win && shown.some(([kind]) => kind === 'reversal')) {
      reversalWins += 1;
      if (/comeback|flash/.test(name)) reversalNamed += 1;
    }
  }
}
const percent = (table) => {
  const total = Object.values(table).reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(Object.entries(table).sort((a, b) => b[1] - a[1]).map(([key, value]) => [key, `${value}(${Math.round(value / total * 100)}%)`]));
};
console.log(JSON.stringify({
  games: games.length, plies: Math.round(games.reduce((sum, { moves }) => sum + moves.length, 0) / Math.max(1, games.length)),
  win: percent(count.win), loss: percent(count.loss), draw: percent(count.draw), bandsPerGame: percent(bands), bandKinds: kinds, reversalWins, reversalNamed,
}, null, 2));
process.exit(0);
