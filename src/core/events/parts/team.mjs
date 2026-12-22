import { SCHOOL_SEATS, USER_TEAM, recordTeamGame, retuneTeamWorld, teamFormat, withdrawTeamRun } from '../team/team-battle.mjs';
import { championBanner } from '../team/team-celebration.mjs';
import { teamAward } from '../season-award.mjs';

/** 仲間の名前の呼び方(姓を外す)。 */
const shortName = (name) => String(name ?? '').replace(/^天鷺|^桜乃/, '');

/**
 * 終局の窓に出す、チームの試合の結果(「チームは2勝1敗で勝ち」)。
 * 高校で、まだ知らせていない仲間の局があれば、チームの結果は言わず、結果発表で明かす(docs/design/team-battle-design.mdの19章の5)。
 * @param {ReturnType<typeof recordTeamGame>} result
 */
export function teamResultLine({ run, match, decided, teamWon }) {
  if (!match) return '';
  const side = match.a === USER_TEAM ? 'a' : 'b';
  const other = side === 'a' ? 'b' : 'a';
  const playing = run.format === 'school' && run.finale && !run.finale.seen
    ? run.finale.rows.filter((row) => !row.user && Number.isFinite(row.reveal) && row.reveal >= run.finale.userPly)
    : [];
  if (playing.length) {
    return `${playing.map((row) => `${SCHOOL_SEATS[row.seat]}戦（${shortName(run.players[row.us]?.name)}）`).join('と')}は、まだ対局中。チームの結果は、このあと発表します`;
  }
  const score = `チームは${match.score[side]}勝${match.score[other]}敗`;
  return decided
    ? `${score}で${teamWon ? '勝ち' : '負け'}（対 ${run.teams[match[other]]?.name ?? ''}）`
    : `${score}（${teamFormat(run.format).winsToTake}勝で勝ち）`;
}

/** 全国優勝の賞状。 */
function championAward(run, playerName) {
  const mine = Object.values(run.matches).flatMap((match) => match.games
    .filter((game) => game.user && game.winner)
    .map((game) => (game.winner === 'a') === (match.a === USER_TEAM)));
  const wins = mine.filter(Boolean).length;
  const team = run.teams[USER_TEAM];
  return teamAward({
    id: run.id, name: teamFormat(run.format).name, team: team.name, wins, losses: mine.length - wins,
    members: team.members.filter((id) => id !== 'user').map((id) => run.players[id]?.name ?? ''),
  }, { playerName });
}

/** 団体戦(docs/design/team-battle-design.md)。保存は経歴(currentが大会)。 @type {import('./shared.mjs').TournamentPart} */
export const teamPart = Object.freeze({
  id: 'team',
  back: '団体戦へ戻る',
  season: (state) => state?.current ?? null,
  holder: (state) => (state?.current && !state.current.result ? state.current : null),
  record(state, outcome, { playerName, ply } = {}) {
    if (outcome === 'draw') return { state: { ...state, current: recordTeamGame(state.current, 'draw').run }, replay: true };
    // 自分の局の手数で、仲間の局が先に終わったかを決める(決勝点と結果発表の順番。19章の4)。
    const result = recordTeamGame(state.current, outcome, { ply });
    const run = result.run;
    const name = run.teams[USER_TEAM]?.name ?? '';
    // 自分の局で試合が決まった(決勝点)ら、終局の判子でたたえる。優勝を決めた決勝点は「優勝決定！」(21章の3の1)。
    const milestone = !result.clinched ? null
      : result.champion
        ? { kind: 'team', weight: 'big', seal: '優', title: '優勝決定！', sub: `${name} ${championBanner(run, result.champion)}`, line: '' }
        : { kind: 'team', weight: 'big', seal: '勝', title: '決勝点！', sub: `${name}の勝ちを決めた`, line: '' };
    return { state: { ...state, current: run }, milestone, line: teamResultLine(result), awards: run.result?.place === 1 ? [championAward(run, playerName)] : [] };
  },
  ending(view, state) {
    // 結果発表がまだなら、大会の成績と次の対局も言わない(結果発表で明かす。19章の5)。
    if (state?.current?.finale && !state.current.finale.seen) return { done: false, doneText: '', next: '', back: 'チームの結果発表へ' };
    return {
      done: view?.phase === 'done',
      doneText: view?.result?.place === 1 ? `${view.name} 優勝！ 3人で取った優勝です！` : `${view?.name ?? '団体戦'}は${view?.result?.label ?? 'ここまで'}でした。`,
      next: view?.next?.label ?? '',
    };
  },
  retune: (state, change) => (state?.current ? { ...state, current: retuneTeamWorld(state.current, change) } : state),
  withdraw: (state) => withdrawTeamRun(state),
});
