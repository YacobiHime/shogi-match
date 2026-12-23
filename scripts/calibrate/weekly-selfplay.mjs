/**
 * 今週のお祭りの強さの確かめ(docs/design/weekly-festival-design.mdの4章)。あなたの役をおすすめの強さのCPUが指し、駒落ち・終盤戦・穴熊くずしの勝率を数える。
 *
 *   node scripts/calibrate/weekly-selfplay.mjs --rule handicap --slot even --user 20 --seconds 60 [--level 24] [--seed 1]
 *
 * --rule handicap・endgame・anaguma。ほかの週(平手)は、Lvの差がそのまま強さの差なので数えない。
 * --level 相手のLv(省くと、weeklyLevelの値)。いくつも並べて測るときは、1つずつ別のプロセスで動かす。
 */
import '../lib/ts-register.mjs';
import { Position } from 'tsshogi';

const { createNodeEngine, legalMoves, search, seededRandom, STANDARD_SFEN } = await import('../lib/node-engine.mjs');
const { chooseLogicMove } = await import('../../src/core/ai/logic-ai.mjs');
const { chooseAwareMove } = await import('../../src/core/ai/aware-move-choice.mjs');
const { getStrengthSearchSettings, logicLevelOf } = await import('../../src/core/ai/strength-settings.mjs');
const { canBlunder, isBlunderChoice } = await import('../../src/core/ai/cpu-move-choice.mjs');
const { humanBlunderAllowance, noteHumanBlunder } = await import('../../src/core/ai/human-model.mjs');
const { comparableScore } = await import('../../src/core/ai/move-selection.mjs');
const { strengthValueOfLevel } = await import('../../src/core/events/pair/pair-think.mjs');
const { handicapById } = await import('../../src/core/match/learning-setup.mjs');
const { weeklyLevel, weeklyRule } = await import('../../src/core/events/weekly/weekly-rules.mjs');
const { weeklyStart } = await import('../../src/core/events/weekly/weekly-start.mjs');

const option = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
};
const rule = weeklyRule(option('rule', 'handicap'));
const slot = /** @type {import('../../src/core/events/weekly/weekly-rules.mjs').WeeklySlot} */ (option('slot', 'even'));
const user = Number(option('user', 20));
const rival = Number(option('level', weeklyLevel(rule, slot, user, 49)));
const until = Date.now() + Number(option('seconds', 60)) * 1000;
/** この手数を過ぎたら、差が大きく開いた対局をそこで決める(長い投了待ちを省く)。 */
const ADJUDICATE_FROM = 60;
const ADJUDICATE_SCORE = 3500;

const engine = await createNodeEngine();
/** ふだんのCPUの1手(対局画面と同じ選び方)。 */
async function cpuMove(level, blunders, sfen, moves, history, random) {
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

const total = { games: 0, wins: 0, draws: 0, plies: 0, startScore: 0 };
let seed = Number(option('seed', 1)) - 1;
while (Date.now() < until) {
  seed += 1;
  const random = seededRandom((seed + 1) * 7919);
  engine.newGame();
  const start = await weeklyStart(rule, slot, seed * 104729);
  const human = rule.handicaps ? 'black' : start?.color ?? (seed % 2 ? 'white' : 'black');
  const position = Position.newBySFEN(rule.handicaps ? handicapById(rule.handicaps[slot]).sfen : start?.sfen ?? STANDARD_SFEN);
  const first = await search(engine, position.sfen, { nodes: 60000, multiPv: 1 });
  const side = position.sfen.split(' ')[1] === 'b' ? 'black' : 'white';
  total.startScore += Math.max(-2000, Math.min(2000, comparableScore(first.candidates[0]?.score) ?? 0)) * (side === human ? 1 : -1);
  const history = [];
  const blunders = { you: { b: [], h: [] }, rival: { b: [], h: [] } };
  const repeated = new Map();
  let winner = 'draw';
  for (let ply = 0; ply < 220; ply += 1) {
    const sfen = position.sfen;
    const seat = (sfen.split(' ')[1] === 'b') === (human === 'black') ? 'you' : 'rival';
    const moves = legalMoves(position);
    if (!moves.length) { winner = seat === 'you' ? 'rival' : 'you'; break; }
    const move = await cpuMove(seat === 'you' ? user : rival, blunders[seat], sfen, moves, history, random);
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
}
console.log(JSON.stringify({
  rule: rule.id, slot, user, rival, games: total.games, wins: total.wins, draws: total.draws,
  winRate: Math.round((total.wins + total.draws / 2) / total.games * 100),
  averagePlies: Math.round(total.plies / total.games), startScore: Math.round(total.startScore / total.games),
}));
process.exit(0);
