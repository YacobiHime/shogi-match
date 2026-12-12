/**
 * 相棒の掛け声（docs/jantama-reference-design.mdの11章）。
 *
 * from: その台詞が出る絆の段(Lv1〜5)。絆が深まると、選ばれる台詞が増える。
 * {call}: 百花がプレイヤーを呼ぶ名前(player-name.mjsのmomokaCallName)。{eval}: 神の一手の評価値。
 * 羽音は敬語と「！」を使わず、プレイヤーを「君」と呼ぶ(docs/hanane-character.md)。
 * 百花は明るく「！」を使い、同級生なので敬語を使わない(docs/team-battle-design.mdの0章)。
 */

/** @typedef {{ from: number, text: string }} PartnerLine */

/** @type {Readonly<Record<string, Readonly<Record<string, readonly PartnerLine[]>>>>} */
export const PARTNER_LINES = Object.freeze({
  hanane: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '始めよう。最初の数手で、君の考えが見えるから。' },
      { from: 1, text: '私は横で読み筋を見てる。気にしないで指して。' },
      { from: 3, text: '今日はどんな形にするの？ 楽しみにしてる。' },
      { from: 5, text: '君と指すの、けっこう好きだよ。始めよう。' },
    ]),
    tournament: Object.freeze([
      { from: 4, text: '大会の1局だね。いつもどおりでいいよ。君の読みは、私が知ってるから。' },
      { from: 4, text: '相手も研究してきてるはず。でも、最後に決めるのは君の判断でしょ。' },
    ]),
    check: Object.freeze([
      { from: 1, text: '王手。相手の逃げ道、何マスある？' },
      { from: 2, text: 'ここで王手か。…うん、筋は通ってる。' },
      { from: 4, text: 'その王手、相手は嫌がってるよ。' },
    ]),
    god: Object.freeze([
      { from: 1, text: '…今の手、私も読んでなかった。評価値{eval}。すごいね。' },
      { from: 3, text: '評価値{eval}。その手、君にしか見えてなかったでしょ。' },
    ]),
    reversal: Object.freeze([
      { from: 1, text: '形勢、入れ替わったよ。ここから崩さないで。' },
      { from: 3, text: 'ひっくり返したね。苦しいところで粘ったからだよ。' },
    ]),
    defense: Object.freeze([
      { from: 1, text: '詰めろ、受け切ったね。今のは正確だった。' },
      { from: 3, text: 'その受け、いちばん固い手だよ。安心して。' },
    ]),
    mate: Object.freeze([
      { from: 1, text: '最後まで読み切ったね。詰み筋、きれいだった。' },
      { from: 3, text: '詰ませ方に迷いがなかった。君の読み、また速くなったでしょ。' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝ちだね。相手が投げる前から、形勢は君のほうだった。' },
      { from: 3, text: 'おつかれ。今日の君、強かったよ。' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けたね。でも、途中までの読みは合ってたよ。' },
      { from: 1, text: 'どこで分かれたか、あとで一緒に見よう。' },
      { from: 3, text: '悔しい？ …私も。だから、もう1局どう？' },
    ]),
    draw: Object.freeze([
      { from: 1, text: '千日手か。お互い、ほかの手が指せなかったってことだよ。' },
    ]),
  }),
  momoka: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '{call}、一緒にがんばろうね！' },
      { from: 1, text: '今日も隣で応援してるね！' },
      { from: 3, text: '{call}の将棋、見てるとわくわくするんだ。' },
      { from: 5, text: '{call}と一緒なら、どんな相手でも怖くないよ！' },
    ]),
    tournament: Object.freeze([
      { from: 4, text: '大会の1局だね……ドキドキする！ でも{call}なら大丈夫！' },
      { from: 4, text: '大きな舞台だね。深呼吸して、いつもの{call}でいこう！' },
    ]),
    check: Object.freeze([
      { from: 1, text: '王手だ！ 相手の王さま、困ってるみたい！' },
      { from: 2, text: 'いけいけー！ その調子！' },
      { from: 4, text: '{call}の攻め、かっこいい……！' },
    ]),
    god: Object.freeze([
      { from: 1, text: '今の手、すごすぎて声が出なかった……！ 評価値{eval}だって！' },
      { from: 3, text: '評価値{eval}！ そんな手、どうやって見つけたの？' },
    ]),
    reversal: Object.freeze([
      { from: 1, text: '逆転！ 諦めなかったからだよ、{call}！' },
      { from: 3, text: '苦しかったのに、ひっくり返しちゃった……すごい！' },
    ]),
    defense: Object.freeze([
      { from: 1, text: 'ふぅ……守り切ったね！ 見てる私までほっとしたよ。' },
      { from: 3, text: 'あの攻めを受けちゃうなんて、さすが{call}！' },
    ]),
    mate: Object.freeze([
      { from: 1, text: '詰んだ！ 最後までかっこよかったよ！' },
      { from: 3, text: '{call}の寄せ、見とれちゃった……！' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝った！ やったね、{call}！' },
      { from: 3, text: '一緒に指してると、私まで強くなった気がするよ。' },
    ]),
    loss: Object.freeze([
      { from: 1, text: 'くやしいね……。でも、一生懸命だったの、ちゃんと見てたよ。' },
      { from: 1, text: '次はきっと勝てるよ。私も一緒に強くなりたいな。' },
      { from: 3, text: '負けちゃったけど、{call}の将棋、やっぱり好きだな。' },
    ]),
    draw: Object.freeze([
      { from: 1, text: '千日手！ どっちも譲らなかったんだね。' },
    ]),
  }),
});

/** 対局中に相棒が代わりに言う、やこび姫のほめ言葉の鍵(鍵と優先度はそのまま。11章)。 */
export const PARTNER_PRAISE_EVENTS = Object.freeze({
  'praise-god-move': 'god',
  'praise-reversal': 'reversal',
  'praise-mate-defense': 'defense',
});

/**
 * 相棒の台詞を1つ選ぶ。絆の段で出せる台詞から、seedで決める(同じ局面で同じ台詞)。
 * @param {string} partner
 * @param {string} event start・tournament・check・god・reversal・defense・mate・win・loss・draw
 * @param {{ level?: number, seed?: number, call?: string, evalText?: string }} [options]
 * @returns {string}
 */
export function partnerLine(partner, event, { level = 1, seed = 0, call = 'あなた', evalText = '' } = {}) {
  const lines = PARTNER_LINES[partner]?.[event] ?? [];
  const open = lines.filter((line) => line.from <= level);
  if (!open.length) return '';
  const index = Math.abs(Math.floor(Number(seed) || 0)) % open.length;
  return open[index].text
    .replaceAll('{call}', call || 'あなた')
    .replaceAll('{eval}', evalText);
}

/**
 * 結果の窓の相棒の一言の場面。
 * @param {{ won: boolean, lost: boolean, checkmate: boolean }} result
 */
export function partnerResultEvent({ won, lost, checkmate }) {
  if (won) return checkmate ? 'mate' : 'win';
  if (lost) return 'loss';
  return 'draw';
}
