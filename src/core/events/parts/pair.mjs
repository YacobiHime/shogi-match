import { pairPartnerName, recordPairGame, retunePair } from '../pair/pair-cup.mjs';
import { pairAward } from '../season-award.mjs';
import { cloneState, flipColor } from './shared.mjs';

/** 終わった対局・まだ始めていないときはnull。 @param {any} state */
const activeRun = (state) => (state?.run && state.run.phase !== 'done' ? state.run : null);

/** ペア将棋(docs/design/pair-shogi-design.md)。1局だけも、試合が1つのペア杯として扱う。画面はホームのシート。 @type {import('./shared.mjs').TournamentPart} */
export const pairPart = Object.freeze({
  id: 'pair',
  back: 'ペア将棋へ戻る',
  // 半分は相棒の手なので、観戦記・恩返しなど、あなたひとりの記録は付けない(2章の6)。
  practice: () => true,
  season: (state) => state?.run ?? null,
  holder: activeRun,
  record(state, outcome, { playerName, pair } = {}) {
    if (outcome === 'draw') return { state: { ...cloneState(state), run: { ...cloneState(state.run), pending: flipColor(state.run.pending) } }, replay: true };
    const { state: next, step } = recordPairGame(state, outcome, pair);
    const partner = pairPartnerName(next.run.partner);
    /** @type {import('./shared.mjs').EventMilestone | null} */
    const milestone = step === 'final' ? { kind: 'pair', weight: 'mid', seal: '進', title: '決勝へ！', sub: `${partner}と、もう一局`, line: '' }
      : step === 'champion' ? { kind: 'pair', weight: 'big', seal: '優', title: 'ペア杯 優勝！', sub: `${partner}と二人で`, line: '' } : null;
    return { state: next, milestone, awards: step === 'champion' ? [pairAward(next, { playerName })] : [] };
  },
  ending(_view, state) {
    const { run } = state ?? {};
    const { outcome = '', champion = '' } = run?.result ?? {};
    const winner = run?.teams.find(({ id }) => id === champion);
    return {
      back: run?.kind === 'cup' ? 'ペア杯の表へ' : 'ペア将棋へ戻る',
      done: run?.phase === 'done',
      doneText: outcome === 'champion' ? 'ペア杯で優勝しました！' : outcome === 'runner-up' ? 'ペア杯は準優勝でした。' : outcome === 'semi-out' ? `ペア杯は準決勝まで。優勝は${winner?.label ?? ''}でした。` : '',
      next: run?.pending ? `${run.pending.eventText} ${run.pending.label}` : '',
    };
  },
  retune: retunePair,
  withdraw: (state) => (state ? { ...cloneState(state), run: null } : state),
});
