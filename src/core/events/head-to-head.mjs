// あなたとの通算成績(docs/design/rival-design.mdの3章)。名鑑・次の相手の札・VS・棋界ニュース・観戦記は、どれもここを通した数を出す。
// 正の数は3つの足し算: 名簿の対戦成績(竜王戦・名人戦の終わった期)+まだ名簿に入っていない期の対局+今日の対局(好敵手の記録だけが持つ)。
// 名簿は書き換えない(足した形は表示だけに使い、保存しない。羽音の強さは名簿の成績から決まるので、今日の対局は名簿へ入れない)。

/** 大会の名前。 */
const EVENTS = Object.freeze(/** @type {const} */ (['ryuo', 'meijin', 'today']));

/**
 * @typedef {{ wins: number, losses: number }} Tally
 * @typedef {Tally & { streak: number, byEvent: { [event: string]: Tally }, lastNo?: number | null, lastEvent?: string | null, lastWin?: boolean | null }} HeadToHead
 *   streakはあなたから見た連勝(+)・連敗(-)
 * @typedef {{ roster: any, ryuo?: any, meijin?: any, rivals?: { people: { [id: string]: { today: Tally, streak: number | null } } } | null }} Sources
 *   ryuo・meijinは途中の期(終わって名簿に入った期を渡してもよい)、rivalsは好敵手の記録(events/rival.mjs)
 */

/** まだ名簿に入っていない期か。 @param {any} roster @param {'ryuo' | 'meijin'} event @param {any} season */
const unsettled = (roster, event, season) => Boolean(season) && Number(season.no) > Number((event === 'ryuo' ? roster?.season : roster?.junni?.no) ?? 0);

/** 期の中で、その相手と盤で指した対局(棄権の不戦敗は除く)。 @param {any} season @param {string} id @returns {{ win: boolean }[]} */
const playedIn = (season, id) => (season?.userGames ?? []).filter((/** @type {any} */ game) => game.opponentId === id && !game.forfeit);

/** @param {Tally | null | undefined} a @param {Tally | null | undefined} b @returns {Tally} */
const plus = (a, b) => ({ wins: (Number(a?.wins) || 0) + (Number(b?.wins) || 0), losses: (Number(a?.losses) || 0) + (Number(b?.losses) || 0) });

/**
 * その相手との通算。指したことがなければnull。
 * @param {Sources} sources @param {string} id @returns {HeadToHead | null}
 */
export function headToHead({ roster, ryuo = null, meijin = null, rivals = null }, id) {
  const base = roster?.vsUser?.[id] ?? null;
  const person = rivals?.people?.[id] ?? null;
  // 大会ごとの内訳を持たない古い記録は、竜王戦だけの数(ryuo-book.mjsと同じ)。
  /** @type {{ [event: string]: Tally }} */
  const byEvent = { ...(base?.byEvent ?? (base ? { ryuo: plus(base, null) } : {})) };
  let streak = Number(base?.streak) || 0;
  let lastWin = base?.lastWin ?? null;
  for (const [event, season] of /** @type {const} */ ([['ryuo', ryuo], ['meijin', meijin]])) {
    if (!unsettled(roster, event, season)) continue;
    for (const { win } of playedIn(season, id)) {
      byEvent[event] = plus(byEvent[event], { wins: Number(win), losses: Number(!win) });
      streak = win ? Math.max(0, streak) + 1 : Math.min(0, streak) - 1;
      lastWin = win;
    }
  }
  if (person?.today && person.today.wins + person.today.losses) byEvent.today = plus(person.today, null);
  const total = EVENTS.reduce((sum, event) => plus(sum, byEvent[event]), plus(null, null));
  if (!(total.wins + total.losses)) return null;
  // 3つの大会をまたいだ連勝は、好敵手の記録が1局ごとに数えている。
  return { ...base, ...total, streak: person?.streak ?? streak, lastWin, byEvent };
}

/**
 * 通算成績を入れた名簿の写し(表示だけに使う)。名鑑・羽音との因縁・棋界ニュースは、これを名簿として読めば同じ数になる。
 * @param {Sources} sources @returns {any}
 */
export function withHeadToHead(sources) {
  const { roster, ryuo, meijin, rivals } = sources;
  if (!roster) return roster;
  const ids = new Set([
    ...Object.keys(roster.vsUser ?? {}), ...Object.keys(rivals?.people ?? {}),
    ...[ryuo, meijin].flatMap((season) => (season?.userGames ?? []).map((/** @type {any} */ game) => game.opponentId)),
  ]);
  const vsUser = Object.fromEntries([...ids].map((id) => [id, headToHead(sources, id)]).filter(([, record]) => record));
  return { ...roster, vsUser };
}

/** 「2勝3敗」。 @param {Tally | null | undefined} record */
export const recordText = (record) => (record ? `${record.wins}勝${record.losses}敗` : '');
/** 指した数。 @param {Tally | null | undefined} record */
export const gamesOf = (record) => (record ? record.wins + record.losses : 0);
