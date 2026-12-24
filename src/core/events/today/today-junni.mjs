// 今日の対局の名人戦の順位戦(docs/design/today-match-design.mdの11-3・11-4)。6人の総当たりの表・見通し・ほかの棋士の結果。
// ほかの棋士の結果は期の始めに全部決めて表に持ち、知らせに出た分だけを見せる。だから、知らせと表は食い違わない。画面と保存に依存しない。

import { createRng } from '../ryuo/ryuo-random.mjs';
import { USER_ID } from '../ryuo/ryuo.mjs';
import { winProbability } from '../ryuo/ryuo-strength.mjs';
import { newsName, personOf, seededRng, seriesLosses } from './today-draw.mjs';
import { effectiveDay } from './today-schedule.mjs';

/** 順位戦の人数(総当たりなので、回戦は1つ少ない)。 */
export const JUNNI_SIZE = 6;
export const JUNNI_ROUNDS = JUNNI_SIZE - 1;

/**
 * 順位戦の表。orderは期の始めの順位(1位から。あなたはUSER_ID)、rivalsはあなたが回戦ごとに当たる相手(防衛戦の期は空)、
 * gamesはほかの棋士どうしの対局(全部の回戦。防衛戦の期は全員の対局)。
 * @typedef {{ id: string, round: number, win: string, lose: string }} JunniGame
 * @typedef {{ order: string[], rivals: string[], games: JunniGame[] }} JunniLeague
 */

// ---- 表を作る

/** ほかの棋士の結果を引き直す回数(下の条件に合うまで)。 */
const DRAW_TRIES = 200;

/**
 * 総当たりの組み合わせ。軸の1人(あなた。防衛戦の期は1位)がothersと順に当たり、残る4人は2組に分かれて、5回戦で全員と1回ずつ当たる。
 * @param {string[]} others 軸の人が回戦ごとに当たる5人 @param {string | null} pivot 軸の人の対局も作るとき、その人
 * @returns {{ round: number, a: string, b: string }[]}
 */
function pairings(others, pivot) {
  return others.flatMap((rival, index) => {
    const at = (/** @type {number} */ step) => others[(index + step) % others.length];
    return [...(pivot ? [[pivot, rival]] : []), [at(1), at(4)], [at(2), at(3)]].map(([a, b]) => ({ round: index + 1, a, b }));
  });
}

/**
 * 順位戦の表を作る。ほかの棋士の結果は、棋士の強さで決める。
 * notFirstの人(羽音)は、あなたの勝ち負けがどうなっても1位にならないように決める(10-6。物語の大事な場面を、知らせで先に使わない)。
 * @param {{ order: string[], rivals?: string[], ratings: Record<string, number>, rng: { next(): number }, notFirst?: string | null }} options
 * @returns {JunniLeague}
 */
export function createJunni({ order, rivals = [], ratings, rng, notFirst = null }) {
  const others = rivals.length ? rivals : order.slice(1);
  const pairs = pairings(others, rivals.length ? null : order[0]);
  /** @param {(a: string, b: string) => boolean} first @returns {JunniLeague} */
  const deal = (first) => ({
    order, rivals,
    games: pairs.map(({ round, a, b }, index) => ({ id: `junni:${round}:${index}`, round, ...(first(a, b) ? { win: a, lose: b } : { win: b, lose: a }) })),
  });
  const byStrength = (/** @type {string} */ a, /** @type {string} */ b) => rng.next() < winProbability(ratings[a], ratings[b]);
  for (let turn = 0; turn < DRAW_TRIES; turn += 1) {
    const league = deal(byStrength);
    if (!notFirst || !canBeFirst(league, notFirst)) return league;
  }
  return deal((a, b) => (b === notFirst ? true : a === notFirst ? false : byStrength(a, b)));
}
/** あなたの勝ち負けのどれかで、その人が1位になるか。 @param {JunniLeague} league @param {string} id */
function canBeFirst(league, id) {
  for (let mask = 0; mask < 2 ** league.rivals.length; mask += 1) {
    if (junniFirst(league, league.rivals.map((_, index) => Boolean((mask >> index) & 1))) === id) return true;
  }
  return false;
}

// ---- 順位表

/**
 * 順位表の1行。placeはいまの順位、rankは期の始めの順位、marksは回戦ごとの勝ち負け(まだならnull)。
 * @typedef {{ id: string, place: number, rank: number, you: boolean, marks: (boolean | null)[], wins: number, losses: number }} JunniRow
 * 同じ勝ち数なら、負けの少ない人(まだ指していない人)、期の始めの順位が上の人の順。
 * @param {JunniLeague} league @param {boolean[]} marks あなたの勝ち負け(回戦の順) @param {JunniGame[]} [games] 表に入れるほかの対局(省くと全部)
 * @returns {JunniRow[]}
 */
export function junniTable({ order, rivals, games: every }, marks, games = every) {
  const rows = order.map((id, index) => ({ id, place: 0, rank: index + 1, you: id === USER_ID, marks: Array.from({ length: JUNNI_ROUNDS }, () => /** @type {boolean | null} */ (null)), wins: 0, losses: 0 }));
  /** @param {string} id @param {number} round @param {boolean} win */
  const put = (id, round, win) => {
    const row = rows.find((item) => item.id === id);
    if (!row) return;
    row.marks[round - 1] = win;
    row[win ? 'wins' : 'losses'] += 1;
  };
  games.forEach(({ round, win, lose }) => { put(win, round, true); put(lose, round, false); });
  marks.slice(0, rivals.length).forEach((win, index) => { put(USER_ID, index + 1, win); put(rivals[index], index + 1, !win); });
  return rows.sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.rank - b.rank).map((row, index) => ({ ...row, place: index + 1 }));
}
/** 全部の対局が終わったときの1位。 @param {JunniLeague} league @param {boolean[]} marks */
export const junniFirst = (league, marks) => junniTable(league, marks)[0].id;

// ---- 見通し

/**
 * 残りの対局の全部の場合を数えて、あなたの順位の範囲を出す(6人なので、いちばん多い始めでも32768通り)。
 * @param {JunniLeague} league @param {boolean[]} marks @param {JunniGame[]} games もう決まった、ほかの対局
 * @returns {{ best: number, worst: number }}
 */
export function junniRange({ order, rivals, games: every }, marks, games) {
  const at = (/** @type {string} */ id) => order.indexOf(id);
  const me = at(USER_ID);
  const wins = order.map(() => 0);
  games.forEach(({ win }) => { wins[at(win)] += 1; });
  marks.forEach((win, index) => { wins[win ? me : at(rivals[index])] += 1; });
  const known = new Set(games.map(({ id }) => id));
  const open = [...every.filter(({ id }) => !known.has(id)).map(({ win, lose }) => [at(win), at(lose)]), ...rivals.slice(marks.length).map((id) => [me, at(id)])];
  let best = order.length;
  let worst = 1;
  const walk = (/** @type {number} */ index) => {
    if (index === open.length) {
      let place = 1;
      for (let other = 0; other < wins.length; other += 1) if (other !== me && (wins[other] > wins[me] || (wins[other] === wins[me] && other < me))) place += 1;
      best = Math.min(best, place);
      worst = Math.max(worst, place);
      return;
    }
    for (const id of open[index]) {
      wins[id] += 1;
      walk(index + 1);
      wins[id] -= 1;
    }
  };
  walk(0);
  return { best, worst };
}

/**
 * あなたの対局が全部終わったあと、だれが負ければ1位か。残りが2局までのときに、全部の場合から言葉にできる条件を探す。
 * all: 全員が負ければ、any: だれか1人が負ければ。言葉にできなければnull。
 * @typedef {{ ids: string[], how: 'all' | 'any' }} JunniWait
 * @param {JunniLeague} league @param {boolean[]} marks @param {JunniGame[]} games @returns {JunniWait | null}
 */
export function junniWait(league, marks, games) {
  const known = new Set(games.map(({ id }) => id));
  const open = league.games.filter(({ id }) => !known.has(id));
  if (!open.length || open.length > 2) return null;
  const cases = Array.from({ length: 2 ** open.length }, (_, mask) => open.map((game, index) => ((mask >> index) & 1 ? { ...game, win: game.lose, lose: game.win } : game)));
  const lucky = cases.map((extra) => junniTable(league, marks, [...games, ...extra])[0].id === USER_ID);
  const people = open.map(({ win, lose }) => [win, lose]);
  /** @type {JunniWait[]} */
  const guesses = [
    ...people.flat().map((id) => ({ ids: [id], how: /** @type {'all'} */ ('all') })),
    ...(people.length === 2 ? people[0].flatMap((a) => people[1].flatMap((b) => [{ ids: [a, b], how: /** @type {'all'} */ ('all') }, { ids: [a, b], how: /** @type {'any'} */ ('any') }])) : []),
  ];
  const fits = ({ ids, how }) => cases.every((extra, index) => {
    const lost = ids.filter((id) => extra.some((game) => game.lose === id)).length;
    return lucky[index] === (how === 'all' ? lost === ids.length : lost > 0);
  });
  return guesses.find(fits) ?? null;
}

/**
 * 挑戦の見通し。sure: もう1位が決まった、next: 次に勝てばほかの結果に関係なく1位、own: 残りを全部勝てば1位、
 * wait: 勝ったうえで、ほかの結果しだい(次が最後の1局か、もう指し終えていれば、だれが負ければよいかも)、none: 挑戦はなくなった。
 * @typedef {{ kind: 'sure' | 'next' | 'own' | 'wait' | 'none', left: number, best: number, worst: number, wait: JunniWait | null }} JunniOutlook
 * @param {JunniLeague} league @param {boolean[]} marks @param {JunniGame[]} games @returns {JunniOutlook}
 */
export function junniOutlook(league, marks, games) {
  const range = junniRange(league, marks, games);
  const left = league.rivals.length - marks.length;
  const sure = (/** @type {number} */ wins) => junniRange(league, [...marks, ...Array(wins).fill(true)], games).worst === 1;
  /** @param {JunniOutlook['kind']} kind @param {JunniWait | null} [wait] @returns {JunniOutlook} */
  const make = (kind, wait = null) => ({ kind, left, ...range, wait });
  if (range.best > 1) return make('none');
  if (range.worst === 1) return make('sure');
  if (left && sure(1)) return make('next');
  if (left && sure(left)) return make('own');
  return make('wait', left > 1 ? null : junniWait(league, left ? [...marks, true] : marks, games));
}

// ---- 表に入れる対局

/** あなたの順位戦の勝ち負け(回戦の順)。 @param {any} run @returns {boolean[]} */
export const junniMarks = (run) => run.userGames.filter((/** @type {any} */ { phase }) => phase === 'junni').map((/** @type {any} */ { win }) => win);
/** その回戦までの、ほかの対局。 @param {JunniLeague} league @param {number} round */
export const gamesUntil = (league, round) => league.games.filter((game) => game.round <= round);

/**
 * いま表に入っている、ほかの対局。前の回戦までと、いまの回戦の知らせに出た分。次の対局の日が来たら、日が足りずに出せなかった分も入れる。
 * 最終局は一斉なので、あなたが指し終えたら全部入る。
 * @param {any} state @param {string} today @returns {JunniGame[]}
 */
export function shownGames(state, today) {
  const { run, schedule } = state;
  const { league, news } = run;
  const defense = run.mode === 'defense';
  const now = effectiveDay(schedule, today);
  // 防衛戦の期は、休みの週の最終局だけを知らせに出す。
  const played = defense ? JUNNI_ROUNDS : junniMarks(run).length;
  const over = defense ? run.userGames.length > 0 : played === JUNNI_ROUNDS;
  if (over || (!schedule.paused && now >= schedule.date) || news?.open === run.userGames.length) return gamesUntil(league, played);
  const told = new Set((news?.log ?? []).filter((/** @type {any} */ { day }) => day <= now).map((/** @type {any} */ { id }) => id));
  return gamesUntil(league, played).filter(({ id, round }) => round < played || told.has(id));
}

// ---- ほかの棋士の結果

/** @typedef {import('./today-news.mjs').NewsGame} NewsGame */
/** 回戦の名前。 @param {number} round */
export const roundName = (round) => (round === JUNNI_ROUNDS ? '最終局' : `${round}回戦`);

/**
 * 知らせに出す対局。挑戦の期は、最終局のほかの回戦(最終局は一斉に決まるので、知らせに出さない)。
 * 防衛戦の期は最終局だけで、挑戦者になる人の対局をあとに回し、そこで挑戦者が決まったと言う。
 * @param {any} run @returns {NewsGame[]}
 */
function newsGames({ mode, league }) {
  /** @param {JunniGame} game @param {number} index @returns {NewsGame} */
  const tell = ({ id, round, win, lose }, index) => ({ id, table: 'junni', round, index, at: round * 10 + index, win, lose, label: `順位戦 ${roundName(round)}` });
  if (mode !== 'defense') return league.games.filter((/** @type {JunniGame} */ { round }) => round < JUNNI_ROUNDS).map(tell);
  const first = junniFirst(league, []);
  const last = (/** @type {JunniGame} */ { win, lose }) => Number(win === first || lose === first);
  return league.games.filter((/** @type {JunniGame} */ { round }) => round === JUNNI_ROUNDS).sort((/** @type {JunniGame} */ a, /** @type {JunniGame} */ b) => last(a) - last(b)).map(tell)
    .map((/** @type {NewsGame} */ game, /** @type {number} */ index, /** @type {NewsGame[]} */ all) => (index === all.length - 1 ? { ...game, decides: true, champ: first } : game));
}

/** @type {import('./today-news.mjs').NewsRules['create']} */
function create(_roster, run, { past = { games: [], cast: {} }, held = true } = {}) {
  const people = Object.fromEntries(Object.entries(run.players).map(([id, player]) => [id, personOf(player)]));
  return { cast: { ...past.cast, ...people }, groups: {}, games: [...past.games, ...newsGames(run)], log: [], slot: null, held };
}

/** 挑戦できなかった期の、そのあと。1位の人が名人に挑戦し、名人が守る(次の期の名人も同じ人なので)。 @type {import('./today-news.mjs').NewsRules['epilogue']} */
function epilogue(run) {
  if (run.result?.outcome !== 'junni-out') return { games: [], cast: {} };
  const first = junniFirst(run.league, junniMarks(run));
  const { finals } = run.opponents;
  const met = run.userGames.find((/** @type {any} */ { opponentId }) => opponentId === first);
  const shared = { table: 'last', round: 0, index: 0, label: '名人戦七番勝負', ...(met ? { met: { [first]: met.label } } : {}) };
  return {
    cast: { [first]: personOf(run.players[first]), [finals]: personOf(run.players[finals]) },
    games: [
      { ...shared, id: 'last:challenge', at: -20, win: first, lose: finals, versus: true },
      { ...shared, id: 'last:finals', at: -10, win: finals, lose: first, score: `4勝${seriesLosses(seededRng(run, 'last:finals-score'), 4)}敗`, decides: true },
    ],
  };
}

/** @type {import('./today-news.mjs').NewsRules['timing']} */
function timing(run, game) {
  const played = run.userGames.length;
  // 途中で止めたときに、もう表に入れた回戦(shownGamesのopen)は、あらためて出さない。
  if (game.table === 'junni' && run.news?.open === played) return 'past';
  const due = game.table === 'last' || run.mode === 'defense' ? 0 : game.round;
  return played === due ? 'due' : played > due ? 'past' : 'later';
}

/** 知らせの決まり。その回戦のほかの2局だけを出し、先の回戦は出さない。 @type {import('./today-news.mjs').NewsRules} */
export const JUNNI_NEWS = Object.freeze({
  create, epilogue, timing,
  grow: (_run, news) => news,
  quota: () => 0,
  weight: ({ table, decides }) => (table === 'last' ? 100 : decides ? 110 : 80),
  // 七番勝負に入ったら、竜王戦の来期のランキング戦を進める(防衛戦の期は、1局目のあとから)。
  seriesTime: (run) => run.phase === 'finals' && (run.mode !== 'defense' || run.userGames.length > 0),
});

// ---- 期の終わりの言葉

/**
 * 最終局のあとの、最後の表と1文。ほかの2局は同時に決まるので、だれが負けて1位になれたかを言う。
 * @param {any} run 最終局を記録したあとの期 @returns {{ text: string, rows: ReturnType<typeof namedRows> }}
 */
export function junniClosing(run) {
  const { league } = run;
  const marks = junniMarks(run);
  const rows = junniTable(league, marks);
  const me = /** @type {JunniRow} */ (rows.find(({ you }) => you));
  const score = `${me.wins}勝${me.losses}敗`;
  const cast = run.players;
  const name = (/** @type {string} */ id) => newsName(cast[id], Object.values(cast));
  let text = `${score}で${me.place}位。挑戦者は${me.place === 1 ? '' : name(rows[0].id)}。${me.place === me.rank ? '' : `次の期は${me.place}位から${me.place < me.rank ? '！' : '。'}`}`;
  if (me.place === 1) {
    const before = junniOutlook(league, marks, gamesUntil(league, JUNNI_ROUNDS - 1));
    const lost = before.wait?.ids.filter((id) => league.games.some((game) => game.round === JUNNI_ROUNDS && game.lose === id)).map(name) ?? [];
    text = before.kind === 'sure' ? `${score}で1位。名人への挑戦者に！` : lost.length ? `${score}。${lost.join('と')}が負けて、挑戦者に！` : `${score}。ほかの対局の結果で1位になり、挑戦者に！`;
  }
  return { text, rows: namedRows(rows, cast) };
}

/** 画面に出す順位表。名前を付け、いま動いた人(moved)に印を付ける。 @param {JunniRow[]} rows @param {Record<string, any>} cast @param {string[]} [moved] */
export const namedRows = (rows, cast, moved = []) => rows.map((row) => ({
  ...row, name: row.you ? 'あなた' : newsName(cast[row.id], rows.filter(({ you }) => !you).map(({ id }) => cast[id])), moved: moved.includes(row.id),
}));

/** 期の種から、順位戦の表を作る乱数。 @param {number} seed */
export const junniRng = (seed) => createRng((Number(seed) ^ 0x3c6ef372) >>> 0);
