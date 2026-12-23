// ペア将棋の連携(docs/design/pair-shogi-design.mdの4章)。自分のペアの手が、相手の1手をはさんで、直前の仲間の手とつながったかを見る。
// だれでも指す手をほめると、ほめ言葉が軽くなるので、取られた駒をすぐ取り返すだけの手は数えない(D:4-8)。

import { applyUsiToBoard, attackedSquares, attackersOf, findKing, isHanging, isKingAttacked, opponentOf, parseSfenState, parseUsiMove, pieceValue } from '../../rules/piece-movement.mjs';
import { captureSwing, exchangeGain } from '../../rules/exchange-eval.mjs';

/** @typedef {'mate' | 'mind' | 'aim' | 'carry' | 'save'} PairLinkId */

/** 連携の名前と、札に添える1行。byは、その手を指した人がプレイヤーか相棒か。 */
export const PAIR_LINKS = Object.freeze({
  mate: Object.freeze({ label: '二人で詰み', user: '{mate}の駒が支えて、詰ませた', mate: 'あなたの駒が支えて、詰ませた' }),
  mind: Object.freeze({ label: '読みが合った', user: '{mate}も、その手を待っていた', mate: 'あなたの読みどおりの手' }),
  aim: Object.freeze({ label: 'ねらいどおり', user: '{mate}がねらった駒を取った', mate: 'あなたがねらった駒を取った' }),
  carry: Object.freeze({ label: 'つないだ', user: '{mate}の動かした駒で続けた', mate: 'あなたの動かした駒で続けた' }),
  save: Object.freeze({ label: 'かばった', user: '{mate}の駒を守った', mate: 'あなたの駒を守った' }),
});

/** 「かばった」に数える駒の大きさ(香より上。歩を守っただけでは数えない)。 */
const SAVE_FROM = 'L';

/** 序盤の、だれでも同じになる手を「読みが合った」に数えない手数。 */
export const MIND_FROM_PLY = 20;

/** 玉のまわりのマス。 @param {string} king */
function around(king) {
  const x = Number(king[0]);
  const y = king.charCodeAt(1);
  const squares = [];
  for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
    if (dx || dy) squares.push(`${x + dx}${String.fromCharCode(y + dy)}`);
  }
  return squares;
}

/**
 * 1手の連携。つながっていなければnull。
 * @param {{ sfenBefore: string, usi: string, partnerMove: string, rivalMove: string, expected?: string, checkmate?: boolean, ply?: number }} move
 *   sfenBeforeはこの手を指す前の局面、partnerMoveは直前の仲間の手、rivalMoveはそのあとの相手の手、expectedは相棒がプレイヤーに指してほしかった手。
 * @returns {{ id: PairLinkId, square: string } | null}
 */
export function pairLink({ sfenBefore, usi, partnerMove, rivalMove, expected = '', checkmate = false, ply = 0 }) {
  const { board, turn: me } = parseSfenState(sfenBefore);
  const parsed = parseUsiMove(usi);
  const partner = parseUsiMove(partnerMove ?? '');
  const applied = parsed && applyUsiToBoard(board, usi, me);
  if (!parsed || !applied) return null;
  const after = applied.board;
  const { captured } = applied;
  const rivalTo = parseUsiMove(rivalMove ?? '')?.to ?? '';
  /** 仲間が動かした駒のいるマス(相手に取られていれば空)。 */
  const square = partner && board.get(partner.to)?.color === me ? partner.to : '';
  /** 相手がいま動かした駒を取るだけの手。取り返しか、ただで取れる手で、仲間の手とはつながっていない。 */
  const reply = Boolean(captured) && parsed.to === rivalTo;

  if (checkmate) {
    const king = findKing(after, opponentOf(me));
    const now = parsed.from === square ? parsed.to : square;
    const reach = now ? attackedSquares(after, now) : [];
    if (now && king && (parsed.from === square || reach.includes(parsed.to) || reach.includes(king) || around(king).some((near) => reach.includes(near)))) return { id: 'mate', square: parsed.to };
  }
  if (expected && expected === usi && !reply && ply >= MIND_FROM_PLY && (captured || parsed.promote || parsed.drop || isKingAttacked(after, opponentOf(me)))) return { id: 'mind', square: parsed.to };
  if (!square || reply) return null;
  if (captured && parsed.from !== square && attackersOf(board, parsed.to, me).some((attacker) => attacker.square === square)) {
    const back = exchangeGain(after, parsed.to, opponentOf(me)).gain;
    if (captureSwing(captured.kind) >= back) return { id: 'aim', square: parsed.to };
  }
  if (parsed.from === square && (captured || parsed.promote || isKingAttacked(after, opponentOf(me)))) return { id: 'carry', square: parsed.to };
  const piece = board.get(square);
  if (piece && pieceValue(piece.kind) >= pieceValue(SAVE_FROM) && isHanging(board, square)) {
    const now = parsed.from === square ? parsed.to : square;
    if (after.get(now)?.color === me && !isHanging(after, now)) return { id: 'save', square: now };
  }
  return null;
}

/**
 * 札の言葉。
 * @param {PairLinkId} id @param {'user' | 'mate'} by その手を指した人 @param {string} mateName 相棒の呼び名
 */
export function pairLinkText(id, by, mateName) {
  const link = PAIR_LINKS[id];
  return { label: link.label, line: link[by].replace('{mate}', mateName) };
}
