/**
 * 人間らしい手の選び方(docs/design/cpu-human-model-design.mdの17章)。
 *
 * 「その棋力の人が指しそうな度合い」(human-policy.mjsの確率)を土台に、「読んで気づく損」で重みを減らす。
 *   重み = 確率^focus × 好み × exp(−気づいた損 / tau)
 * 弱さは確率(棋力ごとの間違い方)から出るので、判断に乱数の誤差を足して負ける手を選ぶことはしない。
 * tauが小さいほど読みを信じる。tauが0なら読まずに、確率だけで指す。
 */
import { isKingAttacked, opponentOf, parseUsiMove } from "../rules/piece-movement.mjs";
import { playLight, replyLoss, stateFromSfen, value as pieceWorth } from "./logic-position.mjs";
import { comparableScore } from "./move-selection.mjs";
import { chooseMatingMove, moveLeaning } from "./cpu-move-choice.mjs";
import { createNaturalnessEvaluator } from "./move-naturalness.mjs";
import { analyzePosition } from "./position-awareness.mjs";
import { chanceHardReasons, threatHardReasons } from "./human-model.mjs";

/** @typedef {{ usi: string, probability: number }} Prediction */
/** @typedef {import("./human-policy-levels.mjs").HumanPolicySettings} HumanPolicySettings */

/** 候補に残す手。いちばん指しそうな手から足して、この確率に届くまで。 */
const COVERAGE = 0.97;
/** 候補に残す手の、確率の下限(100回に1回も指さない手は指さない)。 */
const FLOOR = 0.01;
/** 候補の数の上限。 */
const WIDTH = 12;
/** 1手で数える損の上限(勝ち負けが決まったあとの大きな数字で重みが潰れないように)。 */
const LOSS_CAP = 3000;
/** 好み(子供らしさ・棋風)で持ち上げる手の、もとの確率の下限。 */
const TASTE_FLOOR = 0.002;
/** 棋風(攻め・受け)が、その向きの手の選びやすさを変える度合い(対数)。 */
const STYLE_WEIGHT = 0.6;
/** 直前の自分の手を戻すだけの手の、選びやすさの倍率。 */
const SHUFFLE_SCALE = 0.1;
/** これより下の棋力では、往復と不成を整える(学習の資料より下へ伸ばした予測で出やすい癖)。 */
const TIDY_RATING = 1000;
/** 往復とみなす、さかのぼる自分の手の数。 */
const SHUFFLE_BACK = 3;
/** 決めてある作戦の手を指す割合。読んで損と分かるときと、残りは、ふだんどおりに選ぶ。 */
const PLAN_RATE = 0.92;
/** 見落としとして書き残す損(振り返りの説明)。 */
const OVERSIGHT_LOSS = 300;
/** 台無しの手の損。相手の大きな悪手として数える。 */
const RUIN_LOSS = 800;

/**
 * 予測から、考える候補を選ぶ(確率の高い順)。
 * @param {Prediction[]} predictions
 */
export function humanCandidates(predictions) {
  const picked = [];
  let total = 0;
  for (const entry of predictions) {
    if (picked.length && (total >= COVERAGE || entry.probability < FLOOR || picked.length >= WIDTH)) break;
    picked.push(entry);
    total += entry.probability;
  }
  return picked;
}

/** @param {{ usi: string, weight: number }[]} rows */
const normalized = (rows) => {
  const total = rows.reduce((sum, { weight }) => sum + weight, 0);
  return rows.map(({ usi, weight }) => ({ usi, probability: weight / total })).sort((a, b) => b.probability - a.probability);
};

/**
 * 弱い棋力の予測に出やすい、人間の弱さに見えない癖を整える。
 * 飛車・角・歩の「不成」は成る手に合わせ、最近の自分の手を戻すだけの手(金や飛車の往復)は選びにくくする。
 * @param {Prediction[]} predictions
 * @param {{ sfen: string, moveHistory: string[], rating: number }} context
 */
export function tidyPredictions(predictions, { sfen, moveHistory, rating }) {
  if (!(rating < TIDY_RATING)) return predictions;
  const { board, turn } = stateFromSfen(sfen);
  const inCheck = isKingAttacked(board, turn);
  const known = new Set(predictions.map(({ usi }) => usi));
  const own = moveHistory.filter((_, index) => (moveHistory.length - index) % 2 === 0).slice(-SHUFFLE_BACK).map((usi) => parseUsiMove(usi));
  const weights = new Map(predictions.map(({ usi, probability }) => [usi, probability]));
  for (const { usi, probability } of predictions) {
    const move = parseUsiMove(usi);
    if (!move?.from) continue;
    if (known.has(`${usi}+`) && ["P", "B", "R"].includes(board.get(move.from)?.kind ?? "")) {
      weights.set(`${usi}+`, (weights.get(`${usi}+`) ?? 0) + probability);
      weights.set(usi, 0);
    } else if (!inCheck && !board.has(move.to) && own.some((past) => past?.from === move.to && past.to === move.from)) {
      weights.set(usi, probability * SHUFFLE_SCALE);
    }
  }
  return normalized([...weights].map(([usi, weight]) => ({ usi, weight })));
}

/**
 * 覚えたての子供らしさを、確率に掛ける。取れる駒は喜んで取り、王手をかけたがるが、自分の駒が取られることには気づかない。
 * 気づかないのは「逃げる・守る手を選びにくくする」形にし、わざと取られる手は選ばせない。
 * @param {Prediction[]} predictions
 * @param {string} sfen
 * @param {Pick<HumanPolicySettings, "greedy" | "checks" | "unaware">} policy
 */
export function childlikePredictions(predictions, sfen, { greedy = 0, checks = 0, unaware = 0 }) {
  if (!(greedy > 0 || checks > 0 || unaware > 0)) return predictions;
  const state = stateFromSfen(sfen);
  const opponent = opponentOf(state.turn);
  // 王手を受ける手は、好みで選ばない。
  if (isKingAttacked(state.board, state.turn)) return predictions;
  const danger = unaware > 0 ? replyLoss({ ...state, turn: opponent }, 2) : 0;
  return normalized(predictions.map(({ usi, probability }) => {
    if (probability < TASTE_FLOOR) return { usi, weight: probability };
    const child = playLight(state, usi);
    if (!child) return { usi, weight: probability };
    const taken = state.board.get(parseUsiMove(usi)?.to ?? "");
    let taste = 0;
    if (taken) taste += greedy * (0.6 + pieceWorth(taken.kind) / 1000);
    if (checks > 0 && isKingAttacked(child.board, opponent)) taste += checks;
    if (danger >= 200 && !taken && danger - replyLoss(child, 2) >= 200) taste -= unaware;
    return { usi, weight: probability * Math.exp(taste) };
  }));
}

/** 重みつきの抽選。 @template {{ weight: number }} T @param {T[]} rows @param {() => number} random */
function pick(rows, random) {
  const total = rows.reduce((sum, { weight }) => sum + weight, 0);
  let rest = random() * total;
  for (const row of rows) {
    rest -= row.weight;
    if (rest < 0) return row;
  }
  return rows[0];
}

/**
 * 損の大きい手を指したとき、気づかなかったこと(振り返りの説明。aware-move-choice.mjsのoversightsと同じ形)。
 * @param {{ sfen: string, usi: string, moveHistory: string[], legalMoves: string[], ownMate: number }} input
 */
function missedThings({ sfen, usi, moveHistory, legalMoves, ownMate }) {
  const awareness = analyzePosition(sfen, { moveHistory, legalMoves, maxTimeMs: 80 });
  const state = stateFromSfen(sfen);
  const child = playLight(state, usi);
  const lastTo = parseUsiMove(moveHistory[moveHistory.length - 1] ?? "")?.to ?? "";
  const move = parseUsiMove(usi);
  const notes = /** @type {any[]} */ ([]);
  if (child && replyLoss(child, 2) >= OVERSIGHT_LOSS) {
    for (const threat of awareness.threats.filter(({ kind }) => kind === "capture")) {
      if (move?.from === threat.square) continue;
      notes.push({ kind: "hanging", square: threat.square, piece: state.board.get(threat.square)?.kind ?? "",
        attacker: state.board.get(threat.attackers[0])?.kind ?? "", hard: threatHardReasons(threat, lastTo) });
    }
  }
  for (const chance of awareness.chances.filter(({ kind }) => ["free-capture", "winning-capture"].includes(kind))) {
    const square = parseUsiMove(chance.moves[0])?.to ?? "";
    if (square === move?.to || notes.some((entry) => entry.kind === "free" && entry.square === square)) continue;
    notes.push({ kind: "free", square, piece: state.board.get(square)?.kind ?? "", hard: chanceHardReasons(chance, state.turn) });
  }
  if (ownMate) notes.push({ kind: "own-mate", plies: ownMate });
  return notes;
}

/**
 * 予測が使えれば、人間らしい手を選ぶ。使えないとき(読み込み前・読めない端末・policyのない強さ)はnullを返し、呼ぶ側は今までの選び方で指す。
 * @param {Omit<Parameters<typeof chooseHumanMove>[0], "predictions" | "policy" | "strength"> & {
 *   predict: ((request: { initialSfen?: string, moves: string[], rating: number, legalMoves: string[] }) => Promise<Prediction[] | null> | Prediction[] | null) | null | undefined,
 *   strength: { policy?: HumanPolicySettings } & Record<string, any>, initialSfen?: string }} options
 */
export async function tryHumanMove({ predict, strength, initialSfen, ...input }) {
  const { policy } = strength;
  if (!predict || !policy || !input.legalMoves.length) return null;
  const predictions = await predict({ ...(initialSfen ? { initialSfen } : {}), moves: input.moveHistory ?? [], rating: policy.rating, legalMoves: input.legalMoves });
  return predictions?.length ? chooseHumanMove({ ...input, predictions, policy, strength }) : null;
}

/**
 * @param {{ predictions: Prediction[] | null, policy: HumanPolicySettings, sfen: string, legalMoves: string[], moveHistory?: string[],
 *   strength?: { mateFinding?: any, style?: { attack: number } | null } & Record<string, any>,
 *   search?: { move?: string, candidates?: { rank: number, move: string, score?: any }[] } | null,
 *   planMove?: string | null, planScoreLossLimit?: number,
 *   verify?: ((moves: string[], nodes: number) => Promise<any>) | null, random?: () => number }} options
 *   searchは指す前の読み(詰み・作戦の手の損・見落としの記録に使う)、verifyは候補だけの読み
 */
export async function chooseHumanMove({ predictions, policy, sfen, legalMoves, moveHistory = [], strength = {}, search = null,
  planMove = null, planScoreLossLimit = 250, verify = null, random = Math.random }) {
  if (!predictions?.length) return null;
  const allowed = new Set(legalMoves);
  const known = (search?.candidates ?? []).filter(({ move }) => allowed.has(move));
  const rootBest = known.length ? Math.max(...known.map(({ score }) => comparableScore(score) ?? -Infinity)) : -Infinity;
  const rootLoss = (/** @type {string} */ usi) => {
    const value = comparableScore(known.find(({ move }) => move === usi)?.score);
    return value === undefined || !Number.isFinite(rootBest) ? undefined : rootBest - value;
  };
  const ownMate = known.reduce((shortest, { score }) => (score?.type === "mate" && score.value > 0 ? Math.min(shortest, score.value) : shortest), Infinity);
  const result = (/** @type {string} */ usi, /** @type {any} */ extra = {}) => {
    const loss = extra.loss ?? rootLoss(usi);
    const missedMate = Number.isFinite(ownMate) && !known.some(({ move, score }) => move === usi && score?.type === "mate" && score.value > 0) ? ownMate : 0;
    const missed = (loss ?? 0) >= OVERSIGHT_LOSS;
    return { move: usi, kind: "human", rank: known.find(({ move }) => move === usi)?.rank ?? 0, reason: "human", blunderKind: null,
      consideredMoves: [usi], ...extra, loss, ...((loss ?? 0) >= RUIN_LOSS && Math.abs(rootBest) <= 1500 ? { kind: "oversight" } : {}),
      oversights: missed ? missedThings({ sfen, usi, moveHistory, legalMoves, ownMate: missedMate }) : [] };
  };

  // 詰みを見つける確率を持つ相手(大会の棋士)は、見つけたら詰ます。
  const mating = known.length ? chooseMatingMove({ candidates: known, strength, random }) : null;
  if (mating && allowed.has(mating.move)) return result(mating.move, { reason: "mate" });

  const plan = planMove && allowed.has(planMove) ? planMove : null;
  if (plan && random() < PLAN_RATE) {
    let loss = rootLoss(plan);
    if (loss === undefined && verify && search?.move && strength.nodes) {
      const read = await verify([plan, search.move], strength.nodes);
      const value = (/** @type {string} */ usi) => comparableScore(read?.candidates?.find((/** @type {any} */ entry) => entry.move === usi)?.score);
      const planned = value(plan);
      if (planned !== undefined) loss = Math.max(0, (value(search.move) ?? planned) - planned);
    }
    if ((loss ?? 0) <= planScoreLossLimit) return result(plan, { reason: "plan", loss: loss ?? 0 });
  }

  const usable = predictions.filter(({ usi }) => allowed.has(usi));
  if (!usable.length) return null;
  const rows = humanCandidates(childlikePredictions(tidyPredictions(usable, { sfen, moveHistory, rating: policy.rating }), sfen, policy))
    .map((entry) => ({ ...entry, value: /** @type {number | undefined} */ (undefined), loss: 0, weight: 0 }));
  if (rows.length > 1 && verify && policy.tau && policy.nodes) {
    const read = await verify(rows.map(({ usi }) => usi), policy.nodes);
    const scores = new Map((read?.candidates ?? []).map((/** @type {any} */ { move, score }) => [move, comparableScore(score)]));
    for (const row of rows) row.value = scores.get(row.usi);
    // 詰みを見つけられなかった相手は、読みに出た自分の詰みも知らないものとして比べる。
    if (strength.mateFinding && strength.mateFinding.center !== Infinity) {
      const plain = rows.filter(({ usi }) => !(read?.candidates ?? []).some((/** @type {any} */ { move, score }) => move === usi && score?.type === "mate" && score.value > 0))
        .map(({ value }) => value ?? -Infinity);
      const ceiling = Math.max(...plain);
      if (Number.isFinite(ceiling)) for (const row of rows) if (row.value !== undefined) row.value = Math.min(row.value, ceiling);
    }
  }
  const best = Math.max(...rows.map(({ value }) => value ?? -Infinity));
  const attack = strength.style?.attack ?? 0;
  const evaluate = attack ? createNaturalnessEvaluator(sfen, { moveHistory }) : null;
  for (const row of rows) {
    // 読みが返らなかった手は、いちばん悪い損として比べる。
    row.loss = Number.isFinite(best) ? Math.min(LOSS_CAP, best - (row.value ?? best - LOSS_CAP)) : 0;
    const taste = evaluate ? STYLE_WEIGHT * attack * moveLeaning(evaluate(row.usi)) : 0;
    row.weight = row.probability ** (policy.focus || 1) * Math.exp(taste - (policy.tau ? row.loss / policy.tau : 0));
  }
  const chosen = pick(rows, random);
  return result(chosen.usi, { consideredMoves: rows.map(({ usi }) => usi), probability: chosen.probability,
    ...(chosen.value === undefined ? {} : { loss: chosen.loss }) });
}
