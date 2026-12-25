/**
 * 五人抜きの強さの確かめ(docs/design/gonin-nuki-design.mdの7章)。あなたの役をおすすめの強さのふつうのCPUが指し、くせ・Lvの足し引き・札・局面の偏りを数える。
 *
 *   node scripts/calibrate/gonin-selfplay.mjs --quirk check --user 20 --seconds 60 [--level 20] [--cards silver,hint] [--seed 1]
 *
 * --quirk くせのID(bossはくせなし)。--level 相手のLv(省くとあなたと同じ)。--cards 使う札(駒の札だけが盤に効く。CPUは閃きと待ったを使わない)。
 * --loss くせのために損をしてよい点数(省くと本番と同じ)。startsは局面ごとの[対局, 手番の側の勝ち]。結果は1行のJSON。いくつも並べて測るときは、1つずつ別のプロセスで動かす。
 */
import '../lib/ts-register.mjs';
import { Position } from 'tsshogi';

const { createNodeEngine, legalMoves, search, seededRandom } = await import('../lib/node-engine.mjs');
const { chooseLogicMove } = await import('../../src/core/ai/logic-ai.mjs');
const { chooseAwareMove } = await import('../../src/core/ai/aware-move-choice.mjs');
const { getStrengthSearchSettings, logicLevelOf } = await import('../../src/core/ai/strength-settings.mjs');
const { canBlunder, isBlunderChoice } = await import('../../src/core/ai/cpu-move-choice.mjs');
const { humanBlunderAllowance, noteHumanBlunder } = await import('../../src/core/ai/human-model.mjs');
const { comparableScore } = await import('../../src/core/ai/move-selection.mjs');
const { strengthValueOfLevel } = await import('../../src/core/events/pair/pair-think.mjs');
const { GONIN_STARTS } = await import('../../src/data/gonin-starts.mjs');
const { applyCards } = await import('../../src/core/events/gonin/gonin-cards.mjs');
const { QUIRK_LOSS, bendMove, quirkMoves } = await import('../../src/core/events/gonin/gonin-quirks.mjs');

const option = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
};
const quirk = option('quirk', 'boss');
const user = Number(option('user', 20));
const rival = Number(option('level', user));
const lossLimit = Number(option('loss', QUIRK_LOSS));
const cards = option('cards', '').split(',').filter(Boolean);
const until = Date.now() + Number(option('seconds', 60)) * 1000;
/** この手数を過ぎたら、差が大きく開いた対局をそこで決める(長い投了待ちを省く)。 */
const ADJUDICATE_FROM = 24;
const ADJUDICATE_SCORE = 3500;

const engine = await createNodeEngine();
/** ふだんのCPUの1手(対局画面と同じ選び方)。 */
async function cpuMove(level, blunders, sfen, moves, history, random, habit) {
  const value = strengthValueOfLevel(level);
  const strength = getStrengthSearchSettings(value);
  const logic = logicLevelOf(value);
  const read = logic === null || habit ? await search(engine, sfen, strength) : null;
  const bend = async (chosen) => {
    if (!habit) return chosen;
    total.turns += 1;
    const fits = quirkMoves(habit, sfen, moves);
    if (fits.length) total.chances += 1;
    const next = await bendMove({ quirk: habit, sfen, moves, chosen, history, random, candidates: read.candidates, lossLimit, research: (list, { nodes, multiPv }) => search(engine, sfen, { nodes, multiPv, searchMoves: list }) });
    if (next) total.bent += 1;
    if (fits.includes(next?.move ?? chosen)) total.shown += 1;
    return next?.move ?? chosen;
  };
  if (logic !== null) return bend(chooseLogicMove({ sfen, legalMoves: moves, moveHistory: history, level: logic, random }).move);
  const choice = await chooseAwareMove({
    strength, sfen, legalMoves: moves, moveHistory: history, random,
    search: read,
    verify: (list, nodes) => search(engine, sfen, { nodes, multiPv: list.length, searchMoves: list }),
    probe: (list, { nodes, multiPv }) => search(engine, `${sfen} moves ${list.join(' ')}`, { nodes, multiPv }),
    blunderAllowed: canBlunder(strength, blunders.b, history.length),
    blunderAllowance: humanBlunderAllowance(strength.human?.limit, blunders.h, history.length),
  }) ?? chooseLogicMove({ sfen, legalMoves: moves, moveHistory: history, level: 10, random });
  if (isBlunderChoice(choice)) blunders.b.push(history.length);
  blunders.h = noteHumanBlunder(blunders.h, history.length, choice?.blunderKind);
  return bend(choice.move);
}

const total = { games: 0, wins: 0, draws: 0, plies: 0, turns: 0, chances: 0, bent: 0, shown: 0 };
/** @type {Record<string, [number, number]>} */
const starts = {};
let seed = Number(option('seed', 1)) - 1;
while (Date.now() < until) {
  seed += 1;
  const random = seededRandom((seed + 1) * 7919);
  engine.newGame();
  // 59の局面を順に使う(種が違えば、始める所も違う)。
  const start = GONIN_STARTS[(seed * 7) % GONIN_STARTS.length];
  const position = Position.newBySFEN(applyCards(start.sfen, cards).sfen);
  const human = position.sfen.split(' ')[1] === 'b' ? 'black' : 'white';
  const history = [];
  const blunders = { you: { b: [], h: [] }, rival: { b: [], h: [] } };
  const repeated = new Map();
  let winner = 'draw';
  for (let ply = 0; ply < 220; ply += 1) {
    const sfen = position.sfen;
    const seat = (sfen.split(' ')[1] === 'b') === (human === 'black') ? 'you' : 'rival';
    const moves = legalMoves(position);
    if (!moves.length) { winner = seat === 'you' ? 'rival' : 'you'; break; }
    const move = await cpuMove(seat === 'you' ? user : rival, blunders[seat], sfen, moves, history, random, seat === 'rival' && quirk !== 'boss' ? quirk : '');
    position.doMove(position.createMoveByUSI(move));
    history.push(move);
    const key = position.sfen.split(' ').slice(0, 3).join(' ');
    repeated.set(key, (repeated.get(key) ?? 0) + 1);
    if (repeated.get(key) >= 4) break;
    if (ply >= ADJUDICATE_FROM && ply % 6 === 0) {
      const { candidates } = await search(engine, position.sfen, { nodes: 2500, multiPv: 1 });
      const score = comparableScore(candidates[0]?.score);
      if (score !== undefined && Math.abs(score) > ADJUDICATE_SCORE) {
        const next = seat === 'you' ? 'rival' : 'you';
        winner = score > 0 ? next : seat;
        break;
      }
    }
  }
  total.games += 1;
  total.plies += history.length;
  if (winner === 'you') total.wins += 1;
  if (winner === 'draw') total.draws += 1;
  const row = (starts[start.id] ??= [0, 0]);
  row[0] += 1;
  if (winner === 'you') row[1] += 1;
}
const share = (count, of) => (of ? Math.round(count / of * 100) : 0);
console.log(JSON.stringify({
  quirk, user, rival, cards, lossLimit, games: total.games, wins: total.wins, draws: total.draws,
  winRate: Math.round((total.wins + total.draws / 2) / total.games * 100), averagePlies: Math.round(total.plies / total.games),
  // くせに合う手があった割合・くせで手を替えた割合・合う手を指した割合(合う手があったうち)。
  chance: share(total.chances, total.turns), bent: share(total.bent, total.turns), shown: share(total.shown, total.chances), starts,
}));
process.exit(0);
