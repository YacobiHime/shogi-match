// 今週のお祭りの、局面から始める週の局面(docs/design/weekly-festival-design.mdの2章)。
// 名局の棋譜(endgame-start.mjs)は重いので、その週に始めるときだけ読む。

import { buildFormationStart } from '../../match/learning-setup.mjs';
import { createRng } from '../ryuo/ryuo-random.mjs';

/** @typedef {import('./weekly-rules.mjs').WeeklySlot} WeeklySlot */

/**
 * 穴熊くずしの、相手とあなたの組み終えた形。相手の穴熊は居飛車と振り飛車の両方を出す。
 * @type {Readonly<Record<WeeklySlot, { rival: string, you: string, plans: { rival: { strategyId: string, castleId: string }, you: { strategyId: string, castleId: string } } }>>}
 */
export const ANAGUMA_SETUPS = Object.freeze({
  soft: { rival: '四間飛車穴熊', you: '居飛車の左美濃', plans: { rival: { strategyId: 'shiken', castleId: 'furibisha-anaguma' }, you: { strategyId: 'ibisha', castleId: 'left-mino' } } },
  even: { rival: '居飛車穴熊', you: '四間飛車の美濃囲い', plans: { rival: { strategyId: 'ibisha', castleId: 'ibisha-anaguma' }, you: { strategyId: 'shiken', castleId: 'mino' } } },
  hard: { rival: '四間飛車穴熊', you: '矢倉', plans: { rival: { strategyId: 'shiken', castleId: 'furibisha-anaguma' }, you: { strategyId: 'yagura-strategy', castleId: 'yagura' } } },
});

/** 終盤戦で、実戦で勝った側を持つか。手ごわい相手とは負けた側を持つ。 @param {WeeklySlot} slot */
export const holdsWinner = (slot) => slot !== 'hard';

/**
 * 始まりの局面。局面から始めない週はnull。
 * @param {import('./weekly-rules.mjs').WeeklyRule} rule @param {WeeklySlot} slot @param {number} seed
 * @returns {Promise<import('./weekly-match.mjs').WeeklyStart | null>}
 */
export async function weeklyStart(rule, slot, seed) {
  if (!rule.start) return null;
  const rng = createRng(seed >>> 0);
  if (rule.start === 'anaguma') {
    const { plans, rival, you } = ANAGUMA_SETUPS[slot];
    const color = rng.next() < 0.5 ? 'black' : 'white';
    const built = buildFormationStart(color === 'black' ? { black: plans.you, white: plans.rival } : { black: plans.rival, white: plans.you });
    return built.ok ? { sfen: String(built.sfen), color, label: '穴熊くずし', intro: `相手は${rival}、あなたは${you}に組み終えた所から。` } : null;
  }
  const endgame = await import('../../match/endgame-start.mjs');
  const random = () => rng.next();
  let start = endgame.pickEndgameStart(endgame.endgameSources(), { random });
  // 持つ側が合うまで選び直す(候補の半分ほどが合う)。
  for (let guard = 0; guard < 60 && start && (start.winner === start.playerColor) !== holdsWinner(slot); guard += 1) start = endgame.pickEndgameStart(endgame.endgameSources(), { random });
  return start ? { sfen: start.sfen, color: start.playerColor, label: '終盤戦', intro: endgame.endgameIntro(start) } : null;
}
