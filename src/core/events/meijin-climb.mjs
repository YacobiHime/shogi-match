// 名人戦の期の画面の、今期の足場(docs/design/meijin-design.mdの17-2)。
// 横が回戦、縦が勝ち数。勝つと1段登り、負けると同じ高さで横へ進む。昇級ラインとの高さの差が「あと何勝」になる。

import { CLASS_LABELS, promotionSlots, standings, upperClass } from './meijin.mjs';
import { USER_ID } from './ryuo/ryuo.mjs';

/**
 * 今期の足場。順位戦を指さない期(名人の防衛)はnull。
 * - steps: 回戦ごとの勝ち負け(まだならnull)と、そこまでの勝ち数
 * - line: 昇級ラインの勝ち数。自分を除いた昇級圏のいちばん下。1回戦が終わるまではnull(0勝の線は意味がない)
 * - top: 登った先(1つ上のクラス。A級は名人戦)
 * @param {any} season
 * @returns {{ rounds: number, played: number, wins: number, line: number | null, top: string, cls: string, steps: { mark: 'win' | 'loss' | null, wins: number }[] } | null}
 */
export function meijinClimb(season) {
  if (!season || season.mode === 'defense' || !season.order?.includes(USER_ID)) return null;
  let wins = 0;
  const steps = Array.from({ length: season.rounds }, (_, round) => {
    const user = season.results[round]?.user ?? null;
    if (user?.win) wins += 1;
    return { mark: user ? /** @type {'win' | 'loss'} */ (user.win ? 'win' : 'loss') : null, wins };
  });
  const played = steps.filter(({ mark }) => mark).length;
  const others = standings(season).filter(({ id }) => id !== USER_ID);
  return {
    rounds: season.rounds, played, wins, steps,
    line: played ? others[promotionSlots(season.cls) - 1]?.wins ?? null : null,
    top: upperClass(season.cls) ? CLASS_LABELS[upperClass(season.cls)] : '名人戦',
    cls: CLASS_LABELS[season.cls],
  };
}

/** 足場の読み上げの文。 @param {NonNullable<ReturnType<typeof meijinClimb>>} climb */
export function climbText(climb) {
  const line = climb.line === null ? '' : `。昇級ラインはいま${climb.line}勝`;
  return `${climb.cls}の${climb.rounds}局。${climb.played}局を終えて${climb.wins}勝${line}`;
}
