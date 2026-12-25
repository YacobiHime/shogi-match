// 相手の狙いを盤に出す(docs/design/weekly-festival-design.mdの10-3)。読む局面・読む量・読んだ手から作る矢印。画面に依存しない。
// 狙いが見える週・相棒のここぞ(partner-help-design.md)・五人抜きの札が同じ物を使う。

import { flipSideToMove } from '../ai/engine-mate-check.mjs';
import { getMateCheckSearchSettings } from './match-assists.mjs';

/** 1回の読みの、いちばん長い時間。待たずに指せるよう短くする(D:3-3)。 */
export const AIM_MAX_MS = 300;

/** @typedef {{ usi: string, color: 'black' | 'white', rank?: number }} AimArrow */

/** 相手の狙いを読む局面(手番だけを入れ替える)。自分が王手されているときはnull。 @param {string} sfen @returns {string | null} */
export function aimPosition(sfen) {
  try {
    return flipSideToMove(sfen);
  } catch {
    return null;
  }
}

/**
 * 読む量。詰めろの確かめの2倍まで。
 * @param {boolean} [mobile] @param {number} [lines] 出す狙いの数
 */
export function aimSearchSettings(mobile = false, lines = 1) {
  const { nodes, maxTimeMs } = getMateCheckSearchSettings(mobile);
  return { nodes: nodes * 2, maxTimeMs: Math.min(AIM_MAX_MS, maxTimeMs * 2), multiPv: Math.max(1, Math.floor(lines)) };
}

/**
 * 読んだ候補から、相手の指したい手の矢印を作る。2本以上なら、1本目を濃く、ほかを薄くする(順位を付ける)。
 * @param {readonly { rank?: number, move?: string }[]} candidates 手番を入れ替えた局面の候補
 * @param {'black' | 'white'} player 自分の側
 * @param {number} [lines]
 * @returns {AimArrow[]}
 */
export function aimArrows(candidates, player, lines = 1) {
  const color = player === 'white' ? 'black' : 'white';
  const moves = [...candidates]
    .filter(({ rank, move }) => Number.isInteger(rank) && typeof move === 'string' && /^(?:[1-9][a-i]|[PLNSGBR]\*)[1-9][a-i]\+?$/.test(move))
    .sort((a, b) => Number(a.rank) - Number(b.rank))
    .map(({ move }) => String(move));
  const picked = [...new Set(moves)].slice(0, Math.max(1, lines));
  return picked.map((usi, index) => (picked.length > 1 ? { usi, color, rank: index + 1 } : { usi, color }));
}
