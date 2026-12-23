// ペア将棋で、相棒が手を選ぶ(docs/design/pair-shogi-design.mdの3章)。画面とエンジンに依存しない(読みは呼び出し側が渡す)。
// 3人の違いは強さでなく、何を大事に選ぶか: 羽音は自分の読み、百花はあなたの直前の手の続き、やこび姫はあなたの次の手。

import { comparableScore } from '../../ai/move-selection.mjs';
import { applyUsiToBoard, attackersOf, isHanging, isKingAttacked, opponentOf, parseSfenState, parseUsiMove } from '../../rules/piece-movement.mjs';
import { captureSwing, exchangeGain } from '../../rules/exchange-eval.mjs';

/** 相棒の強さ(プレイヤーの棋力に足すLv)。合わせてくれる2人より、合わせない羽音を強くする(3-1)。 */
export const PAIR_MATE_OFFSETS = Object.freeze({ yakobihime: -1, hanane: 1, momoka: 0 });
/** 相棒のLvの下限。いちばん弱い段でも、駒をただで捨てる相棒にはしない(D:7-2)。 */
export const PAIR_MATE_MIN_LEVEL = 6;
export const PAIR_MATE_MAX_LEVEL = 49;

/** 相棒が読む候補の数と、探索量の下限・上限。下限は候補の損得を見分けるため、上限は待たせないため。 */
export const PAIR_SEARCH = Object.freeze({ multiPv: 6, minNodes: 6000, maxNodes: 60000, maxTimeMs: 2000 });

/** @param {string} partner @param {number} userLevel */
export function pairMateLevel(partner, userLevel) {
  const level = Math.round((Number(userLevel) || 0) + (PAIR_MATE_OFFSETS[partner] ?? 0));
  return Math.min(PAIR_MATE_MAX_LEVEL, Math.max(PAIR_MATE_MIN_LEVEL, level));
}

/**
 * 相棒が、いちばん良い手より損をしてよい量(歩1枚が100)。強いほど小さい。
 * 小さくしすぎると、相棒だけがほとんど間違えなくなり、あなたの手が要らなくなる(3-4の「強さの確かめ」)。
 * @param {number} level
 */
export function pairLossLimit(level) {
  const t = Math.min(1, Math.max(0, (level - 10) / 30));
  return Math.round(1000 - 750 * t);
}

/** 見て分かる損の下限。captureSwingは盤から消える分と持ち駒の分の2つを数えるので、銀1枚で1000くらい。 */
export const PLAIN_LOSS_LIMIT = 900;

/**
 * その手のあとに見て分かる損得: いま取った駒 − 次に相手がただで取れる、いちばん大きな駒。
 * @param {Map<string, any>} board @param {'black' | 'white'} me @param {string} usi
 */
export function plainBalance(board, me, usi) {
  const applied = applyUsiToBoard(board, usi, me);
  if (!applied) return 0;
  let risk = 0;
  for (const [square, piece] of applied.board) {
    if (piece.color === me && piece.kind !== 'K') risk = Math.max(risk, exchangeGain(applied.board, square, opponentOf(me)).gain);
  }
  return (applied.captured ? captureSwing(applied.captured.kind) : 0) - risk;
}

/** 詰みの点(comparableScoreは詰みをこれより大きい数にする)。 */
const isMate = (score) => score?.type === 'mate' || score?.type === 'cp' && Math.abs(score.value) >= 29000;
const value = (score) => comparableScore(score);

/**
 * 百花: プレイヤーの直前の手の続きになっているか。
 * @param {Map<string, any>} board 相棒が指す前の盤 @param {'black' | 'white'} me @param {string} usi
 * @param {string} userMove プレイヤーの直前の手
 * @returns {{ score: number, reason: string }}
 */
export function followScore(board, me, usi, userMove) {
  const mine = parseUsiMove(userMove ?? '');
  const parsed = parseUsiMove(usi);
  const applied = parsed && applyUsiToBoard(board, usi, me);
  if (!mine || !parsed || !applied) return { score: 0, reason: '' };
  const square = board.get(mine.to)?.color === me ? mine.to : '';
  if (!square) return { score: 0, reason: '' };
  const after = applied.board;
  const enemy = opponentOf(me);
  const rows = [];
  const gives = isKingAttacked(after, enemy);
  if (applied.captured && parsed.from !== square && attackersOf(board, parsed.to, me).some((attacker) => attacker.square === square)) rows.push([3.2, 'follow-capture']);
  if (parsed.from === square && (applied.captured || parsed.promote || gives)) rows.push([3, 'follow-piece']);
  if (parsed.from !== square && isHanging(board, square) && !isHanging(after, square)) rows.push([2.6, 'guard']);
  // プレイヤーの駒が当てている相手の駒に、もう1枚利きを足す。
  if (parsed.from !== square && !applied.captured) {
    for (const [target, piece] of board) {
      if (piece.color !== enemy || piece.kind === 'K' || captureSwing(piece.kind) < 300) continue;
      if (!attackersOf(board, target, me).some((attacker) => attacker.square === square)) continue;
      if (attackersOf(after, target, me).length > attackersOf(board, target, me).length) { rows.push([1.8, 'follow-aim']); break; }
    }
  }
  if (parsed.from === square && !rows.length) rows.push([0.8, 'follow-step']);
  if (!rows.length) return { score: 0, reason: '' };
  rows.sort((a, b) => b[0] - a[0]);
  return { score: Number(rows[0][0]) + (rows.length - 1) * 0.5, reason: String(rows[0][1]) };
}

/**
 * やこび姫: 相手がふつうに応じたあと、プレイヤーに分かりやすい好手が残るか。
 * @param {Map<string, any>} board @param {'black' | 'white'} me @param {readonly string[]} pv 相棒の手から始まる読み筋
 * @returns {{ score: number, reason: string }}
 */
export function setupScore(board, me, pv) {
  const [first, reply, next] = pv;
  const mine = first && applyUsiToBoard(board, first, me);
  const answered = mine && reply && applyUsiToBoard(mine.board, reply, opponentOf(me));
  if (!answered) return { score: 0, reason: '' };
  const enemy = opponentOf(me);
  let gain = 0;
  for (const [square, piece] of answered.board) {
    if (piece.color === enemy && piece.kind !== 'K') gain = Math.max(gain, exchangeGain(answered.board, square, me).gain);
  }
  // 取り合いで歩2枚ぶん以上の得が残る(swingは、盤から消える分と持ち駒の分の2つを数える)。
  const rows = [];
  if (gain >= 400) rows.push([Math.min(3.2, 1.2 + gain / 800), 'setup-capture']);
  const parsed = parseUsiMove(next ?? '');
  const played = parsed && applyUsiToBoard(answered.board, next, me);
  if (played) {
    if (parsed.promote) rows.push([1.6, 'setup-promote']);
    if (isKingAttacked(played.board, enemy)) rows.push([1.3, 'setup-check']);
  }
  if (!rows.length) return { score: 0, reason: '' };
  rows.sort((a, b) => b[0] - a[0]);
  return { score: Number(rows[0][0]) + (rows.length - 1) * 0.5, reason: String(rows[0][1]) };
}

/** その手が何の手か(相棒の一言の理由)。 @param {Map<string, any>} board @param {'black' | 'white'} me @param {string} usi */
function plainReason(board, me, usi) {
  const applied = applyUsiToBoard(board, usi, me);
  if (!applied) return 'best';
  if (isKingAttacked(board, me)) return 'defend';
  if (isKingAttacked(applied.board, opponentOf(me))) return 'check';
  if (applied.captured && captureSwing(applied.captured.kind) - exchangeGain(applied.board, applied.moved.to, opponentOf(me)).gain >= 400) return 'capture';
  return 'best';
}

/**
 * 相棒の手を決める。もとの手(base)は、ふだんのCPUと同じ選び方で決めた手。
 * 大きな悪手は指さない(いちばん良い手より損が決まった量を超えたら、その量の中に抑える)。
 * @param {{
 *   partner: string, level: number, sfen: string, base: string,
 *   candidates: readonly { rank: number, move: string, score?: any, pv?: readonly string[] }[],
 *   userMove?: string, planMove?: string | null,
 * }} input
 * @returns {{ move: string, reason: string, expected: string, loss: number, capped?: boolean }} cappedは、損の上限で抑えたか。expectedは、プレイヤーに指してほしい手(読み筋の3手目)
 */
export function choosePairMove({ partner, level, sfen, base, candidates, userMove = '', planMove = null }) {
  const { board, turn: me } = parseSfenState(sfen);
  const rows = candidates.filter(({ score }) => value(score) !== undefined).map((row) => ({ ...row, value: /** @type {number} */ (value(row.score)) }))
    .sort((a, b) => b.value - a.value);
  const best = rows[0];
  let capped = false;
  if (!best) return { move: base, reason: plainReason(board, me, base), expected: '', loss: 0 };
  const finish = (row, reason) => ({ move: row.move, reason, expected: row.pv?.[2] ?? '', loss: Math.max(0, best.value - row.value), capped });
  if (isMate(best.score) && best.value > 0) return finish(best, 'mate');
  const limit = pairLossLimit(level);
  // 駒をただで取られる手(見て分かる悪手)と、詰まされる手は、ほかの手があるかぎり選ばない(D:7-2 理不尽に感じさせない)。
  const plain = plainBalance(board, me, best.move);
  const visible = (row) => row !== best && best.value - row.value >= 300 && plain - plainBalance(board, me, row.move) >= PLAIN_LOSS_LIMIT;
  const safe = rows.filter((row) => best.value - row.value <= limit && !visible(row) && !(isMate(row.score) && row.value < 0 && !(isMate(best.score) && best.value < 0)));
  // もとの手が損の上限を超えていたら、上限の中でいちばん損な手に抑える。いちばん良い手に替えると、相棒が強くなりすぎて、
  // あなたの手が要らなくなる。
  const chosen = safe.find(({ move }) => move === base);
  const picked = chosen ?? safe.at(-1) ?? best;
  capped = !chosen;
  if (partner === 'hanane') return finish(picked, plainReason(board, me, picked.move));
  let choice = { row: picked, reason: plainReason(board, me, picked.move), score: 0 };
  for (const row of safe) {
    const style = partner === 'momoka' ? followScore(board, me, row.move, userMove) : setupScore(board, me, [row.move, ...(row.pv ?? []).slice(1)]);
    const plan = planMove && row.move === planMove ? 1.5 : 0;
    const score = Math.max(style.score, plan) - (best.value - row.value) / 120;
    if (score > choice.score && (style.score > 0 || plan > 0)) choice = { row, score, reason: style.score >= plan ? style.reason : 'plan' };
  }
  return finish(choice.row, choice.reason);
}
