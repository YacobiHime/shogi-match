// 今日の対局(docs/design/today-match-design.md)。現実の日付で、週に1局ずつ進む短い竜王戦と名人戦。1つの期が終わると、次は別の棋戦。棋戦の形・記録・分身の代わりの1局・保存。
// 相手の強さは、今の竜王戦と同じ世界の物差しで決める。記録は今の竜王戦と分ける(名簿は読むだけで、書き換えない)。画面に依存しない。

import { USER_ID, seasonLevelFor, seasonPlayerOf } from '../ryuo/ryuo.mjs';
import { createRng } from '../ryuo/ryuo-random.mjs';
import { pickGameStyle } from '../ryuo/ryuo-repertoire.mjs';
import { gameRecordOf, simulateMemberGame } from '../ryuo/ryuo-simulation.mjs';
import { YOSHIHIKO } from '../ryuo/ryuo-story.mjs';
import { MAX_CPU_LEVEL, isRealWorld } from '../ryuo/ryuo-strength.mjs';
import { levelRating } from '../../skill/player-rating.mjs';
import { TODAY_WORLD_SPREAD } from './today-draw.mjs';
import { TODAY_EVENTS, eventAfter, eventOf } from './today-events.mjs';
import { epilogueOf, holdTodayNews, openRound, planTodayNews, repairNews, seasonEpilogue, withEpilogue } from './today-news.mjs';
import { addDays, advanceSchedule, changeWeekday, createSchedule, effectiveDay, isDay, restartSchedule, scheduleState } from './today-schedule.mjs';

export { TODAY_WORLD_SPREAD };
export const TODAY_MATCH_KEY = 'yacobihime:shogi-match:today-match:v1';
export const TODAY_MATCH_VERSION = 1;

/** 終わった期の記録を残す数。 */
const HISTORY_LIMIT = 30;

export const DEFAULT_TODAY_SETTINGS = Object.freeze({ coachLevel: 'detailed', hintLimit: 3, undoLimit: 3 });

const clone = (value) => JSON.parse(JSON.stringify(value));
const flip = (color) => (color === 'black' ? 'white' : 'black');

/**
 * 1局の結果で決まったこと。pass: ランキング戦の通過、main: 決勝トーナメントの勝ち、challenger: 挑戦者、crown: 竜王、defend: 防衛、
 * out: 敗退、finals-lost: 七番勝負の負け、title-lost: 竜王を失った。どれでもなければ空。
 * 名人戦では、challengerは順位戦の1位、crownは名人。
 * @typedef {'' | 'pass' | 'main' | 'challenger' | 'crown' | 'defend' | 'out' | 'finals-lost' | 'title-lost'} TodayStep
 */

// ---- 期

/** 次の一局。 @param {any} run @param {{ next(): number }} rng */
function setPending(run, rng) {
  const { rules } = eventOf(run);
  const { last, ...game } = rules.next(run);
  let color = rng.next() < 0.5 ? 'black' : 'white';
  if (last) color = flip(last);
  const opponent = run.players[game.opponentId];
  const style = opponent.repertoire ? pickGameStyle(rng, opponent.repertoire, { color: flip(color) }) : opponent.style;
  run.pending = { ...game, event: run.event, color, style, need: game.kind === 'game' ? 0 : run[run.phase].need };
  // 賭けているもの。winとloseは準備のシート、goalとbossは対局の舞台(match-stage.mjs)が使う。finalは最終局、crownは勝てばタイトル(節目の場面)。
  run.pending.stakes = rules.stakes(run);
}

/** 期が終わったあと(まだ始めていないとき)の、次の期の棋戦と形。 @param {any} state @returns {{ event: string, mode: 'challenge' | 'defense' }} */
export function nextTodaySeason(state) {
  const before = state.run ?? state.history?.at(-1);
  const event = before ? eventAfter(before) : 'ryuo';
  return { event, mode: TODAY_EVENTS[event].rules.career(state).champion ? 'defense' : 'challenge' };
}

/** @typedef {{ roster: any, world: { difficulty: number, world: number | undefined }, userLevel: number, seed?: number }} SeasonOptions worldは今の大会の世界の物差し */

/**
 * 次の期を始める。竜王・名人なら防衛戦の七番勝負から。前の期とは別の棋戦になる。選び直してしまっておいた期(shelf)があれば、その続きから。
 * @param {any} state @param {SeasonOptions & { event?: string }} options
 */
export function beginTodaySeason(state, { event = nextTodaySeason(state).event, ...season }) {
  const past = epilogueOf(state.run);
  return state.shelf?.event === event ? unshelve(state, past, season, !state.run) : createSeason(state, event, past, season, !state.run);
}

/** @param {any} state @param {string} event @param {import('./today-news.mjs').PastNews} past @param {SeasonOptions} season @param {boolean} held 区切りの途中から始めるか */
function createSeason(state, event, past, { roster: list, world, userLevel, seed = Date.now() }, held) {
  const { rules, news, title } = TODAY_EVENTS[event];
  const rng = createRng(seed);
  const { mode, roster, opponents, members, holder, ahead = null, stage, keep } = rules.begin(state, { roster: list, rng, seed });
  const settings = { ...DEFAULT_TODAY_SETTINGS, ...state.settings, difficulty: world.difficulty, world: world.world, worldSpread: TODAY_WORLD_SPREAD, byoyomi: 0 };
  // 相手の肩書は、今の竜王戦などのタイトルでなく、この棋戦のタイトルに付ける。
  const players = Object.fromEntries(members.map((id) => [id, { ...seasonPlayerOf(roster, id, settings, userLevel), dan: id === holder ? title : roster.players[id].dan }]));
  const no = rules.career(state).no + 1;
  const run = { id: seed, event, no, mode, settings, players, opponents, ...stage, userGames: [], result: null, pending: null, rng: 0 };
  setPending(run, rng);
  run.rng = rng.state;
  const created = news.create(roster, run, { ahead, past, held });
  return { ...rules.setNo({ ...state, ...keep }, no), run: { ...run, news: past.log.length ? { ...created, log: [...past.log, ...created.log] } : created } };
}

/** しまっておいた期の続き。相手と番号はそのままで、強さと助言の設定だけを今に合わせる。 @param {any} state @param {import('./today-news.mjs').PastNews} past @param {SeasonOptions} season @param {boolean} held */
function unshelve(state, past, { world, userLevel }, held) {
  const { shelf, ...rest } = state;
  const { run } = retuneToday({ run: { ...shelf.run, settings: { ...shelf.run.settings, ...state.settings } } }, { difficulty: world.difficulty, world: world.world, userLevel });
  return { ...rest, run: { ...run, news: withEpilogue(run.news, past, held) } };
}

/** 今の期の棋戦を選び直せるか(期の1局目を指すまで)。 @param {any} state */
export const canSwitchToday = (state) => Boolean(state?.run && state.run.phase !== 'done' && !state.run.userGames.length);

/**
 * 今の期の棋戦を選び直す。替わるのはこの期だけで、今の期はしまっておき、もう一度選び直すか、次にその棋戦になったときに続きから始める。日程は動かさない。
 * @param {any} state @param {SeasonOptions & { today: string }} options
 */
export function switchTodayEvent(state, { today, ...season }) {
  if (!canSwitchToday(state)) return state;
  const { shelf, ...rest } = state;
  const event = eventAfter(state.run);
  // 前の期のそのあとの知らせは、棋戦を替えても続ける。
  const kept = holdTodayNews(rest);
  const past = epilogueOf(kept.run);
  const next = shelf?.event === event ? unshelve({ ...kept, shelf }, past, season, true) : createSeason(kept, event, past, season, true);
  return planTodayNews({ ...next, shelf: { event: eventOf(state.run).id, run: { ...kept.run, news: withEpilogue(kept.run.news, { games: [], cast: {}, log: [] }, true) } } }, { roster: season.roster, today });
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
  const { rules } = eventOf(run);
  const win = outcome === 'win';
  const rng = createRng(run.rng);
  run.userGames.push({ phase: pending.phase, gameNo: pending.gameNo, label: pending.label, opponentId: pending.opponentId, color: pending.color, win, day, ...(proxy ? { proxy } : {}) });
  const step = rules.record(next, {
    win, game: game ?? { black: pending.color === 'black' ? USER_ID : pending.opponentId },
    finish(result) {
      run.phase = 'done';
      const wins = run.userGames.filter((/** @type {any} */ item) => item.win).length;
      run.result = { outcome: result, wins, losses: run.userGames.length - wins };
      next.history = [...(next.history ?? []), { event: run.event, no: run.no, mode: run.mode, ...run.result }].slice(-HISTORY_LIMIT);
    },
  });
  if (run.phase === 'done') run.pending = null;
  else setPending(run, rng);
  run.rng = rng.state;
  const closing = rules.closing?.(run, pending.phase) ?? null;
  next.last = {
    day, win, step, proxy, event: run.event, no: run.no, mode: run.mode, phase: pending.phase, round: pending.round, gameNo: pending.gameNo, label: pending.label,
    opponent: run.players[pending.opponentId].name, marks: rules.marks(run, pending.phase), ...(closing ? { closing } : {}),
  };
  next.previousDate = next.schedule.date;
  // 防衛戦の前の週は休み(挑戦者が決まる週)。
  next.schedule = advanceSchedule(next.schedule, { day, skip: run.phase === 'done' && nextTodaySeason(next).mode === 'defense' ? 1 : 0 });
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
    event: run.event, no: run.no, marks: next.last.marks, step: next.last.step, kind: pending.kind, game, players: { user, rival },
    ...(next.last.closing ? { closing: next.last.closing } : {}),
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
    else next = openRound(next);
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
export const pauseToday = (state) => ({ ...holdTodayNews(state), schedule: { ...state.schedule, paused: true } });
/**
 * 休みをやめて、今日から日程を引き直す。時計を進めたまま戻していたときも、ここで今の日付に合わせ直す(D:4-5)。
 * @param {any} state @param {string} today
 */
export const resumeToday = (state, today) => {
  const schedule = restartSchedule(state.schedule, state.last?.day === today ? addDays(today, 1) : today);
  return { ...state, schedule: { ...schedule, lastSeen: today } };
};

/** 対局の曜日を変える。 @param {any} state @param {{ weekday: number, today: string }} options */
export const setTodayWeekday = (state, { weekday, today }) => ({
  ...holdTodayNews(state), schedule: changeWeekday(state.schedule, { weekday, today, previous: state.previousDate, playedOn: state.last?.day ?? null }),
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

/** タイトルへの道(段ごとの結果と、いまいる段)。防衛戦は七番勝負だけ。 @param {any} run */
function roadRows(run) {
  const rows = eventOf(run).rules.road(run);
  const now = rows.findIndex(({ id }) => id === run.phase);
  return rows.map((row, index) => ({ ...row, state: index < now ? 'done' : index === now ? 'now' : 'later' })).filter(({ id }) => run.mode !== 'defense' || id === 'finals');
}

/** @param {any} state */
export function describeToday(state) {
  if (!state?.run) return null;
  const { run } = state;
  const { pending } = run;
  const { rules } = eventOf(run);
  const opponent = pending ? run.players[pending.opponentId] : null;
  return {
    ...rules.career(state), event: run.event ?? 'ryuo', no: run.no, mode: run.mode, phase: run.phase, result: run.result, settings: run.settings,
    pending: pending ? { ...pending, opponent } : null,
    marks: pending ? rules.marks(run, pending.phase) : [],
    road: roadRows(run),
    // 持っているタイトルと、この期の棋戦を選び直せるか(名前は、選び直したあとの棋戦)。
    titles: Object.values(TODAY_EVENTS).filter((item) => item.rules.career(state).champion).map(({ title }) => title),
    other: canSwitchToday(state) ? TODAY_EVENTS[eventAfter(run)].name : '',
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
  const { scenes } = eventOf(run);
  const head = run.mode === 'defense' ? scenes.defense : scenes.challenge;
  if (pending.stakes?.final) return `${head}-last`;
  if (pending.stakes?.crown) return `${head}-reach`;
  return pending.gameNo === 1 ? `${head}-open` : '';
}
/** その節目の場面を、この期でもう見たか(準備のシートを開き直しても、くり返さない)。 @param {any} state @param {string} id */
export const todaySceneSeen = (state, id) => (state?.run?.scenes ?? []).includes(id);
/** @param {any} state @param {string} id */
export const seeTodayScene = (state, id) => (state?.run && !todaySceneSeen(state, id) ? { ...state, run: { ...state.run, scenes: [...(state.run.scenes ?? []), id] } } : state);

// ---- 保存

/** 続きから進められる期か。 @param {any} run */
const usableRun = (run) => (run.phase === 'done' || Boolean(run.players?.[run.pending?.opponentId])) && (eventOf(run).rules.usable?.(run) ?? true);

/** @param {Storage | null | undefined} storage */
export function loadTodayMatch(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(TODAY_MATCH_KEY) ?? 'null');
    if (parsed?.version !== TODAY_MATCH_VERSION || !isDay(parsed.schedule?.date) || !isDay(parsed.schedule?.following) || !isDay(parsed.schedule?.lastSeen)) return null;
    if (parsed.shelf && !(TODAY_EVENTS[parsed.shelf.event] && parsed.shelf.run && usableRun(parsed.shelf.run))) delete parsed.shelf;
    if (parsed.run && !usableRun(parsed.run)) return { ...parsed, run: null };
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
