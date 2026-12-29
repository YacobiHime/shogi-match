// モールス信号で話す「無線で話す」の交信(docs/design/brain-training-design.mdの18-5)。
// sendは相手が送る文(A〜Zと空白)、meanはその訳、leadは届いたときの相手の一言(sendの中身は言わない。耳だけで読めるように)。
// repliesは通じる返事。wordsのどれか(空白は無視)なら通じる。freeは何でも受け取る(名前など)。reactは通じたときの相手の一言。
// 文の中の{TEXT}は届いた返事、{GREET}は時刻のあいさつ(GM・GA・GE)、{GREET_MEAN}はその訳に置きかえる(morse-talk.mjs)。
// endの交信は、相手が送り終えたらおしまい。sayはそのときの一言。clueは2回伝わらなかったときの一言(返事の符号も見せる)。
// 羽音は敬語と「！」を使わない(docs/guide/characters.md)。

export const TALK_PARTNERS = Object.freeze({
  yacobi: Object.freeze({ id: 'yacobi', name: 'やこび姫', mark: '姫', faster: false, agn: 'ごめん、うまく読めなかったよ。AGNは「もう一度」って意味だよ。' }),
  hanane: Object.freeze({ id: 'hanane', name: '天鷺羽音', mark: '羽', faster: true, agn: '……読めなかった。AGN、もう一回送って。' }),
});

const PIECES = [
  { words: ['FU'], mean: '歩', react: '歩は小さいけど、と金になると頼もしいよね！' },
  { words: ['KYO', 'KYOSHA'], mean: '香車', react: 'まっすぐ一直線、かっこいいね！' },
  { words: ['KEI', 'KEIMA'], mean: '桂馬', react: 'ぴょんと跳ねる桂馬、面白い動きだよね！' },
  { words: ['GIN'], mean: '銀', react: '銀は攻めにも受けにも活躍するね！' },
  { words: ['KIN'], mean: '金', react: '玉のそばを守る、頼れる駒だね！' },
  { words: ['KAKU'], mean: '角', react: 'ななめに遠くまで効いて気持ちいいよね！' },
  { words: ['HISHA', 'HI'], mean: '飛車', react: '飛車は攻めの主役だよ！' },
  { words: ['OU', 'GYOKU'], mean: '玉', react: '玉を選ぶなんて、なかなか通だね！' },
];

export const MORSE_TALKS = Object.freeze([
  {
    id: 'first',
    title: 'はじめての交信',
    partner: 'yacobi',
    desc: 'やこび姫と、モールスであいさつ',
    after: '',
    start: 'hi',
    nodes: {
      hi: {
        send: 'HI',
        mean: 'やあ',
        lead: '聞こえてる？ はじめての無線だよ！ 短く押すとトン、長く押すとツー。同じ言葉を返してみて！',
        replies: [{ words: ['HI', 'HELLO'], mean: 'やあ', next: 'shogi', react: '届いたよ！ ちゃんと読めたね！' }],
      },
      shogi: {
        send: 'SHOGI',
        mean: '将棋しよう？',
        lead: '次はもうちょっと長いよ。YES か NO で答えてね！',
        replies: [
          { words: ['YES', 'OK'], mean: 'いいよ', next: 'yes', react: 'やったー！' },
          { words: ['NO'], mean: 'いやだ', next: 'no', react: 'えーっ！ じゃあまた今度ね。' },
        ],
      },
      yes: { send: 'FB', mean: 'すばらしい（無線の言葉）', end: true, say: 'FBは無線で「いいね」の意味だよ。はじめての交信、大成功！' },
      no: { send: 'OK GN', mean: 'わかった、おやすみ', end: true, say: 'GNは「おやすみ」の意味だよ。はじめての交信、大成功！' },
    },
  },
  {
    id: 'ham',
    title: '無線のあいさつ',
    partner: 'yacobi',
    desc: '本物の無線の呼びかけと返事',
    after: 'first',
    start: 'cq',
    nodes: {
      cq: {
        send: 'CQ DE HIME K',
        mean: 'だれか聞こえますか、こちら姫、どうぞ',
        lead: '本物の無線の呼びかけを送るよ！ 長いから何度聞いても大丈夫。受け取ったら R って返してね。',
        replies: [{ words: ['R', 'RR', 'OK'], mean: '受け取った', next: 'name', react: 'つながった！ CQは「だれか聞こえますか」、DEは「こちらは」、Kは「どうぞ」だよ！' }],
      },
      name: {
        send: 'NAME',
        mean: 'お名前は？',
        lead: 'あなたの名前をローマ字で打ってみて！',
        replies: [{ free: true, mean: '名前（ローマ字）', next: 'hello', react: '' }],
      },
      hello: {
        send: 'HI {TEXT} {GREET}',
        mean: 'やあ、{TEXT}。{GREET_MEAN}',
        lead: '名前と、いまの時間のあいさつを送ったよ。同じあいさつを返してね！',
        replies: [{ words: ['GM', 'GA', 'GE', '{GREET}'], mean: '{GREET_MEAN}', next: 'bye', react: 'GMはおはよう、GAはこんにちは、GEはこんばんは。無線は時間であいさつを変えるんだよ！' }],
      },
      bye: {
        send: 'TU GB',
        mean: 'ありがとう、さようなら',
        lead: '最後のあいさつだよ！ 届いた言葉をそのまま返せばおしまい。',
        replies: [{ words: ['TU GB', 'TU', 'GB'], mean: 'ありがとう、さようなら', next: 'end', react: 'TUは「ありがとう」、GBは「さようなら」だよ！' }],
      },
      end: { send: 'GB', mean: 'さようなら', end: true, say: '交信おしまい！ CQ・DE・K・R・TU、無線の言葉を5つも使えたね！' },
    },
  },
  {
    id: 'koma',
    title: '好きな駒は？',
    partner: 'yacobi',
    desc: 'ローマ字で、将棋の話',
    after: 'ham',
    start: 'shogi',
    nodes: {
      shogi: {
        send: 'SHOGI',
        mean: '将棋は好き？',
        lead: '将棋の話をしようよ！ YES か NO で答えてね。',
        replies: [
          { words: ['YES', 'OK'], mean: '好き', next: 'fav', react: 'わたしも大好き！' },
          { words: ['NO'], mean: 'まだそうでもない', next: 'fav', react: 'これからきっと好きになるよ！' },
        ],
      },
      fav: {
        send: 'FAV KOMA',
        mean: '好きな駒は？',
        lead: '好きな駒をローマ字で送ってね！（FU・KYO・KEI・GIN・KIN・KAKU・HISHA・OU）',
        replies: PIECES.map((piece) => ({ ...piece, next: 'sente' })),
      },
      sente: {
        send: 'SENTE GOTE',
        mean: '先手と後手、どっちがいい？',
        lead: '2つの言葉を送るよ。読めたら、好きなほうを1つ返してね！',
        replies: [
          { words: ['SENTE'], mean: '先手', next: 'gl', react: '先手は先に仕掛けられるね！' },
          { words: ['GOTE'], mean: '後手', next: 'gl', react: '後手は相手の出方を見て動けるね！' },
        ],
      },
      gl: { send: 'GL', mean: '幸運を（Good Luck）', end: true, say: '次の対局もがんばろうね！ GLは「幸運を」って意味の無線の言葉だよ！' },
    },
  },
  {
    id: 'hanane',
    title: '羽音からの信号',
    partner: 'hanane',
    desc: '少し速い信号と、羽音の謎かけ',
    after: 'koma',
    start: 'hi',
    nodes: {
      hi: {
        send: 'HI',
        mean: '……やあ',
        lead: 'モールス、もう覚えたんだ。少し速めに送るよ。',
        replies: [{ words: ['HI', 'HELLO'], mean: 'やあ', next: 'seq', react: 'ちゃんと聞こえてるね。' }],
      },
      seq: {
        send: 'E I S',
        mean: 'E、I、S……',
        lead: '次に来る文字を1つ送って。法則、分かる？',
        clue: 'トンの数を数えてみたら？',
        replies: [{ words: ['H'], mean: '次の文字', next: 'seq2', react: 'そう。トンが1つずつ増えてるんだよ。' }],
      },
      seq2: {
        send: 'T M',
        mean: 'T、M……',
        lead: 'じゃあ、これはどう？',
        clue: '今度はツーの数だよ。',
        replies: [{ words: ['O'], mean: '次の文字', next: 'end', react: '正解。ツーが3つだね。' }],
      },
      end: { send: 'FB', mean: 'やるね（すばらしい）', end: true, say: 'けっこう速いね。また気が向いたら送るよ。' },
    },
  },
  {
    id: 'free',
    title: '自由に話す',
    partner: 'yacobi',
    desc: '何を送っても、やこび姫が受け取る',
    after: 'first',
    free: true,
    start: '',
    nodes: {},
  },
].map((talk) => Object.freeze(talk)));
