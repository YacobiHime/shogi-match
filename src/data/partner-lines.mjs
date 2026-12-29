/**
 * 相棒の掛け声（docs/design/jantama-reference-design.mdの11章）。
 *
 * from: その台詞が出る絆の段(Lv1〜5)。絆が深まると、選ばれる台詞が増える。
 * {call}: 百花がプレイヤーを呼ぶ名前(player-name.mjsのmomokaCallName)。{eval}: 神の一手の評価値。
 * 羽音は敬語と「！」を使わず、プレイヤーを「君」と呼ぶ(docs/guide/characters.md)。
 * 百花は明るく「！」を使い、同級生なので敬語を使わない(docs/design/team-battle-design.mdの0章)。
 */

/** @typedef {{ from: number, text: string }} PartnerLine */

/** @type {Readonly<Record<string, Readonly<Record<string, readonly PartnerLine[]>>>>} */
export const PARTNER_LINES = Object.freeze({
  hanane: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '始めよう。最初の数手で、だいたい狙いは見えるから。' },
      { from: 1, text: '横で読み筋を追ってるよ。気にせず指して。' },
      { from: 3, text: '今日はどんな形にするのかな。ちょっと楽しみだよ。' },
      { from: 5, text: '君の将棋を見るの、けっこう好きなんだ。始めよう。' },
    ]),
    tournament: Object.freeze([
      { from: 4, text: '大会の一局だね。ふだん通りでいいよ。君の読みは、私が知ってるから。' },
      { from: 4, text: '相手も調べてきてるはずだよ。でも最後に決めるのは君の判断でしょ。' },
    ]),
    check: Object.freeze([
      { from: 1, text: '王手だね。相手の逃げ道、いくつあるかな。' },
      { from: 2, text: 'ここで王手か。……うん、筋が通ってるよ。' },
      { from: 4, text: 'その王手、相手はかなり嫌がってるでしょ。' },
    ]),
    god: Object.freeze([
      { from: 1, text: '……今の手、私にも見えてなかった。評価値{eval}。やるね。' },
      { from: 3, text: '評価値{eval}。その手、君にしか見えないやつでしょ。' },
    ]),
    reversal: Object.freeze([
      { from: 1, text: '形勢がひっくり返ったよ。ここから丁寧にいこう。' },
      { from: 3, text: '逆転だね。苦しいところで投げなかったからだよ。' },
    ]),
    defense: Object.freeze([
      { from: 1, text: '詰めろ、きれいに受け切ったね。正確だったよ。' },
      { from: 3, text: 'その受けがいちばん堅いよ。安心していい。' },
    ]),
    siege: Object.freeze([
      { from: 1, text: 'あの王手、よく全部しのいだね。……少し息を詰めてたよ。' },
      { from: 3, text: 'あれだけの王手を抜けるんだね。君の隣だと、妙に安心するよ。' },
    ]),
    mate: Object.freeze([
      { from: 1, text: '最後まで読み切ったんだね。きれいな詰み筋だよ。' },
      { from: 3, text: '迷いのない寄せだったね。読みがまた速くなったでしょ。' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝ちだね。投了の前から、もう君のペースだったよ。' },
      { from: 3, text: 'おつかれさま。今日の君、冴えてたよ。' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '負けたね。でも中盤までの読みは合ってたんじゃない？' },
      { from: 1, text: 'どこで傾いたか、あとで一緒に並べようよ。' },
      { from: 3, text: '悔しい？ ……まあ私も。もう1局、指してみる？' },
    ]),
    draw: Object.freeze([
      { from: 1, text: '千日手か。お互い譲れなかったってことだね。' },
    ]),
  }),
  momoka: Object.freeze({
    start: Object.freeze([
      { from: 1, text: '{call}、今日も楽しく指そうね！' },
      { from: 1, text: 'すぐ隣で応援してるからね！' },
      { from: 3, text: '{call}の将棋って、見てるとわくわくするんだあ。' },
      { from: 5, text: '{call}と一緒なら、どんな相手でも平気だよ！' },
    ]),
    tournament: Object.freeze([
      { from: 4, text: '大会の一局だね……私までドキドキする！ でも{call}なら大丈夫！' },
      { from: 4, text: '大きな舞台だね！ 深呼吸して、いつもの{call}でいこう！' },
    ]),
    check: Object.freeze([
      { from: 1, text: '王手だよ！ 相手の王さま、びっくりしてるかも！' },
      { from: 2, text: 'いいぞいいぞー！ その勢い！' },
      { from: 4, text: '{call}の攻め、すごくかっこいい……！' },
    ]),
    god: Object.freeze([
      { from: 1, text: 'えっ、今の手すごすぎて声出なかった……！ 評価値{eval}だって！' },
      { from: 3, text: '評価値{eval}！？ そんな手、よく見つけたね！' },
    ]),
    reversal: Object.freeze([
      { from: 1, text: '逆転だよ！ 最後まで諦めなかったからだね、{call}！' },
      { from: 3, text: 'あんなに苦しかったのに、ひっくり返しちゃった……すごい！' },
    ]),
    defense: Object.freeze([
      { from: 1, text: 'ふぅ……守り切ったね！ 見てた私までほっとしちゃった。' },
      { from: 3, text: '今の攻めを受け止めるなんて、さすが{call}だよ！' },
    ]),
    siege: Object.freeze([
      { from: 1, text: '王手の連打、全部かわしたね……！ 私、心臓がばくばくしてたよ！' },
      { from: 3, text: 'あんなに王手が続いたのに受けきるなんて！ {call}、すごいなあ！' },
    ]),
    mate: Object.freeze([
      { from: 1, text: '詰みだ！ ほんとにかっこよかったよ！' },
      { from: 3, text: '{call}の寄せ、思わず見とれちゃった……！' },
    ]),
    win: Object.freeze([
      { from: 1, text: '勝ったー！ おめでとう、{call}！' },
      { from: 3, text: '隣で見てると、私までちょっと強くなった気がするよ。' },
    ]),
    loss: Object.freeze([
      { from: 1, text: '悔しいね……。でも、一生懸命考えてたのちゃんと見てたよ。' },
      { from: 1, text: '次はきっと勝てるよ！ 私も一緒に勉強するね。' },
      { from: 3, text: '負けちゃったけど、やっぱり{call}の将棋、好きだなあ。' },
    ]),
    draw: Object.freeze([
      { from: 1, text: '千日手だね！ お互い一歩も引かなかったんだね。' },
    ]),
  }),
});

/** 対局中に相棒が代わりに言う、やこび姫のほめ言葉の鍵(鍵と優先度はそのまま。11章)。 */
export const PARTNER_PRAISE_EVENTS = Object.freeze({
  'praise-god-move': 'god',
  'praise-reversal': 'reversal',
  'praise-mate-defense': 'defense',
  'praise-siege': 'siege',
});

/**
 * 相棒の台詞を1つ選ぶ。絆の段で出せる台詞から、seedで決める(同じ局面で同じ台詞)。
 * @param {string} partner
 * @param {string} event start・tournament・check・god・reversal・defense・siege・mate・win・loss・draw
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
  reading: (name) => `${name}が盤をのぞき込んでるよ…`,
  failed: 'ごめん、ここはうまく読めなかったよ。閃きは減ってないからね！',
  /** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */
  answers: Object.freeze({
    hanane: Object.freeze({
      mate: '詰みがあるよ。探してみて',
      threat: '詰みはないね。それより君の玉が詰めろだよ',
      safe: '詰みはないよ。君の玉も、まだ平気',
      both: '詰みがあるよ。外すと、君の玉が詰むからね',
      unknown: 'ちょっと読み切れないな。もう少し進んだらまた聞いて',
    }),
    momoka: Object.freeze({
      aim: '相手、ここを狙ってるみたいだよ！ 点線を見て！',
      quiet: 'いまは落ち着いて様子を見る手みたいだよ！',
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
      { from: 1, text: 'さっきの続き、ここから指そう！' },
      { from: 1, text: '盤はそのまま待ってるよ！' },
    ]),
    'next-opponent': Object.freeze([
      { from: 1, text: '{opponent}さんの得意形を見よう！' },
      { from: 1, text: '{opponent}さんとの勝負だね！' },
    ]),
    'next-entry': Object.freeze([
      { from: 1, text: 'いっしょに大会へ挑もう！' },
      { from: 1, text: '竜王戦の舞台、わくわくする！' },
    ]),
    'next-study': Object.freeze([
      { from: 1, text: '今日も一歩ずつ強くなろう！' },
      { from: 1, text: '分からない所はわたしに聞いて！' },
    ]),
    'next-play': Object.freeze([
      { from: 1, text: 'さあ、1局指そうよ！' },
      { from: 1, text: '今日はどんな作戦にする？' },
    ]),
    'recent-god': Object.freeze([
      { from: 1, text: 'あの神の一手、忘れられないよ！' },
      { from: 1, text: 'またすごい一手が見たいな！' },
    ]),
    'recent-feat': Object.freeze([
      { from: 1, text: '「{feat}」、お見事だったよ！' },
      { from: 1, text: '「{feat}」、決まったね！' },
    ]),
    'recent-mate': Object.freeze([
      { from: 1, text: '{mate}手詰め、鮮やかだったよ！' },
      { from: 1, text: 'あの{mate}手詰め、最高だった！' },
    ]),
    'recent-win': Object.freeze([
      { from: 1, text: 'この前の勝ち、気持ちよかったね！' },
      { from: 1, text: 'いい流れだったよ、この前！' },
    ]),
    'recent-loss': Object.freeze([
      { from: 1, text: '次こそ、いっしょに勝とうね！' },
      { from: 1, text: '負けた局は、次への宝物だよ！' },
    ]),
    'recent-draw': Object.freeze([
      { from: 1, text: '千日手、熱いねばり合いだった！' },
      { from: 1, text: '千日手って、めずらしいよね！' },
    ]),
    cover: Object.freeze([
      { from: 1, text: 'あの{scene}、飾ってあるね！' },
      { from: 1, text: 'ノートの表紙、惚れぼれするよ！' },
    ]),
    'time-morning': Object.freeze([
      { from: 1, text: 'おはよう！ 朝の1局いこう！' },
      { from: 1, text: 'おはよう！ 今日もよろしくね！' },
    ]),
    'time-day': Object.freeze([
      { from: 1, text: 'こんにちは！ 昼の1局どう？' },
      { from: 1, text: 'お昼ごはん、おいしかった？' },
    ]),
    'time-evening': Object.freeze([
      { from: 1, text: 'こんばんは！ 今日もおつかれ！' },
      { from: 1, text: '夜の1局、ゆっくり指そうよ！' },
    ]),
    'time-night': Object.freeze([
      { from: 1, text: '夜ふかしだね！ 1局だけ指す？' },
      { from: 1, text: 'こんな時間まで熱心だね！' },
    ]),
    'season-spring': Object.freeze([
      { from: 1, text: '春だね！ 新しい戦法を試そう！' },
      { from: 1, text: 'ぽかぽかで、将棋日和だよ！' },
    ]),
    'season-summer': Object.freeze([
      { from: 1, text: '暑いね！ 水分とって指そう！' },
      { from: 1, text: '夏だね！ 熱い勝負にしよう！' },
    ]),
    'season-autumn': Object.freeze([
      { from: 1, text: '秋は将棋の季節！ 指そうよ！' },
      { from: 1, text: '秋の夜長に、じっくり1局！' },
    ]),
    'season-winter': Object.freeze([
      { from: 1, text: '寒いね！ 熱い勝負で温まろう！' },
      { from: 1, text: '冬はこたつで詰将棋だね！' },
    ]),
    'season-newyear': Object.freeze([
      { from: 1, text: 'あけましておめでとう！' },
      { from: 1, text: '今年もいっしょに強くなろう！' },
    ]),
  }),
  hanane: Object.freeze({
    'next-resume': Object.freeze([
      { from: 1, text: '対局、途中だったよね。' },
      { from: 1, text: '盤はそのままにしてあるよ。' },
    ]),
    'next-rival': Object.freeze([
      { from: 1, text: '次は私だよ。手は抜かないから。' },
      { from: 1, text: '君と指すの、ちょっと楽しみ。' },
    ]),
    'next-father': Object.freeze([
      { from: 1, text: '次は父さんだね。気を抜かないで。' },
      { from: 1, text: '父さんは苦しくても粘るよ。' },
    ]),
    'next-opponent': Object.freeze([
      { from: 1, text: '次は{opponent}だね。作戦は？' },
      { from: 1, text: '{opponent}か。どう指すのかな。' },
    ]),
    'next-entry': Object.freeze([
      { from: 1, text: '大会、出てみたらどうかな。' },
      { from: 1, text: '大きな舞台で、君の将棋が見たい。' },
    ]),
    'next-study': Object.freeze([
      { from: 1, text: '少しずつでいいよ。積み重ねだし。' },
      { from: 1, text: '分からない所、一緒に考えよう。' },
    ]),
    'next-play': Object.freeze([
      { from: 1, text: 'ねえ、1局どうかな。' },
      { from: 1, text: '今日はどんな形にするのかな。' },
    ]),
    'recent-god': Object.freeze([
      { from: 1, text: 'あの神の一手、まだ覚えてるよ。' },
      { from: 1, text: 'あの一手、私にも見えなかった。' },
    ]),
    'recent-feat': Object.freeze([
      { from: 1, text: '「{feat}」か。やるね。' },
      { from: 1, text: '「{feat}」、見事だったよ。' },
    ]),
    'recent-mate': Object.freeze([
      { from: 1, text: '{mate}手詰め、迷いがないね。' },
      { from: 1, text: 'あの{mate}手詰め、読み切ってた？' },
    ]),
    'recent-win': Object.freeze([
      { from: 1, text: 'この前の勝ち、内容もよかったよ。' },
      { from: 1, text: 'きれいな勝ち方だったね。' },
    ]),
    'recent-loss': Object.freeze([
      { from: 1, text: 'この前の負け、並べ直した？' },
      { from: 1, text: '負けた局ほど、収穫があるよ。' },
    ]),
    'recent-draw': Object.freeze([
      { from: 1, text: '千日手か。お互い譲らないね。' },
      { from: 1, text: '千日手も、ちゃんとした勝負だよ。' },
    ]),
    cover: Object.freeze([
      { from: 1, text: '表紙の{scene}、いい局面だね。' },
      { from: 1, text: '表紙の一局、私も並べてみたよ。' },
    ]),
    'time-morning': Object.freeze([
      { from: 1, text: 'おはよう。朝は頭が澄んでるね。' },
      { from: 1, text: 'おはよう。朝、果物食べた？' },
    ]),
    'time-day': Object.freeze([
      { from: 1, text: 'お昼、何食べたの？ 私は果物。' },
      { from: 1, text: 'お昼の1局、付き合うよ。' },
    ]),
    'time-evening': Object.freeze([
      { from: 1, text: 'おつかれ。夜の1局、指す？' },
      { from: 1, text: 'こんばんは。今日はどうだった？' },
    ]),
    'time-night': Object.freeze([
      { from: 1, text: '遅いね。……まあ私も起きてる。' },
      { from: 1, text: '夜って、読みが深くなるよね。' },
    ]),
    'season-spring': Object.freeze([
      { from: 1, text: '春だね。新しい形、試そうかな。' },
      { from: 1, text: '春は眠いよ。……1局で起きる。' },
    ]),
    'season-summer': Object.freeze([
      { from: 1, text: '暑いね。冷たい果物が食べたいな。' },
      { from: 1, text: '夏は短い将棋がいいかな。' },
    ]),
    'season-autumn': Object.freeze([
      { from: 1, text: '秋は長い将棋が指したくなるね。' },
      { from: 1, text: '秋の果物、なにが好き？' },
    ]),
    'season-winter': Object.freeze([
      { from: 1, text: '寒いね。こたつで棋譜並べしない？' },
      { from: 1, text: '冬の朝って、頭が冴えるよね。' },
    ]),
    'season-newyear': Object.freeze([
      { from: 1, text: 'あけましておめでとう。' },
      { from: 1, text: '今年もよろしくね。' },
    ]),
    away: Object.freeze([
      { from: 1, text: 'おかえり。ちょっと待ってた。' },
      { from: 1, text: '久しぶり。また指そうよ。' },
      { from: 3, text: '久しぶりだね。……元気だった？' },
    ]),
    bond: Object.freeze([
      { from: 2, text: '君の将棋、すこし分かってきたよ。' },
      { from: 3, text: '君の手って、考えさせられるね。' },
      { from: 4, text: '君と盤を見るの、楽しいよ。' },
      { from: 5, text: '相棒が君でよかった。…本当だよ。' },
    ]),
  }),
  momoka: Object.freeze({
    'next-resume': Object.freeze([
      { from: 1, text: 'さっきの続き、一緒に指そう！' },
      { from: 1, text: '{call}、対局の続きは？' },
    ]),
    'next-rival': Object.freeze([
      { from: 1, text: '羽音との勝負だ！ ドキドキ！' },
      { from: 1, text: 'どっちも応援しちゃうなあ！' },
    ]),
    'next-father': Object.freeze([
      { from: 1, text: '善彦さんと対局！？ すごい！' },
      { from: 1, text: '羽音のお父さんなんだね……！' },
    ]),
    'next-opponent': Object.freeze([
      { from: 1, text: '次は{opponent}さん！ 応援する！' },
      { from: 1, text: '{opponent}さん、強いのかな……？' },
    ]),
    'next-entry': Object.freeze([
      { from: 1, text: '大会、一緒に出てみようよ！' },
      { from: 1, text: '{call}の晴れ舞台、見たいなあ！' },
    ]),
    'next-study': Object.freeze([
      { from: 1, text: '一緒に練習しようね！' },
      { from: 1, text: 'コツコツがんばろうね！' },
    ]),
    'next-play': Object.freeze([
      { from: 1, text: '1局指そうよ！ 隣で見てるよ！' },
      { from: 1, text: '今日はどんな作戦にするの？' },
    ]),
    'recent-god': Object.freeze([
      { from: 1, text: 'あの神の一手、鳥肌立ったよ！' },
      { from: 1, text: 'あの一手、よく見つけたね！？' },
    ]),
    'recent-feat': Object.freeze([
      { from: 1, text: '「{feat}」、ほんとすごい！' },
      { from: 1, text: '「{feat}」、見ちゃったよ！' },
    ]),
    'recent-mate': Object.freeze([
      { from: 1, text: '{mate}手詰め！ かっこいい！' },
      { from: 1, text: '{mate}手詰め、見とれちゃった！' },
    ]),
    'recent-win': Object.freeze([
      { from: 1, text: 'この前の勝ち、うれしかったよ！' },
      { from: 1, text: '勝った日の{call}、きらきら！' },
    ]),
    'recent-loss': Object.freeze([
      { from: 1, text: '次はぜったい勝てるよ！' },
      { from: 1, text: '負けても私は{call}の味方だよ！' },
    ]),
    'recent-draw': Object.freeze([
      { from: 1, text: '千日手、すごくドキドキしたね！' },
      { from: 1, text: '引き分けも、いい勝負だったよ！' },
    ]),
    cover: Object.freeze([
      { from: 1, text: 'あの{scene}、飾ったんだね！' },
      { from: 1, text: 'ノートの表紙、見るたび元気出る！' },
    ]),
    'time-morning': Object.freeze([
      { from: 1, text: 'おはよう！ 今日もがんばろうね！' },
      { from: 1, text: 'おはよう！ 朝ごはん食べた？' },
    ]),
    'time-day': Object.freeze([
      { from: 1, text: 'こんにちは！ お昼は食べた？' },
      { from: 1, text: 'お昼休みに1局、どうかな？' },
    ]),
    'time-evening': Object.freeze([
      { from: 1, text: 'おつかれさま！ 来てくれたね！' },
      { from: 1, text: 'こんばんは！ 今日はどうだった？' },
    ]),
    'time-night': Object.freeze([
      { from: 1, text: '夜ふかしだね！ 私も起きてるよ！' },
      { from: 1, text: '夜の将棋って、わくわくするね！' },
    ]),
    'season-spring': Object.freeze([
      { from: 1, text: '春だね！ 桜、見に行きたいなあ！' },
      { from: 1, text: '新しい季節、わくわくするね！' },
    ]),
    'season-summer': Object.freeze([
      { from: 1, text: '暑いね！ アイス食べたいなあ！' },
      { from: 1, text: '夏祭り、みんなで行きたいな！' },
    ]),
    'season-autumn': Object.freeze([
      { from: 1, text: '秋だね！ 読書と将棋の季節！' },
      { from: 1, text: '焼きいも、おいしい季節だね！' },
    ]),
    'season-winter': Object.freeze([
      { from: 1, text: '寒いね！ 手、冷えてない？' },
      { from: 1, text: '雪、降らないかなあ……！' },
    ]),
    'season-newyear': Object.freeze([
      { from: 1, text: 'あけおめ！ 今年もよろしくね！' },
      { from: 1, text: 'おみくじ、大吉だったんだよ！' },
    ]),
    away: Object.freeze([
      { from: 1, text: '{call}、おかえり！ 待ってたよ！' },
      { from: 1, text: '久しぶり！ 会えてうれしいよ！' },
    ]),
    bond: Object.freeze([
      { from: 2, text: '{call}と将棋するの楽しい！' },
      { from: 3, text: '私もすこし強くなったんだよ！' },
      { from: 4, text: '{call}の隣は、私の特等席！' },
      { from: 5, text: 'これからもずっと一緒に指そうね！' },
    ]),
  }),
});

/**
 * ホームの相棒どうしのやりとり(2行)。1行目は立っている相棒、2行目は相手。from: 立っている相棒の絆の段。
 * 羽音と百花だけ(やこび姫と百花・羽音のやりとりは作らない。22章)。2行目は顔と名前の札が付くので12字まで。
 * @type {readonly { from: number, lines: readonly (readonly [string, string])[] }[]}
 */
export const PARTNER_HOME_TALKS = Object.freeze([
  { from: 1, lines: [['hanane', '百花、今日のお弁当はなに？'], ['momoka', 'たまご焼き！ 半分こ！']] },
  { from: 1, lines: [['hanane', '百花、この局面どう見える？'], ['momoka', 'えっ、私！？ 銀かな…？']] },
  { from: 2, lines: [['hanane', '百花、それマヨ入ってない？'], ['momoka', '大丈夫、入ってないよ！']] },
  { from: 3, lines: [['hanane', '百花、最近また強くなったね。'], ['momoka', 'ほんと！？ うれしい！']] },
  { from: 1, lines: [['momoka', '羽音、一緒に応援しようよ！'], ['hanane', 'うん。私は読み筋を見る。']] },
  { from: 1, lines: [['momoka', '羽音、いちご持ってきたよ！'], ['hanane', 'ありがと。…これ好き。']] },
  { from: 2, lines: [['momoka', '羽音、何手先まで読めるの？'], ['hanane', 'うーん、局面によるかな。']] },
  { from: 3, lines: [['momoka', '{call}、今日も強そうだね！'], ['hanane', 'うん。いい顔してるよ。']] },
]);
