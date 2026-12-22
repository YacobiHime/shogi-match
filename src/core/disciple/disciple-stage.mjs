// 師匠の1年のPCの舞台(docs/design/disciple-mode-design.mdの50-3・50-4)。
// 広い横長の画面では、ホームを1280×720の舞台で作り、画面の幅÷1280と高さ÷720の小さいほうの倍率で拡大する(UD:2 迷わない・U:7-4 押しやすさ)。
// スマホとタブレットは今の配置のまま(舞台を使わない)。

/** 舞台の基準の大きさ(CSSのpx)。 */
export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
/** 舞台を使う画面の下限(横向きのタブレット1180×820やスマホの横向きは含めない)。 */
export const STAGE_MIN_WIDTH = 1200;
export const STAGE_MIN_HEIGHT = 600;
/** 横÷縦がこれ以上の横長の画面だけ。 */
export const STAGE_MIN_ASPECT = 1.3;

/**
 * 舞台を使う画面か。
 * @param {number} width
 * @param {number} height
 */
export function isStageScreen(width, height) {
  if (!(width > 0 && height > 0)) return false;
  return width >= STAGE_MIN_WIDTH && height >= STAGE_MIN_HEIGHT && width / height >= STAGE_MIN_ASPECT;
}

/**
 * 舞台の倍率(幅と高さの小さいほう)。小数第3位まで。
 * @param {number} width
 * @param {number} height
 */
export function stageScaleOf(width, height) {
  if (!(width > 0 && height > 0)) return 1;
  return Math.round(Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT) * 1000) / 1000;
}
