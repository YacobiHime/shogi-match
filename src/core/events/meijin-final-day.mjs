// 順位戦の最終局の一斉対局(docs/design/meijin-design.mdの17-4)。
// 自分の最終局のあと、同じ日のほかの盤の結果を1局ずつ明かす。どの盤を、どの順に出し、1局届くごとに自分の見通しがどう変わるかを決める。
// 結果はもう決まっている(期の記録)。ここでは出し方だけを決め、期は書き換えない。

import { CLASS_LABELS, CLASS_RULES, classOutcome, outlookOf, promotionSlots, seasonRecords, standings, upperClass } from './meijin.mjs';
import { USER_ID } from './ryuo/ryuo.mjs';

/** 出す盤の数の上限(1局0.6秒で、合わせて5秒以内)。 */
export const FINAL_DAY_LIMIT = 7;
/** 1局が届く間(ms)。 */
export const FINAL_DAY_STEP_MS = 600;

/**
 * @typedef {{ id: string, name: string, dan: string, win: boolean }} FinalSide
 * @typedef {{ key: string, a: FinalSide, b: FinalSide | null, status: string, decided: boolean }} FinalStep
 *   statusは、この盤の結果が届いたあとの自分の見通し。decidedは、この盤で昇級(A級は1位)が決まったか。
 */

/**
 * 最終局の一斉対局。自分の最終局(順位戦のいちばん最後の回戦)を指した直後の期だけ。
 * 分身の期(中継ボードで見ている)・途中で棄権した期・名人の防衛の期はnull。
 * @param {any} season
 */
export function meijinFinalDay(season) {
  const last = season?.userGames?.at(-1);
  if (!season || season.mode === 'defense' || season.spectator || season.withdrawn || season.result?.withdrawn) return null;
  if (last?.kind !== 'league' || last.round !== season.rounds - 1 || season.results.length !== season.rounds) return null;
  const result = season.results.at(-1);
  const boards = [
    ...result.games.map(({ a, b, winner }) => ({ a, b, winner })),
    ...(result.extra ? [{ a: result.extra.id, b: null, winner: result.extra.win ? result.extra.id : null }] : []),
  ];
  const apply = (records, { a, b, winner }) => {
    const next = { ...records };
    for (const id of [a, b]) {
      if (!id || !next[id]) continue;
      const win = winner === id;
      next[id] = { ...next[id], wins: next[id].wins + (win ? 1 : 0), losses: next[id].losses + (win ? 0 : 1), remaining: 0 };
    }
    return next;
  };
  const eve = seasonRecords({ ...season, results: season.results.slice(0, -1) });
  let records = apply(eve, { a: USER_ID, b: last.opponentId, winner: last.win ? USER_ID : last.opponentId });
  const start = outlookOf(season.cls, records);

  // 昇級圏に届きうる棋士の盤だけを出す。人数の少ないA級・B級1組は、降級もあるので全部の盤。
  const rivals = new Set(start.status === 'others' ? start.rivals : []);
  const contender = (id) => id && ['self', 'others'].includes(outlookOf(season.cls, eve, id).status);
  const placeOf = new Map(standings(season).map(({ id, place }) => [id, place]));
  const best = (board) => Math.min(...[board.a, board.b].map((id) => placeOf.get(id) ?? Infinity));
  const weight = (board) => ([board.a, board.b].some((id) => rivals.has(id)) ? 2 : [board.a, board.b].some(contender) ? 1 : 0);
  const every = season.cls === 'A' || season.cls === 'B1';
  const sorted = boards.map((board) => ({ board, weight: weight(board) }))
    .filter((item) => every || item.weight)
    .sort((x, y) => x.weight - y.weight || best(y.board) - best(x.board))
    .map(({ board }) => board);
  const shown = sorted.slice(-FINAL_DAY_LIMIT);
  // 出さない盤は、先に終わったことにする。
  for (const board of boards) if (!shown.includes(board)) records = apply(records, board);

  const side = (id, winner) => ({ id, name: season.players[id]?.name ?? '', dan: season.players[id]?.dan ?? '', win: winner === id });
  /** @type {FinalStep[]} */
  const steps = [];
  let status = outlookOf(season.cls, records).status;
  const rest = [...shown];
  while (rest.length) {
    // 自分の昇級がまだ決まらない盤から届ける。いちばん大事な盤が最後になる。
    const open = rest.findIndex((board) => outlookOf(season.cls, apply(records, board)).status === 'others');
    const [board] = rest.splice(status === 'others' && open >= 0 ? open : 0, 1);
    records = apply(records, board);
    const now = outlookOf(season.cls, records).status;
    steps.push({
      key: `${board.a}-${board.b ?? 'extra'}`, a: side(board.a, board.winner), b: board.b ? side(board.b, board.winner) : null,
      status: now, decided: now === 'clinched' && status !== 'clinched',
    });
    status = now;
  }
  return {
    title: season.cls === 'A' ? '将棋界のいちばん長い日' : '最終局 一斉対局',
    clsLabel: CLASS_LABELS[season.cls],
    win: Boolean(last.win),
    start: start.status,
    steps,
    ...dayEnd(season),
  };
}

/** 一斉対局の締め。自分の判子(昇級・挑戦・プレーオフだけ)と1行、昇級した棋士・降級した棋士。 */
function dayEnd(season) {
  const table = standings(season);
  const name = (id) => (id === USER_ID ? 'あなた' : season.players[id]?.name ?? '');
  const slots = promotionSlots(season.cls);
  const upper = upperClass(season.cls);
  const me = table.find(({ id }) => id === USER_ID);
  const relegate = CLASS_RULES[season.cls].relegate ?? 0;
  const lines = [];
  /** @type {{ seal: string, title: string } | null} */
  let stamp = null;
  let line;
  if (!upper) {
    const ladder = season.playoff?.ladder ?? [];
    lines.push(ladder.length ? { label: 'プレーオフ', names: ladder.map(name) } : { label: '名人挑戦', names: [name(table[0].id)] });
    if (ladder.includes(USER_ID)) stamp = { seal: '一位', title: 'プレーオフへ！' };
    else if (!ladder.length && table[0].id === USER_ID) stamp = { seal: '挑戦', title: '名人への挑戦権を獲得！' };
  } else {
    lines.push({ label: `${CLASS_LABELS[upper]}へ昇級`, names: table.slice(0, slots).map(({ id }) => name(id)) });
    if (me.place <= slots) stamp = { seal: '昇級', title: `${CLASS_LABELS[upper]}へ昇級！` };
  }
  if (relegate) lines.push({ label: '降級', names: table.slice(-relegate).map(({ id }) => name(id)) });
  const outcome = classOutcome(season.cls, table, season.league)[USER_ID].outcome;
  if (stamp?.seal === '挑戦') line = `${me.wins}勝${me.losses}敗で堂々の1位！ いよいよ名人に挑戦だよ！`;
  else if (stamp?.seal === '一位') line = `${me.wins}勝${me.losses}敗で1位タイ！ 名人戦まであと少しだよ！`;
  else if (stamp) line = `${me.wins}勝${me.losses}敗！ 1年間よくがんばったね！`;
  else if (outcome === 'demote') line = '降級になっちゃったけど、また登ればいいよ！ 来期は上位スタートだしね！';
  else if (outcome === 'point' || outcome === 'reset') line = '降級点がついちゃったけど、来期勝ち越せば消せるからね！';
  else line = `${me.wins}勝${me.losses}敗だね！ 来期はここからもう一回上を狙おう！`;
  return { lines, stamp, line };
}
