/**
 * 相棒の掛け声（docs/design/jantama-reference-design.mdの11章）。
 *
 * from: その台詞が出る絆の段(Lv1〜5)。絆が深まると、選ばれる台詞が増える。
 * {call}: 百花がプレイヤーを呼ぶ名前(player-name.mjsのmomokaCallName)。{eval}: 神の一手の評価値。
 * 羽音は敬語と「！」を使わず、プレイヤーを「君」と呼ぶ(docs/guide/hanane-character.md)。
 * 百花は明るく「！」を使い、同級生なので敬語を使わない(docs/design/team-battle-design.mdの0章)。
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
 * 相棒のここぞ(docs/design/partner-help-design.mdの5章)の言葉。仮の言葉なので、ここで書き換える。
 * titleからcheckedまでは札の言葉、answersは相棒の答え(羽音は手も手数も言わない)。
 */
export const PARTNER_HELP_TEXT = Object.freeze({
  title: 'だれに聞く？',
  hint: '次の1手',
  /** @type {Readonly<Record<string, string>>} */
  ask: Object.freeze({ hanane: '詰みがある？', momoka: '相手の狙い' }),
  checked: 'いまは王手を受けよう',
  /** 読んでいるあいだの1行。 @param {string} name */
  reading: (name) => `${name}が盤を見ているよ…`,
  failed: 'この局面はうまく読めなかったよ。閃きは減っていないよ。',
  /** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */
  answers: Object.freeze({
    hanane: Object.freeze({
      mate: '詰みはある。探してみて',
      threat: '詰みはない。それより、君の玉が詰めろ',
      safe: '詰みはない。君の玉も、まだ大丈夫',
      both: '詰みはある。外したら、君の玉が詰む',
      unknown: 'まだ読み切れない。もう少し進んだら、また聞いて',
    }),
    momoka: Object.freeze({
      aim: '相手はここを狙ってるみたい！ 点線を見て！',
      quiet: 'いまは、のんびりした手を考えてるみたい！',
    }),
  }),
});
/** @param {string} partner @param {string} answer @returns {string} */
export const partnerHelpLine = (partner, answer) => PARTNER_HELP_TEXT.answers[partner]?.[answer] ?? '';

/**
 * 結果の窓の相棒の一言の場面。
 * @param {{ won: boolean, lost: boolean, checkmate: boolean }} result
 */
export function partnerResultEvent({ won, lost, checkmate }) {
  if (won) return checkmate ? 'mate' : 'win';
  if (lost) return 'loss';
  return 'draw';
}

/*
 * ホームの相棒の一言（docs/design/jantama-reference-design.mdの22章）。ホームの絵を押すと話す。
 * 鍵は「話題-場面」。from: その一言が出る絆の段(やこび姫は段がないので1だけ)。押すたびに場面ごとの一言を替えるので、2つずつ置く。
 * {call}: 百花の呼び方、{opponent}: 竜王戦の次の相手、{feat}: 珍しい出来事の札の名前、{mate}: 詰みの手数。
 * 一言は16字まで(吹き出しを1行にし、狭い画面でもタイトルより広くしない。ホームが横に動かないように。home-partner.mjsのHOME_LINE_MAX)。
 * 次の相手が羽音(next-rival)・善彦(next-father)の一言がない人物は、next-opponentを使う。
 */

/** @type {Readonly<Record<string, Readonly<Record<string, readonly PartnerLine[]>>>>} */
export const PARTNER_HOME_LINES = Object.freeze({
  yakobihime: Object.freeze({
    'next-resume': Object.freeze([
      { from: 1, text: 'さっきの対局、続きを指そう！' },
      { from: 1, text: '盤はそのままだよ。続きから！' },
    ]),
    'next-opponent': Object.freeze([
      { from: 1, text: '{opponent}さんの得意な形、見よう！' },
      { from: 1, text: '{opponent}さんとの一局だね！' },
    ]),
    'next-entry': Object.freeze([
      { from: 1, text: 'いっしょに大会に出てみよう！' },
      { from: 1, text: '竜王戦の舞台、見てみたいな！' },
    ]),
    'next-study': Object.freeze([
      { from: 1, text: '今日も少しずつ強くなろう！' },
      { from: 1, text: 'わからない所は、私に聞いてね！' },
    ]),
    'next-play': Object.freeze([
      { from: 1, text: '1局、指そうよ！' },
      { from: 1, text: '今日はどんな作戦でいく？' },
    ]),
    'recent-god': Object.freeze([
      { from: 1, text: 'この前の神の一手、覚えてるよ！' },
      { from: 1, text: 'あの神の一手、また見たいな！' },
    ]),
    'recent-feat': Object.freeze([
      { from: 1, text: '「{feat}」、すごかったね！' },
      { from: 1, text: '「{feat}」なんて、やったね！' },
    ]),
    'recent-mate': Object.freeze([
      { from: 1, text: '{mate}手詰め、見事だったよ！' },
      { from: 1, text: 'あの{mate}手詰め、かっこよかった！' },
    ]),
    'recent-win': Object.freeze([
      { from: 1, text: 'この前の勝ち、うれしかったね！' },
      { from: 1, text: 'この前の一局、いい攻めだったよ！' },
    ]),
    'recent-loss': Object.freeze([
      { from: 1, text: '次はいっしょに勝とうね！' },
      { from: 1, text: '負けた局は、強くなる種だよ！' },
    ]),
    'recent-draw': Object.freeze([
      { from: 1, text: '千日手、どっちも譲らなかったね！' },
      { from: 1, text: '千日手なんて、めずらしいね！' },
    ]),
    cover: Object.freeze([
      { from: 1, text: 'あの{scene}、飾ってあるね！' },
      { from: 1, text: 'ノートの表紙、いい局面だよね！' },
    ]),
    'time-morning': Object.freeze([
      { from: 1, text: 'おはよう！ 朝の1局、どう？' },
      { from: 1, text: 'おはよう！ 今日もよろしくね！' },
    ]),
    'time-day': Object.freeze([
      { from: 1, text: 'こんにちは！ お昼の1局、どう？' },
      { from: 1, text: 'お昼ごはん、食べた？' },
    ]),
    'time-evening': Object.freeze([
      { from: 1, text: 'こんばんは！ 今日もおつかれ！' },
      { from: 1, text: '夜の1局、いっしょに指そう！' },
    ]),
    'time-night': Object.freeze([
      { from: 1, text: '夜ふかしさんだね。1局だけ？' },
      { from: 1, text: 'こんな時間まで、えらいね！' },
    ]),
    'season-spring': Object.freeze([
      { from: 1, text: '春だね！ 新しい戦法、どう？' },
      { from: 1, text: 'ぽかぽか陽気で、将棋日和！' },
    ]),
    'season-summer': Object.freeze([
      { from: 1, text: '暑いね！ 水分をとって指そう！' },
      { from: 1, text: '夏だね！ 熱い一局を指そう！' },
    ]),
    'season-autumn': Object.freeze([
      { from: 1, text: '秋は将棋の季節！ 指そうよ！' },
      { from: 1, text: '秋の夜長は、長考日和だね！' },
    ]),
    'season-winter': Object.freeze([
      { from: 1, text: '寒いね！ 熱い一局で温まろう！' },
      { from: 1, text: '冬は、こたつで詰将棋！' },
    ]),
    'season-newyear': Object.freeze([
      { from: 1, text: 'あけましておめでとう！' },
      { from: 1, text: '今年もいっしょに指そうね！' },
    ]),
  }),
  hanane: Object.freeze({
    'next-resume': Object.freeze([
      { from: 1, text: '対局、途中だったでしょ。' },
      { from: 1, text: '盤、そのままにしてあるよ。' },
    ]),
    'next-rival': Object.freeze([
      { from: 1, text: '次は私とだね。手加減しない。' },
      { from: 1, text: '君と指すの、楽しみにしてる。' },
    ]),
    'next-father': Object.freeze([
      { from: 1, text: '次は父さんか。気を抜かないで。' },
      { from: 1, text: '父さん、劣勢でも粘ってくるよ。' },
    ]),
    'next-opponent': Object.freeze([
      { from: 1, text: '次は{opponent}だね。どう指す？' },
      { from: 1, text: '{opponent}か。作戦は決めた？' },
    ]),
    'next-entry': Object.freeze([
      { from: 1, text: '大会、出てみたら？' },
      { from: 1, text: '大きな舞台で、君の将棋が見たい。' },
    ]),
    'next-study': Object.freeze([
      { from: 1, text: '少しずつでいい。積み重ねだから。' },
      { from: 1, text: '分からない所は、考え抜こう。' },
    ]),
    'next-play': Object.freeze([
      { from: 1, text: '1局、どう？' },
      { from: 1, text: '今日はどんな形にするの？' },
    ]),
    'recent-god': Object.freeze([
      { from: 1, text: 'この前の神の一手、まだ考えてる。' },
      { from: 1, text: 'あの一手、私には見えなかった。' },
    ]),
    'recent-feat': Object.freeze([
      { from: 1, text: '「{feat}」か。いい勝ち方。' },
      { from: 1, text: '「{feat}」、見事だったよ。' },
    ]),
    'recent-mate': Object.freeze([
      { from: 1, text: '{mate}手詰め、迷いがなかったね。' },
      { from: 1, text: 'あの{mate}手詰め、読み切ってた？' },
    ]),
    'recent-win': Object.freeze([
      { from: 1, text: 'この前の勝ち、内容もよかった。' },
      { from: 1, text: '勝ち方、きれいだった。' },
    ]),
    'recent-loss': Object.freeze([
      { from: 1, text: 'この前の負け、分かれ目は見た？' },
      { from: 1, text: '負けた局ほど、学ぶことは多いよ。' },
    ]),
    'recent-draw': Object.freeze([
      { from: 1, text: '千日手か。お互い譲らなかったね。' },
      { from: 1, text: '千日手も、立派な結果だよ。' },
    ]),
    cover: Object.freeze([
      { from: 1, text: '表紙の{scene}、いい形だね。' },
      { from: 1, text: '表紙の一局、私も並べてみたよ。' },
    ]),
    'time-morning': Object.freeze([
      { from: 1, text: 'おはよう。朝は読みが澄んでる。' },
      { from: 1, text: 'おはよう。果物、食べた？' },
    ]),
    'time-day': Object.freeze([
      { from: 1, text: 'お昼、何食べた？ 私は果物。' },
      { from: 1, text: '昼の1局、どう？' },
    ]),
    'time-evening': Object.freeze([
      { from: 1, text: 'おつかれ。夜の1局、付き合うよ。' },
      { from: 1, text: 'こんばんは。今日はどうだった？' },
    ]),
    'time-night': Object.freeze([
      { from: 1, text: '遅いね。私もまだ起きてる。' },
      { from: 1, text: '夜は読みが深くなるよね。' },
    ]),
    'season-spring': Object.freeze([
      { from: 1, text: '春だね。新しい形、試してみる？' },
      { from: 1, text: '春は眠くなる。…1局で起きる。' },
    ]),
    'season-summer': Object.freeze([
      { from: 1, text: '暑いね。冷えた果物が食べたい。' },
      { from: 1, text: '夏は短い将棋がいいね。' },
    ]),
    'season-autumn': Object.freeze([
      { from: 1, text: '秋は長い将棋を指したくなる。' },
      { from: 1, text: '秋の果物、何が好き？' },
    ]),
    'season-winter': Object.freeze([
      { from: 1, text: '寒いね。こたつで棋譜並べ、どう？' },
      { from: 1, text: '冬の朝は、頭が冴えるよ。' },
    ]),
    'season-newyear': Object.freeze([
      { from: 1, text: 'あけましておめでとう。' },
      { from: 1, text: '今年もよろしく。いい1年に。' },
    ]),
    away: Object.freeze([
      { from: 1, text: 'おかえり。待ってたよ。' },
      { from: 1, text: '久しぶり。また指そう。' },
      { from: 3, text: '久しぶり。…元気だった？' },
    ]),
    bond: Object.freeze([
      { from: 2, text: '君の将棋、少しずつ分かってきた。' },
      { from: 3, text: '君の手は、いつも考えさせられる。' },
      { from: 4, text: '君といると、考えるのが楽しい。' },
      { from: 5, text: '君が相棒でよかった。…本当だよ。' },
    ]),
  }),
  momoka: Object.freeze({
    'next-resume': Object.freeze([
      { from: 1, text: '対局の続き、一緒にやろう！' },
      { from: 1, text: '{call}、さっきの続きは？' },
    ]),
    'next-rival': Object.freeze([
      { from: 1, text: '羽音ちゃんと対局だ！ ドキドキ！' },
      { from: 1, text: 'どっちも応援しちゃう！' },
    ]),
    'next-father': Object.freeze([
      { from: 1, text: '善彦さんと対局！？ すごい！' },
      { from: 1, text: '羽音ちゃんのお父さんとだね……！' },
    ]),
    'next-opponent': Object.freeze([
      { from: 1, text: '次は{opponent}さん！ がんばろう！' },
      { from: 1, text: '{opponent}さん、強いのかな……？' },
    ]),
    'next-entry': Object.freeze([
      { from: 1, text: '大会、一緒に出てみようよ！' },
      { from: 1, text: '{call}の晴れ舞台、見たいな！' },
    ]),
    'next-study': Object.freeze([
      { from: 1, text: '一緒に練習しよう！' },
      { from: 1, text: 'コツコツいこうね！' },
    ]),
    'next-play': Object.freeze([
      { from: 1, text: '1局指そうよ！ 隣で見てるね！' },
      { from: 1, text: '今日はどんな作戦にする？' },
    ]),
    'recent-god': Object.freeze([
      { from: 1, text: 'この前の神の一手、今でも鳥肌！' },
      { from: 1, text: 'あの一手、どうして見えたの！？' },
    ]),
    'recent-feat': Object.freeze([
      { from: 1, text: '「{feat}」なんて、すごすぎ！' },
      { from: 1, text: '「{feat}」、見ちゃった！' },
    ]),
    'recent-mate': Object.freeze([
      { from: 1, text: '{mate}手詰め！ かっこよかった！' },
      { from: 1, text: '{mate}手詰め、見とれちゃった！' },
    ]),
    'recent-win': Object.freeze([
      { from: 1, text: 'この前の勝ち、うれしかった！' },
      { from: 1, text: '勝った日の{call}、輝いてた！' },
    ]),
    'recent-loss': Object.freeze([
      { from: 1, text: '次はきっと勝てるよ！' },
      { from: 1, text: '負けても、私は{call}の味方！' },
    ]),
    'recent-draw': Object.freeze([
      { from: 1, text: '千日手って、ドキドキしたね！' },
      { from: 1, text: '引き分けも、いい勝負だった！' },
    ]),
    cover: Object.freeze([
      { from: 1, text: 'あの{scene}、飾ったんだね！' },
      { from: 1, text: 'ノートの表紙、見るたび元気出る！' },
    ]),
    'time-morning': Object.freeze([
      { from: 1, text: 'おはよう！ 今日もがんばろう！' },
      { from: 1, text: 'おはよう！ 朝ごはん食べた？' },
    ]),
    'time-day': Object.freeze([
      { from: 1, text: 'こんにちは！ お昼は食べた？' },
      { from: 1, text: 'お昼休みに1局、どう？' },
    ]),
    'time-evening': Object.freeze([
      { from: 1, text: 'おつかれさま！ 来てくれた！' },
      { from: 1, text: 'こんばんは！ 今日はどうだった？' },
    ]),
    'time-night': Object.freeze([
      { from: 1, text: '夜ふかしだね！ 私も起きてる！' },
      { from: 1, text: '夜の将棋って、わくわくする！' },
    ]),
    'season-spring': Object.freeze([
      { from: 1, text: '春だね！ 桜、見に行きたいな！' },
      { from: 1, text: '新しい季節、わくわくするね！' },
    ]),
    'season-summer': Object.freeze([
      { from: 1, text: '暑いね！ アイス食べたいな……！' },
      { from: 1, text: '夏祭り、一緒に行きたいな！' },
    ]),
    'season-autumn': Object.freeze([
      { from: 1, text: '秋だね！ 読書と将棋の秋！' },
      { from: 1, text: '焼きいも、おいしい季節だね！' },
    ]),
    'season-winter': Object.freeze([
      { from: 1, text: '寒いね！ 手、冷たくない？' },
      { from: 1, text: '雪、降らないかなあ……！' },
    ]),
    'season-newyear': Object.freeze([
      { from: 1, text: 'あけおめ！ 今年もよろしくね！' },
      { from: 1, text: 'おみくじ、大吉だったよ！' },
    ]),
    away: Object.freeze([
      { from: 1, text: '{call}、おかえり！ 待ってたよ！' },
      { from: 1, text: '久しぶり！ 会えてうれしい！' },
    ]),
    bond: Object.freeze([
      { from: 2, text: '{call}と将棋すると楽しい！' },
      { from: 3, text: '私も少し強くなったんだよ！' },
      { from: 4, text: '{call}の隣が、私の特等席！' },
      { from: 5, text: 'これからも一緒に指そうね！' },
    ]),
  }),
});

/**
 * ホームの相棒どうしのやりとり(2行)。1行目は立っている相棒、2行目は相手。from: 立っている相棒の絆の段。
 * 羽音と百花だけ(やこび姫と百花・羽音のやりとりは作らない。22章)。2行目は顔と名前の札が付くので12字まで。
 * @type {readonly { from: number, lines: readonly (readonly [string, string])[] }[]}
 */
export const PARTNER_HOME_TALKS = Object.freeze([
  { from: 1, lines: [['hanane', '百花、今日のお弁当なに？'], ['momoka', 'たまご焼き！ 半分こ！']] },
  { from: 1, lines: [['hanane', '百花、この局面どう思う？'], ['momoka', 'えっ、私！？ 銀……？']] },
  { from: 2, lines: [['hanane', '百花、それマヨネーズ入ってる？'], ['momoka', '大丈夫、入ってない！']] },
  { from: 3, lines: [['hanane', '百花、最近また強くなったね。'], ['momoka', 'ほんと！？ うれしい！']] },
  { from: 1, lines: [['momoka', '羽音ちゃん、一緒に応援しよう！'], ['hanane', 'うん。私は読み筋を見る。']] },
  { from: 1, lines: [['momoka', '羽音ちゃん、果物持ってきたよ！'], ['hanane', 'ありがと。…いちご好き。']] },
  { from: 2, lines: [['momoka', '羽音ちゃん、何手先まで読めるの？'], ['hanane', '局面による、かな。']] },
  { from: 3, lines: [['momoka', '{call}、今日も強そうだね！'], ['hanane', 'うん。顔つきが違う。']] },
]);
