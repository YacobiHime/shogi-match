/**
 * 名場面の札の言葉(docs/design/highlight-card-design.md)。題・何が良かったか・画面の文を、ここに集める。
 * 負けた対局の札もあるので、勝ち負けには触れない。
 */

/** 場面の種類の名前。 */
export const HIGHLIGHT_KIND_LABELS = Object.freeze({
  crown: '大一番', feat: '珍しい出来事', mate: '長い詰み', god: '神の一手', hard: '見つけにくい最善手', magic: '羽生マジック', reversal: '逆転', survive: 'しのぎ',
});

export const HIGHLIGHT_TEXT = Object.freeze({
  reversalTitle: '逆転の一手',
  /** 節目の名前がないときの、大一番の題。 */
  crownTitle: 'タイトルを決めた',
  crownGood: 'この一局で決まった大一番',
  reversalGood: '苦しい局面をはね返して、一気に形勢が良くなった',
  surviveTitle: 'しのぎの一手',
  surviveGood: (checks) => `${checks}回続いた王手をこの手でしのぎ切った`,
  mateGood: (plies) => (plies >= 15 ? `${plies}手の長い寄せを最後まで読み切った` : `${plies}手の連続王手で詰ませ切った`),
  /** 読み切り(docs/design/read-out-design.md)の印。 */
  readOutLabel: '読み切り',
  readOutGood: '王手の前に読み切ったと合図して、宣言どおり詰ませた',
  /** 神の一手の、見つけにくさの理由ごとの文。 */
  godGood: Object.freeze({
    sacrifice: '駒を捨てるこの手が最善だった',
    ugly: '形は悪く見えても、読むと最善だった',
    deep: '深く読まないと見えない最善だった',
  }),
  magicGood: (reveal) => `AIの読みでは損だったのに、${reveal}手目で形勢が良くなった`,
  empty: '神の一手・羽生マジック・逆転・しのぎ・9手以上の詰み・大会の大一番！ そんな名場面を指すと終局時にここへ残るよ！',
  lead: '札を押すと、その場面がもう一度動くよ！',
  almostFull: 'もうすぐいっぱいだよ！ 軽い札の古いものから入れ替わるから、残したい札は留めておこうね。',
  pinFull: (limit) => `留められるのは${limit}枚までだよ！ ほかの札を外すと留められるよ。`,
  covered: 'ノートの「まとめ」に飾ったよ！',
  pinned: '留めたよ！ いっぱいになっても残るからね。',
  resultNote: 'ノートに残したよ！',
});
