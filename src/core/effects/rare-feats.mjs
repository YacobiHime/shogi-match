// 珍しい出来事(docs/design/jantama-reference-design.mdの9章)。将棋でめったに起きないことを、終局した棋譜から見つけて札にする。
// 判定は盤の記録だけで決める(新しい探索はしない)。画面と保存の仕組みに依存しない。

import { appendUsiMove, createGameRecord, enumerateLegalMoves, STANDARD_SFEN } from '../../board/game-state';
import { finishingMate } from '../match/mate-finish.mjs';
import { attackersOf, findKing, opponentOf, parseUsiMove, relativeRank } from '../rules/piece-movement.mjs';
import { parseSfenBoard } from '../rules/sfen-board.mjs';

export const RARE_FEATS_KEY = 'yacobihime:shogi-match:rare-feats:v1';

/**
 * 札の目録(9章の表)。noteは結果の窓とノートに出す「何が起きたか」の1行、hintはまだ取っていない札に出す条件。
 * wholeGameは、はじめの局面から指した対局だけで数える札。
 * @type {readonly { id: string, label: string, stars: 1 | 2 | 3, note: string, hint: string, wholeGame?: boolean }[]}
 */
export const RARE_FEATS = Object.freeze([
  { id: 'miyako', label: '都詰め', stars: 3, note: '盤の真ん中、5五で詰ませた', hint: '相手の玉を盤の真ん中（5五）で詰ませる' },
  { id: 'zengoma', label: '全駒', stars: 3, note: '相手の駒を玉のほか全部取った', hint: '相手の駒を玉のほか全部取って勝つ' },
  { id: 'double-check', label: '両王手で詰み', stars: 2, note: '2枚の駒で同時に王手をかけて詰ませた', hint: '2枚の駒で同時に王手をかけて詰ませる' },
  { id: 'discovered', label: '空き王手で詰み', stars: 2, note: '動かした駒の後ろの駒で詰ませた', hint: '動かした駒の後ろの駒の王手で詰ませる' },
  { id: 'funari', label: '成らずで詰み', stars: 2, note: '成れる駒を成らずに動かして詰ませた', hint: '成れる駒を、わざと成らずに動かして詰ませる' },
  { id: 'pawn-mate', label: '突き歩詰め', stars: 2, note: '盤の上の歩を突いて詰ませた', hint: '盤の上の歩を突いて詰ませる（打つのは反則）' },
  { id: 'entering-king', label: '入玉して勝つ', stars: 2, note: '玉が相手の陣地に入ったまま勝った', hint: '自分の玉が相手の陣地（3段目より奥）にいるまま勝つ' },
  { id: 'shutout', label: '完封', stars: 2, note: '駒を1枚も取らせずに勝った', hint: '相手に駒を1枚も取らせずに勝つ（はじめの局面から）', wholeGame: true },
  { id: 'four-majors', label: '大駒4枚', stars: 2, note: '飛車2枚と角2枚を全部手にして勝った', hint: '飛車2枚と角2枚を全部自分のものにして勝つ' },
  { id: 'long-mate', label: '長い寄せ', stars: 2, note: '15手以上の王手の連続で詰ませた', hint: '15手以上の王手の連続で詰ませる' },
  { id: 'perpetual-win', label: '連続王手の千日手で勝つ', stars: 2, note: '相手の連続王手の千日手で勝った', hint: '相手が連続王手の千日手で反則になって勝つ' },
  { id: 'knight-mate', label: '桂馬で詰み', stars: 1, note: '桂馬の王手で詰ませた', hint: '桂馬で王手をかけて詰ませる' },
  { id: 'lightning', label: '電光石火', stars: 1, note: '41手以内で詰ませた', hint: 'はじめの局面から41手以内で詰ませる', wholeGame: true },
  { id: 'sennichite', label: '千日手', stars: 1, note: '同じ局面が4回あらわれて引き分けた', hint: '千日手で引き分ける' },
]);

const FEAT_BY_ID = new Map(RARE_FEATS.map((feat) => [feat.id, feat]));
/** 札のidから札。知らないidはnull。 */
export const rareFeat = (id) => FEAT_BY_ID.get(id) ?? null;

/** 長い寄せの手数(王手の連続。両者の手を合わせて数える)。 */
export const LONG_MATE_PLIES = 15;
/** 電光石火の手数(両者の手を合わせて)。 */
export const LIGHTNING_PLIES = 41;

const MAJOR_KINDS = new Set(['R', '+R', 'B', '+B']);
const PROMOTABLE = new Set(['P', 'L', 'N', 'S', 'B', 'R']);

/** SFENの持ち駒(「2Pb」など)を、先後ごとの駒の数にする。 */
function parseHands(sfen) {
  const field = String(sfen ?? '').replace(/^sfen\s+/, '').trim().split(/\s+/)[2] ?? '-';
  const hands = { black: {}, white: {} };
  if (field === '-') return hands;
  let count = '';
  for (const symbol of field) {
    if (/[0-9]/.test(symbol)) {
      count += symbol;
      continue;
    }
    const color = symbol === symbol.toUpperCase() ? 'black' : 'white';
    const kind = symbol.toUpperCase();
    hands[color][kind] = (hands[color][kind] ?? 0) + (Number(count) || 1);
    count = '';
  }
  return hands;
}

/** その駒が成れる動きだったか(成れる駒で、動く前か後が相手の陣地)。 */
function couldPromote(kind, from, to, color) {
  if (!PROMOTABLE.has(kind)) return false;
  return relativeRank(from, color) <= 3 || relativeRank(to, color) <= 3;
}

/**
 * 終局した対局の珍しい出来事。プレイヤーの側から見る。
 * winnerはプレイヤーの勝ちか('player')・相手の勝ちか('opponent')・引き分けか(null)。
 * fromStartは、はじめの局面(平手)から指した対局か(完封・電光石火はそのときだけ)。
 * 棋譜が読めないときは空。
 * @param {{ moves: string[], initialSfen?: string, playerColor: 'black' | 'white', winner: 'player' | 'opponent' | null, reason: string, fromStart?: boolean }} game
 * @returns {string[]} 札のid(目録の順)
 */
export function detectRareFeats({ moves, initialSfen = STANDARD_SFEN, playerColor, winner, reason, fromStart = false }) {
  const found = new Set();
  if (reason === 'repetition' && !winner) found.add('sennichite');
  if (reason === 'perpetual-check' && winner === 'player') found.add('perpetual-win');
  if (winner !== 'player' || !Array.isArray(moves) || !moves.length) return orderFeats(found);
  let record;
  try {
    record = createGameRecord(initialSfen);
  } catch {
    return orderFeats(found);
  }
  const opponent = opponentOf(playerColor);
  const firstMover = record.position.color === 'white' ? 'white' : 'black';
  let opponentCaptured = false;
  let before = null;
  for (const [index, usi] of moves.entries()) {
    const mover = index % 2 === 0 ? firstMover : opponentOf(firstMover);
    const board = parseSfenBoard(record.position.sfen);
    const parsed = parseUsiMove(usi);
    if (!parsed) return orderFeats(found);
    if (mover === opponent && !parsed.drop && board.get(parsed.to)) opponentCaptured = true;
    if (index === moves.length - 1) before = { board, parsed, mover };
    if (!appendUsiMove(record, usi)) return orderFeats(found);
  }
  const finalSfen = record.position.sfen;
  const board = parseSfenBoard(finalSfen);
  const hands = parseHands(finalSfen);

  const ownKing = findKing(board, playerColor);
  if (ownKing && relativeRank(ownKing, playerColor) <= 3) found.add('entering-king');
  const opponentPieces = [...board.values()].filter((piece) => piece.color === opponent && piece.kind !== 'K').length;
  const opponentHand = Object.values(hands[opponent]).reduce((sum, value) => sum + value, 0);
  if (!opponentPieces && !opponentHand) found.add('zengoma');
  const majors = [...board.values()].filter((piece) => piece.color === playerColor && MAJOR_KINDS.has(piece.kind)).length
    + (hands[playerColor].R ?? 0) + (hands[playerColor].B ?? 0);
  if (majors >= 4) found.add('four-majors');
  if (fromStart && !opponentCaptured) found.add('shutout');

  const mated = reason === 'checkmate' && record.position.checked && !enumerateLegalMoves(record.position).length;
  if (mated && before?.mover === playerColor) {
    const king = findKing(board, opponent);
    const checkers = king ? attackersOf(board, king, playerColor) : [];
    const { parsed } = before;
    const movedKind = parsed.drop ?? before.board.get(parsed.from)?.kind ?? '';
    if (king === '5e') found.add('miyako');
    if (checkers.length >= 2) found.add('double-check');
    if (checkers.length && !checkers.some(({ square }) => square === parsed.to)) found.add('discovered');
    if (!parsed.drop && !parsed.promote && couldPromote(movedKind, parsed.from, parsed.to, playerColor)) found.add('funari');
    if (!parsed.drop && movedKind === 'P') found.add('pawn-mate');
    if (checkers.some(({ square, kind }) => square === parsed.to && kind === 'N')) found.add('knight-mate');
    const mate = finishingMate(moves, { initialSfen });
    if (mate && mate.plies >= LONG_MATE_PLIES) found.add('long-mate');
    if (fromStart && moves.length <= LIGHTNING_PLIES) found.add('lightning');
  }
  return orderFeats(found);
}

function orderFeats(found) {
  return RARE_FEATS.filter(({ id }) => found.has(id)).map(({ id }) => id);
}

/**
 * @typedef {{ feats: Record<string, { count: number, firstAt: number }> }} RareFeatState
 */

/** 空の記録。 @returns {RareFeatState} */
export const emptyRareFeats = () => ({ feats: {} });

/**
 * 1局の札を記録に足す。freshは、この対局で初めて取った札のid。
 * @param {RareFeatState} state
 * @param {string[]} ids
 * @param {number} [at]
 */
export function addRareFeats(state, ids, at = Date.now()) {
  const feats = { ...(state?.feats ?? {}) };
  const fresh = [];
  for (const id of new Set(ids)) {
    if (!FEAT_BY_ID.has(id)) continue;
    const current = feats[id];
    feats[id] = { count: (current?.count ?? 0) + 1, firstAt: current?.firstAt ?? at };
    if (!current) fresh.push(id);
  }
  return { state: { feats }, fresh };
}

/** 集めた札の種類の数。 */
export const rareFeatCount = (state) => Object.keys(state?.feats ?? {}).filter((id) => FEAT_BY_ID.has(id)).length;

/**
 * 結果の窓の行。初めての札は「はじめて」。
 * @param {string[]} ids
 * @param {string[]} fresh
 */
export function rareFeatLines(ids, fresh = []) {
  const first = new Set(fresh);
  return ids.flatMap((id) => {
    const feat = FEAT_BY_ID.get(id);
    return feat ? [{ id, label: feat.label, note: feat.note, stars: feat.stars, fresh: first.has(id) }] : [];
  });
}

/**
 * ノートのカード。取っていない札は条件(hint)を見せる(存在だけ見せる。D:5-1)。seenAtより後に初めて取った札はNEW。
 * @param {{ feats: Record<string, { count: number, firstAt: number }> }} state
 * @param {{ seenAt?: number }} [options]
 */
export function rareFeatCards(state, { seenAt = 0 } = {}) {
  return RARE_FEATS.map((feat) => {
    const got = state?.feats?.[feat.id];
    return {
      id: feat.id, label: feat.label, stars: feat.stars, text: got ? feat.note : feat.hint,
      count: got?.count ?? 0, got: Boolean(got), isNew: Boolean(got && seenAt && got.firstAt > seenAt),
    };
  });
}

/** @returns {RareFeatState} */
export function loadRareFeats(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(RARE_FEATS_KEY) ?? 'null');
    /** @type {RareFeatState['feats']} */
    const feats = {};
    for (const [id, entry] of Object.entries(parsed?.feats ?? {})) {
      const count = Math.floor(Number(entry?.count));
      if (FEAT_BY_ID.has(id) && count > 0) feats[id] = { count, firstAt: Number(entry.firstAt) || 0 };
    }
    return { feats };
  } catch {
    return emptyRareFeats();
  }
}

export function saveRareFeats(storage, state) {
  try {
    storage?.setItem(RARE_FEATS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
