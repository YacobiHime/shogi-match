/**
 * 1局の名前(docs/design/game-climax-design.mdの2章)。観戦記の見立て(relay/kansenki-writer.mjsのreadGameStory)と
 * 対局中の出来事から、終局のときに1回だけ決める。結果の窓・観戦記・名場面の札・人に見せる画像は、ここで決めたidを使う。
 * 新しい読みはしない。画面に依存しない。
 */

import { GAME_NAMES } from '../../data/game-name-lines.mjs';
import { readGameStory, REVERSAL_LOW } from '../relay/kansenki-writer.mjs';
import { mateTier } from './mate-finish.mjs';
import { longestSiege } from './game-climax.mjs';

/** @typedef {{ id: string, name: string, line: string }} GameName */

/** これより短い対局には付けない(すぐ投了した対局)。 */
export const NAME_MIN_PLIES = 10;
/** 秒読みに入ってから、この手数を指したら「秒読みを戦った」とする。 */
export const NAME_CLOCK_MOVES = 5;
/** 勝率がこれ以下の手番が、この数だけあれば「大逆転」。1回だけ沈んだものは大きいと言わない。 */
export const BIG_REVERSAL_LOW = 10;
export const BIG_REVERSAL_TURNS = 12;
/** 逆転の線(REVERSAL_LOW)より苦しかった手番が、これより少なければ「一気に逆転」。 */
export const REVERSAL_TURNS = 4;
/** 勝率がこれ以上の手番が、この数だけあれば「あと一歩」。 */
const NEAR_WIN_HIGH = 90;
const NEAR_WIN_TURNS = 6;
/** 負けた対局で、この数だけ王手をかけていれば「攻め抜いた」。 */
const ATTACK_CHECKS = 5;
const LONG_WIN_PLIES = 150;
const SWIFT_PLIES = 60;
const PERSIST_PLIES = 130;
/** 最初に駒がぶつかった手数。観戦記の「早い」「遅い」(OPENING)と同じ線。 */
const EARLY_CLASH = 24;
const SLOW_CLASH = 50;

/**
 * @param {{
 *   moves: string[], initialSfen?: string, userColor: 'black' | 'white', rates?: Array<[number, number]>, win: boolean | null,
 *   reason?: string, reversal?: boolean, readOut?: boolean, clockMoves?: number,
 * }} input winは引き分けならnull。readOutは読み切りの合図のとおりに詰ませたか。clockMovesは持ち時間を使い切ってから指した手の数。
 * @returns {GameName | null}
 */
export function gameNameOf({ moves, initialSfen, userColor, rates = [], win, reason = '', reversal = false, readOut = false, clockMoves = 0 }) {
  const plies = moves.length;
  if (plies < NAME_MIN_PLIES) return null;
  const { facts, mate, story } = readGameStory({ moves, initialSfen, userColor, rates, win: win === true, plies, reason, reversal });
  const siege = longestSiege(facts.moves);
  const clash = facts.moves.find((move) => move.capture)?.ply ?? Infinity;
  const clock = clockMoves >= NAME_CLOCK_MOVES;
  // 勝率が線より下(上)だった、自分の手番の数。駒の損得で見立てた局では数えない。
  const turns = (test) => story.curve.filter(([ply, rate]) => ply >= Math.min(24, plies / 3) && test(rate)).length;
  const pick = () => {
    if (win === null) return 'draw';
    if (win) {
      if (story.kind === 'tonshi' && story.tonshi === 'opp') return 'flash';
      if (story.kind === 'comeback') {
        if (!story.fromRates) return 'comeback';
        if (turns((rate) => rate <= BIG_REVERSAL_LOW) >= BIG_REVERSAL_TURNS) return 'big-comeback';
        return turns((rate) => rate <= REVERSAL_LOW) < REVERSAL_TURNS ? 'quick-comeback' : 'comeback';
      }
      if (story.kind === 'seesaw') return 'seesaw';
      if (clock) return 'clock-win';
      if (siege) return 'survive';
      if (readOut) return 'read-out';
      if (mate?.by === 'user' && ['long', 'legend'].includes(mateTier(mate.plies))) return 'long-mate';
      if (plies >= LONG_WIN_PLIES) return 'long-win';
      if (story.kind === 'rout') return plies <= SWIFT_PLIES ? 'swift' : 'solid';
      if (story.kind === 'close') return 'close-win';
      return clash <= EARLY_CLASH ? 'head-on' : clash >= SLOW_CLASH ? 'slow-win' : 'steady-win';
    }
    if (story.kind === 'tonshi' && story.tonshi === 'user') return 'one-move';
    if (story.kind === 'collapse') return !story.fromRates || turns((rate) => rate >= NEAR_WIN_HIGH) >= NEAR_WIN_TURNS ? 'one-step' : 'scene';
    if (story.kind === 'seesaw') return 'seesaw';
    if (clock) return 'clock-loss';
    if (siege) return 'endure';
    if (story.kind === 'close') return 'even-loss';
    if (plies >= PERSIST_PLIES) return 'persist';
    if (facts.moves.filter((move) => move.side === 'user' && move.check).length >= ATTACK_CHECKS) return 'attack';
    if (facts.moves.some((move) => move.side === 'user' && move.promote && (move.piece === 'rook' || move.piece === 'bishop'))) return 'foray';
    return clash <= EARLY_CLASH ? 'brave' : clash >= SLOW_CLASH ? 'slow-loss' : 'onward';
  };
  return gameNameById(pick());
}

/** 保存したidの名前と一言。知らないid(前の版・壊れた値)はnull。 @param {unknown} id @returns {GameName | null} */
export const gameNameById = (id) => (typeof id === 'string' && Object.hasOwn(GAME_NAMES, id) ? { id, ...GAME_NAMES[id] } : null);
