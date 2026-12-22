// 1手で盤に起きたこと(docs/design/disciple-mode-design.mdの52-3。心得帳のK1)。
// 「いい手／よくない手」の良し悪しは、手そのものではなく、その手で盤に起きたことに付ける。
// 指した手の前後の盤を比べて起きたことを取り出し、札の言葉にして、原因らしい順に6枚まで並べる。
// 新しい探索はしない。指した側から見た形(先手の向き。後手の手は盤を180度回す)で比べ、
// 盤に印を付けるマスだけを、その局面の向きに戻して持つ。画面と保存の仕組みには依存しない。

import { flipMove, flipSquare, normalizePosition } from '../disciple/disciple-advice.mjs';
import { applyUsiToBoard, attackedSquares, attackersOf, findKing, isKingAttacked, parseUsiMove, squareXY, xySquare } from './piece-movement.mjs';
import { FastBoard } from './fast-board.mjs';
import { evaluateTerms } from '../ai/logic-search.mjs';

/** 1手の札の数の上限(UD:9 選択肢を少なく)。 */
export const EFFECT_MAX_CARDS = 6;

const PIECE_NAMES = Object.freeze({
  P: '歩', L: '香', N: '桂', S: '銀', G: '金', B: '角', R: '飛車', K: '玉',
  '+P': 'と金', '+L': '成香', '+N': '成桂', '+S': '成銀', '+B': '馬', '+R': '竜',
});
const VALUE = Object.freeze({ P: 1, L: 3, N: 3, S: 4, G: 5, B: 7, R: 8, K: 20, '+P': 5, '+L': 5, '+N': 5, '+S': 5, '+B': 9, '+R': 10 });
/** 通り道を持つ駒(香・飛車・角・竜・馬)。 */
const SLIDERS = new Set(['L', 'R', 'B', '+R', '+B']);
const GUARDS = new Set(['G', 'S', '+P', '+L', '+N', '+S']);

/**
 * 起きたことの系統。並びは、形の点の動きが同じときの順(原因らしいものを上に)。
 * 「場所」と「駒」はいちばん勘違いを生みやすいので、いつも最後に置く。
 */
export const EFFECT_FAMILIES = Object.freeze(['line', 'take', 'hit', 'guard', 'pawn', 'place', 'piece']);
export const FAMILY_NAMES = Object.freeze({
  line: '通り道', take: '取られやすさ', hit: '当たり', guard: '守り', pawn: '歩', place: '場所', piece: '駒',
});
/** 系統ごとに、形の点(evaluateTerms)のどの項目の動きを見るか。 */
const FAMILY_TERMS = Object.freeze({
  line: ['mobility'],
  take: ['hanging', 'loose'],
  hit: ['material', 'attacker', 'kingZone', 'camp'],
  guard: ['guard', 'kingCenter', 'castle'],
  pawn: ['pawnless', 'pawnFront'],
});
const LAST_FAMILIES = new Set(['place', 'piece']);

/**
 * @typedef {{ k: string, fam: string, p?: string, text: string, squares: string[] }} MoveEffect
 * kは起きたことの種類、pは関わる駒(先手の向きの駒の種類。相手の駒も大文字)。
 * squaresは盤に印を付けるマス(その局面の向き)。
 */

const nameOf = (kind) => PIECE_NAMES[kind] ?? kind;

/** 先手から見た形の盤で、自分の駒が取られそうか(紐がない、または安い駒に当たっている)。 */
function threatState(board, square) {
  const piece = board.get(square);
  if (!piece || piece.color !== 'black' || piece.kind === 'K') return null;
  const attackers = attackersOf(board, square, 'white');
  if (!attackers.length) return null;
  if (!attackersOf(board, square, 'black').length) return 'free';
  const own = VALUE[piece.kind] ?? 0;
  return attackers.some((item) => (VALUE[item.kind] ?? 99) < own) ? 'trade' : null;
}

/** 玉のまわり(8マス)。 */
function around(square) {
  const { x, y } = squareXY(square);
  const out = [];
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      if (!dx && !dy) continue;
      const sq = xySquare(x + dx, y + dy);
      if (sq) out.push(sq);
    }
  }
  return out;
}

/** 自分の玉のまわりの金銀(成駒を含む)の数。 */
function guardCount(board) {
  const king = findKing(board, 'black');
  if (!king) return 0;
  return around(king).filter((sq) => board.get(sq)?.color === 'black' && GUARDS.has(board.get(sq)?.kind ?? '')).length;
}

/** 自分の玉の逃げ道(自分の駒がなく、相手の駒が利いていないまわりのマス)の数。 */
function escapeCount(board) {
  const king = findKing(board, 'black');
  if (!king) return 0;
  const without = new Map(board);
  without.delete(king);
  return around(king).filter((sq) => board.get(sq)?.color !== 'black' && !attackersOf(without, sq, 'white').length).length;
}

/** 相手の玉のまわりに、自分の駒が利いている数(駒とマスの組の数)。 */
function kingPressure(board) {
  const king = findKing(board, 'white');
  if (!king) return 0;
  return [king, ...around(king)].reduce((sum, sq) => sum + attackersOf(board, sq, 'black').length, 0);
}

/** 通り道を持つ駒ごとの、利いているマスの集まり(動かした駒は除く)。 */
function sliderReach(board, color, skip) {
  /** @type {Map<string, { kind: string, reach: Set<string> }>} */
  const out = new Map();
  for (const [square, piece] of board) {
    if (piece.color !== color || square === skip || !SLIDERS.has(piece.kind)) continue;
    out.set(square, { kind: piece.kind, reach: new Set(attackedSquares(board, square)) });
  }
  return out;
}

/** その手の前後の形の点の動き(指した側から見て。項目ごと)。 */
function termDelta(sfen, usi) {
  try {
    const board = FastBoard.fromSfen(String(sfen).replace(/^sfen\s+/, ''));
    const sign = board.turn === 0 ? 1 : -1;
    const move = board.fromUsi(usi);
    if (!move) return null;
    const before = evaluateTerms(board, { shape: 3 });
    board.make(move);
    const after = evaluateTerms(board, { shape: 3 });
    /** @type {Record<string, number>} */
    const delta = {};
    for (const key of Object.keys(after)) delta[key] = sign * ((after[key] ?? 0) - (before[key] ?? 0));
    return delta;
  } catch {
    return null;
  }
}

/**
 * 1手で盤に起きたことを取り出す(並べる前の全部)。
 * @param {string} sfen 指す前の局面
 * @param {string} usi 指した手(その局面の向き)
 * @returns {MoveEffect[] | null}
 */
export function collectMoveEffects(sfen, usi) {
  const { turn, board, hands } = normalizePosition(sfen);
  const real = (square) => (turn === 'white' ? flipSquare(square) : square);
  const move = turn === 'white' ? flipMove(usi) : usi;
  const parsed = parseUsiMove(move);
  if (!parsed) return null;
  const from = parsed.from;
  const before = board.get(from ?? '');
  const piece = parsed.drop ? { color: 'black', kind: parsed.drop } : before;
  if (!piece || piece.color !== 'black') return null;
  if (parsed.drop && !(hands.own[parsed.drop] > 0)) return null;
  const applied = applyUsiToBoard(board, move, 'black');
  if (!applied) return null;
  const after = applied.board;
  const to = parsed.to;
  const moved = applied.moved.kind;
  const captured = board.get(to);
  /** @type {MoveEffect[]} */
  const effects = [];
  const add = (k, fam, text, squares, p) => effects.push({ k, fam, ...(p ? { p } : {}), text, squares: squares.map(real) });

  // 通り道: 自分の香・飛車・角の通り道をふさいだ／開けた。相手の大駒の通り道を止めた。
  const ownBefore = sliderReach(board, 'black', from);
  const ownAfter = sliderReach(after, 'black', to);
  for (const [square, { kind, reach }] of ownBefore) {
    const now = ownAfter.get(square)?.reach;
    if (!now) continue;
    if (!captured && reach.has(to) && now.size < reach.size) add('block', 'line', `${nameOf(kind)}の通り道をふさいだ`, [square, to], kind);
    else if (from && reach.has(from) && now.size > reach.size) add('open', 'line', `${nameOf(kind)}の通り道を開けた`, [square, from], kind);
  }
  const oppBefore = sliderReach(board, 'white', null);
  const oppAfter = sliderReach(after, 'white', null);
  for (const [square, { kind, reach }] of oppBefore) {
    const now = oppAfter.get(square)?.reach;
    if (now && reach.has(to) && !captured && now.size < reach.size) add('stop', 'line', `相手の${nameOf(kind)}の通り道を止めた`, [square, to], kind);
  }

  // 取られやすさ: 動かした駒に相手の駒が当たる。ほかの駒の紐が外れた。
  const exposed = threatState(after, to);
  if (exposed === 'free') add('exposed', 'take', `動かした${nameOf(moved)}がただで取られる`, [to], moved);
  else if (exposed === 'trade') add('exposed', 'take', `動かした${nameOf(moved)}が取り合いで損をする`, [to], moved);
  const loose = [...after].filter(([square, item]) => item.color === 'black' && square !== to && item.kind !== 'K'
    && threatState(after, square) && !threatState(board, square))
    .sort((a, b) => (VALUE[b[1].kind] ?? 0) - (VALUE[a[1].kind] ?? 0))[0];
  if (loose) add('loose', 'take', `${nameOf(loose[1].kind)}の紐が外れた`, [loose[0]], loose[1].kind);

  // 当たり: 駒を取った。相手の駒に当てた(両取り)。王手。相手の玉の近くに利きが増えた。
  if (captured) add('capture', 'hit', `相手の${nameOf(captured.kind)}を取った`, [to], captured.kind);
  const reachAfter = new Set(attackedSquares(after, to));
  const reachBefore = new Set(from ? attackedSquares(board, from) : []);
  const aims = [...after].filter(([square, item]) => item.color === 'white' && item.kind !== 'K' && reachAfter.has(square) && !reachBefore.has(square))
    .sort((a, b) => (VALUE[b[1].kind] ?? 0) - (VALUE[a[1].kind] ?? 0));
  if (aims.length >= 2) add('fork', 'hit', `${nameOf(aims[0][1].kind)}と${nameOf(aims[1][1].kind)}の両取りをかけた`, [aims[0][0], aims[1][0]], aims[0][1].kind);
  else if (aims.length) add('aim', 'hit', `相手の${nameOf(aims[0][1].kind)}に当てた`, [aims[0][0]], aims[0][1].kind);
  const check = isKingAttacked(after, 'white');
  if (check) add('check', 'hit', '王手をかけた', [findKing(after, 'white') ?? to]);
  else if (kingPressure(after) > kingPressure(board)) add('press', 'hit', '相手の玉の近くに利きが増えた', [findKing(after, 'white') ?? to]);

  // 守り: 玉のまわりの金銀が減った／増えた。玉の逃げ道が減った。
  const ownKing = findKing(after, 'black');
  const guardDiff = guardCount(after) - guardCount(board);
  if (guardDiff < 0) add('guardDown', 'guard', '玉のまわりの金銀が減った', [ownKing ?? to]);
  else if (guardDiff > 0) add('guardUp', 'guard', '玉のまわりの金銀が増えた', [ownKing ?? to]);
  if (escapeCount(after) < escapeCount(board)) add('escapeDown', 'guard', '玉の逃げ道が減った', [ownKing ?? to]);

  // 歩: 相手の歩とぶつけた。歩切れになった。位を取った。
  const rank = squareXY(to).y;
  const file = squareXY(to).x;
  if (moved === 'P') {
    const ahead = xySquare(file, rank - 1);
    if (!parsed.drop && ahead && after.get(ahead)?.color === 'white' && after.get(ahead)?.kind === 'P') add('clash', 'pawn', '歩を突いて相手の歩とぶつけた', [to, ahead]);
    // 飛車先(2筋)の歩を5段目へ伸ばすのは、位取りと呼ばない。
    if (!parsed.drop && !captured && rank === 5 && file !== 2) add('kurai', 'pawn', '位を取った', [to]);
  }
  if (parsed.drop === 'P' && hands.own.P === 1) add('pawnless', 'pawn', '歩切れになった', [to]);

  // 場所: 端の筋へ動いた。敵陣に入った／成った。自陣の下段へ引いた。
  const fromXY = from ? squareXY(from) : null;
  if ((file === 1 || file === 9) && (!fromXY || fromXY.x !== file)) add('edge', 'place', '端の筋へ動いた', [to]);
  if (parsed.promote) add('promote', 'place', `${nameOf(piece.kind)}が成った`, [to], piece.kind);
  else if (rank <= 3 && (!fromXY || fromXY.y > 3)) add('enter', 'place', '敵陣に入った', [to]);
  if (rank === 9 && fromXY && fromXY.y < 9) add('back', 'place', '自陣の下段へ引いた', [to]);

  // 駒: 動かした駒の種類。打った。
  if (parsed.drop) add('drop', 'piece', `${nameOf(piece.kind)}を打った`, [to], piece.kind);
  else add('piece', 'piece', `${nameOf(piece.kind)}を動かした`, [to], piece.kind);
  return effects;
}

/**
 * 1手で起きたことを、原因らしい順に札にする(6枚まで)。
 * 形の点が大きく動いた系統を先にし、同じなら系統の決まった順。「場所」「駒」はいつも最後。
 * @param {string} sfen 指す前の局面
 * @param {string} usi 指した手(その局面の向き)
 * @param {{ max?: number }} [options]
 * @returns {MoveEffect[]}
 */
export function moveEffects(sfen, usi, { max = EFFECT_MAX_CARDS } = {}) {
  const effects = collectMoveEffects(sfen, usi);
  if (!effects) return [];
  const delta = termDelta(sfen, usi) ?? {};
  const weight = (fam) => (FAMILY_TERMS[fam] ?? []).reduce((sum, key) => sum + Math.abs(delta[key] ?? 0), 0);
  const order = (fam) => EFFECT_FAMILIES.indexOf(fam);
  return effects
    .map((effect, index) => ({ effect, index, last: LAST_FAMILIES.has(effect.fam), w: weight(effect.fam) }))
    .sort((a, b) => Number(a.last) - Number(b.last) || (a.last ? order(a.effect.fam) - order(b.effect.fam) : b.w - a.w || order(a.effect.fam) - order(b.effect.fam)) || a.index - b.index)
    .slice(0, max)
    .map(({ effect }) => effect);
}

/**
 * 起きたことの見分けの印(広いものから狭いものへ)。心得の共通部分はこの印の重なりで取る。
 * たとえば香の通り道をふさいだ札は ['block', 'block:L']。
 * @param {MoveEffect} effect
 */
export function effectKeys(effect) {
  return effect.p ? [effect.k, `${effect.k}:${effect.p}`] : [effect.k];
}

/** 1手で起きたことの印をまとめる(重なりなし)。 */
export function moveEffectKeys(sfen, usi) {
  return [...new Set((collectMoveEffects(sfen, usi) ?? []).flatMap(effectKeys))];
}

/** 印ごとの、心得の言葉(「〜する」の形)。駒を持たない広い印は、駒を言わない言い方。 */
const KEY_PHRASES = Object.freeze({
  block: (p) => (p ? `${nameOf(p)}の通り道をふさぐ` : '自分の香・飛車・角の通り道をふさぐ'),
  open: (p) => (p ? `${nameOf(p)}の通り道を開ける` : '香・飛車・角の通り道を開ける'),
  stop: (p) => (p ? `相手の${nameOf(p)}の通り道を止める` : '相手の大駒の通り道を止める'),
  exposed: (p) => (p ? `動かした${nameOf(p)}を取られる形にする` : '動かした駒を取られる形にする'),
  loose: (p) => (p ? `${nameOf(p)}の紐を外す` : 'ほかの駒の紐を外す'),
  capture: (p) => (p ? `相手の${nameOf(p)}を取る` : '相手の駒を取る'),
  fork: (p) => (p ? `${nameOf(p)}をねらう両取りをかける` : '両取りをかける'),
  aim: (p) => (p ? `相手の${nameOf(p)}に当てる` : '相手の駒に当てる'),
  check: () => '王手をかける',
  press: () => '相手の玉の近くに利きを増やす',
  guardDown: () => '玉のまわりの金銀を減らす',
  guardUp: () => '玉のまわりの金銀を増やす',
  escapeDown: () => '玉の逃げ道を減らす',
  clash: () => '歩を突いて相手の歩とぶつける',
  kurai: () => '位を取る',
  pawnless: () => '最後の歩を打って歩切れになる',
  edge: () => '端の筋へ動かす',
  promote: (p) => (p ? `${nameOf(p)}が成る` : '駒が成る'),
  enter: () => '敵陣に入る',
  back: () => '自陣の下段へ引く',
  piece: (p) => (p ? `${nameOf(p)}を動かす` : '駒を動かす'),
  drop: (p) => (p ? `${nameOf(p)}を打つ` : '駒を打つ'),
});

/** 印1つの心得の言葉(「block:L」→「香の通り道をふさぐ」)。知らない印は空。 */
export function keyPhrase(key) {
  const [k, p] = String(key).split(':');
  return KEY_PHRASES[k]?.(p) ?? '';
}

/** いちばん狭い印(駒のある札は駒つきの印)。 */
export const narrowKey = (effect) => effectKeys(effect).at(-1) ?? effect.k;

/** 印の組を1つの言葉にする(「A、B、しかもC」)。 */
export function keysPhrase(keys) {
  const phrases = keys.map(keyPhrase).filter(Boolean);
  if (phrases.length <= 1) return phrases[0] ?? '';
  return `${phrases.slice(0, -1).join('、')}、しかも${phrases.at(-1)}`;
}

/** その手で、印の組がすべて起きたか。 */
export function movesMatchKeys(sfen, usi, keys) {
  if (!keys?.length) return false;
  const got = new Set(moveEffectKeys(sfen, usi));
  return keys.every((key) => got.has(key));
}
