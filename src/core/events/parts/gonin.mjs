import { GONIN_RIVAL_WORDS, GONIN_TEXT, GONIN_TITLE } from '../../../data/gonin-lines.mjs';
import { activeGonin, recordGonin, retuneGonin } from '../gonin/gonin-run.mjs';
import { cloneState } from './shared.mjs';

/** 五人抜き(docs/design/gonin-nuki-design.md)。終盤だけの5連戦。画面はホームのシート。 @type {import('./shared.mjs').TournamentPart} */
export const goninPart = Object.freeze({
  id: 'gonin',
  back: `${GONIN_TITLE}へ戻る`,
  // 途中の局面から始めるので、公式戦ではない(観戦記と恩返しを付けない)。
  practice: () => true,
  season: (state) => state?.run ?? null,
  holder: activeGonin,
  record(state, outcome) {
    if (outcome === 'draw') {
      // 同じ局面から、同じ側で指し直す。使った札はそのまま(選び直せない)。
      const next = cloneState(state);
      next.run.pending.locked = true;
      return { state: next, replay: true };
    }
    const next = recordGonin(state, outcome);
    const { result, wins, best } = next.run;
    /** @type {import('./shared.mjs').EventMilestone | null} */
    const milestone = result?.cleared
      ? { kind: 'gonin', weight: next.clears === 1 ? 'big' : 'mid', seal: '抜', title: GONIN_TEXT.cleared, sub: `${GONIN_RIVAL_WORDS.boss.name}に勝利`, line: '' } : null;
    const line = result?.cleared ? GONIN_TEXT[result.clean ? 'clean' : 'clearedSub'] : outcome === 'win' ? `${GONIN_TEXT.count(wins)}！` : wins ? GONIN_TEXT.count(wins) : GONIN_TEXT.first;
    return { state: next, milestone, line: outcome === 'loss' && best ? `${line}。${GONIN_TEXT.best}` : line, awards: [] };
  },
  ending: (_view, state) => (state?.run?.phase === 'card'
    ? { back: '札を選ぶ', done: false, doneText: '', next: '' } : { back: `${GONIN_TITLE}へ戻る`, done: true, doneText: '', next: '' }),
  retune: retuneGonin,
  withdraw: (state) => (state ? { ...cloneState(state), run: null } : state),
});
