// 今日の対局の、ほかの棋士の結果(docs/design/today-match-design.mdの10章)。棋戦に共通の、知らせを出す日と、出た知らせ。
// 期の始めに決まっている相手が勝ち残る表は棋戦ごと(today-ryuo-news.mjs)。言葉とシートの中身はtoday-news-view.mjs。画面と保存に依存しない。

import { eventOf } from './today-events.mjs';
import { createAhead, leadsTo } from './today-ryuo-news.mjs';
import { addDays, daysBetween, effectiveDay, laterDay } from './today-schedule.mjs';

export { leadsTo, tableWinner, yourTable } from './today-ryuo-news.mjs';

/** 番勝負のあいだに進める、来期のランキング戦の知らせの数(1つの区切りで)。来期の決勝は、次の期の始めに残す。 */
const AHEAD_QUOTA = 4;
/** 札に出すのは、この日数の中の知らせまで。 */
const FRESH_DAYS = 7;

/**
 * 知らせに出る1局。tableは表(own: あなたの組・k: 6組・m: 2組か3組・p: 1組・side: 決勝トーナメント・playoff: 三番勝負・junni: 順位戦・last: 前の期のその後)。
 * labelは対局の名前(組の表のほか)。atは進む順。slotは、あなたの何局目の前までに決まっていないとおかしいか(own だけ)。metは、前の期にあなたが指した局の名前。
 * champは決まった挑戦者(勝った人と違うことがある)、versusは勝ち負けでなく「挑戦した」という知らせ、fromは前の期のその後の、その期。peopleはそのときの棋士の写し(棋戦で肩書が違うので、castと分ける)。
 * @typedef {{ id: string, table: string, round: number, index: number, at: number, win: string, lose: string, slot?: number, label?: string, score?: string, decides?: boolean, champ?: string, versus?: boolean, from?: { event: string, no: number }, people?: { win: NewsPerson, lose: NewsPerson }, met?: Record<string, string> }} NewsGame
 * @typedef {import('./today-draw.mjs').NewsPerson} NewsPerson
 * castは知らせに出る棋士の写し(名簿が変わっても、出た名前のまま)。logは出す日を決めた知らせ。slotは、日を決めた区切り(期の中の対局の数)。heldは、区切りの途中から決め直すか。
 * openは、日が来たので全部が表に入ったあとで日程を動かした区切り(順位戦。出た結果を引っこめないため)。
 * @typedef {{ cast: Record<string, NewsPerson>, groups: Record<string, number>, games: NewsGame[], log: { id: string, day: string }[], slot?: number | null, held?: boolean, open?: number }} TodayNews
 * @typedef {{ games: NewsGame[], cast: Record<string, NewsPerson>, log: { id: string, day: string }[] }} PastNews 前の期のその後
 *
 * 棋戦ごとの決まり。createは期の始めの表、growはあなたの結果で決まった対局を足す、epilogueは終わった期のその後、timingは次の対局までに
 * 決まっていないとおかしいか、quotaは1つの区切りに出す数、weightは日が足りないときに残す順、seriesTimeは来期のランキング戦を進めるか。
 * @typedef {{
 *   create: (roster: any, run: any, options?: { ahead?: any, past?: { games: NewsGame[], cast: Record<string, NewsPerson> }, held?: boolean }) => TodayNews,
 *   grow: (run: any, news: TodayNews) => TodayNews,
 *   epilogue: (run: any) => { games: NewsGame[], cast: Record<string, NewsPerson> },
 *   timing: (run: any, game: NewsGame) => 'due' | 'past' | 'later',
 *   quota: (run: any, days: number) => number,
 *   weight: (game: NewsGame) => number,
 *   seriesTime: (run: any) => boolean,
 * }} NewsRules
 */

/** @param {any} run */
const rulesOf = (run) => eventOf(run).news;
/** その対局は、次のあなたの対局までに決まっていないとおかしいか(due)、もう決まったはずか(past)、まだ先か(later)。 @param {any} run @param {NewsGame} game */
export const newsTiming = (run, game) => rulesOf(run).timing(run, game);
/** 終わった期の、そのあと(だれが挑戦して、タイトルがどうなったか)。期がなければ空。 @param {any} run @returns {{ games: NewsGame[], cast: Record<string, NewsPerson> }} */
export function seasonEpilogue(run) {
  if (run?.phase !== 'done') return { games: [], cast: {} };
  const { games, cast } = rulesOf(run).epilogue(run);
  return { cast, games: games.map((game) => ({ ...game, from: { event: eventOf(run).id, no: run.no }, people: { win: cast[game.win], lose: cast[game.lose] } })) };
}
/**
 * 次に始める期へ渡す、前の期のその後。いまの期がまだ1局も指していなければ(棋戦の選び直し)、その期が受け継いでいたものを、出した日ごと渡す。
 * @param {any} run @returns {PastNews}
 */
export function epilogueOf(run) {
  if (run?.phase === 'done' || !run?.news) return { ...seasonEpilogue(run), log: [] };
  const games = run.news.games.filter((/** @type {NewsGame} */ { table }) => table === 'last');
  const ids = new Set(games.map((/** @type {NewsGame} */ { id }) => id));
  const people = games.flatMap((/** @type {NewsGame} */ { win, lose }) => [win, lose]);
  return {
    games: games.map((/** @type {NewsGame} */ game) => ({ ...game, from: game.from ?? { event: 'ryuo', no: run.no - 1 }, people: game.people ?? { win: run.news.cast[game.win], lose: run.news.cast[game.lose] } })),
    cast: Object.fromEntries(people.map((/** @type {string} */ id) => [id, run.news.cast[id]])), log: run.news.log.filter((/** @type {{ id: string }} */ { id }) => ids.has(id)),
  };
}
/** しまっておいた期の知らせの、前の期のその後を入れ替える。 @param {TodayNews | undefined} news @param {PastNews} past @param {boolean} held */
export function withEpilogue(news, past, held) {
  if (!news) return news;
  const games = news.games.filter(({ table }) => table !== 'last');
  const ids = new Set(games.map(({ id }) => id));
  return { ...news, cast: { ...past.cast, ...news.cast }, games: [...past.games, ...games], log: [...past.log, ...news.log.filter(({ id }) => ids.has(id))], slot: null, held };
}

// ---- 出す日を決める

/** まだ出していない対局(先の対局をもう出したものは除く)。 @param {TodayNews} news */
function unsent(news) {
  const sent = new Set(news.log.map(({ id }) => id));
  const later = news.games.filter(({ id }) => sent.has(id));
  return news.games.filter((game) => !sent.has(game.id) && !later.some((other) => leadsTo(game, other)));
}

/** @param {any} state @param {(news: TodayNews) => TodayNews} change */
const changeNews = (state, change) => ({
  ...state, run: { ...state.run, news: change(state.run.news) }, ...(state.ahead ? { ahead: change(state.ahead) } : {}),
});
const cutLog = (/** @type {TodayNews} */ news, /** @type {string} */ day) => (news.log.some((entry) => entry.day > day) ? { ...news, log: news.log.filter((entry) => entry.day <= day) } : news);

/**
 * 前の対局の次の日から、次の対局の前の日までの、どの日にどの知らせを出すかを決める。区切りごとに1度だけ決め、あとは変えない。
 * 知らせのない前からの保存には、いま決まっている相手から表を作る。決めることがなければ、同じものを返す。
 * @param {any} state @param {{ roster: any, today: string, since?: string }} options sinceは、この日より後に出す(はじめて始めた日)
 */
export function planTodayNews(state, { roster, today, since }) {
  const { run, schedule } = state ?? {};
  if (!run || run.phase === 'done' || schedule.paused || !roster?.players) return state;
  const slot = run.userGames.length;
  if (run.news?.slot === slot) return state;
  const rules = rulesOf(run);
  let next = run.news ? state : { ...state, run: { ...run, news: rules.create(roster, run) } };
  // 来期の竜王戦のランキング戦。通過していて、次の竜王戦の期がまだ始まっていないとき(選び直してしまってある期もない)だけ作れる。
  if (rules.seriesTime(run) && state.passed && !state.shelf && state.ahead?.no !== (state.no ?? 0) + 1) next = { ...next, ahead: createAhead(next, roster) };
  const yesterday = addDays(today, -1);
  const played = state.last && state.last.day <= today ? state.last.day : null;
  let from = since ?? played ?? yesterday;
  if (!since && next.run.news.held) {
    // 区切りの途中から決め直すときは、出した知らせのあとの日から(時計を戻していたら、先の日付の知らせも戻す)。
    next = changeNews(next, (news) => cutLog(news, today));
    const days = [...next.run.news.log, ...(next.ahead?.log ?? [])].map(({ day }) => day);
    from = laterDay(yesterday, played, ...days);
  }
  // 前の区切りで出す日の来なかった知らせは、いったん戻す。
  next = changeNews(next, (news) => cutLog(news, from));
  const news = rules.grow(next.run, next.run.news);
  const days = Math.max(0, daysBetween(from, schedule.date) - 1);
  const free = unsent(news);
  const picked = free.filter((game) => rules.timing(run, game) === 'due').sort((a, b) => rules.weight(b) - rules.weight(a) || a.at - b.at).slice(0, days);
  const quota = Math.min(days, rules.quota(run, days));
  picked.push(...free.filter((game) => rules.timing(run, game) === 'later').slice(0, Math.max(0, quota - picked.length)));
  picked.sort((a, b) => a.at - b.at);
  // 番勝負のあいだは、空いた日に来期のランキング戦を進める(決勝の前まで)。
  const ahead = rules.seriesTime(run) && next.ahead ? unsent(next.ahead).filter(({ round }) => round < 3).slice(0, Math.max(0, Math.min(days, AHEAD_QUOTA) - picked.length)) : [];
  const total = picked.length + ahead.length;
  const dated = (/** @type {NewsGame[]} */ games, /** @type {number} */ offset) => games.map(({ id }, index) => ({ id, day: addDays(from, 1 + Math.floor(((index + offset) * days) / total)) }));
  return {
    ...next,
    run: { ...next.run, news: { ...news, log: [...news.log, ...dated(picked, 0)], slot, held: false } },
    ...(next.ahead ? { ahead: { ...next.ahead, log: [...next.ahead.log, ...dated(ahead, picked.length)] } } : {}),
  };
}

/** 区切りの途中で止める。まだ出していない知らせを戻し、再開したとき・曜日を変えたときに日を決め直す。 @param {any} state */
export function holdTodayNews(state) {
  if (!state?.run?.news) return state;
  const { date, lastSeen } = state.schedule;
  const next = changeNews(lastSeen >= date ? openRound(state) : state, (news) => cutLog(news, lastSeen));
  return { ...next, run: { ...next.run, news: { ...next.run.news, slot: null, held: true } } };
}

/** 対局の日が来て順位表に全部入ったあとで、日程を動かす。先の日付になっても、出た結果を引っこめない。 @param {any} state */
export const openRound = (state) => (state.run?.news && state.run.league ? { ...state, run: { ...state.run, news: { ...state.run.news, open: state.run.userGames.length } } } : state);

// ---- 出た知らせ

/**
 * 出た知らせ。古い順。winnerとloserは棋士の写し、groupは組の番号、aheadは来期の竜王戦、keyは見たかどうかの目印。eventは棋戦、crossはいまの期と違う棋戦か。
 * @typedef {NewsGame & { event: string, cross: boolean, no: number, day: string, ahead: boolean, key: string, group: number, winner: NewsPerson, loser: NewsPerson }} NewsEntry
 * @param {any} state @param {string} today @returns {NewsEntry[]}
 */
export function publishedNews(state, today) {
  if (!state?.run?.news) return [];
  const now = effectiveDay(state.schedule, today);
  const current = eventOf(state.run).id;
  /** @param {TodayNews | null | undefined} news @param {{ event: string, no: number }} season @param {boolean} ahead @returns {NewsEntry[]} */
  const read = (news, season, ahead) => (news?.log ?? []).filter(({ day }) => day <= now).flatMap(({ id, day }) => {
    const game = news?.games.find((item) => item.id === id);
    const winner = game?.people?.win ?? news?.cast[game?.win ?? ''];
    const loser = game?.people?.lose ?? news?.cast[game?.lose ?? ''];
    if (!game || !winner || !loser) return [];
    // 前の期のその後は、その期の番号で言う(前の版の保存は、同じ棋戦の1つ前の期)。
    const { event, no } = game.from ?? (game.table === 'last' ? { event: season.event, no: season.no - 1 } : season);
    const key = game.from ? `last-${event}-${no}:${id}` : `${season.event === 'ryuo' ? '' : `${season.event}-`}${season.no}:${id}`;
    return [{ ...game, event, cross: event !== current, no, day, ahead, key, group: news?.groups[game.table] ?? 0, winner, loser }];
  });
  return [...read(state.run.news, { event: current, no: state.run.no }, false), ...read(state.ahead, { event: 'ryuo', no: state.ahead?.no }, true)].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** ホームの札に出す知らせ。いちばん新しい1つだけで、見たあと・古いものは出さない(古いものへ戻って出すこともしない)。 @param {any} state @param {string} today @returns {NewsEntry | null} */
export function freshNews(state, today) {
  const entry = publishedNews(state, today).at(-1);
  return entry && entry.key !== state.newsSeen && daysBetween(entry.day, effectiveDay(state.schedule, today)) < FRESH_DAYS ? entry : null;
}

/** いちばん新しい知らせを見た。 @param {any} state @param {string} today */
export function seeTodayNews(state, today) {
  const key = publishedNews(state, today).at(-1)?.key;
  return key && key !== state.newsSeen ? { ...state, newsSeen: key } : state;
}

/** 壊れた知らせは捨てる(次に開いたときに作り直す)。対局の記録は残す。 @param {any} state */
export function repairNews(state) {
  const broken = (/** @type {any} */ news) => Boolean(news) && !(Array.isArray(news.games) && Array.isArray(news.log) && news.cast && news.groups);
  let next = state;
  if (broken(next.run?.news)) next = { ...next, run: { ...next.run, news: undefined } };
  if (broken(next.ahead) || (next.ahead && !next.ahead.opponents)) next = { ...next, ahead: null };
  return next;
}
