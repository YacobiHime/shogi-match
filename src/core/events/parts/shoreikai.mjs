import { rankLabel, recordShoreikaiGame, retuneShoreikaiWorld, withdrawShoreikaiRun } from '../shoreikai.mjs';
import { eventStamp } from '../shoreikai-speech.mjs';
import { shoreikaiAward } from '../season-award.mjs';
import { flipColor, goodStamp, winCount } from './shared.mjs';

const DONE_TEXT = { pro: '四段昇段！ プロ棋士になりました！', failed: '入会試験は不合格でした。すぐに受け直せます。', retired: '奨励会を退会しました。' };

/** 奨励会(docs/design/shoreikai-design.md)。保存は経歴(runが挑戦)。 @type {import('./shared.mjs').TournamentPart} */
export const shoreikaiPart = Object.freeze({
  id: 'shoreikai',
  back: '奨励会へ戻る',
  season: (state) => state?.run ?? null,
  holder: (state) => state?.run ?? null,
  record(state, outcome, { playerName, userLevel } = {}) {
    const run = state.run;
    if (outcome === 'draw') return { state: { ...state, run: { ...run, pending: flipColor(run.pending) } }, replay: true };
    const next = recordShoreikaiGame(run, outcome, { userLevel });
    const wins = winCount(next.games);
    return {
      state: { ...state, run: next },
      milestone: goodStamp('shoreikai', outcome, eventStamp(next.events)),
      // 四段になったら免状を賞状帳に足す。
      awards: next.phase === 'pro' ? [shoreikaiAward({
        id: next.id, kishiNumber: next.kishiNumber, entryRank: rankLabel(next.entryRank),
        wins, losses: next.games.length - wins, mentor: next.mentor ? `${next.mentor.name}${next.mentor.dan}` : '',
      }, { playerName })] : [],
    };
  },
  ending: (view) => ({ done: Boolean(DONE_TEXT[view?.phase]), doneText: DONE_TEXT[view?.phase] ?? DONE_TEXT.retired, next: view?.pending?.label ?? '' }),
  retune: (state, change) => (state?.run ? { ...state, run: retuneShoreikaiWorld(state.run, change) } : state),
  withdraw: (state) => withdrawShoreikaiRun(state),
});
