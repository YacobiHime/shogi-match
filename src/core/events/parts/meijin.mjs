import { recordMeijinGame } from '../meijin.mjs';
import { meijinFinalDay } from '../meijin-final-day.mjs';
import { meijinMilestone } from '../meijin-milestone.mjs';
import { USER_ID } from '../ryuo/ryuo.mjs';
import { withdrawMeijinSeason } from '../tournament-withdraw.mjs';
import { retuneSeasonWorld } from '../../world/world-change.mjs';
import { cloneState, flipColor } from './shared.mjs';

/** 名人戦(docs/design/meijin-design.md)。保存は期。キャリア・名簿への反映は、期が終わってから画面が行う。 @type {import('./shared.mjs').TournamentPart} */
export const meijinPart = Object.freeze({
  id: 'meijin',
  back: '名人戦へ戻る',
  season: (state) => state ?? null,
  holder: (state) => (state && state.phase !== 'done' ? state : null),
  record(state, outcome) {
    if (outcome === 'draw') return { state: { ...state, pending: flipColor(state.pending) }, replay: true };
    const next = recordMeijinGame(state, outcome);
    return { state: next, milestone: meijinMilestone(next), crowned: outcome === 'win' && state.pending.kind === 'finals' && next.phase === 'done' && next.finals?.winner === USER_ID };
  },
  ending(view, state) {
    // 順位戦の最終局のあとは、ほかの盤の結果を見届ける場面(一斉対局。17-4)が待っている。昇級・挑戦を終局の札で先に言わない。
    if (meijinFinalDay(state)) return { done: false, doneText: '', next: '', back: 'ほかの盤の結果へ' };
    return {
      done: Boolean(view?.result), doneText: view?.result?.outcome === 'meijin' ? '名人になりました！' : 'この期の対局は、すべて終わりました。', next: view?.pending?.label ?? '',
    };
  },
  retune: (state, change) => retuneSeasonWorld(state, change),
  withdraw: (state) => withdrawMeijinSeason(cloneState(state)),
});
