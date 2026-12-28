// ペア将棋の相棒の1手(docs/design/pair-shogi-design.mdの3-2)。読みは呼び出し側のエンジンを、必ず1つずつ順に使う。
// もとの手はふだんのCPUと同じ選び方で決め、大きな悪手を外してから、相棒らしさで選び直す(pair-choice.mjs)。

import { chooseAwareMove } from '../../ai/aware-move-choice.mjs';
import { canBlunder, isBlunderChoice } from '../../ai/cpu-move-choice.mjs';
import { humanBlunderAllowance, noteHumanBlunder } from '../../ai/human-model.mjs';
import { tryHumanMove } from '../../ai/human-move-choice.mjs';
import { grownStrength } from '../../ai/human-policy-levels.mjs';
import { chooseLogicMove } from '../../ai/logic-ai.mjs';
import { CPU_STRENGTH_PRESETS, getStrengthSearchSettings, logicLevelOf } from '../../ai/strength-settings.mjs';
import { PAIR_SEARCH, choosePairMove } from './pair-choice.mjs';

/** @typedef {{ rank: number, move: string, score?: any, pv?: string[] }} Candidate */
/** @typedef {{ move?: string, candidates: Candidate[] }} SearchResult */

/** Lvから、強さの識別値(CPU_STRENGTH_PRESETS)。 @param {number} level */
export const strengthValueOfLevel = (level) => (CPU_STRENGTH_PRESETS.find((preset) => preset.level === Math.round(level)) ?? CPU_STRENGTH_PRESETS[0]).value;

/**
 * @param {{
 *   partner: string, level: number, sfen: string, legalMoves: string[], moveHistory: string[],
 *   userMove?: string, planMove?: string | null, random?: () => number,
 *   blunders?: { b: number[], h: any[] },
 *   search: ((options: { nodes: number, multiPv: number, searchMoves?: string[] }) => Promise<SearchResult | null>) | null,
 *   predict?: Parameters<typeof tryHumanMove>[0]['predict'], initialSfen?: string,
 *   probe?: (moves: string[], options: { nodes: number, multiPv: number }) => Promise<any>,
 * }} input blundersは、この対局のここまでの大きな悪手の数え(ふだんのCPUと同じ数え方)。searchがnullなら(エンジンが使えない)、ロジックAIで指す
 * @returns {Promise<{ move: string, reason: string, expected: string, loss: number, capped?: boolean, score?: any, blunders?: { b: number[], h: any[] } }>}
 */
export async function thinkPairMove({ partner, level, sfen, legalMoves, moveHistory, userMove = '', planMove = null, random = Math.random, blunders = { b: [], h: [] }, search, probe, predict = null, initialSfen }) {
  const value = strengthValueOfLevel(level);
  const logicLevel = logicLevelOf(value);
  const plan = partner !== 'hanane' && planMove && legalMoves.includes(planMove) ? planMove : null;
  const logicMove = () => chooseLogicMove({ sfen, legalMoves, level: logicLevel ?? 10, moveHistory, planMove: plan, random })?.move ?? legalMoves[0] ?? '';
  if (!search) return { move: logicMove(), reason: 'best', expected: '', loss: 0 };
  const strength = grownStrength(getStrengthSearchSettings(value));
  // もとの手は、そのLvの探索量で決める(ふだんのCPUと同じ強さ)。
  const verify = (/** @type {string[]} */ searchMoves, /** @type {number} */ count) => search({ nodes: count, multiPv: searchMoves.length, searchMoves });
  const human = await tryHumanMove({ predict, strength, sfen, initialSfen, legalMoves, moveHistory, planMove: plan, planScoreLossLimit: 120, verify, random });
  const own = !human && logicLevel === null ? await search({ nodes: strength.nodes, multiPv: strength.multiPv }) : null;
  const ownCandidates = (own?.candidates ?? []).filter(({ move }) => legalMoves.includes(move));
  const picked = human ? human : !ownCandidates.length ? null : await chooseAwareMove({
    strength, sfen, legalMoves, moveHistory, search: { move: own?.move ?? ownCandidates[0].move, candidates: ownCandidates }, planMove: plan, planScoreLossLimit: 120,
    random, blunderAllowed: canBlunder(strength, blunders.b, moveHistory.length), blunderAllowance: humanBlunderAllowance(strength.human?.limit, blunders.h, moveHistory.length),
    verify, probe,
  });
  const base = picked?.move ?? (ownCandidates.length ? ownCandidates[0].move : logicMove());
  const counted = {
    b: isBlunderChoice(picked) ? [...blunders.b, moveHistory.length] : blunders.b,
    h: noteHumanBlunder(blunders.h, moveHistory.length, /** @type {any} */ (picked)?.blunderKind),
  };
  // 大きな悪手でないかと、相棒らしい手がないかを、もう少し深く読んで確かめる。
  const nodes = Math.min(PAIR_SEARCH.maxNodes, Math.max(PAIR_SEARCH.minNodes, strength.nodes));
  const result = await search({ nodes, multiPv: PAIR_SEARCH.multiPv });
  const candidates = (result?.candidates ?? []).filter(({ move }) => legalMoves.includes(move));
  if (!candidates.length) return { move: base, reason: 'best', expected: '', loss: 0, blunders: counted };
  // もとの手が候補の外なら、損を確かめてから比べる(分からないまま、いちばん良い手に替えると強くなりすぎる)。
  if (!candidates.some(({ move }) => move === base)) {
    const extra = await search({ nodes: Math.round(nodes / 2), multiPv: 1, searchMoves: [base] });
    const found = extra?.candidates.find(({ move }) => move === base);
    if (found) candidates.push({ ...found, rank: PAIR_SEARCH.multiPv + 1 });
  }
  const choice = choosePairMove({ partner, level, sfen, base, candidates, userMove, planMove: plan });
  return { ...choice, blunders: counted, score: candidates.find(({ move }) => move === choice.move)?.score };
}
