/**
 * 今週のお祭りの言葉(docs/design/weekly-festival-design.mdの8章)。決まりの説明とやこび姫の一言。直すときはこのファイルだけ。
 * やこび姫は「私」「あなた」で「！」あり。負けても責めず、週の終わりを急かさない。
 */

/**
 * 決まりごとの言葉。whatはシートの説明、tipは対局の始めの一言(コツを1つ)。
 * @type {Readonly<Record<string, { what: string, tip: string }>>}
 */
export const WEEKLY_WORDS = Object.freeze({
  shiken: { what: '3人とも四間飛車だよ！ 囲いが1人ずつ違うんだ', tip: '今週の相手はみんな四間飛車！ 囲いをよく見て弱点を探そう！' },
  quick: { what: '持ち時間5分、1手ごとに5秒追加！ 切れても負けにはならないよ', tip: '早指しだよ！ 迷ったら最初に見えた手を信じてみよう！' },
  sight: { what: '相手の次の狙いが点線でずっと見えるよ！ そのぶん少し強め', tip: '点線が、相手の次に指したい手だよ！' },
  handicap: { what: '格上の棋士が駒落ちで相手をしてくれるよ！', tip: '駒はあなたのほうが多いよ！ 焦らずじわじわ前に出よう！' },
  attack: { what: '相手が銀をどんどん繰り出して速攻してくるよ！', tip: '速攻が来るよ！ 狙われている所に駒を足して受けよう！' },
  endgame: { what: '名局の終盤からスタート！ いきなり寄せ合いだよ！', tip: '' },
  nakabisha: { what: '3人とも真ん中に飛車を振る中飛車だよ！', tip: '今週の相手はみんな中飛車！ 中央を突破されないようにね！' },
  nohelp: { what: '閃きも待ったもなしの真剣勝負だよ！', tip: '今週は待ったなし！ 指す前に相手の次の手を1つ読もう！' },
  anaguma: { what: '相手はもう穴熊に組み終わってるよ！ 堅い囲いを崩そう！', tip: '端歩と、囲いの外側の金が狙い目だよ！' },
});

/** 決まりの数だけ判子がそろったときの称号。 */
export const WEEKLY_TITLE = '祭りの達人';

/** 終局の窓の言葉。 */
export const WEEKLY_TEXT = Object.freeze({
  first: '今週の判子！',
  gold: '金の判子！',
  got: (name, count, all) => `「${name}」の判子をゲット！（${count}/${all}）`,
  gotGold: (name) => `「${name}」の判子が金に輝いたよ！`,
  title: `9つの判子コンプリート！ 称号「${WEEKLY_TITLE}」をゲットだよ！`,
});
