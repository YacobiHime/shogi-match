/**
 * あなたと同じくらいの棋力の人が、なかなか選ばない好手(docs/design/magic-move-design.mdの12章)。
 * 神の一手・見つけにくい最善手は「強い人」を基準にするので、級位者にはほとんど出ない。こちらは、あなたの棋力の人を基準にする。
 * 手の良さは今までの好手の判定(move-praise.mjs)のまま、人間の指し手の予測で「選ぶ人の少なさ」だけを見る。画面とエンジンには依存しない。
 */
import { POLICY_MAX_LEVEL, policyForLevel } from '../ai/human-policy-levels.mjs';
import { ratingLevel } from '../skill/player-rating.mjs';
import { GOOD_MOVE_GAP } from './move-praise.mjs';

/** 同じ棋力の人が選ぶ確率の上限(5人に1人)。 */
export const FIND_MAX_PROBABILITY = 0.2;
/** 1局に言う回数の上限。続くと、めずらしさがなくなる。 */
export const FIND_LIMIT = 3;
/** これより少ない局数で、測定も申告もしていない人は、レーティングがまだ本当の強さを表していない。 */
const UNSETTLED_GAMES = 10;

/**
 * 予測のモデルに渡す、あなたの棋力。はじめたばかりで棋力が分からない人は、選んだ相手の強さも見て、強いほうに合わせる
 * (強い人の当たり前の手を、よく見つけたと言わないため)。
 * @param {{ rating?: number, games?: number, measured?: unknown, declared?: unknown } | null | undefined} state レーティングの記録
 * @param {number} [opponentLevel] 相手のLv
 * @returns {number}
 */
export function peerPolicyRating(state, opponentLevel = 0) {
  const own = ratingLevel(state?.rating ?? 0);
  const settled = (state?.games ?? 0) >= UNSETTLED_GAMES || Boolean(state?.measured) || Boolean(state?.declared);
  const level = settled || !Number.isFinite(opponentLevel) ? own : Math.max(own, opponentLevel);
  // 覚えたての子供らしさ(駒を取りたがるなど)は、選ぶ確率に入れない。
  return policyForLevel(Math.min(POLICY_MAX_LEVEL, Math.max(1, level)), { grown: true })?.rating ?? 0;
}

/** 気づきにくい好手か。pは同じ棋力の人が選ぶ確率、gapは次善手との評価値の差。損をしていないかは、好手と同じくgetMovePraiseで見る。 @param {{ p: number, gap: number }} move */
export const isFoundMove = ({ p, gap }) => p < FIND_MAX_PROBABILITY && gap >= GOOD_MOVE_GAP;

/**
 * 好手のうち、同じ棋力の人がなかなか選ばない手を、気づきにくい好手にする。予測できないとき(null)は、ふつうの好手のまま。
 * @template {{ kind: string, gap: number } | null} T
 * @param {T} quality @param {number | null | undefined} chance
 * @returns {T}
 */
export const foundQuality = (quality, chance) => (
  quality?.kind === 'good' && typeof chance === 'number' && isFoundMove({ p: chance, gap: quality.gap }) ? { ...quality, kind: 'find' } : quality
);

/** ほめる一言。1局のうちで同じ言葉を続けない。小さいスマホの吹き出し(2行)に収める。 */
const FIND_LINES = Object.freeze([
  (/** @type {string} */ label) => `${label}、よく見つけたね！ なかなか気づけない好手だよ！`,
  (/** @type {string} */ label) => `${label}が見えてたんだね！ 見落としやすい好手だよ！`,
  (/** @type {string} */ label) => `${label}に気づくなんてすごい！ これ、いい手だよ！`,
]);

/** @param {string} label 「☗4五桂」 @param {number} [turn] この対局で何回目か(0から) */
export const foundPraise = (label, turn = 0) => ({ key: 'praise-find-move', text: FIND_LINES[turn % FIND_LINES.length](label) });
