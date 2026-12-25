// 五人抜きの札(docs/design/gonin-nuki-design.mdの3章)。札の目録・3枚の出し方・始まりの局面への効き方。画面と保存に依存しない。
// 駒の札は、相手の駒を1枚(歩は3枚まで)自分の持ち駒に移すだけ。駒は合わせて40枚のまま。

import { HAND_KINDS, stateFromSfen } from '../../ai/logic-position.mjs';
import { findKing, isKingAttacked, opponentOf, squareXY, xySquare } from '../../rules/piece-movement.mjs';
import { createRng } from '../ryuo/ryuo-random.mjs';

/**
 * typeは、駒(piece)・助け(help)・背水(stake)。strongの札を使う局は、閃きと待ったがない。
 * @typedef {'pawn' | 'lance' | 'knight' | 'silver' | 'gold' | 'hint' | 'undo' | 'sight' | 'stake'} GoninCardId
 * @typedef {{ id: GoninCardId, type: 'piece' | 'help' | 'stake', piece?: string, count?: number, strong?: boolean, hints?: number, undos?: number, sight?: boolean }} GoninCard
 */
/** @type {readonly GoninCard[]} */
export const GONIN_CARDS = Object.freeze([
  { id: 'pawn', type: 'piece', piece: 'P', count: 3 },
  { id: 'lance', type: 'piece', piece: 'L', count: 1 },
  { id: 'knight', type: 'piece', piece: 'N', count: 1 },
  { id: 'silver', type: 'piece', piece: 'S', count: 1, strong: true },
  { id: 'gold', type: 'piece', piece: 'G', count: 1, strong: true },
  { id: 'hint', type: 'help', hints: 2 },
  { id: 'undo', type: 'help', undos: 3 },
  { id: 'sight', type: 'help', sight: true },
  { id: 'stake', type: 'stake' },
]);
/** @param {string} id @returns {GoninCard | null} */
export const goninCard = (id) => GONIN_CARDS.find((card) => card.id === id) ?? null;

/** 助けの元の回数(3章の4)。 */
export const GONIN_BASE_HELP = Object.freeze({ hints: 1, undos: 1 });
/** 背水が出るのは、この人数までの勝ちのあとだけ。 */
export const STAKE_UNTIL = 3;
/** 背水が3枚に入る割合。 */
const STAKE_RATE = 0.35;

/**
 * 使う札で決まる、その局の閃き・待ったと、狙いが見えるか。
 * @param {readonly string[]} ids
 * @returns {{ help: { hints: number, undos: number }, sight: boolean }}
 */
export function helpOfCards(ids) {
  const cards = ids.map(goninCard).filter((card) => card !== null);
  const sight = cards.some((card) => card.sight);
  if (cards.some((card) => card.strong)) return { help: { hints: 0, undos: 0 }, sight };
  const add = (key) => cards.reduce((sum, card) => sum + (card[key] ?? 0), 0);
  return { help: { hints: GONIN_BASE_HELP.hints + add('hints'), undos: GONIN_BASE_HELP.undos + add('undos') }, sight };
}

/**
 * 勝ったあとに出す3枚。駒から1枚以上・助けから1枚以上・銀と金は合わせて1枚まで・同じ札は並べない。
 * 種は、その回の番号と何人目かから決めるので、読み直しても変わらない。
 * @param {{ seed: number, wins: number, double?: boolean }} input winsは勝った数(1〜4)。doubleは背水のあと(2枚もらえる回。背水は出さない)
 * @returns {GoninCardId[]}
 */
export function offerCards({ seed, wins, double = false }) {
  const rng = createRng(((seed >>> 0) + wins * 104729) >>> 0);
  /** @template T @param {T[]} list @returns {T} */
  const take = (list) => list.splice(Math.min(list.length - 1, Math.floor(rng.next() * list.length)), 1)[0];
  const pieces = GONIN_CARDS.filter(({ type }) => type === 'piece');
  const helps = GONIN_CARDS.filter(({ type }) => type === 'help');
  const first = take(pieces);
  const help = take(helps);
  const third = !double && wins <= STAKE_UNTIL && rng.next() < STAKE_RATE ? /** @type {GoninCard} */ (goninCard('stake'))
    : take([...pieces.filter(({ strong }) => !(strong && first.strong)), ...helps]);
  const chosen = new Set([first.id, help.id, third.id]);
  // 並びは目録の順(駒→助け→背水)。同じ札をいつも同じあたりで見つけられる。
  return GONIN_CARDS.filter(({ id }) => chosen.has(id)).map(({ id }) => id);
}

/** 盤と持ち駒をSFENにする。 @param {{ board: Map<string, { color: string, kind: string }>, hands: Record<string, Record<string, number>>, turn: string }} state */
function toSfen({ board, hands, turn }) {
  const write = (kind, color) => (color === 'black' ? kind : kind.toLowerCase());
  const ranks = [];
  for (let y = 1; y <= 9; y += 1) {
    let row = '';
    let gap = 0;
    for (let x = 9; x >= 1; x -= 1) {
      const piece = board.get(xySquare(x, y));
      if (!piece) { gap += 1; continue; }
      row += `${gap || ''}${write(piece.kind, piece.color)}`;
      gap = 0;
    }
    ranks.push(`${row}${gap || ''}`);
  }
  const hand = ['black', 'white'].flatMap((color) => HAND_KINDS.map((kind) => {
    const count = hands[color][kind] ?? 0;
    return count ? `${count > 1 ? count : ''}${write(kind, color)}` : '';
  })).join('');
  return `${ranks.join('/')} ${turn === 'black' ? 'b' : 'w'} ${hand || '-'} 1`;
}

/**
 * 相手の駒を1枚、手番の側の持ち駒にする。取れなければnull。
 * 持ち駒 → 盤の成っていない駒(玉から遠い順) → 成った駒。自分の手番なのに相手の玉に王手がかかる形になる駒は飛ばす。
 * 取ったことで自分の玉に王手がかかる駒は、ほかになければ取る(正しい局面だが、はじめから受ける形になるため)。
 */
function takeOne(state, kind) {
  const me = state.turn;
  const rival = opponentOf(me);
  const { board, hands } = state;
  const give = (nextBoard, rivalHand, from) => ({
    state: { board: nextBoard, turn: me, hands: { ...hands, [rival]: rivalHand, [me]: { ...hands[me], [kind]: (hands[me][kind] ?? 0) + 1 } } },
    from,
  });
  if (hands[rival][kind]) return give(board, { ...hands[rival], [kind]: hands[rival][kind] - 1 }, '');
  const king = squareXY(findKing(board, rival));
  const far = (square) => { const { x, y } = squareXY(square); return Math.max(Math.abs(x - king.x), Math.abs(y - king.y)); };
  const squares = [...board].filter(([, piece]) => piece.color === rival && piece.kind.replace('+', '') === kind)
    .map(([square, piece]) => ({ square, promoted: piece.kind.startsWith('+'), without: new Map([...board].filter(([other]) => other !== square)) }))
    .filter(({ without }) => !isKingAttacked(without, rival))
    .map((item) => ({ ...item, checked: isKingAttacked(item.without, me) }))
    .sort((a, b) => Number(a.checked) - Number(b.checked) || Number(a.promoted) - Number(b.promoted)
      || far(b.square) - far(a.square) || (a.square < b.square ? -1 : 1));
  return squares.length ? give(squares[0].without, hands[rival], squares[0].square) : null;
}

/**
 * 札を、始まりの局面に順に効かせる。手番の側がプレイヤー。
 * @param {string} sfen
 * @param {readonly string[]} ids
 * @returns {{ sfen: string, taken: { card: string, piece: string, from: string }[], failed: number[] }}
 *   takenは移した駒(fromは盤の升、持ち駒からなら空)、failedは効かなかった札の番号(相手がその駒を持っていない)
 */
export function applyCards(sfen, ids) {
  let state = stateFromSfen(sfen);
  /** @type {{ card: string, piece: string, from: string }[]} */
  const taken = [];
  /** @type {number[]} */
  const failed = [];
  ids.forEach((id, index) => {
    const card = goninCard(id);
    if (!card?.piece) return;
    let count = 0;
    for (; count < (card.count ?? 1); count += 1) {
      const next = takeOne(state, card.piece);
      if (!next) break;
      state = next.state;
      taken.push({ card: id, piece: card.piece, from: next.from });
    }
    if (!count) failed.push(index);
  });
  return { sfen: taken.length ? toSfen(state) : sfen, taken, failed };
}
