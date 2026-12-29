/**
 * 1局の流れと、心に残る自分の手(docs/design/pro-year-design.mdの42・43章)。棋士の1年が、番勝負のあとの夜と、再び挑む前夜の台本を選ぶのに使う。画面に依存しない。
 * 場面の台詞が事実として言うので、はっきり言えるときだけ名前を付け、迷う局は空にする。
 */

import { PHASE_LIMITS } from '../world/player-character.mjs';
import { PIECE_NAME } from '../relay/kansenki-writer.mjs';
import { REVERSAL_FROM_PLY } from './game-climax.mjs';

/**
 * close=終盤まで互角、slipped=優勢だったのに逆転された、behind=中盤からずっと苦しかった、空=言い切れない。
 * @typedef {'close' | 'slipped' | 'behind' | ''} LossFlow
 * 勝った局。close=終盤まで互角、turned=苦しかったのを逆転した、ahead=中盤からずっと良かった、空=言い切れない。
 * @typedef {'close' | 'turned' | 'ahead' | ''} WinFlow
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

/** 相手から見た負け方を、勝ち方の言葉にする。 */
const WIN_OF = Object.freeze({ close: 'close', slipped: 'turned', behind: 'ahead', '': '' });
/**
 * 勝った1局の流れ。相手から見て、どう負けたかと同じ。
 * @param {ReadonlyArray<readonly [number, number]>} rates [手数, あなたから見た勝率%]
 * @returns {WinFlow}
 */
export function winFlow(rates) {
  return /** @type {WinFlow} */ (WIN_OF[lossFlow(rates.map(([ply, rate]) => /** @type {[number, number]} */ ([ply, 100 - rate])))]);
}

/**
 * 心に残る自分の手の駒の名前(「角」)。対局中に控えた手から選ぶ(神の一手と羽生マジック＞逆転＞見つけにくい最善手。同じならあとの手)。なければ空。
 * @param {ReadonlyArray<{ ply: number, side: string, piece: string }>} moves gameFactsの手
 * @param {ReadonlyArray<{ kind: string, ply: number }>} notes 名場面の札の控え
 */
export function keyMovePiece(moves, notes) {
  const weight = (/** @type {string} */ kind) => (kind === 'god' || kind === 'magic' ? 2 : kind === 'hard' ? 0 : 1);
  const best = [...notes].sort((a, b) => weight(a.kind) - weight(b.kind) || a.ply - b.ply).at(-1);
  const move = best && moves[best.ply - 1];
  return move?.side === 'user' ? PIECE_NAME[move.piece] ?? '' : '';
}
