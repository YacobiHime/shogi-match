/**
 * 表示のLvごとの、人間らしい手の選び方の値(docs/design/cpu-human-model-design.mdの17章)。
 *
 * 強さは、いちばん下(Lv1)から藤井聡太並み(Lv50)までが、自己対局で1Lvあたり約74点の等しい間隔になるようにする
 * (docs/results/difficulty-calibration.mdの「1Lvの差をそろえる」。Lv45から上はstrength-settings.mjsのsource)。
 * ratingは、予測のモデルに渡す棋力(将棋倶楽部24のレーティングの尺度)。資料がある0〜2900より下は、同じ向きに伸ばした値。
 * 確率で抽選して指すと、その棋力の人より弱くなるので、名前の段級位のレーティングとは一致しない。
 */

/**
 * - rating: 予測の棋力
 * - focus: 確率を何乗するか(1より小さいと、いろいろな手を指す)
 * - tau・nodes: 読みで気づく損をどれだけ信じるか(小さいほど信じる)と、読む量。tauが0なら読まない
 * - greedy・checks・unaware: 覚えたての子供らしさ。取れる駒を取りたがる・王手をかけたがる・自分の駒が取られるのに気づかない
 * @typedef {{ level: number, rating: number, focus?: number, tau?: number, nodes?: number, greedy?: number, checks?: number, unaware?: number }} PolicyRow
 */

/** @type {readonly Readonly<PolicyRow>[]} */
export const POLICY_TABLE = Object.freeze([
  { level: 0, rating: -2050, focus: 0.4, greedy: 1.4, checks: 1.6, unaware: 3 },
  { level: 1, rating: -1750, focus: 0.6, greedy: 1.4, checks: 1.6, unaware: 2 },
  { level: 3, rating: -1750, focus: 0.9, greedy: 0.7, checks: 0.7, unaware: 1 },
  { level: 4, rating: -1790 },
  { level: 5, rating: -1750 },
  { level: 8, rating: -1550 },
  { level: 12, rating: -1250 },
  { level: 13, rating: -1120 },
  { level: 15, rating: -880 },
  { level: 17, rating: -590 },
  { level: 21, rating: 70 },
  { level: 22, rating: 180 },
  { level: 23, rating: 250, tau: 1890, nodes: 540 },
  { level: 24, rating: 325, tau: 1720, nodes: 620 },
  { level: 27, rating: 790, tau: 930, nodes: 1240 },
  { level: 30, rating: 1255, tau: 480, nodes: 2350 },
  { level: 32, rating: 1580, tau: 285, nodes: 4700 },
  { level: 36, rating: 2050, tau: 132, nodes: 14000 },
  { level: 38, rating: 2360, tau: 78, nodes: 29000 },
  { level: 41, rating: 2590, tau: 46, nodes: 72000 },
  { level: 44, rating: 2785, tau: 29, nodes: 160000 },
].map((row) => Object.freeze(row)));

/** 大会の棋士は、いちばん下でも「小学生の初心者」(覚えたての子供にはしない)。このLvより下では、子供らしさのない値を使う。 */
/** @type {readonly Readonly<PolicyRow>[]} */
export const GROWN_TABLE = Object.freeze([
  { level: 0, rating: -2020 },
  { level: 1, rating: -1950 },
  { level: 4, rating: -1790 },
].map((row) => Object.freeze(row)));

/** Lvの帯の人物像。対局準備の強さのシートの見出しに使う。 */
export const PERSONA_BANDS = Object.freeze([
  { label: 'ルールを覚えたての子供', from: 0, to: 3 },
  { label: '小学生の初心者', from: 4, to: 9 },
  { label: '小学生の地区大会', from: 10, to: 24 },
  { label: '地区大会の上位', from: 25, to: 30 },
  { label: '県大会の中堅', from: 31, to: 33 },
  { label: '県大会優勝〜全国大会', from: 34, to: 44 },
  { label: 'プロ', from: 45, to: 50 },
].map((band) => Object.freeze(band)));

/** 人間らしい手の選び方を使う、いちばん上のLv。ここより上(プロの道と藤井聡太並み)は、エンジンの読みで指す。 */
export const POLICY_MAX_LEVEL = POLICY_TABLE[POLICY_TABLE.length - 1].level;

/** 棋力の値を動かせる範囲。下へ伸ばしすぎると、意味のない往復が増える。 */
export const POLICY_RATING_RANGE = Object.freeze({ min: -2400, max: 2900 });

const LOG_KEYS = new Set(['tau', 'nodes']);

/**
 * 表の点のあいだを補った値。上の範囲はnull。
 * @param {number} level 表示のLv(小数も可)
 * @param {{ grown?: boolean }} [options] grownは、子供らしさを付けない(大会の棋士)
 */
export function policyForLevel(level, { grown = false } = {}) {
  if (!Number.isFinite(level) || level < 0 || level > POLICY_MAX_LEVEL) return null;
  const table = grown && level < GROWN_TABLE[GROWN_TABLE.length - 1].level ? GROWN_TABLE : POLICY_TABLE;
  const upper = Math.max(1, table.findIndex((row) => row.level >= level));
  const a = table[upper - 1];
  const b = table[upper];
  const t = (level - a.level) / (b.level - a.level);
  const mix = (/** @type {keyof PolicyRow} */ key, /** @type {number} */ fallback) => {
    const low = a[key] ?? fallback;
    const high = b[key] ?? fallback;
    // 読み始めるLvまでは読まない。読む量と信じ方は、倍率でつなぐ。
    if (LOG_KEYS.has(key)) return !low || !high ? (t >= 1 ? high : low) : low * (high / low) ** t;
    return low + (high - low) * t;
  };
  return {
    level,
    rating: Math.round(mix('rating', 0)),
    focus: Math.round(mix('focus', 1) * 1000) / 1000,
    tau: Math.round(mix('tau', 0)),
    nodes: Math.round(mix('nodes', 0)),
    greedy: Math.round(mix('greedy', 0) * 1000) / 1000,
    checks: Math.round(mix('checks', 0) * 1000) / 1000,
    unaware: Math.round(mix('unaware', 0) * 1000) / 1000,
  };
}

/** @typedef {NonNullable<ReturnType<typeof policyForLevel>>} HumanPolicySettings */

/**
 * 強さの設定の、予測で指すときの値を、覚えたての子供らしさのないもの(大会の棋士と相棒)に替える。
 * @template {{ policy?: HumanPolicySettings | null }} T
 * @param {T} strength
 * @returns {T}
 */
export function grownStrength(strength) {
  return strength.policy ? { ...strength, policy: policyForLevel(strength.policy.level, { grown: true }) } : strength;
}

/**
 * 棋士の特徴と能力の配分(player-character.mjsのつまみ)を、棋力の値と読みの信じ方のずれにする。
 * 向きはcharacterHuman(human-model.mjs)と同じ: 鋭い・手堅いほど正確に、うっかり・甘い・視野が狭いほど見落とす。
 * @param {HumanPolicySettings} policy
 * @param {{ sharpen?: number, steady?: number, overlook?: number, loose?: number, blind?: number, nodes?: number, wShift?: number }} knobs
 * @returns {HumanPolicySettings}
 */
export function characterPolicy(policy, { sharpen = 0, steady = 0, overlook = 0, loose = 0, blind = 0, nodes = 1, wShift = 0 } = {}) {
  const better = Math.min(1, Math.max(-1, sharpen)) + 0.5 * steady - overlook - 0.6 * loose - Math.max(-0.8, Math.min(1, blind)) + wShift
    + Math.log2(Math.max(0.25, Math.min(4, nodes)));
  const rating = Math.round(Math.min(POLICY_RATING_RANGE.max, Math.max(POLICY_RATING_RANGE.min, policy.rating + 160 * better)));
  return {
    ...policy,
    rating,
    tau: policy.tau ? Math.max(10, Math.round(policy.tau * 2 ** (-0.4 * better))) : 0,
    nodes: Math.round(policy.nodes * nodes),
  };
}
