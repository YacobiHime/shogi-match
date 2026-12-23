import { describeToday, recordTodayGame, retuneToday } from '../today/today-match.mjs';
import { dayTextLong, effectiveDay } from '../today/today-schedule.mjs';
import { todayMilestone } from '../today/today-words.mjs';
import { todayAward } from '../season-award.mjs';
import { cloneState, flipColor } from './shared.mjs';

/** 終わった期・まだ始めていないときはnull。 @param {any} state */
const activeRun = (state) => (state?.run && state.run.phase !== 'done' ? state.run : null);

/** 今日の対局(docs/design/today-match-design.md)。保存は日程と経歴(runが期)。画面はホームなので、終わったらホームへ戻る。 @type {import('./shared.mjs').TournamentPart} */
export const todayPart = Object.freeze({
  id: 'today',
  back: 'ホームへ戻る',
  season: (state) => state?.run ?? null,
  holder: activeRun,
  record(state, outcome, { playerName, today } = {}) {
    // 千日手は、同じ日のうちに先後を入れ替えて指し直す。
    if (outcome === 'draw') return { state: { ...cloneState(state), run: { ...cloneState(state.run), pending: flipColor(state.run.pending) } }, replay: true };
    const day = today ? effectiveDay(state.schedule, today) : state.schedule.lastSeen;
    const { state: next, step } = recordTodayGame(state, outcome, { day });
    const award = todayAward(next, step, { playerName });
    return { state: next, milestone: todayMilestone(step), awards: award ? [award] : [], crowned: step === 'crown' };
  },
  ending(_view, state) {
    const done = state?.run?.phase === 'done';
    const { outcome } = state?.run?.result ?? {};
    const pending = describeToday(state)?.pending;
    const when = state?.schedule ? dayTextLong(state.schedule.date) : '';
    return {
      done,
      doneText: outcome === 'champion' ? `竜王になりました！ 1週休んで、${when}から防衛戦です。` : outcome === 'defense' ? `竜王を防衛しました！ 次の防衛戦は、${when}からです。` : `今期の竜王戦はここまで。次の期は、${when}から始まります。`,
      next: pending ? `${when} ${pending.label}` : '',
    };
  },
  retune: retuneToday,
  withdraw: (state) => (state ? { ...cloneState(state), run: null } : state),
});
