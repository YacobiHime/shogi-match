/**
 * 囲いで凌ぐ(docs/design/nyumon-mode-design.mdの23章)の攻め手と、指す・詰みを見る処理。
 * 攻める側(後手)は玉がない。速い局面(fast-board.mjs)は玉のない側を「王手されない側」として扱うので、そのまま指せる。
 * 攻め手の選び方: まず王手だけの詰み探索(短い手数から)、なければ玉の攻めを重く見る形の点で読む(logic-search.mjs。23-3)。
 */

import { FastBoard } from "../rules/fast-board.mjs";
import { searchBestMove, MATE } from "../ai/logic-search.mjs";

/** 攻め手の形の点の重み。玉のまわりの利き・玉に迫る駒・玉の守りを重く見る。 */
export const ATTACK_WEIGHTS = Object.freeze({
  hand: 0.04, guard: 70, kingCenter: -30, attacker: 45, mobility: 2, kingZone: -45, castle: 40,
  camp: 3, loose: -12, hanging: -30, pawnless: 0, pawnFront: 0,
});

/** 形の点に掛ける倍率。駒の損得より玉の攻めを重く見る(攻める側は駒を渡しても玉を攻める)。 */
export const ATTACK_SCALE = 3;

/** 王手だけで詰ませる手(plies手以内)。見つからなければ0。予算はnodesとdeadline。 */
function mateMove(board, plies, budget) {
  for (let depth = 1; depth <= plies; depth += 2) {
    const found = attackNode(board, depth, budget);
    if (found) return found;
    if (budget.out) return 0;
  }
  return 0;
}

function spend(budget) {
  budget.nodes += 1;
  if (budget.nodes > budget.limit || ((budget.nodes & 255) === 0 && Date.now() > budget.deadline)) budget.out = true;
  return budget.out;
}

function attackNode(board, depth, budget) {
  for (const move of board.legal()) {
    if (spend(budget)) return 0;
    board.make(move);
    const ok = board.inCheck() && defenseMated(board, depth - 1, budget);
    board.unmake(move);
    if (ok) return move;
  }
  return 0;
}

function defenseMated(board, depth, budget) {
  const replies = board.legal();
  if (!replies.length) return true;
  if (depth <= 0) return false;
  for (const reply of replies) {
    if (spend(budget)) return false;
    board.make(reply);
    const mated = Boolean(attackNode(board, depth - 1, budget));
    board.unmake(reply);
    if (!mated) return false;
  }
  return true;
}

/**
 * 局面の状態。mated: 受ける側(先手)が詰んだ。turn: どちらの手番か。
 * @param {string} sfen
 */
export function siegeStatus(sfen) {
  const board = FastBoard.fromSfen(sfen);
  const defenderToMove = board.turn === 0;
  const mated = defenderToMove && board.inCheck() && board.legal().length === 0;
  return { mated, defenderToMove, check: defenderToMove && board.inCheck() };
}

/**
 * 攻め手の1手。王手だけの詰み探索(mateNodes・mateMsの予算)のあと、形の点で読む(depth・timeMs)。
 * @param {string} sfen 攻める側(後手)の手番の局面
 * @param {{ matePlies?: number, mateNodes?: number, mateMs?: number, depth?: number, timeMs?: number }} [options]
 * @returns {{ move: string, mate: boolean } | null}
 */
export function chooseSiegeMove(sfen, { matePlies = 9, mateNodes = 120000, mateMs = 350, depth = 4, timeMs = 450, shapeScale = ATTACK_SCALE, weights = ATTACK_WEIGHTS } = {}) {
  const board = FastBoard.fromSfen(sfen);
  if (board.turn !== 1) return null;
  const budget = { nodes: 0, limit: mateNodes, deadline: Date.now() + mateMs, out: false };
  const mate = mateMove(board, matePlies, budget);
  if (mate) return { move: board.toUsi(mate), mate: true };
  const result = searchBestMove(sfen, { depth, maxTimeMs: timeMs, maxNodes: 300000, shape: 2, weights, shapeScale });
  if (!result) return null;
  return { move: result.move, mate: Math.abs(result.score) >= MATE - 100 };
}

/**
 * 受ける側の1手(目標の数を測るときの受け方。画面では使わない)。
 * @param {string} sfen 受ける側(先手)の手番の局面
 */
export function chooseDefenseMove(sfen, { depth = 4, timeMs = 450 } = {}) {
  const result = searchBestMove(sfen, { depth, maxTimeMs: timeMs, maxNodes: 300000, shape: 2, weights: ATTACK_WEIGHTS });
  return result?.move ?? null;
}

/**
 * 受ける側(先手)の手を指した局面。指せない手ならnull。
 * @param {string} sfen
 * @param {string} usi
 */
export function playSiegeMove(sfen, usi) {
  const board = FastBoard.fromSfen(sfen);
  const move = board.fromUsi(usi);
  if (!move) return null;
  board.make(move);
  return board.toSfen();
}

/**
 * 詰めろ: 受ける側の手番で、もし手を指さずに相手に指させたら1手で詰む手(USI)。なければ""。王手されている局面では見ない。
 * @param {string} sfen 受ける側(先手)の手番の局面
 */
export function siegeThreat(sfen) {
  const board = FastBoard.fromSfen(sfen);
  if (board.turn !== 0 || board.inCheck()) return "";
  board.pass();
  const budget = { nodes: 0, limit: 20000, deadline: Date.now() + 200, out: false };
  const move = attackNode(board, 1, budget);
  return move ? board.toUsi(move) : "";
}
