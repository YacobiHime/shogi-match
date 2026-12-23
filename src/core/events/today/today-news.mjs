// 今日の対局の、ほかの棋士の結果(docs/design/today-match-design.mdの10章)。
// 期の始めに決まっている相手が勝ち残るように表を作り、対局のない日に1日1つまで出す。表・日付・前の期のその後を決めるところ。
// 言葉とシートの中身はtoday-news-words.mjs・today-news-view.mjs。画面と保存に依存しない。

import { createRng, pick } from '../ryuo/ryuo-random.mjs';
import { HANANE, YOSHIHIKO, storyMemberId } from '../ryuo/ryuo-story.mjs';
import { winProbability } from '../ryuo/ryuo-strength.mjs';
import { addDays, daysBetween, effectiveDay, laterDay } from './today-schedule.mjs';

/** 1つの組の人数。 */
const TABLE_SIZE = 8;
/** 決勝トーナメントで羽音に当たる割合(通過済みの期)。 */
export const HANANE_MAIN_RATE = 0.2;
/** 番勝負のあいだに進める、来期のランキング戦の知らせの数(1つの区切りで)。来期の決勝は、次の期の始めに残す。 */
const AHEAD_QUOTA = 4;
/** ランキング戦の区切りごとの知らせの数(1局目の前・2局目の前・3局目の前)。先に出しきらず、決勝トーナメントの前まで続くようにする。 */
const RANKING_QUOTA = Object.freeze([5, 5, 3]);
/** 札に出すのは、この日数の中の知らせまで。 */
const FRESH_DAYS = 7;

/**
 * 知らせに出る1局。tableは表(own: あなたの組・k: 6組・m: 2組か3組・p: 1組・side: 決勝トーナメント・playoff: 三番勝負・last: 前の期のその後)。
 * labelは対局の名前(組の表のほか)。atは進む順。slotは、あなたの何局目の前までに決まっていないとおかしいか(own だけ)。metは、前の期にあなたが指した局の名前。
 * @typedef {{ id: string, table: string, round: number, index: number, at: number, win: string, lose: string, slot?: number, label?: string, score?: string, decides?: boolean, met?: Record<string, string> }} NewsGame
 * @typedef {{ name: string, dan: string, rating: number, story: string | null }} NewsPerson
 * castは知らせに出る棋士の写し(名簿が変わっても、出た名前のまま)。logは出す日を決めた知らせ。slotは、日を決めた区切り(期の中の対局の数)。heldは、区切りの途中から決め直すか。
 * @typedef {{ cast: Record<string, NewsPerson>, groups: Record<string, number>, games: NewsGame[], log: { id: string, day: string }[], slot?: number | null, held?: boolean }} TodayNews
 */

/**
 * 組の棋士から1人。usedの棋士は選ばない(同じ期で同じ人に2度当たらない)。いなければ、ほかの棋士から。
 * @param {any} roster @param {{ next(): number }} rng @param {number[]} groups @param {Set<string>} used
 */
export function pickMember(roster, rng, groups, used) {
  /** @type {any[]} */
  const all = Object.values(roster.players);
  const free = all.filter((member) => !used.has(member.id) && !member.story).sort((a, b) => (a.id < b.id ? -1 : 1));
  const pool = free.filter((member) => groups.includes(member.group) && member.kind === 'pro');
  const id = pick(rng, pool.length ? pool : free).id;
  used.add(id);
  return id;
}

/** @param {any} member @returns {NewsPerson} */
const personOf = (member) => ({ name: member.name, dan: member.dan, rating: member.rating, story: member.story ?? null });

/** 期の番号と名前から決まる乱数(何度開いても同じ)。 @param {any} run @param {string} tag */
const seededRng = (run, tag) => createRng([...tag].reduce((value, letter) => Math.imul(value ^ letter.charCodeAt(0), 0x01000193), Number(run.id) ^ 0x811c9dc5) >>> 0);

/** 2人のうち勝つほう。同じ期の同じ局なら、いつも同じ。 @param {any} run @param {string} tag @param {Record<string, NewsPerson>} cast @param {string} a @param {string} b */
const decide = (run, tag, cast, a, b) => (seededRng(run, tag).next() < winProbability(cast[a]?.rating ?? 0, cast[b]?.rating ?? 0) ? [a, b] : [b, a]);

/** 8人の勝ち抜きの表。winnerがいれば、その人が勝ち残る。 @param {{ next(): number }} rng @param {string} table @param {string[]} members @param {string | null} winner @param {Record<string, NewsPerson>} cast @returns {NewsGame[]} */
function playTable(rng, table, members, winner, cast) {
  let left = members.map((id) => ({ id, order: rng.next() })).sort((a, b) => a.order - b.order).map(({ id }) => id);
  /** @type {NewsGame[]} */
  const games = [];
  for (let round = 1; left.length > 1; round += 1) {
    /** @type {string[]} */
    const next = [];
    for (let index = 0; index * 2 < left.length; index += 1) {
      const [a, b] = [left[index * 2], left[index * 2 + 1]];
      const first = winner === a || (winner !== b && rng.next() < winProbability(cast[a].rating, cast[b].rating));
      games.push({ id: `${table}:${round}:${index}`, table, round, index, at: round * 10 + index + TABLE_ORDER[table], win: first ? a : b, lose: first ? b : a });
      next.push(first ? a : b);
    }
    left = next;
  }
  return games;
}
/** 同じ回戦の中で出す順。 */
const TABLE_ORDER = Object.freeze({ k: 0.1, m: 0.2, p: 0.3 });

/**
 * ランキング戦の表(1組・2組か3組・6組)。決まっている相手が勝ち残る。
 * @param {any} roster @param {{ next(): number }} rng
 * @param {{ main: string | null, playoff: string | null, exclude: (string | null)[], sixth: boolean, known?: Record<string, any> }} options
 *   mainとplayoffは決勝トーナメントと三番勝負の相手、sixthは6組の表も作るか、knownは期の相手の写し(世界を戻すと、同じ番号が別の人になる)
 * @returns {TodayNews}
 */
function drawTables(roster, rng, { main, playoff, exclude, sixth, known = {} }) {
  const memberOf = (/** @type {string} */ id) => known[id] ?? roster.players[id];
  const used = new Set(/** @type {string[]} */ ([...exclude, main, playoff].filter(Boolean)));
  const hanane = storyMemberId(roster, HANANE);
  const fromSixth = Boolean(main) && main === hanane;
  const group = !fromSixth && main && memberOf(main)?.group === 3 ? 3 : 2;
  /** @param {string | null} first @param {number} from */
  const members = (first, from) => {
    const list = first ? [first] : [];
    while (list.length < TABLE_SIZE) list.push(pickMember(roster, rng, [from], used));
    return list;
  };
  // 羽音は6組の表に出る(竜王や挑戦者として七番勝負にいるときは除く)。
  const rival = hanane && (fromSixth || !used.has(hanane)) ? hanane : null;
  if (rival) used.add(rival);
  const lists = { p: members(playoff, 1), m: members(fromSixth ? null : main, group), ...(sixth ? { k: members(rival, 6) } : {}) };
  const cast = Object.fromEntries(Object.values(lists).flat().map((id) => [id, personOf(memberOf(id))]));
  const winners = { p: playoff, m: fromSixth ? null : main, k: fromSixth ? hanane : null };
  const games = Object.entries(lists).flatMap(([table, list]) => playTable(rng, table, list, winners[/** @type {'p' | 'm' | 'k'} */ (table)], cast));
  return { cast, groups: { p: 1, m: group, k: 6 }, games: games.sort((a, b) => a.at - b.at), log: [], slot: null };
}

/** 表を勝ち抜いた人。 @param {TodayNews} news @param {string} table */
export const tableWinner = (news, table) => news.games.find((game) => game.table === table && game.round === 3)?.win ?? null;
/** あなたの山へ進む表(もう1つは反対の山へ)。羽音と決勝トーナメントで当たる期だけ、6組があなたの山になる。 @param {any} run @param {TodayNews} news */
export const yourTable = (run, news) => (run.opponents.main && news.cast[run.opponents.main]?.story === HANANE ? 'k' : 'm');

// ---- あなたの結果で決まる対局

/** 番勝負の星(勝った人から見た「2勝1敗」)。 @param {{ next(): number }} rng @param {number} need */
function seriesLosses(rng, need) {
  const weights = need === 2 ? [45, 55] : [12, 28, 34, 26];
  let roll = rng.next() * weights.reduce((sum, weight) => sum + weight, 0);
  const at = weights.findIndex((weight) => (roll -= weight) < 0);
  return at < 0 ? 0 : at;
}

/**
 * あなたの組(4人で、2勝すれば通過・2敗で敗退)の、あなたの出ない対局。相手の3人は期の始めに決まっていて、2局目の羽音とは、
 * どちらも勝ったか、どちらも負けたかで当たる。
 * @param {any} run @param {Record<string, NewsPerson>} cast @returns {NewsGame[]}
 */
function ownGames(run, cast) {
  const marks = run.ranking?.marks ?? [];
  const [first, second, third] = run.opponents.ranking;
  /** @type {NewsGame[]} */
  const games = [];
  /** @param {number} round @param {string} label @param {string[]} result @param {number} slot @param {number} at */
  const add = (round, label, [win, lose], slot, at) => games.push({ id: `own:${round}`, table: 'own', round, index: 0, at, win, lose, slot, label });
  if (marks.length >= 1) add(1, 'ランキング戦 1回戦', marks[0] ? [second, third] : [third, second], 1, 0);
  if (marks.length >= 2 && marks[0] && marks[1]) {
    // あなたが2勝で通過。残る3人で、もう1つの通過を争う。
    const [up, out] = decide(run, 'own:2', cast, first, third);
    add(2, '敗者復活戦 1回戦', [up, out], 2, 15);
    add(3, '敗者復活戦 決勝', decide(run, 'own:3', cast, second, up), 2, 29);
  } else if (marks.length >= 2 && marks[0] !== marks[1]) {
    // 1勝1敗。3局目の相手は、敗者復活戦を勝ったか(羽音が通過)、勝った方どうしで負けたか(1局目の相手が通過)。
    add(2, marks[0] ? '敗者復活戦 1回戦' : 'ランキング戦 決勝', marks[0] ? [third, first] : [first, third], 2, 0);
  }
  return games;
}
/** あなたの組から通過した、もう1人。まだ決まっていなければnull。 @param {any} run @param {TodayNews} news */
export function otherPasser(run, news) {
  const [first, second] = run.ranking?.marks ?? [];
  if (second === undefined) return null;
  if (first && second) return news.games.find(({ id }) => id === 'own:3')?.win ?? null;
  return run.opponents.ranking[first ? 1 : 0];
}

/** 挑戦の期の、反対の山の対局(あなたが決勝トーナメントに勝ったあとに出す)。 @param {any} run @param {TodayNews} news @returns {NewsGame[]} */
function sideGames(run, news) {
  if (!run.main?.win) return [];
  const rival = run.ranking ? otherPasser(run, news) : tableWinner(news, yourTable(run, news) === 'k' ? 'm' : 'k');
  return rival ? [{ id: 'side:1', table: 'side', round: 1, index: 0, at: 40, win: run.opponents.playoff, lose: rival }] : [];
}

/** 防衛戦の期の、挑戦者が決まるまで。決勝トーナメントの4人は、1組・2組か3組・6組を勝ち抜いた3人と、前の竜王の善彦。 @param {any} run @param {TodayNews} news @returns {NewsGame[]} */
function challengerGames(run, news) {
  const top = tableWinner(news, 'p');
  const middle = tableWinner(news, 'm');
  const sixth = tableWinner(news, 'k');
  const former = Object.keys(news.cast).find((id) => news.cast[id].story === YOSHIHIKO) ?? null;
  const challenger = run.opponents.finals;
  if (!top || !middle || !sixth) return [];
  /** @type {NewsGame[]} */
  const games = [];
  /** @param {number} round @param {string[]} result */
  const side = (round, [win, lose]) => games.push({ id: `side:${round}`, table: 'side', round, index: 0, at: 40 + round, win, lose });
  /** 羽音は、ほかの棋士として挑戦者の三番勝負へは進まない(10-6)。 @param {string} tag @param {string} a @param {string} b */
  const choose = (tag, a, b) => (news.cast[b].story === HANANE ? [a, b] : news.cast[a].story === HANANE ? [b, a] : decide(run, tag, news.cast, a, b));
  const left = !former ? [middle, ''] : challenger === former ? [former, middle] : choose('side:1', former, middle);
  const right = challenger === top ? [top, sixth] : choose('side:2', top, sixth);
  if (left[1]) side(1, left);
  side(2, right);
  const lose = challenger === left[0] ? right[0] : left[0];
  if (challenger !== left[0] && challenger !== right[0]) return games;
  const rng = seededRng(run, 'playoff');
  const order = seriesLosses(rng, 2) ? (rng.next() < 0.5 ? [false, true, true] : [true, false, true]) : [true, true];
  order.forEach((win, index) => {
    const wins = order.slice(0, index + 1).filter(Boolean).length;
    const losses = index + 1 - wins;
    games.push({
      id: `playoff:${index + 1}`, table: 'playoff', round: index + 1, index: 0, at: 50 + index, win: win ? challenger : lose, lose: win ? lose : challenger,
      score: win ? `${wins}勝${losses}敗` : `${losses}勝${wins}敗`, ...(index === order.length - 1 ? { decides: true } : {}),
    });
  });
  return games;
}

/** あなたの結果で決まった対局を、表に足す。足りていれば同じものを返す。 @param {any} run @param {TodayNews} news @returns {TodayNews} */
function growNews(run, news) {
  const have = new Set(news.games.map(({ id }) => id));
  const add = (/** @type {TodayNews} */ current, /** @type {NewsGame[]} */ games) => {
    const fresh = games.filter(({ id }) => !have.has(id));
    fresh.forEach(({ id }) => have.add(id));
    return fresh.length ? { ...current, games: [...current.games, ...fresh].sort((a, b) => a.at - b.at) } : current;
  };
  if (run.mode === 'defense') return add(news, challengerGames(run, news));
  const next = run.ranking ? add(news, ownGames(run, news.cast)) : news;
  return add(next, sideGames(run, next));
}

// ---- 前の期のその後

/**
 * あなたが敗退した期の、そのあと。竜王は次の期も同じ人なので、だれが挑戦しても竜王が守る。
 * @param {any} run 終わった期 @returns {{ games: NewsGame[], cast: Record<string, NewsPerson> }}
 */
export function seasonEpilogue(run) {
  const outcome = run?.result?.outcome;
  if (run?.mode !== 'challenge' || !['ranking-out', 'main-out', 'playoff-lost'].includes(outcome)) return { games: [], cast: {} };
  /** @type {Record<string, NewsPerson>} */
  const cast = Object.fromEntries(Object.entries(run.players).map(([id, player]) => [id, personOf(player)]));
  const { ranking, main, playoff, finals } = run.opponents;
  if (![main, playoff, finals].every((id) => cast[id])) return { games: [], cast: {} };
  /** @type {NewsGame[]} */
  const games = [];
  /** @type {Record<string, string>} */
  const met = Object.fromEntries((run.userGames ?? []).map((/** @type {any} */ game) => [game.opponentId, game.label]));
  /** @param {string} id @param {string} label @param {number} at @param {string[]} result @param {object} [extra] */
  const add = (id, label, at, [win, lose], extra = {}) => {
    const known = Object.fromEntries([win, lose].filter((person) => met[person]).map((person) => [person, met[person]]));
    games.push({ id: `last:${id}`, table: 'last', round: 0, index: 0, at, win, lose, label, ...extra, ...(Object.keys(known).length ? { met: known } : {}) });
  };
  let challenger = playoff;
  if (outcome !== 'playoff-lost') {
    let passers = [main, playoff];
    if (outcome === 'ranking-out') {
      const [first, second, third] = ranking;
      const [one, two] = run.ranking.marks;
      if (one || two) passers = [one ? second : first, third];
      else {
        // 2連敗。羽音は、勝った方どうしで負けた人と、もう1つの通過を争う。
        const [up, down] = decide(run, 'last:up', cast, first, third);
        const own = decide(run, 'last:own', cast, second, down);
        add('own', '敗者復活戦 決勝', -30, own);
        passers = [up, own[0]];
      }
    }
    /** @param {string} tag @param {string} a @param {string} b */
    const choose = (tag, a, b) => (a === b || cast[b]?.story === HANANE ? [a, b] : cast[a]?.story === HANANE ? [b, a] : decide(run, tag, cast, a, b));
    const [left] = outcome === 'main-out' ? [main] : choose('last:left', main, passers[0]);
    const [right] = outcome === 'main-out' ? [playoff] : choose('last:right', playoff, passers[1]);
    const result = choose('last:playoff', left, right);
    add('playoff', '挑戦者決定三番勝負', -20, result, { score: `2勝${seriesLosses(seededRng(run, 'last:playoff-score'), 2)}敗`, decides: true });
    [challenger] = result;
  }
  add('finals', '竜王戦七番勝負', -10, [finals, challenger], { score: `4勝${seriesLosses(seededRng(run, 'last:finals-score'), 4)}敗`, decides: true });
  return { games, cast };
}

// ---- 期の始まりと、来期の用意

/**
 * 新しい期の知らせ。来期の用意(ahead)があれば、その表と出した知らせを受け継ぐ。なければ、決まっている相手から表を作る(前からの保存も同じ)。
 * @param {any} roster @param {any} run @param {{ ahead?: any, before?: any }} [options] beforeは終わった前の期
 * @returns {TodayNews}
 */
export function createNews(roster, run, { ahead = null, before = null } = {}) {
  const { main, playoff, finals } = run.opponents;
  const defense = run.mode === 'defense';
  const former = storyMemberId(roster, YOSHIHIKO);
  const rng = createRng(Number(run.id) ^ 0x2f6e2b1);
  // 挑戦者が善彦のときは、1組は別の人が勝ち抜く。
  const top = defense ? (finals === former ? null : finals) : playoff;
  const drawn = ahead ? { cast: ahead.cast, groups: ahead.groups, games: ahead.games, log: ahead.log } : drawTables(roster, rng, {
    main: defense ? pickMember(roster, rng, [2, 3], new Set([finals])) : main, playoff: top ?? pickMember(roster, rng, [1], new Set([finals])),
    exclude: [finals, former, ...run.opponents.ranking], sixth: !run.ranking, known: run.players,
  });
  const past = seasonEpilogue(before);
  const people = Object.fromEntries(Object.entries(run.players).map(([id, player]) => [id, personOf(player)]));
  return {
    cast: { ...past.cast, ...(defense && former ? { [former]: personOf(roster.players[former]) } : {}), ...people, ...drawn.cast }, groups: drawn.groups,
    games: [...past.games, ...drawn.games], log: drawn.log, slot: null, held: !before,
  };
}

/**
 * 来期の表と、来期に当たる相手。番勝負に入ったら作り、来期のランキング戦を知らせに出す。来期の始めに、この相手をそのまま使う。
 * membersは、名簿から引退しても・世界を戻しても、知らせに出た人と指せるようにするための写し。
 * @param {any} state @param {any} roster
 */
function createAhead(state, roster) {
  const { run } = state;
  const rng = createRng(Number(run.id) ^ 0x2545f491);
  const hanane = storyMemberId(roster, HANANE);
  const former = storyMemberId(roster, YOSHIHIKO);
  const { finals } = run.opponents;
  const used = new Set([finals]);
  const main = hanane && hanane !== finals && rng.next() < HANANE_MAIN_RATE ? hanane : pickMember(roster, rng, [2, 3], used);
  const playoff = pickMember(roster, rng, [1], used);
  const news = drawTables(roster, rng, { main, playoff, exclude: [finals, former], sixth: true });
  const members = Object.fromEntries([main, playoff].filter((id) => !roster.players[id].story).map((id) => [id, structuredClone(roster.players[id])]));
  return { no: run.no + 1, ...news, opponents: { main, playoff }, members };
}

/** 用意した来期が、いま始める期に使えるか。 @param {any} state @param {string | null} holder */
export const usableAhead = (state, holder) => (state.passed && state.ahead?.no === (state.no ?? 0) + 1 && state.ahead.games?.length
  && !(holder && state.ahead.cast[holder]) ? state.ahead : null);

// ---- 出す日を決める

/** 番勝負に入っているか(来期のランキング戦を進める)。挑戦の期は三番勝負から、防衛戦の期は七番勝負の1局目のあとから。 @param {any} run */
const seriesTime = (run) => (run.mode === 'defense' ? run.userGames.length > 0 : run.phase === 'playoff' || run.phase === 'finals');

/**
 * その対局は、次のあなたの対局までに決まっていないとおかしいか(due)、もう決まったはずか(past)、まだ先か(later)。
 * @param {any} run @param {NewsGame} game @returns {'due' | 'past' | 'later'}
 */
export function newsTiming(run, game) {
  const played = run.userGames.length;
  const at = (/** @type {number} */ now, /** @type {number} */ due) => (now === due ? 'due' : now > due ? 'past' : 'later');
  if (game.table === 'own') return at(played, game.slot ?? 0);
  if (game.table === 'last' || run.mode === 'defense') return at(played, 0);
  const stage = run.phase === 'ranking' ? 0 : run.phase === 'main' ? 1 : run.phase === 'playoff' && !run.playoff.games.length ? 2 : 3;
  // 決勝トーナメントの前には、あなたの山の相手と、反対の山へ進む6組が決まる。1組と反対の山は、三番勝負の前まで。
  return at(stage, game.table === 'm' || game.table === 'k' ? 1 : 2);
}

/** 足りない日数の中で残す順(次の相手・番勝負・決勝を先に)。 @param {NewsGame} game */
const weightOf = ({ table, round }) => ({ last: 100, own: 90, side: 80, playoff: 80 }[table] ?? [0, 10, 40, 70][round]);
/** その対局に勝って進んだ先の対局か(先が決まっていれば、前も決まっている)。 @param {NewsGame} game @param {NewsGame} later */
export const leadsTo = (game, later) => game.table === later.table && ['k', 'm', 'p'].includes(game.table) && game.round < later.round
  && Math.floor(game.index / 2 ** (later.round - game.round)) === later.index;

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
  let next = run.news ? state : { ...state, run: { ...run, news: createNews(roster, run) } };
  if (seriesTime(run) && state.ahead?.no !== run.no + 1) next = { ...next, ahead: createAhead(next, roster) };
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
  const news = growNews(next.run, next.run.news);
  const days = Math.max(0, daysBetween(from, schedule.date) - 1);
  const free = unsent(news);
  const picked = free.filter((game) => newsTiming(run, game) === 'due').sort((a, b) => weightOf(b) - weightOf(a) || a.at - b.at).slice(0, days);
  const quota = Math.min(days, run.phase === 'ranking' ? RANKING_QUOTA[slot] ?? 3 : days);
  picked.push(...free.filter((game) => newsTiming(run, game) === 'later').slice(0, Math.max(0, quota - picked.length)));
  picked.sort((a, b) => a.at - b.at);
  // 番勝負のあいだは、空いた日に来期のランキング戦を進める(決勝の前まで)。
  const ahead = seriesTime(run) ? unsent(next.ahead).filter(({ round }) => round < 3).slice(0, Math.max(0, Math.min(days, AHEAD_QUOTA) - picked.length)) : [];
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
  const next = changeNews(state, (news) => cutLog(news, state.schedule.lastSeen));
  return { ...next, run: { ...next.run, news: { ...next.run.news, slot: null, held: true } } };
}

// ---- 出た知らせ

/**
 * 出た知らせ。古い順。winnerとloserは棋士の写し、groupは組の番号、aheadは来期、keyは見たかどうかの目印。
 * @typedef {NewsGame & { no: number, day: string, ahead: boolean, key: string, group: number, winner: NewsPerson, loser: NewsPerson }} NewsEntry
 * @param {any} state @param {string} today @returns {NewsEntry[]}
 */
export function publishedNews(state, today) {
  if (!state?.run?.news) return [];
  const now = effectiveDay(state.schedule, today);
  /** @param {TodayNews | null | undefined} news @param {number} no @param {boolean} ahead @returns {NewsEntry[]} */
  const read = (news, no, ahead) => (news?.log ?? []).filter(({ day }) => day <= now).flatMap(({ id, day }) => {
    const game = news?.games.find((item) => item.id === id);
    const winner = game && news?.cast[game.win];
    const loser = game && news?.cast[game.lose];
    return game && winner && loser ? [{ ...game, no: game.table === 'last' ? no - 1 : no, day, ahead, key: `${no}:${id}`, group: news?.groups[game.table] ?? 0, winner, loser }] : [];
  });
  return [...read(state.run.news, state.run.no, false), ...read(state.ahead, state.run.no + 1, true)].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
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
