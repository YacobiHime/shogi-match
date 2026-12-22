import { recordUserGame, scaleById } from '../ryuo/ryuo.mjs';
import { lastGameMilestone } from '../ryuo/ryuo-milestone.mjs';
import { withdrawRyuoSeason } from '../tournament-withdraw.mjs';
import { retuneSeasonWorld } from '../../world/world-change.mjs';
import { cloneState, flipColor } from './shared.mjs';

/** 竜王戦(docs/design/tournament-design.md)。保存は期。統計の解析と名簿への反映は画面が行う。 @type {import('./shared.mjs').TournamentPart} */
export const ryuoPart = Object.freeze({
  id: 'ryuo',
  back: '竜王戦へ戻る',
  season: (state) => state ?? null,
  holder: (state) => (state && state.phase !== 'done' ? state : null),
  record(state, outcome) {
    const current = cloneState(state);
    if (outcome === 'draw') return { state: { ...current, pending: flipColor(current.pending) }, replay: true };
    const next = recordUserGame(current, outcome);
    return { state: next, milestone: lastGameMilestone(next, { promote: scaleById(next.settings.scale).promote }) };
  },
  ending: (view) => ({
    done: Boolean(view?.result), doneText: view?.result?.outcome === 'champion' ? '竜王になりました！' : 'この期の対局は、すべて終わりました。', next: view?.pending?.label ?? '',
  }),
  retune: (state, change) => retuneSeasonWorld(state, change),
  withdraw: (state) => withdrawRyuoSeason(cloneState(state)),
});
