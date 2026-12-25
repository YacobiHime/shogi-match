// 今週のお祭りの、週と決まり(docs/design/weekly-festival-design.mdの2〜4章)。画面と保存に依存しない。
// 週は端末の日付だけから決まる。日付を戻しても、その週の決まりに戻るだけ。

import { addDays, daysBetween, weekdayOf } from '../today/today-schedule.mjs';

/** 0番の週の月曜。 */
export const WEEKLY_ORIGIN = '2026-12-21';

/**
 * 相手の3つの段。groupsは名簿のどの組から選ぶか、offsetはおすすめの強さとのLvの差。
 * @typedef {'soft' | 'even' | 'hard'} WeeklySlot
 */
export const WEEKLY_SLOTS = Object.freeze([
  Object.freeze({ id: /** @type {WeeklySlot} */ ('soft'), label: 'ひかえめ', groups: Object.freeze([5, 6]), offset: -3 }),
  Object.freeze({ id: /** @type {WeeklySlot} */ ('even'), label: 'いつもの', groups: Object.freeze([3, 4]), offset: 0 }),
  Object.freeze({ id: /** @type {WeeklySlot} */ ('hard'), label: '手ごわい', groups: Object.freeze([1, 2]), offset: 3 }),
]);

/**
 * 決まり。並びは隣の週で変わる所が違うようにする(D:4-4)。足すときは、公開済みの週より後ろなら間に入れてよい
 * (判子と記録は番号でなく決まりのidで残す。公開済みの週より前に入れると、その週の決まりが変わる)。
 * partyは相手に選ばない党。stylesは相手の戦法(OPPONENT_STYLESのid。目録にない組はそのまま書く)、handicapsは上手が落とす駒、timeは持ち時間の決まり(TIME_RULES)、
 * startは始まりの局面の作り方、noHelpは閃きと待ったを使わない週、
 * sightは相手の次に指したい手を毎手見せる週(10章)。extraはLvの足し引き(4章)。
 * @typedef {{ id: string, label: string, strategy: string, castle: string, rook: 'static' | 'ranging' }} WeeklyStyle
 * @typedef {{
 *   id: string, name: string, seal: string, party?: 'static' | 'ranging', styles?: Readonly<Record<WeeklySlot, string | WeeklyStyle>>,
 *   handicaps?: Readonly<Record<WeeklySlot, string>>, time?: string, start?: 'endgame' | 'anaguma', noHelp?: boolean, sight?: boolean,
 *   extra?: Readonly<Record<WeeklySlot, number>>,
 * }} WeeklyRule
 */
/** 中飛車の3人。真ん中から素直に攻めてくる形から、角道を開けた形へ。 @type {Readonly<Record<WeeklySlot, WeeklyStyle>>} */
const NAKABISHA = Object.freeze({
  soft: { id: 'nakabisha', label: '原始中飛車', strategy: 'nakabisha', castle: 'half-mino', rook: 'ranging' },
  even: { id: 'gokigen', label: 'ゴキゲン中飛車（片美濃）', strategy: 'gokigen', castle: 'half-mino', rook: 'ranging' },
  hard: { id: 'gokigen', label: 'ゴキゲン中飛車（エルモ）', strategy: 'gokigen', castle: 'furibisha-elmo', rook: 'ranging' },
});
/** @type {readonly WeeklyRule[]} */
export const WEEKLY_RULES = Object.freeze([
  { id: 'shiken', name: '四間飛車の週', seal: '四', party: 'static', styles: { soft: 'shiken-mino', even: 'shiken-silver-crown', hard: 'shiken-anaguma' } },
  { id: 'quick', name: '早指しの週', seal: '早', time: 'fischer' },
  { id: 'sight', name: '狙いが見える週', seal: '狙', sight: true, extra: { soft: 1, even: 1, hard: 1 } },
  { id: 'handicap', name: '駒落ちの週', seal: '駒', handicaps: { soft: '2pieces', even: 'rook', hard: 'bishop' }, extra: { soft: 5, even: 2, hard: 1 } },
  { id: 'attack', name: '速攻の週', seal: '攻', party: 'ranging', styles: { soft: 'bougin', even: 'hayaguri', hard: 'right-shiken' } },
  { id: 'endgame', name: '終盤戦の週', seal: '終', start: 'endgame', extra: { soft: 0, even: 0, hard: -3 } },
  { id: 'nakabisha', name: '中飛車の週', seal: '中', party: 'static', styles: NAKABISHA },
  { id: 'nohelp', name: '待ったなしの週', seal: '待', noHelp: true },
  { id: 'anaguma', name: '穴熊くずしの週', seal: '穴', start: 'anaguma', extra: { soft: 1, even: 0, hard: -1 } },
]);

/** @param {string} id @returns {WeeklyRule | null} */
export const weeklyRule = (id) => WEEKLY_RULES.find((rule) => rule.id === id) ?? null;
/** @param {string} id */
export const weeklySlot = (id) => WEEKLY_SLOTS.find((slot) => slot.id === id) ?? WEEKLY_SLOTS[1];

/** その日の週の月曜。 @param {string} day */
export const mondayOf = (day) => addDays(day, -((weekdayOf(day) + 6) % 7));
/** 週の番号(0番の週より前は負の数)。 @param {string} day */
export const weekNumber = (day) => Math.round(daysBetween(WEEKLY_ORIGIN, mondayOf(day)) / 7);
/** 週の番号の決まり。 @param {number} no @returns {WeeklyRule} */
export const ruleOfWeek = (no) => WEEKLY_RULES[((no % WEEKLY_RULES.length) + WEEKLY_RULES.length) % WEEKLY_RULES.length];

/**
 * その日の週。
 * @param {string} day
 * @returns {{ no: number, rule: WeeklyRule, from: string, to: string }}
 */
export function weekOf(day) {
  const from = mondayOf(day);
  const no = weekNumber(day);
  return { no, rule: ruleOfWeek(no), from, to: addDays(from, 6) };
}

/**
 * これから来る順の決まり。先頭は今週。
 * @param {string} day
 * @returns {{ no: number, rule: WeeklyRule, from: string }[]}
 */
export function weeklyCalendar(day) {
  const { no, from } = weekOf(day);
  return WEEKLY_RULES.map((_, index) => ({ no: no + index, rule: ruleOfWeek(no + index), from: addDays(from, index * 7) }));
}

/** 相手のLv。baseは、その人のおすすめの強さ。 @param {WeeklyRule} rule @param {WeeklySlot} slot @param {number} base @param {number} max */
export const weeklyLevel = (rule, slot, base, max) => Math.min(max, Math.max(0, Math.round(base + weeklySlot(slot).offset + (rule.extra?.[slot] ?? 0))));
