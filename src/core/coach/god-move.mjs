import { Position } from "tsshogi";
import { enumerateLegalMoves, STANDARD_SFEN } from "../../board/game-state";

import { OBVIOUS_MOVE_TAGS as OBVIOUS_TAGS, createNaturalnessEvaluator } from "../ai/move-naturalness.mjs";
import { winRate } from "../ai/move-selection.mjs";

export { winRate };

/**
 * 神の一手の判定。対局中のやこび姫の褒め言葉と、棋譜解析（対局後・図鑑）の両方で使う。
 *
 * 神の一手は、羽生善治の▲5二銀のような「気付くのが難しく、勝敗を分ける手」とする。
 * すべてを満たす手を神の一手の候補にする。
 * 1. 取り返しや、合法手が2手以下の局面の手ではない（誰でも指す手を除く）。
 * 2. 駒を取る・取られそうな駒を逃げる・王手の駒を取る・紐の付いた駒で相手の駒に当てる、といった
 *    当たり前の手ではない（obvious。捨て駒は除く）。
 * 3. 深い読みの最善手で、次善手より勝率で20ポイント以上良い（捨て駒なら15ポイント以上）。
 * 4. 勝敗を分ける。最善手と次善手で、形勢の段階（負け・不明・勝ち）が変わる。
 *    互角の序盤で、少し良くなるだけの手は対象にしない。
 *    ただし、詰ませる手（次善手では詰まない）は、勝っている局面の決め手でも勝敗を決める手とし、3と4を問わない。
 * 5. 浅い読みでは見えない（候補に入らないか、浅い読みの最善より300以上低い）。
 *    または、浅い読みでまだ詰みが見えていない局面での捨て駒か、人の目に悪く見える手（ugly-move.mjs。手損・利きの悪い駒打ち・悪形。
 *    docs/design/magic-move-design.mdの4章）。悪く見える手は人が最初から考えないので、見つけにくい。
 * 棋譜解析では、候補のうち強さ（勝率差と、見つけにくさ・捨て駒の加点の合計）の上位3手だけを神の一手と表示する。
 */

/** 次善手との勝率差（ポイント）の下限。 */
export const GOD_MOVE_MIN_WINRATE_GAP = 20;
/** 捨て駒のときの勝率差の下限。捨て駒は見つけにくいので緩める。 */
export const GOD_MOVE_SACRIFICE_MIN_WINRATE_GAP = 15;
/** 勝率がこれ以上なら「勝ち」、LOSE以下なら「負け」の段階とする。最善手と次善手で段階が変わる手だけを選ぶ。 */
export const GOD_MOVE_WINNING_RATE = 65;
export const GOD_MOVE_LOSING_RATE = 35;
/** 浅い読みで最善手より何点低く見えていれば「先まで読まないと気付けない」とするか。 */
export const GOD_MOVE_SHALLOW_DEFICIT = 300;
/** 浅い読みで見えない手と、捨て駒の強さへの加点（勝率ポイント）。 */
export const GOD_MOVE_HIDDEN_BONUS = 10;
export const GOD_MOVE_SACRIFICE_BONUS = 10;
/** 詰ませる決め手の強さへの加点。勝率差は小さくても、勝負を決めた手として順位を上げる。 */
export const GOD_MOVE_MATE_BONUS = 20;
/** 悪く見える手の強さへの加点。種類が2つ以上なら大きくする(docs/design/magic-move-design.mdの4章)。 */
export const GOD_MOVE_UGLY_BONUS = 10;
export const GOD_MOVE_UGLY_MULTI_BONUS = 15;
/** 表示の名前。羽生マジックなどに替えるときは、この1つを替える(4章)。 */
export const GOD_MOVE_NAME = "神の一手";
/** 棋譜解析で神の一手と表示する1局あたりの上限。 */
export const GOD_MOVE_LIMIT = 3;

/**
 * 人間の指し手の予測(human-policy.mjs)を使う神の一手の判定(docs/design/magic-move-design.mdの10章)。
 * 「強い人でもまず選ばないのに、いちばん良い手」だけを神の一手とする。予測が使えるときは、上の判定の代わりにこちらを使う。
 */
/** 予測に渡す「強い人」の棋力(将棋倶楽部24のレーティング。予測モデルで使えるほぼ上限)。 */
export const STRONG_HUMAN_RATING = 2700;
/** 予測を使わない序盤の手数(平手の初めから指した対局だけ)。定跡の珍しい手を、神の一手と呼ばないため。 */
const HUMAN_OPENING_PLIES = 20;
/** 予測で見はじめる手数。 @param {string | undefined} initialSfen */
export const humanJudgeFrom = (initialSfen) => (!initialSfen || initialSfen === STANDARD_SFEN ? HUMAN_OPENING_PLIES + 1 : 1);
/** 強い人がその手を選ぶ確率の上限と、そのときに要る得(人がふつうに指したときの勝率との差。ポイント)。 */
export const GOD_HUMAN_PROBABILITY = 0.01;
export const GOD_HUMAN_MIN_GAIN = 20;
/** もっと見つけにくい手(1000人に1人未満)は、得が小さくても認める。勝っている局面の▲5二銀がここに入る。 */
export const GOD_HUMAN_RARE_PROBABILITY = 0.001;
export const GOD_HUMAN_RARE_MIN_GAIN = 10;
/** いちばん良い手との勝率の差が、これ以内なら最善とみなす(読みのぶれの分)。 */
export const GOD_HUMAN_BEST_MARGIN = 3;
/** 指したあとの勝率がこれより低い手(負けの局面の粘り)は、神の一手としない。 */
export const GOD_HUMAN_MIN_RATE = 35;
/** エンジンが選んだ手より勝率がこれ以上高ければ、AIも見落とした手とする。 */
export const GOD_HUMAN_UNSEEN_GAP = 10;
/** 1000人に1人未満の手と、AIも見落とした手の、強さへの加点。 */
export const GOD_HUMAN_RARE_BONUS = 20;
export const GOD_HUMAN_UNSEEN_BONUS = 20;

/**
 * 強い人がまず選ばない最善手か。勝率はどれも指した側から見た値(0〜100)。
 * @param {{
 *   move: string,
 *   probability: number,
 *   ownRate?: number,
 *   human?: readonly { usi: string, probability: number }[],
 *   candidates?: readonly { move: string, score?: { type: string, value: number } }[],
 *   engineBest?: { move: string, score?: { type: string, value: number } },
 *   firstLook?: { move: string, score?: { type: string, value: number } },
 * }} input
 * ownRateは指したあとの局面を読んだ勝率、humanは強い人が指しそうな手、candidatesはそれらを並べて読んだ結果、
 * engineBestはエンジンがいちばん深く読んで選んだ手、firstLookはいちばん浅く読んで選んだ手(AIも見落とした手かに使う)。
 */
export function judgeGodMoveByHuman({ move, probability, ownRate, human = [], candidates = [], engineBest, firstLook = engineBest }) {
  if (!move || !(probability < GOD_HUMAN_PROBABILITY)) return null;
  const rates = new Map(candidates.map(({ move: usi, score }) => [usi, winRate(score)]));
  const own = ownRate ?? rates.get(move);
  if (!Number.isFinite(own) || own < GOD_HUMAN_MIN_RATE) return null;
  let weight = 0;
  let sum = 0;
  for (const { usi, probability: chance } of human) {
    if (usi === move || !Number.isFinite(rates.get(usi))) continue;
    weight += chance;
    sum += chance * rates.get(usi);
  }
  if (!(weight > 0)) return null;
  const engineRate = engineBest && engineBest.move !== move ? winRate(engineBest.score) : -Infinity;
  const others = [...rates].filter(([usi]) => usi !== move).map(([, rate]) => rate);
  if (own < Math.max(engineRate, ...others) - GOD_HUMAN_BEST_MARGIN) return null;
  const gain = own - sum / weight;
  const rare = probability < GOD_HUMAN_RARE_PROBABILITY;
  if (gain < (rare ? GOD_HUMAN_RARE_MIN_GAIN : GOD_HUMAN_MIN_GAIN)) return null;
  const unseen = Boolean(firstLook) && firstLook.move !== move && own >= winRate(firstLook.score) + GOD_HUMAN_UNSEEN_GAP;
  return {
    byHuman: true,
    probability,
    gain,
    unseen,
    strength: gain + (rare ? GOD_HUMAN_RARE_BONUS : 0) + (unseen ? GOD_HUMAN_UNSEEN_BONUS : 0),
  };
}

/** 駒の価値（歩=1）。駒得や捨て駒の判定に使う。 */
export const PIECE_VALUES = Object.freeze({
  pawn: 1,
  lance: 3,
  knight: 4,
  silver: 5,
  gold: 6,
  bishop: 8,
  rook: 10,
  king: 100,
  promPawn: 5,
  promLance: 5,
  promKnight: 5,
  promSilver: 5,
  horse: 10,
  dragon: 12,
});

function comparableScore(score) {
  if (score?.type === "cp" && Number.isFinite(score.value)) return score.value;
  if (score?.type === "mate" && Number.isFinite(score.value)) {
    if (score.value > 0) return 100000 - score.value;
    if (score.value < 0) return -100000 + Math.abs(score.value);
  }
  return undefined;
}


function rankedCandidates(candidates = []) {
  return [...candidates]
    .filter((candidate) => (
      Number.isInteger(candidate?.rank) && candidate.rank >= 1
      && typeof candidate.move === "string" && comparableScore(candidate.score) !== undefined
    ))
    .sort((left, right) => left.rank - right.rank);
}

/** 取る・逃げる・王手の駒を取る・紐の付いた駒で当てる、といった誰でも気付く手か。 */
function isObviousMove(beforeSfen, usi, previousUsi) {
  try {
    const evaluate = createNaturalnessEvaluator(beforeSfen, {
      moveHistory: previousUsi ? [previousUsi] : [],
      simplicity: 1,
    });
    return evaluate(usi).tags.some((tag) => OBVIOUS_TAGS.has(tag));
  } catch {
    return false;
  }
}

/**
 * 指す前の局面と指し手から、その手が誰でも指す手（trivial）か、当たり前の手（obvious）か、
 * 捨て駒（sacrifice）かを調べる。
 * 捨て駒は、相手がその駒を合法に取れて、取り合いを最後まで単純に数えると駒損になる手。
 * @param {string} beforeSfen
 * @param {string} usi
 * @param {string} [previousUsi] 直前の相手の手。取り返しの判定に使う。
 */
export function moveContext(beforeSfen, usi, previousUsi = "") {
  const none = { trivial: false, obvious: false, sacrifice: false };
  const position = Position.newBySFEN(beforeSfen);
  const move = position?.createMoveByUSI(usi);
  if (!position || !move) return none;
  const legalCount = enumerateLegalMoves(position.clone()).length;
  const captured = position.board.at(move.to);
  // USIの3・4文字目が移動先（駒打ちも同じ位置）。
  const recapture = Boolean(captured) && previousUsi.slice(2, 4) === usi.slice(2, 4);
  const trivial = recapture || (legalCount > 0 && legalCount <= 2);
  const mover = position.color;
  const obvious = isObviousMove(beforeSfen, usi, previousUsi);
  if (!position.doMove(move)) return { trivial, obvious, sacrifice: false };
  const moved = position.board.at(move.to);
  const takers = enumerateLegalMoves(position.clone()).filter(({ to }) => to.equals(move.to));
  if (!moved || !takers.length) return { trivial, obvious, sacrifice: false };
  const cheapestTaker = Math.min(...takers.map(({ pieceType }) => PIECE_VALUES[pieceType] ?? 0));
  const defended = position.listAttackers(move.to)
    .some((square) => position.board.at(square)?.color === mover);
  const net = (captured ? PIECE_VALUES[captured.type] ?? 0 : 0)
    - (PIECE_VALUES[moved.type] ?? 0)
    + (defended ? cheapestTaker : 0);
  // 捨て駒は駒をただで渡す手なので、駒を取る手でも当たり前の手とはみなさない。
  return net < 0 ? { trivial, obvious: false, sacrifice: true } : { trivial, obvious, sacrifice: false };
}

/** 勝率の段階。-1が負け、0が不明、1が勝ち。 */
function outcomeBand(rate) {
  if (rate >= GOD_MOVE_WINNING_RATE) return 1;
  if (rate <= GOD_MOVE_LOSING_RATE) return -1;
  return 0;
}

/**
 * 神の一手の候補か判定する。deepCandidates・shallowCandidatesは、どちらも指す前の局面の手番側視点。
 * 候補ならstrength（上位3手を選ぶための強さ）などを返し、そうでなければnull。
 * @param {{
 *   move?: string,
 *   deepCandidates?: { rank: number, move: string, score?: { type: string, value: number } }[],
 *   shallowCandidates?: { rank: number, move: string, score?: { type: string, value: number } }[],
 *   trivial?: boolean,
 *   obvious?: boolean,
 *   sacrifice?: boolean,
 *   ugly?: readonly string[],
 * }} [options]
 */
export function judgeGodMove({
  move,
  deepCandidates = [],
  shallowCandidates = [],
  trivial = false,
  obvious = false,
  sacrifice = false,
  ugly = [],
} = {}) {
  const deep = rankedCandidates(deepCandidates);
  const [best, second] = deep;
  if (trivial || (obvious && !sacrifice) || !move || !best || best.move !== move || !second) return null;
  const bestRate = winRate(best.score);
  const secondRate = winRate(second.score);
  const gap = bestRate - secondRate;
  // 詰ませる手(次善手では詰まない)は、勝っている局面の決め手でも勝敗を決める手とする。
  const mates = (score) => score?.type === "mate" && score.value > 0;
  const decidingMate = mates(best.score) && !mates(second.score);
  if (!decidingMate) {
    // 捨て駒と悪く見える手は見つけにくいので、勝率差の下限を緩める。
    if (!(gap >= (sacrifice || ugly.length ? GOD_MOVE_SACRIFICE_MIN_WINRATE_GAP : GOD_MOVE_MIN_WINRATE_GAP))) return null;
    // 勝敗を分ける手だけ。ほかの手では勝てない、またはほかの手では負ける局面の最善手。
    if (!(outcomeBand(bestRate) > outcomeBand(secondRate))) return null;
  }

  const shallow = rankedCandidates(shallowCandidates);
  const shallowBest = shallow[0];
  const shallowMove = shallow.find((candidate) => candidate.move === move);
  const hidden = Boolean(shallowBest) && shallowBest.move !== move && (
    !shallowMove
    || comparableScore(shallowBest.score) - comparableScore(shallowMove.score) >= GOD_MOVE_SHALLOW_DEFICIT
  );
  // 浅い読みでもう詰みが見えている局面の捨て駒は、読まなくても分かる手とする。
  const obviousMate = shallowBest?.score?.type === "mate" && shallowBest.score.value > 0;
  if (!hidden && !((sacrifice || ugly.length > 0) && !obviousMate)) return null;
  const uglyBonus = ugly.length >= 2 ? GOD_MOVE_UGLY_MULTI_BONUS : ugly.length ? GOD_MOVE_UGLY_BONUS : 0;
  return {
    strength: gap + (decidingMate ? GOD_MOVE_MATE_BONUS : 0)
      + (hidden ? GOD_MOVE_HIDDEN_BONUS : 0) + (sacrifice ? GOD_MOVE_SACRIFICE_BONUS : 0) + uglyBonus,
    gap,
    hidden,
    sacrifice,
    ugly: [...ugly],
    score: best.score,
  };
}

/**
 * 棋譜解析の点から、神の一手を強さの上位limit手に絞る。外れた手は好手として残す。
 * 点のannotationが{ kind: "brilliant", strength }の手を候補にする。外した手にもgodCandidateを残すので、
 * 解析の途中で何度掛けても、最後まで解析した時点の上位limit手になる。
 */
export function capGodMoves(points, limit = GOD_MOVE_LIMIT) {
  const isCandidate = ({ annotation }) => annotation?.kind === "brilliant" || annotation?.godCandidate;
  const kept = new Set(
    points
      .filter(isCandidate)
      .sort((left, right) => (right.annotation.strength ?? 0) - (left.annotation.strength ?? 0))
      .slice(0, limit)
      .map(({ ply }) => ply),
  );
  return points.map((point) => {
    if (!isCandidate(point)) return point;
    const god = kept.has(point.ply);
    return {
      ...point,
      annotation: {
        ...point.annotation,
        kind: god ? "brilliant" : "good",
        label: god ? GOD_MOVE_NAME : "好手",
        godCandidate: true,
      },
    };
  });
}
