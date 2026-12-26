/**
 * 覚えている棋士の「研究」の強さの確かめ(docs/design/opponent-memory-design.mdの6章)。
 * あなたの役は、いつも同じ形(四間飛車か角換わり)を指す、相手と同じLvのCPU(作戦の手は、損が大きくなければ必ず指す)。相手の作戦の選び直しと、序盤の当たり外れの効き方を本番と同じ関数で動かし、勝率を数える。
 *
 *   node scripts/calibrate/research-selfplay.mjs --condition hit --form shiken --level 20 --seconds 60 [--seed 1] [--games 40] [--trace]
 *
 * --condition none(研究なし)・hit(あなたの形を研究)・miss(もう1つの形を研究)。
 * --form shiken(四間飛車)・kakugawari(角換わり)。同じ種なら、3つの条件で相手の得意戦法と先後が同じ。
 */
import '../lib/ts-register.mjs';
import fs from 'node:fs';
import { Position } from 'tsshogi';

const { createNodeEngine, legalMoves, projectRoot, search, seededRandom, STANDARD_SFEN } = await import('../lib/node-engine.mjs');
const { chooseLogicMove } = await import('../../src/core/ai/logic-ai.mjs');
const { chooseAwareMove } = await import('../../src/core/ai/aware-move-choice.mjs');
const { getStrengthSearchSettings, strengthPresetFor } = await import('../../src/core/ai/strength-settings.mjs');
const { canBlunder, isBlunderChoice } = await import('../../src/core/ai/cpu-move-choice.mjs');
const { humanBlunderAllowance, noteHumanBlunder } = await import('../../src/core/ai/human-model.mjs');
const { comparableScore } = await import('../../src/core/ai/move-selection.mjs');
const { shouldUseCpuOpening } = await import('../../src/core/ai/cpu-opening-repertoire.mjs');
const { strengthValueOfLevel } = await import('../../src/core/events/pair/pair-think.mjs');
const { isStandaloneOpening, nextOpeningPlanMove, openingGuideScoreLossLimit, openingUrgentResponse } = await import('../../src/core/opening/opening-guide.mjs');
const { createFormationState, detectFormationSnapshot, formationMove, formationNamesFromState, updateFormationState } = await import('../../src/core/opening/formation-tracker.mjs');
const { createRepertoire, pickGameStyle } = await import('../../src/core/events/ryuo/ryuo-repertoire.mjs');
const { openingEntry } = await import('../../src/core/opening/opening-usage.mjs');
const { createRng } = await import('../../src/core/events/ryuo/ryuo-random.mjs');
const { applyCharacter, characterSituation, rookStyleOf } = await import('../../src/core/world/player-character.mjs');
const { gameForm, judgeResearch, researchStyle, researchedCharacter } = await import('../../src/core/events/opponent-memory.mjs');
const { parseSfenState } = await import('../../src/core/rules/piece-movement.mjs');

const option = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
};
const condition = option('condition', 'hit');
const form = option('form', 'shiken');
const level = Number(option('level', 20));
/** 1局ごとの指し手と形の判定も出す(調べるとき)。 */
const trace = process.argv.includes('--trace');
/** この局数で終える(同じ種の列を、3つの条件で同じ数だけ回すため)。 */
const maxGames = Number(option('games', Infinity));
const until = Date.now() + Number(option('seconds', 60)) * 1000;
/** この手数を過ぎたら、差が大きく開いた対局をそこで決める(長い投了待ちを省く)。 */
const ADJUDICATE_FROM = 60;
const ADJUDICATE_SCORE = 3500;

/** あなたの形と、相手が覚えている形。 */
const FORMS = {
  shiken: { style: openingEntry('shiken', 'mino'), memory: { rook: 'ranging', rookName: '四間飛車', battle: '', form: '四間飛車' } },
  kakugawari: { style: openingEntry('kakugawari-kg', ''), memory: { rook: 'static', rookName: '', battle: '角換わり', form: '角換わり' } },
};
const other = form === 'shiken' ? 'kakugawari' : 'shiken';
const research = condition === 'none' ? null : { ...FORMS[condition === 'hit' ? form : other].memory, gameNo: 0, sameSeries: false };

const master = JSON.parse(fs.readFileSync(`${projectRoot}/src/data/hiragana_suisho_formations.json`, 'utf8'));
const engine = await createNodeEngine();
const value = strengthValueOfLevel(level);
const base = getStrengthSearchSettings(value);
const { skill } = strengthPresetFor(value);

/** 作戦の次の手(対局画面のstrategyMoveと同じ。相手に合わせた組み替えは省く)。 */
function planMove(style, color, sfen, history, legal, formation, lastCapture) {
  const mine = history.filter((_, index) => (index % 2 === 0) === (color === 'black'));
  const theirs = history.filter((_, index) => (index % 2 === 0) !== (color === 'black'));
  const inCheck = false;
  if (!shouldUseCpuOpening({ ply: history.length, cpuMoveCount: mine.length, inCheck, lastMoveWasCapture: lastCapture })) return null;
  const castleId = isStandaloneOpening(style.strategy, 'strategy') ? '' : style.castle;
  const urgent = openingUrgentResponse({ strategyId: style.strategy, color, moveHistory: history, legalMoves: legal });
  if (urgent) return { usi: urgent.usi, phase: 'strategy' };
  return nextOpeningPlanMove({
    strategyId: style.strategy, castleId, color, playedMoves: mine, opponentMoves: theirs, moveHistory: history, legalMoves: legal, currentSfen: sfen,
    detectedFormations: formationNamesFromState(formation, color), opponentFormations: formationNamesFromState(formation, color === 'black' ? 'white' : 'black'),
  }) ?? null;
}

/** ふだんのCPUの1手(対局画面と同じ選び方)。 */
async function cpuMove({ steadyPlan, character, style, color, blunders, sfen, moves, history, random, formation, lastCapture }) {
  const situation = character ? characterSituation({ sfen, ply: history.length }) : null;
  const settings = (advantage) => (character ? applyCharacter(base, character, { ...situation, advantage }, { skill }) : base);
  const first = settings();
  const found = await search(engine, sfen, first);
  const strength = settings(comparableScore(found.candidates.find(({ rank }) => rank === 1)?.score));
  const plan = planMove(style, color, sfen, history, moves, formation, lastCapture);
  const allowed = plan && moves.includes(plan.usi) ? plan.usi : null;
  // あなたの役は、決めた形をいつも指す人。作戦の手は、損が大きくなければ必ず指す(ふだんのCPUは、作戦から逸れることがある)。
  if (steadyPlan && allowed) {
    const limit = openingGuideScoreLossLimit(style.strategy, plan.phase) * first.openingPlanScoreScale;
    const best = comparableScore(found.candidates.find(({ rank }) => rank === 1)?.score);
    const mine = found.candidates.find(({ move }) => move === allowed) ?? (await search(engine, sfen, { nodes: first.nodes, multiPv: 1, searchMoves: [allowed] })).candidates[0];
    const score = comparableScore(mine?.score);
    if (best !== undefined && score !== undefined && best - score <= limit) return allowed;
  }
  const choice = await chooseAwareMove({
    strength, sfen, legalMoves: moves, moveHistory: history, random, search: found,
    planMove: allowed, planScoreLossLimit: Math.min(openingGuideScoreLossLimit(style.strategy, plan?.phase ?? 'strategy') * first.openingPlanScoreScale, first.maxScoreLoss),
    verify: (list, nodes) => search(engine, sfen, { nodes, multiPv: list.length, searchMoves: list }),
    probe: (list, { nodes, multiPv }) => search(engine, `${sfen} moves ${list.join(' ')}`, { nodes, multiPv }),
    blunderAllowed: canBlunder(strength, blunders.b, history.length),
    blunderAllowance: humanBlunderAllowance(strength.human?.limit, blunders.h, history.length),
  }) ?? chooseLogicMove({ sfen, legalMoves: moves, moveHistory: history, level: 10, random, planMove: allowed });
  if (isBlunderChoice(choice)) blunders.b.push(history.length);
  blunders.h = noteHumanBlunder(blunders.h, history.length, choice?.blunderKind);
  return choice.move;
}

const total = { games: 0, wins: 0, draws: 0, plies: 0, hit: 0, miss: 0, verdictPly: 0, score30: 0, scored: 0 };
let seed = Number(option('seed', 1)) - 1;
while (Date.now() < until && total.games < maxGames) {
  seed += 1;
  const random = seededRandom((seed + 1) * 7919);
  const rng = createRng(seed * 104729);
  engine.newGame();
  const opponent = { repertoire: createRepertoire(rng, 3), character: { attack: Math.round((rng.next() * 1.2 - 0.6) * 100) / 100, traits: [] } };
  const human = seed % 2 ? 'white' : 'black';
  const rivalColor = human === 'black' ? 'white' : 'black';
  const usual = pickGameStyle(rng, opponent.repertoire, { color: rivalColor });
  const styles = { you: FORMS[form].style, rival: research ? researchStyle(createRng(seed), opponent, rivalColor, research) : usual };
  const position = Position.newBySFEN(STANDARD_SFEN);
  const history = [];
  const blunders = { you: { b: [], h: [] }, rival: { b: [], h: [] } };
  const repeated = new Map();
  let formation = createFormationState();
  let verdict = null;
  let lastCapture = false;
  let winner = 'draw';
  for (let ply = 0; ply < 220; ply += 1) {
    const sfen = position.sfen;
    const color = sfen.split(' ')[1] === 'b' ? 'black' : 'white';
    const seat = color === human ? 'you' : 'rival';
    const moves = legalMoves(position);
    if (!moves.length) { winner = seat === 'you' ? 'rival' : 'you'; break; }
    if (ply === 30) {
      const { candidates } = await search(engine, sfen, { nodes: 30000, multiPv: 1 });
      const score = comparableScore(candidates[0]?.score);
      if (score !== undefined) { total.score30 += Math.max(-1500, Math.min(1500, score)) * (seat === 'you' ? 1 : -1); total.scored += 1; }
    }
    if (research && !verdict && seat === 'rival') {
      verdict = judgeResearch(research, { formation, color: human, ply, rookHome: rookStyleOf(parseSfenState(sfen).board, human) === 'static' });
      if (verdict) { total[verdict.kind] += 1; total.verdictPly += ply; }
    }
    const usi = await cpuMove({
      steadyPlan: seat === 'you',
      character: seat === 'rival' ? researchedCharacter(opponent.character, verdict) : null, style: styles[seat], color, blunders: blunders[seat], sfen, moves, history, random, formation, lastCapture,
    });
    const move = position.createMoveByUSI(usi);
    lastCapture = Boolean(move.capturedPieceType);
    position.doMove(move);
    history.push(usi);
    if (history.length <= 60) formation = updateFormationState(formation, detectFormationSnapshot(position.sfen, master), formationMove(position.sfen, history.length));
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
  if (trace) console.error(JSON.stringify({ seed, human, winner, verdict, form: gameForm(formation, human), you: formation[human], battle: formation.battle, plan: styles, moves: history.slice(0, 34).join(' ') }));
  total.games += 1;
  total.plies += history.length;
  if (winner === 'you') total.wins += 1;
  if (winner === 'draw') total.draws += 1;
}
const judged = total.hit + total.miss;
console.log(JSON.stringify({
  condition, form, level, seed: Number(option('seed', 1)), games: total.games, wins: total.wins, draws: total.draws,
  winRate: Math.round((total.wins + total.draws / 2) / total.games * 1000) / 10, averagePlies: Math.round(total.plies / total.games),
  verdicts: { hit: total.hit, miss: total.miss, ply: judged ? Math.round(total.verdictPly / judged) : null },
  scoreAt30: total.scored ? Math.round(total.score30 / total.scored) : null,
}));
process.exit(0);
