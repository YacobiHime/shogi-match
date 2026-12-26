// 負けた相手に教わる感想戦の1か所(docs/design/opponent-memory-design.mdの8章)。終わった1局から、勝率が大きく下がった自分の1手を1つだけ選ぶ。
// 探索は外から渡す関数でする。画面に依存しない。

import { parseSfenBoard } from '../rules/sfen-board.mjs';
import { characterSituation } from '../world/player-character.mjs';
import { TESUJI_NAMES, detectTesuji } from '../coach/move-tesuji.mjs';
import { applyUsiToBoard, freeCapture } from './review-tactics.mjs';
import { winRateFor } from './guided-review.mjs';

/** 感想戦を出す手数の下限。短い対局は、教わる局面がない。 */
export const LESSON_MIN_PLIES = 30;
/** 合わせた読みの時間の上限。 */
export const LESSON_BUDGET_MS = 4000;
/** 下がる前の勝率(%)がこれより低い所は選ばない(もう苦しかった所を責めない)。 */
export const LESSON_MIN_RATE = 25;
/** 1手でこれだけ下がった所(ポイント)を選ぶ。 */
export const LESSON_MIN_DROP = 12;
/** 深く読み直す所の数。 */
export const LESSON_CANDIDATES = 3;
/** 勝率の記録が足りないときに、浅く読む所の数と、その範囲(後ろの割合)。 */
export const LESSON_SCAN_POINTS = 12;
export const LESSON_SCAN_SHARE = 0.6;
/** 浅い読みで見つけた区間のうち、中を細かく見る数。 */
const SCAN_WINDOWS = 2;
/** 読む局面の数(深い読み・浅い読み)。 */
export const LESSON_NODES = Object.freeze({
  standard: Object.freeze({ deep: 300_000, scan: 30_000 }),
  compact: Object.freeze({ deep: 120_000, scan: 12_000 }),
});
/** 取られた・逃したと言う駒の価値の下限(歩は言わない)。 */
const FREE_MIN_VALUE = 3;

/**
 * 1か所の読み。scoreは手番側から見た評価。
 * @typedef {{ score?: { type: string, value: number }, pv?: string[] } | null} Reading
 * @typedef {{ kind: string, tesuji: string, ply: number, played: string, best: string, sfen: string, lastMove: string, drop: number }} LessonPoint
 */

const percent = (/** @type {Reading} */ reading) => {
  const rate = winRateFor(reading?.score, 'black');
  return rate === undefined ? null : rate * 100;
};

/**
 * 対局中に残した勝率から、自分の1手で大きく下がった所。手数は、指す前に指し終えていた手数。
 * @param {Array<[number, number]>} rates [手数, プレイヤーから見た勝率%]
 * @returns {{ ply: number, drop: number }[]} 大きく下がった順
 */
export function dropsOf(rates) {
  const at = new Map(rates);
  return rates
    .filter(([ply, rate]) => rate >= LESSON_MIN_RATE && at.has(ply + 2))
    .map(([ply, rate]) => ({ ply, drop: rate - /** @type {number} */ (at.get(ply + 2)) }))
    .filter(({ drop }) => drop >= LESSON_MIN_DROP)
    .sort((a, b) => b.drop - a.drop);
}

/** 自分の手番だった手数(指す前の手数)。 @param {number} plies @param {boolean} first 自分が先に指したか */
const ownTurns = (plies, first) => Array.from({ length: plies }, (_, ply) => ply).filter((ply) => (ply % 2 === 0) === first);

/** 勝率の記録が足りているか(自分の手番の半分以上で、続けて残っている)。 @param {Array<[number, number]>} rates @param {number[]} turns */
function ratesEnough(rates, turns) {
  const at = new Set(rates.map(([ply]) => ply));
  const pairs = turns.filter((ply) => at.has(ply) && at.has(ply + 2)).length;
  return pairs * 2 >= turns.length - 1;
}

/**
 * 浅い読みで、下がった所を探す。まず間を空けて読み、大きく下がった区間だけを1手ずつ読む。
 * @param {number[]} turns
 * @param {(ply: number) => Promise<Reading>} scan
 * @param {() => boolean} stopped
 */
async function scanDrops(turns, scan, stopped) {
  /** @type {Map<number, number>} */
  const rates = new Map();
  const readAt = async (/** @type {number} */ ply) => {
    if (rates.has(ply) || stopped()) return;
    const rate = percent(await scan(ply));
    if (rate !== null) rates.set(ply, rate);
  };
  const scanSpan = async (/** @type {number[]} */ span, /** @type {number} */ points) => {
    const count = Math.min(points, span.length);
    const spots = [...new Set(Array.from({ length: count }, (_, index) => span[Math.round(index * (span.length - 1) / Math.max(1, count - 1))]))];
    for (const ply of spots) await readAt(ply);
    const windows = spots.slice(1).map((to, index) => ({ from: spots[index], to }))
      .filter(({ from, to }) => (rates.get(from) ?? 0) >= LESSON_MIN_RATE && rates.has(to))
      .map(({ from, to }) => ({ from, to, drop: /** @type {number} */ (rates.get(from)) - /** @type {number} */ (rates.get(to)) }))
      .sort((a, b) => b.drop - a.drop).slice(0, SCAN_WINDOWS);
    for (const { from, to } of windows) for (let ply = from + 2; ply < to; ply += 2) await readAt(ply);
  };
  const start = Math.floor(turns.length * (1 - LESSON_SCAN_SHARE));
  // 後ろ6割の始まりで、もう苦しかったら、分かれ目はその前にある。
  await readAt(turns[start]);
  if ((rates.get(turns[start]) ?? 50) < LESSON_MIN_RATE) await scanSpan(turns.slice(0, start + 1), LESSON_SCAN_POINTS / 2);
  else await scanSpan(turns.slice(start), LESSON_SCAN_POINTS);
  return dropsOf([...rates].sort((a, b) => a[0] - b[0]));
}

/**
 * 何を教わる局面か。上から順に当てはめる(8章の表)。
 * @param {{ sfen: string, ply: number, played: string, best: string, before: Reading, after: Reading }} spot
 *   beforeは指す前(自分の手番)、afterは指したあと(相手の手番)の読み
 * @returns {{ kind: string, tesuji: string }}
 */
export function lessonKind({ sfen, ply, played, best, before, after }) {
  const mates = (/** @type {Reading} */ reading) => reading?.score?.type === 'mate' && reading.score.value > 0;
  if (mates(before)) return { kind: 'missed-mate', tesuji: '' };
  if (mates(after)) return { kind: 'allowed-mate', tesuji: '' };
  const board = parseSfenBoard(sfen);
  const turn = sfen.split(' ')[1] === 'w' ? 'white' : 'black';
  const lost = freeCapture(applyUsiToBoard(board, played, turn), after?.pv?.[0] ?? '');
  if (lost && lost.value >= FREE_MIN_VALUE) return { kind: 'left-free', tesuji: '' };
  const missed = freeCapture(board, best);
  if (missed && missed.value >= FREE_MIN_VALUE) return { kind: 'missed-free', tesuji: '' };
  const tesuji = detectTesuji({ sfenBefore: sfen, usi: best }).map((id) => TESUJI_NAMES[id]).find(Boolean) ?? '';
  return { kind: tesuji ? 'tesuji' : characterSituation({ sfen, ply }).phase, tesuji };
}

/**
 * 教わる1か所。見つからなければnull。
 * @param {{
 *   moves: string[], first: boolean, rates: Array<[number, number]>, compact?: boolean,
 *   sfenAt: (ply: number) => string,
 *   read: (ply: number, played: string, options: { nodes: number, maxTimeMs: number }) => Promise<Reading>,
 *   cancelled?: () => boolean, now?: () => number, budgetMs?: number,
 * }} input
 *   firstは自分が先に指したか。readは、ply手指した局面(playedがあれば、さらにその手を指した局面)を読む。
 * @returns {Promise<LessonPoint | null>}
 */
export async function findLessonPoint({ moves, first, rates, compact = false, sfenAt, read, cancelled = () => false, now = () => Date.now(), budgetMs = LESSON_BUDGET_MS }) {
  if (moves.length < LESSON_MIN_PLIES) return null;
  const until = now() + budgetMs;
  const left = () => until - now();
  const stopped = () => cancelled() || left() <= 0;
  const nodes = LESSON_NODES[compact ? 'compact' : 'standard'];
  const turns = ownTurns(moves.length, first);
  // 探すのに使ってよいのは半分まで。残りで読み直す。
  const scanUntil = until - budgetMs / 2;
  const drops = ratesEnough(rates, turns)
    ? dropsOf(rates.filter(([ply]) => ply < moves.length))
    : await scanDrops(turns, (ply) => read(ply, '', { nodes: nodes.scan, maxTimeMs: Math.max(1, scanUntil - now()) }), () => cancelled() || now() >= scanUntil);
  /** @type {(LessonPoint & { before: Reading, after: Reading }) | null} */
  let found = null;
  for (const { ply } of drops.slice(0, LESSON_CANDIDATES)) {
    if (stopped()) break;
    const played = moves[ply];
    // 残りの時間を、指す前と指したあとで分ける(遅い端末でも、1か所は必ず読み終える)。
    const before = await read(ply, '', { nodes: nodes.deep, maxTimeMs: left() / 2 });
    const best = before?.pv?.[0] ?? '';
    if (!best || best === played || stopped()) continue;
    const after = await read(ply, played, { nodes: nodes.deep, maxTimeMs: left() });
    const [had, theirs] = [percent(before), percent(after)];
    if (cancelled() || had === null || theirs === null || had < LESSON_MIN_RATE) continue;
    const drop = had - (100 - theirs);
    if (drop < LESSON_MIN_DROP || (found && found.drop >= drop)) continue;
    found = { kind: '', tesuji: '', ply: ply + 1, played, best, sfen: sfenAt(ply), lastMove: moves[ply - 1] ?? '', drop, before, after };
  }
  if (!found || cancelled()) return null;
  const { before, after, ...point } = found;
  return { ...point, ...lessonKind({ sfen: point.sfen, ply: point.ply - 1, played: point.played, best: point.best, before, after }) };
}
