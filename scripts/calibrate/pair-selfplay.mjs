/**
 * ペア将棋の強さの確かめ(docs/design/pair-shogi-design.mdの3-4)。あなたの役を同じLvのCPUが指し、勝率と連携の数を数える。
 *
 *   node scripts/calibrate/pair-selfplay.mjs --partner hanane --user 20 --rival 2 --seconds 60 [--offset 0] [--seed 1]
 *
 * --partner yakobihime・hanane・momoka。plainは、ふつうのCPUを相棒にする(比べるため)。
 * --rival 相手2人のLvから、あなたのLvを引いた差(pairRivalExtraを足したあとの、実際の差)。--offset 相棒のLvに足す数(試すとき)。
 * 3人を並べて測るときは、1つずつ別のプロセスで動かす(1つのエンジンは一度に1つの探索しかできない)。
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
const { thinkPairMove, strengthValueOfLevel } = await import('../../src/core/events/pair/pair-think.mjs');
const { pairMateLevel } = await import('../../src/core/events/pair/pair-choice.mjs');
const { pairLink } = await import('../../src/core/events/pair/pair-link.mjs');
const { pairSeat, isOurSeat } = await import('../../src/core/events/pair/pair-seats.mjs');

const option = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
};
const partner = option('partner', 'yakobihime');
const user = Number(option('user', 20));
const rival = user + Number(option('rival', 0));
const plain = partner === 'plain';
const mateLevel = (plain ? user : pairMateLevel(partner, user)) + Number(option('offset', 0));
const until = Date.now() + Number(option('seconds', 60)) * 1000;
/** この手数を過ぎたら、差が大きく開いた対局をそこで決める(長い投了待ちを省く)。 */
const ADJUDICATE_FROM = 90;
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

const total = { games: 0, wins: 0, draws: 0, plies: 0, links: {}, mateMoves: 0, mateMs: 0, maxMs: 0 };
let seed = Number(option('seed', 1)) - 1;
while (Date.now() < until) {
  seed += 1;
  const random = seededRandom((seed + 1) * 7919);
  engine.newGame();
  const human = total.games % 2 ? 'white' : 'black';
  const position = Position.newBySFEN(STANDARD_SFEN);
  const history = [];
  const blunders = Object.fromEntries(['user', 'mate', 'rival1', 'rival2'].map((seat) => [seat, { b: [], h: [] }]));
  const repeated = new Map();
  let expected = '';
  let winner = 'draw';
  for (let ply = 0; ply < 220; ply += 1) {
    const seat = pairSeat(ply, human);
    const ours = isOurSeat(seat);
    const sfen = position.sfen;
    const moves = legalMoves(position);
    if (!moves.length) { winner = ours ? 'rival' : 'us'; break; }
    let move;
    let nextExpected = '';
    if (seat === 'mate' && !plain) {
      const started = Date.now();
      const thought = await thinkPairMove({
        partner, level: mateLevel, sfen, legalMoves: moves, moveHistory: history, userMove: history.at(-2) ?? '', random, blunders: blunders.mate,
        search: (options) => search(engine, sfen, options),
        probe: (list, options) => search(engine, `${sfen} moves ${list.join(' ')}`, options),
      });
      const ms = Date.now() - started;
      total.mateMoves += 1;
      total.mateMs += ms;
      total.maxMs = Math.max(total.maxMs, ms);
      if (thought.blunders) blunders.mate = thought.blunders;
      move = thought.move;
      nextExpected = thought.expected ?? '';
    } else {
      move = await cpuMove(seat === 'user' ? user : seat === 'mate' ? mateLevel : rival, blunders[seat], sfen, moves, history, random);
    }
    position.doMove(position.createMoveByUSI(move));
    if (ours) {
      const link = pairLink({
        sfenBefore: sfen, usi: move, partnerMove: history.at(-2) ?? '', rivalMove: history.at(-1) ?? '',
        expected: seat === 'user' ? expected : '', checkmate: !legalMoves(position).length, ply: ply + 1,
      });
      if (link) total.links[link.id] = (total.links[link.id] ?? 0) + 1;
      expected = nextExpected;
    }
    history.push(move);
    const key = position.sfen.split(' ').slice(0, 3).join(' ');
    repeated.set(key, (repeated.get(key) ?? 0) + 1);
    if (repeated.get(key) >= 4) break;
    if (ply >= ADJUDICATE_FROM && ply % 6 === 0) {
      const { candidates } = await search(engine, position.sfen, { nodes: 2500, multiPv: 1 });
      const score = comparableScore(candidates[0]?.score);
      if (score !== undefined && Math.abs(score) > ADJUDICATE_SCORE) {
        winner = (score > 0) === isOurSeat(pairSeat(ply + 1, human)) ? 'us' : 'rival';
        break;
      }
    }
  }
  total.games += 1;
  total.plies += history.length;
  if (winner === 'us') total.wins += 1;
  if (winner === 'draw') total.draws += 1;
}
const links = Object.values(total.links).reduce((sum, count) => sum + count, 0);
console.log(JSON.stringify({
  partner, user, mate: mateLevel, rival, games: total.games, wins: total.wins, draws: total.draws,
  winRate: Math.round((total.wins + total.draws / 2) / total.games * 100),
  averagePlies: Math.round(total.plies / total.games), linksPerGame: Math.round(links / total.games * 10) / 10, links: total.links,
  mateMs: { average: Math.round(total.mateMs / Math.max(1, total.mateMoves)), max: total.maxMs },
}));
process.exit(0);
