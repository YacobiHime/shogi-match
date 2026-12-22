// 師匠の教え(docs/design/disciple-mode-design.mdの51章)。
// 検討の盤で「この局面はこう指す」と1手教える。教えた手は作戦帳(planBook.advice)に残し、観戦の本局で、
// 同じ局面ならそのまま、条件の札が合う似た局面なら本局の探索で確かめてから、弟子がその手を指す。
// 条件は先手から見た形で持つ(後手の局は盤を180度回して照らし合わせる)。画面と保存の仕組みには依存しない。

import { parseSfenBoard } from '../rules/sfen-board.mjs';
import { applyUsiToBoard, attackedSquares, attackersOf, parseUsiMove, squareXY, xySquare } from '../rules/piece-movement.mjs';
import { scoreMoves, searchBestMove } from '../ai/logic-search.mjs';

/** 1局で教えられる回数。 */
export const ADVICE_PER_GAME = 3;
/** 覚えておける教えの数(多すぎたら古い順に忘れる)。 */
export const ADVICE_LIMIT = 30;
/** 似た局面で教えの手を使うのは、最善より悪い分がこれ以下のときだけ(本局の探索の値。センチポーン)。 */
export const ADVICE_SAFE_LOSS = 150;
/** 条件の札の数の上限(UD:9 選択肢を少なく)。 */
export const ADVICE_MAX_CONDS = 6;
/** 行き先のまわりの相手の駒を札にする範囲(マス)。 */
const NEAR = 2;

const KANJI_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const ZEN_NUM = ['', '１', '２', '３', '４', '５', '６', '７', '８', '９'];
const PIECE_NAMES = Object.freeze({
  P: '歩', L: '香', N: '桂', S: '銀', G: '金', B: '角', R: '飛車', K: '玉',
  '+P': 'と金', '+L': '成香', '+N': '成桂', '+S': '成銀', '+B': '馬', '+R': '竜',
});
const VALUE = Object.freeze({ P: 1, L: 3, N: 3, S: 4, G: 5, B: 7, R: 8, K: 20, '+P': 5, '+L': 5, '+N': 5, '+S': 5, '+B': 9, '+R': 10 });

/** マスを180度回す(先手と後手を入れ替えて見る)。 */
export function flipSquare(square) {
  const { x, y } = squareXY(square);
  return /** @type {string} */ (xySquare(10 - x, 10 - y));
}

/** 手を180度回す(打つ手は行き先だけ)。 */
export function flipMove(usi) {
  const parsed = parseUsiMove(usi);
  if (!parsed) return usi;
  if (parsed.drop) return `${parsed.drop}*${flipSquare(parsed.to)}`;
  return `${flipSquare(/** @type {string} */ (parsed.from))}${flipSquare(parsed.to)}${parsed.promote ? '+' : ''}`;
}

/** 持ち駒の欄を数にする(手番の側=own、相手=opp)。 */
function parseHands(field, turn) {
  /** @type {{ black: Record<string, number>, white: Record<string, number> }} */
  const hands = { black: {}, white: {} };
  if (field && field !== '-') {
    let count = '';
    for (const char of field) {
      if (/[0-9]/.test(char)) { count += char; continue; }
      const color = char === char.toUpperCase() ? 'black' : 'white';
      hands[color][char.toUpperCase()] = (hands[color][char.toUpperCase()] ?? 0) + (Number(count) || 1);
      count = '';
    }
  }
  return turn === 'white' ? { own: hands.white, opp: hands.black } : { own: hands.black, opp: hands.white };
}

/**
 * 局面を手番の側(own)から見た形にする。手番の側が後手なら盤を180度回す。色は own が black になる。
 * @param {string} sfen
 */
export function normalizePosition(sfen) {
  const fields = String(sfen ?? '').replace(/^sfen\s+/, '').trim().split(/\s+/);
  const turn = fields[1] === 'w' ? 'white' : 'black';
  const raw = parseSfenBoard(fields[0] ?? '');
  /** @type {Map<string, { color: string, kind: string }>} */
  const board = new Map();
  for (const [square, piece] of raw) {
    if (turn === 'white') board.set(flipSquare(square), { color: piece.color === 'white' ? 'black' : 'white', kind: piece.kind });
    else board.set(square, { ...piece });
  }
  return { turn, board, hands: parseHands(fields[2] ?? '-', turn) };
}

/** 局面の見分け(盤・手番・持ち駒。手数は見ない。研究ノートと同じ)。 */
export const adviceKey = (sfen) => String(sfen).replace(/^sfen\s+/, '').trim().split(/\s+/).slice(0, 3).join(' ');

/** 先手から見た形の盤で、自分の駒が取られそうか(紐がない、または安い駒に当たっている)。 */
function threatened(board, square) {
  const piece = board.get(square);
  if (!piece || piece.color !== 'black' || piece.kind === 'K') return false;
  const attackers = attackersOf(board, square, 'white');
  if (!attackers.length) return false;
  if (!attackersOf(board, square, 'black').length) return true;
  const own = VALUE[piece.kind] ?? 0;
  return attackers.some((item) => (VALUE[item.kind] ?? 99) < own);
}

/** 角どうしが斜めにまっすぐ向き合い、間に駒がないか(どちらかの角道が閉じていればfalse。角が盤にいなければnull)。 */
function bishopsFacing(board) {
  const own = [...board].find(([, piece]) => piece.color === 'black' && piece.kind === 'B')?.[0];
  const opp = [...board].find(([, piece]) => piece.color === 'white' && piece.kind === 'B')?.[0];
  if (!own || !opp) return null;
  return attackedSquares(board, own).includes(opp);
}

/**
 * 教えた手から、似た局面で使う条件の札を取り出す(先手から見た形)。
 * ねらい(逃げる・守る・当てる)→行き先のマス→行き先のまわりの相手の駒→角の手なら角道、の順で6つまで。
 * @param {string} sfen 教えた局面(弟子の手番)
 * @param {string} usi 教えた手(その局面の向きのまま)
 * @returns {{ move: string, pk: string, conds: AdviceCond[] } | null}
 */
export function adviceConditions(sfen, usi) {
  const { turn, board, hands } = normalizePosition(sfen);
  const move = turn === 'white' ? flipMove(usi) : usi;
  const parsed = parseUsiMove(move);
  if (!parsed) return null;
  const piece = parsed.drop ? { color: 'black', kind: parsed.drop } : board.get(/** @type {string} */ (parsed.from));
  if (!piece || piece.color !== 'black') return null;
  if (parsed.drop && !(hands.own[parsed.drop] > 0)) return null;
  const applied = applyUsiToBoard(board, move, 'black');
  if (!applied) return null;
  const after = applied.board;
  const reachAfter = new Set(attackedSquares(after, parsed.to));
  const reachBefore = new Set(parsed.drop ? [] : attackedSquares(board, /** @type {string} */ (parsed.from)));
  /** @type {AdviceCond[]} */
  const conds = [];
  const used = new Set([parsed.to]);
  // 当たっていた駒が逃げる(紐のない駒か、安い駒に当てられた駒だけ。角どうしが向き合うだけでは逃げない)。
  if (!parsed.drop && threatened(board, /** @type {string} */ (parsed.from))) {
    conds.push({ k: 'escape', sq: /** @type {string} */ (parsed.from), p: piece.kind });
  }
  // 守る: 相手の駒が当たっている自分の駒に、新しく紐をつける(いちばん高い駒)。
  const guard = [...after].filter(([square, item]) => item.color === 'black' && square !== parsed.to && reachAfter.has(square) && !reachBefore.has(square)
    && attackersOf(after, square, 'white').length)
    .sort((a, b) => (VALUE[b[1].kind] ?? 0) - (VALUE[a[1].kind] ?? 0))[0];
  if (guard) { conds.push({ k: 'guard', sq: guard[0], p: guard[1].kind }); used.add(guard[0]); }
  // ねらう: 動かした駒が新しく当てる相手の駒(いちばん高い駒)。
  const aim = [...after].filter(([square, item]) => item.color === 'white' && reachAfter.has(square) && !reachBefore.has(square))
    .sort((a, b) => (VALUE[b[1].kind] ?? 0) - (VALUE[a[1].kind] ?? 0))[0];
  if (aim) { conds.push({ k: 'aim', sq: aim[0], p: aim[1].kind }); used.add(aim[0]); }
  // 行き先のマス(空いている・取る相手の駒)。
  const target = board.get(parsed.to);
  conds.push(target ? { k: 'at', sq: parsed.to, who: 'opp', p: target.kind } : { k: 'at', sq: parsed.to, who: 'empty' });
  const bishop = piece.kind === 'B' || piece.kind === '+B';
  const room = ADVICE_MAX_CONDS - (bishop && bishopsFacing(board) !== null ? 1 : 0);
  // 行き先のまわりの相手の駒(近い順、同じ近さなら高い駒から)。
  const to = squareXY(parsed.to);
  const near = [...board].filter(([square, item]) => item.color === 'white' && !used.has(square)
    && Math.max(Math.abs(squareXY(square).x - to.x), Math.abs(squareXY(square).y - to.y)) <= NEAR)
    .map(([square, item]) => ({ square, item, d: Math.max(Math.abs(squareXY(square).x - to.x), Math.abs(squareXY(square).y - to.y)) }))
    .sort((a, b) => a.d - b.d || (VALUE[b.item.kind] ?? 0) - (VALUE[a.item.kind] ?? 0));
  for (const { square, item } of near) {
    if (conds.length >= room) break;
    conds.push({ k: 'at', sq: square, who: 'opp', p: item.kind });
  }
  if (bishop) {
    const facing = bishopsFacing(board);
    if (facing !== null) conds.push({ k: 'bishops', open: facing });
  }
  return { move, pk: piece.kind, conds: conds.slice(0, ADVICE_MAX_CONDS) };
}

/**
 * @typedef {{ k: 'at', sq: string, who: 'own' | 'opp' | 'empty', p?: string, off?: boolean }
 *   | { k: 'escape' | 'guard' | 'aim', sq: string, p: string, off?: boolean }
 *   | { k: 'bishops', open: boolean, off?: boolean }} AdviceCond
 */

/** 先手から見た形の盤で、条件が成り立つか(moveは先手から見た形の教えの手)。 */
function condHolds(cond, board, move) {
  const parsed = parseUsiMove(move);
  if (!parsed) return false;
  if (cond.k === 'bishops') return bishopsFacing(board) === cond.open;
  const piece = board.get(cond.sq);
  if (cond.k === 'at') {
    if (cond.who === 'empty') return !piece;
    return Boolean(piece) && piece?.color === (cond.who === 'own' ? 'black' : 'white') && piece?.kind === cond.p;
  }
  if (cond.k === 'escape') return piece?.color === 'black' && piece.kind === cond.p && threatened(board, cond.sq);
  const applied = applyUsiToBoard(board, move, 'black');
  if (!applied) return false;
  const reach = attackedSquares(applied.board, parsed.to);
  if (cond.k === 'guard') return piece?.color === 'black' && piece.kind === cond.p && reach.includes(cond.sq) && attackersOf(applied.board, cond.sq, 'white').length > 0;
  if (cond.k === 'aim') return piece?.color === 'white' && piece.kind === cond.p && reach.includes(cond.sq);
  return false;
}

/**
 * その局面で、教えの手が使えるか。同じ局面ならexact。条件の札(外していないもの)が全部合えば似た局面。
 * どちらでも、教えた駒が同じマスにいる(打つ駒を持っている)こと、行き先に自分の駒がないことは決まり。
 * @param {Advice} advice
 * @param {string} sfen
 * @returns {{ move: string, exact: boolean } | null} moveはその局面の向きの手
 */
export function adviceFits(advice, sfen) {
  if (!advice?.move) return null;
  const { turn, board, hands } = normalizePosition(sfen);
  const real = (usi) => (turn === 'white' ? flipMove(usi) : usi);
  if (advice.key && adviceKey(sfen) === advice.key) return { move: real(advice.move), exact: true };
  const parsed = parseUsiMove(advice.move);
  if (!parsed) return null;
  if (parsed.drop) {
    if (!(hands.own[parsed.drop] > 0)) return null;
    if (board.has(parsed.to)) return null;
  } else {
    const piece = board.get(/** @type {string} */ (parsed.from));
    if (!piece || piece.color !== 'black' || piece.kind !== advice.pk) return null;
    if (board.get(parsed.to)?.color === 'black') return null;
  }
  const active = (advice.conds ?? []).filter((cond) => !cond.off);
  if (!active.length) return null;
  return active.every((cond) => condHolds(cond, board, advice.move)) ? { move: real(advice.move), exact: false } : null;
}

/**
 * 教えの一覧から、その局面で使う教えを選ぶ。同じ局面の教えを先に、ほかは新しく教えた順。
 * @param {readonly Advice[]} list
 * @param {string} sfen
 * @returns {{ id: string, move: string, exact: boolean } | null}
 */
export function findAdvice(list, sfen) {
  if (!list?.length) return null;
  const key = adviceKey(sfen);
  const exact = list.find((advice) => advice.key === key);
  if (exact) {
    const fit = adviceFits(exact, sfen);
    if (fit) return { id: exact.id, ...fit };
  }
  for (const advice of [...list].reverse()) {
    if (advice.key === key) continue;
    const fit = adviceFits(advice, sfen);
    if (fit) return { id: advice.id, ...fit };
  }
  return null;
}

/**
 * @typedef {{ id: string, key: string, sfen: string, side: 'black' | 'white', usi: string, move: string, pk: string,
 *   conds: AdviceCond[], n: number, w: number, card?: string, t?: number, g?: string }} Advice
 */

/**
 * 教えを作戦帳に残す(書き換えてよい写しを渡す)。同じ局面の教えは書き換える。多すぎたら古い順に忘れる。
 * @param {any} book
 * @param {{ sfen: string, usi: string, conds?: AdviceCond[], card?: string, turn?: number, game?: string }} lesson
 * @returns {Advice | null}
 */
export function addAdvice(book, { sfen, usi, conds, card = '', turn = 0, game = '' }) {
  const made = adviceConditions(sfen, usi);
  if (!book || !made) return null;
  const key = adviceKey(sfen);
  const side = String(sfen).split(/\s+/)[1] === 'w' ? 'white' : 'black';
  book.advice = (book.advice ?? []).filter((item) => item.key !== key);
  const seq = (book.adviceSeq ?? 0) + 1;
  book.adviceSeq = seq;
  /** @type {Advice} */
  const entry = { id: `a${seq}`, key, sfen, side, usi, move: made.move, pk: made.pk, conds: conds ?? made.conds, n: 0, w: 0, card, t: turn, g: game };
  book.advice.push(entry);
  while (book.advice.length > ADVICE_LIMIT) book.advice.shift();
  return entry;
}

/** 教えを忘れさせる(書き換えてよい写しを渡す)。 */
export function forgetAdvice(book, id) {
  if (!book?.advice) return false;
  const before = book.advice.length;
  book.advice = book.advice.filter((item) => item.id !== id);
  return book.advice.length < before;
}

/** その対局で教えた回数(1局3回まで)。 */
export function advisedCount(book, game) {
  return game ? (book?.advice ?? []).filter((item) => item.g === game).length : 0;
}

/** 本局に渡す教え(外した札は渡さない)。 */
export function adviceSpec(book) {
  return (book?.advice ?? []).map((item) => ({ id: item.id, key: item.key, move: item.move, pk: item.pk, conds: (item.conds ?? []).filter((cond) => !cond.off) }));
}

/**
 * 観戦した本局で使った教えの局数と勝ちを数える(1局で何度使っても1局。書き換えてよい写しを渡す)。
 * @returns {{ used: number, similar: number }} usedは使った教えの数、similarはそのうち似た局面で使った手の数
 */
export function noteAdviceGame(book, entries, { win }) {
  const ids = new Set();
  let similar = 0;
  for (const entry of entries ?? []) {
    const d = entry?.d;
    if (d?.s !== 'advice' || !d.a) continue;
    ids.add(d.a);
    if (!d.x) similar += 1;
  }
  for (const item of book?.advice ?? []) {
    if (!ids.has(item.id)) continue;
    item.n = (item.n ?? 0) + 1;
    if (win) item.w = (item.w ?? 0) + 1;
  }
  return { used: ids.size, similar };
}

/** マスの書き方(「7七」)。sideの側の向きで見せる(先手から見た形のマスを戻す)。 */
function squareText(square, side) {
  const real = side === 'white' ? flipSquare(square) : square;
  const { x, y } = squareXY(real);
  return `${ZEN_NUM[x]}${KANJI_NUM[y]}`;
}

/**
 * 条件の札の言葉。sideは教えた局の弟子の側(後手の局は盤を戻して書く)。
 * @param {AdviceCond} cond
 * @param {'black' | 'white'} side
 */
export function condText(cond, side = 'black') {
  if (cond.k === 'bishops') return cond.open ? '角どうしが向き合っている' : '角道が閉じている';
  const at = squareText(cond.sq, side);
  const name = PIECE_NAMES[/** @type {keyof typeof PIECE_NAMES} */ (cond.p ?? '')] ?? '';
  if (cond.k === 'escape') return `${at}の${name}が当たっている（逃げる）`;
  if (cond.k === 'guard') return `${at}の${name}を守る`;
  if (cond.k === 'aim') return cond.p === 'K' ? `相手の玉に王手` : `${at}の相手の${name}をねらう`;
  if (cond.who === 'empty') return `${at}が空いている`;
  return `${at}に${cond.who === 'own' ? '自分' : '相手'}の${name}`;
}

/**
 * 教える手の見立て(将棋AI（論理）の浅い読み)。bestはその局面の最善の手、lossは教えの手が最善より悪い分。
 * @param {string} sfen
 * @param {string} usi
 * @returns {{ best: string, loss: number } | null}
 */
export function judgeAdvice(sfen, usi, { depth = 3, maxTimeMs = 600 } = {}) {
  const best = searchBestMove(sfen, { depth, maxTimeMs });
  if (!best?.move) return null;
  const scores = scoreMoves(sfen, [usi, best.move], { depth, maxTimeMs });
  const mine = scores.get(usi)?.score;
  const top = scores.get(best.move)?.score;
  if (mine === undefined || top === undefined) return null;
  return { best: best.move, loss: Math.max(0, Math.round(top - mine)) };
}

/**
 * 作戦帳のシートの「師匠の教え」の行(新しい順)。
 * @returns {{ id: string, sfen: string, usi: string, side: 'black' | 'white', conds: string[], exactOnly: boolean, games: number, wins: number }[]}
 */
export function adviceRows(book) {
  return [...(book?.advice ?? [])].reverse().map((item) => {
    const active = (item.conds ?? []).filter((cond) => !cond.off);
    return { id: item.id, sfen: item.sfen, usi: item.usi, side: item.side, conds: active.map((cond) => condText(cond, item.side)), exactOnly: !active.length, games: item.n ?? 0, wins: item.w ?? 0 };
  });
}
