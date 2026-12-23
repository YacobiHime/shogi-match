/**
 * 大会と棋士の1年の、入口に出す持ち味の1行(docs/design/tournament-design.mdの案E)。
 * あそぶのタブ・大会の選択・棋士の道の札と、選んだ先の画面の題字で同じ言葉を使う。仕組みの名前でなく、指す人にとっての違いを言う。
 */
export const PLAY_TRAITS = Object.freeze({
  ryuo: '負けられない勝ち抜き戦',
  meijin: '負けても取り返せるリーグ戦',
  today: '現実の日付で、週に1局',
  pair: '相棒と1手ずつ、2対2',
  weekly: '週替わり対局',
  'pro-year': '8つのタイトルと暮らしの1年',
});
