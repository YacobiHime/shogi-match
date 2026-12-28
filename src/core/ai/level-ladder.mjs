// 段級位の表を作り直す前の保存を、今の表へ移すための対応(docs/design/level-ladder-design.md)。
// - 1つ目の表(v1、2026-10-21まで): Lv0〜40。26級〜16級・十五級〜一級・アマ初段〜七段・プロ級・藤井聡太並み。
// - 2つ目の表(v2、2026-10-22): Lv0〜40。15級〜1級・アマ初段〜七段(3Lvずつ)・プロの道・藤井聡太並み。
// - 3つ目の表(v3、2026-10-23): Lv0〜49。v2の下に24級〜16級(Lv1〜9)を足し、v2のLv1以上は9つ上がった。
// - 今の表(v4、2026-12-28): Lv0〜50。タイトル保持者をLv48・49の2つにし、藤井聡太並みはLv49からLv50へ上がった。ほかのLvは番号も名前も同じだが、
//   1Lvの差が等しくなるように強さを割り当て直した(両端の強さは同じで、あいだのLvは前の同じ番号より強い)。
//   勝った相手の記録は番号のまま(ladderLevelIndexFromV3)、人の棋力と大会の相手は同じ強さのLvへ(evenLevelFromV3)移す。
// 強さは、どの表も「もとの校正のどのLv(小数)の強さを使うか」(source)で比べる。

import { CPU_STRENGTH_PRESETS } from './strength-settings.mjs';

/**
 * 3つ目の表(v3)を作った日(2026-10-23)の、Lv0〜49のsource。前の表(v1・v2)の保存を移す行き先と、前の換算(世界を持たない期)は、
 * この割り当てで決める。2026-11-13にLv15〜47のsourceを測り直したが(strength-settings.mjs。1Lvの差をそろえた)、
 * Lvの番号と段級位の名前の意味は同じなので、前の保存の移しかえの行き先は変えない(docs/results/difficulty-calibration.mdの2026-11-13の節)。
 */
const V3_SOURCES = Object.freeze([0, 0.9, 1.25, 1.65, 2, 2.4, 3.9, 4.9, 5.8, 9, 11.93, 12.08, 12.15, 12.29, 12.47, 12.58, 12.67, 12.79, 12.89, 13.6, 14.9, 20.2, 28.98, 30.78, 31.75, 32.45, 33.05, 33.29, 33.53, 33.76, 34, 34.55, 35.03, 35.24, 35.44, 35.65, 35.85, 36.05, 36.26, 36.47, 36.68, 36.89, 37.16, 37.48, 37.8, 38.11, 38.41, 38.7, 39, 40]);

/** v3のいちばん上のLv(藤井聡太並み)。 */
const V3_TOP_LEVEL = V3_SOURCES.length - 1;
/** v1・v2の保存を移す行き先の、今の表(v4)のLv0〜50のsource。v3の藤井聡太並みの下に、タイトル保持者の2つ目(Lv49)が入る。 */
const LADDER_SOURCES = Object.freeze([...V3_SOURCES.slice(0, V3_TOP_LEVEL), 39.5, V3_SOURCES[V3_TOP_LEVEL]]);
/** 今の表のLv1〜50(sourceが増える順)。 */
const LADDER_POINTS = Object.freeze(LADDER_SOURCES.slice(1).map((source, index) => Object.freeze({ level: index + 1, source })));
/** 今の表のいちばん上のLv(藤井聡太並み)。 */
const TOP_LEVEL = LADDER_SOURCES.length - 1;

/** 今の表の版。保存にこの印があれば、もう移してある。印がなければv1、2ならv2、3ならv3の保存。 */
export const LADDER_VERSION = 4;
/** 3つ目の表(2026-10-23)の版。 */
export const LADDER_V3 = 3;
/** 2つ目の表(2026-10-22)の版。 */
export const LADDER_V2 = 2;
/** v2のLv1以上を、今の表へ移すときに足す数(下に足した24級〜16級の数)。 */
export const LADDER_V2_SHIFT = 9;
/** v1・v2のいちばん上のLv(藤井聡太並み)。 */
const OLD_TOP_LEVEL = 40;

/** v1の低級帯の付け替え(2026-10-21のLOW_BAND_SOURCE_LEVELS)。v1のLv12〜24が使っていた、もとの校正のLv。 */
const OLD_LOW_BAND_SOURCES = Object.freeze({
  12: 11.93, 13: 12.08, 14: 12.15, 15: 12.29, 16: 12.47, 17: 12.58, 18: 12.67,
  19: 12.79, 20: 12.89, 21: 13.6, 22: 14.3, 23: 15.5, 24: 18.5, 25: 25,
});

/** v1のLv(小数、12〜40)が使っていた、もとの校正のLv。Lv25から上は、もとの校正のまま。 */
function oldSourceOf(level) {
  if (level >= 25) return level;
  const lo = Math.floor(level);
  const hi = Math.ceil(level);
  const low = OLD_LOW_BAND_SOURCES[lo];
  return hi === lo ? low : low + (OLD_LOW_BAND_SOURCES[hi] - low) * (level - lo);
}

/**
 * もとの校正のLv(小数)と同じ強さの、今の表のLv(小数)。今の表のsourceを、間は直線で逆に引く。
 * いちばん下の24級(Lv1)より弱いときはLv0〜1のあいだ、いちばん上より強いときはいちばん上。
 * @param {number} source
 */
export function ladderLevelForSource(source) {
  const presets = LADDER_POINTS;
  if (!(source > 0)) return 0;
  if (source <= presets[0].source) return presets[0].level * source / presets[0].source;
  for (let index = 1; index < presets.length; index += 1) {
    const upper = presets[index];
    if (source <= upper.source) {
      const lower = presets[index - 1];
      return lower.level + (source - lower.source) / (upper.source - lower.source);
    }
  }
  return TOP_LEVEL;
}

/**
 * v1のLv(小数も可)を、今の表のLv(小数)へ。
 * v1の26級〜16級(Lv1〜11)は、今の表の同じ名前の級へ(24級より下の26級・25級はLv0〜1のあいだ)。
 * v1の15級(Lv12)から上は、同じ強さの今の表のLvへ。
 * @param {number} level
 */
export function ladderLevelFromOld(level) {
  if (!Number.isFinite(level) || level <= 0) return 0;
  if (level >= OLD_TOP_LEVEL) return TOP_LEVEL;
  // v1のLv n(26級がLv1)は、今の表の(27−n)級=Lv(n−2)。
  if (level < 3) return level / 3;
  if (level < 12) return level - 2;
  return ladderLevelForSource(oldSourceOf(level));
}

/** v1のLv(整数)を、今の表のLv(整数)へ。勝ったLvや対局の相手のLvを移すときに使う。 */
export function ladderLevelIndexFromOld(level) {
  return Math.min(TOP_LEVEL, Math.max(0, Math.round(ladderLevelFromOld(level))));
}

/** Lv(小数)のレーティング(60×Lv−30、0より下は0)。player-rating.mjsのlevelRatingと同じ式。 */
const ratingOfLevel = (level) => Math.max(0, Math.round(60 * level - 30));

/** v1のレーティング(Lv×80)を、同じ強さの今の表のレーティング(60×Lv−30)へ。 */
export function ladderRatingFromOld(rating) {
  if (!Number.isFinite(rating)) return rating;
  return ratingOfLevel(ladderLevelFromOld(rating / 80));
}

/**
 * v2のLv(小数も可)を、今の表のLv(小数)へ。Lv1(15級)から上は9つ上がる。
 * v2のLv0〜1のあいだ(v1の26級〜16級を縮めたところ)は、v1に戻してから移す。
 * @param {number} level
 */
export function ladderLevelFromV2(level) {
  if (!Number.isFinite(level) || level <= 0) return 0;
  if (level >= OLD_TOP_LEVEL) return TOP_LEVEL;
  if (level >= 1) return level + LADDER_V2_SHIFT;
  return ladderLevelFromOld(level * 12);
}

/** v2のLv(整数)を、今の表のLv(整数)へ。 */
export function ladderLevelIndexFromV2(level) {
  return Math.min(TOP_LEVEL, Math.max(0, Math.round(ladderLevelFromV2(level))));
}

/** v2のレーティング(60×Lv−30)を、同じ強さの今の表のレーティングへ(15級から上は+540)。 */
export function ladderRatingFromV2(rating) {
  if (!Number.isFinite(rating)) return rating;
  return ratingOfLevel(ladderLevelFromV2((rating + 30) / 60));
}

/** v3のLvを、今の表のLvへ。藤井聡太並み(Lv49)だけがLv50へ上がり、ほかは同じ。 @param {number} level */
export function ladderLevelIndexFromV3(level) {
  return level === V3_TOP_LEVEL ? TOP_LEVEL : level;
}

/**
 * v3のLv0〜49のCPUと同じ強さの、今の表のLv(小数)。公開していたLvの強さの曲線(自己対局2,598局)を、今の1Lvあたり約74点で割った値
 * (docs/results/difficulty-calibration.mdの「1Lvの差をそろえる」)。測った強さは、子供らしいLv3がLv4〜7より強かったので、
 * そのあいだは順番を保って3にそろえた(始めたばかりの人の棋力を、いちばん下へ戻さない)。
 */
const EVEN_LEVELS_OF_V3 = Object.freeze([
  0, 1, 2, 3, 3, 3, 3.2, 3.6, 4.2, 5.5, 6.9, 8.35, 9.55, 10.35, 11.1, 11.75, 12.25, 12.6, 13.15, 14.2,
  14.75, 15.25, 15.9, 17.1, 18.45, 19.5, 20.5, 22.15, 23.7, 24.4, 24.8, 25.45, 26.7, 27.9, 29.1, 30.3, 31.9, 34.15, 36.35, 37.9,
  39.05, 40.25, 41.5, 42.8, 44.25, 46, 46.4, 46.8, 47, 50,
]);

/** v3のLv(小数も可)を、同じ強さの今の表のLv(小数)へ。0より下はそのまま、いちばん上より上は藤井聡太並みから同じ幅だけ上。 @param {number} level */
export function evenLevelFromV3(level) {
  if (!Number.isFinite(level) || level <= 0) return level;
  if (level >= V3_TOP_LEVEL) return TOP_LEVEL + (level - V3_TOP_LEVEL);
  const lo = Math.floor(level);
  return EVEN_LEVELS_OF_V3[lo] + (EVEN_LEVELS_OF_V3[lo + 1] - EVEN_LEVELS_OF_V3[lo]) * (level - lo);
}

/** v3のLv(小数も可)を、同じ強さの今の表のLv(整数)へ。 @param {number} level */
export function evenLevelIndexFromV3(level) {
  return Math.min(TOP_LEVEL, Math.max(0, Math.round(evenLevelFromV3(level))));
}

/** v3のレーティング(60×Lv−30)を、同じ強さの今の表のレーティングへ。 @param {number} rating */
export function evenRatingFromV3(rating) {
  if (!Number.isFinite(rating)) return rating;
  return Math.max(0, Math.round(60 * evenLevelFromV3((rating + 30) / 60) - 30));
}

/** 実際の竜王戦の強さの世界(ryuo-strength.mjsのREAL_WORLD)。物差しのLvではない印なので、移さない。 */
const REAL_WORLD_MARK = 100;

/**
 * v3の大会の設定の、世界の基準Lv(world)を、同じ強さの今のLvへ。世界を持たない設定と本物の世界は、そのまま。
 * @template T
 * @param {T} settings
 * @returns {T}
 */
export function evenWorldSettings(settings) {
  const world = /** @type {any} */ (settings)?.world;
  if (!Number.isFinite(world) || world === REAL_WORLD_MARK) return settings;
  return { ...settings, world: Math.round(evenLevelFromV3(world) * 100) / 100 };
}

/** v3の期の棋士のLvを移す関数。本物の世界は段級位の番号で決まるので番号のまま、ほかは同じ強さのLvへ。 @param {any} settings */
export function seasonLevelMoverFromV3(settings) {
  return settings?.world === REAL_WORLD_MARK ? ladderLevelIndexFromV3 : evenLevelIndexFromV3;
}

/** 保存の印(ladder)に合わせて、保存のLvを今の表のLvへ移す関数。 @param {number | undefined} ladder */
export function ladderLevelMover(ladder) {
  if (ladder === LADDER_V3) return ladderLevelIndexFromV3;
  return ladder === LADDER_V2 ? ladderLevelIndexFromV2 : ladderLevelIndexFromOld;
}

const KANJI_DIGITS = Object.freeze({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 });

/** 「二十六」などの漢数字(1〜99)を数に。読めなければnull。 */
function kanjiNumber(text) {
  const match = /^([一二三四五六七八九])?(十)?([一二三四五六七八九])?$/.exec(text);
  if (!match || !text) return null;
  const tens = match[2] ? (match[1] ? KANJI_DIGITS[match[1]] : 1) : 0;
  const ones = match[2] ? (match[3] ? KANJI_DIGITS[match[3]] : 0) : (match[1] ? KANJI_DIGITS[match[1]] : 0);
  return match[2] ? tens * 10 + ones : ones || null;
}

/** 今の表のいちばん下の級(24級)。 */
const LOWEST_GRADE = 24;

/**
 * v1・v2の段級位の名前を、今の表の名前へ。級は算用数字(「十四級」→「14級」)、今の表にない25級より下は24級、
 * 段位はそのまま、プロ級はタイトル保持者(同じ強さ)。「程度」はあればそのまま残す。
 * @param {string} label
 */
export function ladderLabelFromOld(label) {
  const text = String(label ?? '');
  const suffix = text.endsWith('程度') ? '程度' : '';
  const body = suffix ? text.slice(0, -suffix.length) : text;
  if (body === 'プロ級') return `タイトル保持者${suffix}`;
  const grade = /^(.+)級$/.exec(body);
  if (!grade) return text;
  const number = /^\d+$/.test(grade[1]) ? Number(grade[1]) : kanjiNumber(grade[1]);
  if (!number) return text;
  return `${Math.min(LOWEST_GRADE, number)}級${suffix}`;
}

/**
 * 今の表のLv(小数)と同じ強さの、v1のLv(小数)。ladderLevelFromOldの逆。
 * 竜王戦の難易度の換算(ryuo-strength.mjs)は、v1のLvで校正した表を使うので、その出入りに使う。
 * 24級〜15級(Lv1〜10)は同じ名前のv1のLv、15級より上は今の表のsourceを直線で引き、v1の低級帯の付け替えを逆に引く。
 * @param {number} level
 */
export function oldLevelFromLadder(level) {
  if (!Number.isFinite(level) || level <= 0) return 0;
  if (level >= TOP_LEVEL) return OLD_TOP_LEVEL;
  if (level < 1) return level * 3;
  if (level <= 10) return level + 2;
  const lo = Math.floor(level);
  const low = LADDER_SOURCES[lo];
  const source = lo === level ? low : low + (LADDER_SOURCES[lo + 1] - low) * (level - lo);
  if (source >= 25) return source;
  for (let old = 12; old < 25; old += 1) {
    const a = OLD_LOW_BAND_SOURCES[old];
    const b = OLD_LOW_BAND_SOURCES[old + 1];
    if (source <= b) return old + (source - a) / (b - a);
  }
  return 25;
}

/**
 * 期(竜王戦・名人戦)の棋士のLvを、今の表へ移す。今の表より前に始めた期だけ(ladderの印が今の版でない期)。
 * @template T
 * @param {T} season
 * @returns {T}
 */
export function migrateSeasonLevels(season) {
  const value = /** @type {any} */ (season);
  if (!value || typeof value !== 'object' || value.ladder === LADDER_VERSION) return season;
  const fromV3 = value.ladder === LADDER_V3;
  const move = fromV3 ? seasonLevelMoverFromV3(value.settings) : ladderLevelMover(value.ladder);
  const settings = fromV3 && value.settings ? { settings: evenWorldSettings(value.settings) } : {};
  const players = Object.fromEntries(Object.entries(value.players ?? {}).map(([id, player]) => [
    id, player && Number.isFinite(player.level) ? { ...player, level: move(player.level) } : player,
  ]));
  return /** @type {T} */ ({ ...value, ...settings, ladder: LADDER_VERSION, players });
}

/** 今の割り当て(2026-11-13から)で、sourceと同じ強さのLv(小数)。間は直線で逆に引く。 */
function currentLevelForSource(source) {
  const presets = CPU_STRENGTH_PRESETS;
  if (!(source > 0)) return 0;
  for (let index = 1; index < presets.length; index += 1) {
    const upper = presets[index];
    if (source <= upper.source) {
      const lower = presets[index - 1];
      return upper.source === lower.source ? upper.level : lower.level + (source - lower.source) / (upper.source - lower.source);
    }
  }
  return presets.at(-1).level;
}

/**
 * 2026-10-23〜11-12の割り当て(V3_SOURCES)のLv(小数)で測った値を、同じ強さの今のLv(小数)へ。
 * CPUのLvで測った表(棋力テストの問題の難しさ・手の損の表・能力の当てはめ)を、今の割り当ての強さにそろえるために使う
 * (docs/results/difficulty-calibration.mdの2026-11-13の節)。Lv19以下は同じ。
 * @param {number} level
 */
export function currentLevelFromV3(level) {
  if (!Number.isFinite(level)) return level;
  if (level <= 0) return level;
  if (level >= V3_TOP_LEVEL) return TOP_LEVEL;
  const lo = Math.floor(level);
  const source = lo === level ? V3_SOURCES[lo] : V3_SOURCES[lo] + (V3_SOURCES[lo + 1] - V3_SOURCES[lo]) * (level - lo);
  return currentLevelForSource(source);
}
