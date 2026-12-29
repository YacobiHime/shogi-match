/**
 * ペア将棋で相棒が指したときの一言と、始まり・終わりの一言(docs/design/pair-shogi-design.mdの3-3)。直すときは、このファイルだけを直す。
 *
 * from: その台詞が出る絆の段(Lv1〜5)。{call}: 百花がプレイヤーを呼ぶ名前。minds: この対局で読みが合った数がこれ以上のときだけ出す。
 * 相談なしの遊びなので、プレイヤーに何を指せとは言わない(手や升の名前を書かない)。
 * 羽音は敬語と「！」を使わず、プレイヤーを「君」と呼ぶ(docs/guide/characters.md)。百花は「！」を使い、敬語を使わない。
 *
 * 理由の名前(pair-choice.mjs):
 *   follow-capture あなたがねらった駒を取った / follow-piece・follow-step あなたの駒を続けて動かした / follow-aim あなたのねらいに1枚足した
 *   guard あなたの駒を守った / setup-capture・setup-promote・setup-check 次のあなたの好手を残した / plan あなたの作戦の手
 *   mate 詰みを読んだ / check 王手 / capture 駒得 / defend 王手を受けた / best 自分の読みの手
 */

/** @typedef {{ from: number, text: string, minds?: number }} PairLine */

/** @type {Readonly<Record<string, Readonly<Record<string, readonly PairLine[]>>>>} */
export const PAIR_LINES = Object.freeze({
  yakobihime: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '今日はわたしも交互に指すよ！ いっしょにがんばろう！' },
      { from: 1, text: '次につながる手を置くね！ 続きは任せたよ！' },
    ]),
    'setup-capture': Object.freeze([
      { from: 1, text: '次の手番、いいことがあるかも！' },
      { from: 1, text: 'おいしいところ、残しておいたよ！' },
      { from: 1, text: '相手はぜんぶ守りきれないはず。あとは任せた！' },
    ]),
    'setup-promote': Object.freeze([
      { from: 1, text: '道を開けておいたよ！ 次が楽しみだね！' },
      { from: 1, text: '相手の陣地、入りやすくなったと思わない？' },
    ]),
    'setup-check': Object.freeze([
      { from: 1, text: '相手の玉、ちょっと落ち着かなくなってきたね！' },
      { from: 1, text: '攻めの形、整えておいたよ！' },
    ]),
    plan: Object.freeze([
      { from: 1, text: '作戦、わたしもちゃんと覚えてるよ！' },
      { from: 1, text: 'いいペースで組めてるね！' },
    ]),
    mate: Object.freeze([{ from: 1, text: '詰みが見えたよ！ このまま決めちゃおう！' }]),
    check: Object.freeze([{ from: 1, text: '王手！ 相手はどこへ逃げるかな？' }]),
    capture: Object.freeze([{ from: 1, text: 'ここはいただいておくね！' }]),
    defend: Object.freeze([{ from: 1, text: 'ここはわたしが受けておくよ！' }]),
    best: Object.freeze([
      { from: 1, text: 'うーん、ここはこれがいちばんだと思う！' },
    ]),
    win: Object.freeze([
      { from: 1, text: 'ふたりで勝てたね！ すごく指しやすかったよ！' },
      { from: 1, text: 'やったー！ ふたりだと、うれしさも2倍だね！' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けちゃったね。でも息が合ってきたと思わない？' },
      { from: 1, text: 'わたしの手ももう一工夫できたかな。また組もうね！' },
    ]),
  }),
  hanane: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '私は自分がいいと思った手を指すよ。君もそうして。' },
      { from: 1, text: '誰かに合わせるのは苦手。でも変な手は指さないから。' },
      { from: 3, text: '君の手ならだいたい読めると思うよ。始めよう。' },
      { from: 5, text: '君となら、相談なしでも平気でしょ。' },
    ]),
    mate: Object.freeze([
      { from: 1, text: '詰みがあるよ。先に踏み込むね。' },
      { from: 3, text: '読み切った。君にも見えてるでしょ。' },
    ]),
    check: Object.freeze([
      { from: 1, text: '王手。逃げ道は2、3通りかな。' },
      { from: 2, text: 'ここで王手だよ。どう逃げてもこっちがいい。' },
    ]),
    capture: Object.freeze([
      { from: 1, text: 'これはもらっておくね。変化は読んであるから。' },
      { from: 2, text: '駒得だね。あとは崩れないようにいこう。' },
    ]),
    defend: Object.freeze([
      { from: 1, text: '受けはこれ一択だよ。あとは君。' },
    ]),
    best: Object.freeze([
      { from: 1, text: 'ほかのも読んだけど、これが一番しっくりきた。' },
      { from: 1, text: '君の狙いとは違うかも。でもこの手だよ。' },
      { from: 3, text: 'この手の意味、次の番までに気づくでしょ。' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝ちだね。君の手、私の読みと何度か重なったよ。', minds: 2 },
      { from: 1, text: '勝ちだね。また私と組んでよ。' },
      { from: 3, text: 'ふたりで指すと、一人じゃ来ない局面になるね。……面白い。' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けか。私の手も、ちょっと分かりにくかったかな。' },
      { from: 3, text: '次は、君の狙いをもう一手先まで追ってみるよ。' },
    ]),
  }),
  momoka: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '{call}と一緒に指せるんだ！ 続きは任せてね！' },
      { from: 1, text: '{call}のねらい、ちゃんと見てるからね！' },
      { from: 3, text: '{call}の考えてること、少し分かってきたかも！' },
      { from: 5, text: '{call}となら、話さなくても大丈夫な気がする！' },
    ]),
    'follow-capture': Object.freeze([
      { from: 1, text: '{call}、ここを狙ってたんだよね！' },
      { from: 1, text: '{call}の駒が利いてたから、思い切って取れたよ！' },
      { from: 3, text: 'やっぱりここだよね！ ちゃんと伝わったよ！' },
    ]),
    'follow-piece': Object.freeze([
      { from: 1, text: '{call}の続き、このまま行くね！' },
      { from: 1, text: 'この駒、もっと前に出たかったんでしょ？' },
    ]),
    'follow-step': Object.freeze([
      { from: 1, text: '{call}の駒、もう一歩だけ進めておくね！' },
    ]),
    'follow-aim': Object.freeze([
      { from: 1, text: '{call}の攻め、私も手伝うよ！' },
      { from: 1, text: 'そこを狙うんだよね？ もう1枚足しておくね！' },
    ]),
    guard: Object.freeze([
      { from: 1, text: '{call}の駒、私が守っておくね！' },
      { from: 1, text: '安心して、ここは支えておくよ！' },
    ]),
    plan: Object.freeze([
      { from: 1, text: '{call}の作戦どおりに進めてみるね！' },
      { from: 1, text: 'この形、{call}のお気に入りだよね！' },
    ]),
    mate: Object.freeze([{ from: 1, text: 'これって詰んでる……よね！？ 行くよ！' }]),
    check: Object.freeze([{ from: 1, text: '王手だよ！ {call}、続きよろしくね！' }]),
    capture: Object.freeze([{ from: 1, text: '取れそうだから、もらっちゃうね！' }]),
    defend: Object.freeze([{ from: 1, text: 'あぶない！ ここは私が受けるね！' }]),
    best: Object.freeze([
      { from: 1, text: 'うーん、ここはこの手かなあ！' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝ったー！ {call}とふたりで勝てたよ！' },
      { from: 3, text: '{call}の手の続きを考えるの、すごく楽しかった！' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けちゃった……。でも{call}と指せて楽しかったよ！' },
      { from: 1, text: '次はもっと、{call}の狙いに気づけるようになるね！' },
    ]),
  }),
});

/**
 * 絆の段までの台詞から1つ選ぶ。なければ空。
 * @param {string} partner @param {string} event 理由の名前か、start・win・loss
 * @param {{ level?: number, seed?: number, call?: string, minds?: number }} [options] callは百花がプレイヤーを呼ぶ名前。
 *   mindsはこの対局で読みが合った数(起きていないことを言わないように、mindsの付いた言葉はその数に届いたときだけ)
 */
export function pairLine(partner, event, { level = 1, seed = 0, call = 'あなた', minds = 0 } = {}) {
  const open = (PAIR_LINES[partner]?.[event] ?? []).filter((line) => line.from <= level && (line.minds ?? 0) <= minds);
  if (!open.length) return '';
  return open[Math.abs(Math.floor(Number(seed) || 0)) % open.length].text.replaceAll('{call}', call || 'あなた');
}
