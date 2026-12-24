import { TODAY_EVENTS, eventOf } from '../today/today-events.mjs';
import { describeToday, nextTodaySeason, recordTodayGame, retuneToday } from '../today/today-match.mjs';
import { dayTextLong, effectiveDay } from '../today/today-schedule.mjs';
import { todayMilestone } from '../today/today-words.mjs';
import { todayAward } from '../season-award.mjs';
import { cloneState, flipColor } from './shared.mjs';

/** 終わった期・まだ始めていないときはnull。 @param {any} state */
const activeRun = (state) => (state?.run && state.run.phase !== 'done' ? state.run : null);

/** 次の期の案内。期が終わるごとに、別の棋戦になる(11-2)。 @param {any} state @param {string} when */
function nextText(state, when) {
  const { event, mode } = nextTodaySeason(state);
  const { name } = TODAY_EVENTS[event];
  return mode === 'defense' ? `1週休んで、${when}から${name}の防衛戦です。` : `次は${name}。${when}から始まります。`;
}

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
    return { state: next, milestone: todayMilestone(step, next.last), line: next.last.closing?.text ?? '', awards: award ? [award] : [], crowned: step === 'crown' };
  },
  ending(_view, state) {
    const done = state?.run?.phase === 'done';
    const { outcome } = state?.run?.result ?? {};
    const pending = describeToday(state)?.pending;
    const when = state?.schedule ? dayTextLong(state.schedule.date) : '';
    const { name, title } = eventOf(state?.run);
    const result = outcome === 'champion' ? `${title}になりました！` : outcome === 'defense' ? `${title}を防衛しました！` : `今期の${name}はここまで。`;
    return {
      done,
      doneText: done ? `${result} ${nextText(state, when)}` : '',
      next: pending ? `${when} ${pending.label}` : '',
      // 順位戦の最終局のあとの、最後の表。
      table: state?.last?.closing?.rows ?? null,
    };
  },
  retune: retuneToday,
  withdraw: (state) => (state ? { ...cloneState(state), run: null } : state),
});
