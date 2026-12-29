import { appendUsiMove, createGameRecord, enumerateLegalMoves } from "../../board/game-state";
import { JISSEN_TSUME_PROBLEMS } from "../../data/jissen-tsume-problems.mjs";
import { TSUME_PROBLEMS } from "../../data/tsume-problems.mjs";
import { LONG_TSUME_PROBLEMS } from "../../data/long-tsume-problems.mjs";
import { ZUKOU_PROBLEMS } from "../../data/zukou-problems.mjs";
import { formatHintMove } from "../coach/match-assists.mjs";
import { analyzeProblem, findEscapeReply, findMateLine, judgeMateStep } from "./problem-solver";

/**
 * やこび姫の将棋問題集。詰ませる問題と、王手から逃げる問題を出す。
 * 正解は問題に書かず、problem-solver.tsの詰み探索で合法手をすべて調べて決める。
 * 問題に書くのは、局面・種類・探索の深さと、やこび姫の出題・解説・ヒントの台詞だけ。
 * 局面には、詰将棋と同じく攻め方の玉を置かなくてよい。
 *
 * 自分の手が2回以上ある問題では、正解のたびに相手が応じ、プレイヤーは次の手も盤で指す。
 * - 詰ませる問題: 相手は最も長く逃れる応手を指す。残りの深さは、正解のたびに2手ずつ減る。
 * - 逃げる問題: 正解のあと、相手はrepliesに書いた王手を指す。repliesを指し終えたら正解。
 * repliesには、正解のたびに相手が指す手を順に書く（正解ではなく、相手の手の好み）。
 * 詰ませる問題では、探索で最も長く逃れる応手の1つと確かめられたときだけ使う。
 *
 * 逃げる問題は、正解のあとも、なぜ詰まないのかが分かるところまで指す（続きの1手）。
 * 相手は、まちがえた逃げ方なら詰んでいた王手を指し、プレイヤーはもう一度逃げる。
 *
 * 問題集は「練習問題」「詰将棋」「詰将棋図巧」の3区分。練習問題（PROBLEMS）だけが上の探索で正解を決める。
 * 詰将棋は、駒の少ない「詰将棋」（src/data/tsume-problems.mjs・long-tsume-problems.mjs、1〜15手詰め）と、
 * 対局に出た局面の「実戦詰将棋」（src/data/jissen-tsume-problems.mjs、1〜7手詰め）の2種類で、手数ごとに分ける。
 * 詰将棋と図巧（src/data/zukou-problems.mjs）は外部データの手順（kind: "line"）で判定する。
 * - 長い図巧や9〜15手詰めはブラウザの探索では読み切れないため、データ作成側が検証した手順を正とする。
 * - 詰将棋は余詰めがない（攻め方の正解が最後の手を除いて各手で1つ）問題だけを選んでいる。
 * - どちらも、最後の1手は詰ませる手ならどれでも正解にする。
 */

/** 続きの1手で、相手の王手の候補として調べる数の上限（探索で画面を止めすぎないため）。 */
const FOLLOW_UP_CHECK_LIMIT = 12;

export const PROBLEM_SET_TITLE = "やこび姫の将棋問題集";

export const PROBLEMS = Object.freeze([
  {
    id: "head-gold-or-silver",
    kind: "mate",
    // 1手詰め。
    depth: 1,
    title: "金と銀、どっちで詰ます？",
    sfen: "4k4/9/4P4/9/9/9/9/9/9 b GS 1",
    question: "後手玉を詰ますのは金と銀どっちかな？ 1手で決めてみよう！",
    hint: "玉の真上（5二）に打つとどうなるかな？ 金と銀が利く方向を比べてみてね。",
    hintSquare: "5b",
    explanation: "金は真横にも動けるから、逃げ道の4二と6二もふさげるよ！ 5三の歩が金を守ってるから玉は取れないんだ。玉の頭に金を打つこの形を「頭金」って言うよ！",
  },
  {
    id: "escape-from-gold",
    kind: "escape",
    // 逃げたあと、相手に3手以内の詰みがないか調べる。
    depth: 3,
    title: "どこへ逃げる？",
    sfen: "9/9/9/9/9/4s4/4g4/2G1K1S2/9 b g 1",
    question: "5七の金で王手されちゃった！ 相手は持ち駒に金があるよ。どこへ逃げれば詰まないかな？",
    hint: "逃げられるのは6九・5九・4九の3つだよ。金を打たれたときに味方の駒が助けてくれるのはどこかな？",
    hintSquare: "7h",
    explanation: "6九なら5八金には7九へ逃げられるし、6八金は7八の金で取れるよ！ ピンチのときは味方の駒がいるほうへ逃げるのが基本だよ。",
  },
  {
    id: "escape-twice",
    kind: "escape",
    // 逃げたあと、相手に3手以内の詰みがないか調べる。正解のあと、相手は4七に金を打って王手する。
    depth: 3,
    replies: ["G*4g"],
    title: "金2枚から逃げきれ！",
    sfen: "9/9/9/9/4s4/4g4/4K4/1S5G1/9 b 2g 1",
    question: "5六の金で王手！ 相手は持ち駒に金を2枚持ってるよ。どう逃げきろう？",
    hint: "5六の金は銀に守られてるから取れないよ。金を打たれても味方が助けてくれるのはどっち側かな？",
    hintSquare: "2h",
    explanation: "4八から3九へ逃げれば、4八金には2九へ逃げられるし、3八金は2八の金で取れるよ！ 何度王手されても味方の金のそばへ逃げるのが正解だね。",
  },
  {
    id: "block-with-pawn",
    kind: "escape",
    depth: 3,
    title: "投了するしかない？",
    sfen: "9/9/9/1rb6/P8/K1P6/L8/9/9 b P 1",
    question: "7四の角で王手！ 玉の逃げ道がないよ、どうする？ もう投了するしかないのかな？",
    hint: "玉が動けないときは、王手してる駒と玉の間に駒を打って止める手があるよ。持ち駒を見てみて！",
    hintSquare: "8e",
    explanation: "角と玉の間に歩を打って王手をブロック！ これを「合駒」って言うよ。角で歩を取られても、その角が8四の飛車の利きを止めるから8六や8七へ逃げられるんだ。あきらめちゃダメだよ！",
  },
  {
    id: "take-knight-and-drop",
    kind: "mate",
    // 3手詰め。
    depth: 3,
    replies: ["3b3c"],
    title: "取った桂をすぐ使おう",
    sfen: "3gkg3/6s2/2s1+Ppn2/9/4B4/9/9/9/9 b 2rb2g2s3n4l16p 1",
    question: "後手玉は3手詰めだよ！ さあ、最初の一手を考えてみよう！",
    hint: "5五の角で3三の桂を取って王手できるよ。手に入った桂を次はどこに打てるかな？",
    hintSquare: "3c",
    explanation: "角で3三の桂を取って王手、取り返されたら取った桂を6三に打って詰み！ 5三のとが4二・5二・6二をふさいでたんだね。取った駒をすぐ使うのが詰みのコツだよ！",
  },
  {
    id: "where-to-drop-bishop",
    kind: "mate",
    depth: 3,
    replies: ["1a1b"],
    title: "角をどこに打つ？",
    sfen: "8k/9/7P1/9/6s2/9/9/9/9 b Br4g3s4n4l17p 1",
    question: "角をどこに打てば詰むかな？ 3手で詰ませよう！",
    hint: "遠くから角を打つと、3五の銀に間に入られたり取られたりしちゃうよ。銀が届かないマスはどこかな？",
    hintSquare: "3c",
    explanation: "3三に角を打てば3五の銀は届かないよ！ 玉が逃げたら2二で馬に成って詰み。2三の歩が馬をしっかり守ってるんだね！",
  },
  {
    id: "two-rooks",
    kind: "mate",
    depth: 3,
    replies: ["3b4a"],
    title: "二枚飛車で討ち取れ！",
    sfen: "1R3gknl/1R4s2/5p1pp/6p2/9/9/9/9/9 b 2b3g3s3n3l14p 1",
    question: "飛車2枚の総攻撃、二枚飛車だよ！ 一気に3手詰めで決めよう！",
    hint: "まず8一の飛車で4一の金を取ってみよう。取った金は玉のすぐそばに打てるよ！",
    hintSquare: "4a",
    explanation: "4一の金を飛車で取って成り、取り返されたらその金を2二に打って詰み！ 8二の飛車が横から2二の金を守ってるよ。二枚飛車の横利き、強力だね！",
  },
  {
    id: "rook-and-bishop",
    kind: "mate",
    depth: 3,
    title: "飛車と角の連携",
    sfen: "8k/9/7p1/9/8B/9/9/8R/9 b rb4g4s4n4l17p 1",
    question: "飛車と角のコンビで3手詰めを決めよう！",
    hint: "1五の角がどくと、1八の飛車の利きが玉まで通るよ！ 角と飛車の両方で王手できるマスはどこ？",
    hintSquare: "3c",
    explanation: "角が3三で成ると、馬と飛車の「両王手」！ 両王手は合駒できないから玉が逃げるしかないんだ。最後は飛車を1一に成り込んで詰みだよ！",
  },
  {
    id: "kings-face-to-face",
    kind: "mate",
    depth: 3,
    title: "玉と玉が近いとき",
    sfen: "6r2/7k1/6+B2/9/6K2/9/9/9/9 b Gr2b3g4s4n4l18p 1",
    question: "おたがいの玉がすぐそばだね！ 詰ませてみよう！",
    hint: "3三の馬が守ってくれるマスに金を打つといいよ。玉が逃げたら、その金をもう1回動かしてみよう！",
    hintSquare: "2c",
    explanation: "2三に金を打って王手、2一へ逃げたら金を2二へ寄って詰み！ 2三でも2二でも3三の馬が守ってるから玉は取れないんだね！",
  },
  {
    id: "mate-over-rook",
    kind: "mate",
    depth: 1,
    title: "飛車を取る？",
    sfen: "6gnk/1r5sl/9/6ppp/4B4/9/9/9/9 b N 1",
    question: "飛車は取れるけど、それでいいのかな？ もっといい手がないか探してみて！",
    hint: "持ち駒の桂で王手できるマスがあるよ！ 2二の銀は本当に動けるかな？",
    hintSquare: "2c",
    explanation: "2三に桂を打って一発詰み！ 2二の銀が桂を取ると5五の角の利きが玉に直撃するから動けないんだ。駒得より詰みがいちばんだよ！",
  },
]);

/** 手順で判定する問題を作る。lineは作意手順（USI）、pliesは手数。 */
function lineProblem({ id, source, title, sfen, line, number }) {
  const moves = line.split(" ");
  return Object.freeze({ id, kind: "line", source, title, sfen, line: Object.freeze(moves), plies: moves.length, number });
}

/** 詰将棋の手数。一覧では、その種類にある手数ごとのボタンで分ける。 */
export const TSUME_PLIES = Object.freeze([1, 3, 5, 7, 9, 11, 13, 15]);

/** 詰将棋の問題を作る。手数ごとに、データの並び（やさしい順）で番号を振る。 */
function tsumeSet(entries, source, prefix) {
  return Object.freeze(entries.map((entry, index, list) => {
    const plies = entry.line.split(" ").length;
    const number = list.slice(0, index + 1).filter((other) => other.line.split(" ").length === plies).length;
    return lineProblem({ ...entry, source, title: `${prefix}${plies}手詰め 第${number}問`, number });
  }));
}

/** 詰将棋（駒の少ない問題）。 */
export const TSUME_SET = tsumeSet(TSUME_PROBLEMS, "tsume", "");

/** 9〜15手詰め（駒の少ない詰将棋。各手数15問・計60問。docs/design/jantama-reference-design.mdの21-7・21-8）。 */
export const LONG_TSUME_SET = tsumeSet(LONG_TSUME_PROBLEMS, "tsume", "");

/** 実戦詰将棋（対局に出た、盤に駒がたくさんある局面）。 */
export const JISSEN_SET = tsumeSet(JISSEN_TSUME_PROBLEMS, "jissen", "実戦");

/** 詰将棋の種類。idは問題のsourceと同じ。 */
export const TSUME_KINDS = Object.freeze([
  { id: "tsume", label: "詰将棋", problems: Object.freeze([...TSUME_SET, ...LONG_TSUME_SET]) },
  { id: "jissen", label: "実戦詰将棋", problems: JISSEN_SET },
]);

/**
 * 詰将棋の種類の問題。pliesを渡すと、その手数の問題だけにする。
 * @param {string} kindId
 * @param {number | null} [plies]
 */
export function tsumeKindProblems(kindId, plies = null) {
  const problems = TSUME_KINDS.find(({ id }) => id === kindId)?.problems ?? [];
  return plies === null ? problems : problems.filter((problem) => problem.plies === plies);
}

/**
 * 詰将棋の種類にある手数（TSUME_PLIESの順）。実戦詰将棋は7手詰めまでなので、問題のない手数は含めない。
 * @param {string} kindId
 * @returns {number[]}
 */
export function tsumeKindPlies(kindId) {
  const problems = tsumeKindProblems(kindId);
  return TSUME_PLIES.filter((plies) => problems.some((problem) => problem.plies === plies));
}

/** 「つぎはこれ」の練習の一区切りの問題数(play-coach.mjsのDRILL_PROBLEMSと同じ)。 */
export const DRILL_PROBLEMS_PER_ROUND = 5;
/** 「つぎはこれ」の練習で、7手詰めへ進む前に解いておく5手詰めの数(docs/design/first-play-design.mdの6-1)。 */
export const DRILL_SEVEN_AFTER = 10;

/**
 * 「つぎはこれ」の5問の練習で出す問題の並び(docs/design/first-play-design.mdの6-1)。まだ解いていない問題を先に並べる。
 * 詰将棋は手数を選ぶ: pliesがnullなら、まだ解き終えていない最も短い手数。5手詰めは、10問解いていれば7手詰め。
 * 選んだ手数を解き終えていたら、まだ解き終えていない次の手数にする(全部解いていれば、選んだ手数を解き直す)。
 * @param {{ section: string, kind?: string, plies?: number | null }} drill
 * @param {Iterable<string>} solvedIds
 * @returns {{ problems: any[], plies: number | null }}
 */
export function drillProblems(drill, solvedIds) {
  const solved = new Set(solvedIds);
  const unsolvedFirst = (problems) => [...problems.filter(({ id }) => !solved.has(id)), ...problems.filter(({ id }) => solved.has(id))];
  if (drill?.section !== "tsume") return { problems: unsolvedFirst(PROBLEMS), plies: null };
  const kind = drill.kind === "jissen" ? "jissen" : "tsume";
  const pliesList = tsumeKindPlies(kind);
  const left = (plies) => tsumeKindProblems(kind, plies).some(({ id }) => !solved.has(id));
  let plies = Number.isFinite(drill.plies) ? Number(drill.plies) : (pliesList.find(left) ?? pliesList[0] ?? TSUME_PLIES[0]);
  if (plies === 5 && tsumeKindProblems(kind, 5).filter(({ id }) => solved.has(id)).length >= DRILL_SEVEN_AFTER) plies = 7;
  if (!left(plies)) plies = pliesList.find((other) => other > plies && left(other)) ?? plies;
  return { problems: unsolvedFirst(tsumeKindProblems(kind, plies)), plies };
}

/**
 * ランダム出題で次に出す問題。手数も問わず、まだ解いていない問題から選び、全部解いたら全体から選ぶ。
 * 直前の問題（excludeId）は、ほかに候補がある限り出さない。
 * @template {{ id: string }} T
 * @param {readonly T[]} problems
 * @param {{ solvedIds?: readonly string[], excludeId?: string, random?: () => number }} [options]
 * @returns {T | null}
 */
export function pickRandomProblem(problems, { solvedIds = [], excludeId = "", random = Math.random } = {}) {
  const solved = new Set(solvedIds);
  const others = problems.filter(({ id }) => id !== excludeId);
  const pool = others.filter(({ id }) => !solved.has(id));
  const candidates = pool.length ? pool : others.length ? others : problems;
  return candidates[Math.floor(random() * candidates.length)] ?? null;
}

/**
 * 図巧のうち、名前で呼ばれている作品。図巧の各番には題名がなく、通称があるのは一部だけ。
 * 第94・98・99・100番はWikipedia「将棋図巧」、第6番は「ネコ印 二百科事典 有名な詰将棋作品」による（2026-10-07確認）。
 * 第97番の「実戦初形」は駒の配置の説明なので、名前には入れない。
 */
export const ZUKOU_NICKNAMES = Object.freeze({
  6: "朝霧",
  94: "襷詰",
  98: "裸玉",
  99: "煙詰",
  100: "寿",
});

/** 詰将棋図巧。原典の番号順（第1番〜第100番）に並べ、通称のある作品は『』で添える。 */
export const ZUKOU_SET = Object.freeze(ZUKOU_PROBLEMS
  .map((entry) => lineProblem({
    ...entry,
    id: `zukou-${String(entry.number).padStart(3, "0")}`,
    source: "zukou",
    title: `第${entry.number}番${ZUKOU_NICKNAMES[entry.number] ? `『${ZUKOU_NICKNAMES[entry.number]}』` : ""}（${entry.line.split(" ").length}手）`,
  }))
  .sort((a, b) => a.number - b.number));

/** 問題集の区分。詰将棋の区分は、種類（TSUME_KINDS）と手数でさらに分ける。 */
export const PROBLEM_SECTIONS = Object.freeze([
  { id: "practice", label: "練習問題", problems: PROBLEMS },
  { id: "tsume", label: "詰将棋", problems: Object.freeze(TSUME_KINDS.flatMap(({ problems }) => problems)) },
  { id: "zukou", label: "詰将棋図巧", problems: ZUKOU_SET },
]);

/** 区分の問題を、一覧の順に並べる。 */
export function sectionProblems(sectionId) {
  return PROBLEM_SECTIONS.find(({ id }) => id === sectionId)?.problems ?? [];
}

/** 問題が属する区分。 */
export function problemSectionId(problem) {
  // 「あなたの対局から」の問題(review-problems.mjs。IDが review: で始まる)は、問題集の「あなたの対局」の棚。
  if (typeof problem?.id === "string" && problem.id.startsWith("review:")) return "game";
  if (problem?.kind !== "line") return "practice";
  return problem.source === "zukou" ? "zukou" : "tsume";
}

export function problemById(id) {
  return PROBLEMS.find((problem) => problem.id === id)
    ?? TSUME_SET.find((problem) => problem.id === id)
    ?? JISSEN_SET.find((problem) => problem.id === id)
    ?? ZUKOU_SET.find((problem) => problem.id === id)
    ?? LONG_TSUME_SET.find((problem) => problem.id === id)
    ?? null;
}

/** step回正解したあとの、探索の深さ。 */
function stepDepth(problem, step) {
  return problem.kind === "mate" ? problem.depth - 2 * step : problem.depth;
}

/**
 * 問題の局面（step回正解したあとの局面sfen）の合法手をすべて判定する。
 * 結果は局面ごとに覚えておく（問題の局面は変わらないため）。
 */
const analysisCache = new Map();
export function problemAnalysis(problem, sfen = problem.sfen, step = 0) {
  const key = `${problem.id}|${step}|${sfen}`;
  if (!analysisCache.has(key)) {
    analysisCache.set(key, analyzeProblem({ sfen, kind: problem.kind, depth: stepDepth(problem, step) }));
  }
  return analysisCache.get(key);
}

/** 正解の手。 */
export function problemAnswers(problem, sfen = problem.sfen, step = 0) {
  return problemAnalysis(problem, sfen, step).verdicts.filter(({ correct }) => correct).map(({ usi }) => usi);
}

/** 手順を指し進めた局面。指せない手があればnull。 */
function positionAfter(sfen, line) {
  const record = createGameRecord(sfen);
  for (const usi of line) {
    if (!appendUsiMove(record, usi)) return null;
  }
  return record.position;
}

/**
 * 正解のあとに相手が指す手。なければnull（そこで問題は終わり）。
 * - 詰ませる問題: repliesの手が最も長く逃れる応手の1つならそれを、違えば探索で見つけた応手を指す。
 * - 逃げる問題: repliesの手が王手になるときだけ指す。
 */
function opponentReply(problem, sfen, step, verdict) {
  const preferred = problem.replies?.[step];
  if (problem.kind === "mate") {
    if (verdict.line.length < 2) return null;
    const after = preferred ? positionAfter(sfen, [verdict.usi, preferred]) : null;
    if (after) {
      const lengths = problemAnalysis(problem, after.sfen, step + 1).verdicts
        .filter(({ correct }) => correct)
        .map(({ line }) => line.length);
      if (lengths.length && Math.min(...lengths) === verdict.line.length - 2) return preferred;
    }
    return verdict.line[1];
  }
  if (preferred) return positionAfter(sfen, [verdict.usi, preferred])?.checked ? preferred : null;
  return isAnswerStep(problem, step) ? followUpCheck(problem, sfen, step, verdict) : null;
}

/** 逃げる問題で、repliesを指し終えて答えが決まる手番か。このあとに続きの1手がある。 */
function isAnswerStep(problem, step) {
  return problem.kind === "escape" && step === (problem.replies?.length ?? 0);
}

/**
 * 逃げる問題の答えのあと、なぜ詰まないのかを見せるために相手が指す王手。
 * まちがえた逃げ方を詰ませていた王手を優先し、なければ逃げ方が最も少ない王手を選ぶ。
 * どちらも、プレイヤーに詰まない逃げ方が残る王手に限る。
 */
function followUpCheck(problem, sfen, step, verdict) {
  const position = positionAfter(sfen, [verdict.usi]);
  if (!position) return null;
  const threats = problemAnalysis(problem, sfen, step).verdicts
    .filter(({ reason }) => reason === "mated")
    .map(({ line }) => line[1]);
  const checks = enumerateLegalMoves(position)
    .map(({ usi }) => usi)
    .filter((usi) => positionAfter(position.sfen, [usi])?.checked)
    .sort((a, b) => Number(threats.includes(b)) - Number(threats.includes(a)))
    .slice(0, FOLLOW_UP_CHECK_LIMIT);
  let best = null;
  for (const usi of checks) {
    const { verdicts, exhausted } = problemAnalysis(problem, positionAfter(position.sfen, [usi]).sfen, step + 1);
    const safe = verdicts.filter(({ correct }) => correct).length;
    if (exhausted || safe === 0) continue;
    const candidate = { usi, threat: threats.includes(usi), safe };
    if (!best || Number(candidate.threat) > Number(best.threat) || (candidate.threat === best.threat && safe < best.safe)) best = candidate;
  }
  return best?.usi ?? null;
}

/** 手順を指し進めた局面の列。sfens[i]はline[i]を指す前の局面。 */
export function lineSfens(sfen, line) {
  const record = createGameRecord(sfen);
  const sfens = [record.position.sfen];
  for (const usi of line) {
    if (!appendUsiMove(record, usi)) break;
    sfens.push(record.position.sfen);
  }
  return sfens;
}

function moveLabels(sfen, line) {
  const sfens = lineSfens(sfen, line);
  return line.map((usi, index) => formatHintMove(usi, sfens[index]));
}

/**
 * 指した手の判定と、やこび姫の台詞。sfenはstep回正解したあとの局面。
 * lineは盤に並べる手順（指した手と、相手の応手や詰み手順）。
 * 正解でも問題が続くときは、lineの最後が相手の応手で、nextの局面から次の手を指す。
 * solvedは、この手で問題に正解したか（逃げる問題では、このあとに続きの1手があってもtrue）。
 * @returns {{ correct: boolean, solved: boolean, speech: string, line: string[], next: { sfen: string, step: number } | null }}
 */
export function judgeProblemMove(problem, usi, sfen = problem.sfen, step = 0) {
  if (problem.kind === "line") return judgeLineMove(problem, usi, sfen, step);
  const verdict = problemAnalysis(problem, sfen, step).verdicts.find((entry) => entry.usi === usi);
  if (!verdict) return { correct: false, solved: false, speech: "そこへは指せないよ。駒の動きをもう一回確かめよう！", line: [], next: null };
  const reply = verdict.correct ? opponentReply(problem, sfen, step, verdict) : null;
  if (reply) {
    const line = [usi, reply];
    const [played, replied] = moveLabels(sfen, line);
    const answered = isAnswerStep(problem, step);
    let speech = `いいね！ ${played}なら安全だよ。でも相手が${replied}と王手してきた！ 次はどう逃げる？`;
    if (problem.kind === "mate") speech = `いいね！ ${played}に相手は${replied}。続けて詰ませよう！`;
    if (answered) speech = `正解！ ${played}ならもう詰まないよ！ どうして大丈夫か続きを指してみよう。${replied}と王手されたらどう逃げる？`;
    return {
      correct: true,
      solved: answered,
      speech,
      line,
      next: { sfen: positionAfter(sfen, line).sfen, step: step + 1 },
    };
  }
  const result = finalVerdict(problem, sfen, verdict);
  // 続きの1手を指し終えたときは、正解はもう伝えてあるので、逃げられたことと解説を伝える。
  if (result.correct && problem.kind === "escape" && step > (problem.replies?.length ?? 0)) {
    result.speech = `そのとおり！ ${moveLabels(sfen, [usi])[0]}でばっちり逃げられたね。${problem.explanation}`;
  }
  return { ...result, solved: result.correct, line: verdict.line, next: null };
}

/** 問題が終わる手（最後の正解か、まちがい）の判定と台詞。 */
function finalVerdict(problem, sfen, verdict) {
  const [played, ...rest] = moveLabels(sfen, verdict.line);
  switch (verdict.reason) {
    case "mate":
      return {
        correct: true,
        speech: `正解！ ${played}で詰みだよ！ ${problem.explanation}`,
      };
    case "safe":
      return {
        correct: true,
        speech: `正解！ ${played}ならもう詰まないよ！ ${problem.explanation}`,
      };
    case "not-check":
      return { correct: false, speech: `${played}は王手になってないよ。相手の玉に王手をかけてみよう！` };
    case "escapes":
      return {
        correct: false,
        speech: rest.length
          ? `${played}だと${rest[0]}と逃げられちゃうよ！ もう一度考えてみよう。`
          : `${played}では詰まないよ。別の手を考えてみよう！`,
      };
    case "mated":
      return {
        correct: false,
        speech: `${played}だと${rest.join("、")}で詰んじゃう！ もう一度考えてみよう。`,
      };
    default:
      return { correct: false, speech: "ごめんね、この手は読み切れなかったよ。ほかの手を試してみて！" };
  }
}

/** 詰ませた局面か。 */
function isCheckmate(position) {
  return Boolean(position?.checked) && enumerateLegalMoves(position).length === 0;
}

/**
 * 手順で判定する問題（詰将棋・図巧）の判定。stepは攻め方が正解した回数で、line[2 * step]が次の正解。
 * その場で詰ませる手は、手順と違っても正解にする。
 * 作意手順の最後の手は、無駄合い（間に打っても取られて詰む合駒）が残っていても正解にする（図巧の第26・73・93番）。
 */
function judgeLineMove(problem, usi, sfen, step) {
  const position = positionAfter(sfen, [usi]);
  if (!position) return { correct: false, solved: false, speech: "そこへは指せないよ。駒の動きをもう一回確かめよう！", line: [], next: null };
  const index = 2 * step;
  // 「あなたの対局から」で読み筋と違う詰み方に進んだあとは、読み筋の手順は使わない(詰み探索で判定する)。
  const onLine = problem.source !== "game" || lineSfens(problem.sfen, problem.line.slice(0, index))[index] === sfen;
  const expected = onLine ? problem.line[index] : undefined;
  const [played] = moveLabels(sfen, [usi]);
  const mated = isCheckmate(position);
  if (mated || (usi === expected && index === problem.line.length - 1)) {
    const mate = mated ? `${played}で詰みだよ！ ` : `${played}で詰みだよ！ 合駒しても取れば詰むからね。`;
    let speech = `正解！ ${mate}${problem.plies}手詰めクリア！`;
    if (problem.source === "zukou") speech = `おみごと！ ${mate}伊藤看寿の${problem.title}を解ききったね！`;
    if (problem.source === "game") speech = `正解！ ${mate}${problem.explanation}`;
    return { correct: true, solved: true, speech, line: [usi], next: null };
  }
  if (usi === expected && index + 1 < problem.line.length) {
    const line = [usi, problem.line[index + 1]];
    const [, replied] = moveLabels(sfen, line);
    const progress = problem.source === "zukou" || (problem.source === "game" && problem.plies > 3) || problem.plies >= 9 ? `（${index + 2}/${problem.plies}手）` : "";
    return {
      correct: true,
      solved: false,
      speech: `いいね！ ${played}に相手は${replied}${progress}。続けて詰ませよう！`,
      line,
      next: { sfen: positionAfter(sfen, line).sfen, step: step + 1 },
    };
  }
  if (!position.checked) {
    return { correct: false, solved: false, speech: `${played}は王手じゃないよ！ 詰将棋は王手の連続で詰ませるよ。`, line: [usi], next: null };
  }
  if (problem.source === "game") return judgeGameDeviation(problem, usi, sfen, step, played);
  if (problem.source === "zukou") {
    return {
      correct: false,
      solved: false,
      speech: `${played}は作者の手順とは違うよ。もう一度考えてみて！ 「答えを見る」で作者の手順も確認できるよ。`,
      line: [usi],
      next: null,
    };
  }
  // 詰将棋は手順の外の王手でも詰まないので、詰まない逃げ方を探して見せる。
  const reply = findEscapeReply(position.sfen, problem.plies - index - 2);
  const [, escaped] = reply ? moveLabels(sfen, [usi, reply]) : [];
  return {
    correct: false,
    solved: false,
    speech: escaped
      ? `${played}だと${escaped}と逃げられちゃうよ！ もう一度考えてみよう。`
      : `${played}では詰まないよ。別の手を考えてみよう！`,
    line: reply ? [usi, reply] : [usi],
    next: null,
  };
}

/**
 * 「あなたの対局から」の問題で、解析の読み筋と違う王手を指したとき。実戦の局面には別の詰み方があることが多いので、
 * 詰み探索で、残りの手数で詰むかを確かめる。詰めば正解にして、相手の応手を探索で決めて続ける
 * (別の正しい答えを不正解にしない。Game_Nintendo_Implementation.mdの9章)。
 */
function judgeGameDeviation(problem, usi, sfen, step, played) {
  const remaining = problem.plies - 2 * step;
  const verdict = judgeMateStep(sfen, usi, remaining, { slack: 0 });
  if (verdict.status === "continue" && verdict.reply) {
    const line = [usi, verdict.reply];
    const [, replied] = moveLabels(sfen, line);
    return {
      correct: true,
      solved: false,
      speech: `いいね！ 読み筋とは別ルートだけど${played}でも詰むよ！ 相手は${replied}、続けていこう！`,
      line,
      next: { sfen: positionAfter(sfen, line).sfen, step: step + 1 },
    };
  }
  if (verdict.status === "unknown") {
    return {
      correct: false,
      solved: false,
      speech: `ごめんね、${played}は読み切れなかったよ。対局の読み筋で試してみて！ 迷ったら「ヒント」を使ってね。`,
      line: [usi],
      next: null,
    };
  }
  const reply = findEscapeReply(positionAfter(sfen, [usi]).sfen, Math.max(0, remaining - 2));
  const [, escaped] = reply ? moveLabels(sfen, [usi, reply]) : [];
  return {
    correct: false,
    solved: false,
    speech: escaped
      ? `${played}だと${escaped}と逃げられちゃうよ！ もう一度考えてみよう。`
      : `${played}では${remaining}手で詰まないよ。もう一度考えてみよう！`,
    line: reply ? [usi, reply] : [usi],
    next: null,
  };
}

const PIECE_NAMES = Object.freeze({
  pawn: "歩", lance: "香", knight: "桂", silver: "銀", gold: "金", bishop: "角", rook: "飛車", king: "玉",
  promPawn: "と", promLance: "成香", promKnight: "成桂", promSilver: "成銀", horse: "馬", dragon: "竜",
});

/**
 * ヒント。練習問題は1手目だけ、問題に書いた台詞とマス。手順で判定する問題は、次に動かす駒を伝え、
 * 盤上の駒を動かすならそのマスを示す。
 * @returns {{ text: string, square?: string } | null}
 */
export function problemHint(problem, sfen = problem.sfen, step = 0) {
  if (problem.kind !== "line") return step === 0 ? { text: problem.hint, square: problem.hintSquare } : null;
  let usi = problem.line[2 * step];
  // 「あなたの対局から」で読み筋と違う詰み方に進んだときは、いまの局面から詰み探索で次の手を探す。
  if (problem.source === "game" && lineSfens(problem.sfen, problem.line.slice(0, 2 * step))[2 * step] !== sfen) {
    usi = findMateLine(sfen, problem.plies - 2 * step, { nodeLimit: 200000, maxTimeMs: 1500 })?.[0];
  }
  const move = usi ? createGameRecord(sfen).position.createMoveByUSI(usi) : null;
  if (!move) return null;
  const name = PIECE_NAMES[move.pieceType] ?? "駒";
  if (usi.includes("*")) return { text: `持ち駒の${name}を打つよ！ どこに打てば王手が続くかな？` };
  return { text: `${name}を動かすよ！ 緑のマスの駒に注目してみてね！`, square: usi.slice(0, 2) };
}

/** 出題の台詞。 */
export function problemQuestion(problem) {
  if (problem.source === "zukou") {
    return `詰将棋図巧 ${problem.title}！ 伊藤看寿の名作だよ。連続王手で後手玉を詰ませよう！`;
  }
  if (problem.source === "tsume") return `${problem.title}！ ${problem.plies}手で後手玉を詰ませよう！`;
  if (problem.source === "jissen") {
    return `${problem.title}！ 実戦に出た局面だよ。${problem.plies}手で後手玉を詰ませよう！`;
  }
  // 問題集の一覧にない問題(振り返りの局面から作った問題など)は、番号を付けない。
  const index = PROBLEMS.indexOf(problem);
  return index < 0 ? problem.question : `第${index + 1}問 ${problem.question}`;
}

// ===== 進み具合（端末に保存） =====

// 解いた記録の保存は、ホームの「強くなる道」(対局画面)からも読むので、軽いモジュールに分けている。
export { PROBLEM_PROGRESS_KEY, loadProblemProgress, recordProblemSolved, saveProblemProgress } from "./problem-progress.mjs";
