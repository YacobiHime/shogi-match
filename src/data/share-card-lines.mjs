/** 人に見せる画像(docs/design/highlight-card-design.mdの8章)の言葉。仮の言葉。画像の中は語り手の文にする。 */
export const SHARE_TEXT = Object.freeze({
  // 画像の中
  brand: '将棋日々',
  url: 'shogi-64125.web.app',
  black: '先手',
  white: '後手',
  /** 場面の手の横の札(名場面の札があれば、その題)。 */
  turning: '流れを引き寄せた一手',
  finish: 'この手で決まった',
  lastOwn: '最後に指した一手',
  /** @param {string} partner */
  pair: (partner) => `${partner}と二人で`,
  // 画面
  title: '画像にする',
  making: '画像を作っているよ……',
  failed: 'ここでは画像を作れなかったよ。',
  retry: 'もう一度',
  withName: '名前を入れる',
  share: '共有する',
  save: '保存する',
  close: '閉じる',
  /** 保存も共有も動かない所のための案内。いつも添える。 */
  hold: '画像を長く押す（パソコンは右クリック）と、そこからも保存できるよ。',
  saved: '保存を始めたよ。',
  shareFailed: 'ここでは共有できなかったよ。「保存する」を使ってね。',
});
