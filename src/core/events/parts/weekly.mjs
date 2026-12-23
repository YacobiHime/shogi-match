import { WEEKLY_TEXT } from '../../../data/weekly-lines.mjs';
import { recordWeekly, retuneWeekly, weeklyStamps } from '../weekly/weekly-match.mjs';
import { WEEKLY_RULES, weeklyRule } from '../weekly/weekly-rules.mjs';
import { cloneState, flipColor } from './shared.mjs';

/** 終わった対局・まだ始めていないときはnull。 @param {any} state */
const activeRun = (state) => (state?.run && state.run.phase !== 'done' ? state.run : null);

/** 今週のお祭り(docs/design/weekly-festival-design.md)。1局で終わる。画面はホームのシート。 @type {import('./shared.mjs').TournamentPart} */
export const weeklyPart = Object.freeze({
  id: 'weekly',
  back: 'お祭りへ戻る',
  // お祭りの対局は公式戦ではないので、観戦記と恩返しを付けない(6章の6)。
  practice: () => true,
  season: (state) => state?.run ?? null,
  holder: activeRun,
  record(state, outcome) {
    if (outcome === 'draw') {
      // 駒落ちと、局面から始める週は、同じ形で指し直す。
      const { pending } = state.run;
      return { state: { ...cloneState(state), run: { ...cloneState(state.run), pending: pending.handicap || pending.start ? cloneState(pending) : flipColor(cloneState(pending)) } }, replay: true };
    }
    const { state: next, step } = recordWeekly(state, outcome);
    const rule = weeklyRule(next.run.rule) ?? WEEKLY_RULES[0];
    const { count, all } = weeklyStamps(next);
    const before = weeklyStamps(state).count;
    /** @type {import('./shared.mjs').EventMilestone | null} */
    const milestone = step ? { kind: 'weekly', weight: step === 'gold' ? 'big' : 'mid', seal: rule.seal, title: WEEKLY_TEXT[step === 'gold' ? 'gold' : 'first'], sub: rule.name, line: '' } : null;
    const line = !step ? '' : count > before ? WEEKLY_TEXT.got(rule.name, count, all) : WEEKLY_TEXT.gotGold(rule.name);
    return { state: next, milestone, line: count === all && before < all ? WEEKLY_TEXT.title : line, awards: [] };
  },
  ending: () => ({ back: 'お祭りへ戻る', done: true, doneText: '', next: '' }),
  retune: retuneWeekly,
  withdraw: (state) => (state ? { ...cloneState(state), run: null } : state),
});
