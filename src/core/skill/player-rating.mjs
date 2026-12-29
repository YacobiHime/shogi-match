// 通常対局(平手・対CPU)の結果から、プレイヤーのレーティングをElo式で計算する。
// CPUの各レベルには、段級位の目安のレーティングを割り当てる(2026-10-22の作り直し、2026-10-23に50段階。docs/design/level-ladder-design.md)。
// 24級(Lv1)がR30、15級(Lv10)がR570、5級(Lv20)がR1170、1Lvあたり R60。Lv0は練習相手で、レーティングに数えない。

import { CPU_STRENGTH_PRESETS } from '../ai/strength-settings.mjs';
import {
  LADDER_V2, LADDER_V3, LADDER_VERSION, evenLevelIndexFromV3, evenRatingFromV3, ladderLabelFromOld, ladderLevelIndexFromOld, ladderLevelIndexFromV2, ladderLevelIndexFromV3, ladderRatingFromOld, ladderRatingFromV2,
} from '../ai/level-ladder.mjs';

export const RATING_STORAGE_KEY = 'yacobihime:shogi-match:player-rating';
/** はじめの人は24級(Lv1)から。棋力測定とはじめての案内で決まる人は、そちらで決める。 */
export const INITIAL_RATING = 30;
const RATING_PER_LEVEL = 60;
/** 最初の対局数まではレーティングが動きやすいよう、Kを大きくする。 */
const PROVISIONAL_GAMES = 10;
const PROVISIONAL_K = 40;
const STANDARD_K = 20;
const MAX_HISTORY = 30;
/**
 * レーティングの幅(R。Glicko式のRD)。棋力測定と自己申告のあとは、本当の強さがまだはっきりしないので幅を持たせ、
 * 勝ち負けで大きく動かす。幅は1局ごとに狭まり、SETTLED_DEVIATIONより狭くなったら持たず、いつもの動き方(K)に戻る。
 * 測定が外れても、そのあとの数局で戻るように(docs/design/skill-measure-design.mdの11章、案E)。
 */
const DECLARED_DEVIATION = 300;
const MIN_MEASURED_DEVIATION = 120;
const SETTLED_DEVIATION = 100;
const GLICKO_Q = Math.log(10) / 400;

const MAX_LEVEL = CPU_STRENGTH_PRESETS.at(-1).level;

/** CPUのLv(小数も可)に割り当てるレーティング。Lv1(24級)がR30、1LvあたりR60。Lv0は0。 */
export function levelRating(level) {
  return level <= 0 ? 0 : Math.max(0, Math.round(level * RATING_PER_LEVEL - RATING_PER_LEVEL / 2));
}

/** レーティングに当たるLv(小数)。levelRatingの逆。 */
export function ratingLevel(rating) {
  return ((Number.isFinite(rating) ? rating : INITIAL_RATING) + RATING_PER_LEVEL / 2) / RATING_PER_LEVEL;
}

/** レーティングに最も近いCPUのLv。Lv1(24級)からいちばん上まで(Lv0は練習相手で、勧めない)。 */
export function recommendedLevel(rating) {
  return Math.min(MAX_LEVEL, Math.max(1, Math.round(ratingLevel(rating))));
}

/** レーティングに数える相手か。Lv0(駒の動きを覚えたて)は練習相手で、数えない。 */
export function isRatedLevel(level) {
  return Number.isFinite(level) && level >= 1;
}

/** 段級位の表示名から「程度」を除いたもの。 */
export function gradeName(label) {
  return String(label ?? '').replace(/程度$/, '');
}

/**
 * 次の目標。いまの目安と違う表示名の、すぐ上のレベル。
 * recommendedLevelは(R+30)÷60を四捨五入するので、レベルLの目安になるのはR(60L−60)から。
 * percentは、いまの表示名に入ったところから次の表示名までの進み具合(0〜100)。いちばん上ではnull。
 * @param {number} rating
 * @returns {{ label: string, level: number, remaining: number, percent: number } | null}
 */
export function nextRatingGoal(rating) {
  const current = CPU_STRENGTH_PRESETS.find((preset) => preset.level === recommendedLevel(rating));
  const next = CPU_STRENGTH_PRESETS.find((preset) => preset.level > current.level && preset.label !== current.label);
  if (!next) return null;
  const firstOfCurrent = CPU_STRENGTH_PRESETS.find((preset) => preset.label === current.label);
  const threshold = (level) => Math.max(0, levelRating(level) - RATING_PER_LEVEL / 2);
  const start = threshold(firstOfCurrent.level);
  const target = threshold(next.level);
  const value = Number.isFinite(rating) ? rating : INITIAL_RATING;
  const ratio = target > start ? (value - start) / (target - start) : 0;
  return {
    label: next.label,
    level: next.level,
    remaining: Math.max(1, Math.ceil(target - value)),
    percent: Math.round(Math.min(1, Math.max(0, ratio)) * 100),
  };
}

/** 難易度を変える提案を出す連敗の数。 */
export const RETRY_SUGGESTION_LOSSES = 3;

/**
 * 同じLvの相手に、直近で続けて負けた数。間に別のLvとの対局・勝ち・引き分けがあれば、そこで数え直す。
 * 申告・測定の記録(opponentLevelのない記録)は飛ばす。
 * @param {ReturnType<typeof createRatingState>} state
 * @param {number} level
 */
export function losingStreakAt(state, level) {
  let losses = 0;
  for (let index = (state?.history?.length ?? 0) - 1; index >= 0; index -= 1) {
    const entry = state.history[index];
    if (!Number.isFinite(entry?.opponentLevel)) continue;
    if (entry.opponentLevel !== level || entry.outcome !== 'loss') break;
    losses += 1;
  }
  return losses;
}

/**
 * 同じLvに続けて負けたときの、選べる提案。自動では下げず、挑戦を続ける道と並べて見せる。
 * いちばん下の相手(Lv1)でまだ1勝もしていない人には、1敗で出す(docs/design/first-play-design.mdの14章)。
 * lowerLevelはLv0の相手ではnull。いちばん下の24級(Lv1)の下は、Lv0(練習相手)。駒落ちは、24級なら飛車落ち、ほかは香落ち。
 * @param {ReturnType<typeof createRatingState>} state
 * @param {number} level
 * @returns {{ level: number, losses: number, lowerLevel: number | null, handicapId: 'rook' | 'lance', handicapLabel: string } | null}
 */
export function retrySuggestion(state, level) {
  if (!Number.isFinite(level)) return null;
  const losses = losingStreakAt(state, level);
  const first = level === 1 && (state?.wins ?? 0) === 0;
  if (losses < (first ? 1 : RETRY_SUGGESTION_LOSSES)) return null;
  // 腕ならしは2つ下(つぎはこれの立て直しと同じ。docs/design/home-next-adaptive-design.mdの3-3)。
  const lowerLevel = level <= 0 ? null : level === 1 ? 0 : Math.max(1, level - 2);
  const rook = level <= 1;
  return { level, losses, lowerLevel, handicapId: rook ? 'rook' : 'lance', handicapLabel: rook ? '飛車落ち' : '香落ち' };
}

export function createRatingState() {
  return {
    ladder: LADDER_VERSION, rating: INITIAL_RATING, games: 0, wins: 0, losses: 0, draws: 0,
    levels: {}, colors: {}, events: {}, usage: {}, measured: null, declared: null, declaredLevels: {}, history: [], ladderNotice: null,
    deviation: null,
  };
}

/**
 * 記録する棋戦。free: 自由対局(平手・対CPU)、ryuo: 竜王戦。
 * 棋戦を増やすときは、ここに足すと、やこびノートの「棋戦ごとの成績」に出る。
 */
export const RATED_EVENTS = Object.freeze([
  Object.freeze({ id: 'free', label: '自由対局' }),
  Object.freeze({ id: 'ryuo', label: '竜王戦' }),
  Object.freeze({ id: 'meijin', label: '名人戦' }),
  Object.freeze({ id: 'shoreikai', label: '奨励会' }),
  // 研修会の指導対局は駒落ちなので数えない(平手だけを数える。recordRatedGame)。
  Object.freeze({ id: 'kenshukai', label: '研修会' }),
  // 団体戦(docs/design/team-battle-design.md)の自分の局。
  Object.freeze({ id: 'team', label: '団体戦' }),
  // 棋士の1年(docs/design/pro-year-design.md)の自分の対局(分身に任せた対局は指していないので数えない)。
  Object.freeze({ id: 'pro-year', label: '棋士の1年' }),
  Object.freeze({ id: 'today', label: '今日の対局' }),
  // 今週のお祭り(docs/design/weekly-festival-design.md)。平手の初めの局面から指した週だけ。
  Object.freeze({ id: 'weekly', label: '今週のお祭り' }),
]);
const RATED_EVENT_IDS = new Set(RATED_EVENTS.map(({ id }) => id));

const OUTCOME_KEY = { win: 'wins', loss: 'losses', draw: 'draws' };

/** キーごとの成績(勝・敗・引き分け)の表に1局を加える。 */
function addToTally(tally = {}, key, outcome) {
  const current = tally[key] ?? { wins: 0, losses: 0, draws: 0 };
  return { ...tally, [key]: { ...current, [OUTCOME_KEY[outcome]]: current[OUTCOME_KEY[outcome]] + 1 } };
}

/**
 * 成績の分類。battle: 戦型、rook: 飛車の位置の戦法(振り飛車だけ)、castle: 囲い。
 * strategy: 組んだ戦法(作戦カードの名前。居飛車の棒銀・早繰り銀なども。1局に複数あれば全部。docs/design/player-world-note-design.mdの9章)。
 * opponent*は相手側。
 */
export const USAGE_CATEGORIES = ['battle', 'rook', 'castle', 'opponentRook', 'opponentCastle', 'strategy', 'opponentStrategy'];

/** 分類ごとの成績の表に、1局の戦型・戦法・囲いを加える。名前のないものは数えない。名前の並び(strategy)は1つずつ数える。 */
function addUsage(usage = {}, profile = {}, outcome) {
  const next = { ...usage };
  for (const category of USAGE_CATEGORIES) {
    const value = profile[category];
    const names = Array.isArray(value) ? [...new Set(value)] : [value];
    for (const name of names) {
      if (typeof name === 'string' && name) next[category] = addToTally(next[category], name, outcome);
    }
  }
  return next;
}

/**
 * 分類ごとの使用状況を、対局数の多い順に返す。rateは全対局に占める割合(0〜1)。
 * @param {ReturnType<typeof createRatingState>} state
 * @param {string} category USAGE_CATEGORIESのどれか
 */
export function usageRows(state, category) {
  const total = Math.max(1, state.games);
  return Object.entries(state.usage?.[category] ?? {})
    .map(([name, { wins, losses, draws }]) => ({
      name, wins, losses, draws, games: wins + losses + draws, rate: (wins + losses + draws) / total,
    }))
    .sort((a, b) => b.games - a.games || b.wins - a.wins || a.name.localeCompare(b.name, 'ja'));
}

/** 選択肢に添える「R570・2勝1敗0引き分け」。Lv0は練習相手で、レーティングに数えない。 */
export function levelRatingText(state, level) {
  const { wins = 0, losses = 0, draws = 0 } = state.levels?.[level] ?? {};
  return `${isRatedLevel(level) ? `R${levelRating(level)}` : '練習相手'}・${wins}勝${losses}敗${draws}引き分け`;
}

/**
 * 1局の結果を反映した新しい状態と、変動を返す。
 * @param {ReturnType<typeof createRatingState>} state
 * @param {{
 *   opponentLevel: number,
 *   outcome: 'win' | 'loss' | 'draw',
 *   color?: 'black' | 'white',
 *   profile?: { [category: string]: string | string[] | undefined },
 *   event?: string,
 *   opponent?: string,
 *   stage?: string,
 *   difficulty?: number,
 *   at?: number,
 * }} game
 * colorはプレイヤーの手番、profileは分類(USAGE_CATEGORIES)ごとの戦型・戦法・囲いの名前。
 * eventは棋戦(RATED_EVENTSのid。省略すると自由対局)、opponentは相手の名前、stageは棋戦の中の段階(「決勝トーナメント 準決勝」など)、
 * difficultyは大会の世界の難易度(1〜。本物はREAL_DIFFICULTY。docs/design/tournament-strength-spread-design.mdの10章)。
 */
export function applyRatedGame(state, { opponentLevel, outcome, color, profile, event = 'free', opponent: opponentName, stage, difficulty, at = Date.now() }) {
  const eventId = RATED_EVENT_IDS.has(event) ? event : 'free';
  const score = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
  const opponent = levelRating(opponentLevel);
  const expected = 1 / (1 + 10 ** ((opponent - state.rating) / 400));
  const baseK = state.games < PROVISIONAL_GAMES ? PROVISIONAL_K : STANDARD_K;
  // 幅があるとき(測定・申告のあと)は、Glicko式で動かす(相手のCPUの強さは決まっているので、相手の幅は0)。
  const deviation = Number.isFinite(state.deviation) && state.deviation > 0 ? state.deviation : 0;
  const precision = deviation ? 1 / deviation ** 2 + GLICKO_Q ** 2 * expected * (1 - expected) : 0;
  const k = deviation ? Math.max(baseK, GLICKO_Q / precision) : baseK;
  const narrowed = deviation ? Math.round(Math.sqrt(1 / precision)) : 0;
  const after = Math.max(0, Math.round(state.rating + k * (score - expected)));
  const next = {
    ...state,
    rating: after,
    deviation: narrowed > SETTLED_DEVIATION ? narrowed : null,
    games: state.games + 1,
    wins: state.wins + (outcome === 'win' ? 1 : 0),
    losses: state.losses + (outcome === 'loss' ? 1 : 0),
    draws: state.draws + (outcome === 'draw' ? 1 : 0),
    levels: addToTally(state.levels, opponentLevel, outcome),
    declaredLevels: state.declared
      ? { ...state.declaredLevels, [state.declared.label]: addToTally(state.declaredLevels?.[state.declared.label], opponentLevel, outcome) }
      : (state.declaredLevels ?? {}),
    colors: color ? addToTally(state.colors, color, outcome) : (state.colors ?? {}),
    events: addToTally(state.events, eventId, outcome),
    usage: addUsage(state.usage, profile, outcome),
    history: [...state.history, {
      at,
      rating: after,
      opponentLevel,
      outcome,
      event: eventId,
      ...(opponentName ? { opponent: String(opponentName) } : {}),
      ...(stage ? { stage: String(stage) } : {}),
      ...(eventId !== 'free' && Number.isInteger(difficulty) ? { difficulty } : {}),
    }].slice(-MAX_HISTORY),
  };
  return { state: next, before: Math.round(state.rating), after, delta: after - Math.round(state.rating) };
}

/**
 * 自己申告できる段級位の選択肢(24級〜アマ七段)。同じ表示名のレベルが複数あるときは、真ん中のレベルを代表にする。
 * @returns {{ label: string, level: number }[]}
 */
export function declarableGrades() {
  const groups = new Map();
  for (const preset of CPU_STRENGTH_PRESETS) {
    if (preset.level === 0 || !/^(.+級|アマ.+段)程度$/.test(preset.label)) continue;
    groups.set(preset.label, [...(groups.get(preset.label) ?? []), preset.level]);
  }
  return [...groups].map(([label, levels]) => ({ label: label.replace(/程度$/, ''), level: levels[Math.floor((levels.length - 1) / 2)] }));
}

/**
 * 自己申告した段級位をレーティングに設定する。以降の対局は、申告ごとのCPUのレベル別成績にも記録する
 * (表示名と実際の棋力のずれを見るため)。対局数は変えない。
 * @param {ReturnType<typeof createRatingState>} state
 * @param {{ label: string, level: number, at?: number }} grade
 */
export function applyDeclaredGrade(state, { label, level, at = Date.now() }) {
  const rating = levelRating(level);
  return {
    ...state,
    rating,
    // 申告は目安なので、幅を広く持ち、そのあとの勝ち負けで大きく動かす。
    deviation: DECLARED_DEVIATION,
    declared: { label, level, at },
    history: [...state.history, { at, rating, opponentLevel: null, outcome: 'declare' }].slice(-MAX_HISTORY),
  };
}

/**
 * 棋力測定の結果をレーティングとして設定する。対局数は変えない。診断の幅(標準偏差、Lv)をレーティングの幅にし、
 * そのあとの対局で動きやすくする(外れても数局で戻る)。履歴にはoutcome: 'measure'で残す。
 * 診断には測る前の実績も入っている(skill-estimate.mjsのmeasurePrior)ので、実績を捨てて上書きするのではない。
 * @param {ReturnType<typeof createRatingState>} state
 * @param {{ rating: number, label?: string, spread?: number, at?: number }} measurement spread: 診断の幅(Lv)
 */
export function applyMeasuredRating(state, { rating, label = '', spread = 0, at = Date.now() }) {
  const value = Math.max(0, Math.round(rating));
  return {
    ...state,
    rating: value,
    deviation: Math.max(MIN_MEASURED_DEVIATION, Math.round((Number.isFinite(spread) ? spread : 0) * RATING_PER_LEVEL)),
    measured: { rating: value, label, at },
    history: [...state.history, { at, rating: value, opponentLevel: null, outcome: 'measure' }].slice(-MAX_HISTORY),
  };
}

const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);
const loadTally = (tally) => Object.fromEntries(Object.entries(tally ?? {}).map(([key, record]) => [
  key, { wins: count(record?.wins), losses: count(record?.losses), draws: count(record?.draws) },
]));

/**
 * 棋戦ごとの成績。棋戦を記録する前に保存した対局は、すべて自由対局だった(竜王戦は数えていなかった)ので、自由対局として読む。
 */
function loadEvents(parsed) {
  if (parsed.events && typeof parsed.events === 'object') {
    return loadTally(Object.fromEntries(Object.entries(parsed.events).filter(([id]) => RATED_EVENT_IDS.has(id))));
  }
  const tally = { wins: count(parsed.wins), losses: count(parsed.losses), draws: count(parsed.draws) };
  return tally.wins + tally.losses + tally.draws ? { free: tally } : {};
}

/** 成績の表のキーを付け替え、同じキーに重なったら足し合わせる。 */
function remapTally(tally, mapKey) {
  const next = {};
  for (const [key, record] of Object.entries(tally ?? {})) {
    const to = mapKey(key);
    const current = next[to] ?? { wins: 0, losses: 0, draws: 0 };
    next[to] = {
      wins: current.wins + count(record?.wins), losses: current.losses + count(record?.losses), draws: current.draws + count(record?.draws),
    };
  }
  return next;
}

const presetLabelAt = (presets, level) => gradeName(presets.find((preset) => preset.level === level)?.label ?? '');

/** 棋力測定の記録に残す段級位の名前(「10級程度」)。 @param {number} rating */
const measuredLabelOf = (rating) => CPU_STRENGTH_PRESETS.find((preset) => preset.level === recommendedLevel(rating))?.label ?? '';

/**
 * 今の表(2026-10-23の50段階)より前の保存を、今の表へ移す。レーティング・相手のLv・申告の名前を、同じ強さのところへ。
 * 印のない保存はv1(2026-10-21まで)、ladder: 2はv2(2026-10-22の41段階。15級から上は9つ上がり、Rは+540)。
 * v2で一度も対局・測定・申告をしていない人は、はじめの人と同じ24級(INITIAL_RATING)から。
 * 対局したことのある人には、1回だけ知らせる(ladderNotice。やこび姫が「段級位の物差しを作り直したよ」)。
 * @param {any} parsed 前の版の保存
 */
export function migrateRatingSnapshot(parsed) {
  if (parsed.ladder === LADDER_V3) return migrateFromV3(parsed);
  const fromV2 = parsed.ladder === LADDER_V2;
  const nameIndex = fromV2 ? ladderLevelIndexFromV2 : ladderLevelIndexFromOld;
  const oldRating = fromV2 ? ladderRatingFromV2 : ladderRatingFromOld;
  // v1・v2の保存は、v3と同じ番号へ移してから、同じ強さの今のLvへ移す(藤井聡太並みはもう今の番号)。
  const levelIndex = (/** @type {number} */ level) => {
    const index = nameIndex(level);
    return index >= CPU_STRENGTH_PRESETS.length - 1 ? index : evenLevelIndexFromV3(index);
  };
  const ratingOf = (/** @type {number} */ rating) => evenRatingFromV3(oldRating(rating));
  const labelOf = fromV2 ? (label) => String(label ?? '') : ladderLabelFromOld;
  const mapLevel = (key) => String(levelIndex(Number(key)));
  const before = Math.max(0, Math.round(parsed.rating));
  const played = count(parsed.games) > 0 || Boolean(parsed.measured) || Boolean(parsed.declared);
  const after = fromV2 && !played ? INITIAL_RATING : ratingOf(before);
  return {
    ...parsed,
    ladder: LADDER_VERSION,
    rating: after,
    levels: remapTally(parsed.levels, mapLevel),
    declaredLevels: Object.fromEntries(Object.entries(parsed.declaredLevels ?? {}).map(([label, tally]) => [
      labelOf(label), remapTally(tally, mapLevel),
    ])),
    declared: parsed.declared && typeof parsed.declared.label === 'string' && Number.isFinite(parsed.declared.level)
      ? { ...parsed.declared, label: labelOf(parsed.declared.label), level: nameIndex(parsed.declared.level) }
      : parsed.declared ?? null,
    measured: parsed.measured && Number.isFinite(parsed.measured.rating)
      ? { ...parsed.measured, rating: ratingOf(parsed.measured.rating), label: measuredLabelOf(ratingOf(parsed.measured.rating)) }
      : parsed.measured ?? null,
    history: Array.isArray(parsed.history) ? parsed.history.filter(Boolean).map((entry) => ({
      ...entry,
      ...(Number.isFinite(entry.rating) ? { rating: ratingOf(entry.rating) } : {}),
      ...(Number.isFinite(entry.opponentLevel) ? { opponentLevel: levelIndex(entry.opponentLevel) } : {}),
    })) : [],
    ladderNotice: played ? {
      beforeRating: before,
      afterRating: after,
      beforeLabel: fromV2 ? v2Label(before) : ladderOldLabel(before),
      afterLabel: presetLabelAt(CPU_STRENGTH_PRESETS, recommendedLevel(after)),
    } : null,
  };
}

/**
 * v3(2026-10-23〜12-27)の保存を、今の表へ。1Lvの差をそろえるために同じ番号のCPUの強さが変わったので、レーティングと相手のLvを
 * 同じ強さのところへ移す(同じ強さの相手をおすすめし続けるため)。申告した段級位は、名前のとおりのLvのまま。
 * 段級位の名前が変わって見えるので、対局したことのある人には1回だけ知らせる(G:8 難易度を黙って変えない)。
 * @param {any} parsed
 */
function migrateFromV3(parsed) {
  const mapLevel = (/** @type {string} */ key) => String(evenLevelIndexFromV3(Number(key)));
  const nameOf = (/** @type {number} */ rating) => presetLabelAt(CPU_STRENGTH_PRESETS, recommendedLevel(rating));
  const before = Math.max(0, Math.round(parsed.rating));
  const after = evenRatingFromV3(before);
  const played = count(parsed.games) > 0 || Boolean(parsed.measured) || Boolean(parsed.declared);
  // まだ見ていない前の知らせがあれば、そのときの名前から今の名前へ、まとめて知らせる。
  const waiting = parsed.ladderNotice;
  return {
    ...parsed,
    ladder: LADDER_VERSION,
    rating: after,
    levels: remapTally(parsed.levels, mapLevel),
    declaredLevels: Object.fromEntries(Object.entries(parsed.declaredLevels ?? {}).map(([label, tally]) => [label, remapTally(tally, mapLevel)])),
    declared: Number.isFinite(parsed.declared?.level)
      ? { ...parsed.declared, level: ladderLevelIndexFromV3(parsed.declared.level) } : parsed.declared ?? null,
    measured: Number.isFinite(parsed.measured?.rating)
      ? { ...parsed.measured, rating: evenRatingFromV3(parsed.measured.rating), label: measuredLabelOf(evenRatingFromV3(parsed.measured.rating)) }
      : parsed.measured ?? null,
    history: Array.isArray(parsed.history) ? parsed.history.filter(Boolean).map((/** @type {any} */ entry) => ({
      ...entry,
      ...(Number.isFinite(entry.rating) ? { rating: evenRatingFromV3(entry.rating) } : {}),
      ...(Number.isFinite(entry.opponentLevel) ? { opponentLevel: evenLevelIndexFromV3(entry.opponentLevel) } : {}),
    })) : [],
    ladderNotice: played && (after !== before || waiting) ? {
      beforeRating: waiting?.beforeRating ?? before,
      afterRating: after,
      beforeLabel: waiting?.beforeLabel ?? nameOf(before),
      afterLabel: nameOf(after),
    } : null,
  };
}

/** v2の表(R=60×Lv−30、Lv1〜40)での段級位の名前。v2の名前は、今の表の9つ上のLvと同じ。 */
function v2Label(rating) {
  const level = Math.min(40, Math.max(1, Math.round((rating + 30) / 60)));
  return presetLabelAt(CPU_STRENGTH_PRESETS, ladderLevelIndexFromV2(level));
}

/** v1の表(R=Lv×80)での段級位の名前(知らせに「前は十二級」と出す)。 */
function ladderOldLabel(rating) {
  const level = Math.min(40, Math.max(0, Math.round(rating / 80)));
  return OLD_LABELS[level] ?? '';
}

/** v1の表の段級位の名前(Lv0〜40)。知らせの「前は」にだけ使う。 */
const OLD_LABELS = Object.freeze([
  '駒の動きを覚えたて', '二十六級', '二十五級', '二十四級', '二十三級', '二十二級', '二十一級', '二十級', '十九級', '十八級', '十七級',
  '十六級', '十五級', '十四級', '十三級', '十二級', '十一級', '十級', '九級', '八級', '七級', '六級', '五級', '五級', '四級', '四級',
  '三級', '三級', '二級', '二級', '一級', '一級', 'アマ初段', 'アマ二段', 'アマ三段', 'アマ四段', 'アマ五段', 'アマ六段', 'アマ七段',
  'プロ級', '藤井聡太並み',
]);

export function loadRatingState(storage) {
  try {
    const stored = JSON.parse(storage?.getItem(RATING_STORAGE_KEY) ?? 'null');
    if (!stored || !Number.isFinite(stored.rating)) return createRatingState();
    const parsed = stored.ladder === LADDER_VERSION ? stored : migrateRatingSnapshot(stored);
    const notice = parsed.ladderNotice;
    return {
      ladder: LADDER_VERSION,
      ladderNotice: notice && Number.isFinite(notice.beforeRating) && Number.isFinite(notice.afterRating)
        ? {
          beforeRating: Math.round(notice.beforeRating), afterRating: Math.round(notice.afterRating),
          beforeLabel: String(notice.beforeLabel ?? ''), afterLabel: String(notice.afterLabel ?? ''),
        }
        : null,
      rating: Math.max(0, Math.round(parsed.rating)),
      games: count(parsed.games),
      wins: count(parsed.wins),
      losses: count(parsed.losses),
      draws: count(parsed.draws),
      measured: parsed.measured && Number.isFinite(parsed.measured.rating)
        ? { rating: Math.round(parsed.measured.rating), label: String(parsed.measured.label ?? ''), at: Number(parsed.measured.at) || 0 }
        : null,
      declared: parsed.declared && typeof parsed.declared.label === 'string' && Number.isFinite(parsed.declared.level)
        ? { label: parsed.declared.label, level: parsed.declared.level, at: Number(parsed.declared.at) || 0 }
        : null,
      declaredLevels: Object.fromEntries(Object.entries(parsed.declaredLevels ?? {}).map(([label, tally]) => [label, loadTally(tally)])),
      levels: loadTally(parsed.levels),
      colors: loadTally(parsed.colors),
      events: loadEvents(parsed),
      usage: Object.fromEntries(
        USAGE_CATEGORIES.filter((category) => parsed.usage?.[category]).map((category) => [category, loadTally(parsed.usage[category])]),
      ),
      history: Array.isArray(parsed.history)
        ? parsed.history.filter((entry) => entry && Number.isFinite(entry.rating)).slice(-MAX_HISTORY)
        : [],
      deviation: Number.isFinite(parsed.deviation) && parsed.deviation > SETTLED_DEVIATION
        ? Math.min(DECLARED_DEVIATION, Math.round(parsed.deviation)) : null,
    };
  } catch {
    return createRatingState();
  }
}

/** 段級位の作り直しの知らせを見た。 */
export function dismissLadderNotice(state) {
  return { ...state, ladderNotice: null };
}

export function saveRatingState(storage, state) {
  try {
    storage?.setItem(RATING_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
