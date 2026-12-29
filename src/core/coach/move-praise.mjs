// プレイヤーの好手・形勢の転換点を、やこび姫が褒めるための判定。
// 追加のエンジン探索は行わず、手番開始時の浅い／深い解析とCPU探索の評価を使う。
// 神の一手の基準は棋譜解析と共通で、god-move.mjsにある。人の予測を使えるときは「強い人がまず選ばない最善手」だけを神の一手とし、
// AIの浅い読みに見えないだけの最善手は「見つけにくい最善手」としてほめる(docs/design/magic-move-design.mdの11章)。
import { GOD_MOVE_SHALLOW_DEFICIT, PIECE_VALUES, judgeGodMove } from './god-move.mjs';
import { rarityText } from './habu-magic.mjs';
import { UGLY_TEXT } from './ugly-move.mjs';

export { GOD_MOVE_SHALLOW_DEFICIT };

/** 棋譜解析と同じ基準：最善手かつ次善手との差が350以上で好手。 */
export const GOOD_MOVE_GAP = 350;
/** 褒める手の評価低下の許容量。探索深さの違いによる揺れだけを吸収する。 */
export const PRAISE_MAX_LOSS = 200;
/** 駒得として褒める正味の駒の価値（歩=1）。 */
export const MATERIAL_GAIN_MIN = 3;


/** 見つけにくい最善手とほめる、強い人が選ぶ確率の上限。強い人なら半分以上が選ぶ手は、ふつうの好手としてほめる(11章)。 */
export const HARD_MOVE_PROBABILITY = 0.3;

/** @typedef {{ type: string, value: number }} PraiseScore */
/** @typedef {{ rank: number, move: string, score?: PraiseScore }} PraiseCandidate */
/** @typedef {{ key: string, text: string, lead?: string, evalText?: string }} PraiseAdvice */
/**
 * 手の良さ。godは神の一手、hardは見つけにくい最善手、findは同じ棋力の人が気づきにくい好手(found-move.mjs)、goodは好手。probabilityがあれば、人の予測で決めた神の一手。
 * @typedef {{ kind: string, score?: PraiseScore, gap: number, ugly?: readonly string[], probability?: number, unseen?: boolean }} MoveQuality
 */

function comparableScore(score) {
  if (score?.type === 'cp' && Number.isFinite(score.value)) return score.value;
  if (score?.type === 'mate' && Number.isFinite(score.value)) {
    if (score.value > 0) return 100000 - score.value;
    if (score.value < 0) return -100000 + Math.abs(score.value);
  }
  return undefined;
}

function rankedCandidates(candidates = []) {
  return [...candidates]
    .filter((candidate) => (
      Number.isInteger(candidate?.rank) && candidate.rank >= 1
      && typeof candidate.move === 'string' && comparableScore(candidate.score) !== undefined
    ))
    .sort((left, right) => left.rank - right.rank);
}

/** 悪く見える手の一言(「駒をただで渡すのに、これが最善！ 」)。 */
function uglyPraise(ugly) {
  const kind = ugly?.find((k) => UGLY_TEXT[k]);
  return kind ? `${UGLY_TEXT[kind]}、これが最善だよ！ ` : '';
}

/**
 * 手番開始時の解析から、指した手が好手か神の一手かを判定する。
 * deep・shallowの評価はどちらも手番側（プレイヤー）視点。sacrificeはその手が捨て駒か、
 * obviousは駒を取る・逃げるといった当たり前の手か(god-move.mjsのmoveContext)。
 * humanは、人の予測で見た結果(rare-move-watch.mjsのfindGodMove)。予測を使えなかった手はnullで、前の判定で神の一手を決める。
 * @param {{
 *   move?: string, deepCandidates?: PraiseCandidate[], shallowCandidates?: PraiseCandidate[],
 *   sacrifice?: boolean, obvious?: boolean, ugly?: readonly string[],
 *   human?: { god: { probability: number, gain: number, unseen: boolean } | null, chance?: number, score?: PraiseScore } | null,
 * }} [options]
 * @returns {MoveQuality | null}
 */
export function classifyMoveQuality({
  move, deepCandidates = [], shallowCandidates = [], sacrifice = false, obvious = false, ugly = [], human = null,
} = {}) {
  if (human?.god) {
    return { kind: 'god', score: human.score, gap: human.god.gain, ugly: [...ugly], probability: human.god.probability, unseen: human.god.unseen };
  }
  const found = judgeGodMove({ move, deepCandidates, shallowCandidates, sacrifice, obvious, ugly });
  if (found && (!human || human.chance < HARD_MOVE_PROBABILITY)) return { kind: human ? 'hard' : 'god', score: found.score, gap: found.gap, ugly: found.ugly };
  const deep = rankedCandidates(deepCandidates);
  const best = deep[0];
  const second = deep[1];
  if (!move || best?.rank !== 1 || best.move !== move || !second) return null;
  const gap = comparableScore(best.score) - comparableScore(second.score);
  if (gap < GOOD_MOVE_GAP) return null;
  return { kind: 'good', score: best.score, gap };
}

/**
 * 取った駒から、直前に相手へ取られた駒と取り返される危険を差し引いた正味の駒得。
 * destinationAttacked: 着手後、相手がその升へ駒を取り返せるか。
 * @param {{ capturedPieceType?: string, moverPieceType?: string, destinationAttacked?: boolean, opponentPreviousCapture?: string }} [options]
 */
export function materialGain({
  capturedPieceType,
  moverPieceType,
  destinationAttacked = false,
  opponentPreviousCapture,
} = {}) {
  const captured = PIECE_VALUES[capturedPieceType];
  if (!captured) return 0;
  const lost = PIECE_VALUES[opponentPreviousCapture] ?? 0;
  const gain = captured - lost;
  if (!destinationAttacked) return gain;
  return Math.min(gain, gain - (PIECE_VALUES[moverPieceType] ?? 0));
}

export function createTurningPointState() {
  return { entries: [], reversalFrom: -1, narrowingFrom: -1, enduranceAt: -Infinity };
}

/** 待ったで消えた手の評価を取り除く。 */
export function rewindTurningPointState(state, ply) {
  const entries = (state?.entries ?? []).filter((entry) => entry.ply <= ply);
  return { ...createTurningPointState(), ...state, entries };
}

const TURNING_WINDOW = 12;
const REVERSAL_LOW = -500;
const REVERSAL_HIGH = 300;
const NARROWING_LOW = -800;
const NARROWING_RECOVERY = 500;
const ENDURANCE_SCORE = -800;
const ENDURANCE_STREAK_SCORE = -600;
const ENDURANCE_STREAK = 3;
const ENDURANCE_INTERVAL = 16;

/**
 * プレイヤー着手ごとの評価（プレイヤー視点）を記録し、形勢の転換点を1件返す。
 * 逆転・差が縮まった・粘っている、を同じ劣勢区間で繰り返し言わない。
 * @param {any} state
 * @param {{ ply?: number, afterScore?: PraiseScore, beforeScore?: PraiseScore }} [options]
 * @returns {{ state: any, advice: PraiseAdvice | null }}
 */
export function advanceTurningPoints(state, { ply, afterScore, beforeScore } = {}) {
  const current = { ...createTurningPointState(), ...state };
  const value = comparableScore(afterScore);
  if (!Number.isInteger(ply) || value === undefined) return { state: current, advice: null };
  const entries = [...current.entries.filter((entry) => entry.ply < ply), { ply, value }]
    .slice(-TURNING_WINDOW);
  const next = { ...current, entries };
  const before = comparableScore(beforeScore);
  const change = before === undefined ? undefined : value - before;
  const earlier = entries.slice(0, -1);

  const reversalLows = earlier.filter((entry) => entry.ply > next.reversalFrom && entry.value <= REVERSAL_LOW);
  if (value >= REVERSAL_HIGH && reversalLows.length) {
    next.reversalFrom = ply;
    next.narrowingFrom = ply;
    return { state: next, advice: { key: 'praise-reversal', text: '逆転だよ！ この勢いで！' } };
  }

  const narrowingWorst = Math.min(
    ...earlier.filter((entry) => entry.ply > next.narrowingFrom).map((entry) => entry.value),
  );
  if (
    value < 0 && narrowingWorst <= NARROWING_LOW && value - narrowingWorst >= NARROWING_RECOVERY
  ) {
    next.narrowingFrom = ply;
    return { state: next, advice: { key: 'praise-narrowing', text: 'ぐっと縮まったよ！ まだいける！' } };
  }

  const streak = entries.slice(-ENDURANCE_STREAK);
  if (
    value <= ENDURANCE_SCORE && value > -90000
    && change !== undefined && change >= -100
    && streak.length === ENDURANCE_STREAK
    && streak.every((entry) => entry.value <= ENDURANCE_STREAK_SCORE)
    && ply - next.enduranceAt >= ENDURANCE_INTERVAL
  ) {
    next.enduranceAt = ply;
    return {
      state: next,
      advice: { key: 'praise-endurance', text: '苦しいけど粘り強いね！ その調子で踏ん張ろう！' },
    };
  }
  return { state: next, advice: null };
}

function formatPraiseEvaluation(score) {
  if (score?.type === 'mate' && score.value > 0) return `${score.value}手詰め`;
  const value = Math.trunc(score?.value ?? 0);
  return `${value >= 0 ? '+' : ''}${value}`;
}

/** 手筋の名前でほめる一言(5-8 情報としての称賛)。IDは move-tesuji.mjs と同じ。 */
export const TESUJI_PRAISE = Object.freeze({
  'head-gold': '頭金だ！ 玉の頭に金、ピシャリと決まったね！',
  'double-check': '両王手だよ！ 相手は玉を逃げるしかないね！',
  'knight-fork': 'ふんどしの桂だ！ 鮮やかな両取りだよ！',
  'knight-check': '桂の王手だね！ 合駒が利かない鋭い一手！',
  'rook-cross-fork': '十字飛車だ！ 飛車の両取りが決まったよ！',
  'belly-silver': '腹銀だよ！ 玉の横から逃げ道をふさいだね！',
  'tapping-pawn': '叩きの歩！ 相手の駒の頭をピシッと叩いたね！',
  'gold-bottom-pawn': '金底の歩だよ！ 守りがぐっと堅くなったね！',
  'tokin-on-53': '5三のと金だ！ 相手玉へぐいぐい迫れるよ！',
});
/** 形そのものが強い手筋(両取り・合駒の利かない王手・詰み)。評価値の好手でなくてもほめる。 */
const STRONG_TESUJI = Object.freeze(['head-gold', 'double-check', 'knight-fork', 'rook-cross-fork', 'knight-check']);

/**
 * 着手を褒める台詞を優先度順に1件返す。
 * fallback（敵陣へのかち込みなど）は好手系より後、粘りより前に扱う。
 * 「｜漢字《よみ》」はルビとして表示される。
 * @param {{
 *   level?: string, beforeScore?: PraiseScore, afterScore?: PraiseScore,
 *   quality?: MoveQuality | null,
 *   gaveMateThreat?: boolean, defendedMateThreat?: boolean, materialGain?: number,
 *   turningAdvice?: PraiseAdvice | null, fallback?: PraiseAdvice | null, tesuji?: string[],
 *   insight?: PraiseAdvice | null, found?: PraiseAdvice | null, playedBest?: boolean,
 * }} [options]
 *   tesuji: 指した手が当たる手筋のID(move-tesuji.mjsのdetectTesuji)。何が良かったかを、手筋の名前でほめる。
 *   insight: チャンスを生かした・狙いを受けた・AIと同じ手の連続のほめ言葉(coach-insight.mjsのinsightPraise)。手筋の次に見る。
 *   found: 気づきにくい好手(qualityがfind)のときの一言(found-move.mjsのfoundPraise)。
 *   playedBest: 悪手判定の読みの最善手を、そのまま指したか。前後の評価値の差は読みの揺れなので、好手とほめるのをやめない。
 * @returns {PraiseAdvice | null}
 */
export function getMovePraise({
  level = 'encourage',
  beforeScore,
  afterScore,
  quality = null,
  gaveMateThreat = false,
  defendedMateThreat = false,
  materialGain: gain = 0,
  turningAdvice = null,
  fallback = null,
  tesuji = [],
  insight = null,
  found = null,
  playedBest = false,
} = {}) {
  if (level === 'off') return null;
  const endurance = turningAdvice?.key === 'praise-endurance' ? turningAdvice : null;
  const turning = endurance ? null : turningAdvice;
  if (level !== 'detailed') return turning ?? endurance ?? null;

  const before = comparableScore(beforeScore);
  const after = comparableScore(afterScore);
  const sound = before !== undefined && after !== undefined && after - before >= -PRAISE_MAX_LOSS;
  // 勝ちが見えている局面では、最善手を指しても評価値が200より大きく揺れる(悪手判定のjudgedMoveScoresと同じ考え)。
  const goodMove = sound || playedBest;

  // 人の予測で決めた神の一手は、勝っている局面で評価値だけが大きく動いても、損とはみなさない(10-2)。
  if (quality?.kind === 'god' && (sound || quality.probability !== undefined)) {
    const rarity = quality.probability === undefined
      ? `評価値${formatPraiseEvaluation(quality.score)}、`
      : `強い人でも、選ぶ人は${rarityText(quality.probability)}手。`;
    return {
      key: 'praise-god-move',
      // 悪く見える手なら、なぜ見つけにくいかを先に言う(docs/design/magic-move-design.mdの4章)。
      text: `${uglyPraise(quality.ugly)}${rarity}｜正《まさ》に神の一手だよ！`,
      // 相棒が代わりにほめるとき、何が良かったか(悪く見える理由と評価値)を残す(docs/design/jantama-reference-design.mdの11章)。
      lead: uglyPraise(quality.ugly),
      evalText: formatPraiseEvaluation(quality.score),
    };
  }
  if (turning?.key === 'praise-reversal') return turning;
  if (goodMove && quality?.kind === 'hard') {
    return { key: 'praise-hard-move', text: `${uglyPraise(quality.ugly)}深く読まないと見えない最善手だよ！ よく見つけたね！` };
  }
  if (sound && defendedMateThreat) {
    return { key: 'praise-mate-defense', text: '相手の詰めろを受け切ったね！ これで一安心だよ！' };
  }
  // 手筋は、両取り・王手の形はいつも、ほかの形(叩きの歩など)は好手か駒得のときだけ、名前でほめる。
  const tesujiId = sound ? tesuji.find((id) => TESUJI_PRAISE[id] && (
    STRONG_TESUJI.includes(id) || quality?.kind === 'good' || quality?.kind === 'find' || gain >= MATERIAL_GAIN_MIN
  )) : undefined;
  if (tesujiId) return { key: `praise-tesuji-${tesujiId}`, text: TESUJI_PRAISE[tesujiId] };
  // 気づきにくい好手は、AIと同じ手の連続や詰めろより珍しいので先に言う。手筋の名前が付く手は、何が良かったかが分かるほうを言う。
  if (goodMove && quality?.kind === 'find' && found) return found;
  if (sound && insight) return insight;
  if (sound && gaveMateThreat) {
    return { key: 'praise-mate-threat', text: '詰めろをかけたよ！ すごくいい手！' };
  }
  if (goodMove && quality?.kind === 'good') {
    return { key: 'praise-good-move', text: 'ナイス好手！ 調子いいね！' };
  }
  if (sound && gain >= MATERIAL_GAIN_MIN) {
    return { key: 'praise-material', text: '駒得ザクザクだよ～♪' };
  }
  return turning ?? fallback ?? endurance ?? null;
}

/**
 * 高価な詰めろ判定が、優先順位上の最終結果を変え得る場合だけtrueを返す。
 * @param {Parameters<typeof getMovePraise>[0] & { historyLength?: number }} [options]
 */
export function movePraiseNeedsMateThreatCheck(options = {}) {
  const preliminary = getMovePraise({ ...options, gaveMateThreat: false });
  // 詰めろを掛けた一言より先に出るほめ言葉が決まっていれば、詰めろの確かめはいらない。
  if (/^praise-(god-move|hard-move|find-move|reversal|mate-defense|tesuji|seized-chance|threat-defended|ai-streak)/.test(preliminary?.key ?? '')) {
    return false;
  }
  const before = comparableScore(options.beforeScore);
  const after = comparableScore(options.afterScore);
  return options.level === 'detailed'
    && Number.isInteger(options.historyLength)
    && options.historyLength >= 20
    && before !== undefined
    && after !== undefined
    && after - before >= -PRAISE_MAX_LOSS;
}
