import { Position, RecordMetadataKey, SpecialMoveType, Square, importKIF } from "tsshogi";
import { appendUsiMove, createGameRecord } from "../../board/game-state";
import { AI_PIECE_POINTS, PIECE_POINTS, PROMOTED_PIECE_POINTS } from "../rules/piece-points.mjs";
import {
  AMANO_SOHO_KIFU,
  COMPUTER_SHOGI_TOP_KIFU,
  FUJII_SOTA_RYUOH_36_4_KIFU,
  HABU_YOSHIHARU_52GIN_KIFU,
  KIMURA_YOSHIO_FIRST_MEIJIN_KIFU,
  KOYAMA_REO_ENTRANCE_KIFU,
  MASUDA_KOZO_35GIN_KIFU,
  NAKAHARA_MAKOTO_MEIJIN_KIFU,
  OHASHI_SOKEI_SANSA_KIFU,
  OYAMA_YASUHARU_FIRST_MEIJIN_KIFU,
  TANIGAWA_KOJI_YOUNGEST_MEIJIN_KIFU,
} from "../../data/reference-kifu.mjs";
import { GLOSSARY_ENTRIES } from "../../data/shogi-glossary.mjs";
import { KIFU_DEX_GAMES } from "../../data/kifu-dex-games.mjs";
import { ZUKOU_SET } from "../problems/problem-set.mjs";
import { pieceReachSquares } from "../rules/piece-reach.mjs";

export { pieceReachSquares };

/**
 * 駒図鑑・手筋図鑑・将棋界図鑑・将棋用語辞典・棋譜図鑑の収録内容。
 * 各項目は盤面（SFENまたは平手からの手順）と、升の色付け・矢印・解説を持つ。
 * 代表局の棋譜（KIF形式）を持つ項目は、定跡図鑑と同じように1手ずつ並べられる。
 * flipを付けた項目は、後手を下にした盤面で開く。
 * 升はUSI表記（例: 5e）。先手側から見た盤面で書く。
 */

const STANDARD = "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1";

/** 5五に1枚だけ駒を置いた局面。玉は動きの範囲に入らない8一・2九へ置く。 */
function lonePieceSfen(symbol) {
  if (symbol === "K") return "1k7/9/9/9/4K4/9/9/9/9 b - 1";
  return `1k7/9/9/9/4${symbol}4/9/9/9/7K1 b - 1`;
}

export const REFERENCE_DEX_KINDS = Object.freeze({
  piece: {
    title: "駒図鑑",
    listLabel: "駒一覧",
    description: "駒の動き・役割・弱点を盤面で確かめよう！",
  },
  tesuji: {
    title: "手筋図鑑",
    listLabel: "格言一覧",
    description: "「端玉には端歩」みたいな格言と使いどころを紹介するよ！",
  },
  world: {
    title: "将棋界図鑑",
    listLabel: "項目一覧",
    description: "将棋の歴史や名棋士のエピソードをたっぷり紹介するよ！",
  },
  glossary: {
    title: "将棋用語辞典",
    listLabel: "用語一覧",
    description: "「詰めろ」「さばき」みたいな将棋の言葉を盤面で確かめよう！",
  },
  // 棋譜図鑑(docs/design/kifu-dex-design.md)。将棋DB2の棋譜から選んだ対局を1手ずつ並べる。
  kifu: {
    title: "棋譜図鑑",
    listLabel: "対局一覧",
    description: "名手たちの名局を1手ずつ並べて味わおう！",
  },
});

const PIECE_ENTRIES = [
  {
    id: "piece-values", group: "駒の価値", label: "駒の価値 tier表",
    // 盤面の代わりに表を出す項目。点数はよく使われる目安で、局面によって変わる。
    // 値は将棋教室・学習対局の駒得の数字と共通(piece-points.mjs)。
    table: [
      { tier: "別格", pieces: [{ label: "玉将・王将", images: ["black_king2", "black_king"], points: "∞" }] },
      { tier: "S", pieces: [
        { label: "竜王", images: ["black_dragon"], points: PROMOTED_PIECE_POINTS["+R"] },
        { label: "竜馬", images: ["black_horse"], points: PROMOTED_PIECE_POINTS["+B"] },
        { label: "飛車", images: ["black_rook"], points: PIECE_POINTS.R },
      ] },
      { tier: "A", pieces: [
        { label: "角行", images: ["black_bishop"], points: PIECE_POINTS.B },
        { label: "と金", images: ["black_prom_pawn"], points: PROMOTED_PIECE_POINTS["+P"] },
      ] },
      { tier: "B", pieces: [
        { label: "金将", images: ["black_gold"], points: PIECE_POINTS.G },
        { label: "成銀・成桂・成香", images: ["black_prom_silver", "black_prom_knight", "black_prom_lance"], points: PROMOTED_PIECE_POINTS["+S"] },
        { label: "銀将", images: ["black_silver"], points: PIECE_POINTS.S },
      ] },
      { tier: "C", pieces: [
        { label: "桂馬", images: ["black_knight"], points: PIECE_POINTS.N },
        { label: "香車", images: ["black_lance"], points: PIECE_POINTS.L },
      ] },
      { tier: "D", pieces: [{ label: "歩兵", images: ["black_pawn"], points: PIECE_POINTS.P }] },
    ],
    // やねうら王の探索で、駒得の見積もり（静的交換評価など）に使う駒の値。歩＝90を基準とする。
    aiTable: {
      title: "将棋AI（やねうら王）が使う駒の価値",
      note: "歩を90点としたときの点数だよ！ 右は歩を1としたときの目安だね。",
      pieces: [
        { label: "歩兵", images: ["black_pawn"], value: AI_PIECE_POINTS["P"] },
        { label: "香車", images: ["black_lance"], value: AI_PIECE_POINTS["L"] },
        { label: "桂馬", images: ["black_knight"], value: AI_PIECE_POINTS["N"] },
        { label: "銀将", images: ["black_silver"], value: AI_PIECE_POINTS["S"] },
        { label: "金将", images: ["black_gold"], value: AI_PIECE_POINTS["G"] },
        { label: "角行", images: ["black_bishop"], value: AI_PIECE_POINTS["B"] },
        { label: "飛車", images: ["black_rook"], value: AI_PIECE_POINTS["R"] },
        { label: "と金・成香・成桂・成銀", images: ["black_prom_pawn", "black_prom_lance", "black_prom_knight", "black_prom_silver"], value: AI_PIECE_POINTS["+P"] },
        { label: "竜馬", images: ["black_horse"], value: AI_PIECE_POINTS["+B"] },
        { label: "竜王", images: ["black_dragon"], value: AI_PIECE_POINTS["+R"] },
      ],
    },
    overview: "駒にはだいたいの「価値」があるよ！ 交換の損得の目安にしよう！",
    rows: [
      ["強さの順番", "成る前は歩＜香車＜桂馬＜銀＜金＜角＜飛車の順に高いよ！ 大駒の飛車と角は別格で、金銀は守りの要なんだ。桂は動きこそ少ないけど駒を飛び越えて両取りできるぶん香より上だよ。"],
      ["使い方", "駒交換では取った駒と取られた駒の点数を比べよう！ 銀（5点）で金（6点）を取れば1点得だよ。成駒を取っても持ち駒になるのは元の駒だから、教室や学習対局の「＋」は元の駒の点数だよ（と金は＋1）。"],
      ["将棋AIの見方", "やねうら王も駒の価値を持ってて、歩の約3.5倍が香、約6倍が金、11倍が飛車だよ！ 実際の形勢判断は駒の位置や玉の堅さまで含めて評価関数（NNUE）で計算するんだ。"],
      ["注意点", "点数はあくまで目安だよ！ 玉のそばの駒や攻めに欠かせない駒は、局面によっては点数以上の働きをするんだ。"],
      ["格言", "「終盤は駒の損得より速度」！ 終盤では駒得より早く相手玉へ迫るほうが大事だよ！"],
    ],
  },
  {
    id: "pawn", group: "基本の駒", label: "歩兵（ふ）", pieceSquare: "5e", sfen: lonePieceSfen("P"),
    overview: "一番多い小さな駒！ でも歩の使い方で強さが決まるんだ！",
    rows: [
      ["動き", "前に1マスだけ進めるよ！ 敵陣（奥の3段）に入ると「と金」に成れるんだ。"],
      ["役割", "最前線でぶつかって攻めのきっかけを作るよ！ 持ち駒の歩は壁や受けにも大活躍！"],
      ["弱点", "後ろにも横にも動けないよ。同じ筋に2枚打つ「二歩」と、打って詰ませる「打ち歩詰め」は反則だから要注意！"],
      ["格言", "「歩のない将棋は負け将棋」！ 持ち駒に歩が1枚あるだけで攻めも受けもぐっと楽になるよ。"],
    ],
  },
  {
    id: "lance", group: "基本の駒", label: "香車（きょう）", pieceSquare: "5e", sfen: lonePieceSfen("L"),
    overview: "まっすぐ前だけに突き進む、一直線の駒だよ！",
    rows: [
      ["動き", "前にどこまでも進めるよ！ 途中の駒を飛び越えることはできないんだ。"],
      ["役割", "端攻めのエース！ 2枚まとめて串刺しにする「田楽刺し」も大得意だよ！"],
      ["弱点", "後ろにも横にも動けないよ。前に駒を置かれるとそこでピタッと止まっちゃうんだ。"],
      ["格言", "「下段の香に力あり」！ 自陣の一番下から打つと筋全体ににらみが利くよ。"],
    ],
  },
  {
    id: "knight", group: "基本の駒", label: "桂馬（けい）", pieceSquare: "5e", sfen: lonePieceSfen("N"),
    overview: "駒を飛び越せる唯一の駒！ ぴょんと跳ねる動きが楽しいよ！",
    rows: [
      ["動き", "2つ前の左右どちらかへ跳ぶよ！ 途中に駒があっても飛び越えられるんだ！"],
      ["役割", "2枚同時にねらう「両取り」が得意！ 銀と組んで攻めの援軍にするとすごく強いよ。"],
      ["弱点", "前にしか跳べず戻れないよ。跳ねた先で歩に取られやすいから気をつけてね！"],
      ["格言", "「桂の高跳び歩の餌食」！ むやみに跳ねると歩にあっさり取られちゃうよ。"],
    ],
  },
  {
    id: "silver", group: "基本の駒", label: "銀将（ぎん）", pieceSquare: "5e", sfen: lonePieceSfen("S"),
    overview: "前に強くて斜めに下がれる駒！ 攻めも守りも頼もしいよ！",
    rows: [
      ["動き", "前の3マスと斜め後ろの2マスに動けるよ！"],
      ["役割", "棒銀や早繰り銀では攻めの主力、美濃囲いや矢倉囲いでは守りの要になる万能駒だよ！"],
      ["弱点", "真横と真後ろには動けないよ。横からの攻めはちょっと受けにくいんだ。"],
      ["格言", "「銀は千鳥に使え」！ 斜めにジグザグ動かすと銀の力がどんどん光るよ。"],
    ],
  },
  {
    id: "gold", group: "基本の駒", label: "金将（きん）", pieceSquare: "5e", sfen: lonePieceSfen("G"),
    overview: "玉を守る頼もしい駒！ 詰みのトドメにも大活躍だよ！",
    rows: [
      ["動き", "前3マス・左右2マス・真後ろ1マスに動けるよ！ 斜め後ろ2つにだけ動けないんだ。"],
      ["役割", "玉のそばで囲いの中心になるよ！ 「頭金」で相手玉を詰ませるトドメ役も大得意！"],
      ["弱点", "斜め後ろに戻れないから前に出すぎ注意！ 金は成れない駒なんだよ。"],
      ["格言", "「金はとどめに残せ」！ 最後の詰み用に持ち駒の金は大事に取っておこうね。"],
    ],
  },
  {
    id: "bishop", group: "大駒", label: "角行（かく）", pieceSquare: "5e", sfen: lonePieceSfen("B"),
    overview: "斜めにどこまでも走る大駒！ 遠くからズバッと狙えるよ！",
    rows: [
      ["動き", "斜め4方向にどこまでも進めるよ！ 成ると「竜馬（馬）」にパワーアップ！"],
      ["役割", "遠くから2枚ねらう両取りが得意だよ！ 角道を開けるか止めるかで戦型がガラッと変わるんだ。"],
      ["弱点", "縦横の隣には動けないよ。特に真上（角の頭）が弱点になりやすいから要注意！"],
      ["格言", "「遠見の角に好手あり」！ 遠くから打つ角が思わぬ好手になることがあるよ。"],
    ],
  },
  {
    id: "rook", group: "大駒", label: "飛車（ひしゃ）", pieceSquare: "5e", sfen: lonePieceSfen("R"),
    overview: "縦横どこまでも走れる最強の攻め駒だよ！",
    rows: [
      ["動き", "縦と横にどこまでも走れるよ！ 成ると「竜王（竜）」になるんだ！"],
      ["役割", "攻めの大黒柱！ 2筋に置いたままが「居飛車」、左へ振る作戦が「振り飛車」だよ！"],
      ["弱点", "斜めには動けないよ。角や銀に斜めから狙われると狭くなりやすいから気をつけてね。"],
      ["格言", "「玉飛接近すべからず」！ 玉と飛車が近いとまとめて狙われやすいよ。"],
    ],
  },
  {
    id: "king", group: "玉", label: "玉将・王将（ぎょく・おう）", pieceSquare: "5e", sfen: lonePieceSfen("K"),
    overview: "取られたら負けの大事な駒！ しっかり囲って守ろうね！",
    rows: [
      ["動き", "周りの8マスに1マスずつ動けるよ！"],
      ["役割", "詰まされたら負けの大将だよ！ 囲いを作って金銀でしっかり守るのが基本なんだ。"],
      ["弱点", "1マスずつしか動けないから、大駒や持ち駒で包まれると逃げ切れなくなるよ。"],
      ["豆知識", "上位の人が「王将」、下位の人が「玉将」を使うのが将棋界のならわしだよ！"],
    ],
  },
  {
    id: "tokin", group: "成り駒", label: "と金", pieceSquare: "5e", sfen: lonePieceSfen("+P"),
    overview: "歩が成った駒！ 金と同じ動きなのに取られても歩1枚の損だけ！",
    rows: [
      ["動き", "金と同じで、斜め後ろ以外の6マスに動けるよ！"],
      ["役割", "相手の金銀をはがす攻めに最強！ 取られても相手には歩1枚しか渡らないんだ！"],
      ["弱点", "1マスずつゆっくり進むから、遠くを攻めるには少し時間がかかるよ。"],
      ["格言", "「と金のおそはや」！ 遅く見えて実は速く寄るのがと金のすごさだよ！"],
    ],
  },
  {
    id: "promoted-minor", group: "成り駒", label: "成香・成桂・成銀", pieceSquare: "5e", sfen: lonePieceSfen("+S"),
    overview: "香・桂・銀が成ると、どれも金と同じ動きになるよ！",
    rows: [
      ["動き", "金と同じで斜め後ろ以外の6マスに動けるよ！ 盤面は成銀の例だよ。"],
      ["役割", "香や桂は成ると横や後ろにも動けて、戦力が一気に跳ね上がるよ！"],
      ["注意点", "銀は成ると斜め後ろに下がれなくなるよ。あえて成らない「不成」が好手のことも多いんだ。"],
      ["コツ", "成香・成桂は後ろにも動けるから、攻めたあと自陣へ引き戻して守りにも使えるよ！"],
    ],
  },
  {
    id: "dragon", group: "成り駒", label: "竜王（りゅう）", pieceSquare: "5e", sfen: lonePieceSfen("+R"),
    overview: "飛車が成った最強クラスの駒！ 斜めにも1マス動けるよ！",
    rows: [
      ["動き", "飛車の動きに斜め4マスの1マス動きがプラスされるよ！"],
      ["役割", "敵陣で暴れる攻めの切り札！ 横から玉をにらむとめちゃくちゃ受けにくいよ！"],
      ["弱点", "強いぶん狙われやすいよ。取られると一気に形勢が変わるから大事に扱おうね。"],
      ["格言", "「竜は敵陣に、馬は自陣に」！ 竜は攻め、馬は守りに使うと本領発揮だよ！"],
    ],
  },
  {
    id: "horse", group: "成り駒", label: "竜馬（うま）", pieceSquare: "5e", sfen: lonePieceSfen("+B"),
    overview: "角が成った駒！ 縦横にも1マス動けて守りも鉄壁だよ！",
    rows: [
      ["動き", "角の動きに縦横4マスの1マス動きがプラスされるよ！"],
      ["役割", "自陣へ引いて玉のそばに置くと、とびきり堅い守りになるよ！"],
      ["弱点", "遠くまで利くぶん利きをさえぎられると力が半減しちゃうんだ。"],
      ["格言", "「馬の守りは金銀三枚」！ 自陣の馬は金銀3枚ぶんの守り力があるよ！"],
    ],
  },
];

const TESUJI_ENTRY_LIST = [
  {
    id: "edge-king-edge-pawn", group: "攻めの格言", label: "端玉には端歩",
    sfen: "8k/9/7pp/9/8P/9/9/9/4K3L b - 1",
    arrows: ["1e1d"], marks: [["1a", "target"], ["1d", "key"], ["1i", "key"]],
    overview: "端に逃げた玉には端の歩を突いて迫ろう！",
    rows: [
      ["意味", "端歩をぶつけて1九の香の道を開けよう！ 同歩なら同香で玉のそばまで迫れるよ！"],
      ["使いどころ", "端歩の突き捨てから香・桂・持ち歩で端を攻めると、少ない駒でも崩せるよ！"],
    ],
  },
  {
    id: "drop-to-bottom", group: "攻めの格言", label: "玉は下段に落とせ",
    sfen: "4k4/9/4P4/9/9/9/9/9/4K4 b G 1",
    arrows: ["G*5b"], marks: [["5a", "target"], ["5b", "key"]],
    overview: "玉は一番下の段へ落とすと詰ませやすいよ！",
    rows: [
      ["意味", "下段の玉は後ろへ逃げられないから、上から押さえるだけで詰みやすいんだ！"],
      ["例", "盤面では歩に支えられた5二金で「頭金」の詰み！ 玉が上にいるとこうはいかないよ。"],
      ["関連", "「金はとどめに残せ」！ 最後の頭金用に持ち駒の金を取っておこうね。"],
    ],
  },
  {
    id: "one-gap-dragon", group: "攻めの格言", label: "一間竜は受けにくい",
    sfen: "4k4/9/6+R2/9/9/9/9/9/4K4 b - 1",
    arrows: ["3c3a"], marks: [["5a", "target"], ["4a", "key"]],
    overview: "玉と竜の間を1マスあけた「一間竜」は、とびきり強い形だよ！",
    rows: [
      ["意味", "玉から1マス離れて横から王手すると、合い駒も竜の斜め利きで取られやすいよ！"],
      ["使いどころ", "3一竜みたいに一間あけて王手すると受けに困るよ！ 寄せの基本形として覚えよう。"],
    ],
  },
  {
    id: "knight-fork", group: "攻めの格言", label: "ふんどしの桂",
    sfen: "k2r1g3/9/9/9/5N3/9/9/9/4K4 b - 1",
    arrows: ["4e5c"], marks: [["6a", "target"], ["4a", "target"], ["5c", "key"]],
    overview: "桂馬で2枚の駒をいっぺんに狙う、爽快な両取りだよ！",
    rows: [
      ["意味", "桂馬の跳び先2つに相手の駒がいると片方は必ず取れるよ！ ふんどし形だからこの名前！"],
      ["使いどころ", "5三へ跳ねて6一飛と4一金の両取り！ 駒を飛び越えるから守りにくいよ。"],
      ["ポイント", "成らずに跳ねるのがポイント！ 成桂になると金と同じ動きで両取りが消えちゃうよ！"],
    ],
  },
  {
    id: "rook-pawn-exchange", group: "攻めの格言", label: "飛車先の歩交換三つの得あり",
    moves: ["2g2f", "8c8d", "2f2e", "8d8e", "6i7h", "4a3b"],
    arrows: ["2e2d"], marks: [["2d", "key"]],
    overview: "飛車先の歩を交換するといいことが3つもあるよ！",
    rows: [
      ["意味", "歩が1枚増える・飛車が前へ出て働ける・相手陣を押さえ込める、の3つが得だよ！"],
      ["使いどころ", "2四歩・同歩・同飛が基本の歩交換！ 相手が受けてなければどんどん交換しよう！"],
    ],
  },
  {
    id: "chasing-check", group: "寄せの格言", label: "王手は追う手",
    sfen: "9/4k4/9/9/7R1/9/9/9/4K4 b - 1",
    arrows: ["2e2b"], marks: [["5b", "target"]],
    overview: "むやみに王手すると相手玉を逃がしちゃうよ！",
    rows: [
      ["意味", "王手で玉を広いほうへ逃がしちゃうと、かえって寄せにくくなるっていう教えだよ！"],
      ["例", "2二飛の王手は玉を4一や6三へ逃がすだけ。王手より逃げ道を消す手を考えようね。"],
    ],
  },
  {
    id: "wrap-the-king", group: "寄せの格言", label: "玉は包むように寄せよ",
    sfen: "9/4k4/2S3G2/9/9/9/9/9/4K4 b - 1",
    marks: [["5b", "target"], ["4b", "key"], ["6b", "key"]],
    overview: "玉は左右から包み込むように寄せよう！",
    rows: [
      ["意味", "片側から攻めると反対へ逃げられちゃうよ。両側から逃げ道をふさぐのが寄せのコツ！"],
      ["例", "7三銀と3三金が玉の左右の逃げ道をにらんでるよ！ ここから包むように迫ろう！"],
    ],
  },
  {
    id: "lure-gold-diagonally", group: "寄せの格言", label: "金は斜めに誘え",
    sfen: "4k4/4g4/9/9/9/9/9/9/4K4 b P 1",
    arrows: ["P*4c"], marks: [["5b", "target"], ["4c", "key"]],
    overview: "守りの金は斜め前へおびき出すと弱くなるよ！",
    rows: [
      ["意味", "金は斜め後ろに下がれないから、斜め前へ誘い出すと元の位置へ戻れないんだ！"],
      ["例", "4三歩に同金と取らせれば5二へ戻れなくなって玉の守りが薄くなるよ！"],
    ],
  },
  {
    id: "focal-pawn", group: "歩の手筋", label: "焦点の歩に好手あり",
    sfen: "4k4/3g1s3/9/9/9/9/9/9/4K4 b P 1",
    arrows: ["P*5c"], marks: [["5c", "key"], ["6b", "target"], ["4b", "target"]],
    overview: "相手の利きが集まるマスに歩を打つと、鋭い好手になりやすいよ！",
    rows: [
      ["意味", "2枚以上が守るマス（焦点）に歩を打つと、どれで取っても別の守りが崩れるんだ！"],
      ["例", "5三は6二金と4二銀の両方が守るマス。ここに歩を打てば同金でも同銀でも形が乱れるよ！"],
    ],
  },
  {
    id: "dangling-pawn", group: "歩の手筋", label: "垂れ歩",
    sfen: "4k4/9/9/9/9/9/9/9/4K4 b P 1",
    arrows: ["P*2d"], marks: [["2c", "key"]],
    overview: "敵陣の手前に歩を打ってと金をねらう手筋だよ！",
    rows: [
      ["意味", "敵陣一歩手前（4段目）に打つ歩は、次に敵陣へ入って「と金」になれる「垂れ歩」だよ！"],
      ["使いどころ", "すぐ取られないマスへ垂らすのがコツ！ と金になれば金銀はがしに大活躍だよ！"],
    ],
  },
  {
    id: "tapping-pawn", group: "歩の手筋", label: "叩きの歩",
    sfen: "4k4/5g3/9/9/9/9/9/9/4K4 b P 1",
    arrows: ["P*4c"], marks: [["4b", "target"]],
    overview: "相手の駒の頭に歩を叩いて、形を崩す手筋だよ！",
    rows: [
      ["意味", "駒の真正面に歩を叩くと取るか逃げるかの二択！ 駒をずらして陣形を崩せるよ！"],
      ["例", "4三に歩を叩くと4二金は取るか逃げるかしかないね。どっちでも守りの形が変わるよ！"],
    ],
  },
  {
    id: "one-pawn", group: "歩の手筋", label: "一歩千金",
    sfen: "4k4/9/7+r1/9/9/9/9/9/7K1 b P 1",
    arrows: ["P*2h"], marks: [["2i", "target"], ["2h", "key"]],
    overview: "持ち駒の歩1枚には千金の値打ちがあるよ！",
    rows: [
      ["意味", "歩は1点でも持ち駒に1枚あるだけで攻めも受けもできる大事な駒って意味だよ！"],
      ["例", "盤面では2八歩の合い駒で竜の王手をストップ！ 歩がないと高い駒で受ける羽目になるよ。"],
    ],
  },
  {
    id: "early-escape", group: "守りの格言", label: "玉の早逃げ八手の得",
    sfen: "4k4/9/8+r/9/9/9/7PP/7S1/8K b - 1",
    arrows: ["1i2i"], marks: [["1i", "target"], ["2i", "key"]],
    overview: "危なくなる前に一手早く玉を逃がしておこう！",
    rows: [
      ["意味", "王手される前に安全なマスへ逃がしておくと何手分もの得になるっていう教えだよ！"],
      ["使いどころ", "1筋の竜が玉をにらんでるよ。歩で防げてるうちに2九へ寄せておくとぐっと安心！"],
    ],
  },
  {
    id: "avoid-idle-king", group: "守りの格言", label: "居玉は避けよ",
    moves: ["7g7f", "3c3d", "2g2f", "4c4d"],
    arrows: ["5i6h"], marks: [["5i", "target"]],
    overview: "玉が初期位置のまま戦うとすぐ攻められちゃうよ！",
    rows: [
      ["意味", "5九のままの玉が「居玉」だよ。飛車角の筋に入りやすく戦いが始まると危ないんだ！"],
      ["使いどころ", "開戦する前に6八玉みたいに一手でも動かして囲いを作ろうね！"],
    ],
  },
  {
    id: "three-guards", group: "守りの格言", label: "玉の守りは金銀三枚",
    sfen: "4k4/9/9/9/9/9/PPPPPPPPP/3RG1SK1/5G3 b - 1",
    marks: [["5h", "key"], ["3h", "key"], ["4i", "key"]],
    overview: "玉は金と銀あわせて3枚で守ると堅いよ！",
    rows: [
      ["意味", "囲いは金銀3枚が基本！ 2枚じゃ薄いし4枚使うと攻め駒が足りなくなりやすいんだ。"],
      ["例", "盤面は「美濃囲い」！ 3八銀と4九・5八金の3枚で2八玉をガッチリ守ってるよ！"],
    ],
  },
  {
    id: "high-knight", group: "駒の使い方", label: "桂の高跳び歩の餌食",
    sfen: "4k4/4s4/4p4/9/4N4/9/9/9/4K4 w - 1",
    arrows: ["5c5d"], marks: [["5e", "target"], ["4c", "key"], ["6c", "key"]],
    overview: "桂馬を跳ねすぎると歩に取られちゃうよ！",
    rows: [
      ["意味", "高く跳ねた桂は戻れないから、歩で頭を叩かれると逃げ道がなくなっちゃうんだ！"],
      ["例", "後手に5四歩と突かれると4三も6三も銀が利いてて、桂が助からないよ！"],
    ],
  },
  {
    id: "bottom-lance", group: "駒の使い方", label: "下段の香に力あり",
    sfen: "4k3l/8p/9/9/9/9/9/9/4K3L b - 1",
    pieceSquare: "1i", marks: [["1b", "target"]],
    overview: "香車は一番下の段から打つと筋全体に利くよ！",
    rows: [
      ["意味", "香は前にどこまでも利くから、下段に置くと筋じゅうを守ったり狙ったりできるよ！"],
      ["使いどころ", "端攻めで下段の香に支えられながら歩を進めると相手は受けにくいよ！"],
    ],
  },
  {
    id: "dengaku", group: "駒の使い方", label: "田楽刺し",
    sfen: "4r3k/9/4g4/9/9/9/9/9/K8 b L 1",
    arrows: ["L*5e"], marks: [["5c", "target"], ["5a", "target"], ["5e", "key"]],
    overview: "一直線に並んだ2枚の駒を、香・飛・角で串刺しにするよ！",
    rows: [
      ["意味", "香・飛・角の一直線に相手駒が2枚並んだとき手前を狙う手だよ！ 逃げれば奥が取れる！"],
      ["使いどころ", "5五香打ちで5三金と5一飛が串刺し！ 金が逃げれば奥の飛車をゲットだよ！"],
    ],
  },

  {
    id: "head-gold", label: "頭金",
    sfen: "4k4/9/5S3/9/9/9/9/9/4K4 b G 1",
    arrows: ["G*5b"], marks: [["5a", "target"], ["5b", "key"]],
    overview: "玉の頭（真上）に金を打つ詰みの基本形だよ！",
    rows: [
      ["形", "玉の真上に味方で守られた金を打つよ！ 前と横に利くから下段の玉は動けないんだ！"],
      ["例", "4三銀が5二を守ってるから5二金で詰み！ 金を守ってる駒があるか確かめようね。"],
    ],
  },
  {
    id: "belly-silver", label: "腹銀（玉の腹から銀を打て）",
    sfen: "4k4/9/9/9/9/9/9/9/K4L3 b GS 1",
    arrows: ["S*4a"], marks: [["5a", "target"], ["4a", "key"], ["5b", "key"]],
    overview: "玉の真横（腹）に銀を打って、逃げ道をふさぐ手筋だよ！",
    rows: [
      ["形", "王手じゃないけど斜め後ろの利きで玉の上をふさいで次の詰みを狙えるんだよ！"],
      ["例", "4一銀（4九香が支えてるよ）と打てば次は5二金で詰み！ 横からじわっと迫ろう！"],
    ],
  },
  {
    id: "double-check", label: "鬼より怖い両王手",
    sfen: "4k4/9/9/9/4N4/9/9/4R4/8K b - 1",
    arrows: ["5e4c"], marks: [["5a", "target"], ["5h", "key"]],
    overview: "2枚同時に王手をかける強烈な必殺技だよ！",
    rows: [
      ["意味", "両王手は合い駒も駒取りもできないよ！ 玉が逃げるしかなくなる強烈な手なんだ！"],
      ["例", "桂を4三へ跳ねると桂の王手と後ろの5八飛の王手が同時に決まるよ！"],
    ],
  },
  {
    id: "gold-bottom-pawn", label: "金底の歩、岩よりも堅し",
    sfen: "4k4/9/9/9/9/9/9/6GK1/2+r6 b P 1",
    arrows: ["P*3i"], marks: [["3h", "key"], ["3i", "key"], ["7i", "target"]],
    overview: "金の真下に打つ歩は岩みたいに堅い守りだよ！",
    rows: [
      ["意味", "下段に打った歩が竜や飛車の横利きをブロック！ 真上の金が守るからすごく堅いんだ！"],
      ["例", "7九竜が一段目を狙ってるとき、3九に歩を打てば横利きがピタッと止まるよ！"],
    ],
  },
  {
    id: "joined-pawns", label: "三歩持ったら継ぎ歩と垂れ歩",
    sfen: "4k4/9/7p1/9/7P1/9/9/7R1/4K4 b 3P 1",
    arrows: ["2e2d"], marks: [["2c", "target"], ["2d", "key"]],
    overview: "持ち歩が3枚あれば歩だけで陣形を崩せるよ！",
    rows: [
      ["意味", "突き捨てて同じ筋に打ち直す「継ぎ歩」と「垂れ歩」を合わせると歩だけで攻められるよ！"],
      ["例", "2四歩・同歩のあと歩を打ち直して攻めていくよ！ 持ち歩の枚数を数えようね。"],
    ],
  },
  {
    id: "edge-pawn-when-idle", label: "手のない時は端歩を突け",
    moves: ["7g7f", "3c3d", "2g2f", "8c8d", "2f2e", "8d8e", "6i7h", "4a3b"],
    arrows: ["1g1f"], marks: [["1g", "key"]],
    overview: "指す手に迷ったら端歩を突くのがおすすめだよ！",
    rows: [
      ["意味", "端歩は玉の逃げ道にも端攻めにも生きる、損のない頼もしい一手なんだ！"],
      ["使いどころ", "駒組みが一段落して様子を見たいとき、1六歩みたいな端歩が光るよ！"],
    ],
  },
  {
    id: "pawn-against-advanced-silver", label: "歩越し銀には歩で受けよ",
    sfen: "4k4/9/5ps2/9/5S3/9/5P3/9/4K4 w - 1",
    arrows: ["4c4d"], marks: [["4e", "target"]],
    overview: "歩より前に出た銀は歩を突いて追い返そう！",
    rows: [
      ["意味", "歩より前に出た銀（歩越し銀）は支えがなく不安定！ 歩で追い返すのが効くよ！"],
      ["例", "後手が4四歩と突くと3三銀が守ってるから、4五銀は取れずに退くしかないね！"],
    ],
  },
  {
    id: "knight-check", label: "桂の王手は合駒きかず",
    sfen: "4k4/9/9/9/9/9/9/9/4K4 b N 1",
    arrows: ["N*4c"], marks: [["5a", "target"], ["4c", "key"]],
    overview: "桂馬の王手は間に駒を置いて防げないよ！",
    rows: [
      ["意味", "桂は飛び越えて利くから合い駒で止められないよ！ 桂を取るか玉が逃げるしかないんだ！"],
      ["例", "4三桂の王手に5一玉は逃げるしかないね！ 詰みの仕上げに大活躍するよ！"],
    ],
  },
  {
    id: "silver-zigzag", label: "銀は千鳥に使え",
    sfen: "4k4/9/9/9/9/9/9/5S3/4K4 b - 1",
    arrows: ["4h3g"], marks: [["4h", "key"]],
    overview: "銀は斜めにジグザグ動かすと力を発揮するよ！",
    rows: [
      ["意味", "斜め4方向に動ける銀は、斜めに行ったり来たりする「千鳥」の動きが得意なんだ！"],
      ["例", "4八銀を3七へ斜めに上がり、次は4六や2六へ！ 棒銀や早繰り銀もこのステップだね。"],
    ],
  },
  {
    id: "silver-without-promotion", label: "銀は成らずに好手あり",
    sfen: "k8/9/5S3/9/9/9/9/9/4K4 b - 1",
    arrows: ["4c3b"], marks: [["3b", "key"]],
    overview: "敵陣の銀はあえて成らないほうが強いことも！",
    rows: [
      ["意味", "成銀は金と同じで斜め後ろに戻れないよ。不成なら斜めに引いてまた攻め直せるんだ！"],
      ["例", "3二へ成らずに進めば、次は4三や2三へ斜めに引いてもう一仕事できるよ！"],
    ],
  },
  {
    id: "silver-attacks-gold-defends", label: "攻めは銀、受けは金",
    moves: ["2g2f", "8c8d", "2f2e", "8d8e", "3i3h", "4a3b", "3h2g", "7a7b"],
    arrows: ["2g2f"], marks: [["6i", "key"], ["4i", "key"]],
    overview: "銀は攻めに、金は守りに使うのが基本だよ！",
    rows: [
      ["意味", "前に強い銀は攻め、横や後ろも強い金は玉の守り向きっていう教えだよ！"],
      ["例", "盤面は棒銀！ 銀を2六へ出して攻めつつ、4九と6九の金は玉の守りに残すんだ。"],
    ],
  },
  {
    id: "tokin-on-53", label: "5三のと金に負けなし",
    sfen: "4k4/9/4+P4/9/9/9/9/9/4K4 b - 1",
    marks: [["5c", "key"]],
    overview: "敵陣の真ん中（5三）のと金は超強力だよ！",
    rows: [
      ["意味", "5三は相手玉の頭で金銀の連結のど真ん中！ ここにと金ができると守りがガタガタだよ！"],
      ["ポイント", "と金は取られても歩1枚の損だけ！ 遠慮なく相手の金銀にぶつけていこう！"],
    ],
  },
  {
    id: "no-center-pawn-after-exchange", label: "角交換に5筋の歩を突くな",
    moves: ["7g7f", "3c3d", "8h2b+", "3a2b", "7i8h", "2b3c"],
    marks: [["5g", "key"]],
    overview: "角交換したあと5筋の歩を突くと危ないよ！",
    rows: [
      ["意味", "角交換のあと5筋を突くと自陣に角を打ち込まれる隙が増えちゃうっていう教えだよ！"],
      ["使いどころ", "角換わりの駒組みでは5七の歩を突かずに、打ち込みの隙ゼロを保とうね！"],
    ],
  },
  {
    id: "rook-cross-fork", label: "飛車は十字に使え",
    sfen: "k8/4g4/9/9/7s1/9/9/9/8K b R 1",
    arrows: ["R*5e"], marks: [["5b", "target"], ["2e", "target"], ["5e", "key"]],
    overview: "飛車は縦横に十字で利くから、両取りが決めやすいよ！",
    rows: [
      ["意味", "縦横どこまでも利く飛車なら、十字の先にある2枚をまとめて狙えるんだよ！"],
      ["例", "5五に飛車を打つと縦の5二金と横の2五銀の両取りが決まるよ！"],
    ],
  },
  {
    id: "weak-player-loves-rook", label: "へぼ将棋、玉より飛車を可愛がり",
    sfen: STANDARD,
    marks: [["5i", "key"], ["2h", "target"]],
    overview: "飛車を大事にしすぎて玉を危なくしちゃダメ！",
    rows: [
      ["意味", "飛車は強いけど一番大事なのは玉！ 飛車を守って玉を後回しにするのはよくある失敗だよ。"],
      ["使いどころ", "飛車を取られそうでも玉の安全が最優先！ 飛車を渡して勝つ将棋はいっぱいあるよ！"],
    ],
  },
  {
    id: "dragon-enemy-horse-home", label: "竜は敵陣に馬は自陣に",
    sfen: "4k4/6+R2/9/9/9/9/9/1K1+B5/9 b - 1",
    marks: [["3b", "key"], ["6h", "key"]],
    overview: "竜は攻めに、馬は守りに使うと本領発揮だよ！",
    rows: [
      ["意味", "竜は敵陣で横から狙うと強く、馬は自陣へ引くと鉄壁の守りになるっていう教えだよ！"],
      ["例", "3二の竜が相手玉をにらみ、6八の馬が自玉を守ってる理想の形だよ！"],
      ["関連", "「馬の守りは金銀三枚」！ 自陣の馬は金銀3枚ぶんの頼もしさだよ！"],
    ],
  },
  {
    id: "drop-major-far", label: "大駒は離して打て",
    sfen: "4k4/9/9/9/9/9/9/9/8K b R 1",
    arrows: ["R*5h"], marks: [["5a", "target"]],
    overview: "飛車や角は相手玉から離して打つのが基本だよ！",
    rows: [
      ["意味", "大駒を玉のそばに打つと取られやすいよ。離して打てば安全で長い利きも保てるんだ！"],
      ["例", "5八に飛車を打って遠くから王手！ 玉が逃げても飛車の利きがずっと残るよ！"],
    ],
  },
  {
    id: "attack-pieces", label: "攻めは飛車角銀桂",
    sfen: STANDARD,
    marks: [["2h", "key"], ["8h", "key"], ["3i", "key"], ["2i", "key"]],
    overview: "攻めには飛車・角・銀・桂の4枚を使おう！",
    rows: [
      ["意味", "攻めの主役は飛車・角・銀・桂！ 金は守りに残してこの4枚で連携するのが基本だよ！"],
      ["関連", "「4枚の攻めは切れない」！ 4枚そろって攻めると最後まで続きやすいんだ。"],
    ],
  },
];

/** 手筋図鑑は駒ごとの格言と詰みの形にまとめて並べる。 */
const TESUJI_GROUPS = [
  ["詰みの形", ["head-gold", "belly-silver", "one-gap-dragon", "double-check"]],
  ["歩の格言", [
    "one-pawn", "gold-bottom-pawn", "focal-pawn", "joined-pawns", "dangling-pawn", "tapping-pawn",
    "edge-pawn-when-idle", "pawn-against-advanced-silver", "rook-pawn-exchange", "edge-king-edge-pawn",
  ]],
  ["香の格言", ["bottom-lance", "dengaku"]],
  ["桂の格言", ["high-knight", "knight-check", "knight-fork"]],
  ["銀の格言", ["silver-zigzag", "silver-without-promotion", "silver-attacks-gold-defends"]],
  ["金の格言", ["lure-gold-diagonally", "tokin-on-53"]],
  ["角の格言", ["no-center-pawn-after-exchange"]],
  ["飛車の格言", ["rook-cross-fork", "weak-player-loves-rook"]],
  ["玉の格言", [
    "drop-to-bottom", "wrap-the-king", "avoid-idle-king", "early-escape", "three-guards",
  ]],
  ["全般の格言", ["chasing-check", "dragon-enemy-horse-home", "drop-major-far", "attack-pieces"]],
];

const TESUJI_ENTRIES = TESUJI_GROUPS.flatMap(([group, ids]) => ids.map((id) => {
  const entry = TESUJI_ENTRY_LIST.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`手筋図鑑の項目がありません: ${id}`);
  return { ...entry, group };
}));

/**
 * 「詰将棋の名作」で解く『将棋図巧』の作品。問題と判定は将棋問題集（problem-set.mjs）と共通で、
 * 図鑑では短めの作品と有名な「裸玉」だけを、やさしい順に並べる。noteは出題のときの一言。
 */
const DEX_ZUKOU_PICKS = [
  { number: 50, note: "『将棋図巧』100番の中でいちばん短い作品だよ！" },
  { number: 7 },
  { number: 29 },
  { number: 13 },
  { number: 98, note: "盤の上には玉だけの「裸玉」！ 持ち駒の4枚だけで詰ませるんだ！" },
];
const DEX_TSUME_PROBLEMS = DEX_ZUKOU_PICKS.map(({ number, note }) => {
  const problem = ZUKOU_SET.find((entry) => entry.number === number);
  if (!problem) throw new Error(`図巧の第${number}番がありません`);
  return { problem, note: note ?? "" };
});

const WORLD_ENTRIES = [
  {
    id: "origin", group: "将棋の歴史", label: "将棋のはじまり",
    sfen: STANDARD,
    overview: "将棋はものすごく長い歴史をもつゲームなんだよ！",
    rows: [
      ["起源", "古代インドの盤上遊戯「チャトランガ」が起源とされ、各地へ広がってチェスや中国の象棋などに分かれたと言われてるよ！"],
      ["日本での将棋", "平安時代の文献にはもう将棋の記述があるんだって！ 駒数や盤の大きさの違ういろんな将棋があったんだ。"],
      ["持ち駒", "取った駒を自分の駒として打てる「持ち駒」ルールは、日本の将棋ならではのすごい特徴だよ！"],
    ],
  },
  {
    id: "edo-meijin", group: "将棋の歴史", label: "江戸時代の名人",
    kifu: OHASHI_SOKEI_SANSA_KIFU,
    kifuTitle: "現存最古の棋譜（慶長12年・1607年）",
    overview: "江戸時代には将棋が幕府に保護されてたんだよ！",
    rows: [
      ["家元", "大橋家や伊藤家などの家元が将棋を受け継いで名人の地位を担ったよ。初代・大橋宗桂が一世名人とされてるんだ。"],
      ["御城将棋", "毎年江戸城で将軍の前で指す「御城将棋」が開かれてたよ！"],
      ["最古の棋譜", "盤面は今に残る一番古い棋譜だよ！ 1607年に初代大橋宗桂と本因坊算砂が指して、後手の算砂は四間飛車。133手で宗桂が勝ったんだ。"],
      ["本因坊算砂", "囲碁の本因坊家を開いた人だけど将棋も達人！ 残ってる二人の平手将棋は宗桂の7勝1敗だよ。"],
    ],
  },
  {
    id: "tsume-classic", group: "将棋の歴史", label: "詰将棋の名作",
    sfen: DEX_TSUME_PROBLEMS[0].problem.sfen,
    tsume: DEX_TSUME_PROBLEMS,
    overview: "王手の連続で詰ます詰将棋にも、長い歴史があるんだよ！",
    rows: [
      ["将棋図巧", "江戸時代の伊藤看寿による『将棋図巧』は今でも最高傑作のひとつ！ 1755年に幕府へ献上された100番の作品集だよ。"],
      ["寿", "『将棋図巧』に収められた「寿」は、なんと611手もの長さで知られる超有名な作品なんだ！"],
      ["解いてみよう", "盤で『将棋図巧』の短めの作品に挑戦できるよ！ 連続王手で後手玉を詰ませよう！ 後手は自動で動くよ。"],
    ],
  },
  {
    id: "modern-titles", group: "将棋の歴史", label: "実力制名人とタイトル戦",
    kifu: KIMURA_YOSHIO_FIRST_MEIJIN_KIFU,
    kifuTitle: "第1期名人戦 特別リーグ最終局 花田長太郎八段戦（1937年12月5日）",
    overview: "今の将棋界は実力でタイトルを争ってるよ！",
    rows: [
      ["実力制名人", "1935年に実力で名人を決める名人戦がスタートして、1937年に木村義雄が初代の実力制名人になったよ！"],
      ["初代の名人戦", "盤面はその第1期名人戦の最終局！ 約2年の総当たりリーグで木村義雄八段と花田長太郎八段が僅差で争い、直接対決になったんだ。11月末は千日手で12月5日に湯河原温泉で指し直し、木村八段が勝って初代実力制名人になったよ！"],
      ["八大タイトル", "竜王・名人・王位・王座・棋王・叡王・王将・棋聖の8つのタイトル戦があるよ！"],
      ["永世称号", "同じタイトルを何度も獲得すると「十五世名人」みたいな永世称号が贈られるんだ！"],
    ],
  },
  {
    id: "amano-soho", group: "名棋士", label: "天野宗歩",
    kifu: AMANO_SOHO_KIFU,
    kifuTitle: "弘化2年（1845年）",
    // 宗歩は後手なので、宗歩の側を下にして並べる。
    flip: true,
    overview: "江戸末期に活躍した、伝説級の強さをほこる棋士だよ！",
    rows: [
      ["人物", "江戸時代後期（1816〜1859年）の棋士。名人は家元から出る決まりだったから名人にはならなかったけど、のちに「棋聖」とたたえられたんだ！"],
      ["実力十三段", "段位は七段だったのに、強さはなんと「実力十三段」と呼ばれたんだよ！"],
      ["棋譜", "盤面は大橋宗珉との一局！ 角交換から腰掛銀で戦って宗歩が勝ったよ。宗歩は後手だから宗歩側を下にして並べてるよ。"],
    ],
  },
  {
    id: "masuda", group: "名棋士", label: "升田幸三",
    kifu: MASUDA_KOZO_35GIN_KIFU,
    kifuTitle: "第30期名人戦 第3局 大山康晴名人戦（1971年4月30日）",
    // 升田は後手なので、升田の側を下にして並べる。
    flip: true,
    overview: "「新手一生」を掲げて新しい手を次々生み出した棋士だよ！",
    rows: [
      ["人物", "実力制の時代を代表する大棋士で、名人をはじめ数々のタイトルを獲得したよ！"],
      ["新手一生", "「新手一生」という言葉を残して、つねに新しい手を追い求めたんだ！"],
      ["名人に香車を", "少年時代からの夢は「名人に香車を引いて勝つ」こと！ 1956年の王将戦で大山康晴名人に香落ちで勝って夢をかなえたんだよ！"],
      ["棋譜", "盤面は升田の代表局として有名な大山康晴名人との名人戦第3局！ 後手の升田が三間飛車から△3五銀を放って210手で勝ったよ。升田側を下にして並べてるよ。"],
    ],
  },
  {
    id: "oyama", group: "名棋士", label: "大山康晴",
    kifu: OYAMA_YASUHARU_FIRST_MEIJIN_KIFU,
    kifuTitle: "第11期名人戦 第5局 木村義雄名人戦（1952年7月14日）",
    overview: "振り飛車の名手で、長く頂点に君臨し続けた大棋士だよ！",
    rows: [
      ["人物", "十五世名人！ タイトル通算80期という驚異の記録で長く将棋界の頂点に立ったよ。"],
      ["棋風", "とびきり粘り強い受けと、四間飛車などの振り飛車が得意だったんだ！"],
      ["棋譜", "盤面は木村義雄名人に勝って初名人になった名人戦の一局！ 矢倉戦を制して29歳で名人になったよ！"],
    ],
  },
  {
    id: "nakahara", group: "名棋士", label: "中原誠",
    kifu: NAKAHARA_MAKOTO_MEIJIN_KIFU,
    kifuTitle: "第31期名人戦 第7局 大山康晴名人戦（1972年6月7日）",
    // 中原は後手なので、中原の側を下にして並べる。
    flip: true,
    overview: "「自然流」と呼ばれたのびやかな指し回しの名人だよ！",
    rows: [
      ["人物", "十六世名人！ 1972年に大山康晴から名人を奪い、将棋界の第一人者として大活躍したよ。"],
      ["棋風", "無理のない自然な指し回しから「自然流」って呼ばれたんだ！"],
      ["棋譜", "盤面は大山康晴名人から名人を奪った名人戦第7局！ 3勝3敗の最終局を制して24歳で名人になったよ。中原側を下にして並べてるよ。"],
    ],
  },
  {
    id: "tanigawa", group: "名棋士", label: "谷川浩司",
    kifu: TANIGAWA_KOJI_YOUNGEST_MEIJIN_KIFU,
    kifuTitle: "第41期名人戦 第6局 加藤一二三名人戦（1983年6月14日）",
    overview: "鋭い寄せで「光速の寄せ」と呼ばれた名棋士だよ！",
    rows: [
      ["人物", "1983年に21歳で当時の史上最年少名人に！ 十七世名人の資格も持っているよ。"],
      ["棋風", "一気に相手玉を仕留める終盤のスピードから「光速の寄せ」と呼ばれたんだ！"],
      ["棋譜", "盤面は加藤一二三名人に勝って最年少名人になった名人戦の一局！ ひねり飛車の戦いを制したよ！"],
    ],
  },
  {
    id: "habu", group: "名棋士", label: "羽生善治",
    kifu: HABU_YOSHIHARU_52GIN_KIFU,
    kifuTitle: "NHK杯 加藤一二三九段戦（1989年1月9日）",
    overview: "七つのタイトルを独占したこともある平成の大スターだよ！",
    rows: [
      ["七冠", "1996年に当時の七大タイトルをぜんぶ独占する「七冠」を達成したよ！"],
      ["永世七冠", "2017年には7つ全部で永世称号の資格を取る「永世七冠」も達成したんだ！"],
      ["国民栄誉賞", "2018年には国民栄誉賞を受賞したよ！"],
      ["棋譜", "盤面は「伝説の5二銀」で有名なNHK杯・加藤一二三九段戦！ 角換わり棒銀から61手目の▲5二銀が決め手だよ！"],
    ],
  },
  {
    id: "fujii", group: "名棋士", label: "藤井聡太",
    kifu: FUJII_SOTA_RYUOH_36_4_KIFU,
    kifuTitle: "第36期竜王戦 七番勝負 第4局 伊藤匠七段戦（2023年11月10日）",
    overview: "次々と最年少記録を塗り替えている令和の大スターだよ！",
    rows: [
      ["デビュー", "2016年、14歳2か月で史上最年少のプロ棋士（四段）になったよ！"],
      ["29連勝", "2017年にはデビューから公式戦29連勝の新記録を打ち立てたんだ！"],
      ["八冠", "2023年に竜王・名人を含む8タイトルすべてを独占する「八冠」を達成したよ！"],
      ["棋譜", "盤面は八冠達成後初の竜王戦七番勝負、伊藤匠七段との第4局！ 角換わり腰掛け銀から129手で勝利したよ！"],
    ],
  },
  {
    id: "koyama", group: "名棋士", label: "小山怜央",
    kifu: KOYAMA_REO_ENTRANCE_KIFU,
    kifuTitle: "棋士編入試験 第4局（2023年2月13日）",
    overview: "奨励会を経ずにプロになった岩手県初の棋士だよ！",
    rows: [
      ["人物", "1993年生まれ、岩手県釜石市出身で北島忠雄七段門下だよ。小2で将棋を始め、2011年の東日本大震災では被災して約半年間の避難所生活を送ったんだ。"],
      ["アマチュア時代", "奨励会試験は叶わず三段編入試験も2勝3敗。それでも学生・会社員として指し続け、学生名人・アマ名人・アマ竜王などで優勝！ 2021年に将棋へ専念するため退職したよ。"],
      ["プロ編入", "公式戦10勝5敗で棋士編入試験に挑戦し、2023年に3勝1敗で合格して同年4月に四段！ 戦後初の奨励会未経験プロで、岩手県出身初の棋士なんだ！"],
      ["棋風", "角換わりが得意な居飛車党だよ！ 穴熊も大得意で、どんな相手でも穴熊に組めちゃうんだ。"],
      ["プロ入り後", "2024年のNHK杯で谷川浩司十七世名人に勝って順位戦C級2組入り！ 2025年度は13連勝で将棋大賞の連勝賞を受賞したよ！"],
      ["棋譜", "盤面は編入試験第4局の横山友紀四段戦！ 四間飛車に居飛車穴熊で勝ち、3勝目で合格を決めた一局だよ！"],
    ],
  },
  {
    id: "computer-shogi", group: "トピック", label: "コンピュータ将棋",
    kifu: COMPUTER_SHOGI_TOP_KIFU,
    kifuTitle: "floodgate Lladro対minicon（2026年9月26日）",
    overview: "今ではAIもすごく強くなって、プロの研究でも大活躍だよ！",
    rows: [
      ["電王戦", "プロ棋士とコンピュータが戦う「電王戦」が開かれ、2017年に名人がソフトに敗れて大きな話題になったよ！"],
      ["研究への活用", "今ではプロ棋士もAIで研究するのが当たり前になって、中継でもAIの評価値が出るようになったんだ。"],
      ["最高レベルの棋譜", "盤面はソフト対戦サイト「floodgate」で2026年9月に超高レート同士が戦った一局！ 先手Lladro（R4336）が後手minicon（R4353）に229手で勝ったよ。"],
      ["このアプリ", "このアプリのCPUや棋譜解析も、将棋AI（やねうら王）の力を借りてるんだよ！"],
    ],
  },
];

const ENTRIES = Object.freeze({
  piece: PIECE_ENTRIES,
  tesuji: TESUJI_ENTRIES,
  world: WORLD_ENTRIES,
  glossary: GLOSSARY_ENTRIES,
  kifu: KIFU_DEX_GAMES,
});

export function referenceDexEntries(kind) {
  return ENTRIES[kind] ?? [];
}

// 駒の価値の表に並べた駒画像と、その駒を説明する項目。
const PIECE_IMAGE_ENTRY_IDS = Object.freeze({
  black_king: "king",
  black_king2: "king",
  black_rook: "rook",
  black_bishop: "bishop",
  black_gold: "gold",
  black_silver: "silver",
  black_knight: "knight",
  black_lance: "lance",
  black_pawn: "pawn",
  black_dragon: "dragon",
  black_horse: "horse",
  black_prom_pawn: "tokin",
  black_prom_silver: "promoted-minor",
  black_prom_knight: "promoted-minor",
  black_prom_lance: "promoted-minor",
});

/** 駒の価値の表で押した駒画像から、説明の項目IDを引く。対応がなければ空文字。 */
export function referencePieceImageEntryId(image) {
  return PIECE_IMAGE_ENTRY_IDS[image] ?? "";
}

/** 検索用に、カタカナをひらがなへ、英字を小文字へそろえ、空白を除く。 */
function normalizeSearchText(text) {
  return String(text)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/\s+/g, "");
}

/**
 * 検索語に合う項目か。見出し（読みがなを含む）と解説の本文から探す。
 * 空の検索語はすべての項目に合う。
 */
export function referenceEntryMatches(entry, query) {
  const needle = normalizeSearchText(query ?? "");
  if (!needle) return true;
  // 棋譜図鑑の対局は、対局者の名前と見出し(年・棋戦)でも探せる。
  const haystack = [entry.label, entry.overview, entry.kifuTitle ?? "", entry.black ?? "", entry.white ?? "", ...(entry.rows ?? []).flat()].join("\n");
  return normalizeSearchText(haystack).includes(needle);
}

/** 図鑑の項目を、グループごとにまとめた一覧にする。検索語を渡すと、合う項目だけに絞る。 */
export function referenceDexGroups(kind, query = "") {
  const groups = [];
  for (const entry of referenceDexEntries(kind)) {
    if (!referenceEntryMatches(entry, query)) continue;
    let group = groups.find(({ label }) => label === entry.group);
    if (!group) {
      group = { id: `${kind}-${groups.length}`, label: entry.group, items: [] };
      groups.push(group);
    }
    group.items.push({ id: entry.id, label: entry.label });
  }
  return groups;
}

const kifuCache = new Map();

/**
 * 代表局の棋譜を、初期局面から1手ずつの局面に展開する。
 * 各局面は、SFEN・指し手の表記・直前の手（USI）・その手への解説・見せ場の名前を持つ。棋譜のない項目はnull。
 */
export function referenceEntryKifu(entry) {
  if (!entry?.kifu && !entry?.usi) return null;
  const key = entry.kifu ?? entry;
  if (kifuCache.has(key)) return kifuCache.get(key);
  const record = entry.kifu ? importKIF(entry.kifu) : usiRecord(entry);
  if (record instanceof Error) throw new Error(`${entry.id}: ${record.message}`);
  const steps = [];
  const metadata = (key) => record.metadata.getStandardMetadata(key) ?? "";
  // 投了などの終局は、最後の指し手の局面に「投了」と書き添える。
  let ending = "";
  record.goto(0);
  for (const node of record.moves) {
    if (node.ply > 0) record.goForward();
    if (node.ply > 0 && !node.move?.usi) {
      ending = node.displayText;
      break;
    }
    steps.push({
      sfen: record.position.sfen,
      label: node.ply === 0 ? "" : node.displayText.replace("☗", "▲").replace("☖", "△"),
      lastMove: node.move?.usi ?? "",
      comment: node.comment.trim(),
      // KIFのしおり（「&」の行）は、その対局の見せ場の名前として扱う。
      highlight: node.bookmark.trim(),
    });
  }
  // 投了・詰みで終わった棋譜は、最後の手を指した側の勝ち。駒落ちでは上手が先に指すので、最後の局面の手番で決める。
  const lastPly = steps.length - 1;
  const winner = ["投了", "詰み"].includes(ending) && lastPly > 0
    ? (steps[lastPly].sfen.split(" ")[1] === "w" ? "black" : "white")
    : "";
  const kifu = Object.freeze({
    // 駒落ちの棋譜は、下手が先手の側、上手が後手の側。
    black: entry.black ?? (metadata(RecordMetadataKey.BLACK_NAME) || metadata(RecordMetadataKey.SHITATE_NAME)),
    white: entry.white ?? (metadata(RecordMetadataKey.WHITE_NAME) || metadata(RecordMetadataKey.UWATE_NAME)),
    handicap: !record.initialPosition.sfen.startsWith(STANDARD.split(" ")[0]),
    ending,
    winner,
    steps,
  });
  kifuCache.set(key, kifu);
  return kifu;
}

/**
 * 棋譜図鑑の対局(初めの局面とUSIの手の並び)を、KIFと同じ形の記録にする。
 * 終わり方(投了など)は最後に特別な手として足し、KIFの棋譜と同じ読み方で「投了」と勝った側を出す。
 */
function usiRecord(entry) {
  const record = createGameRecord(entry.sfen || STANDARD);
  for (const usi of String(entry.usi ?? "").split(" ").filter(Boolean)) {
    if (!appendUsiMove(record, usi)) return new Error(`${usi}を指せません`);
  }
  if (entry.ending === "投了") record.append(SpecialMoveType.RESIGN);
  return record;
}

/** 項目の盤面SFEN。手順で指定した項目は平手から指し進める。表だけの項目は盤面を持たない。 */
export function referenceEntrySfen(entry) {
  if (entry?.table) return "";
  if (entry?.sfen && !entry?.usi) return entry.sfen;
  const kifu = referenceEntryKifu(entry);
  if (kifu) return kifu.steps.at(-1).sfen;
  const record = createGameRecord(STANDARD);
  for (const usi of entry?.moves ?? []) {
    if (!appendUsiMove(record, usi)) throw new Error(`${entry.id}: ${usi}を指せません`);
  }
  return record.position.sfen;
}

/** 盤面に重ねる色付け。駒の動きは青、ねらう駒は赤、大事なマスは緑。 */
export function referenceEntryMarks(entry) {
  if (entry?.table) return [];
  const sfen = referenceEntrySfen(entry);
  const marks = new Map();
  if (entry?.pieceSquare) {
    for (const usi of pieceReachSquares(sfen, entry.pieceSquare)) marks.set(usi, "reach");
  }
  for (const [usi, tone] of entry?.marks ?? []) marks.set(usi, tone);
  return [...marks].map(([usi, tone]) => ({
    file: Number(usi[0]),
    rank: usi.charCodeAt(1) - 96,
    tone,
  }));
}
