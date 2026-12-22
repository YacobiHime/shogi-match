import { A2, TOP, classLabel, closeKenshukaiRun, recordKenshukaiGame, retuneKenshukaiWorld } from '../kenshukai.mjs';
import { eventStamp } from '../kenshukai-speech.mjs';
import { kenshukaiAward } from '../season-award.mjs';
import { flipColor, goodStamp, winCount } from './shared.mjs';

/** 研修会(docs/design/kenshukai-design.md)。保存は経歴(runが挑戦)。 @type {import('./shared.mjs').TournamentPart} */
export const kenshukaiPart = Object.freeze({
  id: 'kenshukai',
  back: '研修会へ戻る',
  season: (state) => state?.run ?? null,
  holder: (state) => state?.run ?? null,
  record(state, outcome, { playerName, userLevel } = {}) {
    const run = state.run;
    // 千日手は指し直す(平手は先後を入れ替える。駒落ちは同じ手合いのまま)。
    if (outcome === 'draw') return { state: { ...state, run: { ...run, pending: run.pending.handicap ? { ...run.pending } : flipColor(run.pending) } }, replay: true };
    const next = recordKenshukaiGame(run, outcome, { userLevel });
    // A2・Sで賞状を足す。
    const reached = next.events.find(({ kind }) => kind === 'qualify' || kind === 'top');
    const cls = reached?.kind === 'top' ? TOP : A2;
    const wins = winCount(next.games);
    return {
      state: { ...state, run: next },
      milestone: goodStamp('kenshukai', outcome, eventStamp(next.events)),
      awards: reached ? [kenshukaiAward({
        id: next.id, cls, label: classLabel(cls), entry: classLabel(next.joinClass ?? next.entryClass), wins, losses: next.games.length - wins,
      }, { playerName })] : [],
    };
  },
  ending: (view) => ({ done: view?.phase === 'top', doneText: 'Sクラスに昇級！ 研修会の頂点に立ちました！', next: view?.pending?.label ?? '' }),
  retune: (state, change) => (state?.run ? { ...state, run: retuneKenshukaiWorld(state.run, change) } : state),
  withdraw: (state) => closeKenshukaiRun(state),
});
