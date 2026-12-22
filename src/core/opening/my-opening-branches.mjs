/**
 * 自作の定跡の分かれ(docs/design/custom-opening-design.mdの11章)。画面に依存しない。
 *
 * 人が相手の手ごとの分かれを考えるのは難しいので、遊ぶ人は自分の手の基本の手順だけを指し、
 * ここで「相手がよく指す手」(プロの序盤の手の数 pro-opening-book.mjs。表にない局面は将棋AI(論理)の浅い読み)と
 * 交互に指してみて、基本の手順が指せなくなる・駒を損する手に変わる相手の手の分かれを作る。分かれの手は遊ぶ人があとで直せる。
 *
 * 局面はいつも自分が先手(先手基準)。相手の手は後手の手(標準の座標)で持つ。後手で使うときは手を反転する(my-openings.mjsのmyOpeningLine)。
 */

import { Position } from "tsshogi";
import { bookMoves } from "../pro-year/pro-book.mjs";
import { scoreMoves, searchBestMove } from "../ai/logic-search.mjs";
import { MAKER_START_SFEN } from "./my-openings.mjs";
import { enumerateLegalMoves } from "../../board/game-state";

/** 分かれの数の上限(作戦カードの1枚の中身を多くしすぎない)。 */
export const BRANCH_LIMIT = 6;
/** 相手の手として数える、プロの局の割合の下限。 */
export const REPLY_SHARE_MIN = 0.12;
/** 1つの局面で見る相手の手の数。 */
export const REPLY_CHOICES = 3;
/** 自分の手が「駒を損する」とみなす、最善との差(点)。 */
export const UNSAFE_LOSS = 250;
/** 基本の手順が指せないとき、代わりに指す手の数の上限(それを超えたら、その先は案内しない)。 */
export const FILLER_LIMIT = 3;
const READ = Object.freeze({ depth: 2, maxTimeMs: 50, maxNodes: 40000 });

function positionOf(sfen) {
  const position = Position.newBySFEN(sfen);
  if (!position) throw new Error("局面のSFENが不正です。");
  return position;
}

function play(sfen, usi) {
  const position = positionOf(sfen);
  const move = position.createMoveByUSI(usi);
  if (!move || !position.isValidMove(move)) return null;
  position.doMove(move);
  return position.sfen;
}

function legal(sfen, usi) {
  const position = positionOf(sfen);
  const move = position.createMoveByUSI(usi);
  return Boolean(move && position.isValidMove(move));
}

/**
 * 相手(後手)がよく指す手。プロの局の数の多い順に、割合つきで。表にない局面は浅い読みの1手(割合1)。
 * @param {string} sfen 後手の手番の局面
 * @returns {{ usi: string, share: number, source: "book" | "logic" }[]}
 */
export function likelyReplies(sfen) {
  const moves = bookMoves(sfen).filter(({ usi }) => legal(sfen, usi));
  const total = moves.reduce((sum, { total: count }) => sum + count, 0);
  if (total > 0) {
    const sorted = [...moves].sort((a, b) => b.total - a.total);
    const picked = sorted.filter(({ total: count }, index) => index === 0 || count / total >= REPLY_SHARE_MIN).slice(0, REPLY_CHOICES);
    return picked.map(({ usi, total: count }) => ({ usi, share: count / total, source: /** @type {const} */ ("book") }));
  }
  const best = searchBestMove(sfen, READ);
  return best ? [{ usi: best.move, share: 1, source: /** @type {const} */ ("logic") }] : [];
}

/** いちばんよく指す相手の手(なければ空)。 */
export function topReply(sfen) {
  return likelyReplies(sfen)[0]?.usi ?? "";
}

/** 自分(先手)の手が、指せて駒を損しないか。 */
export function ownMoveSafe(sfen, usi) {
  if (!legal(sfen, usi)) return false;
  const best = searchBestMove(sfen, READ);
  if (!best) return false;
  if (best.move === usi) return true;
  const scored = scoreMoves(sfen, [usi], READ).get(usi);
  return Boolean(scored) && scored.score >= best.score - UNSAFE_LOSS;
}

/**
 * 予定の手が指せないときに代わりに指す手。定跡の手らしく、駒を打つ手は使わず、浅く読んでいちばんよい手。
 * @param {string} sfen
 */
export function fillerMove(sfen) {
  const best = searchBestMove(sfen, { ...READ, depth: 3, maxTimeMs: 80 });
  if (best && !best.move.includes("*")) return best.move;
  // 読みの答えが打つ手なら、盤の駒の手だけを比べる。
  const moves = enumerateLegalMoves(positionOf(sfen)).map(({ usi }) => usi).filter((usi) => !usi.includes("*"));
  let bestMove = "";
  let bestScore = -Infinity;
  for (const [usi, { score }] of scoreMoves(sfen, moves, READ)) {
    if (score > bestScore) {
      bestScore = score;
      bestMove = usi;
    }
  }
  return bestMove;
}

/**
 * 局面から、予定の自分の手を順に指し、相手はいちばんよく指す手で応じる。予定の手が指せない・損なら、
 * 指せる予定の手を先に指し、どれも無理なら浅い読みの1手を指す(FILLER_LIMITまで)。
 * @param {string} sfen 先手の手番の局面
 * @param {string[]} planned 予定の自分の手
 * @returns {{ moves: string[], opponent: string[], dropped: string[], fillers: number }}
 */
export function playOut(sfen, planned) {
  const queue = [...planned];
  const moves = [];
  const opponent = [];
  let fillers = 0;
  let current = sfen;
  while (queue.length) {
    const index = queue.findIndex((usi) => ownMoveSafe(current, usi));
    let usi;
    if (index >= 0) {
      usi = queue.splice(index, 1)[0];
    } else {
      if (fillers >= FILLER_LIMIT) break;
      const filler = fillerMove(current);
      if (!filler) break;
      usi = filler;
      fillers += 1;
    }
    const next = play(current, usi);
    if (!next) break;
    moves.push(usi);
    if (!queue.length) break;
    const reply = topReply(next);
    if (!reply) break;
    const after = play(next, reply);
    if (!after) break;
    opponent.push(reply);
    current = after;
  }
  return { moves, opponent, dropped: queue, fillers };
}

/**
 * 基本の手順から、相手の手の分かれを作る。
 * 基本の手順をいちばんよく指す相手の手と交互に指し、途中の相手の手(2番目・3番目によく指す手と、いちばんの手)ごとに、
 * 残りの手順がそのまま指せるかを確かめる。指せない・損になる分かれだけを残す(手直しした手順つき)。
 * @param {string[]} mainMoves 基本の手順(自分の手だけ)
 * @param {{ limit?: number, keep?: { after: number, reply: string }[], onProgress?: (done: number, total: number) => void }} [options] keepは遊ぶ人が直した分かれ(作り直さない)
 * @returns {{ branches: Branch[], main: { opponent: string[], reached: number } }}
 */
export function growBranches(mainMoves, { limit = BRANCH_LIMIT, keep = [], onProgress } = {}) {
  /** @type {{ after: number, reply: string, share: number, sfen: string }[]} */
  const points = [];
  const opponent = [];
  let current = MAKER_START_SFEN;
  let reach = 1;
  let reached = 0;
  for (let index = 0; index < mainMoves.length; index += 1) {
    const next = play(current, mainMoves[index]);
    if (!next) break;
    reached = index + 1;
    if (index === mainMoves.length - 1) break;
    const replies = likelyReplies(next);
    if (!replies.length) break;
    // 2番目からの手は分かれの候補。いちばんよく指す手は基本の手順のまま進める。
    for (const reply of replies.slice(1)) {
      const after = play(next, reply.usi);
      if (after) points.push({ after: index + 1, reply: reply.usi, share: reach * reply.share, sfen: after });
    }
    const top = replies[0];
    const after = play(next, top.usi);
    if (!after) break;
    opponent.push(top.usi);
    reach *= top.share;
    current = after;
    // 基本の手順の次の手が、いちばんよく指す相手の手のあとで指せない・損なら、その相手の手からの分かれにして、その先は見ない。
    if (!ownMoveSafe(current, mainMoves[index + 1])) {
      points.push({ after: index + 1, reply: top.usi, share: reach, sfen: current });
      break;
    }
  }
  const kept = new Set(keep.map(({ after, reply }) => `${after}:${reply}`));
  const ordered = points.filter(({ after, reply }) => !kept.has(`${after}:${reply}`)).sort((a, b) => b.share - a.share);
  /** @type {Branch[]} */
  const branches = [];
  let done = 0;
  for (const point of ordered) {
    if (branches.length + keep.length >= limit) break;
    const rest = mainMoves.slice(point.after);
    const result = playOut(point.sfen, rest);
    done += 1;
    onProgress?.(done, ordered.length);
    const same = result.moves.length === rest.length && result.moves.every((usi, index) => usi === rest[index]);
    if (same) continue;
    branches.push({
      after: point.after,
      reply: point.reply,
      share: Math.round(point.share * 1000) / 1000,
      moves: result.moves,
      opponent: result.opponent,
      edited: false,
    });
  }
  return { branches: branches.sort((a, b) => a.after - b.after || b.share - a.share), main: { opponent, reached } };
}

/**
 * @typedef {{ after: number, reply: string, share: number, moves: string[], opponent: string[], edited: boolean }} Branch
 * after: 基本の手順の何手目のあとの相手の手か。reply: その相手の手(後手)。moves: そのあとの自分の手。
 * opponent: 自分の手のあとに相手が指すと見た手(手直しの盤で使う)。edited: 遊ぶ人が直したか。
 */

/**
 * 分かれの局面を、はじめから並べる(手直しの盤で使う)。基本の手順のafter手と相手の手を交互に、分かれの相手の手、分かれの手。
 * @param {string[]} mainMoves
 * @param {string[]} mainOpponent 基本の手順のときの相手の手
 * @param {Branch} branch
 * @returns {string[]} 交互の手(先手から)
 */
export function branchGameMoves(mainMoves, mainOpponent, branch) {
  const moves = [];
  for (let index = 0; index < branch.after; index += 1) {
    moves.push(mainMoves[index]);
    if (index < branch.after - 1) moves.push(mainOpponent[index]);
  }
  moves.push(branch.reply);
  branch.moves.forEach((usi, index) => {
    moves.push(usi);
    if (branch.opponent[index]) moves.push(branch.opponent[index]);
  });
  return moves;
}

/** 手の並びのあとの局面(指せなければnull)。 */
export function sfenAfterMoves(moves, sfen = MAKER_START_SFEN) {
  let current = sfen;
  for (const usi of moves) {
    const next = play(current, usi);
    if (!next) return null;
    current = next;
  }
  return current;
}
