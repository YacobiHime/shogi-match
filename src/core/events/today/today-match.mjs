// 今日の対局(docs/design/today-match-design.md)。現実の日付で、週に1局ずつ進む短い竜王戦。棋戦の形・記録・分身の代わりの1局・保存。
// 相手の強さは、今の竜王戦と同じ世界の物差しで決める。記録は今の竜王戦と分ける(名簿は読むだけで、書き換えない)。画面に依存しない。

import { USER_ID, createSeries, recordSeriesGame, seasonLevelFor, seasonPlayerOf } from '../ryuo/ryuo.mjs';
import { createRng } from '../ryuo/ryuo-random.mjs';
import { pickGameStyle } from '../ryuo/ryuo-repertoire.mjs';
import { gameRecordOf, simulateMemberGame } from '../ryuo/ryuo-simulation.mjs';
import { HANANE, YOSHIHIKO, storyMemberId } from '../ryuo/ryuo-story.mjs';
import { MAX_CPU_LEVEL, isRealWorld } from '../ryuo/ryuo-strength.mjs';
import { levelRating } from '../../skill/player-rating.mjs';
import { HANANE_MAIN_RATE, createNews, holdTodayNews, pickMember, planTodayNews, repairNews, usableAhead } from './today-news.mjs';
import { addDays, advanceSchedule, changeWeekday, createSchedule, effectiveDay, isDay, restartSchedule, scheduleState } from './today-schedule.mjs';

export const TODAY_MATCH_KEY = 'yacobihime:shogi-match:today-match:v1';
export const TODAY_MATCH_VERSION = 1;

/**
 * 棋士の差を、相手のLvの差に写す倍率。今の竜王戦(0.6)では竜王に約2割しか勝てず、週に1局では七番勝負が4連敗で終わりやすい。
 * 段が進むほど強くなる並びは残したまま差を縮め、棋力に合った世界で、1局の勝率をランキング戦は約65%、挑戦者決定戦は約54%、竜王には約35%にする(D:4-3。数えた結果はtoday-match-design.mdの9-2)。
 */
export const TODAY_WORLD_SPREAD = 0.35;
/** ランキング戦: 2勝で通過、2敗で敗退。 */
export const RANKING_NEED = 2;
export const PLAYOFF_NEED = 2;
export const FINALS_NEED = 4;
/** 防衛戦に前の竜王の善彦が挑戦してくる割合。 */
const YOSHIHIKO_RETURN_RATE = 0.5;
/** 終わった期の記録を残す数。 */
const HISTORY_LIMIT = 30;

export const DEFAULT_TODAY_SETTINGS = Object.freeze({ coachLevel: 'detailed', hintLimit: 3, undoLimit: 3 });

const clone = (value) => JSON.parse(JSON.stringify(value));
const flip = (color) => (color === 'black' ? 'white' : 'black');

/**
 * 1局の結果で決まったこと。pass: ランキング戦の通過、main: 決勝トーナメントの勝ち、challenger: 挑戦者、crown: 竜王、defend: 防衛、
 * out: 敗退、finals-lost: 七番勝負の負け、title-lost: 竜王を失った。どれでもなければ空。
 * @typedef {'' | 'pass' | 'main' | 'challenger' | 'crown' | 'defend' | 'out' | 'finals-lost' | 'title-lost'} TodayStep
 */

// ---- 相手

/**
 * 期の相手。段が進むほど上の組から選ぶ。羽音はランキング戦の2局目に必ず出る(プレイヤーのライバルなので)。
 * aheadは、前の期のあいだに知らせで決まった来期の相手(today-news.mjs)。あれば、その相手をそのまま使う。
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

// ---- 期

/** 次の一局。 @param {any} run @param {{ next(): number }} rng */
function setPending(run, rng) {
  const { phase, ranking, opponents } = run;
  let kind = 'game';
  let round = 0;
  let opponentId = '';
  let label = '';
  let pendingPhase = phase;
  let gameNo = 1;
  let color = rng.next() < 0.5 ? 'black' : 'white';
  if (phase === 'ranking') {
    const played = ranking.wins + ranking.losses;
    opponentId = opponents.ranking[played];
    // 1敗すると敗者復活戦へ回る。どちらの表も、あと1勝で通過する局が決勝。
    pendingPhase = ranking.losses ? 'revival' : 'ranking';
    round = ranking.wins ? 2 : 1;
    label = `${ranking.losses ? '敗者復活戦' : 'ランキング戦'} ${round === 2 ? '決勝' : '1回戦'}`;
    const last = run.userGames.at(-1);
    if (last) color = flip(last.color);
  } else if (phase === 'main') {
    opponentId = opponents.main;
    label = '決勝トーナメント';
  } else {
    kind = phase;
    const series = run[phase];
    opponentId = series.a === USER_ID ? series.b : series.a;
    gameNo = series.games.length + 1;
    const last = series.games.at(-1);
    if (last) color = last.black === USER_ID ? 'white' : 'black';
    label = `${phase === 'finals' ? '竜王戦七番勝負' : '挑戦者決定三番勝負'} 第${gameNo}局`;
  }
  const opponent = run.players[opponentId];
  const style = opponent.repertoire ? pickGameStyle(rng, opponent.repertoire, { color: flip(color) }) : opponent.style;
  run.pending = { kind, phase: pendingPhase, round, gameNo, opponentId, color, style, label, need: kind === 'game' ? 0 : run[phase].need };
  run.pending.stakes = pendingStakes(run);
}

/**
 * この1局に賭けているもの。winとloseは準備のシート、goalとbossは対局の舞台(match-stage.mjs)が使う。
 * finalは最終局、crownは勝てば竜王(節目の場面)。
 * @param {any} run
 */
function pendingStakes(run) {
  const { pending, mode } = run;
  if (pending.phase === 'ranking' || pending.phase === 'revival') {
    const { wins, losses } = run.ranking;
    const win = wins === RANKING_NEED - 1 ? '決勝トーナメントへ' : losses ? '敗者復活戦の決勝へ' : 'あと1勝で通過';
    const lose = losses ? '次の期にやり直し' : wins ? '敗者復活戦の決勝へ' : '敗者復活戦へ';
    return { goal: `通過まであと${RANKING_NEED - wins}勝`, win, lose, boss: false, final: false, crown: false };
  }
  if (pending.phase === 'main') {
    return { goal: '勝てば挑戦者決定三番勝負へ', win: '挑戦者決定三番勝負へ', lose: '次の期もここから', boss: true, final: false, crown: false };
  }
  const series = run[pending.phase];
  const mine = series.need - series.wins[USER_ID];
  const theirs = series.need - series.wins[pending.opponentId];
  const finals = pending.phase === 'finals';
  const defense = mode === 'defense';
  const goal = finals ? (defense ? '防衛' : '竜王') : '挑戦者';
  return {
    goal: `${goal}まであと${mine}勝`,
    win: mine === 1 ? (finals ? (defense ? '竜王を防衛' : '竜王') : '竜王への挑戦者') : `${goal}まであと${mine - 1}勝`,
    lose: theirs === 1 ? (finals ? (defense ? '竜王を失う' : '七番勝負はここまで') : '次の期は決勝トーナメントから') : `相手はあと${theirs - 1}勝`,
    boss: true,
    final: mine === 1 && theirs === 1,
    crown: finals && mine === 1,
  };
}

/** いまの段の勝ち負けの並び。 @param {any} run @param {string} phase @returns {boolean[]} */
function phaseMarks(run, phase) {
  if (phase === 'ranking' || phase === 'revival') return [...(run.ranking?.marks ?? [])];
  if (phase === 'main') return run.main ? [run.main.win] : [];
  return (run[phase]?.games ?? []).map(({ winner }) => winner === USER_ID);
}

/**
 * 次の期を始める。竜王なら防衛戦の七番勝負、ランキング戦を通過していれば決勝トーナメントから。
 * @param {any} state
 * @param {{ roster: any, world: { difficulty: number, world: number | undefined }, userLevel: number, seed?: number }} options worldは今の大会の世界の物差し
 */
export function beginTodaySeason(state, { roster: list, world, userLevel, seed = Date.now() }) {
  const rng = createRng(seed);
  const mode = state.champion ? 'defense' : 'challenge';
  const holder = mode === 'defense' ? null : list.players[state.holderId] ? state.holderId : storyMemberId(list, YOSHIHIKO);
  const ahead = usableAhead(state, holder);
  // 知らせに出た来期の相手は、名簿が変わっていても、出たときの写しで指す。
  const roster = ahead ? { ...list, players: { ...list.players, ...ahead.members } } : list;
  const opponents = seasonOpponents(roster, rng, { mode, passed: state.passed, holderId: state.holderId, ahead });
  const settings = { ...DEFAULT_TODAY_SETTINGS, ...state.settings, difficulty: world.difficulty, world: world.world, worldSpread: TODAY_WORLD_SPREAD, byoyomi: 0 };
  const players = Object.fromEntries([...opponents.ranking, opponents.main, opponents.playoff, opponents.finals].filter(Boolean)
    // 相手の肩書は、今の竜王戦の竜王でなく、この棋戦の竜王に付ける。
    .map((id) => {
      const player = seasonPlayerOf(roster, id, settings, userLevel);
      return [id, { ...player, dan: mode !== 'defense' && id === opponents.finals ? '竜王' : roster.players[id].dan }];
    }));
  const run = {
    id: seed, no: (state.no ?? 0) + 1, mode, settings, players, opponents,
    phase: mode === 'defense' ? 'finals' : state.passed ? 'main' : 'ranking',
    ranking: mode === 'defense' || state.passed ? null : { wins: 0, losses: 0, marks: [] },
    main: null, playoff: null,
    finals: mode === 'defense' ? createSeries('竜王戦七番勝負', USER_ID, opponents.finals, FINALS_NEED) : null,
    userGames: [], result: null, pending: null, rng: 0,
  };
  setPending(run, rng);
  run.rng = rng.state;
  const news = createNews(roster, run, { ahead, before: state.run });
  return { ...state, no: run.no, run: { ...run, news }, ahead: null };
}

/**
 * はじめる。曜日を決め、1期目を始める。
 * @param {{ weekday: number, today: string, startNow?: boolean, settings?: any, roster: any, world: { difficulty: number, world: number | undefined }, userLevel: number, seed?: number }} options
 */
export function createTodayMatch({ weekday, today, startNow = false, settings = {}, ...season }) {
  const state = beginTodaySeason({
    version: TODAY_MATCH_VERSION, no: 0, champion: false, passed: false, reigns: 0, holderId: null, settings: { ...DEFAULT_TODAY_SETTINGS, ...settings },
    schedule: createSchedule({ weekday, today, startNow }), previousDate: null, last: null, proxy: null, run: null, history: [],
  }, season);
  return planTodayNews(state, { roster: season.roster, today, since: today });
}

const finishRun = (state, run, outcome) => {
  run.phase = 'done';
  run.pending = null;
  const wins = run.userGames.filter(({ win }) => win).length;
  run.result = { outcome, wins, losses: run.userGames.length - wins };
  state.history = [...(state.history ?? []), { no: run.no, mode: run.mode, ...run.result }].slice(-HISTORY_LIMIT);
};

/**
 * 1局の結果を記録して、日程を次の対局へ進める。もとの保存は書き換えない。
 * @param {any} state
 * @param {'win' | 'loss'} outcome
 * @param {{ day?: string, proxy?: boolean, game?: any }} [options] dayは指し終えた日、gameは自動で決めた対局の記録(分身)
 * @returns {{ state: any, step: TodayStep }}
 */
export function recordTodayGame(state, outcome, { day = state.schedule.lastSeen, proxy = false, game = null } = {}) {
  const next = clone(state);
  const { run } = next;
  const { pending } = run;
  const win = outcome === 'win';
  const rng = createRng(run.rng);
  const winner = win ? USER_ID : pending.opponentId;
  run.userGames.push({ phase: pending.phase, gameNo: pending.gameNo, label: pending.label, opponentId: pending.opponentId, color: pending.color, win, day, ...(proxy ? { proxy } : {}) });
  /** @type {TodayStep} */
  let step = '';
  if (run.phase === 'ranking') {
    run.ranking.marks.push(win);
    run.ranking[win ? 'wins' : 'losses'] += 1;
    if (run.ranking.wins >= RANKING_NEED) {
      // 通過したことは、次の期にも残る(D:7-3)。
      next.passed = true;
      run.phase = 'main';
      step = 'pass';
    } else if (run.ranking.losses >= RANKING_NEED) {
      finishRun(next, run, 'ranking-out');
      step = 'out';
    }
  } else if (run.phase === 'main') {
    run.main = { win };
    if (win) {
      run.phase = 'playoff';
      run.playoff = createSeries('挑戦者決定三番勝負', run.opponents.playoff, USER_ID, PLAYOFF_NEED);
      step = 'main';
    } else {
      finishRun(next, run, 'main-out');
      step = 'out';
    }
  } else {
    const series = run[run.phase];
    recordSeriesGame(series, winner, game ?? { black: pending.color === 'black' ? USER_ID : pending.opponentId });
    if (series.winner !== null && run.phase === 'playoff') {
      if (win) {
        run.phase = 'finals';
        run.finals = createSeries('竜王戦七番勝負', run.opponents.finals, USER_ID, FINALS_NEED);
        step = 'challenger';
      } else {
        finishRun(next, run, 'playoff-lost');
        step = 'out';
      }
    } else if (series.winner !== null) {
      const defense = run.mode === 'defense';
      next.champion = win;
      if (win) next.reigns = (next.reigns ?? 0) + 1;
      else next.holderId = pending.opponentId;
      step = win ? (defense ? 'defend' : 'crown') : defense ? 'title-lost' : 'finals-lost';
      finishRun(next, run, win ? (defense ? 'defense' : 'champion') : step);
    }
  }
  if (run.phase !== 'done') setPending(run, rng);
  run.rng = rng.state;
  next.last = {
    day, win, step, proxy, no: run.no, mode: run.mode, phase: pending.phase, round: pending.round, gameNo: pending.gameNo, label: pending.label,
    opponent: run.players[pending.opponentId].name, marks: phaseMarks(run, pending.phase),
  };
  next.previousDate = next.schedule.date;
  // 竜王になった次の週は休み(挑戦者が決まる週)。
  next.schedule = advanceSchedule(next.schedule, { day, skip: step === 'crown' || step === 'defend' ? 1 : 0 });
  return { state: next, step };
}

// ---- 分身の代わりの1局

/**
 * 期限を過ぎた対局を、分身がプレイヤーの棋力で指す。勝ち負けは、いまの相手のLvとの差から決める。
 * @param {any} state
 * @param {{ day: string, userLevel: number, userName?: string, avatar?: any }} options avatarは分身の能力と得意戦法(なければ、ふつうの指し方)
 */
export function playTodayProxy(state, { day, userLevel, userName = 'あなた', avatar = null }) {
  const { run } = state;
  const { pending } = run;
  const rng = createRng(run.rng ^ 0x5bd1e995);
  const opponent = run.players[pending.opponentId];
  // 平たい写しだけを残す(中継で棋譜を作るときに使う。期が替わっても見られるように)。
  const user = clone({ character: { attack: 0, traits: [], abilities: {} }, ...(avatar ?? {}), id: USER_ID, name: userName, dan: '', kind: 'pro', story: null, level: userLevel, rating: levelRating(userLevel) });
  const rival = clone({ ...opponent, profile: undefined, rating: levelRating(opponent.level) });
  const result = simulateMemberGame(rng, user, rival, { aColor: pending.color, big: pending.kind !== 'game' });
  const game = gameRecordOf(result, USER_ID, rival.id);
  const { state: next } = recordTodayGame(state, result.aWins ? 'win' : 'loss', { day, proxy: true, game });
  next.proxy = {
    seen: false, key: `today:${run.id}:${run.userGames.length}`, win: result.aWins, label: pending.label, phase: pending.phase, round: pending.round, gameNo: pending.gameNo,
    no: run.no, marks: next.last.marks, step: next.last.step, kind: pending.kind, game, players: { user, rival },
  };
  return next;
}

/**
 * ホームを開いたときに、日付に合わせる。期が終わっていれば次の期を始め、期限を過ぎていれば分身が1局だけ指して、日程を今日から引き直す。
 * 対局が1つ終わるごとに、次の対局までに出すほかの棋士の結果も決める(today-news.mjs)。
 * 指しかけの対局があるうち(suspended)は、期限を過ぎても分身は指さない。分身の結果をまだ見ていないうちは、もう1局は指さず、日程だけを引き直す。
 * 変わらなければ同じものを返す。
 * @param {any} state
 * @param {{ today: string, suspended?: boolean, roster: any, world: { difficulty: number, world: number | undefined }, userLevel: number, userName?: string, avatar?: any, seed?: number }} options
 */
export function syncToday(state, { today, suspended = false, roster, world, userLevel, userName, avatar = null, seed = Date.now() }) {
  if (!state?.schedule) return state;
  const day = effectiveDay(state.schedule, today);
  const season = { roster, world, userLevel, seed };
  let next = state;
  if (next.run?.phase === 'done' || !next.run) next = beginTodaySeason(next, season);
  if (!next.schedule.paused && scheduleState(next.schedule, day).kind === 'over' && !suspended) {
    if (!next.proxy || next.proxy.seen) next = playTodayProxy(next, { day, userLevel, userName, avatar });
    if (next.run.phase === 'done') next = beginTodaySeason(next, { ...season, seed: seed + 1 });
    next = { ...next, schedule: restartSchedule(next.schedule, day) };
  }
  if (next.schedule.lastSeen !== day) next = { ...next, schedule: { ...next.schedule, lastSeen: day } };
  return planTodayNews(next, { roster, today: day });
}

/**
 * その日の札の状態。none: まだ始めていない、paused: しばらく休む、proxy: 分身が指した(まだ見ていない)、done: 指した日の残り。
 * ほかはscheduleStateと同じ。期限を過ぎた指しかけの対局は「今日まで」のまま残す。
 * @param {any} state @param {string} today
 * @returns {{ kind: 'none' | 'paused' | 'proxy' | 'done' | 'far' | 'soon' | 'day' | 'late' | 'last', days: number }}
 */
export function todayStatus(state, today) {
  if (!state?.run) return { kind: 'none', days: 0 };
  if (state.schedule.paused) return { kind: 'paused', days: 0 };
  if (state.proxy && !state.proxy.seen) return { kind: 'proxy', days: 0 };
  if (state.last && !state.last.proxy && state.last.day === effectiveDay(state.schedule, today)) return { kind: 'done', days: 0 };
  const { kind, days } = scheduleState(state.schedule, today);
  return { kind: kind === 'over' ? 'last' : kind, days };
}

/** 今日指せるか(対局の日・延期中・今日まで)。 @param {string} kind */
export const isPlayable = (kind) => kind === 'day' || kind === 'late' || kind === 'last';

/** 分身の結果を見た。 @param {any} state */
export const seeTodayProxy = (state) => (state?.proxy && !state.proxy.seen ? { ...state, proxy: { ...state.proxy, seen: true } } : state);

/** しばらく休む。 @param {any} state */
export const pauseToday = (state) => holdTodayNews({ ...state, schedule: { ...state.schedule, paused: true } });
/**
 * 休みをやめて、今日から日程を引き直す。時計を進めたまま戻していたときも、ここで今の日付に合わせ直す(D:4-5)。
 * @param {any} state @param {string} today
 */
export const resumeToday = (state, today) => {
  const schedule = restartSchedule(state.schedule, state.last?.day === today ? addDays(today, 1) : today);
  return { ...state, schedule: { ...schedule, lastSeen: today } };
};

/** 対局の曜日を変える。 @param {any} state @param {{ weekday: number, today: string }} options */
export const setTodayWeekday = (state, { weekday, today }) => holdTodayNews({
  ...state, schedule: changeWeekday(state.schedule, { weekday, today, previous: state.previousDate, playedOn: state.last?.day ?? null }),
});

/** 助言・閃き・待ったを変える(次の期にも残す)。 @param {any} state @param {{ coachLevel?: string, hintLimit?: number, undoLimit?: number }} change */
export const setTodaySettings = (state, change) => ({
  ...state, settings: { ...state.settings, ...change }, run: state.run ? { ...state.run, settings: { ...state.run.settings, ...change } } : null,
});

/** 難易度を変える。ここまでの勝ち負けはそのまま、相手のLvだけを付け直す。 @param {any} state @param {{ difficulty: number, world: any, userLevel?: number }} change */
export function retuneToday(state, { difficulty, world, userLevel = 20 }) {
  if (!state?.run) return state;
  const run = clone(state.run);
  const before = run.settings;
  run.settings = { ...before, difficulty, world };
  for (const player of Object.values(run.players)) {
    // 羽音の「一度負けた相手には強くなる」などの上乗せは残す。本物の世界の善彦はいつもいちばん上。
    const extra = isRealWorld(before.world) && player.story === YOSHIHIKO ? 0 : player.level - seasonLevelFor(player.rating, before, userLevel);
    player.level = isRealWorld(world) && player.story === YOSHIHIKO ? MAX_CPU_LEVEL
      : Math.min(MAX_CPU_LEVEL, Math.max(0, seasonLevelFor(player.rating, run.settings, userLevel) + extra));
  }
  return { ...state, run };
}

// ---- 画面が読む形

const scoreOf = (marks) => `${marks.filter(Boolean).length}勝${marks.filter((win) => !win).length}敗`;

/** 竜王への道(段ごとの結果と、いまいる段)。 @param {any} state */
function roadRows(state) {
  const { run } = state;
  const now = run.phase === 'ranking' ? 'ranking' : run.phase;
  const order = ['ranking', 'main', 'playoff', 'finals'];
  const rows = [
    { id: 'ranking', label: 'ランキング戦', note: '2勝で通過、2敗で敗退', text: run.ranking ? scoreOf(run.ranking.marks) : '通過済み' },
    { id: 'main', label: '決勝トーナメント', note: '1局勝負', text: run.main ? (run.main.win ? '1勝' : '1敗') : '' },
    { id: 'playoff', label: '挑戦者決定三番勝負', note: '先に2勝', text: run.playoff ? scoreOf(phaseMarks(run, 'playoff')) : '' },
    { id: 'finals', label: '竜王戦七番勝負', note: run.mode === 'defense' ? '先に4勝で防衛' : '先に4勝', text: run.finals ? (run.finals.games.length ? scoreOf(phaseMarks(run, 'finals')) : '開幕') : '' },
  ];
  return rows.filter(({ id }) => run.mode !== 'defense' || id === 'finals').map((row) => {
    const at = order.indexOf(row.id) - order.indexOf(now);
    return { ...row, state: at < 0 ? 'done' : at === 0 ? 'now' : 'later' };
  });
}

/** @param {any} state */
export function describeToday(state) {
  if (!state?.run) return null;
  const { run } = state;
  const { pending } = run;
  const opponent = pending ? run.players[pending.opponentId] : null;
  return {
    no: run.no, mode: run.mode, phase: run.phase, result: run.result, settings: run.settings, champion: Boolean(state.champion), reigns: state.reigns ?? 0,
    pending: pending ? { ...pending, opponent } : null,
    marks: pending ? phaseMarks(run, pending.phase) : [],
    road: roadRows(state),
    schedule: state.schedule, last: state.last, proxy: state.proxy,
  };
}

// ---- 節目の場面(8章の4)

/**
 * 節目の局の場面のファイルの名前(src/story/scenes/<名前>.md)。七番勝負の第1局・勝てば竜王の局・最終局。節目でなければ空。
 * 台本はユーザーが書く。ファイルがなければ、場面は飛ばす。
 * @param {any} run
 */
export function todaySceneId(run) {
  const pending = run?.pending;
  if (!pending || pending.phase !== 'finals') return '';
  const head = run.mode === 'defense' ? 'today-defense' : 'today-finals';
  if (pending.stakes?.final) return `${head}-last`;
  if (pending.stakes?.crown) return `${head}-reach`;
  return pending.gameNo === 1 ? `${head}-open` : '';
}
/** その節目の場面を、この期でもう見たか(準備のシートを開き直しても、くり返さない)。 @param {any} state @param {string} id */
export const todaySceneSeen = (state, id) => (state?.run?.scenes ?? []).includes(id);
/** @param {any} state @param {string} id */
export const seeTodayScene = (state, id) => (state?.run && !todaySceneSeen(state, id) ? { ...state, run: { ...state.run, scenes: [...(state.run.scenes ?? []), id] } } : state);

// ---- 保存

/** @param {Storage | null | undefined} storage */
export function loadTodayMatch(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(TODAY_MATCH_KEY) ?? 'null');
    if (parsed?.version !== TODAY_MATCH_VERSION || !isDay(parsed.schedule?.date) || !isDay(parsed.schedule?.following) || !isDay(parsed.schedule?.lastSeen)) return null;
    if (parsed.run && parsed.run.phase !== 'done' && !parsed.run.players?.[parsed.run.pending?.opponentId]) return { ...parsed, run: null };
    return repairNews(parsed);
  } catch {
    return null;
  }
}

/** @param {Storage | null | undefined} storage @param {any} state */
export function saveTodayMatch(storage, state) {
  try {
    if (state) storage?.setItem(TODAY_MATCH_KEY, JSON.stringify(state));
    else storage?.removeItem(TODAY_MATCH_KEY);
  } catch {
    // 保存できない環境でも、このページを開いているあいだは続けられる。
  }
}
