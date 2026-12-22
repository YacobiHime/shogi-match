// ロジックAI。Lv1〜10のCPUを、エンジンの探索を使わず、ルールだけで指させる。
// 強さは「何に気づけるか」で分ける。気づかなかった項目は点数に入らず、その手は見えていないのと同じになる。
// - 序盤: 決めた戦法・囲いの定跡手を指す。タダの駒や、取られそうな自分の駒に気づいたら、そちらを優先する。
// - 中盤: 駒得を狙う。取り合いは、駒を取る手だけを数手先まで読む(取る手の読み)。
// - 終盤: 王手と玉の周りへの利きを高く見る。詰み(1手・3手)に気づけば詰ます。相手の1手詰めに気づけば防ぐ。
// 設計は docs/design/logic-ai-design.md。強さの数値と自己対局の記録は docs/results/difficulty-calibration.md。

import { Position } from "tsshogi";
import { attackersOf, guardsSquare, isKingAttacked, opponentOf } from "../rules/piece-movement.mjs";
import { createNaturalnessEvaluator } from "./move-naturalness.mjs";
import { moveLeaning } from "./cpu-move-choice.mjs";
import { findMateLine } from "../problems/problem-solver";
import { visibleSacrificeUsi } from "./logic-search.mjs";
import { analyzePosition, perceptionForPosition } from "./position-awareness.mjs";

export const LOGIC_AI_MIN_LEVEL = 1;
export const LOGIC_AI_MAX_LEVEL = 10;
/**
 * 気づきの表のいちばん下(Lv0の点)。表示のLvの24級〜16級(2026-10-23。docs/design/level-ladder-design.mdの12章)は、
 * ロジックAIの小数のLv(0より大きく10まで)で指す。0の点は「動かし方を覚えたばかりの人」の気づき。
 */
export const LOGIC_AI_FLOOR_LEVEL = 0;

/** ロジックAIで指すレベルか。Lv0(読まずに自然さだけで指す)と、Lv11以上(エンジン)は使わない。 */
export function usesLogicAi(level) {
  return Number.isInteger(level) && level >= LOGIC_AI_MIN_LEVEL && level <= LOGIC_AI_MAX_LEVEL;
}

export { LOGIC_PIECE_VALUES } from "./logic-position.mjs";
import { HAND_KINDS, value, stateFromSfen, playLight, material, kingZonePressure, handPressureLoss } from "./logic-position.mjs";
import { moveExchange } from "../rules/exchange-eval.mjs";

/**
 * レベルごとの取り合いの見え方(exchange-eval.mjs)。見え方(mode)と、確かめる自分の駒の範囲(scope)。
 * - Lv1〜3: 相手の利きがあるかだけ見る。動かした駒と、気づいた当たりの駒だけ確かめる
 * - Lv4〜6: 利きの数を比べる。動かした駒が守っていた駒も確かめる
 * - Lv7〜10: 安い駒から順に取り合う。指したあと相手の利きがある自分の駒をすべて確かめる(裏の利き・ピンは見えない)
 * 取り合いの読みに気づかなかった局面(noticed.exchange)では、見え方を1段下げる。
 */
const EXCHANGE_VIEWS = Object.freeze([
  { upTo: 3, mode: "presence", scope: "moved" },
  { upTo: 6, mode: "count", scope: "defended" },
  { upTo: 10, mode: "see", scope: "all" },
]);
const SIMPLER_MODE = Object.freeze({ full: "see", see: "count", count: "presence", presence: "presence" });

/** @returns {{ mode: string, scope: string }} */
export function exchangeViewForLevel(level) {
  const view = EXCHANGE_VIEWS.find(({ upTo }) => level <= upTo) ?? EXCHANGE_VIEWS.at(-1);
  return { mode: view.mode, scope: view.scope };
}

/**
 * レベルごとの気づき。表の点(Lv0・1・3・5・8・10)の間は直線で補う。どれも「その局面で気づく確率」。
 * Lv0の点は、Lv1より弱い24級〜16級のために足した(タダの駒に半分も気づかず、取られる駒にはほぼ気づかない)。
 * - freeCapture: 駒を取る手の得に気づく
 * - hanging: 指したあと、相手に駒を取られることに気づく(取られそうな自分の駒を逃がすのも、これで決まる)
 * - exchange: 取り合いの損得(取り返し)まで読む
 * - threat: 次に駒を取れる狙い(当たり・両取り)を作ることに気づく
 * - mate1・mate3: 1手詰め・3手詰めに気づく
 * - defendMate: 相手の1手詰めに気づいて防ぐ
 * - followPlan: 序盤に、決めた定跡を守る
 * - temperature: 手の選び方のばらつき(点数の差がこれくらいなら、選ばれやすさが約2.7倍違う)
 */
const PERCEPTION_TABLE = Object.freeze({
  freeCapture: [0.2, 0.4, 0.6, 0.7, 0.71, 0.72],
  hanging: [0, 0.1, 0.3, 0.45, 0.47, 0.48],
  hangingLastMoveMajor: [0.4, 0.7, 0.8, 0.9, 0.95, 0.98],
  hangingLastMoveMinor: [0.15, 0.4, 0.55, 0.65, 0.72, 0.75],
  exchange: [0, 0, 0, 0.3, 0.45, 0.47],
  threat: [0, 0, 0, 0.2, 0.35, 0.4],
  mate1: [0, 0, 0, 0.3, 0.7, 0.9],
  mate3: [0, 0, 0, 0, 0, 0.3],
  defendMate: [0, 0, 0, 0.2, 0.6, 0.8],
  followPlan: [0.4, 0.6, 0.7, 0.8, 0.9, 0.95],
  temperature: [420, 280, 190, 150, 150, 150],
});
const PERCEPTION_LEVELS = [0, 1, 3, 5, 8, 10];

/** レベルの気づきの確率と、ばらつき。 */
export function logicPerception(level) {
  const lv = Math.min(LOGIC_AI_MAX_LEVEL, Math.max(LOGIC_AI_FLOOR_LEVEL, Number.isFinite(Number(level)) ? Number(level) : LOGIC_AI_MIN_LEVEL));
  let upper = PERCEPTION_LEVELS.findIndex((anchor) => anchor >= lv);
  if (upper <= 0) upper = Math.max(1, upper);
  const lower = upper - 1;
  const span = PERCEPTION_LEVELS[upper] - PERCEPTION_LEVELS[lower];
  const t = span ? (lv - PERCEPTION_LEVELS[lower]) / span : 0;
  const result = {};
  for (const [key, values] of Object.entries(PERCEPTION_TABLE)) {
    result[key] = Math.round((values[lower] + (values[upper] - values[lower]) * t) * 1000) / 1000;
  }
  return result;
}

/** この局面で、どの項目に気づくかを決める(くじ)。 */
export function rollPerception(perception, random = Math.random) {
  const noticed = {};
  for (const key of ["freeCapture", "hanging", "exchange", "threat", "mate1", "mate3", "defendMate", "followPlan"]) {
    noticed[key] = random() < perception[key];
  }
  // 取り合いの読みは、取られることに気づいたときだけ働く。
  noticed.exchange = noticed.exchange && noticed.hanging;
  return noticed;
}

// ---- 軽い局面(盤と持ち駒)

function handValue(hands, side) {
  return HAND_KINDS.reduce((sum, kind) => sum + (hands[side][kind] ?? 0) * value(kind), 0);
}

/** 局面の段階。序盤は定跡の手があるうち、終盤は相手玉に迫れるか、持ち駒が多いか、手数が進んだとき。 */
export function logicPhase({ state, ply, planMove }) {
  const me = state.turn;
  if (kingZonePressure(state.board, opponentOf(me)) >= 2 || handValue(state.hands, me) >= 1000 || ply >= 100) return "ending";
  if (planMove && ply < 40) return "opening";
  return "middle";
}

// ---- 点数付け

const PLAN_BONUS = 260;
const CHECK_BONUS = { opening: 20, middle: 40, ending: 120 };
const KING_PRESSURE_BONUS = { opening: 0, middle: 8, ending: 25 };
const OWN_KING_PENALTY = 18;
const NATURALNESS_SCALE = 80;
/** 定跡を外れるのは、ほかの手に、これ以上の具体的な得(駒得・狙い・王手)があるときだけ。 */
const PLAN_TACTIC_MARGIN = 200;
const THREAT_SHARE = 0.35;
const MATE_BONUS = 100000;
const MATED_PENALTY = 50000;

function childSfen(sfen, usi) {
  const position = Position.newBySFEN(sfen);
  const move = position?.createMoveByUSI(usi);
  if (!position || !move || !position.doMove(move)) return null;
  return position.sfen;
}

/**
 * 1つの候補の点数。noticedで気づいた項目だけを数える。fullは、気づきに関係なく本当の損得を見る(見落としの記録用)。
 */
function scoreMove(context, usi, noticed) {
  const { state, me, phase, planMove, naturalness, ownPressureBefore } = context;
  const child = playLight(state, usi);
  if (!child) return null;
  const before = material(state, me);
  const after = material(child, me);
  const captureGain = child.captured ? value(child.captured.kind) + value(child.captured.handKind) : 0;
  const promotionGain = after - before - captureGain;
  const parts = { capture: 0, promotion: promotionGain, reply: 0, threat: 0, check: 0, pressure: 0, king: 0, natural: 0, plan: 0, response: 0, style: 0 };
  if (captureGain && noticed.freeCapture) parts.capture = captureGain;
  // 指したあと、相手が取り合いで得をする自分の駒の損(取られる損)と、次に自分が取り合いで得をする相手の駒(狙い)。
  // マスごとの利きから取り合いを計算する(exchange-eval.mjs)。見え方はレベルで決まり、取り合いの読みに気づかなければ1段下がる。
  // 狙いには玉を数えない(王手した局面で「もう一度指せば玉が取れる」を狙いと数えると、どんな王手も大きな得に見えてしまう)。
  if (noticed.hanging || noticed.threat) {
    const view = noticed === FULL ? { mode: "full", scope: "all" } : context.exchangeView;
    // 直前の手で大駒に当たりがかかったときは、目立つので、取り合いの読みを省かない。
    const mode = noticed.exchange || context.majorThreat ? view.mode : SIMPLER_MODE[view.mode];
    const exchange = moveExchange(state, usi, { mode, scope: view.scope, watched: noticed.hanging ? context.watched : [] });
    if (noticed.hanging && exchange) {
      // 持ち歩を大駒の頭へ打たれる圧力は、取り合いを読める見え方だけが気づく。
      const handPressure = mode === "see" || mode === "full" ? handPressureLoss(child, me) : 0;
      parts.reply = -(exchange.risk + handPressure);
    }
    if (noticed.threat && exchange) parts.threat = exchange.threat * THREAT_SHARE;
  }
  const check = isKingAttacked(child.board, opponentOf(me));
  if (check) parts.check = CHECK_BONUS[phase];
  parts.pressure = kingZonePressure(child.board, opponentOf(me)) * KING_PRESSURE_BONUS[phase];
  parts.king = -Math.max(0, kingZonePressure(child.board, me) - ownPressureBefore) * OWN_KING_PENALTY;
  parts.natural = Math.log(Math.max(0.02, naturalness(usi))) * NATURALNESS_SCALE;
  if (noticed.hanging && context.responseMoves?.has(usi)) parts.response = 180;
  if (planMove === usi && noticed.followPlan) parts.plan = PLAN_BONUS;
  if (context.style?.attack) {
    const leaning = moveLeaning(context.evaluate(usi));
    if (leaning && Math.sign(context.style.attack) === leaning) parts.style = (context.styleBonusCap ?? 0) * Math.abs(context.style.attack);
  }
  const score = Object.values(parts).reduce((sum, part) => sum + part, 0);
  return { usi, score, parts, check, captureGain };
}

function softmaxPick(entries, temperature, random) {
  const top = Math.max(...entries.map(({ score }) => score));
  const weights = entries.map(({ score }) => Math.exp((score - top) / Math.max(1, temperature)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = random() * total;
  for (let index = 0; index < entries.length; index += 1) {
    roll -= weights[index];
    if (roll <= 0) return entries[index];
  }
  return entries.at(-1);
}

function reasonOf(entry, planMove) {
  const { parts } = entry;
  if (planMove === entry.usi && parts.plan > 0) return "plan";
  if (parts.capture >= 200) return "capture";
  if (parts.check > 0 && parts.pressure > 0) return "attack";
  if (parts.threat >= 100) return "threat";
  if (parts.check > 0) return "check";
  if (parts.promotion > 0) return "promote";
  return "natural";
}

const FULL = Object.freeze({ freeCapture: true, hanging: true, exchange: true, threat: false, followPlan: false });

/**
 * ロジックAIで1手を選ぶ。
 * @param {{
 *   sfen: string, legalMoves: string[], level: number, moveHistory?: string[], planMove?: string | null,
 *   random?: () => number, maxTimeMs?: number, temperature?: number, readDepth?: number,
 *   perceptionOverride?: Record<string, number>, style?: {attack: number}, styleBonusCap?: number,
 *   exchangeView?: { mode: string, scope: string },
 * }} options planMoveは、序盤の定跡の次の1手(なければnull)。
 * @returns {{ move: string, kind: 'logic', reason: string, missed: string[], phase: string, policy: 'take' | 'attack' | null, [key: string]: any } | null}
 */
export function chooseLogicMove({ sfen, legalMoves, level, moveHistory = [], planMove = null, random = Math.random, maxTimeMs = 600,
  temperature, readDepth, perceptionOverride, style, styleBonusCap, exchangeView }) {
  if (!legalMoves?.length) return null;
  const deadline = Date.now() + maxTimeMs;
  const perception = { ...logicPerception(level), ...perceptionOverride };
  const awareness = analyzePosition(sfen, { moveHistory, legalMoves, captureThreatsOnly: true,
    maxTimeMs: Math.min(120, Math.max(0, deadline - Date.now())) });
  const noticed = rollPerception(perceptionForPosition(perception, awareness), random);
  const state = stateFromSfen(sfen);
  const me = state.turn;
  const ply = moveHistory.length;
  const plan = planMove && legalMoves.includes(planMove) ? planMove : null;
  const phase = logicPhase({ state, ply, planMove: plan });
  const result = (move, reason, extra = {}) => ({ move, kind: "logic", reason, missed: [], phase, policy: null, noticed, ...extra });

  // 詰みに気づけば詰ます。
  const mateLine = (plies) => {
    if (plies > (readDepth ?? Infinity)) return null;
    if (Date.now() >= deadline) return null;
    const line = findMateLine(sfen, plies, { nodeLimit: plies > 1 ? 15000 : 4000, maxTimeMs: Math.min(plies > 1 ? 200 : 80, deadline - Date.now()) });
    return line && legalMoves.includes(line[0]) ? line : null;
  };
  if (noticed.mate1) {
    const line = mateLine(1);
    if (line) return result(line[0], "mate", { mate: 1 });
  }
  if (noticed.mate3) {
    const line = mateLine(3);
    if (line) return result(line[0], "mate", { mate: line.length });
  }

  const evaluator = createNaturalnessEvaluator(sfen, { moveHistory, simplicity: 0.6, planMoves: plan ? [plan] : [] });
  const memo = new Map();
  const evaluate = (usi) => {
    if (!memo.has(usi)) memo.set(usi, evaluator(usi));
    return memo.get(usi);
  };
  const naturalness = (usi) => evaluate(usi).weight;
  const responseMoves = new Set();
  const salient = awareness.threats.filter(({ kind, salience }) => kind === "capture" && salience !== "other");
  if (salient.length) {
    for (const usi of legalMoves) {
      const tags = evaluate(usi).tags;
      const child = playLight(state, usi);
      if (salient.some((threat) => (usi.startsWith(threat.square) && tags.includes("escape"))
        || guardsSquare(state.board, child.board, threat.square, me)
        || threat.attackers.some((square) => attackersOf(child.board, square, me).length > attackersOf(state.board, square, me).length))) responseMoves.add(usi);
    }
  }
  const context = {
    state, me, phase, planMove: plan, naturalness, deadline, responseMoves, readDepth, evaluate, style, styleBonusCap,
    exchangeView: exchangeView ?? exchangeViewForLevel(level),
    // 当たりに気づいた局面では、すでに当たりになっている自分の駒も確かめる。
    watched: awareness.threats.filter(({ kind }) => kind === "capture").map(({ square }) => square),
    majorThreat: awareness.threats.some(({ salience }) => salience === "last-move-major"),
    ownPressureBefore: kingZonePressure(state.board, me),
  };
  let entries = [];
  // 締切に達しても、先頭に並んだ無目的な手だけを評価して返さない。
  const purposefulMoves = legalMoves.filter((usi) => evaluate(usi).purposeful || usi === plan);
  for (const usi of purposefulMoves.length ? purposefulMoves : legalMoves) {
    if (entries.length && Date.now() >= deadline) break;
    const entry = scoreMove(context, usi, noticed);
    if (entry) entries.push(entry);
  }
  if (!entries.length) return result(legalMoves[0], "natural");

  let policy = null;
  if (noticed.hanging && entries.every(({ parts }) => parts.reply <= -600)) {
    policy = random() < takePolicyRateForLevel(level) ? "take" : "attack";
    for (const entry of entries) {
      const bonus = policy === "take" ? (entry.captureGain > 0 ? 250 : 0)
        : entry.parts.check + entry.parts.pressure + entry.parts.threat;
      entry.score += bonus;
    }
  }

  // 相手の1手詰めに気づけば、点数の高い候補から順に、詰まされない手かを確かめる。
  if (noticed.defendMate) {
    const ranked = [...entries].sort((a, b) => b.score - a.score);
    for (const entry of ranked.slice(0, 6)) {
      if (Date.now() > deadline) break;
      const next = childSfen(sfen, entry.usi);
      if (next && findMateLine(next, 1, { nodeLimit: 3000, maxTimeMs: Math.min(60, Math.max(0, deadline - Date.now())) })) entry.score -= MATED_PENALTY;
    }
  }

  // 見て分かる捨て駒(近くの相手の駒がただで取れる升へ、歩以外の駒を動かす・打つ手)は、人の弱い人もまず考えない。
  // 確率で候補から外す(docs/design/magic-move-design.mdの6章の4)。遠い駒で取られる手は外さず、見落としとして残す。
  const sacrifices = entries.filter(({ usi }) => visibleSacrificeUsi(sfen, usi));
  if (sacrifices.length && sacrifices.length < entries.length && random() < logicUglySkip()) {
    entries = entries.filter((entry) => !sacrifices.includes(entry));
  }

  // 序盤に定跡を守ると決めた局面では、気づいた得が定跡の手より大きくない限り、定跡の手を指す。
  const tactic = ({ parts }) => parts.capture + parts.reply + parts.threat + parts.promotion + parts.check + parts.response;
  const planEntry = plan && noticed.followPlan ? entries.find(({ usi }) => usi === plan) : null;
  const tempting = planEntry
    ? entries.some((entry) => entry !== planEntry && entry.score > -MATED_PENALTY / 2 && tactic(entry) - tactic(planEntry) >= PLAN_TACTIC_MARGIN)
    : true;
  const picked = planEntry && !tempting && planEntry.score > -MATED_PENALTY / 2
    ? planEntry
    : softmaxPick(entries, temperature ?? perception.temperature, random);
  // 見落としの記録。気づいていれば避けられた損や、取れたのに見逃した駒。
  const missed = [];
  const truth = scoreMove(context, picked.usi, FULL);
  if (!noticed.hanging && truth && truth.parts.reply <= -200) missed.push("hanging");
  if (!noticed.freeCapture) {
    const best = entries.reduce((most, entry) => Math.max(most, entry.captureGain), 0);
    if (best >= 400 && picked.captureGain < best) missed.push("free-capture");
  }
  const naturalReason = evaluate(picked.usi).tags.find((tag) => ["escape", "guard", "develop", "castle-build"].includes(tag));
  const reason = reasonOf(picked, plan);
  return { ...result(picked.usi, reason === "natural" && naturalReason ? naturalReason : reason), missed, policy,
    score: Math.round(picked.score), naturalnessEvaluation: evaluate(picked.usi) };
}

/** 受からない局面で取りに行く割合。Lv間は直線で補う。 */
/**
 * 見て分かる捨て駒を考えない確率(6章の4)。ロジックAIのLv(24級〜16級)はどれも将棋AI(論理)の低い能力に当たるので、
 * いつも0.9(reason-think.mjsのuglySkipのいちばん上)。Lvで変えると、上のLvほど捨て駒を多く指して、Lvの差が逆になる。
 */
export function logicUglySkip() {
  return LOGIC_UGLY_SKIP;
}
export const LOGIC_UGLY_SKIP = 0.9;

export function takePolicyRateForLevel(level) {
  const anchors = [[1, 0.9], [5, 0.7], [10, 0.5], [11, 0.48], [20, 0.3], [30, 0.1], [35, 0], [39, 0]];
  const lv = Math.max(1, Math.min(39, level));
  const upper = Math.max(1, anchors.findIndex(([l]) => l >= lv));
  const [lo, rate] = anchors[upper - 1];
  const [hi, next] = anchors[upper];
  return rate + (next - rate) * (lv - lo) / (hi - lo);
}
