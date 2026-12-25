/**
 * 読み切り(docs/design/read-out-design.md)。詰みを読み切ったと合図し、そこからは自分の読みだけで詰ませる。
 * 1局の状態の移り変わり・できたと認める条件・記録の読み書き。詰みがあるかは調べない(教えない)。画面に依存しない。
 */

import { isEndgame } from '../coach/coach-insight.mjs';
import { finishingMate } from './mate-finish.mjs';

export const READ_OUT_KEY = 'yacobihime:shogi-match:read-out:v1';
/** 「読み切り」と認めるいちばん短い手数。1手詰めは、読み切ったとは言わない(D:4-8)。 */
export const READ_OUT_MIN_PLIES = 3;
/** 名場面の札にする、いちばん短い手数。 */
export const READ_OUT_CARD_PLIES = 5;

/**
 * 1局の状態。idle=まだ、armed=構え(何も失わない)、reading=読み切り中、broken=途切れた、done=できた。
 * fromは合図した王手の手数(1始まり)、checksは続けた王手の回数。
 * @typedef {{ phase: 'idle' | 'armed' | 'reading' | 'broken' | 'done', from: number, checks: number }} ReadOutState
 */
/** @typedef {{ plies: number, at: number, eventText: string, label: string, opponent: string }} ReadOutBest */
/** @typedef {{ count: number, best: ReadOutBest | null, told: boolean }} ReadOutRecords */

/** @returns {ReadOutState} */
export const emptyReadOut = () => ({ phase: 'idle', from: 0, checks: 0 });

/** 押したとき。まだなら構え、構えなら取り消す。ほかは変わらない。 @param {ReadOutState} state @returns {ReadOutState} */
export function armReadOut(state) {
  if (state.phase === 'idle') return { phase: 'armed', from: 0, checks: 0 };
  return state.phase === 'armed' ? emptyReadOut() : state;
}

/**
 * 自分が1手指したとき。構えで王手なら始まり、王手でなければ「まだ」に戻る。読み切り中に王手でない手を指すと途切れる。
 * @param {ReadOutState} state
 * @param {{ ply: number, check: boolean }} move plyは指した手の手数(1始まり)、checkは王手か(詰みも王手)
 * @returns {ReadOutState}
 */
export function readOutOnMove(state, { ply, check }) {
  if (state.phase === 'armed') return check ? { phase: 'reading', from: ply, checks: 1 } : emptyReadOut();
  if (state.phase !== 'reading') return state;
  return check ? { ...state, checks: state.checks + 1 } : { ...state, phase: 'broken' };
}

/** 待ったをしたとき。構えはほどける(読み切り中は待ったを使えない)。 @param {ReadOutState} state @returns {ReadOutState} */
export const readOutOnUndo = (state) => (state.phase === 'armed' ? emptyReadOut() : state);

/** その局の残りの閃きと待ったを手放したか。途切れても戻らない。 @param {ReadOutState} state */
export const readOutSpent = (state) => state.phase === 'reading' || state.phase === 'broken' || state.phase === 'done';

/**
 * 読み切ったか。詰みで勝ち、合図のあとの自分の手がすべて王手で、合図から3手詰め以上。
 * 前から王手が続いていても、数えるのは合図から(両者の手を数える。詰将棋と同じ)。
 * @param {ReadOutState} state
 * @param {{ to: number } | null | undefined} mate 詰みで終わった棋譜の寄せ(mate-finish.mjsのfinishingMate)
 * @returns {{ plies: number, from: number } | null}
 */
export function readOutResult(state, mate) {
  if (state.phase !== 'reading' || !mate || state.from < 1) return null;
  const plies = mate.to - state.from + 1;
  return plies >= READ_OUT_MIN_PLIES ? { plies, from: state.from } : null;
}

/** 棋譜から決める。 @param {ReadOutState} state @param {string[]} moves @param {string} initialSfen */
export const readOutOf = (state, moves, initialSfen) => readOutResult(state, state.phase === 'reading' ? finishingMate(moves, { initialSfen }) : null);

/** 途中の局面から始めた対局は、中盤の入口を過ぎたところから数える(玉のまわりの様子だけで決まるように)。 */
const MIDGAME_START_PLY = 31;
/**
 * 読み切りを押せる終盤か。助言と同じisEndgame。終盤戦のように途中の局面から始めた対局は、はじめから玉のまわりで決める。
 * @param {string} sfen いまの局面
 * @param {number} plies この対局で指した手数
 * @param {string} initialSfen はじめの局面
 */
export function readOutReady(sfen, plies, initialSfen) {
  const fromTheStart = /ppppppppp\/9\/9\/9\/PPPPPPPPP/.test(initialSfen);
  return isEndgame(sfen, fromTheStart ? plies : plies + MIDGAME_START_PLY);
}

/**
 * 保存した対局から戻す。読み切り中のはずなのに合図の手が分からない値は、途切れたことにする(閃きと待ったは戻さない)。
 * @param {unknown} value
 * @param {number} plies 戻した手数
 * @returns {ReadOutState}
 */
export function restoreReadOut(value, plies) {
  const saved = value && typeof value === 'object' ? /** @type {Record<string, any>} */ (value) : {};
  if (saved.phase === 'armed') return { phase: 'armed', from: 0, checks: 0 };
  if (!['reading', 'broken', 'done'].includes(saved.phase)) return emptyReadOut();
  const known = Number.isInteger(saved.from) && saved.from >= 1 && saved.from <= plies;
  const checks = Number.isInteger(saved.checks) && saved.checks >= 1 && saved.checks <= plies ? saved.checks : 1;
  return { phase: saved.phase === 'reading' && !known ? 'broken' : saved.phase, from: known ? saved.from : 0, checks };
}

/** @returns {ReadOutRecords} */
export const emptyReadOutRecords = () => ({ count: 0, best: null, told: false });

const text = (value) => (typeof value === 'string' ? value.slice(0, 80) : '');
/** 保存した記録。読めなければ空。 @param {Pick<Storage, 'getItem'> | null | undefined} storage @returns {ReadOutRecords} */
export function loadReadOutRecords(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(READ_OUT_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return emptyReadOutRecords();
    const best = raw.best && Number.isInteger(raw.best.plies) && raw.best.plies >= READ_OUT_MIN_PLIES ? {
      plies: raw.best.plies, at: Number.isFinite(raw.best.at) ? raw.best.at : 0,
      eventText: text(raw.best.eventText), label: text(raw.best.label), opponent: text(raw.best.opponent),
    } : null;
    return { count: Number.isInteger(raw.count) && raw.count > 0 ? raw.count : best ? 1 : 0, best, told: raw.told === true };
  } catch {
    return emptyReadOutRecords();
  }
}

/** 保存する。できなくても遊びは止めない。 @param {Pick<Storage, 'setItem'> | null | undefined} storage @param {ReadOutRecords} records */
export function saveReadOutRecords(storage, records) {
  try {
    storage?.setItem(READ_OUT_KEY, JSON.stringify(records));
  } catch {
    // 保存できない環境では、この局の知らせだけにする。
  }
}

/**
 * 読み切った1局を足す。isBestは、前の記録より長いか(前の記録がなければ偽。比べるものがないため。寄せの記録と同じ)。
 * @param {ReadOutRecords} records @param {ReadOutBest} item
 * @returns {{ records: ReadOutRecords, isBest: boolean }}
 */
export function addReadOut(records, item) {
  const longer = !records.best || item.plies > records.best.plies;
  return { records: { ...records, count: records.count + 1, best: longer ? item : records.best }, isBest: longer && Boolean(records.best) };
}
