/**
 * 対局中の山場(docs/design/game-climax-design.mdの3章)。勝率の線・逆転した手・しのいだ王手・秒読みで指した手を控え、
 * 帯を出すかどうかを決める。控えは対局の保存に入れ、終局のときに1局の名前と観戦記に使う。
 * 値は、CPUの探索・悪手判定・やこび姫の読みが出したものを受け取るだけ(新しい読みはしない)。画面に依存しない。
 */

import { REVERSAL_LOW } from '../relay/kansenki-writer.mjs';

/** 逆転とみなす、指したあとの勝率。 */
export const REVERSAL_HIGH = 60;
/** 序盤の値の揺れは数えない。見立て(storyOf)が中盤とみなす手数より早くならない。 */
export const REVERSAL_FROM_PLY = 24;
/** 逆転の帯を出すまでに要る、苦しかった手番の数。一瞬だけ沈んだ局面には、解放する溜めがない(札と名前には残す)。 */
export const REVERSAL_PAIN_TURNS = 3;
/** 続けて受けきったら「しのいだ」とする王手の数。 */
export const SIEGE_CHECKS = 4;
/** 王手が途切れても、これより低ければ「しのいだ」と言わない。 */
export const SIEGE_RATE = 35;
/** しのいだかを、途切れてからこの手数のあいだに届いた勝率で決める。 */
const SIEGE_WAIT_PLIES = 2;
/** 「間に合った」と言う、秒読みの残り。0は時間いっぱい(間に合っていない)。 */
export const CLOCK_LEFT = 3;
/** 1局に出す帯の数。 */
export const CLIMAX_LIMIT = 2;
/** 帯の長さと、CPUの応手を待たせる長さ。 */
export const CLIMAX_MS = 1400;
export const CLIMAX_HOLD_MS = 400;
/** ほかの帯が終わるのを待つ長さ。これより遅れたら出さない。 */
export const CLIMAX_WAIT_MS = 2000;

/**
 * readは、自分の手番の局面を読んだ勝率。afterは、自分が指した直後の勝率(CPUの探索から)。どちらも[手数, あなたから見た勝率%]。
 * @typedef {'magic' | 'reversal' | 'siege' | 'clock'} ClimaxKind
 * @typedef {{
 *   read: Array<[number, number]>, after: Array<[number, number]>, reversals: number[], clock: number[],
 *   siege: { ply: number, checks: number } | null, shown: ClimaxKind[], name: string,
 * }} ClimaxState
 */

/** @returns {ClimaxState} */
export const emptyClimax = () => ({ read: [], after: [], reversals: [], clock: [], siege: null, shown: [], name: '' });

/** 勝率を残す。同じ手数より後の記録(待ったの前のもの)は消す。 @param {ClimaxState} state @param {'read' | 'after'} line @param {number} ply @param {number} rate @returns {ClimaxState} */
export const noteClimaxRate = (state, line, ply, rate) => ({ ...state, [line]: [...state[line].filter(([at]) => at < ply), [ply, rate]] });

/** 見立てに使う勝率の線。やこび姫の読みが足りなければ、CPUの探索の値を使う。 @param {ClimaxState} state */
export const climaxRates = (state) => (state.read.length >= 4 || state.after.length < 4 ? state.read : state.after);

/** ply手目を指したあとの勝率がrateのとき、逆転したか。前の逆転より後に、もう一度苦しくなっていなければ数えない。 @param {ClimaxState} state @param {number} ply @param {number | null} rate */
export function isReversal(state, ply, rate) {
  const curve = climaxRates(state);
  if (rate === null || rate < REVERSAL_HIGH || curve.length < 4) return false;
  const low = curve.findLast(([at, value]) => at >= REVERSAL_FROM_PLY && at < ply && value <= REVERSAL_LOW)?.[0] ?? 0;
  return low > 0 && !state.reversals.some((at) => at > low);
}

/** 逆転の帯を出すほど、苦しい時間があったか。 @param {ClimaxState} state @param {number} ply */
export const hadPain = (state, ply) => climaxRates(state).filter(([at, rate]) => at >= REVERSAL_FROM_PLY && at < ply && rate <= REVERSAL_LOW).length >= REVERSAL_PAIN_TURNS;

/** この種類の帯を出せるか。羽生マジックは約10局に1回なので、数の上限とは別に出す。 @param {ClimaxState} state @param {ClimaxKind} kind */
export const canShowClimax = (state, kind) => !state.shown.includes(kind)
  && (kind === 'magic' || state.shown.filter((shown) => shown !== 'magic').length < CLIMAX_LIMIT);

/** 控えたしのぎに、ply手目の局面の勝率が届いた。shownは出すか、doneは決まったか。 @param {ClimaxState} state @param {number} ply @param {number} rate */
export function settleSiege(state, ply, rate) {
  if (!state.siege || ply < state.siege.ply) return { done: false, shown: false };
  return { done: true, shown: ply - state.siege.ply <= SIEGE_WAIT_PLIES && rate >= SIEGE_RATE };
}

/** 待ったで戻した。出した帯の数は戻さない。 @param {ClimaxState} state @param {number} plies @returns {ClimaxState} */
export function trimClimax(state, plies) {
  return {
    ...state,
    read: state.read.filter(([at]) => at <= plies), after: state.after.filter(([at]) => at <= plies),
    reversals: state.reversals.filter((at) => at <= plies), clock: state.clock.filter((at) => at <= plies),
    siege: state.siege && state.siege.ply <= plies ? state.siege : null, name: '',
  };
}

/** @typedef {{ ply: number, side: string, check: boolean }} FactMove */
/**
 * 受けきった、相手の続いた王手。fromは最初の王手、answerは最後の王手を受けた自分の手。王手のまま詰まされた(続いたまま終わった)ものは入れない。
 * @param {readonly FactMove[]} moves gameFactsの手
 */
export function siegesOf(moves) {
  const sieges = [];
  let run = null;
  for (const move of moves) {
    if (move.side === 'user') {
      if (run) run.answer = move.ply;
      continue;
    }
    if (move.check) {
      run = run ? { ...run, checks: run.checks + 1 } : { from: move.ply, checks: 1, answer: 0 };
      continue;
    }
    if (run && run.checks >= SIEGE_CHECKS) sieges.push(run);
    run = null;
  }
  // 最後の王手を受けた手で勝った(逆王手の詰みなど)ときも、受けきったとする。
  if (run && run.checks >= SIEGE_CHECKS && run.answer === moves.at(-1)?.ply && moves.at(-1)?.check) sieges.push(run);
  return sieges;
}
/** いちばん長く受けきったところ。なければnull。 @param {readonly FactMove[]} moves */
export const longestSiege = (moves) => siegesOf(moves).reduce((best, siege) => (!best || siege.checks > best.checks ? siege : best), null);

const numbers = (value, plies) => (Array.isArray(value) ? value.filter((ply) => Number.isInteger(ply) && ply >= 1 && ply <= plies) : []);
const line = (value, plies) => (Array.isArray(value) ? value.filter((point) => (
  Array.isArray(point) && Number.isInteger(point[0]) && point[0] >= 0 && point[0] <= plies && Number.isFinite(point[1]) && point[1] >= 0 && point[1] <= 100
)).map(([ply, rate]) => /** @type {[number, number]} */ ([ply, rate])) : []);

/** 保存した控えを戻す。控えのない前の版の対局・壊れた値は、まだ何もない対局として扱う。 @param {unknown} value @param {number} plies @returns {ClimaxState} */
export function restoreClimax(value, plies) {
  const saved = value && typeof value === 'object' ? /** @type {Record<string, any>} */ (value) : {};
  return {
    read: line(saved.read, plies), after: line(saved.after, plies), reversals: numbers(saved.reversals, plies), clock: numbers(saved.clock, plies),
    siege: Number.isInteger(saved.siege?.ply) && saved.siege.ply <= plies && Number.isInteger(saved.siege.checks) ? { ply: saved.siege.ply, checks: saved.siege.checks } : null,
    shown: (Array.isArray(saved.shown) ? saved.shown : []).filter((kind) => ['magic', 'reversal', 'siege', 'clock'].includes(kind)),
    name: typeof saved.name === 'string' ? saved.name.slice(0, 40) : '',
  };
}
