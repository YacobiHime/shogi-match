// 五人抜きの相手のくせ(docs/design/gonin-nuki-design.mdの4章)。くせに合う手の判定と、決めた手を替える選び方。画面とエンジンに依存しない。
// ふだんの選び方で手が決まったあとに、1か所だけ差し込む(bendMove)。大将と、五人抜きでない対局では何もしない。

import { stateFromSfen, playLight } from '../../ai/logic-position.mjs';
import { comparableScore } from '../../ai/move-selection.mjs';
import { attackersOf, findKing, isKingAttacked, opponentOf, relativeRank, squareXY } from '../../rules/piece-movement.mjs';

/** くせのある相手(1〜4人目)。並びは、破った印の欄の順。 */
export const GONIN_QUIRKS = Object.freeze(['check', 'grab', 'major', 'swing', 'drop', 'guard', 'forward']);
export const GONIN_BOSS = 'boss';

/** くせに合う手に替える割合。はっきり見えるくらい強く出す(D:4-7)。 */
export const QUIRK_RATE = 0.7;
/** 選んだ手より、ここまで悪くてもくせを出す(歩=100)。 */
export const QUIRK_LOSS = 700;
/** 合う手だけの読み直しの量。長くて0.2秒。 */
export const QUIRK_SEARCH = Object.freeze({ nodes: 12000, maxTimeMs: 200, multiPv: 4 });
/** 自分の最近の手と同じ手は、くせでは選ばない(同じ王手をくり返して千日手にしない)。 */
const REPEAT_WINDOW = 6;

const MAJORS = new Set(['R', 'B', '+R', '+B']);
const distance = (a, b) => {
  const from = squareXY(a);
  const to = squareXY(b);
  return Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y));
};

/**
 * くせに合う手。合う手がなければ空(くせの出番ではない)。
 * @param {string} quirk
 * @param {string} sfen 相手(くせのある側)の手番の局面
 * @param {readonly string[]} moves 指してよい手
 * @returns {string[]}
 */
export function quirkMoves(quirk, sfen, moves) {
  const state = stateFromSfen(sfen);
  const { board, turn } = state;
  const rival = opponentOf(turn);
  const king = findKing(board, turn);
  // 大駒を手放さない人: 狙われている飛車と角。
  const chased = quirk === 'major' ? [...board].filter(([square, piece]) => piece.color === turn && MAJORS.has(piece.kind) && attackersOf(board, square, rival).length).map(([square]) => square) : [];
  if (quirk === 'major' && !chased.length) return [];
  return moves.filter((usi) => {
    const drop = usi[1] === '*';
    const from = drop ? '' : usi.slice(0, 2);
    const to = usi.slice(2, 4);
    const kind = drop ? usi[0] : board.get(from)?.kind ?? '';
    switch (quirk) {
      case 'check': return isKingAttacked(playLight(state, usi)?.board ?? new Map(), rival);
      case 'grab': return board.has(to);
      case 'major': {
        const after = chased.includes(from) ? playLight(state, usi)?.board : null;
        return Boolean(after && !attackersOf(after, to, rival).length);
      }
      case 'swing': return MAJORS.has(kind);
      case 'drop': return drop;
      case 'guard': return Boolean(king) && kind !== 'K' && distance(to, king) <= 2 && (drop || distance(from, king) > distance(to, king));
      case 'forward': return !drop && kind !== 'K' && relativeRank(to, turn) < relativeRank(from, turn);
      default: return false;
    }
  });
}

/** @typedef {{ move: string, score?: { type: string, value: number }, rank?: number, pv?: string[] }} QuirkCandidate */

/**
 * 決めた手を、くせに合う手に替える。替えないときはnull。
 * 自分の玉が詰む手・目の前の詰みを逃す手には替えない。
 * @param {{
 *   quirk: string | null | undefined, sfen: string, moves: readonly string[], chosen: string,
 *   candidates: readonly QuirkCandidate[], history?: readonly string[], random?: () => number,
 *   lossLimit?: number,
 *   research: (moves: string[], options: { nodes: number, maxTimeMs: number, multiPv: number }) => Promise<{ candidates?: readonly QuirkCandidate[] } | null>,
 * }} input candidatesはこの手番の読みの候補、historyは対局の手(最後が直前の相手の手)、researchは手を絞った短い読み直し、lossLimitは損をしてよい点数(強さを測るときだけ変える)
 * @returns {Promise<QuirkCandidate | null>}
 */
export async function bendMove({ quirk, sfen, moves, chosen, candidates, history = [], random = Math.random, research, lossLimit = QUIRK_LOSS }) {
  if (!quirk || !GONIN_QUIRKS.includes(quirk) || !chosen || random() >= QUIRK_RATE) return null;
  const own = history.filter((_, index) => (history.length - index) % 2 === 0).slice(-REPEAT_WINDOW);
  const fits = quirkMoves(quirk, sfen, moves);
  if (!fits.length || fits.includes(chosen)) return null;
  const allowed = new Set(fits.filter((usi) => !own.includes(usi)));
  if (!allowed.size) return null;
  const scoreOf = (/** @type {readonly QuirkCandidate[]} */ list, /** @type {string} */ move) => comparableScore(list.find((item) => item.move === move)?.score);
  /** 選んだ手と同じ読みの中で、いちばん良い合う手。 @param {readonly QuirkCandidate[]} list */
  const best = (list) => {
    const base = scoreOf(list, chosen);
    // 詰みが見えている(自分の勝ち)・もう詰まされているなら、そのまま。
    if (base === undefined || Math.abs(base) > 90000) return null;
    let found = null;
    let top = -Infinity;
    for (const item of list) {
      const score = allowed.has(item.move) ? comparableScore(item.score) : undefined;
      if (score !== undefined && score > top) { found = item; top = score; }
    }
    return found && top > -90000 ? { item: found, loss: base - top } : null;
  };
  if (Math.abs(scoreOf(candidates, chosen) ?? 0) > 90000) return null;
  const near = best(candidates);
  if (near) return near.loss <= lossLimit ? near.item : null;
  // 候補に合う手がなければ、選んだ手と合う手だけを短く読み直して、同じ物差しで比べる。
  const again = await research([chosen, ...allowed], { ...QUIRK_SEARCH });
  const next = again?.candidates ? best(again.candidates) : null;
  return next && next.loss <= lossLimit ? next.item : null;
}
