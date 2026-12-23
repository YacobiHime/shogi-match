/**
 * ペア将棋で相棒が指したときの一言と、始まり・終わりの一言(docs/design/pair-shogi-design.mdの3-3)。直すときは、このファイルだけを直す。
 *
 * from: その台詞が出る絆の段(Lv1〜5)。{call}: 百花がプレイヤーを呼ぶ名前。minds: この対局で読みが合った数がこれ以上のときだけ出す。
 * 相談なしの遊びなので、プレイヤーに何を指せとは言わない(手や升の名前を書かない)。
 * 羽音は敬語と「！」を使わず、プレイヤーを「君」と呼ぶ(docs/guide/hanane-character.md)。百花は「！」を使い、敬語を使わない。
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
      { from: 1, text: '今日は私も一緒に指すよ！ 順番に1手ずつね！' },
      { from: 1, text: '次につながる手を置いておくね。続きは任せたよ！' },
    ]),
    'setup-capture': Object.freeze([
      { from: 1, text: '次の番に、いいことがあるかも！' },
      { from: 1, text: 'おいしいところ、残しておいたよ！' },
      { from: 1, text: '相手は全部は守れないはず。あとは任せたよ！' },
    ]),
    'setup-promote': Object.freeze([
      { from: 1, text: '道を開けておいたよ。次の番が楽しみ！' },
      { from: 1, text: '相手の陣地、入りやすくなったと思わない？' },
    ]),
    'setup-check': Object.freeze([
      { from: 1, text: '相手の玉、ちょっと落ち着かなくなってきたね！' },
      { from: 1, text: '攻めの形を作っておいたよ！' },
    ]),
    plan: Object.freeze([
      { from: 1, text: '作戦、私もちゃんと覚えてるよ！' },
      { from: 1, text: '組み立ては順調だね！' },
    ]),
    mate: Object.freeze([{ from: 1, text: '見えたよ！ このまま決めちゃおう！' }]),
    check: Object.freeze([{ from: 1, text: '王手！ 相手はどう逃げるかな？' }]),
    capture: Object.freeze([{ from: 1, text: 'これはいただいておくね！' }]),
    defend: Object.freeze([{ from: 1, text: 'ここは私が受けておくよ！' }]),
    best: Object.freeze([
      { from: 1, text: 'うーん、ここはこれがいちばんだと思う！' },
    ]),
    win: Object.freeze([
      { from: 1, text: '二人で勝てたね！ 私もとっても指しやすかったよ！' },
      { from: 1, text: 'やったー！ 二人だと、うれしさも二人ぶんだね！' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けちゃったね。でも、息は合ってきたと思わない？' },
      { from: 1, text: '私の手も、もうひと工夫できたかな。また一緒に指そうね！' },
    ]),
  }),
  hanane: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '私は、自分がいちばんいいと思う手を指すから。君もそうして。' },
      { from: 1, text: '合わせるのは苦手。でも、悪い手は指さないよ。' },
      { from: 3, text: '君の手なら、だいたい読めると思う。始めよう。' },
      { from: 5, text: '君となら、相談しなくても平気。' },
    ]),
    mate: Object.freeze([
      { from: 1, text: '詰みがある。私が先に行くね。' },
      { from: 3, text: '読み切ったよ。君も見えてるでしょ。' },
    ]),
    check: Object.freeze([
      { from: 1, text: '王手。逃げ方は3通りくらいかな。' },
      { from: 2, text: 'ここで王手。どう逃げても、こちらがいい。' },
    ]),
    capture: Object.freeze([
      { from: 1, text: 'これは取れる。変化は全部読んだから。' },
      { from: 2, text: '駒得。あとは崩さなければいい。' },
    ]),
    defend: Object.freeze([
      { from: 1, text: '受けはこれしかない。次は君。' },
    ]),
    best: Object.freeze([
      { from: 1, text: 'ほかの手も読んだけど、これがいちばんよかった。' },
      { from: 1, text: '君のねらいとは違うかもしれない。でも、この手。' },
      { from: 3, text: 'この手の意味、君なら次の番までに分かるでしょ。' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝ちだね。君の手、私の読みと何度か同じだった。', minds: 2 },
      { from: 1, text: '勝ちだね。次も私と組んで。' },
      { from: 3, text: '二人で指すと、一人では行かない局面になる。…面白かった。' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けたね。私の手も、君に伝わりにくかったと思う。' },
      { from: 3, text: '次は、君の読みをもう少し先まで追うよ。' },
    ]),
  }),
  momoka: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '{call}と一緒に指せるんだ！ 続きは任せてね！' },
      { from: 1, text: '{call}がどうしたいか、ちゃんと見てるからね！' },
      { from: 3, text: '{call}の考えてること、最近わかるようになってきたかも！' },
      { from: 5, text: '{call}となら、何も言わなくても大丈夫！' },
    ]),
    'follow-capture': Object.freeze([
      { from: 1, text: '{call}、これをねらってたんだよね！' },
      { from: 1, text: '{call}の駒がきいてたから、思いきって取れたよ！' },
      { from: 3, text: 'やっぱりここだよね！ 気持ち、伝わってたよ！' },
    ]),
    'follow-piece': Object.freeze([
      { from: 1, text: '{call}の続き、そのまま行くね！' },
      { from: 1, text: 'その駒、もっと前に行きたかったんでしょ？' },
    ]),
    'follow-step': Object.freeze([
      { from: 1, text: '{call}の駒、もう一歩進めておくね！' },
    ]),
    'follow-aim': Object.freeze([
      { from: 1, text: '{call}のねらい、私も手伝うよ！' },
      { from: 1, text: 'そこを攻めるんだよね？ 1枚足しておくね！' },
    ]),
    guard: Object.freeze([
      { from: 1, text: '{call}の駒、私が守るね！' },
      { from: 1, text: '大丈夫、ここは支えておくよ！' },
    ]),
    plan: Object.freeze([
      { from: 1, text: '{call}の作戦どおりに進めるね！' },
      { from: 1, text: 'この形、{call}が好きなやつだよね！' },
    ]),
    mate: Object.freeze([{ from: 1, text: 'これ、詰んでる……よね！？ 行くよ！' }]),
    check: Object.freeze([{ from: 1, text: '王手！ {call}、続きお願いね！' }]),
    capture: Object.freeze([{ from: 1, text: '取れそうだから、取っちゃうね！' }]),
    defend: Object.freeze([{ from: 1, text: 'あぶない！ 私が受けるね！' }]),
    best: Object.freeze([
      { from: 1, text: 'うーん、ここはこの手かな！' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝ったー！ {call}と二人で勝ったんだよ！' },
      { from: 3, text: '{call}の手の続きを考えるの、すっごく楽しかった！' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けちゃった……。でも、{call}と指すの楽しかったよ！' },
      { from: 1, text: '次はもっと、{call}の気持ちがわかるようになるね！' },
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
