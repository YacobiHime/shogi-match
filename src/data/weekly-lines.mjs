/**
 * 今週のお祭りの言葉(docs/design/weekly-festival-design.mdの8章)。決まりの説明とやこび姫の一言。直すときはこのファイルだけ。
 * やこび姫は「私」「あなた」で「！」あり。負けても責めず、週の終わりを急かさない。
 */

/**
 * 決まりごとの言葉。whatはシートの説明、tipは対局の始めの一言(コツを1つ)。
 * @type {Readonly<Record<string, { what: string, tip: string }>>}
 */
export const WEEKLY_WORDS = Object.freeze({
  shiken: { what: '3人とも四間飛車。囲いが1人ずつ違うよ', tip: '今週の相手は、みんな四間飛車！ 囲いをよく見て、弱い所をさがそう' },
  quick: { what: '持ち時間5分、1手ごとに5秒増える。切れても負けにはならないよ', tip: '早指しだよ！ 迷ったら、最初に見えた手を信じてみよう' },
  sight: { what: '相手が次に指したい手が、点線でいつも見えるよ。相手は少し強め', tip: '点線は、相手が次に指したい手だよ' },
  handicap: { what: '格上の棋士が、駒を落として相手をしてくれるよ', tip: '駒は、あなたのほうが多いよ。急がないで、少しずつ前へ出よう！' },
  attack: { what: '相手は、銀をどんどん出して早く攻めてくるよ', tip: '早い攻めが来るよ！ ねらわれている所に、駒を足しておこう' },
  endgame: { what: '名局の終わりの局面から。すぐに寄せ合いだよ', tip: '' },
  nakabisha: { what: '3人とも、真ん中に飛車を振る中飛車だよ', tip: '今週の相手は、みんな中飛車！ 真ん中を破られないようにね' },
  nohelp: { what: '閃きと待ったを使わない、一手ごとの真剣勝負', tip: '今週は待ったなし！ 指す前に、相手の次の手を1つ考えてみよう' },
  anaguma: { what: '相手は、もう穴熊に組み終えているよ。かたい囲いをくずそう', tip: 'はしの歩と、囲いの外側の金がねらい目だよ！' },
});

/** 決まりの数だけ判子がそろったときの称号。 */
export const WEEKLY_TITLE = '祭りの達人';

/** 終局の窓の言葉。 */
export const WEEKLY_TEXT = Object.freeze({
  first: '今週の判子！',
  gold: '金の判子！',
  got: (name, count, all) => `「${name}」の判子をもらったよ（${count}/${all}）`,
  gotGold: (name) => `「${name}」の判子が、金になったよ！`,
  title: `9つの判子がそろって、称号「${WEEKLY_TITLE}」をもらったよ！`,
});
