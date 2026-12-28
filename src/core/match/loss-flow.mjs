/**
 * 負けた1局の流れ(docs/design/pro-year-design.mdの42章)。棋士の1年が、再び挑む前夜の台本を選ぶのに使う。画面に依存しない。
 * 場面の台詞が事実として言うので、はっきり言えるときだけ名前を付け、迷う局は空にする。
 */

import { PHASE_LIMITS } from '../world/player-character.mjs';
import { REVERSAL_FROM_PLY } from './game-climax.mjs';

/**
 * close=終盤まで互角、slipped=優勢だったのに逆転された、behind=中盤からずっと苦しかった、空=言い切れない。
 * @typedef {'close' | 'slipped' | 'behind' | ''} LossFlow
 */

/** 優勢だったとする勝率と、その値が要る回数(一瞬の揺れは数えない)。 */
const AHEAD = 75;
const AHEAD_TURNS = 2;
/** 互角とする勝率の幅と、中盤からの読みのうち互角が占める割合。 */
const EVEN = [35, 65];
const EVEN_SHARE = 0.6;
/** ずっと苦しかったとする、いちばん良いときの勝率。 */
const BEHIND = 45;
/** 言い切るのに要る読みの数。 */
const MIN_POINTS = 4;

/**
 * @param {ReadonlyArray<readonly [number, number]>} rates [手数, あなたから見た勝率%]
 * @returns {LossFlow}
 */
export function lossFlow(rates) {
  const middle = rates.filter(([ply]) => ply >= REVERSAL_FROM_PLY);
  if (middle.length < MIN_POINTS) return '';
  const even = ([, rate]) => rate >= EVEN[0] && rate <= EVEN[1];
  if (middle.filter(([, rate]) => rate >= AHEAD).length >= AHEAD_TURNS) return 'slipped';
  if (middle.every(([, rate]) => rate <= BEHIND) && !even(middle.at(-1))) return 'behind';
  const late = middle.filter(([ply]) => ply > PHASE_LIMITS.middle);
  if (late.some(even) && middle.filter(even).length / middle.length >= EVEN_SHARE) return 'close';
  return '';
}
