import { proYearSeason, recordProGame, recordShidou, recordStudyGame, retuneProYearWorld } from '../../pro-year/pro-year.mjs';
import { moneyText } from '../../pro-year/pro-life.mjs';
import { proYearAward } from '../season-award.mjs';

/**
 * 判子: タイトル(防衛・獲得・奪還) > 棋戦優勝 > 段階の突破(G:3 出来事の重さ)。防衛を「獲得」と言わない(docs/design/pro-year-design.mdの19-3の3)。
 * @param {any[]} champions @param {any[]} milestones
 * @returns {import('./shared.mjs').EventMilestone | null}
 */
function proYearMilestone(champions, milestones) {
  const crown = champions.find(({ title }) => title);
  if (crown) {
    const word = crown.kind === 'defend' ? '防衛' : crown.kind === 'retake' ? '奪還' : '獲得';
    const sub = [`${crown.fy}年度 ${crown.name}`, crown.kind === 'defend' && (crown.streak ?? 0) >= 2 ? `${crown.streak}連覇` : '', crown.eternal ? `${crown.eternal}` : ''];
    return { kind: 'pro-year', weight: 'max', seal: crown.kind === 'defend' ? '防' : '冠', title: `${crown.short}${word}！`, sub: sub.filter(Boolean).join('・'), line: '' };
  }
  const cup = champions[0];
  if (cup) return { kind: 'pro-year', weight: 'big', seal: '優', title: `${cup.name} 優勝！`, sub: `${cup.fy}年度`, line: '' };
  const advanced = milestones.find(({ kind }) => kind === 'advance');
  return advanced ? { kind: 'pro-year', weight: 'mid', seal: '突', title: '突破！', sub: advanced.text, line: '' } : null;
}

/** 棋士の1年(docs/design/pro-year-design.md)。保存は1年の記録。相手の表は記録から組み立てる(season)。 @type {import('./shared.mjs').TournamentPart} */
export const proYearPart = Object.freeze({
  id: 'pro-year',
  back: '棋士の1年へ戻る',
  // 研究会・将棋まつりの対局は公式戦でない(観戦記を書かない。10章)。
  practice: (pending) => !pending.gameId,
  season: (state) => proYearSeason(state),
  holder: (state) => (state && !state.yearDone ? state : null),
  record(state, outcome, { playerName, way = 'full', flow = '', keyPiece = '' } = {}) {
    // 将棋まつりの駒落ち指導対局(公式戦でない。勝っても負けてもファンが増える。10-2の6)。
    if (state.pending.kind === 'shidou') {
      const result = recordShidou(state, outcome);
      return { state: result.state, line: `指導対局 ${result.text}（ファン＋${result.fans}）` };
    }
    // 研究会の練習対局(公式戦でない。千日手は引き分けのまま。10-2の5)。
    if (state.pending.kind === 'study') {
      const result = recordStudyGame(state, outcome);
      return { state: result.state, line: `${result.text}（公式戦には数えない）` };
    }
    if (outcome === 'draw') return { state: recordProGame(state, 'draw').state, replay: true };
    // 勝負どころから指した対局は、分身の育ち方が違う(14-3の2)。
    const result = recordProGame(state, outcome, { way, flow, keyPiece });
    const milestones = result.milestones ?? [];
    const champions = result.champions ?? [];
    // 番勝負の途中なら「2勝1敗 防衛まであと1勝」(19-3の8)。この1局の対局料(と賞金)と、達した目標も添える(10-2の3)。
    const series = (result.state?.results ?? []).find((item) => item.type === 'game' && item.gameId === result.game?.id)?.series;
    const line = [
      series ? `${series.me}勝${series.them}敗 ${series.status}` : '',
      ...milestones.map(({ text }) => text),
      result.earned ? `獲得 ${moneyText(result.earned)}` : '',
      ...(result.goalsDone ?? []).map(({ label }) => `目標達成「${label}」`),
    ].filter(Boolean).join('・');
    return { state: result.state, milestone: proYearMilestone(champions, milestones), line, awards: champions.map((win) => proYearAward(win, { playerName })) };
  },
  // 見ていない結果の札があれば、1年の画面でその札から見せる(19-3の7・8)。
  ending: (view, state) => ({ done: false, doneText: '', next: '', back: state?.results?.length ? '結果を見る' : '棋士の1年へ戻る' }),
  retune: (state, change) => retuneProYearWorld(state, change),
  withdraw: () => null,
});
