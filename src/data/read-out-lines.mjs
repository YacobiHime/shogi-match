/** 読み切り(docs/design/read-out-design.md)の言葉。仮の言葉なので、ここで書き換える。 */
export const READ_OUT_TEXT = Object.freeze({
  name: '読み切り',
  /** 帯の、名前の前の小さな札。 */
  bandKind: '合図',
  /** 合図のあとに、やこび姫が1回だけ言う。このあとは静かに見守る。 */
  start: '読み切ったんだね！ 静かに見守ってるよ！',
  /** @param {number} plies */
  finish: (plies) => `${plies}手詰めを読み切り！`,
  best: '自己最長',
  /** ボタンの右の小さな字。 */
  ready: '×1',
  armed: '構え',
  /** @param {number} checks */
  reading: (checks) => `王手${checks}回`,
  spent: '×0',
  /** ボタンの読み上げと、押せないときの理由。 */
  hint: Object.freeze({
    early: '終盤に入ると押せるよ！',
    ready: '詰みを読み切ったら王手の前に押そう！',
    armed: '次の手が王手ならスタート！ もう一回押すと取り消せるよ',
    reading: '閃き・待ったなしで王手を続けて詰ませよう！',
    spent: 'この対局ではもう使ったよ！',
  }),
  /** 使えるようになった知らせ(結果の窓で1回だけ)。newは、いま初めて詰ませて勝った人。 */
  news: Object.freeze({
    new: '次の対局から使えるよ！',
    known: '次の対局でも使えるよ！',
    how: '詰みを読み切ったら王手の前に押そう！',
  }),
});
