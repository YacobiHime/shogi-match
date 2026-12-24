// 今日の対局の竜王戦(docs/design/today-match-design.mdの3章)。期の始め方・次の一局・1局の記録のしかた。
// 日程・分身・保存など、棋戦に共通のところはtoday-match.mjs。棋戦ごとの違いの表はtoday-events.mjs。画面に依存しない。

import { USER_ID, createSeries, recordSeriesGame } from '../ryuo/ryuo.mjs';
import { HANANE, YOSHIHIKO, storyMemberId } from '../ryuo/ryuo-story.mjs';
import { pickMember } from './today-draw.mjs';
import { HANANE_MAIN_RATE, usableAhead } from './today-ryuo-news.mjs';

/** ランキング戦: 2勝で通過、2敗で敗退。 */
export const RANKING_NEED = 2;
export const PLAYOFF_NEED = 2;
export const FINALS_NEED = 4;
/** 防衛戦に前の竜王の善彦が挑戦してくる割合。 */
const YOSHIHIKO_RETURN_RATE = 0.5;

/**
 * 期の相手。段が進むほど上の組から選ぶ。羽音はランキング戦の2局目に必ず出る(プレイヤーのライバルなので)。
 * aheadは、前の期のあいだに知らせで決まった来期の相手(today-ryuo-news.mjs)。あれば、その相手をそのまま使う。
 * @param {any} roster @param {{ next(): number }} rng @param {{ mode: string, passed: boolean, holderId: string | null, ahead?: any }} options
 */
function seasonOpponents(roster, rng, { mode, passed, holderId, ahead = null }) {
  const used = new Set();
  const yoshihiko = storyMemberId(roster, YOSHIHIKO);
  const hanane = storyMemberId(roster, HANANE);
  if (mode === 'defense') {
    const back = yoshihiko && rng.next() < YOSHIHIKO_RETURN_RATE ? yoshihiko : ahead?.opponents.playoff ?? pickMember(roster, rng, [1], used);
    return { ranking: [], main: null, playoff: null, finals: back };
  }
  const finals = holderId && roster.players[holderId] ? holderId : yoshihiko ?? pickMember(roster, rng, [1], used);
  used.add(finals);
  if (ahead) return { ranking: [], ...ahead.opponents, finals };
  const ranking = passed ? [] : [pickMember(roster, rng, [6], used), hanane ?? pickMember(roster, rng, [5], used), pickMember(roster, rng, [5], used)];
  const main = passed && hanane && !used.has(hanane) && rng.next() < HANANE_MAIN_RATE ? hanane : pickMember(roster, rng, [2, 3], used);
  return { ranking, main, playoff: pickMember(roster, rng, [1], used), finals };
}

/** 新しい期。竜王なら防衛戦の七番勝負、ランキング戦を通過していれば決勝トーナメントから。 @type {import('./today-events.mjs').EventRules['begin']} */
function begin(state, { roster: list, rng }) {
  const mode = state.champion ? 'defense' : 'challenge';
  const defense = mode === 'defense';
  const ahead = usableAhead(state, defense ? null : list.players[state.holderId] ? state.holderId : storyMemberId(list, YOSHIHIKO));
  // 知らせに出た来期の相手は、名簿が変わっていても、出たときの写しで指す。
  const roster = ahead ? { ...list, players: { ...list.players, ...ahead.members } } : list;
  const opponents = seasonOpponents(roster, rng, { mode, passed: state.passed, holderId: state.holderId, ahead });
  return {
    mode, roster, opponents, ahead, holder: defense ? null : opponents.finals,
    members: [...opponents.ranking, opponents.main, opponents.playoff, opponents.finals].filter(Boolean),
    stage: {
      phase: defense ? 'finals' : state.passed ? 'main' : 'ranking',
      ranking: defense || state.passed ? null : { wins: 0, losses: 0, marks: [] },
      main: null, playoff: null,
      finals: defense ? createSeries('竜王戦七番勝負', USER_ID, opponents.finals, FINALS_NEED) : null,
    },
    keep: { ahead: null },
  };
}

/** 次の一局。 @type {import('./today-events.mjs').EventRules['next']} */
function next(run) {
  const { phase, ranking, opponents } = run;
  if (phase === 'ranking') {
    // 1敗すると敗者復活戦へ回る。どちらの表も、あと1勝で通過する局が決勝。
    const round = ranking.wins ? 2 : 1;
    return {
      kind: 'game', phase: ranking.losses ? 'revival' : 'ranking', round, gameNo: 1, opponentId: opponents.ranking[ranking.wins + ranking.losses],
      label: `${ranking.losses ? '敗者復活戦' : 'ランキング戦'} ${round === 2 ? '決勝' : '1回戦'}`, last: run.userGames.at(-1)?.color ?? null,
    };
  }
  if (phase === 'main') return { kind: 'game', phase, round: 0, gameNo: 1, opponentId: opponents.main, label: '決勝トーナメント', last: null };
  return nextInSeries(run, phase === 'finals' ? '竜王戦七番勝負' : '挑戦者決定三番勝負');
}
/** 番勝負の次の一局(どの棋戦も同じ)。 @param {any} run @param {string} name */
export function nextInSeries(run, name) {
  const series = run[run.phase];
  const gameNo = series.games.length + 1;
  const last = series.games.at(-1);
  return {
    kind: run.phase, phase: run.phase, round: 0, gameNo, opponentId: series.a === USER_ID ? series.b : series.a, label: `${name} 第${gameNo}局`,
    last: last ? (last.black === USER_ID ? 'black' : 'white') : null,
  };
}

/** この1局に賭けているもの。 @type {import('./today-events.mjs').EventRules['stakes']} */
function stakes(run) {
  const { pending } = run;
  if (pending.phase === 'ranking' || pending.phase === 'revival') {
    const { wins, losses } = run.ranking;
    const win = wins === RANKING_NEED - 1 ? '決勝トーナメントへ' : losses ? '敗者復活戦の決勝へ' : 'あと1勝で通過';
    const lose = losses ? '次の期にやり直し' : wins ? '敗者復活戦の決勝へ' : '敗者復活戦へ';
    return { goal: `通過まであと${RANKING_NEED - wins}勝`, win, lose, boss: false, final: false, crown: false };
  }
  if (pending.phase === 'main') {
    return { goal: '勝てば挑戦者決定三番勝負へ', win: '挑戦者決定三番勝負へ', lose: '次の期もここから', boss: true, final: false, crown: false };
  }
  return seriesStakes(run, '竜王', '次の期は決勝トーナメントから');
}
/** 番勝負の1局に賭けているもの。titleはタイトルの名前、outは挑戦者になれなかったときの言葉。 @param {any} run @param {string} title @param {string} out */
export function seriesStakes({ mode, pending, ...run }, title, out) {
  const series = run[pending.phase];
  const mine = series.need - series.wins[USER_ID];
  const theirs = series.need - series.wins[pending.opponentId];
  const finals = pending.phase === 'finals';
  const defense = mode === 'defense';
  const goal = finals ? (defense ? '防衛' : title) : '挑戦者';
  return {
    goal: `${goal}まであと${mine}勝`,
    win: mine === 1 ? (finals ? (defense ? `${title}を防衛` : title) : `${title}への挑戦者`) : `${goal}まであと${mine - 1}勝`,
    lose: theirs === 1 ? (finals ? (defense ? `${title}を失う` : '七番勝負はここまで') : out) : `相手はあと${theirs - 1}勝`,
    boss: true,
    final: mine === 1 && theirs === 1,
    crown: finals && mine === 1,
  };
}

/** いまの段の勝ち負けの並び。 @type {import('./today-events.mjs').EventRules['marks']} */
function marks(run, phase) {
  if (phase === 'ranking' || phase === 'revival') return [...(run.ranking?.marks ?? [])];
  if (phase === 'main') return run.main ? [run.main.win] : [];
  return seriesMarks(run[phase]);
}
/** @param {any} series @returns {boolean[]} */
export const seriesMarks = (series) => (series?.games ?? []).map((/** @type {any} */ { winner }) => winner === USER_ID);

/** 1局の結果で、次の段を決める。 @type {import('./today-events.mjs').EventRules['record']} */
function record(state, { win, game, finish }) {
  const { run } = state;
  if (run.phase === 'ranking') {
    run.ranking.marks.push(win);
    run.ranking[win ? 'wins' : 'losses'] += 1;
    if (run.ranking.wins >= RANKING_NEED) {
      // 通過したことは、次の期にも残る(D:7-3)。
      state.passed = true;
      run.phase = 'main';
      return 'pass';
    }
    if (run.ranking.losses < RANKING_NEED) return '';
    finish('ranking-out');
    return 'out';
  }
  if (run.phase === 'main') {
    run.main = { win };
    if (win) {
      run.phase = 'playoff';
      run.playoff = createSeries('挑戦者決定三番勝負', run.opponents.playoff, USER_ID, PLAYOFF_NEED);
      return 'main';
    }
    finish('main-out');
    return 'out';
  }
  const series = run[run.phase];
  recordSeriesGame(series, win ? USER_ID : run.pending.opponentId, game);
  if (series.winner === null) return '';
  if (run.phase === 'playoff') {
    if (win) {
      run.phase = 'finals';
      run.finals = createSeries('竜王戦七番勝負', run.opponents.finals, USER_ID, FINALS_NEED);
      return 'challenger';
    }
    finish('playoff-lost');
    return 'out';
  }
  state.champion = win;
  if (win) state.reigns = (state.reigns ?? 0) + 1;
  else state.holderId = run.pending.opponentId;
  return finishTitle(run, win, finish);
}
/** 七番勝負が決まった。 @param {any} run @param {boolean} win @param {(outcome: string) => void} finish @returns {import('./today-match.mjs').TodayStep} */
export function finishTitle(run, win, finish) {
  const defense = run.mode === 'defense';
  /** @type {import('./today-match.mjs').TodayStep} */
  const step = win ? (defense ? 'defend' : 'crown') : defense ? 'title-lost' : 'finals-lost';
  finish(win ? (defense ? 'defense' : 'champion') : step);
  return step;
}

export const scoreOf = (/** @type {boolean[]} */ list) => `${list.filter(Boolean).length}勝${list.filter((win) => !win).length}敗`;

/** 竜王への道(段ごとの結果)。 @type {import('./today-events.mjs').EventRules['road']} */
function road(run) {
  return [
    { id: 'ranking', label: 'ランキング戦', note: '2勝で通過、2敗で敗退', text: run.ranking ? scoreOf(run.ranking.marks) : '通過済み' },
    { id: 'main', label: '決勝トーナメント', note: '1局勝負', text: run.main ? (run.main.win ? '1勝' : '1敗') : '' },
    { id: 'playoff', label: '挑戦者決定三番勝負', note: '先に2勝', text: run.playoff ? scoreOf(marks(run, 'playoff')) : '' },
    finalsRow(run, '竜王戦七番勝負'),
  ];
}
/** @param {any} run @param {string} label */
export const finalsRow = (run, label) => ({
  id: 'finals', label, note: run.mode === 'defense' ? '先に4勝で防衛' : '先に4勝', text: run.finals ? (run.finals.games.length ? scoreOf(seriesMarks(run.finals)) : '開幕') : '',
});

/** 期の番号と称号。 @type {import('./today-events.mjs').EventRules['career']} */
const career = (state) => ({ no: state.no ?? 0, champion: Boolean(state.champion), reigns: state.reigns ?? 0 });

/** @type {import('./today-events.mjs').EventRules} */
export const RYUO_RULES = Object.freeze({ career, setNo: (state, no) => ({ ...state, no }), begin, next, stakes, marks, record, road });
