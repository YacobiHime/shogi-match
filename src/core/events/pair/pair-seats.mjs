// ペア将棋(docs/design/pair-shogi-design.md)の手番。手番は手数だけから決まるので、保存に持たない(待った・再開でずれない)。

/** @typedef {'user' | 'rival1' | 'mate' | 'rival2'} PairSeat */
/** @typedef {'black' | 'white'} PairColor */

/** プレイヤーから数えた、指す順。自分のペアでは、いつもプレイヤーが先に指す。 @type {readonly PairSeat[]} */
export const PAIR_ORDER = Object.freeze(['user', 'rival1', 'mate', 'rival2']);

/**
 * 1手目から数えた、指す順。後手のプレイヤーは2手目から。
 * @param {PairColor} humanColor @returns {PairSeat[]}
 */
export const pairSeats = (humanColor) => (humanColor === 'black' ? ['user', 'rival1', 'mate', 'rival2'] : ['rival1', 'user', 'rival2', 'mate']);

/**
 * ply手まで指した局面で、次に指す人。
 * @param {number} ply 指し終えた手数 @param {PairColor} humanColor @returns {PairSeat}
 */
export const pairSeat = (ply, humanColor) => pairSeats(humanColor)[(((Math.trunc(ply) || 0) % 4) + 4) % 4];

/** 自分のペアの席か。 @param {PairSeat} seat */
export const isOurSeat = (seat) => seat === 'user' || seat === 'mate';

/**
 * その席の人が最後に指した手の手数(1から)。まだ指していなければ0。
 * @param {number} ply 指し終えた手数 @param {PairColor} humanColor @param {PairSeat} seat
 */
export function lastPlyOf(ply, humanColor, seat) {
  const first = pairSeats(humanColor).indexOf(seat) + 1;
  return ply < first ? 0 : first + Math.floor((ply - first) / 4) * 4;
}

/**
 * 待ったで戻す手数。プレイヤーの、ひとつ前の手番まで戻す。まだ戻せなければ0。
 * @param {number} ply @param {PairColor} humanColor
 */
export function pairUndoPlies(ply, humanColor) {
  const last = lastPlyOf(ply, humanColor, 'user');
  return last ? ply - last + 1 : 0;
}
