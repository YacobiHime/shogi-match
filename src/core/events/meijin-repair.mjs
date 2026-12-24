// 名人戦の期の手当て(docs/design/meijin-design.mdの18章)。画面を開いたときに1回だけ使う。
// - 期に写しのない棋士(名人・A級・同じクラス)を、名簿から足す。2026-10-28より前に始めた期はA級の写しを持たず、
//   順位戦の最終局のあとの七番勝負を決められずに、最終局の結果が記録されなかった。
// - 指し終えたのに期に記録されていない順位戦の対局を、残してある自分の対局(my-games:v1)から見つける。

import { USER_ID, seasonPlayerOf } from './ryuo/ryuo.mjs';

/**
 * 期に写しのない棋士を、いまの名簿から足す。足すものがなければ、渡した期をそのまま返す(書き換えない)。
 * 名簿にもいない棋士(期のあいだに引退)は、期を進めるときに仮の棋士にする(meijin.mjsのmemberOf)。
 * @param {any} season
 * @param {any} roster
 * @param {number} [userLevel]
 */
export function fillMeijinPlayers(season, roster, userLevel = 20) {
  if (!season?.players || !season.league) return season;
  const missing = [...new Set([season.league.holder, ...(season.order ?? []), ...(season.league.classes?.A ?? [])])]
    .filter((id) => id && id !== USER_ID && !season.players[id] && roster?.players?.[id]);
  if (!missing.length) return season;
  const added = Object.fromEntries(missing.map((id) => [id, seasonPlayerOf(roster, id, season.settings, userLevel)]));
  return { ...season, players: { ...season.players, ...added } };
}

/**
 * いま待っている順位戦の対局が、もう指し終えてあれば、その勝ち負け。なければnull。
 * 順位戦では同じ相手と1度しか当たらないので、この期が始まったあとの、同じ相手・同じ手番の対局がそれに当たる。
 * 何度か指し直していたら、いちばん初めの対局を正しい結果にする。
 * @param {any} season
 * @param {{ at: number, event: string, opponent: { id: string }, userColor: string, winner: string }[]} games 自分の対局(my-games.mjsのloadMyGames)
 * @returns {'win' | 'loss' | null}
 */
export function unrecordedMeijinOutcome(season, games = []) {
  const pending = season?.pending;
  if (!pending || pending.kind !== 'league' || season.spectator) return null;
  const played = games.filter((game) => game.event === 'meijin' && game.at > Number(season.id)
    && game.opponent?.id === pending.opponentId && game.userColor === pending.color);
  if (!played.length) return null;
  const first = played.reduce((a, b) => (b.at < a.at ? b : a));
  return first.winner === first.userColor ? 'win' : 'loss';
}
