// 今日の対局の順位戦の表の見せ方(docs/design/today-match-design.mdの11-4・11-5)。準備・知らせ・日程のシートが読む、6人の表と、挑戦の見通しの1文。画面に依存しない。

import { TODAY_NEWS_LINES } from '../../../data/today-news-lines.mjs';
import { newsName } from './today-draw.mjs';
import { JUNNI_ROUNDS, junniMarks, junniOutlook, junniTable, namedRows, shownGames } from './today-junni.mjs';

/** @typedef {import('./today-news.mjs').NewsEntry} NewsEntry */
/** @typedef {ReturnType<typeof namedRows>[number]} JunniViewRow */

/** 言葉を埋める。 @param {string} key @param {Record<string, string>} [values] */
export const newsLine = (key, values = {}) => TODAY_NEWS_LINES[/** @type {keyof typeof TODAY_NEWS_LINES} */ (key)].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');

/** ほかの人のいちばん上と比べて、あなたが上(1)・並び(0)・下(-1)か。 @param {import('./today-junni.mjs').JunniRow[]} rows */
function standing(rows) {
  const me = rows.find(({ you }) => you);
  const top = rows.find(({ you }) => !you);
  return me && top ? Math.sign(me.wins - top.wins || top.losses - me.losses) : -1;
}

/**
 * 挑戦の見通しの1文。残りの全部の場合を数えた答え(junniOutlook)から選ぶので、言葉と結果は食い違わない。
 * entryは、いま見ている知らせ(その結果で並んだ・単独1位になったなら、それを言う)。
 * @param {any} state @param {string} today @param {NewsEntry | null} [entry]
 */
export function junniLine(state, today, entry = null) {
  const { run } = state;
  const { league, players } = run;
  const marks = junniMarks(run);
  const games = shownGames(state, today);
  const { kind, left, best, wait } = junniOutlook(league, marks, games);
  const rows = junniTable(league, marks, games);
  const me = /** @type {import('./today-junni.mjs').JunniRow} */ (rows.find(({ you }) => you));
  const name = (/** @type {string} */ id) => newsName(players[id], Object.values(players));
  if (!left) return newsLine(me.place === 1 ? 'junni-first' : 'junni-over', { place: String(me.place) });
  if (!marks.length) return newsLine('junni-open');
  if (kind === 'sure') return newsLine('junni-sure');
  if (kind === 'none') return newsLine(best < me.rank ? 'junni-none-up' : best === me.rank ? 'junni-none-keep' : 'junni-none', { best: String(best) });
  if (kind === 'next') return newsLine('junni-next');
  if (wait) return newsLine('junni-wait', { rivals: wait.ids.map(name).join(wait.how === 'any' ? 'か' : 'と') });
  if (entry) {
    const now = standing(rows);
    const before = standing(junniTable(league, marks, games.filter(({ id }) => id !== entry.id)));
    if (now > before && now >= 0) return newsLine(now ? 'junni-top' : 'junni-tie', { lose: name(entry.lose) });
  }
  if (kind === 'own') return newsLine('junni-own', { left: String(left) });
  return me.place === 1 ? newsLine('junni-lead') : newsLine('junni-chase', { top: name(rows[0].id) });
}

/**
 * 6人の表。自分の行はyou、いま動いた2人はmoved。順位戦のない期(竜王戦)はnull。
 * @param {any} state @param {string} today @param {NewsEntry | null} [entry]
 * @returns {{ title: string, note: string, rows: JunniViewRow[], line: string, rounds: number } | null}
 */
export function describeJunni(state, today, entry = null) {
  const run = state?.run;
  if (!run?.league) return null;
  const defense = run.mode === 'defense';
  const rows = junniTable(run.league, junniMarks(run), shownGames(state, today));
  return {
    title: '順位戦の表', note: defense ? '1位があなたに挑戦' : '1位が名人に挑戦', rounds: JUNNI_ROUNDS,
    rows: namedRows(rows, run.players, entry && !entry.ahead && entry.table === 'junni' ? [entry.win, entry.lose] : []),
    line: defense ? '' : junniLine(state, today, entry),
  };
}
