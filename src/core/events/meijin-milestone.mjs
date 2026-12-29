// 名人戦の節目(docs/design/meijin-design.mdの17-3)。直前に勝った1局が、どんな節目だったかを決める。
// 形と重さは竜王戦の節目(ryuo/ryuo-milestone.mjs)と同じ。最終局での昇級は、一斉対局(meijin-final-day.mjs)で見せるのでここでは言わない。

import { CLASS_LABELS, promotionOutlook, upperClass } from './meijin.mjs';
import { USER_ID } from './ryuo/ryuo.mjs';
import { HANANE } from './ryuo/ryuo-story.mjs';

/**
 * 直前のプレイヤーの対局の節目。勝った対局だけで、ふつうの勝ちはnull。
 * @param {any} season
 * @returns {import('./parts/shared.mjs').EventMilestone | null}
 */
export function meijinMilestone(season) {
  const game = season?.userGames?.at(-1);
  if (!game?.win) return null;
  if (game.kind === 'finals') {
    if (season.phase !== 'done' || season.finals?.winner !== USER_ID) return null;
    return season.mode === 'defense'
      ? { kind: 'crown', weight: 'max', seal: '防衛', title: '名人を防衛！', sub: '七番勝負を制した', line: '防衛おめでとう！ 名人の座、しっかり守り抜いたね！' }
      : { kind: 'crown', weight: 'max', seal: '名人', title: '名人になった！', sub: '七番勝負を制した', line: 'やった、名人だよ！ 五重塔のてっぺんまで登り切ったね……！' };
  }
  if (game.kind === 'playoff') {
    if (season.challenger !== USER_ID) return null;
    return { kind: 'challenger', weight: 'big', seal: '挑戦', title: '名人への挑戦権を獲得！', sub: '七番勝負へ', line: '挑戦権ゲット！ 次はいよいよ七番勝負、てっぺんが見えてきたよ！' };
  }
  if (game.round < season.rounds - 1) {
    const now = promotionOutlook(season).status;
    const before = promotionOutlook({ ...season, results: season.results.slice(0, -1) }).status;
    if (now === 'clinched' && before !== 'clinched') {
      const upper = upperClass(season.cls);
      return upper
        ? { kind: 'promote', weight: 'big', seal: '昇級', title: `${CLASS_LABELS[upper]}へ昇級！`, sub: '最終局を待たずに決めた', line: `昇級決定おめでとう！ 来期は${CLASS_LABELS[upper]}の舞台だよ！` }
        : { kind: 'promote', weight: 'big', seal: '一位', title: 'プレーオフ以上が決まった！', sub: '名人戦まで、あと少し', line: 'A級1位が決まったよ！ 名人戦まであと一歩だね！' };
    }
    if (now === 'self' && before === 'others') {
      const target = season.cls === 'A' ? '名人挑戦' : '昇級';
      return { kind: 'self', weight: 'mid', seal: '自力', title: '自力に戻った！', sub: `残りを全部勝てば${target}`, line: `自力に戻ったよ！ 残り全部勝てば${target}だね！` };
    }
  }
  if (season.players?.[game.opponentId]?.story === HANANE) {
    return { kind: 'rival', weight: 'mid', seal: '突破', title: 'ライバルに勝った！', sub: game.label ?? '', line: '羽音さんに勝ったよ！ この勢いで次の一局もいこう！' };
  }
  return null;
}
