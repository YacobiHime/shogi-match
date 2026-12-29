/**
 * 対局の山場で、相手とやこび姫が言う一言(docs/design/game-climax-design.mdの8章)。直すときは、このファイルだけを直す。
 * 羽音・百花が相棒のときの「しのいだ」の一言は src/data/partner-lines.mjs の siege。
 *
 * - 相手の一言は19文字まで(スマホの1行)。文の終わりの「。」は付けない(match-presence.mjs・greeting-lines.mjsと同じ)。
 * - 相手は、次の手・狙い・手の良し悪しを言わない(ヒントになるため)。帯が言った出来事への気持ちだけを言う。
 * - 口調は match-presence.mjs の opponentVoice の分け方。羽音は敬語と「！」を使わない(docs/guide/characters.md)。弟子は「先生」。
 *
 * reversal: あなたに逆転された / magic: あなたの羽生マジックが明かされた / siege: 続けた王手を受けきられた(助言が「なし」か、相棒が詰みや危険の知らせに譲ったとき)
 */

/** @type {Readonly<Record<string, Readonly<Record<'reversal' | 'magic' | 'siege', readonly string[]>>>>} */
export const CLIMAX_OPPONENT_LINES = Object.freeze({
  attack: Object.freeze({
    reversal: ['まさか、ここで入れ替わるとは', '押していたはずなんですがね'],
    magic: ['あの一手が、ここで効くのか', 'さっきの手に、してやられました'],
    siege: ['これだけ攻めて届きませんか', 'あの王手を全部かわすとは'],
  }),
  defense: Object.freeze({
    reversal: ['手厚く指したつもりでしたが', 'いつの間に、入れ替わりましたか'],
    magic: ['あの手の意味が、いま分かりました', 'あれは見抜けませんでしたね'],
    siege: ['しっかり受けられましたね', 'その粘り、見習いたいものです'],
  }),
  balance: Object.freeze({
    reversal: ['流れが、そちらへ行きましたか', 'これは、ひっくり返されましたね'],
    magic: ['あの手が、ここにつながるとは', '不思議な手だと思ったんです'],
    siege: ['王手、全部かわされましたか', 'うまく受けられてしまいました'],
  }),
  hanane: Object.freeze({
    reversal: ['ひっくり返されたか。……やるね', '勝ってるつもりだったんだけどな'],
    magic: ['あの手、そういうことだったんだ', '……さっきの手、面白いね'],
    siege: ['全部かわすんだ。……へえ', 'あれだけ王手して、届かないか'],
  }),
  yoshihiko: Object.freeze({
    reversal: ['うーん、入れ替わりましたかね', 'そうですか……これは、見事ですね'],
    magic: ['なるほど……あの手でしたか', 'あの一手は、見えていなかったです'],
    siege: ['ちょっと、届きませんでしたかね', 'よく受けられたかな、と思います'],
  }),
  disciple: Object.freeze({
    reversal: ['先生、あそこから返すんですか', '勝てると思ったのに……さすがです'],
    magic: ['先生のあの手、そういう意味……', 'さっきの手、あとで教えてください'],
    siege: ['先生、全部受けちゃうんですね', 'あんなに王手したのに……'],
  }),
});

/** 続いた王手をしのいだときの、やこび姫の一言。何が良かったかを言う。 */
export const CLIMAX_COACH_SIEGE = Object.freeze([
  '続いた王手を、全部受けきったね！ わたし、息を止めて見てたよ！',
  '王手の嵐をしのいだよ！ あわてずに1つずつかわしたのが効いたね！',
]);
