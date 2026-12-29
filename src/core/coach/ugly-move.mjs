// 人の目に悪く見える手の物差し(docs/design/magic-move-design.mdの3章)。
// 神の一手の判定(god-move.mjs)・育成の妙手スキル(reason-think.mjs)・低いLvのAIが同じ物差しを使う。
// 種類は、捨て駒(歩以外)・手損・利きの悪い駒打ち・悪形の4つ。歩の突き捨ては入れない(プロも多く指し、半分以上が最善)。

import { Position, Square } from 'tsshogi';
import { PIECE_SACRIFICE_TAG, createNaturalnessEvaluator } from '../ai/move-naturalness.mjs';
import { moveContext } from './god-move.mjs';
import { SHUFFLE_OWN_MOVES, isOwnShuffle } from '../ai/move-shuffle.mjs';

/** 悪く見える手の種類。 */
export const UGLY_KINDS = Object.freeze(['sacrifice', 'tempo', 'idle-drop', 'bad-shape']);

/** 種類ごとの、なぜ悪く見えるかの言葉(称賛と解析の一言に使う)。 */
export const UGLY_TEXT = Object.freeze({
  sacrifice: '駒をタダで差し出すのに',
  tempo: 'わざわざ駒を引くのに',
  'idle-drop': '何にも当たらない場所へ打つのに',
  'bad-shape': 'わざと形を崩すのに',
});

/** 悪形に数える自然さのタグ。 */
const SHAPE_TAGS = new Set(['castle-break', 'early-king']);
/** 序盤の手損(同じ駒を2回動かして前より後ろ)を数える手数。 */
const OPENING_TEMPO_PLY = 40;

const usiSquare = (text) => Square.newByUSI(text);
/** 手番側から見た段(1が敵陣の奥、9が自陣の奥)。 */
const relRank = (square, color) => (color === 'black' ? square.rank : 10 - square.rank);
/** 手番側から見た筋(1が右端)。 */
const relFile = (square, color) => (color === 'black' ? square.file : 10 - square.file);

/** 直近の自分の手で、同じ駒がいちばん初めにいた升(なければnull)。 */
function chainOrigin(history, usi) {
  if (!history?.length || usi[1] === '*') return null;
  let square = usi.slice(0, 2);
  let origin = null;
  for (let k = 0, i = history.length - 2; k < SHUFFLE_OWN_MOVES && i >= 0; k += 1, i -= 2) {
    const own = history[i];
    if (own.slice(2, 4) !== square) continue;
    if (own[1] === '*') return origin;
    square = own.slice(0, 2);
    origin = square;
  }
  return origin;
}

/** 自陣の奥2段の金銀で、自分の駒に守られているもの(升のUSI)。 */
function guardedGenerals(position, color) {
  const out = new Set();
  for (const square of position.board.listSquaresByColor(color)) {
    const piece = position.board.at(square);
    if (!piece || !['gold', 'silver'].includes(piece.type) || relRank(square, color) < 7) continue;
    if (position.listAttackers(square).some((from) => position.board.at(from)?.color === color)) out.add(square.usi);
  }
  return out;
}

/**
 * 指す前の局面と手から、悪く見える手の種類を返す。
 * historyは初めからの手(USI。最後は相手の手)。
 * @param {string} beforeSfen
 * @param {string} usi
 * @param {{ history?: readonly string[] | null, context?: { sacrifice?: boolean } | null }} [options]
 * @returns {{ kinds: string[], tags: string[] }}
 */
export function uglyMove(beforeSfen, usi, { history = null, context = null } = {}) {
  const position = Position.newBySFEN(beforeSfen);
  const move = position?.createMoveByUSI(usi);
  if (!position || !move) return { kinds: [], tags: [] };
  const color = position.color;
  const ply = Number(String(beforeSfen).trim().split(/\s+/)[3]) || 1;
  const list = history ?? [];
  let natural = [];
  try {
    natural = createNaturalnessEvaluator(beforeSfen, { moveHistory: [...list] })(usi).tags;
  } catch {
    natural = [];
  }
  const tags = [];
  // 捨て駒(歩以外): 取り合いを数えると駒損になる升へ、歩以外の駒を動かす・打つ。
  const sacrifice = context?.sacrifice ?? moveContext(beforeSfen, usi, list.at(-1) ?? '').sacrifice;
  if (sacrifice && natural.includes(PIECE_SACRIFICE_TAG)) tags.push('piece-sacrifice');
  // 手損: 同じ駒が元の升へ戻る。序盤は、同じ駒を2回動かして初めの升より後ろへ下がる手も。
  const drop = usi[1] === '*';
  if (natural.includes('shuffle') || isOwnShuffle(list, usi)) tags.push('shuffle');
  else if (!drop && ply <= OPENING_TEMPO_PLY) {
    const origin = chainOrigin(list, usi);
    const piece = position.board.at(usiSquare(usi.slice(0, 2)));
    if (origin && piece?.type !== 'king' && relRank(usiSquare(usi.slice(2, 4)), color) > relRank(usiSquare(origin), color)) tags.push('retreat');
  }
  // 利きの悪い駒打ち。
  for (const tag of ['idle-drop', 'corner-drop']) if (natural.includes(tag)) tags.push(tag);
  // 悪形: 囲いを崩す・序盤の玉の逆行・壁・金銀の連結が切れる。
  for (const tag of natural) if (SHAPE_TAGS.has(tag)) tags.push(tag);
  if (!drop && !position.board.at(move.to)) {
    const piece = position.board.at(move.from);
    const king = position.board.findKing(color);
    const guardedBefore = guardedGenerals(position, color);
    const after = position.clone();
    if (after.doMove(move)) {
      const to = usiSquare(usi.slice(2, 4));
      // 壁: 金銀を、玉の端の側の隣(自陣の奥2段)へ引く・寄る。玉の逃げ道をふさぐ。
      if (piece && ['gold', 'silver'].includes(piece.type) && king && relRank(to, color) >= 8
        && relRank(to, color) >= relRank(move.from, color)) {
        const kingFile = relFile(king, color);
        const edgeward = kingFile >= 5 ? 1 : -1; // 玉から見た近い端の向き(左端なら+1)
        const step = (relFile(to, color) - kingFile) * edgeward;
        if (kingFile !== 5 && step === 1 && Math.abs(relRank(to, color) - relRank(king, color)) <= 1) tags.push('wall');
      }
      // 連結が切れる: 自陣の奥2段で守られていた金銀(動かした駒を除く)が、守りを失う。
      const guardedAfter = guardedGenerals(after, color);
      const from = usi.slice(0, 2);
      if ([...guardedBefore].some((square) => square !== from && !guardedAfter.has(square))) tags.push('disconnect');
    }
  }
  const kinds = [];
  if (tags.includes('piece-sacrifice')) kinds.push('sacrifice');
  if (tags.includes('shuffle') || tags.includes('retreat')) kinds.push('tempo');
  if (tags.includes('idle-drop') || tags.includes('corner-drop')) kinds.push('idle-drop');
  if (tags.some((tag) => ['castle-break', 'early-king', 'wall', 'disconnect'].includes(tag))) kinds.push('bad-shape');
  return { kinds, tags };
}

/** 悪く見える手の一言(「駒をただで渡すのに、これが最善！」)。種類がなければ空。 */
export function uglyLine(kinds) {
  const first = kinds?.find((kind) => UGLY_TEXT[kind]);
  return first ? `${UGLY_TEXT[first]}、これが最善だよ！` : '';
}
