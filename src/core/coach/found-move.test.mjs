import { describe, expect, it } from 'vitest';
import { policyForLevel } from '../ai/human-policy-levels.mjs';
import { createRatingState, levelRating } from '../skill/player-rating.mjs';
import { coachExpressionForText } from './coach-expression.mjs';
import { FIND_LIMIT, foundPraise, foundQuality, isFoundMove, peerPolicyRating } from './found-move.mjs';
import { classifyMoveQuality, getMovePraise, movePraiseNeedsMateThreatCheck } from './move-praise.mjs';

const cp = (value) => ({ type: 'cp', value });
const ratingOf = (level) => policyForLevel(level, { grown: true })?.rating;

describe('気づきにくい好手(docs/design/magic-move-design.mdの12章)', () => {
  it('好手のうち、同じ棋力の人の5人に1人も選ばない手だけ', () => {
    const good = { kind: 'good', score: cp(500), gap: 400 };
    expect(foundQuality(good, 0.05)).toEqual({ ...good, kind: 'find' });
    expect(foundQuality(good, 0.2)).toBe(good);
    // 予測できなかった手は、ふつうの好手のまま。
    expect(foundQuality(good, null)).toBe(good);
    expect(foundQuality(null, 0.01)).toBeNull();
    const hard = { kind: 'hard', gap: 40 };
    expect(foundQuality(hard, 0.01)).toBe(hard);
    expect(isFoundMove({ p: 0.05, gap: 300 })).toBe(false);
  });
  it('棋力は自分のレーティングで決め、はじめたばかりの人は相手の強さも見る', () => {
    const settled = { ...createRatingState(), rating: levelRating(10), games: 20 };
    expect(peerPolicyRating(settled, 30)).toBe(ratingOf(10));
    const fresh = createRatingState();
    expect(peerPolicyRating(fresh, 20)).toBe(ratingOf(20));
    expect(peerPolicyRating(fresh, 0)).toBe(ratingOf(1));
    expect(peerPolicyRating({ ...fresh, rating: levelRating(8), declared: { label: '', level: 8, at: 0 } }, 20)).toBe(ratingOf(8));
    // 予測の表より強い人・記録がないとき・相手のLvが分からないとき。
    expect(peerPolicyRating({ ...settled, rating: 3500 }, 50)).toBe(ratingOf(44));
    expect(Number.isFinite(peerPolicyRating(null, Number.NaN))).toBe(true);
  });
  it('一言はどの手かを言い、1局の中で同じ言葉を続けず、スマホの2行(32字)に収まる', () => {
    const lines = Array.from({ length: FIND_LIMIT }, (_, turn) => foundPraise('☗4五桂', turn));
    expect(new Set(lines.map(({ text }) => text)).size).toBe(FIND_LIMIT);
    for (const { key, text } of lines) {
      expect(key).toBe('praise-find-move');
      expect(text.startsWith('☗4五桂')).toBe(true);
      expect([...text].length).toBeLessThanOrEqual(32);
      expect(coachExpressionForText(text)).toBe('neutral');
    }
  });
  it('損をした手では言わず、手筋の名前が付く手は手筋でほめ、ほかの好手の言葉より先に言う', () => {
    const found = foundPraise('☗4五桂');
    const base = { level: 'detailed', beforeScore: cp(100), afterScore: cp(100), quality: { kind: 'find', score: cp(500), gap: 400 }, found };
    expect(getMovePraise({ ...base, gaveMateThreat: true, insight: { key: 'praise-ai-streak-3', text: '' } })).toEqual(found);
    expect(getMovePraise({ ...base, tesuji: ['tapping-pawn'] })?.key).toBe('praise-tesuji-tapping-pawn');
    expect(getMovePraise({ ...base, afterScore: cp(-200) })).toBeNull();
    expect(getMovePraise({ ...base, level: 'encourage' })).toBeNull();
    // 読みの最善手をそのまま指したときの評価値の差は、読みの揺れ(勝勢の局面で1594が1181になった)。好手も同じ。
    expect(getMovePraise({ ...base, beforeScore: cp(1594), afterScore: cp(1181), playedBest: true })).toEqual(found);
    expect(getMovePraise({ ...base, beforeScore: cp(1594), afterScore: cp(1181), playedBest: true, quality: { kind: 'good', score: cp(1424), gap: 1562 } })?.key).toBe('praise-good-move');
    // 詰めろの読みを足しても変わらないので、読まない。
    expect(movePraiseNeedsMateThreatCheck({ ...base, historyLength: 40 })).toBe(false);
  });
  it('強い人でもあまり選ばない手は、今までどおり「見つけにくい最善手」が先', () => {
    const deepCandidates = [{ rank: 1, move: '5c5d', score: cp(900) }, { rank: 2, move: '7g7f', score: cp(-600) }];
    const quality = classifyMoveQuality({ move: '5c5d', deepCandidates, shallowCandidates: [{ rank: 1, move: '7g7f', score: cp(300) }], human: { god: null, chance: 0.1 } });
    expect(foundQuality(quality, 0.01)?.kind).toBe('hard');
  });
});
