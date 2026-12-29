// ホームの「つぎはこれ」の、名人戦の部分(docs/design/meijin-design.mdの17-6)。
// 竜王戦(ryuo/ryuo-next.mjs)と同じ形で、期の途中なら「次の相手の対策」か「続きを指す」、期が終わったら「次の期へ」を出す。
// 期の画面の形(describeMeijinSeason)と、小さな数だけを受け取る。画面と保存に依存しない。

import { CLASS_LABELS } from './meijin.mjs';
import { counterKey, counterStyle, favoriteWord } from './ryuo/ryuo-next.mjs';
import { HANANE } from './ryuo/ryuo-story.mjs';

/** 最終局の、見通しごとの1行。 */
const FINAL_LINES = Object.freeze({
  self: (target) => `いよいよ最終局！ 勝てば${target}だよ！`,
  others: (target) => `いよいよ最終局！ 勝って${target}の知らせを待とう！`,
  clinched: (target) => `最終局だよ！ ${target}はもう決まってるから、のびのび指そう！`,
  out: () => '最終局だよ！ 勝って来期の順位を上げよう！',
});

/**
 * 名人戦の「つぎはこれ」。期の途中でなければnull。返す形は竜王戦のryuoNextPlanと同じ。
 * @param {{
 *   view: any,
 *   seasonId: string,
 *   lastGame?: { win: boolean, opponentId: string } | null,
 *   counterDone?: boolean,
 * }} input
 */
export function meijinNextPlan({ view, seasonId, lastGame = null, counterDone = false }) {
  const pending = view?.pending;
  if (!pending?.opponent) return null;
  const opponent = pending.opponent;
  const name = `${opponent.name}さん`;
  const league = pending.kind === 'league';
  const finals = pending.kind === 'finals';
  const final = league && pending.round === view.rounds - 1;
  const lostLast = finals && lastGame && lastGame.opponentId === pending.opponentId && !lastGame.win;
  const boss = Boolean(pending.stakes?.boss);
  const target = view.cls === 'A' ? '名人挑戦' : '昇級';
  const status = view.outlook?.status ?? 'none';
  const favorite = counterStyle(opponent, pending.color === 'white' ? 'white' : 'black', pending);
  const colorText = pending.color === 'white' ? '後手' : '先手';
  const favoriteText = favoriteWord(favorite);

  let reason;
  if (counterDone) reason = `対策バッチリ！ 本番の${name}へ挑もう！`;
  else if (final) reason = (FINAL_LINES[status] ?? FINAL_LINES.out)(target);
  else if (pending.kind === 'playoff') reason = `プレーオフは一発勝負！ 勝って名人挑戦に近づこう！`;
  else if (lostLast) reason = `前の局は落としたけど、あと${(view.series?.need ?? 4) - (view.series?.wins?.me ?? 0)}勝でいけるよ！ ${name}へ！`;
  else if (opponent.story === HANANE) reason = `ライバル・${opponent.name}との勝負！ 負けられないね！`;
  else if (finals) reason = view.mode === 'defense' ? `${name}を迎えて、名人の座を守ろう！` : `${name}との七番勝負！ 先に4勝で名人だよ！`;
  else {
    const left = view.rounds - pending.round;
    const candidates = [
      status === 'self' ? `残り${left}局、全勝で${target}だよ！ 次は${name}！` : `${opponent.name} ${opponent.dan}と勝負！ 一局ずつ登ろう！`,
      lastGame?.win ? `前の局は勝利！ この勢いで${name}へいこう！` : `${name}は${favoriteText}だよ。作戦を練って挑もう！`,
      `${name}の${favoriteText}に注意！ ${view.me?.wins ?? 0}勝${view.me?.losses ?? 0}敗、残り${left}局！`,
    ];
    reason = candidates[pending.round % candidates.length];
  }
  const label = String(pending.label ?? '');
  const short = finals ? `第${pending.round + 1}局` : label.split(' ').at(-1);
  return {
    main: !counterDone && (boss || lostLast) ? 'counter' : 'continue',
    key: counterKey(seasonId, pending),
    continue: { title: league ? `順位戦 ${short}` : label, reason, sub: `続きを指す（${short}）` },
    counter: {
      title: `${opponent.name}対策`,
      reason: counterDone ? `${favoriteText}をもう一回試そう！ 記録には残らないよ` : `${favoriteText}を本番と同じ${colorText}で練習しよう！ 記録には残らないよ`,
      sub: counterDone ? 'もう一度対策する' : `${name}の対策をする`,
    },
    style: favorite?.style ?? null,
  };
}

/**
 * 期が終わったあとの「次の期へ」。直前のレーティングの対局が名人戦のときだけ出す。
 * @param {{ inSeason: boolean, lastRatedEvent?: string, seasons: number, no: number, cls: string }} input
 *   seasonsは名人戦に出た期の数、noは次の期の番号、clsは次の期のクラス(名人ならmeijin)
 */
export function meijinNextSeasonPlan({ inSeason, lastRatedEvent = '', seasons, no, cls }) {
  if (inSeason || lastRatedEvent !== 'meijin' || seasons < 1) return null;
  return {
    title: `第${no}期 名人戦へ`,
    reason: cls === 'meijin' ? '名人として防衛戦に挑もう！' : `${CLASS_LABELS[cls] ?? ''}から名人を目指そう！`,
  };
}

/**
 * 竜王戦と名人戦の両方が途中のとき、どちらを「つぎはこれ」に出すか。直前のレーティングの対局がどちらの大会だったかで決め、
 * 分からなければ竜王戦を先にする。
 * @template T @param {{ ryuo: T | null, meijin: T | null, lastRatedEvent?: string }} input
 * @returns {{ event: 'ryuo' | 'meijin', plan: T } | null}
 */
export function pickEventPlan({ ryuo, meijin, lastRatedEvent = '' }) {
  if (meijin && (!ryuo || lastRatedEvent === 'meijin')) return { event: 'meijin', plan: meijin };
  return ryuo ? { event: 'ryuo', plan: ryuo } : null;
}
