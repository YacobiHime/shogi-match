import { appendUsiMove, createGameRecord } from "../../board/game-state";
import { OPENING_CASTLES, OPENING_GUIDE_ROUTINES, OPENING_STRATEGIES } from "../opening/opening-guide.mjs";
import { controlCount, isPieceLoose } from "../coach/board-insight.mjs";
import { castleInsight } from "./castle-insight.mjs";
import { parseSfenState } from "../rules/piece-movement.mjs";
import { PIECE_POINTS, PROMOTED_PIECE_POINTS, materialTotals } from "../rules/piece-points.mjs";
import { openingExplanation } from "../opening/opening-explanations.mjs";
import { buildOpeningDexSteps } from "../dex/opening-dex-replay.mjs";
import { formatHintMove } from "../coach/match-assists.mjs";
import { referenceDexEntries } from "../dex/reference-dex.mjs";
import { STANDARD_SFEN, withBlackToMove } from "./tutorial-runner.mjs";
import { SIEGE_CASTLES, siegeStartSfen } from "./castle-siege.mjs";
import { WATCH_GAME_FUNAGAKOI, WATCH_GAME_KURIDASHI, WATCH_GAME_KURIDASHI_EVALUATIONS } from "./tutorial-watch-games.mjs";

/**
 * やこび姫の将棋教室のカリキュラム。巻 → 章 → レッスン → ステップの4階層。
 * 学ぶ順番は市販の入門書の構成を参考にしたが、教材の文章・局面はすべて自作している。
 *
 * ステップの種類:
 * - explain    盤面と説明。sfen / moves、marks、pieceSquare（動けるマスを青い点で示す）、arrows
 * - move-piece fromの駒をtargetまで動かす（maxMoves手以内）
 * - find-move  正解の一手（answers）を指す。anyDropOfを指定すると、その駒を打てば正解
 * - mate       詰将棋。solutionは自分と相手の手を交互に並べ、最後の自分の手で詰む
 * - choose     選択肢から答える（answerは正解の番号）
 * - play       学習対局の設定を用意して対局へ進む
 * - replay     棋譜（moves）をfrom手目から1手ずつ再生する。notesは手数ごとの解説。最後の手まで見たら次へ進める
 * - capture    駒取りゲーム。fromの駒だけを動かして、相手の駒を全部取る。parは最短の手数（テストで確かめる）
 * - problem    問題集の問題（problemId）を、問題集と同じ判定で解く（判定は tutorial-problem.mjs）
 * - build      囲いを組もう。完成形（targets）を薄く見せ、玉・金銀を動かして組み立てる。手順は定跡図鑑の囲いの定義から作る
 * - attack-test 攻めくらべ。王手だけで相手の玉を攻める。expect: "mate"（plies手以内に詰む）か "hold"（詰まない）
 * - siege      囲いで凌ぐ（23章）。castle（castle-siege.mjsのSIEGE_CASTLESのid）の囲いの駒だけで、玉のない相手の攻めを凌ぐ。
 *              凌いだ手数で★（目標はSIEGE_CASTLESのgoals）。レッスンの★はこのステップの★で決める
 *
 * 盤の見える化（どの課題にも書ける）:
 * - kiki       利きの地図を出す（"both"／"black"／"white"）。利きメガネを持っていなくても、このステップでは出す
 * - danger     駒を選んだとき、取られるマスに赤い輪を出す
 * - refute     取られる場所へ動かしてまちがえたら、相手の取り返しを見せてから戻す
 * - escapeMap  玉の逃げ道を出す（"black"／"white"。どちらの玉か）
 * - line       find-move で、相手の応手を決めた手順（自分・相手・自分…）。駒の取り合いを、駒得の数字で見せる
 * - untilGain  find-move で、手筋のあと駒得するまで指す（両取りをかけ、相手が1枚逃がしたら、もう1枚を取る）。
 *              合計の損得がこの点数以上で正解。planは手筋の続きの決まった手（さそいの歩のあとの両取りなど）。相手の応手は損得がいちばん小さくなる受け
 * - guardDrop  find-move で、その持ち駒（"B"）を打ち込まれても両取りにならない手を指す（角換わりの角打ちの隙）。answersはヒントのお手本
 * - threat     find-move で "mate"。王手でなく、次に1手で詰ませられる手（詰めろ）を指す
 * - defend     find-move で "mate"。相手に1手で詰まされない手を指す（受け）
 * - material / control  形勢の3つのものさしで、駒の点数の合計・利いているマスの数を札にして出す
 *
 * 課題のステップには、正解したときのほめ言葉（praise）を書ける。何が良かったかを1文で言う（Game_Nintendo_Implementation.mdの5章）。
 * 章の最後のレッスンは、腕だめし（boss: true）にできる。その章の課題に、前の章の課題を混ぜて復習させる。
 *
 * 盤の上のひとことと、その場の図鑑（docs/design/nyumon-mode-design.mdの16章）:
 * - 盤の上のひとことは、ステップのデータから自動で作る（tutorial-callout.mjs）。言い回しを変えたいときだけ note: { at, text } で上書きする
 * - dex        図鑑の項目（{ kind, id }）を、図鑑の画面へ移らずに見せる説明。dexStep・openingDexStepで図鑑のデータから作る。
 *              pages（押すたびにめくる図鑑の行）、headline（盤の上のひとこと）、values（駒の価値の札）、formations（定跡の小さな盤）
 * - 吹き出しの文（speech・question）は60字まで（目安は40字）。大事なことは盤の上で見せる
 *
 * explain / replay に graph（平手からの { moves, evaluations }）を付けると、盤の横に評価値グラフを出す。
 */

const PIECES = Object.fromEntries(referenceDexEntries("piece").map((entry) => [entry.id, entry]));
const TESUJI = Object.fromEntries(referenceDexEntries("tesuji").map((entry) => [entry.id, entry]));

/**
 * その場の図鑑(docs/design/nyumon-mode-design.mdの16-4)。図鑑の項目を、教室の画面を離れずに盤と吹き出しで見せる説明のステップ。
 * 局面・印・矢印・一言・行は図鑑のデータをIDで引いて使う(同じ説明を二重に持たない)。
 * 吹き出しは図鑑の一言(overview)から始め、押すたびに図鑑の行(pages)を1行ずつめくる。見出し(headline)は盤の上のひとことに出す。
 * 盤のない表の項目(駒の価値)は、駒の値段を札(values)で並べる。rowsで、めくる行を初めのいくつかに絞れる(残りは「図鑑でくわしく」で読む)。
 */
function dexStep(kind, id, { sfen, rows = Infinity } = {}) {
  const entry = referenceDexEntries(kind).find((item) => item.id === id);
  if (!entry) throw new Error(`${kind}:${id}が図鑑にありません`);
  const board = entry.table
    ? { ...(sfen ? { sfen } : {}), values: PIECE_VALUE_CHIPS }
    : {
      ...(entry.sfen ? { sfen: entry.sfen } : { moves: entry.moves }),
      ...(entry.marks ? { marks: entry.marks } : {}),
      ...(entry.arrows ? { arrows: entry.arrows } : {}),
      ...(entry.pieceSquare ? { pieceSquare: entry.pieceSquare } : {}),
    };
  return {
    type: "explain",
    dex: { kind, id },
    headline: entry.label,
    ...board,
    speech: entry.overview,
    pages: (entry.rows ?? []).slice(0, rows).map(([title, text]) => ({ title, text })),
  };
}

/** 駒の価値の札。成る前の駒と、成った駒(教室・学習対局の駒得の数字と同じ値。piece-points.mjs)。 */
const PIECE_VALUE_CHIPS = Object.freeze([
  ...[["歩", "P"], ["香", "L"], ["桂", "N"], ["銀", "S"], ["金", "G"], ["角", "B"], ["飛", "R"]]
    .map(([label, kind]) => ({ label, points: PIECE_POINTS[kind] })),
  ...[["と", "+P"], ["馬", "+B"], ["竜", "+R"]].map(([label, kind]) => ({ label, points: PROMOTED_PIECE_POINTS[kind], promoted: true })),
]);

/**
 * その場の図鑑の定跡(16-4)。作戦カードと同じ小さな盤(FormationThumb)で完成形を見せる。
 * replayなら、小さな盤で手順を1手ずつ動かして見せる(定跡の練習のおさらい)。
 * @param {string} id 図鑑を開くときの項目(戦法か囲いのID)
 * @param {{ sfen: string, speech: string, formations: { strategyId?: string, castleId?: string }[], replay?: boolean }} options
 */
function openingDexStep(id, { sfen, speech, formations, replay = false }) {
  const label = ({ strategyId, castleId }) => (
    (strategyId ? OPENING_STRATEGIES.find((item) => item.id === strategyId) : OPENING_CASTLES.find((item) => item.id === castleId))?.label ?? ""
  );
  return {
    type: "explain",
    dex: { kind: "opening", id },
    sfen,
    speech,
    formations: formations.map((formation) => ({ strategyId: "", castleId: "", ...formation, label: label(formation) })),
    ...(replay ? { replay: true } : {}),
  };
}

const FILE_1 = ["1a", "1b", "1c", "1d", "1e", "1f", "1g", "1h", "1i"];
const RANK_1 = ["9a", "8a", "7a", "6a", "5a", "4a", "3a", "2a", "1a"];
const ENEMY_CAMP = ["a", "b", "c"].flatMap((rank) => [9, 8, 7, 6, 5, 4, 3, 2, 1].map((file) => `${file}${rank}`));

// ===== 腕だめし =====

/** 課題のステップの種類（腕だめしの問題数を数える）。 */
const TASK_TYPES = new Set(["move-piece", "find-move", "mate", "choose", "capture", "problem", "build", "attack-test", "siege"]);

/**
 * 章の腕だめし。最初に、問題の数と、まちがえずに解けば金メダルになることを伝える。
 * stepsには、その章の課題と、前の章の復習の課題を混ぜる。
 */
function bossLesson(id, { title, summary, chapterLabel, steps }) {
  const count = steps.filter(({ type }) => TASK_TYPES.has(type)).length;
  return {
    id,
    title: `腕だめし：${title}`,
    summary,
    boss: true,
    icon: "試",
    steps: [
      { type: "explain", speech: `腕だめし！ ${chapterLabel}から${count}問いくよ。前の章の復習もあるから気をつけて。ノーミスなら金メダル！` },
      ...steps,
    ],
  };
}

// ===== 第1巻 =====

/** 台詞で呼ぶ駒の名前。図鑑の見出し（歩兵・玉将・王将など）より短く、ふだんの呼び方にする。 */
const PIECE_NAMES = { pawn: "歩", lance: "香車", knight: "桂馬", silver: "銀", gold: "金", bishop: "角", rook: "飛車", king: "玉" };

/** 駒のレッスン。駒の弱点は、読む説明が続くので図鑑に任せる(docs/design/first-play-design.mdの14章)。 */
function pieceLesson(id, { entryId, sfen, from, target, maxMoves, targetLabel, capture, quiz, praise, moveProverb }) {
  const entry = PIECES[entryId];
  const name = PIECE_NAMES[entryId];
  return {
    id,
    title: entry.label.replace(/（.*）/, ""),
    // めあて(見出しの帯と章クリアの札に出す)は短く。駒の説明は最初の台詞で話す。
    summary: `${name}の動きがわかる`,
    // 地図のマスに描く文字。駒のレッスンは、その駒の1文字にする。
    icon: entry.label[0],
    steps: [
      { type: "explain", sfen: entry.sfen, pieceSquare: entry.pieceSquare, speech: `これが「${name}」だよ。${entry.overview} 青い点が${name}の動けるマスだね。` },
      { type: "move-piece", sfen, from, target, maxMoves, praise, ...(moveProverb ? { proverb: moveProverb } : {}), speech: `${name}を${targetLabel}（緑のマス）まで運んでみよう！${maxMoves > 1 ? ` ${maxMoves}手以内で届くよ。` : ""}` },
      {
        type: "capture",
        ...capture,
        speech: `駒取りゲーム！ ${name}だけで赤いマスの相手駒を全部取ろう。最短は${capture.par}手だよ！`,
      },
      { type: "choose", ...quiz },
    ],
  };
}

/** 駒を並べようの局面。玉と歩だけを並べ、ほかの10枚は持ち駒にして、打って並べる。 */
const SETUP_SFEN = "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/9/4K4 b RB2G2S2N2L 1";
const SETUP_TARGETS = Object.freeze([
  ["6i", "G"], ["4i", "G"], ["7i", "S"], ["3i", "S"], ["8i", "N"], ["2i", "N"], ["9i", "L"], ["1i", "L"], ["8h", "B"], ["2h", "R"],
]);

/** 盤の上に玉だけを置いた局面。マスの名前を覚える課題で、玉を動かす。 */
const KING_CENTER = "9/9/9/9/4K4/9/9/9/9 b - 1";

/*
 * 駒得するまで指す課題(untilGain)の局面。自分の玉は1九に置き、香と金で囲っておく
 * (相手の飛車が王手や、玉へのピン(駒を動けなくする手)で両取りから逃げないようにするため)。
 */
/** ふんどしの桂。5一の銀が横の利きをふさぐので、飛車は逃げても金を守れない。 */
const FORK_KNIGHT_SFEN = "k2rsg3/9/9/9/5N3/9/9/8L/7GK b - 1";
/** 銀の両取り。相手は飛車を9三へ逃がして金を守る。金を取って銀を取り返されても、金と銀の交換で得。 */
const FORK_SILVER_SFEN = "k8/9/3r1g3/9/3SP4/9/9/8L/7GK b - 1";

const VOLUME_1 = {
  id: "v1",
  title: "盤と駒をおぼえよう",
  description: "指し方と駒の動き、わたしといっしょに覚えよう！",
  chapters: [
    {
      id: "v1-c1",
      title: "盤と駒にごあいさつ",
      lessons: [
        // はじめての人は、駒を動かすところから始める。マスの名前と並べ方は、指すのに要らないので寄り道にする
        // (docs/design/first-play-design.mdの14章)。
        {
          id: "v1-turns",
          title: "交互に指そう",
          summary: "1手ずつ交互に指せる",
          steps: [
            { type: "explain", sfen: STANDARD_SFEN, speech: "将棋は2人で1手ずつ交互に指すよ。手前が自分、奥が相手。先に指すのが「先手」だよ！" },
            { type: "find-move", sfen: STANDARD_SFEN, answers: ["7g7f"], marks: [["7f", "key"]], speech: "7七の歩を7六（緑のマス）へ進めてみよう！ 駒を選んで、動かしたいマスを選ぶよ。", praise: "7六歩は角の道を開ける手。いちばんよく指される初手だよ！" },
            { type: "explain", sfen: STANDARD_SFEN, speech: "将棋には「パス」がないんだ。自分の番では、必ず駒を動かすか持ち駒を打つよ。" },
            { type: "choose", question: "最初に指すのはどっち？", options: ["後手", "先手"], answer: 1, explanation: "先に指すのは先手だよ！" },
          ],
        },
        {
          id: "v1-win",
          title: "勝ち負けのルール",
          summary: "玉を詰ませたら勝ち！",
          steps: [
            { type: "explain", sfen: "4k4/4G4/5S3/9/9/9/9/9/4K4 w - 1", marks: [["5a", "target"]], speech: "相手の玉が、どこへ逃げても取られる形を「詰み」って言うよ。詰ませたら勝ち！" },
            { type: "explain", sfen: STANDARD_SFEN, marks: [["5i", "key"]], speech: "逆に、自分の玉が詰まされたら負け。負けを認めて「投了」することもできるよ。" },
            { type: "choose", question: "将棋で勝つ条件は？", options: ["相手の駒を全部取る", "相手の玉を詰ませる", "先に敵陣に入る"], answer: 1, explanation: "そう、相手の玉を詰ませたら勝ち！" },
          ],
        },
        {
          id: "v1-board", side: true,
          title: "将棋盤を見てみよう",
          summary: "マスの名前で駒を動かせる",
          steps: [
            { type: "explain", sfen: STANDARD_SFEN, speech: "将棋盤はたて9×よこ9の81マス！ 手前が自分（先手）、向こうが相手（後手）だよ。" },
            { type: "explain", sfen: STANDARD_SFEN, marks: FILE_1.map((usi) => [usi, "key"]), speech: "たての列が「筋」。右から1筋、2筋…と数えるよ。緑の列が1筋だね！" },
            { type: "explain", sfen: STANDARD_SFEN, marks: RANK_1.map((usi) => [usi, "key"]), speech: "よこの行が「段」で、上から一段目、二段目…。緑が一段目！「5五」みたいに筋→段で呼ぶよ。" },
            {
              type: "move-piece", sfen: KING_CENTER, from: "5e", target: "4d", maxMoves: 1, hideTarget: true,
              speech: "真ん中の5五に玉がいるよ。「4四」へ動かしてみよう！ 筋は右から、段は上から数えてね。",
              praise: "4四は右から4つ目・上から4つ目！ マスの名前でばっちり動かせたね。",
            },
            { type: "choose", sfen: STANDARD_SFEN, marks: [["7c", "key"]], question: "緑のマスは何て呼ぶかな？", options: ["3七", "7三", "7七"], answer: 1, explanation: "右から7筋目、上から三段目だから「7三」だよ！" },
            {
              type: "move-piece", sfen: KING_CENTER, from: "5e", target: "6g", maxMoves: 2, hideTarget: true,
              speech: "次は玉を「6七」へ！ 玉は1手で1マス動くから、2手で着くよ。",
              praise: "6七に到着！ マスの名前はもう完璧だね！",
            },
          ],
        },
        {
          id: "v1-setup", side: true,
          title: "駒を並べよう",
          summary: "最初の並べ方がわかる",
          steps: [
            { type: "explain", sfen: STANDARD_SFEN, speech: "最初の並びはこう！ 自分も相手も20枚ずつ、全部で8種類の駒を使うよ。" },
            {
              type: "build", drop: true, name: "最初の並べ方", sfen: SETUP_SFEN, targets: SETUP_TARGETS, par: SETUP_TARGETS.length,
              speech: "玉と歩は並べておいたよ。持ち駒を薄く見えているマスに打って、初期配置を仕上げよう！",
              praise: "並べ終わったね！ 玉の隣から金・銀・桂・香と左右対称に並ぶよ。二段目には遠くまで動く飛車と角だね。",
            },
            { type: "choose", sfen: STANDARD_SFEN, question: "取られたら負けの大事な「玉」。自分の玉はどこ？", options: ["5九", "5一", "1九"], answer: 0, explanation: "一番下の真ん中、5九が自分の玉！ 5一は相手の玉だよ。" },
            { type: "choose", sfen: STANDARD_SFEN, question: "自分の飛車はどこにいるかな？", options: ["8八", "5九", "2八"], answer: 2, explanation: "飛車は右の2八にいるよ。左の8八が角だね！" },
          ],
        },
        bossLesson("v1-c1-boss", {
          title: "指し方と勝ち方",
          summary: "指す順番と勝ち方がわかる",
          chapterLabel: "この章",
          steps: [
            { type: "find-move", sfen: STANDARD_SFEN, answers: ["2g2f"], marks: [["2f", "key"]], speech: "飛車の前の歩を2六（緑のマス）へ進めてみよう！", praise: "2六歩は飛車で攻めるための定番の一手！ よく指されるよ。" },
            { type: "choose", sfen: STANDARD_SFEN, marks: [["5a", "target"]], question: "赤いマスの玉は、どっちの玉かな？", options: ["自分", "相手"], answer: 1, explanation: "奥にあるのは相手の駒。この玉を詰ませたら勝ちだよ！" },
            { type: "choose", question: "「詰み」ってどんな形？", options: ["相手の駒がなくなった形", "玉がどこへ逃げても取られる形"], answer: 1, explanation: "どこへ逃げても取られちゃう形が「詰み」！ 詰ませたら勝ちだよ。" },
            { type: "choose", question: "将棋に「パス」はあるかな？", options: ["ない", "ある"], answer: 0, explanation: "パスはないよ。自分の番では必ず駒を動かすか、持ち駒を打つんだ。" },
          ],
        }),
      ],
    },
    {
      id: "v1-c2",
      title: "駒となかよくなろう",
      lessons: [
        pieceLesson("v1-pawn", {
          entryId: "pawn", sfen: "k8/9/9/9/9/9/4P4/9/8K b - 1", from: "5g", target: "5e", maxMoves: 2, targetLabel: "5五",
          praise: "歩は1手で1マスずつ。2手で5五に着いたね！",
          capture: { sfen: "9/9/9/9/4p4/9/4P4/9/9 b - 1", from: "5g", par: 2, praise: "歩は前の駒だけ取れるよ。まっすぐ進んでばっちり！" },
          quiz: { question: "歩はどこへ動けるかな？", options: ["前に1マス", "横に1マス", "斜め前に1マス"], answer: 0, explanation: "そう、歩は前に1マスだけ進めるよ！" },
        }),
        pieceLesson("v1-lance", {
          entryId: "lance", sfen: "k8/9/9/9/9/9/9/9/4L3K b - 1", from: "5i", target: "5c", maxMoves: 1, targetLabel: "5三",
          praise: "香車は前ならどこまでも！ 1手で5三まで届いたね。",
          capture: { sfen: "9/9/8s/9/9/8p/9/9/8L b - 1", from: "1i", par: 2, praise: "香車はまっすぐ一気に進んで取れるよ！", proverb: "bottom-lance" },
          quiz: { question: "香車が動けないのはどれ？", options: ["前に2マス", "後ろに1マス", "前に5マス"], answer: 1, explanation: "香車は前だけの駒だから、後ろには戻れないんだ。" },
        }),
        pieceLesson("v1-knight", {
          entryId: "knight", sfen: "k8/9/9/9/9/9/9/9/4N3K b - 1", from: "5i", target: "5e", maxMoves: 2, targetLabel: "5五",
          praise: "桂馬は「前に2つ、横に1つ」。ジグザグ跳んで5五に到着！",
          capture: { sfen: "9/9/3p5/9/4p4/9/5p3/9/4N4 b - 1", from: "5i", par: 3, praise: "桂馬は駒を飛び越えて跳ねるよ。ポンポン取れたね！" },
          quiz: { question: "桂馬だけの特別な動きは？", options: ["後ろに下がれる", "横に動ける", "駒を飛び越えられる"], answer: 2, explanation: "駒を飛び越えられるのは桂馬だけなんだよ！" },
        }),
        pieceLesson("v1-silver", {
          entryId: "silver", sfen: "k8/9/9/9/9/9/9/4S4/8K b - 1", from: "5h", target: "3f", maxMoves: 2, targetLabel: "3六",
          praise: "銀は斜めが得意！ 斜めに2回動いて3六に着いたね。",
          capture: { sfen: "9/9/9/9/3p5/4p4/5p3/9/4S4 b - 1", from: "5i", par: 4, praise: "斜め前に進める銀なら、斜めに並んだ駒もきれいに取れるよ！", proverb: "silver-zigzag" },
          quiz: { question: "銀が動けないのはどこ？", options: ["真横", "斜め後ろ", "真正面"], answer: 0, explanation: "銀は真横と真後ろだけ動けないよ！" },
        }),
        pieceLesson("v1-gold", {
          entryId: "gold", sfen: "k8/9/9/9/9/9/9/4G4/8K b - 1", from: "5h", target: "3g", maxMoves: 2, targetLabel: "3七",
          praise: "金は横にも強い！ 横と斜めでうまく3七に着いたね。",
          capture: { sfen: "9/9/9/9/9/9/1pp6/3p5/4G4 b - 1", from: "5i", par: 3, praise: "金は横にも斜め前にも動けて、小回りがきくね！" },
          quiz: { question: "金が動けないのはどこ？", options: ["真横", "斜め後ろ", "真後ろ"], answer: 1, explanation: "金は斜め後ろ2つにだけ動けないよ。" },
        }),
        pieceLesson("v1-bishop", {
          entryId: "bishop", sfen: "k8/9/9/9/9/9/9/1B7/8K b - 1", from: "8h", target: "4d", maxMoves: 1, targetLabel: "4四",
          praise: "角は斜めならどこまでも！ 1手で盤の反対まで届くよ。",
          capture: { sfen: "9/3p5/9/5p3/9/9/9/1B7/9 b - 1", from: "8h", par: 2, praise: "角の長い利きで、遠くの駒も一気に取れたね！" },
          quiz: { question: "角はどう動くかな？", options: ["縦と横にどこまでも", "斜めにどこまでも", "周りに1マス"], answer: 1, explanation: "そう、角は斜めにどこまでも進めるよ！" },
        }),
        pieceLesson("v1-rook", {
          entryId: "rook", sfen: "k8/9/9/9/9/9/9/7R1/8K b - 1", from: "2h", target: "5e", maxMoves: 2, targetLabel: "5五",
          praise: "飛車は縦横どこまでも！ 向きを変えて5五に到着！",
          capture: { sfen: "9/9/2p4p1/9/9/9/9/2s4R1/9 b - 1", from: "2h", par: 3, praise: "縦横に遠くまで利く飛車は、いちばん強い駒だよ！" },
          quiz: { question: "飛車はどう動くかな？", options: ["縦と横にどこまでも", "斜めにどこまでも", "前に1マス"], answer: 0, explanation: "飛車は縦と横にどこまでも動けるよ！" },
        }),
        pieceLesson("v1-king", {
          entryId: "king", sfen: "k8/9/9/9/9/9/9/9/4K4 b - 1", from: "5i", target: "5g", maxMoves: 2, targetLabel: "5七",
          praise: "玉は周りに1マスずつ。2手で5七に着いたね！",
          moveProverb: "avoid-idle-king",
          capture: { sfen: "9/9/9/9/9/9/6p2/5p3/4K4 b - 1", from: "5i", par: 2, praise: "玉だって駒を取れるよ！ ただ、取られないマスにしか行けないんだ。" },
          quiz: { question: "玉を取られたらどうなる？", options: ["引き分け", "そのまま続ける", "負け"], answer: 2, explanation: "玉が取られたら（詰まされたら）負けだよ。" },
        }),
        {
          id: "v1-promotion",
          title: "駒が成る",
          summary: "敵陣に入って駒を成れる",
          steps: [
            { type: "explain", sfen: "k8/9/9/9/9/9/9/9/8K b - 1", marks: ENEMY_CAMP.filter((usi) => usi !== "9a").map((usi) => [usi, "reach"]), speech: "奥の3段が「敵陣」！ ここに入ったり中で動いたりすると、駒が「成る」ことができるよ。" },
            { type: "find-move", sfen: "k8/9/9/5S3/9/9/9/9/8K b - 1", answers: ["4d4c+"], marks: [["4c", "key"]], speech: "銀を4三へ進めて成ってみよう！ 聞かれたら「成」を選んでね。", praise: "成銀は金と同じ動き！ 横にも動けるようになったよ。" },
            { type: "explain", sfen: "k8/9/5+S3/9/9/9/9/9/8K b - 1", pieceSquare: "4c", speech: "ほら、成銀は金と同じ動きだね！ 駒を裏返すとパワーアップするよ。" },
            {
              type: "capture", sfen: "9/5pp2/4p4/4P4/9/9/9/9/9 b - 1", from: "5d", par: 3,
              speech: "駒取りゲーム！ 歩だけで全部取ろう。5三で取って「と金」に成ると、金と同じ動きになるよ！",
              praise: "と金は金と同じ動き！ 歩でも成れば斜めや横の駒が取れるよ。",
              proverb: "tokin-on-53",
            },
            { type: "choose", question: "成れない駒はどれかな？", options: ["銀", "金", "歩"], answer: 1, explanation: "金と玉だけは成れないよ！" },
          ],
        },
        {
          id: "v1-hand",
          title: "持ち駒を打とう",
          summary: "取った駒を打てる",
          steps: [
            { type: "explain", sfen: "k8/9/9/4g4/4S4/9/9/9/8K b - 1", marks: [["5d", "target"]], speech: "相手の駒を取ると、自分の「持ち駒」になって味方にできるよ！" },
            { type: "find-move", sfen: "k8/9/9/4g4/4S4/9/9/9/8K b - 1", answers: ["5e5d"], speech: "銀で5四の金を取ってみよう！", praise: "金ゲット！ 駒台に乗った金は、もうあなたの味方だよ。" },
            { type: "find-move", sfen: "k8/9/9/4S4/9/9/9/9/8K b G 1", anyDropOf: "G", speech: "持ち駒の金を好きな空きマスに打ってみよう！ 駒台の金を選んでからマスを選ぶよ。", praise: "持ち駒は、空きマスならどこへでも打てるんだ！" },
            {
              type: "find-move", sfen: TESUJI["drop-major-far"].sfen, answers: ["R*5e", "R*5f", "R*5g", "R*5h"], marks: [["5a", "target"]],
              speech: "持ち駒の飛車を5筋の玉から離れたマスに打って、玉をねらおう！",
              praise: "離して打てば、玉が寄ってきても飛車は取られないね！",
              proverb: "drop-major-far",
            },
            { type: "choose", question: "持ち駒を打てないのはどっちのマス？", options: ["駒があるマス", "空いているマス"], answer: 0, explanation: "持ち駒は空いているマスにしか打てないよ。" },
          ],
        },
        {
          id: "v1-fouls",
          title: "反則に気をつけよう",
          summary: "やってはいけない手がわかる",
          steps: [
            { type: "explain", sfen: "k8/9/9/9/9/9/4P4/9/8K b P 1", marks: ["5a", "5b", "5c", "5d", "5e", "5f", "5h", "5i"].map((usi) => [usi, "target"]), speech: "自分の歩がある筋にもう1枚歩を打つ「二歩」は反則！ この盤だと5筋には打てないよ。" },
            { type: "find-move", sfen: "k8/9/9/9/9/9/4P4/9/8K b P 1", anyDropOf: "P", speech: "二歩にならないマスに歩を打ってみよう！ 5筋は選べないよ。", praise: "5筋を避けて打てたね！ 二歩はうっかりやりやすいから気をつけよう。" },
            { type: "explain", sfen: "k8/9/9/9/9/9/9/9/8K b P 1", marks: RANK_1.filter((usi) => usi !== "9a").map((usi) => [usi, "target"]), speech: "行き先がなくなる一段目に歩や香は打てないよ。桂は一段目と二段目が反則だね。" },
            { type: "explain", sfen: "4k4/9/4G4/9/9/9/9/9/8K b P 1", marks: [["5b", "target"]], speech: "持ち駒の歩を打って詰ませる「打ち歩詰め」も反則。盤の歩を突いて詰ませるのはOKだよ！" },
            { type: "choose", question: "反則じゃないのはどれ？", options: ["二歩", "盤の歩を突いて詰ませる", "打ち歩詰め"], answer: 1, explanation: "盤の歩を突いて詰ませるならOK！ 反則じゃないよ。" },
          ],
        },
        bossLesson("v1-c2-boss", {
          title: "駒の動き",
          summary: "8種類の駒を自由に動かせる",
          chapterLabel: "駒の動き",
          steps: [
            {
              type: "capture", sfen: "9/9/9/9/4p4/5p3/6p2/5s3/4S4 b - 1", from: "5i", par: 4,
              speech: "銀だけで全部取ろう！ 斜めに動くのがコツだよ。",
              praise: "銀の斜めステップ、ばっちり使いこなせたね！",
            },
            {
              type: "capture", sfen: "9/9/1p7/9/2p6/9/3p5/9/4N4 b - 1", from: "5i", par: 3,
              speech: "次は桂馬！ 跳ねる先を読んで全部取ろう。",
              praise: "桂馬は前にしか跳べないから順番がカギ。きれいに回れたね！",
            },
            { type: "choose", question: "斜めにどこまでも動けるのは？", options: ["飛車", "角", "香車"], answer: 1, explanation: "角が斜め、飛車が縦横、香車は前だけだよ！" },
            { type: "find-move", sfen: "k8/9/9/7P1/9/9/9/9/8K b - 1", answers: ["2d2c+"], marks: [["2c", "key"]], speech: "歩を2三へ進めて成ってみよう！", praise: "と金のできあがり！ 歩が一気に金と同じ強さになったよ。" },
            { type: "choose", sfen: "k8/9/9/9/9/9/2P6/9/8K b P 1", question: "歩を打つと反則になるのはどの筋？", options: ["5筋", "7筋", "3筋"], answer: 1, explanation: "7七にもう自分の歩があるから、7筋に打つと二歩だよ。" },
            { type: "choose", question: "【前の章から】先に指すのはどっち？", options: ["後手", "先手"], answer: 1, explanation: "先に指すのが「先手」だよ！" },
          ],
        }),
      ],
    },
  ],
};

// ===== 第2巻 =====

function tesujiFindStep(entryId, speech, praise) {
  const entry = TESUJI[entryId];
  return { type: "find-move", sfen: entry.sfen, moves: entry.moves, answers: entry.arrows, marks: entry.marks, speech, ...(praise ? { praise } : {}) };
}

/**
 * 局面から手順を指し進めたSFEN。教材の局面を、手順から作るのに使う。
 * blackOnlyなら、先手だけが続けて指す(囲いを組む手順。教室では相手はお休み)。
 */
function sfenAfter(sfen, moves, { blackOnly = false } = {}) {
  let current = sfen;
  for (const usi of moves) {
    const record = createGameRecord(blackOnly ? withBlackToMove(current) : current);
    if (!appendUsiMove(record, usi)) throw new Error(`${usi}を指せません`);
    current = record.position.sfen;
  }
  return blackOnly ? withBlackToMove(current) : current;
}

/** 囲いの見くらべのめがね(21-3)。countLabelは表の数の名前、betterは囲いのほうが良いときの向き。 */
export const CASTLE_LENSES = Object.freeze({
  escape: { title: "逃げ道", countLabel: "逃げられるマス", better: "more" },
  holes: { title: "打ち込みの隙", countLabel: "取られない王手", better: "less" },
  links: { title: "ひも", countLabel: "浮き駒", better: "less" },
});

/** 見くらべの1つの局面のめがね。盤・印・矢印・数・台詞は、局面から計算した値で作る(将棋として正しく)。 */
function castleCompareView(lens, label, sfen) {
  const insight = castleInsight(sfen);
  if (lens === "escape") {
    const worst = insight.worst;
    if (!worst) return { label, sfen, count: null, speech: `${label}には王手がかからないよ！` };
    const count = insight.escapes;
    const tail = count === 0
      ? (insight.blocked ? "味方の駒が逃げ道をふさいじゃってるよ。" : "もう逃げ道がないね。")
      : "厳しい王手でも逃げ道が残るよ！";
    const where = count === 0 ? `${label}の玉は逃げ道ゼロ（0）。` : `${label}の玉は逃げ道が${count}つ（緑）。`;
    return { label, sfen: worst.sfen, escapeMap: "white", count, speech: `${worst.label}と王手！ ${where}${tail}` };
  }
  if (lens === "holes") {
    const count = insight.holes.length;
    const speech = count
      ? `取られずに王手できるマス（赤）が${count}つ。${label}はここから攻め込まれるよ。`
      : insight.checks.length
        ? `${label}には取られずに王手できるマスがないよ。打っても守りの駒に取られちゃうんだ。`
        : `${label}には王手できるマスがないよ！`;
    return { label, sfen, marks: insight.holes.map((square) => [square, "target"]), count, speech };
  }
  const { board } = parseSfenState(sfen);
  const count = insight.loose.length;
  const hanging = insight.loose.some((square) => isPieceLoose(board, square));
  const speech = count
    ? `だれにも守られていない駒（赤）が${count}枚。${hanging ? "タダで取られちゃう。" : "ねらわれたら取られちゃう。"}`
    : `${label}は金・銀・玉が青い矢印で守り合ってるよ！ 1枚取られてもすぐ取り返せるね。`;
  return { label, sfen, marks: insight.loose.map((square) => [square, "target"]), arrows: insight.links.map(([from, to]) => `${from}${to}`), count, speech };
}

/**
 * 囲いの見くらべのステップ(21-3)。sidesは[{label, sfen}]を2つ(くらべる玉 → 囲い)。sfenは攻める側の手番。
 * 盤の上の切り替えで2つの局面を行き来し、同じめがねで数をくらべる。正解・不正解はない。
 */
function castleCompareStep(lens, sides, extra = {}) {
  return { type: "castle-compare", lens, ...CASTLE_LENSES[lens], sides: sides.map(({ label, sfen }) => castleCompareView(lens, label, sfen)), ...extra };
}

/**
 * 囲いを組もうのステップ。完成形と手順は、定跡図鑑と同じ囲いの定義(opening-guide.mjs)から作る。
 * skipは、手順のうち先に指しておく手の数(美濃囲いの飛車を振る手など)。parは手順の長さ(テストで最短と確かめる)。
 */
function castleBuildStep(castleId, { sfen = STANDARD_SFEN, skip = 0, name, pieces = [], ...extra }) {
  const castle = OPENING_CASTLES.find(({ id }) => id === castleId);
  const moves = castle.blackMoves.slice(skip);
  return {
    type: "build",
    castle: castleId,
    name: name ?? castle.label,
    sfen: sfenAfter(sfen, castle.blackMoves.slice(0, skip), { blackOnly: true }),
    targets: castle.completionSquares,
    moves,
    par: moves.length,
    pieces,
    ...extra,
  };
}

/** 問題集の問題を解くステップ。台詞を省くと、問題集の出題の台詞を使う。 */
function problemStep(problemId, extra = {}) {
  return { type: "problem", problemId, ...extra };
}

/** 観戦の棋譜を、from手目の局面からto手目まで1手ずつ再生する。 */
function watchReplay(game, from, to, speech, notes, graph) {
  return { type: "replay", moves: game.slice(0, to), from, speech, notes, ...(graph ? { graph } : {}) };
}

/** 観戦の棋譜のply手目まで進めた局面で、実力者が指した次の一手を当てる。 */
function watchQuestion(game, ply, speech) {
  return { type: "find-move", moves: game.slice(0, ply), answers: [game[ply]], speech };
}

/** 観戦の棋譜の最後の一手（詰み）を指させる。 */
function watchFinish(game, speech) {
  return { type: "mate", moves: game.slice(0, -1), solution: [game.at(-1)], speech };
}

/** 利きを見ようの局面。5五の銀の前の3マスに、相手の歩が利いている。 */
const KIKI_SFEN = "4k4/9/3ppp3/9/4S4/9/9/9/4K4 b - 1";

const G1 = WATCH_GAME_FUNAGAKOI;
const G2 = WATCH_GAME_KURIDASHI;
const G2_GRAPH = Object.freeze({ moves: G2, evaluations: WATCH_GAME_KURIDASHI_EVALUATIONS });
/** 形勢の3つのものさしで見る局面(観戦した対局の63手目、飛車を打って玉を上からねらったところ)。数字は局面から計算して台詞に入れる。 */
const JUDGE_MOVES = G2.slice(0, 63);
const JUDGE_MATERIAL = materialTotals(sfenAfter(STANDARD_SFEN, JUDGE_MOVES));
const JUDGE_CONTROL = controlCount(sfenAfter(STANDARD_SFEN, JUDGE_MOVES));

const VOLUME_2 = {
  id: "v2",
  title: "一局の流れをつかもう",
  description: "先を読む力と玉のつかまえ方、いっしょに身につけよう！",
  chapters: [
    {
      id: "v2-c1",
      title: "三手先まで考えよう",
      lessons: [
        {
          id: "v2-kiki",
          title: "利きを見よう",
          summary: "タダで取られる場所が見える",
          icon: "利",
          steps: [
            {
              type: "explain", sfen: KIKI_SFEN, kiki: "both",
              speech: "駒が動けるマスが「利き」！ 青い数字はあなたの駒、赤い数字は相手の駒が見張る数だよ。",
            },
            {
              type: "find-move", sfen: KIKI_SFEN, answers: ["5e4f", "5e6f"], kiki: "both", danger: true, refute: true,
              speech: "銀を赤い数字がないマスへ動かそう！ 赤い輪のマスに行くと取られちゃうよ。",
              praise: "赤い数字がないマスなら安全！ 動かす前に相手の利きを見るのが大事だよ。",
            },
            {
              type: "find-move", sfen: "k8/9/7p1/7g1/9/9/9/3s3R1/8K b - 1", answers: ["2h6h"], kiki: "both", refute: true,
              speech: "取れる駒が2つあるよ。赤い数字がない、タダの駒を取ろう！",
              praise: "6八の銀には相手の利きがないよ！ 取り返されずに＋5ゲット！",
            },
            {
              type: "explain", sfen: KIKI_SFEN, kiki: "both", tool: "kiki-glasses",
              speech: "利きメガネを手に入れたよ！ 上のメガネボタンを押すと、いつでも利きが見えるんだ。",
            },
          ],
        },
        {
          id: "v2-free-piece",
          title: "ただで取れる駒",
          summary: "タダの駒を見つけて取れる",
          steps: [
            { type: "explain", sfen: "k8/9/9/7s1/9/9/9/7R1/8K b - 1", marks: [["2d", "target"]], kiki: "both", speech: "2四の銀は赤い数字がないね。誰にも守られていない駒は「ただ」で取れるよ！" },
            { type: "find-move", sfen: "k8/9/9/7s1/9/9/9/7R1/8K b - 1", answers: ["2h2d"], speech: "飛車で2四の銀を取ってみよう！", praise: "守りのない銀をタダ取り！ ＋5だね！" },
            { type: "explain", sfen: "k8/9/7p1/7s1/9/9/9/7R1/8K b - 1", marks: [["2c", "target"], ["2d", "target"]], kiki: "both", speech: "今度は2三に歩がいて、2四に赤い数字が出たね。銀を取ると歩で飛車を取り返されちゃうよ！" },
            {
              type: "find-move", sfen: "k8/9/7p1/7s1/9/9/9/7R1/8K b - 1", line: ["2h2d", "2c2d"],
              speech: "試しに2四の銀を飛車で取ってみよう。次に何が起きるかな？",
              praise: "銀で＋5だけど、飛車を取られて−10で合計−5の駒損！ 取る前に取り返されないか見ようね。",
            },
            {
              type: "find-move", sfen: "k8/9/7p1/7s1/9/9/9/3g3R1/8K b - 1", answers: ["2h6h"], refute: true,
              speech: "取れる駒が2つあるよ！ 取り返されないタダの駒のほうを取ろう。",
              praise: "6八の金は守りゼロでタダ取り＋6！ 取る前に「取り返されないか」を見るのがカギだよ！",
            },
          ],
        },
        {
          id: "v2-three-moves",
          title: "三手の読み",
          summary: "相手の返し手まで考えて指せる",
          steps: [
            { type: "explain", speech: "強い人は指す前に「自分 → 相手 → 自分」の3手を考えるよ。これが「三手の読み」！" },
            { type: "explain", sfen: "k8/9/7p1/7s1/9/9/9/7R1/8K b - 1", marks: [["2d", "target"]], speech: "2四の銀を取る（自分）→ 歩で取り返される（相手）→ 飛車損（自分）。3手読めばやめられるね！" },
            { type: "choose", question: "三手の読みで考える順番は？", options: ["自分 → 自分 → 自分", "自分 → 相手 → 自分", "相手 → 相手 → 自分"], answer: 1, explanation: "そう、相手の応手まで読むのがポイントだよ！" },
            {
              type: "find-move", sfen: "k8/9/7p1/7g1/7S1/9/9/7R1/8K b - 1", line: ["2e2d", "2c2d", "2h2d"], kiki: "both", refute: true,
              speech: "2四の金は赤い数字1、でもあなたは銀と飛車で青い数字2！ 安い銀から取ってみよう！",
              praise: "金＋6、銀−5、歩＋1で合計＋2の駒得！ 利きの数が多いほうが取り合いに勝つんだ。",
            },
            {
              type: "find-move", sfen: "8k/5s3/4g4/9/9/9/9/1b2R4/8K b - 1", answers: ["5h8h"], kiki: "both", refute: true,
              speech: "三手の読みでいこう！ 5三の金は4二の銀に取り返されるよ。取り返されないのはどっち？",
              praise: "8八の角は守りなしのタダ！ 三手の読みで、損しない手を選べたね！",
            },
          ],
        },
        {
          id: "v2-fork",
          title: "両取りをかけよう",
          summary: "両取りで駒得できる",
          steps: [
            { type: "explain", sfen: TESUJI["knight-fork"].sfen, marks: TESUJI["knight-fork"].marks, speech: "1枚で2枚の駒を同時にねらうのが「両取り」！ 相手は片方しか守れないよ。" },
            {
              type: "find-move", sfen: FORK_KNIGHT_SFEN, answers: ["4e5c"], untilGain: 6, refute: true, proverb: "knight-fork",
              speech: "桂馬を成らずに跳ねて飛車と金の両取り！ 1枚逃げたら残りを取って駒得しよう。",
              praise: "飛車は逃げたけど金は守れないね！ 両取りは取りきるまでがセットだよ。",
            },
            {
              type: "find-move", sfen: FORK_SILVER_SFEN, answers: ["6e5d"], untilGain: 1, refute: true,
              speech: "今度は銀で両取り！ 斜め前2つに利くよ。飛車と金を同時にねらって駒得しよう。",
              praise: "飛車で金を守られても、金と銀の交換で1点得！ 両取りはうまく受けられても得するんだよ。",
            },
          ],
        },
        {
          id: "v2-values",
          title: "駒の価値を知ろう",
          summary: "得な取り方を選べる",
          steps: [
            { type: "explain", speech: "「＋6」が駒の値段！ 歩1・香3・桂4・銀5・金6・角8・飛車10。高い駒を取るほど「駒得」だよ。" },
            {
              type: "find-move", sfen: "k8/9/9/3s1b3/4G4/9/9/9/8K b - 1", answers: ["5e4d"],
              speech: "金で取れる駒が2つあるよ。どっちを取るのが得かな？",
              praise: "角は8点、銀は5点！ 高いほうをしっかり選べたね。",
            },
            {
              type: "find-move", sfen: "k8/4g4/4r4/9/9/9/9/g3R4/8K b - 1", answers: ["5h9h"], refute: true,
              speech: "飛車と金、どっちを取る？ 飛車に目が行くけど…取り返されないかな？",
              praise: "5三の飛車は金が守ってて±0。守りのない金ならまるごと＋6だね！",
            },
            { type: "choose", question: "いちばん価値が高い駒はどれ？", options: ["銀", "飛車", "桂馬"], answer: 1, explanation: "飛車は10点でトップ！ 銀は5点、桂馬は4点だよ。" },
            dexStep("piece", "piece-values", { rows: 2 }),
          ],
        },
        bossLesson("v2-c1-boss", {
          title: "三手の読み",
          summary: "損をしない手と、両取りを見つけられる",
          chapterLabel: "三手の読み",
          steps: [
            {
              type: "find-move", sfen: "k8/9/5p3/5b3/9/9/9/9/2s2R2K b - 1", answers: ["4i7i"],
              speech: "取れる駒が2つあるよ。取り返されないタダの駒を取ろう！",
              praise: "7九の銀は守りなし！ 4四の角は歩が守ってるから取ると飛車損だね。",
            },
            {
              type: "find-move", sfen: "k8/9/3g1r3/9/4PS3/9/9/8L/7GK b - 1", answers: ["4e5d"], untilGain: 1, refute: true,
              speech: "銀で両取りをかけて、駒得するまで指そう！",
              praise: "金と飛車の両取り！ 金で取られても歩で取り返して、金銀交換の駒得だね。",
            },
            { type: "choose", question: "金（6点）を取って銀（5点）を取られたら？", options: ["駒得", "駒損", "同じ"], answer: 0, explanation: "6点もらって5点渡したから、1点の駒得だよ！" },
            { type: "choose", question: "三手の読みの2手目はだれの手？", options: ["自分", "相手"], answer: 1, explanation: "自分 → 相手 → 自分！ 2手目は相手の応手だね。" },
            {
              type: "capture", sfen: "9/9/1p5p1/9/9/1s7/9/7R1/9 b - 1", from: "2h", par: 3,
              speech: "【前の巻から】駒取りゲーム！ 飛車だけで全部取ろう。",
              praise: "飛車の縦横ダッシュ、ばっちりだね！",
            },
          ],
        }),
      ],
    },
    {
      id: "v2-c2",
      title: "強い人の対局を観戦しよう",
      lessons: [
        {
          id: "v2-watch-opening", side: true,
          title: "序盤の駒組みを観戦しよう",
          summary: "囲ってから戦いを始める",
          steps: [
            { type: "explain", sfen: STANDARD_SFEN, speech: "強い人（先手）と入門者（後手）の対局を観戦しよう！ 戦う前の駒組みに注目だよ。" },
            watchReplay(G1, 0, 26, "「次の手」で1手ずつ進めてみよう。戻って見直すこともできるよ！", {
              1: "▲7六歩。まず角道を開けて、角が動けるようにしたね。",
              3: "▲2六歩。飛車の前の歩を伸ばして、攻めの準備スタート！",
              4: "△4四歩。後手は角道を止めたよ。振り飛車でよく見る形だね。",
              5: "▲2五歩。飛車先の歩をさらにぐいっと伸ばしたよ。",
              6: "△3三角。角を上がって2筋を受けたね。",
              7: "▲4八銀。攻めにも守りにも使えるように銀を上がったよ。",
              8: "△4二飛。飛車を4筋へ振ったよ！「四間飛車」だね。",
              11: "▲6八玉。戦う前に、飛車から離して玉を左へ囲い始めたよ。",
              17: "▲7八玉。玉が7八にすっぽり収まったね。",
              18: "△2二銀。後手玉は7二なのに金銀が右に残ってて、玉の守りが薄いよ。",
              19: "▲5八金。金を玉のそばへ！ 7八玉と5八・6九金のこの形が「舟囲い」だよ。",
              23: "▲3八飛。飛車を3筋へ回したね。ここから歩をぶつけて攻める狙いだよ。",
              25: "▲5七銀。銀も5七に上がって、囲いと攻めの形がばっちり整ったね！",
            }),
            watchQuestion(G1, 26, "駒組みが終わった先手は、3筋の歩を3五へ突いて開戦！ 指してみよう！"),
            watchReplay(G1, 27, 30, "歩をぶつけて戦いを始めるのが「開戦」だよ。続きを見てみよう！", {
              28: "△5四歩。ここは△3五歩と歩を取るのが自然だったね。",
              29: "▲3四歩。歩を取り込んで3三の角を直撃！ 3筋の攻めが迫ってきたよ。",
              30: "△5一角。角は逃げたけど、先手の攻めが一歩リードしたね！",
            }),
            { type: "choose", question: "先手が戦いを始める前にしたのは？", options: ["玉を囲った", "すぐに飛車を成り込んだ", "角を交換した"], answer: 0, explanation: "強い人はまず玉を囲うよ！ 囲ってからなら安心して攻められるんだ。" },
          ],
        },
        {
          id: "v2-watch-endgame", side: true,
          title: "終盤の寄せを観戦しよう",
          summary: "と金で玉をつつみこむ",
          steps: [
            watchReplay(G1, 30, 44, "さっきの対局の続きだよ！ 先手がどうやって玉を寄せるか見てみよう。", {
              31: "▲5五歩。3筋に続いて、5筋でも歩をぶつけたね。",
              35: "▲5五銀。銀で取り返して、ぐいっと前へ出たよ！",
              37: "▲3六飛。飛車を3六に浮いて、横にも利かせたね。",
              41: "▲3七桂。桂馬も参戦！ 飛角銀桂がそろうと強い「攻めは飛角銀桂」だよ。",
              43: "▲4五歩。4筋も伸ばして、と金を作る狙いだね。",
              44: "△1三銀。端の銀は守りに働かないよ。ここは5筋を受けておきたかったね。",
            }),
            watchQuestion(G1, 44, "空いた5筋に持ち駒の歩を打ったよ！ 5四に打って次の5三歩成をねらおう！"),
            watchReplay(G1, 45, 72, "ここから、と金の大進撃が始まるよ！", {
              47: "▲4四歩。4筋の歩もぐっと進めたね。",
              49: "▲4三歩成。と金誕生！ 金と同じ動きなのに取られても歩1枚の損だけ、頼もしい駒だよ。",
              51: "▲5三歩成。2枚目のと金だ！",
              53: "▲3三歩成。3筋にもと金ができたよ！",
              55: "▲3三飛成。飛車も敵陣に成り込んで龍になったね！",
              57: "▲3六龍。いったん龍を引いて、自陣にも利かせたよ。",
              59: "▲5二と。と金がじわじわ玉に迫るよ。",
              61: "▲6二と。遅く見えて実は速いのがと金。「と金のおそはや」って格言があるんだよ！",
              65: "▲7一と。と金で角をゲット！",
              67: "▲7二と。今度は銀も取ったよ！ 後手玉の守りがどんどん薄くなるね。",
              69: "▲7三と。金まで取って、と金が玉を包み込んでいくよ！",
              71: "▲7一角打。持ち駒の角で玉の逃げ道をぴたりとふさいだね。",
              72: "△6六歩。後手の最後の反撃。でも先手にはもう詰みがあるよ！",
            }),
            watchFinish(G1, "トドメの一手！ 持ち駒の金で後手玉を詰ませよう！"),
            { type: "explain", speech: "囲ってから歩で開戦し、と金で包み込んで勝利！ と金は損が少ないからどんどん作ろうね。" },
          ],
        },
      ],
    },
    {
      id: "v2-c3",
      title: "玉をつかまえよう",
      lessons: [
        {
          id: "v2-check",
          title: "王手と詰み",
          summary: "王手をかけて、防げる",
          steps: [
            { type: "explain", sfen: "4k4/9/9/9/9/9/9/9/4R3K w - 1", marks: [["5a", "target"], ["5i", "key"]], speech: "次に玉を取るねらいの手が「王手」！ ここでは5九の飛車が王手してるよ。" },
            { type: "explain", speech: "王手を防ぐのは3つ！ ①玉が逃げる ②王手の駒を取る ③間に駒を置く（合駒）だよ。" },
            { type: "explain", sfen: "4k4/4G4/5S3/9/9/9/9/9/4K4 w - 1", marks: [["5a", "target"]], speech: "その3つのどれでも防げない王手が「詰み」！ これで勝ちだよ！" },
            { type: "choose", question: "王手の防ぎ方じゃないのは？", options: ["玉が逃げる", "間に駒を置く", "ほかの駒を動かして知らんぷり"], answer: 2, explanation: "王手を無視するのは反則だよ！" },
            {
              type: "find-move", sfen: "4k4/9/9/9/7R1/9/9/9/8K b - 1", answers: ["2e2a+", "2e2a", "2e5e"],
              speech: "飛車で相手の玉に王手をかけてみよう！ かけ方は1つじゃないよ。",
              praise: "王手！ 飛車の利きが玉までまっすぐ届いたね。",
            },
          ],
        },
        {
          id: "v2-escape-drill",
          title: "王手から逃げよう",
          summary: "王手を受けて、詰まされずにすむ",
          icon: "逃",
          steps: [
            { type: "explain", speech: "今度は受ける番！ 逃げる・取る・合駒で王手を防ごう。逃げた先で詰まないかも見てね。" },
            problemStep("escape-from-gold"),
            problemStep("block-with-pawn"),
            problemStep("escape-twice"),
          ],
        },
        {
          id: "v2-mate-head-gold",
          title: "1手詰め：頭金",
          summary: "頭金で詰ませられる",
          steps: [
            { type: "explain", sfen: TESUJI["head-gold"].sfen, marks: TESUJI["head-gold"].marks, speech: "玉の頭（真上）に金を打つ「頭金」！ 詰みの基本中の基本だよ。" },
            { type: "mate", sfen: TESUJI["head-gold"].sfen, solution: ["G*5b"], speech: "1手で詰ませてみよう！", praise: "頭金！ 4三の銀が守ってるから、玉は金を取れないんだよ。", proverb: "head-gold" },
          ],
        },
        {
          id: "v2-mate-knight",
          title: "1手詰め：桂の王手",
          summary: "桂の王手で詰ませられる",
          steps: [
            { type: "explain", sfen: "7nk/7bp/9/9/9/9/9/9/1K7 b N 1", marks: [["1a", "target"]], speech: "桂馬の王手は合駒で防げないよ！ 玉の周りが自分の駒でふさがってたら大チャンス！" },
            { type: "mate", sfen: "7nk/7bp/9/9/9/9/9/9/1K7 b N 1", solution: ["N*2c"], speech: "持ち駒の桂馬で1手詰めを決めよう！", praise: "周りが自分の駒でぎっしり！ 桂馬は合駒できないから一発で詰みだよ。", proverb: "knight-check" },
          ],
        },
        {
          id: "v2-double-check", side: true,
          title: "両王手",
          summary: "2つの王手を同時にかける",
          steps: [
            { type: "explain", sfen: TESUJI["double-check"].sfen, marks: TESUJI["double-check"].marks, speech: "2枚同時に王手する「両王手」は、玉が逃げるしかなくなる強烈な手だよ！" },
            tesujiFindStep("double-check", "桂馬を跳ねて両王手をかけてみよう！", "桂と飛車の両王手！ 2つの王手は合駒でも止められないんだ。"),
          ],
        },
        {
          id: "v2-mate-drill",
          title: "1手詰めドリル",
          summary: "1手詰めを5問解ける",
          icon: "詰",
          steps: [
            { type: "explain", speech: "1手詰めドリル！ 問題集から5問いくよ。解いたら問題集の記録にも残るからね！" },
            problemStep("head-gold-or-silver"),
            problemStep("gts-2dc3c1a6911d", { speech: "1手で詰ませよう！ 玉の頭をよく見てね。" }),
            problemStep("gts-0be7440e0da0", { speech: "持ち駒の桂馬で、1手で詰ませよう！" }),
            problemStep("gts-1879c85bae07", { speech: "持ち駒の飛車で1手詰め！ どこに打つか考えてね。" }),
            problemStep("mate-over-rook"),
          ],
        },
        {
          id: "v2-mate-three",
          title: "3手詰めに挑戦",
          summary: "駒を捨てて3手で詰ませられる",
          steps: [
            { type: "explain", speech: "3手詰めは「王手 → 応手 → 詰み」の3手。1手目にわざと取らせる「捨て駒」がよく出るよ！" },
            { type: "mate", sfen: "7gk/9/7BP/9/9/9/9/9/K8 b G 1", solution: ["G*1b", "2a1b", "1c1b+"], speech: "3手で詰ませよう！ 1手目は取られてもいいマスに金を打つのがコツだよ。" },
            { type: "explain", sfen: "8k/8g/7BP/9/9/9/9/9/K8 b g 1", marks: [["1b", "key"]], arrows: ["1c1b+"], speech: "金を捨てて相手の金を1二へ呼んだね。歩で取って成れば詰み！ これが捨て駒だよ。" },
            { type: "mate", sfen: "6k2/5g3/6G2/9/9/9/9/9/K8 b GN 1", solution: ["N*4c", "4b4c", "G*3b"], speech: "次！ 玉の横の4二金がじゃまだよ。3手で詰ませてみよう！" },
            { type: "mate", sfen: "3sk4/2+R2p3/3s2N2/9/9/9/9/9/K8 b NS 1", solution: ["N*4c", "4b4c", "S*4b"], speech: "ラスト！ 桂馬と銀を合わせて3手で詰ませよう！" },
            { type: "explain", speech: "3手詰めクリア！ 捨て駒で守りの駒を動かしてから詰ませるのがコツだよ！" },
          ],
        },
        {
          id: "v2-mate3-drill",
          title: "3手詰めドリル",
          summary: "3手詰めを4問解ける",
          icon: "詰",
          steps: [
            { type: "explain", speech: "3手詰めドリル！ 王手 → 応手 → 詰み。まずは1手目の王手をいろいろ試してみてね。" },
            problemStep("take-knight-and-drop"),
            problemStep("where-to-drop-bishop"),
            problemStep("two-rooks"),
            problemStep("kings-face-to-face"),
          ],
        },
        {
          id: "v2-mating-shapes",
          title: "詰みの形を覚えよう",
          summary: "詰みの形を見て、すぐ詰ませられる",
          steps: [
            { type: "explain", speech: "詰みにはよく出る「形」があるよ。覚えておくと実戦ですぐピンとくるんだ！" },
            dexStep("tesuji", "head-gold"),
            { type: "explain", sfen: TESUJI["belly-silver"].sfen, marks: TESUJI["belly-silver"].marks, speech: "次は「腹銀」！ 玉の真横（お腹）に銀を打つ形だよ。" },
            { ...tesujiFindStep("belly-silver", "持ち駒の銀を玉のお腹に打ってみよう！", "腹銀！ これで玉は横にも後ろにも逃げられないね。"), proverb: "belly-silver" },
          ],
        },
        bossLesson("v2-c3-boss", {
          title: "玉をつかまえよう",
          summary: "1手詰め・3手詰めと、王手の受けができる",
          chapterLabel: "玉のつかまえ方",
          steps: [
            problemStep("gts-3db44c887f1e", { speech: "1手で詰ませよう！" }),
            problemStep("gts-2ee7a9e93d50", { speech: "持ち駒の銀で1手詰めを決めよう！" }),
            problemStep("gts-09300d8d51d8", { speech: "3手詰め！ 1手目は駒を成る王手から考えてみてね。" }),
            problemStep("rook-and-bishop"),
            { type: "choose", question: "王手をかけられたら、まず何をする？", options: ["王手を防ぐ（逃げる・取る・合駒）", "ほかの駒で攻め返す"], answer: 0, explanation: "放置すると玉を取られて負け！ まず逃げる・取る・合駒で防ごう。" },
            {
              type: "find-move", sfen: "k8/9/3r1g3/9/3SP4/9/9/9/8K b - 1", answers: ["6e5d"],
              speech: "【前の章から】銀で両取りをかけよう！",
              praise: "飛車と金の両取り、ばっちり覚えてたね！",
            },
          ],
        }),
      ],
    },
  ],
};

// ===== 第3巻 =====

/**
 * 攻めくらべの局面。攻める側(先手)は、どれも5五の竜と持ち駒の金だけ。後手の玉の形だけを変える。
 * テストで、居玉は3手で詰み、美濃囲いと舟囲いは詰まない(ATTACK_TEST_HOLD_PLIES手以内)ことを確かめる。
 */
const ATTACKER = "/4+R4/9/9/9/4K4 b G 1";
const IGYOKU_SFEN = `ln1gkg1nl/2s3s2/pppppp1pp/6p2${ATTACKER}`;
const MINO_SFEN = `ln1g3nl/1ks1g4/pppppp1pp/6p2${ATTACKER}`;
const FUNA_SFEN = `lns2gsnl/4g1kb1/pppppp1pp/6p2${ATTACKER}`;
/** 攻めに出て金銀がばらばらになった玉(ひもの見くらべ用)。5四の金はだれにも守られず、竜にタダで取られる。 */
/** 舟囲いの打ち込みの隙の数(腕だめしの問いの答え。テストで0と確かめる)。 */
const FUNA_HOLES = castleInsight(FUNA_SFEN).holes.length;
const SCATTERED_SFEN = `ln3g1nl/4k4/ppsp1pspp/2p1g4${ATTACKER}`;
/** 居玉を詰ませた局面(▲5三竜△5二金▲6二金)。玉の逃げ道を見せる。 */
const IGYOKU_MATED_SFEN = sfenAfter(IGYOKU_SFEN, ["5e5c", "6a5b", "G*6b"]);
/** 先手の美濃囲い(四間飛車)の完成形。 */
const MINO_BLACK_SFEN = sfenAfter(STANDARD_SFEN, OPENING_CASTLES.find(({ id }) => id === "mino").blackMoves, { blackOnly: true });

const VOLUME_3 = {
  id: "v3",
  title: "攻めと守りのひみつ",
  description: "戦法と囲い、攻めと守りのコツをいっしょにつかもう！",
  chapters: [
    {
      id: "v3-c1",
      title: "戦法と囲いを知ろう",
      lessons: [
        {
          id: "v3-rook-styles",
          title: "居飛車と振り飛車",
          summary: "居飛車か振り飛車か、戦い方を選べる",
          steps: [
            { type: "explain", moves: ["2g2f", "8c8d", "2f2e", "8d8e"], marks: [["2h", "key"]], speech: "飛車を最初の2筋のまま使って戦うのが「居飛車」だよ！" },
            { type: "explain", moves: ["7g7f", "3c3d", "6g6f", "8c8d", "2h6h"], marks: [["6h", "key"]], speech: "飛車を左へ動かして戦うのが「振り飛車」。これは6筋に振った「四間飛車」だよ。" },
            { type: "choose", question: "飛車を左に動かして戦うのはどっち？", options: ["居飛車", "振り飛車"], answer: 1, explanation: "飛車を振るから「振り飛車」だよ！" },
            { type: "choose", moves: ["7g7f", "3c3d", "7f7e", "8c8d", "2h7h"], marks: [["7h", "key"]], question: "この先手は居飛車と振り飛車のどっち？", options: ["居飛車", "振り飛車"], answer: 1, explanation: "7筋に動かしてるから振り飛車！ 7筋は「三間飛車」って呼ぶよ。" },
          ],
        },
        {
          id: "v3-igyoku",
          title: "居玉はあぶない",
          summary: "居玉の危なさが分かり、囲ってから戦える",
          icon: "居",
          steps: [
            {
              type: "explain", sfen: STANDARD_SFEN, marks: [["5i", "target"], ["5a", "target"]],
              speech: "最初の場所のまま玉が真ん中にいるのを「居玉（いぎょく）」って言うよ。このまま戦うと危ないんだ。",
            },
            {
              type: "attack-test", sfen: IGYOKU_SFEN, expect: "mate", plies: 3, label: "居玉",
              proverb: "avoid-idle-king", proverbLine: "居玉はすぐ詰んじゃうよ！ だからこの格言！",
              speech: "相手は居玉。5五の竜と持ち駒の金で王手をかけて詰ませよう！",
              praise: "3手で詰んだ！ 真ん中の居玉は攻めがすぐ届いちゃうんだね。",
            },
            {
              type: "explain", sfen: IGYOKU_MATED_SFEN, escapeMap: "white",
              speech: "青い×はあなたの駒が利くマス。印がないマスも相手の金がふさいでるね。居玉は逃げ道がないんだ。",
            },
            {
              type: "choose", question: "居玉が詰みやすい理由は？",
              options: ["まん中にいて、味方の駒が逃げ道をふさぐから", "玉が強すぎるから", "駒の数が少ないから"], answer: 0,
              explanation: "真ん中は戦場になる場所！ そこにいると攻めがすぐ届くし、逃げ道もふさがるよ。",
            },
          ],
        },
        {
          id: "v3-castles",
          title: "囲いで玉を守ろう",
          summary: "美濃囲いを組める",
          steps: [
            castleCompareStep("escape", [{ label: "居玉", sfen: IGYOKU_SFEN }, { label: "美濃囲い", sfen: MINO_SFEN }], {
              intro: "居玉と美濃囲いを比べてみよう！",
            }),
            castleCompareStep("holes", [{ label: "居玉", sfen: IGYOKU_SFEN }, { label: "美濃囲い", sfen: MINO_SFEN }], {
              intro: "取られずに王手できるかな？",
            }),
            castleCompareStep("links", [{ label: "ばらばらの玉", sfen: SCATTERED_SFEN }, { label: "美濃囲い", sfen: MINO_SFEN }], {
              intro: "青い矢印は「守ってるよ」の印！",
            }),
            {
              type: "move-piece", sfen: STANDARD_SFEN, from: "2h", target: "6h", maxMoves: 1,
              speech: "今度はあなたの玉を囲おう！ 美濃囲いは振り飛車の囲い。まず飛車を6八（緑のマス）へ！",
              praise: "6筋に振って「四間飛車」！ 飛車が動いたぶん、玉の部屋があいたね。",
            },
            castleBuildStep("mino", {
              skip: 1, name: "美濃囲い",
              speech: "薄く見えるのが美濃囲いの完成形。玉と金銀を動かして組もう！ 最短5手だよ。",
              praise: "美濃囲い、完成！",
              proverb: "three-guards",
            }),
            {
              type: "explain", sfen: MINO_BLACK_SFEN, kiki: "black",
              speech: "美濃囲いのできあがり！ 金銀が玉の周りを何重にも見張ってるよ（青い数字）。これが囲いの堅さ！",
            },
            {
              type: "choose", question: "美濃囲いが強いのはどうして？",
              options: ["逃げ道があって、駒を打たれづらく、金銀が守り合っているから", "玉がまん中にいるから", "飛車が玉のそばにいるから"], answer: 0,
              explanation: "逃げ道あり・打ち込みの隙なし・金銀の守り合い！ 守りの基本は金銀3枚だよ。",
            },
          ],
        },
        {
          id: "v3-castle-variety",
          title: "いろいろな囲い",
          summary: "舟囲いと矢倉を組める",
          icon: "囲",
          steps: [
            castleBuildStep("funagakoi", {
              name: "舟囲い",
              speech: "居飛車の囲いも組もう！ まず3手で組める「舟囲い」。薄く見えるマスへ玉と金を動かしてね。",
              praise: "舟囲い、完成！ すぐ組めて、早く戦いたいときにぴったりの囲いだよ。",
            }),
            castleBuildStep("yagura", {
              name: "金矢倉", pieces: ["P", "B"],
              speech: "次は「矢倉囲い」。歩と角で道を開けながら組もう！ 長いけど最短11手だよ。",
              praise: "金矢倉、完成！ 金銀を玉の上に積んだ、頼もしい堅さだね。",
            }),
            {
              type: "choose", question: "上からの攻めに強いのはどっち？", options: ["矢倉囲い", "舟囲い"], answer: 0,
              explanation: "矢倉は玉の上に金銀を積むから上に強いよ！ 美濃囲いは横からの攻めに強いんだ。",
            },
            openingDexStep("yagura", {
              sfen: STANDARD_SFEN,
              speech: "囲いはほかにもいろいろあるよ。玉の周りの金銀の並びを見比べてみよう！",
              formations: [{ castleId: "mino" }, { castleId: "funagakoi" }, { castleId: "yagura" }, { castleId: "ibisha-anaguma" }],
            }),
          ],
        },
        {
          id: "v3-play-formation",
          title: "囲いを完成させて指そう",
          summary: "組んだ囲いで対局できる",
          steps: [
            { type: "explain", speech: "四間飛車と美濃囲いが組めたところからCPUと対局しよう！ 相手は舟囲いの居飛車だよ。" },
            {
              type: "play",
              speech: "条件はこっちでセットしておいたよ！ 準備ができたら「対局をはじめる」を押してね。",
              // 対局条件はレッスンで固定し、プレイヤーには変更させない。
              preset: {
                startType: "formation",
                playerStrategy: "shiken",
                playerCastle: "mino",
                opponentStrategy: "ibisha",
                opponentCastle: "funagakoi",
                // 20級程度(2026-10-23の50段階のLv。駒の動きを覚えた人が、囲いを組んでから戦える相手)。
                cpuLevel: 5,
                hintLimit: 3,
                undoLimit: 3,
              },
              comments: {
                win: "美濃囲いが堅いと、思い切って攻められたでしょ！",
                lose: "美濃囲いは横からの攻めに強いよ。囲いを崩さず戦ってみよう！",
                draw: "囲いが堅いと、なかなか負けないんだよ！",
              },
            },
          ],
        },
        bossLesson("v3-c1-boss", {
          title: "戦法と囲い",
          summary: "居飛車・振り飛車と囲いを見分けられる",
          chapterLabel: "戦法と囲い",
          steps: [
            { type: "choose", moves: ["7g7f", "3c3d", "2g2f", "8c8d", "2f2e"], marks: [["2h", "key"]], question: "この先手は居飛車と振り飛車のどっち？", options: ["居飛車", "振り飛車"], answer: 0, explanation: "飛車が2筋のまま！ 2筋の歩を伸ばす居飛車だね。" },
            castleBuildStep("mino", {
              skip: 1, name: "美濃囲い", hideTarget: true,
              speech: "美濃囲いを組もう！ 今度はガイドなしだよ。玉は2八、銀は3八、金は4九と5八だね。",
              praise: "見本なしで美濃囲いを組めたね！ すごい！",
            }),
            {
              type: "choose", sfen: FUNA_SFEN,
              question: "相手は舟囲い。同じ竜と金で、取られずに王手できるマスはある？",
              options: ["ない（どこに打っても取られる）", "ある"], answer: FUNA_HOLES ? 1 : 0,
              explanation: FUNA_HOLES
                ? `取られずに王手できるマスが${FUNA_HOLES}つあるよ。`
                : "舟囲いも打ち込みの隙ゼロ！ 居玉には▲5三竜の隙があったけど、囲うと消えるんだね。",
            },
            { type: "choose", question: "玉の守りの基本は？", options: ["金銀3枚", "飛車と角", "歩をたくさん"], answer: 0, explanation: "「玉の守りは金銀3枚」！ ぜひ覚えておこう。" },
            problemStep("gts-22d2d6dacae5", { speech: "【前の巻から】1手で詰ませよう！ 歩を成る手もあるよ。" }),
          ],
        }),
      ],
    },
    {
      id: "v3-c2",
      title: "攻めと受けを観戦しよう",
      lessons: [
        {
          id: "v3-watch-attack", side: true,
          title: "攻めと受けの対局を観戦しよう",
          summary: "銀の繰り出しと玉の早逃げ",
          steps: [
            { type: "explain", speech: "今度は攻めと受けに注目して観戦しよう！ 先手が強い人、後手が入門者だよ。" },
            watchReplay(G2, 18, 30, "駒組みが進んだ場面から見ていくよ。先手の銀の動きに注目してね！", {
              19: "▲3八飛。攻めたい3筋へ飛車を回したね。",
              20: "△5二飛。後手は飛車を真ん中の5筋へ、「中飛車」だよ。",
              21: "▲5七銀。銀が飛車の応援に出発！",
              23: "▲7八玉。攻める前に玉を安全な場所へ。大事なひと手間だね。",
              25: "▲3五歩。歩をぶつけて開戦！",
              27: "▲4六銀。銀を5七から4六へぐいっと前進！",
              29: "▲3五銀。飛車と銀が3筋に集結！ 飛車の前に銀を出して2枚で攻めるのがコツだよ。",
              30: "△5二金。後手は3筋への備えがないね。",
            }),
            watchQuestion(G2, 30, "ここで持ち駒の歩の手筋！ 3四に歩を打って3三の角の頭をたたこう！"),
            watchReplay(G2, 31, 44, "たたかれた角を後手はどう受けるかな？", {
              32: "△7一飛。飛車は動いたけど角がそのまま！ ここは△4二角と逃げるべきだったね。",
              33: "▲3三歩成。角をタダ取りしたうえに、と金まで誕生だよ！",
              35: "▲2四歩。次は2筋の歩で2三へ成り込むねらいだね。",
              37: "▲2三歩成。2枚目のと金！ 歩は敵陣に入ると一気に化けるよ。",
              39: "▲4六銀。4五の桂に銀で狙いをつけたね。",
              40: "△5四銀。桂を守ったけど、ここは△7二玉と玉を先に逃がす「玉の早逃げ」がよかったよ。",
              41: "▲4四角。盤の角を4四へ出て敵陣をにらんだよ！",
              43: "▲4五銀。桂をしっかりゲット！",
              44: "△9二香。ここでも△7二玉の早逃げが大事。攻められてる場所から玉を離そうね。",
            }),
            watchReplay(G2, 44, 66, "さあ、先手の大駒がどんどん敵陣に乗り込むよ！", {
              45: "▲3二飛成。飛車が敵陣に入って龍になったよ！",
              47: "▲1一角成。角も香を取って馬に！ 龍と馬がそろうと破壊力ばつぐんだよ。",
              49: "▲5五馬。馬を中央へ引いたよ！ 真ん中の馬は攻めにも守りにも効くんだ。",
              51: "▲1二龍。4二金に当たった龍を1二へ。敵陣の龍は横にも動けて強いよ！",
              53: "▲6五馬。馬で銀をゲット！",
              55: "▲8五桂打。持ち駒の桂馬も玉のそばに打って総攻撃だよ！",
              57: "▲3二と。と金が玉めがけて進んでいくね。",
              59: "▲4一と。と金で金を取ったよ！",
              61: "▲5一と。今度は飛車までゲット！ 後手玉の守りがほぼなくなったね。",
              63: "▲9二飛打。取った飛車を打って玉を上からにらんだよ。",
              65: "▲7二香打。香打ちの王手！",
              66: "△7二金。金で香を取ったけど、これで先手に詰みがあるよ！",
            }),
            watchFinish(G2, "最後の一手！ 9二の飛車で7二の金を取って詰ませよう！"),
            { type: "choose", question: "攻められてるときに大事なことは？", options: ["玉を早めに安全な場所へ逃がす", "攻められている場所に玉を近づける", "受けずに駒をたくさん動かす"], answer: 0, explanation: "「玉の早逃げ八手の得」！ 危なくなる前に逃がしておくと詰まされにくいよ。" },
          ],
        },
      ],
    },
    {
      id: "v3-c3",
      title: "攻めと守りのコツ",
      lessons: [
        {
          id: "v3-attack-pieces",
          title: "攻めは飛角銀桂",
          summary: "飛角銀桂で攻められる",
          steps: [
            { type: "explain", sfen: TESUJI["attack-pieces"].sfen, marks: TESUJI["attack-pieces"].marks, speech: "攻めの主役は飛車・角・銀・桂の4枚！ 金は玉の守りに残すのが基本だよ。" },
            {
              type: "find-move", sfen: "k8/9/6g2/6p2/5S3/9/9/9/6R1K b - 1", line: ["4e3d", "3c3d", "3i3d"], kiki: "both", refute: true,
              speech: "銀と飛車の2枚で3四の歩を攻めよう！ 飛車から行くと損するから、安い銀からいこうね。",
              praise: "歩＋1、銀−5、金＋6で合計＋2！ 銀と飛車の2枚攻めでばっちり駒得だよ！",
              proverb: "attack-pieces",
            },
            { type: "choose", question: "攻めに使わず守りに残すことが多い駒は？", options: ["飛車", "金", "桂"], answer: 1, explanation: "金は玉を守る大事な守り役だよ！" },
          ],
        },
        {
          id: "v3-defense",
          title: "王手を受けよう",
          summary: "王手を3つの方法で受けられる",
          steps: [
            { type: "explain", speech: "王手の防ぎ方は3つ！ ①逃げる ②取る ③間に駒を置く（合駒）。順番にやってみよう！" },
            {
              type: "find-move", sfen: "k3r4/9/9/9/9/9/9/9/4K4 b - 1", answers: ["5i4h", "5i6h", "5i4i", "5i6i"], escapeMap: "black",
              speech: "①逃げる！ 5一の飛車が王手だよ。赤い×には相手の利きがあるから、×のないマスへ逃げよう。",
              praise: "飛車の筋から外れたね！ ×のないマスなら安全だよ。",
            },
            {
              type: "find-move", sfen: "4k4/9/9/9/9/9/4p4/4g4/3SK4 b - 1", answers: ["6i5h"], escapeMap: "black",
              speech: "②取る！ 5八の金が王手だけど逃げ道は全部×。王手してる金を銀で取っちゃおう！",
              praise: "王手の駒を取れば一発解消！ いちばんスカッとする受けだね！",
            },
            { type: "explain", sfen: TESUJI["one-pawn"].sfen, marks: TESUJI["one-pawn"].marks, escapeMap: "black", speech: "③合駒！ 竜の王手で逃げるのも取るのも無理なときは、間に駒を打って防ごう。" },
            { ...tesujiFindStep("one-pawn", "持ち駒の歩を玉と竜の間に打ってみよう！", "歩1枚で竜の王手をストップ！ 安い駒で受ける「一歩千金」だよ！"), proverb: "one-pawn" },
          ],
        },
        {
          id: "v3-early-escape",
          title: "玉の早逃げ",
          summary: "危なくなる前に玉を逃がせる",
          steps: [
            { type: "explain", sfen: TESUJI["early-escape"].sfen, marks: TESUJI["early-escape"].marks, kiki: "white", speech: "「玉の早逃げ八手の得」。竜の利き（赤い数字）が近いね。王手される前に逃がしておこう！" },
            { ...tesujiFindStep("early-escape", "玉を2九へ逃がしてみよう！", "王手される前に竜から避難できたね！ 早逃げは何手分もの得になるよ。"), kiki: "white", proverb: "early-escape" },
          ],
        },
        {
          id: "v3-bottom-pawn",
          title: "金底の歩",
          summary: "金底の歩で竜の攻めを受けられる",
          steps: [
            { type: "explain", sfen: TESUJI["gold-bottom-pawn"].sfen, marks: TESUJI["gold-bottom-pawn"].marks, kiki: "white", speech: "竜が一段目から玉の下を狙って赤い数字がずらり。こういうときは「金底の歩」の出番だよ！" },
            { ...tesujiFindStep("gold-bottom-pawn", "金の真下の3九に歩を打って、竜の横利き（赤い数字）を止めよう！", "3九から先の赤い数字が消えた！ 竜の横利きがピタッと止まる「岩よりも堅し」だよ！"), kiki: "white", proverb: "gold-bottom-pawn" },
          ],
        },
        bossLesson("v3-c3-boss", {
          title: "攻めと守り",
          summary: "攻めの駒と、受けの手筋を使える",
          chapterLabel: "攻めと守りのコツ",
          steps: [
            { type: "choose", question: "攻めの主役になる駒は？", options: ["飛車・角・銀・桂", "金・玉・歩・香"], answer: 0, explanation: "「攻めは飛車角銀桂」！ 金は玉の守りに残そうね。" },
            tesujiFindStep("one-pawn", "竜の王手！ 持ち駒で合駒しよう。", "合駒で竜の王手を止めたね！"),
            tesujiFindStep("gold-bottom-pawn", "竜が一段目から狙ってるよ。受けの手筋で止めよう！", "金底の歩、しっかり覚えてたね！"),
            tesujiFindStep("early-escape", "竜が迫ってるよ。王手される前に玉を安全な場所へ！", "早逃げ、ナイス判断！"),
            problemStep("escape-twice", { speech: "【前の巻から】金で王手！ 相手の持ち駒は金2枚。詰まないよう逃げよう！" }),
            problemStep("gts-36ca70155b6c", { speech: "【前の巻から】3手で詰ませよう！" }),
          ],
        }),
      ],
    },
  ],
};

// ===== 第4巻 =====

/**
 * 定跡の練習の台詞。定跡図鑑の「目的」（〜すること！）は見出し向けの文なので、
 * 教室では形ができたあとに次にやることを話しかける文を使う。
 */
const DRILL_TEXTS = {
  shiken: {
    name: "四間飛車",
    summary: "美濃囲いで受けて、さばいて反撃",
    next: "美濃囲いで固めて、飛車角をさばいて反撃しよう！",
  },
  sangen: {
    name: "三間飛車",
    summary: "相手の急戦をさばいて反撃",
    next: "美濃囲いに玉を入れて、急戦に備えよう！",
  },
  nakabisha: {
    name: "中飛車",
    summary: "5筋から中央を突破",
    next: "5筋に攻め駒を集めて、真ん中をぶち破ろう！",
  },
  mukai: {
    name: "向かい飛車",
    summary: "相手の飛車先交換をむかえうつ",
    next: "歩交換に来たら、向かい合う飛車で逆襲しよう！",
  },
  bougin: {
    name: "棒銀",
    summary: "銀をまっすぐ出して2筋を突破",
    next: "銀をぐんぐん進めて2筋を破り、飛車を成ろう！",
  },
  "hayaguri-gin": {
    name: "早繰り銀",
    summary: "相手が囲う前に仕掛ける",
    next: "相手が囲う前に、銀と歩で一気に仕掛けよう！",
  },
  "koshikake-gin": {
    name: "腰掛け銀",
    summary: "銀・桂・飛車で厚く攻める",
    next: "桂馬も跳ねて、銀・桂・飛車で厚く攻めよう！",
  },
  "yagura-strategy": {
    name: "矢倉",
    summary: "堅く囲ってから攻める",
    next: "矢倉をしっかり組んで、万全にしてから攻めよう！",
  },
};

/** 定跡図鑑の手順(相手の応手は省いた盤面)。 */
function drillReplay(strategyId) {
  const definition = OPENING_STRATEGIES.find((strategy) => strategy.id === strategyId);
  return buildOpeningDexSteps(definition, {
    initialSfen: STANDARD_SFEN,
    routines: OPENING_GUIDE_ROUTINES,
    formatLabel: (usi, beforeSfen) => formatHintMove(usi, beforeSfen),
  });
}

/** 定跡の練習で組んだ形を見せて、どの戦法かを当てる(腕だめし)。選択肢は短い呼び名(DRILL_TEXTSのname)。 */
function drillIdentifyStep(strategyId, options) {
  const { name, summary } = DRILL_TEXTS[strategyId];
  return {
    type: "choose",
    sfen: drillReplay(strategyId).at(-1).sfen,
    question: "この形の戦法はどれかな？",
    options,
    answer: options.indexOf(name),
    explanation: `${name}だよ！ ねらいは「${summary}」だね。`,
  };
}

/** 定跡図鑑の手順をなぞる練習。相手の応手は定跡図鑑と同じく省いた盤面で進める。 */
/**
 * @param {string} id
 * @param {string} strategyId
 * @param {{ proverb?: string }} [options] proverbは、手順の最後の手に付ける格言札(手筋図鑑のID)
 */
function openingDrillLesson(id, strategyId, { proverb = "" } = {}) {
  const definition = OPENING_STRATEGIES.find((strategy) => strategy.id === strategyId);
  const explanation = openingExplanation(strategyId);
  const replay = drillReplay(strategyId);
  const steps = [{ type: "explain", sfen: STANDARD_SFEN, speech: `「${definition.label}」を指してみよう！ ${explanation?.overview ?? ""}` }];
  for (let index = 1; index < replay.length; index += 1) {
    const step = replay[index];
    if (step.label.startsWith("相手：")) {
      steps.push({ type: "explain", sfen: step.sfen, speech: `相手は${step.label.replace("相手：", "")}だね。` });
    } else {
      steps.push({
        type: "find-move",
        sfen: replay[index - 1].sfen,
        answers: [step.lastMove],
        speech: `次は「${step.label}」を指してみよう！`,
        praise: `${step.label}、定跡どおり！`,
      });
    }
  }
  if (proverb) {
    const last = steps.findLastIndex(({ type }) => type === "find-move");
    steps[last] = { ...steps[last], proverb };
  }
  // 形ができたら、先手の利きの地図で、駒がどこまで働くようになったかを見せる。
  steps.push({ type: "explain", sfen: replay.at(-1).sfen, kiki: "black", speech: `${definition.label}の形が完成！ 青い数字があなたの利きだよ。${DRILL_TEXTS[strategyId].next}` });
  steps.push(openingDexStep(strategyId, {
    sfen: replay.at(-1).sfen,
    speech: "小さな盤で、手順をもう一回おさらいしよう！",
    formations: [{ strategyId }],
    replay: true,
  }));
  return { id, title: definition.label, summary: DRILL_TEXTS[strategyId].summary, steps };
}

const VOLUME_4 = {
  id: "v4",
  title: "戦法マスターへの道",
  description: "いろんな戦法の手順を、指しながら覚えよう！",
  chapters: [
    {
      id: "v4-c1",
      title: "振り飛車にチャレンジ",
      lessons: [
        openingDrillLesson("v4-shiken", "shiken"),
        openingDrillLesson("v4-sangen", "sangen"),
        openingDrillLesson("v4-nakabisha", "nakabisha"),
        openingDrillLesson("v4-mukai", "mukai"),
        bossLesson("v4-c1-boss", {
          title: "振り飛車",
          summary: "振り飛車の4つの戦法を見分けられる",
          chapterLabel: "振り飛車",
          steps: [
            drillIdentifyStep("shiken", ["四間飛車", "三間飛車", "中飛車"]),
            drillIdentifyStep("nakabisha", ["向かい飛車", "中飛車", "四間飛車"]),
            drillIdentifyStep("mukai", ["三間飛車", "中飛車", "向かい飛車"]),
            drillIdentifyStep("sangen", ["三間飛車", "四間飛車", "向かい飛車"]),
            { type: "choose", sfen: TESUJI["three-guards"].sfen, marks: TESUJI["three-guards"].marks, question: "【前の巻から】振り飛車で定番のこの囲いは？", options: ["舟囲い", "美濃囲い", "矢倉囲い"], answer: 1, explanation: "美濃囲い！ 横からの攻めに強い囲いだよ。" },
          ],
        }),
      ],
    },
    {
      id: "v4-c2",
      title: "居飛車にチャレンジ",
      lessons: [
        openingDrillLesson("v4-bougin", "bougin", { proverb: "silver-attacks-gold-defends" }),
        openingDrillLesson("v4-hayaguri", "hayaguri-gin"),
        openingDrillLesson("v4-koshikake", "koshikake-gin"),
        openingDrillLesson("v4-yagura", "yagura-strategy"),
        bossLesson("v4-c2-boss", {
          title: "居飛車",
          summary: "居飛車の4つの戦法を見分けられる",
          chapterLabel: "居飛車",
          steps: [
            drillIdentifyStep("bougin", ["棒銀", "腰掛け銀", "矢倉"]),
            drillIdentifyStep("koshikake-gin", ["早繰り銀", "腰掛け銀", "棒銀"]),
            drillIdentifyStep("hayaguri-gin", ["早繰り銀", "棒銀", "矢倉"]),
            drillIdentifyStep("yagura-strategy", ["腰掛け銀", "早繰り銀", "矢倉"]),
            problemStep("gts-13acdd343c7a", { speech: "【前の巻から】3手詰め！ 持ち駒の香をどこに打つかな？" }),
          ],
        }),
      ],
    },
  ],
};

// ===== 第5巻 =====

/** 手筋図鑑の格言を、実際に指して確かめる。 */
function proverbLesson(id, title, entryIds) {
  const steps = entryIds.flatMap((entryId) => {
    const entry = TESUJI[entryId];
    return [
      { type: "explain", sfen: entry.sfen, moves: entry.moves, marks: entry.marks, speech: `「${entry.label}」って格言があるよ！ ${entry.overview}` },
      { type: "find-move", sfen: entry.sfen, moves: entry.moves, answers: entry.arrows, marks: entry.marks, speech: `この局面で「${entry.label}」のとおり指してみよう！`, praise: `「${entry.label}」どおり！` },
      { type: "explain", sfen: entry.sfen, moves: entry.moves, marks: entry.marks, arrows: entry.arrows, speech: entry.rows[0][1] },
    ];
  });
  return { id, title, summary: entryIds.map((entryId) => TESUJI[entryId].label).join("・"), steps };
}

/** 格言の課題を1問だけ出す(腕だめし)。どの格言かは伏せて、局面から考えさせる。 */
function proverbFindStep(entryId) {
  const entry = TESUJI[entryId];
  return {
    type: "find-move", sfen: entry.sfen, moves: entry.moves, answers: entry.arrows, marks: entry.marks,
    speech: "ここで一番いい手を指そう！ 格言を思い出してみてね。",
    praise: `「${entry.label}」の手だよ！`,
  };
}

// ===== 第5巻 序盤・中盤・終盤の作戦 =====
/**
 * 角換わりの角打ちの隙。▲2八飛と▲4八金が、△3九角の両取りにかかる形(3七の桂が跳ねて、3九が空いている)。
 * 飛車を2九へ引く「4八金・2九飛型」などで隙を消す。
 */
const KAKUGAWARI_GAP_SFEN = "ln1gk2nl/1r1s1gs2/p1pppp1pp/1p4p2/9/2P3PP1/PPSPPPN1P/2K2GSR1/LN1G4L b Bb 1";
/** 手筋に相手をさそう。5三に歩を打って金を呼び、桂の両取りのマスへ。4三の銀が飛車の横の利きをふさぐ。 */
const LURE_FORK_SFEN = "k8/4g4/5sr2/9/9/9/9/8L/7GK b PN 1";
/** 飛車は十字に使え。打った飛車で金と銀の両取り。 */
const ROOK_CROSS_SFEN = "k8/4g4/9/9/7s1/9/9/8L/7GK b R 1";
/** 四間飛車＋美濃囲いと、居飛車＋舟囲い。おたがいに囲いが組めて、すぐにすることがない局面。 */
const IDLE_SFEN = "lns3snl/1r2ggkb1/p1ppppppp/9/1p7/2PP5/PP2PPPPP/1B1RG1SK1/LNS2G1NL b - 1";
/** 詰めろ。2四の歩を2三へ成れば、次に2二金(頭金)で詰む。 */
const THREAT_SFEN = "7kl/9/6p1p/7P1/9/9/9/9/K8 b G 1";
/** 受け。相手は金を持っていて、次に8八金(頭金)で詰む。 */
const DEFEND_SFEN = "4k4/9/9/9/9/9/1p7/9/LK1G5 b g 1";
/** 自玉は詰めろ(次に9八金で詰む)。でも、王手を続ける3手詰めで先に勝てる。 */
const RACE_SFEN = "7gk/9/7BP/9/9/9/p8/9/K8 b Gg 1";

const VOLUME_5 = {
  id: "v5",
  title: "形勢を読んで、格言を生かそう",
  description: "形勢の見方と格言の使いどころ、しっかり身につけよう！",
  chapters: [
    {
      id: "v5-c1",
      title: "形勢を読んでみよう",
      lessons: [
        {
          id: "v5-judgement",
          title: "形勢の3つのものさし",
          summary: "どちらが有利か、3つのものさしで比べられる",
          steps: [
            { type: "explain", moves: JUDGE_MOVES, speech: "どっちが有利かを「形勢」って言うよ。①駒の損得 ②玉の堅さ ③駒の働き の3つで見てみよう！" },
            {
              type: "explain", moves: JUDGE_MOVES, material: true,
              speech: `①駒の損得。盤と持ち駒を合計すると先手${JUDGE_MATERIAL.black}点、後手${JUDGE_MATERIAL.white}点。先手が${JUDGE_MATERIAL.black - JUDGE_MATERIAL.white}点の駒得だよ！`,
            },
            {
              type: "explain", moves: JUDGE_MOVES, escapeMap: "both",
              speech: "②玉の堅さ。後手玉の逃げ道（緑のマス）は1つだけ、先手玉は安全！ 逃げ道が少ないほど危ないよ。",
            },
            {
              type: "explain", moves: JUDGE_MOVES, kiki: "both", control: true,
              speech: `③駒の働き。竜・馬・飛車が敵陣に利いて、利くマスも先手${JUDGE_CONTROL.black}対後手${JUDGE_CONTROL.white}！ よく働く駒ほど強いよ。`,
            },
            { type: "choose", moves: JUDGE_MOVES, question: "3つのものさしで見ると、有利なのは？", options: ["先手", "後手", "互角"], answer: 0, explanation: "駒得・玉の安全・駒の働きの3つ全部が先手リード！ 先手有利だよ！" },
            { type: "choose", question: "形勢の3つのものさしに入らないのは？", options: ["駒の損得", "玉の堅さ", "指した手の数"], answer: 2, explanation: "手の数じゃなく、駒の損得・玉の堅さ・駒の働きで見るよ！" },
          ],
        },
        {
          id: "v5-evaluation", side: true,
          title: "評価値ってなに？",
          summary: "AIの形勢判断を読む",
          steps: [
            { type: "explain", sfen: STANDARD_SFEN, graph: G2_GRAPH, speech: "将棋AIは形勢を「評価値」で表すよ！ プラスが先手有利、マイナスが後手有利だよ。" },
            { type: "explain", sfen: STANDARD_SFEN, graph: G2_GRAPH, speech: "下のグラフが第3巻の対局の評価値だよ。横が手数、縦が評価値。最初は+70でほぼ互角だね！" },
            watchReplay(G2, 28, 33, "28手目は+772で先手ちょっと有利。「次の手」でグラフの動きを見てみよう！", {
              29: "▲3五銀。評価値は+801でほぼ横ばい。おたがい悪手がなければグラフは静かなんだ。",
              30: "△5二金。一気に+2055へジャンプ！ 3筋を受けなかったここが後手のミスだったね。",
              31: "▲3四歩打。角の頭をたたく手筋！ 評価値は+2156で先手がリードをキープだよ。",
              32: "△7一飛。+4191まで急上昇！ 角を逃げなかったぶん大きく傾いたね。",
              33: "▲3三歩成。角を取ってと金も誕生！ このままグラフは先手へ伸びていくよ。",
            }, G2_GRAPH),
            { type: "explain", moves: G2, graph: G2_GRAPH, speech: "最後まで見るとこう！ 30手目と32手目でドーンと動いたね。大きく跳ねた所が勝負の分かれ目だよ！" },
            { type: "explain", moves: G2, graph: G2_GRAPH, speech: "自分の対局も「棋譜解析」でこのグラフが見られるよ。大きく動いた手を見直すとぐんぐん強くなるよ！" },
            { type: "choose", question: "評価値がプラスのときは？", options: ["先手が有利", "後手が有利", "引き分け"], answer: 0, explanation: "プラスなら先手、マイナスなら後手が有利だよ！" },
            { type: "choose", question: "グラフが大きく動いたところは？", options: ["勝負の分かれ目", "何も起きていない", "対局が終わった"], answer: 0, explanation: "大きく動いたのは、どちらかがミスした手！ そこを振り返ろうね。" },
          ],
        },
        bossLesson("v5-c1-boss", {
          title: "形勢判断",
          summary: "形勢の3つのものさしを使える",
          chapterLabel: "形勢の読み方",
          steps: [
            { type: "choose", sfen: TESUJI["dragon-enemy-horse-home"].sfen, marks: TESUJI["dragon-enemy-horse-home"].marks, question: "敵陣の竜と自陣の馬は、3つのものさしのどれ？", options: ["駒の損得", "玉の堅さ", "駒の働き"], answer: 2, explanation: "よく利く場所にいる駒は強い！ 「駒の働き」だね。" },
            { type: "choose", question: "玉に金銀がついて逃げ道もある。ものさしのどれ？", options: ["玉の堅さ", "駒の損得", "駒の働き"], answer: 0, explanation: "金銀と逃げ道で守る「玉の堅さ」！ 見くらべで見た「逃げ道」と「ひも」だよ。" },
            { type: "choose", question: "飛車（10点）と金（6点）を交換したら？", options: ["飛車を渡したほうが駒損", "飛車を渡したほうが駒得", "同じ"], answer: 0, explanation: "10点渡して6点もらうから、4点の駒損になるね。" },
            problemStep("where-to-drop-bishop", { speech: "【前の巻から】角をどこに打つ？ 3手で詰ませよう！" }),
          ],
        }),
      ],
    },
    {
      id: "v5-plan",
      title: "序盤・中盤・終盤の作戦",
      lessons: [
        {
          id: "v5-opening-plan",
          title: "序盤は形を作ろう",
          summary: "定跡で、相手に合う形を組む",
          steps: [
            { type: "explain", sfen: STANDARD_SFEN, speech: "一局は序盤・中盤・終盤に分けて考えよう！ 序盤は定跡で相手に合う形を組む時間だよ。" },
            {
              type: "find-move", sfen: STANDARD_SFEN, answers: ["7g7f", "2g2f"],
              speech: "定跡の第一歩！ 角道を開ける歩か、飛車先の歩を突いてみよう！",
              praise: "定跡の第一歩！ 序盤は決まった形を順に組んでいくよ。",
            },
            { type: "choose", question: "相手が振り飛車。居飛車のあなたは玉をどっちへ？", options: ["左（7筋・8筋のほう）", "右（2筋・3筋のほう）"], answer: 0, explanation: "玉は飛車から離して囲うのが基本！ 居飛車なら左に囲うよ。" },
            { type: "choose", question: "相手の振り飛車に居飛車で組む囲いは？", options: ["舟囲い・居飛車穴熊", "美濃囲い・振り飛車穴熊", "どれでも同じ"], answer: 0, explanation: "舟囲いや居飛車穴熊が振り飛車対策の居飛車囲い！ 作戦カードの◎・○も同じ相性だよ。" },
            {
              type: "explain", sfen: KAKUGAWARI_GAP_SFEN, marks: [["2h", "target"], ["4h", "target"], ["3i", "key"]],
              speech: "角換わりは持ち駒の角に要注意！ 3九（緑のマス）に打たれると飛車と金（赤いマス）の両取りだよ！",
            },
            {
              type: "find-move", sfen: KAKUGAWARI_GAP_SFEN, answers: ["2h2i"], guardDrop: "B",
              speech: "角を打たれても両取りにならない形にしよう！ 飛車か金を動かしてみて。",
              praise: "角打ちの隙ゼロ！ 角換わりの「4八金・2九飛型」もこの隙を消す形だよ。毎手チェックしようね！",
            },
            { type: "choose", question: "角換わりで毎手チェックしたいことは？", options: ["自陣に角を打ち込まれる隙がないか", "端歩を突いたか", "駒をたくさん動かしたか"], answer: 0, explanation: "角を持ち合ってる間は両取りの隙が危険！ 打ち込まれないか毎回見ようね。" },
          ],
        },
        {
          id: "v5-middle-plan",
          title: "中盤は駒得をねらおう",
          summary: "手筋で駒得し、駒を成る",
          steps: [
            { type: "explain", speech: "中盤の主役は駒得と成り駒！ 両取りみたいな「手筋」で相手の駒をどんどん狙おう！" },
            {
              type: "find-move", sfen: ROOK_CROSS_SFEN, answers: ["R*5e"], untilGain: 5, refute: true,
              speech: "飛車を打って金と銀の両取り！ 相手が1枚逃げたらもう1枚取って駒得しよう！",
              praise: "十字飛車の両取りから銀ゲット！ これが手筋で駒得する王道だね。",
            },
            {
              type: "explain", sfen: LURE_FORK_SFEN, marks: [["5b", "target"], ["3c", "target"], ["5c", "key"]],
              speech: "手筋が刺さる形へ相手を誘うのも作戦！ 5三（緑のマス）に歩を捨てて金を呼ぼう。",
            },
            {
              type: "find-move", sfen: LURE_FORK_SFEN, answers: ["P*5c"], plan: [["N*4e"]], untilGain: 5, refute: true,
              speech: "5三に歩を打って金を誘い出そう！ 金が取ったら桂馬の両取りが刺さるよ！",
              praise: "歩1枚で金を両取りマスへおびき寄せた！ 差し引きしっかり駒得だね！",
            },
            {
              type: "find-move", sfen: "4k4/3g5/9/9/9/9/9/7R1/K8 b - 1", answers: ["2h2c+", "2h2b+", "2h2a+"], refute: true,
              speech: "駒を成るのも中盤の大仕事！ 飛車を敵陣（上の3段）に入れて竜に成ろう！",
              praise: "竜が誕生！ 飛車に斜め1マスが加わって超強力、駒得と同じくらい大きいよ！",
            },
            {
              type: "find-move", sfen: IDLE_SFEN, answers: ["1g1f", "9g9f"],
              speech: "おたがい囲えてすぐ動く手がないね。形をくずさない端歩を突いて相手の出方を待とう！",
              praise: "「手のない時は端歩を突け」！ 端歩や玉の調整で形を保って待つのも立派な作戦だよ。",
            },
            { type: "choose", question: "中盤で攻めも受けも手がないときは？", options: ["端歩を突いたり玉を寄せたりして、形を悪くしないで待つ", "囲いの金を前に出して攻める", "飛車を相手の歩の前に出す"], answer: 0, explanation: "無理に動くと隙ができちゃうよ。形をくずさず待つのも大事な作戦だね！" },
          ],
        },
        {
          id: "v5-endgame-plan",
          title: "終盤は玉を追いつめよう",
          summary: "囲いを崩し、詰めろと受けで勝ちきる",
          steps: [
            { type: "explain", speech: "終盤は玉の逃げ道をふさいで敵陣を制圧！ まず囲いの金銀をはがすのがカギだよ。" },
            tesujiFindStep("tapping-pawn", "金の頭に歩を打って、囲いの金をつり上げよう！", "叩きの歩！ 取れば玉から離れるし、取らなければ歩で金を取れる。囲い崩しの定番だよ！"),
            {
              type: "explain", sfen: THREAT_SFEN, escapeMap: "white",
              speech: "「詰めろ」は次で詰むぞという脅し！ 王手じゃなくても相手は受けるしかないよ。",
            },
            {
              type: "find-move", sfen: THREAT_SFEN, answers: ["2d2c+"], threat: "mate",
              speech: "王手はしないで詰めろをかけよう！ 次で持ち駒の金を打てば詰む形を作ってみて。",
              praise: "詰めろ！ 次は2二金でと金に守られた頭金の詰み。相手は受けるしかないよ！",
            },
            {
              type: "find-move", sfen: DEFEND_SFEN, answers: ["6i7h"], defend: "mate", escapeMap: "black",
              speech: "今度はあなたの玉がピンチ！ 相手は金を持ってて、次は8八金で詰み。しっかり受けよう！",
              praise: "ナイス受け！ 攻めるだけじゃなく自玉を詰ませないのも終盤の腕の見せ所だよ。",
            },
            { type: "explain", speech: "王手すれば相手は絶対受けるしかないよ。だから詰将棋は王手の連続、反撃されないんだ！" },
            {
              type: "explain", sfen: RACE_SFEN, escapeMap: "black",
              speech: "自分の玉は次に9八金で詰む詰めろ！ でも今はこちらの番。連続王手で先に詰ませれば勝ちだよ！",
            },
            {
              type: "mate", sfen: RACE_SFEN, solution: ["G*1b", "2a1b", "1c1b+"],
              speech: "連続王手で3手詰め！ 手番を渡さずに、自玉が詰む前に勝ちきろう！",
              praise: "連続王手で詰み！ 自玉が詰めろでも、先に詰ませたほうが勝ちなんだよ！",
            },
            { type: "choose", question: "次に自玉が詰む形でも勝てるのはいつ？", options: ["王手を続けて、先に相手を詰ませたとき", "駒得しているとき", "端歩を突いたとき"], answer: 0, explanation: "王手を続ければ相手は反撃できないよ！ 先に詰ませきれば勝ちだね。" },
          ],
        },
        bossLesson("v5-plan-boss", {
          title: "序盤・中盤・終盤",
          summary: "序盤・中盤・終盤で、やることを選べる",
          chapterLabel: "序盤・中盤・終盤の作戦",
          steps: [
            { type: "choose", question: "序盤でいちばん大事なのは？", options: ["定跡どおりに、相手に合う形を組む", "すぐに王手をかける", "駒をたくさん取る"], answer: 0, explanation: "序盤は形づくり！ 相手に合う戦法と囲いを組もうね。" },
            {
              type: "find-move", sfen: "k8/9/3g1r3/9/4PS3/9/9/8L/7GK b - 1", answers: ["4e5d"], untilGain: 1, refute: true,
              speech: "【中盤】銀で両取りをかけて駒得まで指そう！",
              praise: "金銀交換で駒得！ 手筋でリードするのが中盤の作戦だよ。",
            },
            {
              type: "find-move", sfen: "lk7/9/p1p6/1P7/9/9/9/9/8K b G 1", answers: ["8d8c+"], threat: "mate",
              speech: "【終盤】王手しないで相手に詰めろをかけよう！",
              praise: "詰めろ！ 次は8二金で頭金の詰みだね！",
            },
            {
              type: "find-move", sfen: "4k4/9/9/9/9/9/7p1/9/5G1KL b g 1", answers: ["4i3h"], defend: "mate",
              speech: "【終盤】相手は金を持ってて、次は2八金で詰み。自玉を受けよう！",
              praise: "ばっちり受けたね！ 自玉の安全を確かめてから攻めよう。",
            },
            problemStep("take-knight-and-drop", { speech: "【前の巻から】連続王手で3手詰めを決めよう！" }),
          ],
        }),
      ],
    },
    {
      id: "v5-c2",
      title: "格言で強くなろう",
      lessons: [
        proverbLesson("v5-pawn-proverbs", "歩の格言にチャレンジ", ["edge-king-edge-pawn", "rook-pawn-exchange", "dangling-pawn", "focal-pawn"]),
        proverbLesson("v5-minor-proverbs", "駒の格言にチャレンジ", ["knight-fork", "knight-check", "silver-without-promotion"]),
        proverbLesson("v5-major-proverbs", "大駒の格言にチャレンジ", ["rook-cross-fork", "drop-major-far", "one-gap-dragon"]),
        bossLesson("v5-c2-boss", {
          title: "卒業試験",
          summary: "格言と詰みの力で、実戦の手が見つけられる",
          chapterLabel: "教室の全部",
          steps: [
            proverbFindStep("rook-cross-fork"),
            proverbFindStep("knight-check"),
            proverbFindStep("focal-pawn"),
            problemStep("gts-41d725db95c6", { speech: "3手で詰ませよう！ いよいよ最後の試験だよ！" }),
            problemStep("two-rooks"),
            {
              type: "capture", sfen: "9/1p7/1s7/3p5/9/9/6p2/9/8B b - 1", from: "1i", par: 4,
              speech: "【第1巻から】駒取りゲーム！ 角だけで全部取ろう。敵陣で馬になると縦横にも動けるよ！",
              praise: "角の斜めと馬の縦横、完璧に使いこなせたね！",
            },
          ],
        }),
      ],
    },
  ],
};

export const TUTORIAL_TITLE = "やこび姫の将棋教室";
export const TUTORIAL_VOLUMES = Object.freeze([VOLUME_1, VOLUME_2, VOLUME_3, VOLUME_4, VOLUME_5]);

/** 教室全体を通した順番のレッスン一覧。解放の判定に使う。 */
export const TUTORIAL_LESSONS = Object.freeze(TUTORIAL_VOLUMES.flatMap((volume, volumeIndex) => (
  volume.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({
    ...lesson,
    volumeId: volume.id,
    volumeNumber: volumeIndex + 1,
    chapterId: chapter.id,
  })))
)));

// ===== すぐ使えるコツ(21-5) =====
/**
 * 「すぐ使えるコツ」のコース。1枚1〜2分で、明日の対局でそのまま使える将棋の常識を覚える。
 * どのカードからでも遊べる(free)。じっくり基礎の解放・称号・強くなる道・札には数えない(TUTORIAL_LESSONSに入れない)。
 * 局面は自作し(捨て駒の詰みだけ問題集の問題)、正誤は今の教室と同じ判定で決める。
 */
/** 相掛かりの出だし(▲2六歩△8四歩▲2五歩△8五歩▲7八金△3二金)。飛車先の歩を交換する前。 */
const TIP_ROOK_PAWN_SFEN = sfenAfter(STANDARD_SFEN, ["2g2f", "8c8d", "2f2e", "8d8e", "6i7h", "4a3b"]);
/** 相手が飛車先の歩を8五まで伸ばした局面(▲7六歩△8四歩▲6八銀△8五歩)。7七銀・7八金で受ける。 */
const TIP_VS_IBISHA_SFEN = sfenAfter(STANDARD_SFEN, ["7g7f", "8c8d", "7i6h", "8d8e"]);
/** 角道を開け合って、6筋の歩を突いた局面(▲7六歩△3四歩▲6六歩△8四歩)。飛車を6八へ振る。 */
const TIP_SHIKEN_SFEN = sfenAfter(STANDARD_SFEN, ["7g7f", "3c3d", "6g6f", "8c8d"]);
/** 前のマスにはそれぞれ相手の利きと味方の利きがある局面。飛車が後ろから5五を守っている。 */
const TIP_SUPPORTED_SFEN = "3rk4/8b/4p4/9/9/4S4/3G5/4R4/4K4 b - 1";
/** 2四の銀がタダで取れる局面(だれにも守られていない)。 */
const TIP_FREE_PIECE_SFEN = "4k4/5g3/9/7s1/9/9/9/7R1/4K4 b - 1";
/** 桂を打つと、飛車と金の両取りになる局面。 */
const TIP_FORK_SFEN = "4k4/9/3r1g3/9/9/9/9/9/4K4 b N 1";
/**
 * 金を打つと、斜め前の飛車と横の角の両取りになる局面(▲5四金打だけが答え)。
 * 飛車は斜めに、角は縦横に動けないので、どちらも金を取れない。
 */
const TIP_GOLD_FORK_SFEN = "8k/9/5r3/3b5/9/9/9/9/4K4 b G 1";
/** 2筋に歩がなく、2四に歩を垂らすと、次に2三でと金を作れる局面。 */
const TIP_PAWN_HAND_SFEN = "9/1k7/ppp6/9/9/9/9/9/4K4 b P 1";
/** 玉の頭に金を打つ1手詰め(歩が金を守る)。はじめる場所を決める1問とは別の局面。 */
const TIP_HEAD_GOLD_SFEN = "6k2/9/6P2/9/9/9/9/9/4K4 b G 1";
/**
 * 玉は下段に落とせ(▲2四金△2二玉▲2三金の3手詰め)。2四から打つと玉は奥へ下がるしかない。
 * 横や上から王手すると、玉は広いほうへ逃げる(詰み探索で、詰む1手目は▲2四金だけ)。
 */
const TIP_BOTTOM_SFEN = "6gsl/6p2/7k1/9/7P1/9/9/9/4K4 b 2G 1";
/** 四間飛車と美濃囲いの完成形(作戦カードと同じ手順)。 */
const TIP_SHIKEN_MINO_SFEN = sfenAfter(STANDARD_SFEN, ["7g7f", "6g6f", ...OPENING_CASTLES.find(({ id }) => id === "mino").blackMoves], { blackOnly: true });
/** エルモ囲いの完成形。 */
const TIP_ELMO_SFEN = sfenAfter(STANDARD_SFEN, OPENING_CASTLES.find(({ id }) => id === "elmo").blackMoves, { blackOnly: true });
/** 前に進める手のうち、取られて損をしない行き先(コツ「味方の利きがあるマスに進めよう」の答え)。テストで答えと外れの両方があることを確かめる。 */
const TIP_SUPPORTED_ANSWERS = ["5f5e"];

const TIPS_VOLUME = {
  id: "tips",
  title: "すぐ使えるコツ",
  description: "明日の対局でそのまま使える将棋の常識だよ！",
  chapters: [
    {
      id: "tips-opening",
      title: "序盤のコツ",
      lessons: [
        {
          id: "tip-rook-pawn",
          title: "飛車先の歩はどんどん伸ばそう",
          summary: "飛車先の歩を交換できる",
          icon: "飛",
          free: true,
          steps: [
            { type: "explain", sfen: STANDARD_SFEN, arrows: ["2g2f"], marks: [["2h", "key"]], speech: "居飛車なら飛車の前の歩をどんどん伸ばそう！ 進めるほど飛車の道が開くよ。" },
            {
              type: "find-move", sfen: TIP_ROOK_PAWN_SFEN, line: ["2e2d", "2c2d", "2h2d"], material: true,
              speech: "2四へ歩を突いて、取られたら飛車で取り返そう！ 飛車先の歩交換だよ。",
              praise: "飛車先の歩交換！ 歩が1枚手に入って飛車も前へ出られたよ。",
            },
            {
              type: "choose", question: "飛車先の歩を交換するといいことは？",
              options: ["歩が1枚手に入り、飛車が前に出られる", "飛車がタダで取られる"], answer: 0,
              explanation: "持ち駒の歩が増えて、飛車もぐっと働きやすくなるよ！",
            },
          ],
        },
        {
          id: "tip-castle-first",
          title: "戦う前に、玉を囲おう",
          summary: "居玉のまま戦わない",
          icon: "囲",
          free: true,
          steps: [
            castleBuildStep("funagakoi", {
              name: "舟囲い",
              speech: "戦う前にまず玉を囲おう！ いちばん速い「舟囲い」を3手で組んでみて！",
              praise: "舟囲い、完成！ たった3手でも居玉とは安心感がぜんぜん違うよ。",
            }),
            castleCompareStep("escape", [{ label: "居玉", sfen: IGYOKU_SFEN }, { label: "舟囲い", sfen: FUNA_SFEN }], {
              intro: "居玉と舟囲いを比べてみよう！",
            }),
          ],
        },
        {
          id: "tip-vs-ibisha",
          title: "相手が居飛車なら、7七銀と7八金",
          summary: "飛車先の歩を受けられる",
          icon: "銀",
          free: true,
          steps: [
            {
              type: "build", name: "7七銀・7八金の形", sfen: withBlackToMove(TIP_VS_IBISHA_SFEN),
              targets: [["7g", "S"], ["7h", "G"]], moves: ["6h7g", "6i7h"], par: 2, pieces: [],
              speech: "相手は居飛車で歩が8五まで来たよ。銀を7七、金を7八へ上げて受けよう！",
              praise: "7七銀・7八金の形が完成！ 矢倉の入り口にもなる堅い形だよ。",
            },
            {
              type: "explain", sfen: sfenAfter(withBlackToMove(TIP_VS_IBISHA_SFEN), ["6h7g", "6i7h"], { blackOnly: true }), kiki: "black", marks: [["8f", "key"]],
              speech: "8六に歩を突かれても銀・角・歩が見張ってるよ（青い数字）。飛車先を破らせないね！",
            },
            {
              type: "choose", question: "相手の居飛車が飛車先の歩を伸ばしてきたら？",
              options: ["7七銀と7八金の形で受ける", "8筋をあけたままにする"], answer: 0,
              explanation: "銀と金で8筋の前を固めれば、相手の飛車先をぴたりと止められるよ！",
            },
          ],
        },
        {
          id: "tip-vs-furibisha",
          title: "相手が振り飛車なら、エルモ囲い",
          summary: "エルモ囲いを組める",
          icon: "エ",
          free: true,
          steps: [
            castleBuildStep("elmo", {
              name: "エルモ囲い",
              speech: "相手が振り飛車なら「エルモ囲い」！ 5手で組める速くて堅い囲いだよ、やってみよう！",
              praise: "エルモ囲い、完成！",
            }),
            {
              type: "explain", sfen: TIP_ELMO_SFEN, kiki: "black",
              speech: "金銀が玉にくっついて、周りを何重にも守ってるよ（青い数字）。急戦で大活躍する囲いだよ！",
            },
            {
              type: "choose", question: "振り飛車相手に速くて堅く組める囲いは？",
              options: ["エルモ囲い", "居玉のまま"], answer: 0,
              explanation: "エルモ囲いはたった5手なのに、金銀が玉にぴったり付いて堅いんだ！",
            },
          ],
        },
        {
          id: "tip-shiken",
          title: "自分が振り飛車なら、四間飛車",
          summary: "四間飛車と美濃囲いで戦える",
          icon: "四",
          free: true,
          steps: [
            {
              type: "find-move", sfen: TIP_SHIKEN_SFEN, answers: ["2h6h"], marks: [["6h", "key"]],
              speech: "振り飛車の入門は「四間飛車」！ 飛車を6八（緑のマス）へ振ろう！",
              praise: "四間飛車！ 角道を止めて守りやすいから、初めての振り飛車にぴったりだよ。",
            },
            {
              type: "explain", sfen: TIP_SHIKEN_MINO_SFEN, kiki: "black",
              speech: "四間飛車には「美濃囲い」をセットにしよう！ 飛車と玉が離れて攻めと守りがくっきり分かれるよ。",
            },
            {
              type: "play",
              speech: "四間飛車＋美濃囲いの完成形からCPUと対局しよう！ 準備ができたら「対局をはじめる」を押してね。",
              preset: {
                startType: "formation",
                playerStrategy: "shiken",
                playerCastle: "mino",
                opponentStrategy: "ibisha",
                opponentCastle: "funagakoi",
                cpuLevel: 5,
                hintLimit: 3,
                undoLimit: 3,
              },
              comments: {
                win: "四間飛車と美濃囲い、ばっちり使いこなせたね！",
                lose: "飛車と玉が離れてると守りながら反撃できるよ。また挑戦してみよう！",
                draw: "美濃囲いが堅いと、なかなか負けないんだよ！",
              },
            },
          ],
        },
      ],
    },
    {
      id: "tips-middle",
      title: "中盤のコツ",
      lessons: [
        {
          id: "tip-supported",
          title: "味方の利きがあるマスに進めよう",
          summary: "取られないマスへ駒を進められる",
          icon: "利",
          free: true,
          steps: [
            {
              type: "find-move", sfen: TIP_SUPPORTED_SFEN, answers: TIP_SUPPORTED_ANSWERS, kiki: "both", danger: true, refute: true,
              speech: "銀を前へ！ 赤い数字（相手の利き）だけで青い数字（味方の利き）がないマスはタダで取られるよ。",
              praise: "5五は後ろの飛車がしっかり守ってるマス！ 取られても取り返せるね。",
            },
            {
              type: "choose", question: "駒を進めるならどっちのマス？",
              options: ["味方の利きがあるマス", "相手の利きだけがあるマス"], answer: 0,
              explanation: "味方の利きの上なら取られても取り返せるよ！ 駒どうしで守り合おうね。",
            },
          ],
        },
        {
          id: "tip-free-piece",
          title: "タダの駒は取ろう",
          summary: "タダで取れる駒を見つけられる",
          icon: "取",
          free: true,
          steps: [
            {
              type: "find-move", sfen: TIP_FREE_PIECE_SFEN, answers: ["2h2d"], kiki: "both", refute: true, material: true,
              speech: "だれにも守られていない相手の駒があるよ！ タダでいただこう！",
              praise: "2四の銀は守りゼロ！ まるごとタダでゲットできたね！",
            },
            {
              type: "choose", question: "タダで取られるマスに駒を置くと？",
              options: ["その駒を損する", "相手が損をする"], answer: 0,
              explanation: "相手の利きだけのマスに置くとタダ損！ 置く前に相手の利きを見ようね。",
            },
          ],
        },
        {
          id: "tip-fork",
          title: "両取りをねらおう",
          summary: "両取りをかけられる",
          icon: "桂",
          free: true,
          steps: [
            {
              type: "find-move", sfen: TIP_FORK_SFEN, answers: ["N*5e"], marks: [["6c", "target"], ["4c", "target"]],
              speech: "持ち駒の桂馬で飛車と金をいっぺんにねらおう！ 赤い2枚の両方に利くマスはどこ？",
              praise: "桂の両取り！ 相手は1枚しか逃げられないから、次でしっかり駒得だよ。",
            },
            {
              type: "find-move", sfen: TIP_GOLD_FORK_SFEN, answers: ["G*5d"], marks: [["4c", "target"], ["6d", "target"]],
              speech: "次は金で両取り！ 飛車は斜め、角は縦横に動けないよ。両方に利いて取られないマスは？",
              praise: "金の両取り！ 飛車も角も金を取れないね！",
            },
          ],
        },
      ],
    },
    {
      id: "tips-endgame",
      title: "終盤のコツ",
      lessons: [
        {
          id: "tip-head-gold",
          title: "玉の頭に金を打とう",
          summary: "頭金で詰ませられる",
          icon: "金",
          free: true,
          steps: [
            {
              type: "mate", sfen: TIP_HEAD_GOLD_SFEN, solution: ["G*3b"],
              speech: "玉の頭（すぐ前）に金を打つと詰むことが多いよ！ 1手で詰ませよう！",
              praise: "頭金！ 歩が金を守ってるから、玉は金を取れないんだよ。",
            },
          ],
        },
        {
          id: "tip-bottom",
          title: "玉は下段に落とせ",
          summary: "玉を奥へ押しこんで詰ませられる",
          icon: "落",
          free: true,
          steps: [
            {
              type: "mate", sfen: TIP_BOTTOM_SFEN, solution: ["G*2d", "2c2b", "G*2c"], proverb: "drop-to-bottom",
              speech: "玉を奥（いちばん上の段）へ押し込む向きで王手しよう！ 金2枚の3手詰めだよ！",
              praise: "2四金で奥へ落として頭金！ 奥の段の玉は後ろへ逃げられないんだ。",
            },
            {
              type: "choose", question: "王手をかけるならどっち向き？",
              options: ["玉を奥へ押しこむ向き", "玉が広いほうへ逃げられる向き"], answer: 0,
              explanation: "奥の段ほど逃げ道が減るよ！ 横や上からだと広いほうへ逃げられちゃうんだ。",
            },
          ],
        },
        {
          id: "tip-pawn-hand",
          title: "歩は持ち駒で使おう",
          summary: "垂れ歩でと金を作れる",
          icon: "歩",
          free: true,
          steps: [
            {
              type: "find-move", sfen: TIP_PAWN_HAND_SFEN, line: ["P*2d", "8b7b", "2d2c+"],
              speech: "持ち駒の歩を2四に垂らして（垂れ歩）、次の2三歩成でと金を作ろう！",
              praise: "と金誕生！ 金と同じ強さなのに、取られても歩1枚しか渡らない頼もしい駒だよ。",
            },
          ],
        },
        {
          id: "tip-speed",
          title: "終盤は、駒の得より速さ",
          summary: "駒を捨てて詰ませられる",
          icon: "速",
          free: true,
          steps: [
            problemStep("gts-1b9a04eaca2e", {
              speech: "終盤は駒損しても先に詰ませたほうが勝ち！ 金を捨てて3手で詰ませよう！",
            }),
          ],
        },
      ],
    },
  ],
};

/** 「すぐ使えるコツ」の巻と、レッスン一覧(巻・章のIDつき)。 */
export const TIPS_VOLUMES = Object.freeze([TIPS_VOLUME]);
export const TIPS_LESSONS = Object.freeze(TIPS_VOLUMES.flatMap((volume) => (
  volume.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({
    ...lesson,
    volumeId: volume.id,
    volumeNumber: 0,
    chapterId: chapter.id,
  })))
)));
// ===== 囲いで凌ぐ(23章) =====
/** 囲いごとの説明の一言(囲いの局面を見せるとき)。 */
const SIEGE_NOTES = Object.freeze({
  funagakoi: "舟囲いはすぐ組める軽い囲い。上が薄いから上からの攻めに気をつけよう。",
  mino: "美濃囲いは横からの攻めに強い囲い！ 金銀が斜めにつながってるよ。",
  yagura: "矢倉は上からの攻めに強い囲い！ 金銀3枚が玉の上をしっかり守るよ。",
  "silver-crown": "銀冠は玉の頭に銀をかぶせた囲い。上に強いけど、下の段は少し薄いよ。",
  anaguma: "穴熊は玉を隅にもぐらせた囲い！ 王手がかかりにくいのが強みだよ。",
  big4: "ビッグ4は穴熊に金銀4枚をくっつけた、最強クラスの固い囲いだよ！",
});

/** 囲いで凌ぐの巻。どのレッスンもいつでも遊べる(free)。解放・称号・はじめる場所には数えない。 */
const SIEGE_VOLUME = {
  id: "siege",
  title: "囲いで凌ぐ",
  description: "囲いの駒だけで、玉のない相手の猛攻を何手凌げるかな？",
  chapters: [
    {
      id: "siege-castles",
      title: "囲いの固さくらべ",
      lessons: SIEGE_CASTLES.map((castle) => {
        const [one, two, three] = castle.goals;
        return {
          id: `siege-${castle.id}`,
          title: `${castle.label}で凌ごう`,
          summary: `${castle.label}で${three}手凌ぐ`,
          icon: castle.icon,
          free: true,
          steps: [
            {
              type: "explain",
              sfen: siegeStartSfen(castle.castleId),
              speech: `${SIEGE_NOTES[castle.id] ?? ""} 目標は${one}・${two}・${three}手だよ！`,
            },
            {
              type: "siege",
              castle: castle.id,
              escapeMap: "black",
              speech: "相手は玉なしで持ち駒だらけ！ 逃げる・合駒・取るで王手を凌ごう！",
            },
          ],
        };
      }),
    },
  ],
};

/** 「囲いで凌ぐ」の巻と、レッスン一覧(巻・章のIDつき)。 */
export const SIEGE_VOLUMES = Object.freeze([SIEGE_VOLUME]);
export const SIEGE_LESSONS = Object.freeze(SIEGE_VOLUMES.flatMap((volume) => (
  volume.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({
    ...lesson,
    volumeId: volume.id,
    volumeNumber: 0,
    chapterId: chapter.id,
  })))
)));
/** 教室のコース(21-4)。basicsは今の5巻、tipsはすぐ使えるコツ、siegeは囲いで凌ぐ(23章)。 */
export const TUTORIAL_COURSES = Object.freeze([
  { id: "basics", label: "じっくり基礎" },
  { id: "tips", label: "すぐ使えるコツ" },
  { id: "siege", label: "囲いで凌ぐ" },
]);

/**
 * はじめる場所を決める1問(docs/design/first-play-design.mdの4章)。はじめての案内で「ルールは分かる」と答えた人に、
 * 教室を初めて開いたとき、札を選ぶ代わりに出す。巻と章には入れない(地図に出さず、記録も残さない)。
 * 頭金と同じ易しさの1手詰め(正解は金打ちの1つだけ)。
 */
export const PLACEMENT_CHECK_LESSON = Object.freeze({
  id: "placement-check",
  title: "はじめる場所を決める1問",
  summary: "1手詰めを1問",
  placementCheck: true,
  steps: Object.freeze([
    Object.freeze({
      type: "mate",
      sfen: "4k4/9/4P4/9/9/9/9/9/4K4 b G 1",
      solution: Object.freeze(["G*5b"]),
      speech: "この1手詰め、解けるかな？ 解けたら戦法と囲いから、難しかったらここから始めよう！",
      praise: "正解！ 歩が守ってるから玉は金を取れないよ！",
    }),
  ]),
});

export function tutorialLesson(id) {
  if (id === PLACEMENT_CHECK_LESSON.id) return PLACEMENT_CHECK_LESSON;
  return TUTORIAL_LESSONS.find((lesson) => lesson.id === id) ?? TIPS_LESSONS.find((lesson) => lesson.id === id) ?? SIEGE_LESSONS.find((lesson) => lesson.id === id) ?? null;
}
