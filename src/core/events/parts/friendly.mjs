import { activeFriendly, friendlyTally, recordFriendly, replayFriendly } from '../friendly.mjs';
import { cloneState } from './shared.mjs';

/** 好敵手に申し込む1局(docs/design/rival-design.mdの9章)。大会ではなく、非公式の1局。入口と戻り先は名鑑のその人。 @type {import('./shared.mjs').TournamentPart} */
export const friendlyPart = Object.freeze({
  id: 'friendly',
  back: '名鑑へ戻る',
  // 公式戦ではないので、通算・相手の記憶・恩返し・観戦記を付けない。
  practice: () => true,
  season: (state) => state?.run ?? null,
  holder: activeFriendly,
  record(state, outcome, context = {}) {
    if (outcome === 'draw') return { state: replayFriendly(state), replay: true };
    return { ...recordFriendly(state, outcome, context.ply ?? 0), milestone: null, awards: [] };
  },
  ending: (_view, state) => ({ back: '名鑑へ戻る', done: true, doneText: friendlyTally(state), next: '' }),
  retune(state, { difficulty, world }) {
    const next = cloneState(state);
    if (next.run) next.run.settings = { ...next.run.settings, difficulty, world };
    return next;
  },
  withdraw: (state) => (state ? { ...cloneState(state), run: null } : state),
});
