// 今日の対局(docs/design/today-match-design.md)の日程。現実の日付から、ホームに出す札の状態を決める。
// 日付はその端末の時計での「YYYY-MM-DD」の文字で持ち、日数だけを数える(時刻は見ない)。画面と保存に依存しない。

export { localDay } from '../../progress/play-streak.mjs';

/** 週の1日目(日曜)からの曜日の字。 */
export const WEEKDAYS = Object.freeze(['日', '月', '火', '水', '木', '金', '土']);
/** 予告を大きく出し始める日数(対局の3日前から)。 */
export const NOTICE_DAYS = 3;
/** 次の対局までに空ける最低の日数(1局目を別の曜日に指したときと、曜日を変えたとき)。 */
export const MIN_GAP_DAYS = 4;
const DAY_MS = 86400000;

/** 日付の文字か。 @param {unknown} day @returns {day is string} */
export const isDay = (day) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(`${day}T00:00:00Z`));
const toNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
const fromNumber = (value) => new Date(value * DAY_MS).toISOString().slice(0, 10);

/** @param {string} day @param {number} days */
export const addDays = (day, days) => fromNumber(toNumber(day) + days);
/** fromからtoまでの日数(同じ日は0)。 @param {string} from @param {string} to */
export const daysBetween = (from, to) => toNumber(to) - toNumber(from);
/** 遅いほうの日。 @param {string} first @param {...(string | null | undefined)} rest */
export const laterDay = (first, ...rest) => rest.reduce((late, day) => (day && day > /** @type {string} */ (late) ? day : late), first) ?? first;
/** 曜日(0が日曜)。 @param {string} day */
export const weekdayOf = (day) => ((toNumber(day) + 4) % 7 + 7) % 7;
/** その日か、その日よりあとの最初の曜日の日。 @param {number} weekday @param {string} from */
export const firstWeekday = (weekday, from) => addDays(from, (weekday - weekdayOf(from) + 7) % 7);

/** 「1月2日」。 @param {string} day */
export const dayText = (day) => `${Number(day.slice(5, 7))}月${Number(day.slice(8, 10))}日`;
/** 「1月2日（土）」。 @param {string} day */
export const dayTextLong = (day) => `${dayText(day)}（${WEEKDAYS[weekdayOf(day)]}）`;

/**
 * 日程。dateはいまの対局の日、followingはその次の対局の日(いまの対局は、その前日まで指せる)。
 * pausedは「しばらく休む」、lastSeenは最後に見た日付(日付を戻しても、これより前の日とはみなさない)。
 * @typedef {{ weekday: number, date: string, following: string, paused: boolean, lastSeen: string }} TodaySchedule
 */

/**
 * はじめの日程。曜日が今日でなくても、startNowなら1局目を今日指せる。
 * @param {{ weekday: number, today: string, startNow?: boolean }} options
 * @returns {TodaySchedule}
 */
export function createSchedule({ weekday, today, startNow = false }) {
  const date = startNow ? today : firstWeekday(weekday, today);
  return { weekday, date, following: firstWeekday(weekday, addDays(date, MIN_GAP_DAYS)), paused: false, lastSeen: today };
}

/** 時計の日付。戻されていたら、最後に見た日付のままにする。 @param {TodaySchedule} schedule @param {string} today */
export const effectiveDay = (schedule, today) => laterDay(schedule.lastSeen, today);

/** いまの対局を指せる最後の日(次の対局の前日)。 @param {TodaySchedule} schedule */
export const deadlineOf = (schedule) => addDays(schedule.following, -1);

/**
 * いまの対局が終わったあとの日程。指した日と同じ日には次の対局を置かない。skipは、間に空ける対局の日の数(竜王になった次の週は1週休み)。
 * @param {TodaySchedule} schedule
 * @param {{ day: string, skip?: number }} options dayは対局が終わった日
 * @returns {TodaySchedule}
 */
export function advanceSchedule(schedule, { day, skip = 0 }) {
  const { weekday } = schedule;
  let date = schedule.following > day ? schedule.following : firstWeekday(weekday, addDays(day, 1));
  for (let index = 0; index < skip; index += 1) date = firstWeekday(weekday, addDays(date, MIN_GAP_DAYS));
  return { ...schedule, date, following: firstWeekday(weekday, addDays(date, MIN_GAP_DAYS)) };
}

/**
 * 長く休んだあとに開いた日から、日程を引き直す(分身が1局だけ指したあと)。その日が対局の曜日なら、その日が次の対局の日。
 * @param {TodaySchedule} schedule @param {string} today @returns {TodaySchedule}
 */
export function restartSchedule(schedule, today) {
  const date = firstWeekday(schedule.weekday, today);
  return { ...schedule, date, following: firstWeekday(schedule.weekday, addDays(date, MIN_GAP_DAYS)), paused: false, lastSeen: today };
}

/**
 * 曜日を変える。まだ来ていない対局は新しい曜日へ動かし、対局の日を過ぎた(延期中の)対局は次の対局の日だけを動かす。
 * どちらも、前の対局から4日以上空ける。指した日と同じ日には動かさない。
 * @param {TodaySchedule} schedule
 * @param {{ weekday: number, today: string, previous?: string | null, playedOn?: string | null }} options
 *   previousは前の対局の日(日程の上の日)、playedOnは最後に指した日
 * @returns {TodaySchedule}
 */
export function changeWeekday(schedule, { weekday, today, previous = null, playedOn = null }) {
  if (weekday === schedule.weekday) return schedule;
  const day = effectiveDay(schedule, today);
  if (day >= schedule.date) {
    return { ...schedule, weekday, following: firstWeekday(weekday, laterDay(addDays(schedule.date, MIN_GAP_DAYS), addDays(day, 1))) };
  }
  const date = firstWeekday(weekday, laterDay(day, previous ? addDays(previous, MIN_GAP_DAYS) : null, playedOn ? addDays(playedOn, 1) : null));
  return { ...schedule, weekday, date, following: firstWeekday(weekday, addDays(date, MIN_GAP_DAYS)) };
}

/**
 * その日の、いまの対局の状態。
 * - far: 4日以上先(daysは対局までの日数) / soon: 3日前から前日(daysは対局までの日数) / day: 対局の日
 * - late: 延期中(daysは指せる残りの日数。今日を入れない) / last: 延期できる最後の日 / over: 期限を過ぎた
 * @param {TodaySchedule} schedule @param {string} today
 * @returns {{ kind: 'far' | 'soon' | 'day' | 'late' | 'last' | 'over', days: number }}
 */
export function scheduleState(schedule, today) {
  const day = effectiveDay(schedule, today);
  const until = daysBetween(day, schedule.date);
  if (until > NOTICE_DAYS) return { kind: 'far', days: until };
  if (until > 0) return { kind: 'soon', days: until };
  if (until === 0) return { kind: 'day', days: 0 };
  const left = daysBetween(day, deadlineOf(schedule));
  if (left < 0) return { kind: 'over', days: 0 };
  return left > 0 ? { kind: 'late', days: left } : { kind: 'last', days: 0 };
}

/** これからの対局の日(いまの対局から順に)。 @param {TodaySchedule} schedule @param {number} count */
export function upcomingDays(schedule, count) {
  const days = [schedule.date, schedule.following];
  while (days.length < count) days.push(firstWeekday(schedule.weekday, addDays(/** @type {string} */ (days.at(-1)), MIN_GAP_DAYS)));
  return days.slice(0, count);
}
