// 今日の対局の、ほかの棋士の結果の見せ方(docs/design/today-match-design.mdの10-4・10-5)。ホームの札の言葉と、シートの中身を作る。画面に依存しない。

import { HANANE, YOSHIHIKO } from '../ryuo/ryuo-story.mjs';
import { newsName } from './today-draw.mjs';
import { eventOf } from './today-events.mjs';
import { describeJunni, junniLine, newsLine } from './today-junni-view.mjs';
import { dayText, dayTextLong } from './today-schedule.mjs';
import { freshNews, leadsTo, newsTiming, publishedNews, tableWinner, yourTable } from './today-news.mjs';

/** @typedef {import('./today-news.mjs').NewsEntry} NewsEntry */

export { newsName };

const ROUND_NAMES = Object.freeze({ 1: '準々決勝', 2: '準決勝', 3: '決勝' });
/** 組と段の名前(「1組 準決勝」)。 @param {NewsEntry} entry */
export function newsTitle(entry) {
  const { table, round, label, group, ahead, cross } = entry;
  const name = label ?? (table === 'side' ? '決勝トーナメント' : table === 'playoff' ? `挑戦者決定戦 第${round}局` : `${group}組 ${ROUND_NAMES[/** @type {1 | 2 | 3} */ (round)]}`);
  return ahead ? `${cross ? eventOf(entry).name : '来期'} ${name}` : name;
}
/** 決まった挑戦者(順位戦は、その日に負けた人が1位のこともある)。 @param {NewsEntry} entry */
const challengerOf = ({ champ, win, winner, loser }) => (champ && champ !== win ? newsName(loser, [winner]) : newsName(winner, [loser]));
/** 結果の1文(「石田九段が中村八段に勝ち」)。番勝負が決まったら、何が決まったかを言う。 @param {NewsEntry} entry */
export function newsText(entry) {
  const { table, decides, versus, winner, loser, id } = entry;
  const name = newsName(winner, [loser]);
  if (versus) return `${name}が${eventOf(entry).title}に挑戦`;
  if (!decides) return `${name}が${newsName(loser, [winner])}に勝ち`;
  return table === 'last' && id === 'last:finals' ? `${name}が防衛` : `${challengerOf(entry)}が挑戦者に決定`;
}

/** 緑のホームの大きな字に入る長さ。長い名前は段位を省く。 */
const BIG_LETTERS = 10;
/**
 * ホームの札。いちばん新しい、まだ見ていない1つだけ。なければnull。緑のホームでは、だれが勝ったか(番勝負は何が決まったか)を大きく出す。
 * @param {any} state @param {string} today @returns {import('../../home/home-lobby.mjs').HomeBanner | null}
 */
export function todayNewsBanner(state, today) {
  const entry = freshNews(state, today);
  if (!entry) return null;
  const { winner, loser, decides, versus, id } = entry;
  const title = newsTitle(entry);
  const name = newsName(winner, [loser]);
  const [big, note] = id === 'last:finals' ? [`${eventOf(entry).title}が防衛`, name] : versus ? [`${eventOf(entry).title}に挑戦`, name] : decides ? ['挑戦者が決定', challengerOf(entry)] : [`${name}が勝ち`, `相手は${newsName(loser, [winner])}`];
  return { id: 'today-news', icon: 'news', title, text: newsText(entry), lead: title, big: big.length > BIG_LETTERS ? big.replace(winner.dan, '') : big, note };
}

// ---- シート

/** その結果が、自分の道にどう関わるか(言葉の名前)。aheadは来期の用意、championは竜王か。 @param {any} run @param {NewsEntry} entry @param {any} [ahead] @param {boolean} [champion] */
export function newsLineKey(run, entry, ahead = null, champion = false) {
  const { table, round, decides, id, cross } = entry;
  if (entry.ahead && cross) return champion ? 'ahead-champion' : 'ahead-other-event';
  if (entry.ahead) return ahead && table === yourTable(ahead, ahead) ? 'ahead-mine' : 'ahead-other';
  if (table === 'last') return run.userGames.length ? 'past' : `${id.replace(':', '-')}${id === 'last:finals' && cross ? '-other' : ''}`;
  if (newsTiming(run, entry) === 'past') return 'past';
  const final = round === 3 ? '-final' : '';
  if (table === 'junni') return run.mode !== 'defense' ? 'junni' : decides ? 'defense-decided' : 'junni-defense';
  if (run.mode === 'defense') {
    if (table === 'playoff') return decides ? 'defense-decided' : 'defense-playoff';
    return table === 'side' ? 'defense-side' : `defense${final}`;
  }
  if (table === 'own') {
    const marks = run.ranking.marks;
    if (entry.slot === 1) return marks[0] ? 'own-next-win' : 'own-next-lose';
    if (marks[0] && marks[1]) return round === 3 ? 'own-passed' : 'own-other';
    return marks[0] ? 'own-last-win' : 'own-last-lose';
  }
  if (table === 'side') return 'side';
  return table === yourTable(run, run.news) ? `mine${run.phase === 'ranking' ? '-yet' : ''}${final}` : `other${final}`;
}

/** もう決まっている対局(出た知らせと、その先の対局が出ているもの)。 @param {any} news @param {NewsEntry[]} entries @param {string} table */
function settledGames(news, entries, table) {
  const shown = entries.filter((entry) => entry.table === table);
  return news.games.filter((/** @type {any} */ game) => game.table === table && shown.some((other) => other.id === game.id || leadsTo(game, other)));
}

/**
 * 残っている棋士。stateはin: 残っている、out: ここで終わった、decided: 決まった。noteはあなたの組の星。
 * 順位戦では、残っている棋士の代わりに6人の表(table)。
 * @typedef {{ title: string, count: string, table?: import('./today-junni-view.mjs').JunniViewRow[], people: { id: string, name: string, state: 'in' | 'out' | 'decided', note: string }[] }} NewsField
 * @param {any} state @param {string} today @param {NewsEntry} entry @param {NewsEntry[]} entries @returns {NewsField | null}
 */
function newsField(state, today, entry, entries) {
  const { run } = state;
  const { table } = entry;
  if (table === 'junni') {
    const junni = describeJunni(state, today, entry);
    return junni && { title: junni.title, count: junni.note, people: [], table: junni.rows };
  }
  const news = entry.ahead ? state.ahead : run.news;
  const same = entries.filter(({ ahead }) => ahead === entry.ahead);
  /** @param {string[]} ids @param {(id: string) => 'in' | 'out' | 'decided'} stateOf @param {(id: string) => string} [noteOf] */
  const people = (ids, stateOf, noteOf = () => '') => {
    const cast = ids.map((id) => news.cast[id]);
    return ids.map((id) => ({ id, name: newsName(news.cast[id], cast), state: stateOf(id), note: noteOf(id) }));
  };
  if (table === 'own') {
    // 4人で2勝すれば通過・2敗で敗退。星を並べると、自分がどこにいるかが分かる。
    /** @type {Record<string, boolean[]>} */
    const marks = Object.fromEntries(run.opponents.ranking.map((/** @type {string} */ id) => [id, []]));
    run.userGames.slice(0, 3).forEach((/** @type {any} */ game) => {
      if (game.phase === 'ranking' || game.phase === 'revival') marks[game.opponentId]?.push(!game.win);
    });
    settledGames(news, same, 'own').forEach((/** @type {any} */ game) => { marks[game.win]?.push(true); marks[game.lose]?.push(false); });
    const count = (/** @type {string} */ id, /** @type {boolean} */ win) => marks[id].filter((mark) => mark === win).length;
    return {
      title: 'あなたの組', count: '2勝で通過・2敗で敗退',
      people: people(run.opponents.ranking, (id) => (count(id, true) >= 2 ? 'decided' : count(id, false) >= 2 ? 'out' : 'in'), (id) => `${count(id, true)}勝${count(id, false)}敗`),
    };
  }
  if (table === 'k' || table === 'm' || table === 'p') {
    const members = news.games.filter((/** @type {any} */ game) => game.table === table && game.round === 1).flatMap((/** @type {any} */ game) => [game.win, game.lose]);
    const out = new Set(settledGames(news, same, table).map((/** @type {any} */ game) => game.lose));
    const left = members.filter((/** @type {string} */ id) => !out.has(id));
    // いま負けた人だけ、線を引いて最後に残す。
    return {
      title: `${entry.group}組に残っている棋士`, count: left.length === 1 ? '勝ち抜きが決定' : `あと${left.length}人`,
      people: people([...left, ...(out.has(entry.lose) ? [entry.lose] : [])], (id) => (out.has(id) ? 'out' : left.length === 1 ? 'decided' : 'in')),
    };
  }
  if (run.mode === 'defense' && (table === 'side' || table === 'playoff')) {
    const former = Object.keys(news.cast).find((id) => news.cast[id].story === YOSHIHIKO);
    const members = [former, ...['p', 'm', 'k'].map((name) => tableWinner(news, name))].filter((id) => typeof id === 'string');
    const settled = new Set([...settledGames(news, same, 'side'), ...news.games.filter((/** @type {any} */ game) => game.table === 'side' && table === 'playoff')].map((game) => game.lose));
    if (entry.decides) settled.add(entry.lose);
    const left = members.filter((id) => !settled.has(id));
    return {
      title: '挑戦者になれる棋士', count: left.length === 1 ? '挑戦者が決定' : `あと${left.length}人`,
      people: people([...left, ...(settled.has(entry.lose) ? [entry.lose] : [])], (id) => (settled.has(id) ? 'out' : left.length === 1 ? 'decided' : 'in')),
    };
  }
  return null;
}

/**
 * シートの中身。いちばん新しい知らせと、この期に出た知らせの一覧(新しい順)。まだ1つも出ていなければnull。
 * @param {any} state @param {string} today @param {{ oshiId?: string }} [options]
 */
export function describeNews(state, today, { oshiId = '' } = {}) {
  const entries = publishedNews(state, today);
  const entry = entries.at(-1);
  if (!entry) return null;
  const { run } = state;
  const { winner, loser } = entry;
  const values = { win: newsName(winner, [loser]), lose: newsName(loser, [winner]), date: dayTextLong(state.schedule.date), title: eventOf(run).title, event: eventOf(entry).name };
  if (entry.champ) values.win = challengerOf(entry);
  const key = newsLineKey(run, entry, state.ahead, Boolean(state.champion));
  // 順位戦は、いまの表と残りの全部の場合から決まる見通しを言う。
  const lines = [key === 'junni' ? junniLine(state, today, entry) : newsLine(key, values)];
  const met = entry.met ?? Object.fromEntries((run.userGames ?? []).map((/** @type {any} */ game) => [game.opponentId, game.label]));
  const known = [entry.win, entry.lose].find((id) => met[id]);
  const rival = entry.table === 'junni' && [entry.win, entry.lose].find((id) => id === run.pending?.opponentId);
  if (oshiId && (entry.win === oshiId || entry.lose === oshiId)) lines.push(newsLine(entry.win === oshiId ? 'oshi-win' : 'oshi-lose', { name: entry.win === oshiId ? values.win : values.lose }));
  else if (rival) lines.push(newsLine('rival', { name: rival === entry.win ? newsName(winner, [loser]) : values.lose }));
  else if (known) lines.push(newsLine('met', { name: known === entry.win ? values.win : values.lose, label: met[known] }));
  return {
    key: entry.key, day: dayText(entry.day), title: newsTitle(entry), event: eventOf(entry).name, no: entry.no, ahead: entry.ahead, score: entry.score ?? '', versus: Boolean(entry.versus),
    winner: { name: winner.name, dan: winner.dan, hanane: winner.story === HANANE }, loser: { name: loser.name, dan: loser.dan, hanane: loser.story === HANANE },
    lines, field: newsField(state, today, entry, entries),
    list: entries.map((item) => ({ key: item.key, day: dayText(item.day), title: item.table === 'last' ? `前の期 ${newsTitle(item)}` : newsTitle(item), text: newsText(item), score: item.score ?? '' })).reverse(),
  };
}
