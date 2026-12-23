import { describe, expect, it } from 'vitest';
import {
  addDays, advanceSchedule, changeWeekday, createSchedule, dayTextLong, daysBetween, deadlineOf, effectiveDay, firstWeekday, localDay, restartSchedule,
  scheduleState, upcomingDays, weekdayOf,
} from './today-schedule.mjs';

const SAT = 6;
/** 12月26日(土)が対局の日、次は1月2日(土)。 */
const weekly = createSchedule({ weekday: SAT, today: '2026-12-22' });

describe('今日の対局の日程', () => {
  it('曜日と日数を数える(月と年をまたいでも)', () => {
    expect(weekdayOf('2026-12-26')).toBe(SAT);
    expect(weekdayOf('1970-01-01')).toBe(4);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-26', '2027-01-02')).toBe(7);
    expect(firstWeekday(SAT, '2026-12-26')).toBe('2026-12-26');
    expect(firstWeekday(SAT, '2026-12-27')).toBe('2027-01-02');
    expect(dayTextLong('2027-01-02')).toBe('1月2日（土）');
    expect(localDay(new Date(2026, 11, 26, 23, 59))).toBe('2026-12-26');
  });

  it('対局の前: 4日以上前はふだん、3日前から予告、当日は対局の日', () => {
    expect(weekly).toMatchObject({ date: '2026-12-26', following: '2027-01-02' });
    expect(scheduleState(weekly, '2026-12-22')).toEqual({ kind: 'far', days: 4 });
    expect(scheduleState(weekly, '2026-12-23')).toEqual({ kind: 'soon', days: 3 });
    expect(scheduleState(weekly, '2026-12-25')).toEqual({ kind: 'soon', days: 1 });
    expect(scheduleState(weekly, '2026-12-26')).toEqual({ kind: 'day', days: 0 });
  });

  it('延期: 次の対局の前日まで指せる。土曜が次なら、水曜は「あと2日」、木曜は「あと1日」、金曜は「今日まで」', () => {
    expect(deadlineOf(weekly)).toBe('2027-01-01');
    expect(scheduleState(weekly, '2026-12-27')).toEqual({ kind: 'late', days: 5 });
    expect(scheduleState(weekly, '2026-12-30')).toEqual({ kind: 'late', days: 2 });
    expect(scheduleState(weekly, '2026-12-31')).toEqual({ kind: 'late', days: 1 });
    expect(scheduleState(weekly, '2027-01-01')).toEqual({ kind: 'last', days: 0 });
    expect(scheduleState(weekly, '2027-01-02')).toEqual({ kind: 'over', days: 0 });
  });

  it('1局目を別の曜日の今日に指したら、2局目は4日以上あとの最初の対局の曜日', () => {
    const wednesday = createSchedule({ weekday: SAT, today: '2026-12-23', startNow: true });
    expect(wednesday).toMatchObject({ date: '2026-12-23', following: '2027-01-02' });
    const tuesday = createSchedule({ weekday: SAT, today: '2026-12-22', startNow: true });
    expect(tuesday.following).toBe('2026-12-26');
  });

  it('指したら次の対局の日へ進む。延期して指しても、次の対局の日はずれない', () => {
    expect(advanceSchedule(weekly, { day: '2026-12-26' })).toMatchObject({ date: '2027-01-02', following: '2027-01-09' });
    expect(advanceSchedule(weekly, { day: '2027-01-01' })).toMatchObject({ date: '2027-01-02' });
    // 期限の日の夜に始めて日付をまたいだら、その日には次の対局を置かない。
    expect(advanceSchedule(weekly, { day: '2027-01-02' })).toMatchObject({ date: '2027-01-09' });
    // 竜王になった次の週は休み。
    expect(advanceSchedule(weekly, { day: '2026-12-26', skip: 1 })).toMatchObject({ date: '2027-01-09', following: '2027-01-16' });
  });

  it('日付を戻しても、最後に見た日付のままにする', () => {
    const seen = { ...weekly, lastSeen: '2026-12-26' };
    expect(effectiveDay(seen, '2026-12-01')).toBe('2026-12-26');
    expect(scheduleState(seen, '2026-12-01').kind).toBe('day');
  });

  it('長く休んだあとは、開いた日から引き直す', () => {
    expect(restartSchedule(weekly, '2027-03-01')).toMatchObject({ date: '2027-03-06', following: '2027-03-13', lastSeen: '2027-03-01' });
    expect(restartSchedule(weekly, '2027-03-06').date).toBe('2027-03-06');
  });

  it('曜日の変更: 前の対局から4日空け、延期中の対局の期限を過ぎたことにしない', () => {
    // 1月2日の対局の前に、水曜へ。前の対局(12月26日)から4日あとの12月30日。
    const next = advanceSchedule(weekly, { day: '2026-12-26' });
    expect(changeWeekday(next, { weekday: 3, today: '2026-12-27', previous: '2026-12-26', playedOn: '2026-12-26' })).toMatchObject({ weekday: 3, date: '2026-12-30', following: '2027-01-06' });
    // 指した日と同じ日には動かさない。
    expect(changeWeekday(next, { weekday: 5, today: '2027-01-01', previous: '2026-12-26', playedOn: '2027-01-01' }).date).toBe('2027-01-08');
    // 延期中(12月30日の水曜)に水曜へ変えても、今日のうちは指せる。
    const late = changeWeekday(weekly, { weekday: 3, today: '2026-12-30' });
    expect(late).toMatchObject({ date: '2026-12-26', following: '2027-01-06' });
    expect(scheduleState(late, '2026-12-30').kind).toBe('late');
    expect(changeWeekday(weekly, { weekday: SAT, today: '2026-12-30' })).toBe(weekly);
  });

  it('これからの対局の日を並べる', () => {
    expect(upcomingDays(weekly, 4)).toEqual(['2026-12-26', '2027-01-02', '2027-01-09', '2027-01-16']);
  });
});
