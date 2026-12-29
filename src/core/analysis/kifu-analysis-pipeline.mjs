import {
  analyzedMoveLoss,
  classifyAnalyzedMove,
  formatAnalysisScore,
  scoreForBlack,
  scoreToGraphValue,
} from "./kifu-analysis.mjs";
import {
  GOD_HUMAN_PROBABILITY, GOD_MOVE_SACRIFICE_MIN_WINRATE_GAP, STRONG_HUMAN_RATING,
  capGodMoves, judgeGodMove, judgeGodMoveByHuman, moveContext, winRate,
} from "../coach/god-move.mjs";
import { HABU_MAGIC_LIMIT, HABU_MAGIC_NAME, MAGIC_LOOSE, judgeHabuMagic, magicShape } from "../coach/habu-magic.mjs";
import { Position } from "tsshogi";
import { enumerateLegalMoves, STANDARD_SFEN } from "../../board/game-state";
import { uglyMove } from "../coach/ugly-move.mjs";

/** 指した手の文脈(当たり前の手・捨て駒)と、人の目に悪く見える手の種類(docs/design/magic-move-design.mdの4章)。 */
function contextWithUgly(steps, ply) {
  const sfen = steps[ply - 1].sfen;
  const usi = steps[ply].lastMove;
  const context = moveContext(sfen, usi, steps[ply - 1].lastMove);
  let ugly = [];
  try {
    ugly = uglyMove(sfen, usi, { history: steps.slice(1, ply).map((step) => step.lastMove), context }).kinds;
  } catch {
    ugly = [];
  }
  return { ...context, ugly };
}

/**
 * 棋譜解析を3段階で行う。対局後の振り返りと、図鑑の代表局の解析で共通に使う。
 * 1. scan: 全局面をMultiPV 2で軽く読む。終局側から逆順に読み、置換表を前の局面へ引き継ぐ。
 * 2. review: 怪しい手(損が大きい手、詰みが絡む手)と、次善手との差が大きい最善手の前後を読み直す。
 * 3. focus: 神の一手の候補と大きな悪手の前後を、さらに深く読む。
 * 神の一手の「浅い読みでは見えない」の判定には、対局中の褒め言葉と同じ浅い読み(shallow)を使う。
 * 浅い読みは、次善手との差が神の一手になりうる局面だけで行う。深い読みの結果が置換表に残っていると
 * 浅い読みでも良い手が見えてしまうため、浅い読みでは置換表を消して(fresh)から読ませる。
 *
 * 人間の指し手の予測(predict)を渡すと、神の一手の判定を「強い人がその手を選ぶ確率」で行い、羽生マジックも選ぶ
 * (docs/design/magic-move-design.mdの10章)。予測は、scanの結果から候補になった手だけに使い、reviewと同時に進める。
 * 確率の低い候補は、focusで「人が指しそうな手」と並べて読む(humanRead)。予測できなかった手は、今までの判定で決める。
 *
 * 局面ごとに、探索量の違う読み(reads)をすべて残す。グラフには最も深い読みを使い、
 * 指し手の損は、前後の局面に共通する最も深い探索量の読みどうしで比べる(深さの違う評価値を比べない)。
 *
 * lanesは探索関数の配列。1つの関数が1つのエンジンを使い、関数ごとに同時に1局面ずつ読む。
 * 探索関数は(sfen, { nodes, multiPv, maxTimeMs, fresh }, ply)を受け取り、{ candidates }を返す。
 * freshが真なら、置換表を消してから読む(USIのusinewgame)。
 * plyは局面の手数。千日手の判定に初期局面からの手順が要るエンジンでは、plyから手順を作って読ませる。
 * 評価値は手番側から見た値(USIのscoreのまま)。
 */

/**
 * 段階ごとの探索量。nodesは1局面あたり。maxTimeMsは遅い端末で止まらないための上限。
 * scanはMultiPV 2で読み、最善手を指した局面の次善手との差を見積もる。
 * reviewでは、損がlossThreshold以上の手と、次善手との差が勝率でgapThresholdポイント以上ある最善手を読み直す。
 * focusでは、神の一手の候補をgodLimit手、悪手以上をbadLimit手まで深く読む。
 */
export const STAGED_ANALYSIS_PLANS = Object.freeze({
  desktop: Object.freeze({
    scan: { nodes: 20000, maxTimeMs: 1500, multiPv: 2 },
    review: { nodes: 80000, maxTimeMs: 3000, lossThreshold: 80, gapThreshold: 4 },
    focus: { nodes: 500000, maxTimeMs: 8000, godLimit: 3, badLimit: 2, magicLimit: 2 },
    shallow: { nodes: 1200, maxTimeMs: 150, multiPv: 3, fresh: true },
  }),
  // スマホは同時に読めるエンジンが1〜2つなので、読み直しを損の大きい手に絞る。
  mobile: Object.freeze({
    scan: { nodes: 6000, maxTimeMs: 1000, multiPv: 2 },
    review: { nodes: 15000, maxTimeMs: 2000, lossThreshold: 150, gapThreshold: 6 },
    focus: { nodes: 150000, maxTimeMs: 6000, godLimit: 2, badLimit: 1, magicLimit: 2 },
    shallow: { nodes: 600, maxTimeMs: 100, multiPv: 3, fresh: true },
  }),
});

/** 解析の段階の表示名。 */
export const ANALYSIS_STAGE_LABELS = Object.freeze({
  scan: "全体を確認",
  review: "怪しい手を読み直し",
  focus: "大事な局面を深読み",
});

function comparable(score) {
  if (score?.type === "cp" && Number.isFinite(score.value)) return score.value;
  if (score?.type === "mate" && Number.isFinite(score.value)) {
    if (score.value > 0) return 100000 - score.value;
    if (score.value < 0) return -100000 + Math.abs(score.value);
  }
  return undefined;
}

const sideToMove = (sfen) => (sfen.split(" ")[1] === "w" ? "white" : "black");
const rankOf = (candidates, rank) => candidates?.find((candidate) => candidate.rank === rank);

/** 局面の読みの一覧。古い形({ deep, nodes, multiPv })の結果も読みとして扱う。 */
function readsOf(result) {
  if (result?.reads) return result.reads;
  return result?.deep ? [{ nodes: result.nodes ?? 0, multiPv: result.multiPv ?? 1, candidates: result.deep }] : [];
}

/** 最も深い読み。withSecondなら次善手まである読みに限る。 */
function deepestRead(result, withSecond = false) {
  return readsOf(result)
    .filter(({ candidates }) => rankOf(candidates, 1) && (!withSecond || rankOf(candidates, 2)))
    .reduce((deepest, read) => (!deepest || read.nodes > deepest.nodes ? read : deepest), null);
}

/** 前後の局面に共通する、最も深い探索量の読みの組。共通の探索量がなければ、それぞれの最も深い読み。 */
function pairedReads(before, after) {
  const afterReads = readsOf(after).filter(({ candidates }) => rankOf(candidates, 1));
  const shared = readsOf(before)
    .filter(({ candidates, nodes }) => rankOf(candidates, 1) && afterReads.some((read) => read.nodes === nodes))
    .reduce((deepest, read) => (!deepest || read.nodes > deepest.nodes ? read : deepest), null);
  if (!shared) return { before: deepestRead(before), after: deepestRead(after) };
  return { before: shared, after: afterReads.find(({ nodes }) => nodes === shared.nodes) };
}

/** 読みの最善手と次善手の勝率差(ポイント)。次善手がなければundefined。 */
function winRateGap(read) {
  const best = rankOf(read?.candidates, 1);
  const second = rankOf(read?.candidates, 2);
  return best && second ? winRate(best.score) - winRate(second.score) : undefined;
}

/**
 * ply手目の手(steps[ply - 1]からsteps[ply]への手)の損と、最善手を指したか。
 * 損は指した側から見た評価値の下がり幅で、前後の局面に共通する探索量の読みで比べる。どちらかが未解析ならnull。
 */
export function moveFacts(steps, results, ply) {
  const pair = pairedReads(results[ply - 1], results[ply]);
  const beforeBest = rankOf(pair.before?.candidates, 1);
  const afterBest = rankOf(pair.after?.candidates, 1);
  const before = comparable(beforeBest?.score);
  const after = comparable(afterBest?.score);
  if (before === undefined || after === undefined) return null;
  // afterは相手の手番から見た値なので、指した側から見ると符号が逆になる。
  return {
    loss: Math.max(0, before + after),
    beforeRate: winRate(beforeBest.score),
    afterRate: 100 - winRate(afterBest.score),
    playedBest: beforeBest.move === steps[ply].lastMove,
    mate: beforeBest.score?.type === "mate" || afterBest.score?.type === "mate",
  };
}

/** 予測の読み込みを待つあいだに解析をやめたら、待たずにnullで抜ける。 */
async function unlessCancelled(promise, isCancelled) {
  let timer;
  const cancelled = new Promise((resolve) => {
    timer = setInterval(() => { if (isCancelled()) resolve(null); }, 200);
  });
  try {
    return await Promise.race([promise, cancelled]);
  } finally {
    clearInterval(timer);
  }
}

/** 予測を使わない序盤の手数(平手の初めから指した対局だけ)。定跡の珍しい手を、神の一手と呼ばないため。 */
const HUMAN_OPENING_PLIES = 20;
/** scanの浅い読みのぶれを見込んで、最善手との勝率の差がこれ以内の手を、神の一手の候補として予測にかける。 */
const GOD_SCAN_MARGIN = 10;
const GOD_SCAN_MIN_RATE = 30;
/** 人が指しそうな手を並べて読むときの、手の数と探索量の上限(深い解析の段でも、ここまで)。 */
const HUMAN_READ_MOVES = 6;
const HUMAN_READ_MAX_NODES = 1500000;
const HUMAN_READ_MAX_MS = 10000;

/** 強い人がply手目の手を選ぶ確率。予測していなければundefined。 */
const humanChance = (results, ply) => results[ply - 1]?.human?.played;

/** 予測にかける手の手数。神の一手の候補(損の小さい手)と、羽生マジックの形をした手・そのあとの相手の間違い。 */
export function selectHumanPlies(steps, results, contexts) {
  const plies = new Set();
  const factsAt = (ply) => (ply < steps.length ? moveFacts(steps, results, ply) : null);
  const from = steps[0]?.sfen === STANDARD_SFEN ? HUMAN_OPENING_PLIES + 1 : 1;
  for (let ply = from; ply < steps.length; ply += 1) {
    const facts = factsAt(ply);
    if (!facts || contexts[ply]?.trivial) continue;
    const second = rankOf(deepestRead(results[ply - 1], true)?.candidates, 2);
    // どの手でも勝つ局面(次善手でもほぼ勝ち)では、見つけた得がない。
    const decided = second && winRate(second.score) >= 99;
    if (!decided && facts.afterRate >= GOD_SCAN_MIN_RATE && facts.beforeRate - facts.afterRate <= GOD_SCAN_MARGIN) plies.add(ply);
    const shape = magicShape(ply, factsAt, MAGIC_LOOSE);
    if (shape) for (const at of [ply, ...shape.slips.map((slip) => slip.ply)]) plies.add(at);
  }
  return [...plies].sort((left, right) => left - right);
}

/** 確率が低くて、深く読む価値のある手。神の一手の候補は確率の低い順、羽生マジックの候補は形勢の動いた順。 */
export function selectHumanFocus(steps, results, contexts, { godLimit = 3, magicLimit = 2 } = {}) {
  const factsAt = (ply) => (ply < steps.length ? moveFacts(steps, results, ply) : null);
  const byHuman = steps.map((_, ply) => ply).filter((ply) => ply > 0 && contexts[ply]?.judge === "human");
  const magic = byHuman
    .map((ply) => ({ ply, found: judgeHabuMagic(ply, factsAt, (at) => humanChance(results, at), MAGIC_LOOSE) }))
    .filter(({ found }) => found)
    .sort((left, right) => right.found.swing - left.found.swing)
    .slice(0, magicLimit);
  const god = byHuman
    .filter((ply) => {
      const facts = factsAt(ply);
      return humanChance(results, ply) < GOD_HUMAN_PROBABILITY && facts
        && facts.afterRate >= GOD_SCAN_MIN_RATE && facts.beforeRate - facts.afterRate <= GOD_SCAN_MARGIN;
    })
    .sort((left, right) => humanChance(results, left) - humanChance(results, right))
    .slice(0, godLimit);
  return { god, magic: magic.map(({ ply, found }) => ({ ply, revealPly: found.revealPly })) };
}

/** 予測を使った神の一手の判定。人が指しそうな手と並べて読むまでは、名前を付けない。 */
function godByHuman(steps, results, ply) {
  const before = results[ply - 1];
  if (!before?.humanRead || !before.human) return null;
  const after = rankOf(deepestRead(results[ply])?.candidates, 1);
  return judgeGodMoveByHuman({
    move: steps[ply].lastMove,
    probability: before.human.played,
    ownRate: after ? 100 - winRate(after.score) : undefined,
    human: before.human.top,
    candidates: before.humanRead,
    engineBest: rankOf(deepestRead(before)?.candidates, 1),
    firstLook: rankOf(readsOf(before).reduce((first, read) => (!first || read.nodes < first.nodes ? read : first), null)?.candidates, 1),
  });
}

/** 羽生マジックの手に印を付ける。もとの種類(疑問手・悪手)はbaseに残し、悪手の数を数える所が使う。 */
function markHabuMagic(points, steps, results, contexts) {
  const factsAt = (ply) => (ply < steps.length ? moveFacts(steps, results, ply) : null);
  const found = points
    .filter(({ ply, annotation }) => annotation && contexts[ply]?.magicRead)
    .map(({ ply }) => ({ ply, magic: judgeHabuMagic(ply, factsAt, (at) => humanChance(results, at)) }))
    .filter(({ magic }) => magic)
    .sort((left, right) => right.magic.swing - left.magic.swing)
    .slice(0, HABU_MAGIC_LIMIT);
  if (!found.length) return points;
  return points.map((point) => {
    // 形勢が良くなった手には、どの手が羽生マジックだったかを残す(名前はここで明かす)。
    const reveal = found.find(({ magic }) => magic.revealPly === point.ply);
    if (reveal) return { ...point, magicFrom: reveal.ply };
    const hit = found.find(({ ply }) => ply === point.ply);
    return hit ? {
      ...point,
      annotation: {
        ...point.annotation, kind: "magic", label: HABU_MAGIC_NAME, base: point.annotation.kind,
        probability: hit.magic.probability, revealPly: hit.magic.revealPly,
      },
    } : point;
  });
}

/** 次善手との差が、神の一手(捨て駒の緩い基準)になりうる局面か。浅い読みが要るかを決める。 */
function needsShallow(steps, results, ply) {
  const read = deepestRead(results[ply], true);
  if (rankOf(read?.candidates, 1)?.move !== steps[ply + 1]?.lastMove) return false;
  return winRateGap(read) >= GOD_MOVE_SACRIFICE_MIN_WINRATE_GAP;
}

/** 次に指された手が、その局面の最も深い読みの最善手か。次善手との差を測るため、読み直しでもMultiPV 2にする。 */
function nextMoveIsBest(steps, results, ply) {
  return Boolean(steps[ply + 1]) && rankOf(deepestRead(results[ply])?.candidates, 1)?.move === steps[ply + 1].lastMove;
}

/**
 * 読み直す局面と、必要なMultiPV。返り値は「局面の手数→MultiPV」。
 * 損が大きい手と詰みが絡む手の前後と、次善手との差が大きい最善手(誰でも指す手を除く)の前後を選ぶ。
 * 次善手との差が分からない(scanがMultiPV 1)ときは、最善手をすべて読み直す。
 */
export function selectReviewPlies(steps, results, contexts, { lossThreshold = 150, gapThreshold = 4 } = {}) {
  const plies = new Map();
  const add = (ply, multiPv) => plies.set(ply, Math.max(multiPv, plies.get(ply) ?? 1));
  for (let ply = 1; ply < steps.length; ply += 1) {
    const facts = moveFacts(steps, results, ply);
    if (!facts) continue;
    if (facts.playedBest) {
      const gap = winRateGap(deepestRead(results[ply - 1], true));
      if (!contexts[ply]?.trivial && !(gap < gapThreshold)) {
        add(ply - 1, 2);
        add(ply, 1);
      }
    } else if (facts.loss >= lossThreshold || facts.mate) {
      // 読み直すと指した手が最善手に変わることがあるので、次善手との差も測れるようMultiPV 2で読む。
      add(ply - 1, 2);
      add(ply, 1);
    }
  }
  return plies;
}

/**
 * 深く読み直す局面。神の一手の候補(強さ順)と、損の大きい悪手(損の順)の前後を選ぶ。
 * 同じ探索量の読みで「最善手を指したのに損が大きい」手は読みが不安定なので、悪手と同じ枠で読み直す。
 */
export function selectFocusPlies(points, { godLimit = 4, badLimit = 4 } = {}, steps = [], results = []) {
  const plies = new Map();
  const add = (ply, multiPv) => plies.set(ply, Math.max(multiPv, plies.get(ply) ?? 1));
  const god = points
    .filter(({ annotation }) => annotation?.kind === "brilliant" || annotation?.godCandidate)
    .sort((left, right) => (right.annotation.strength ?? 0) - (left.annotation.strength ?? 0))
    .slice(0, godLimit);
  const unstable = (ply) => {
    const facts = ply > 0 && results.length ? moveFacts(steps, results, ply) : null;
    return Boolean(facts?.playedBest && facts.loss >= 300);
  };
  const bad = points
    .filter(({ ply, annotation }) => annotation?.kind === "blunder" || annotation?.kind === "mistake" || unstable(ply))
    .sort((left, right) => (
      Number(unstable(right.ply)) - Number(unstable(left.ply)) || (right.annotation?.loss ?? 0) - (left.annotation?.loss ?? 0)
    ))
    .slice(0, badLimit);
  for (const { ply } of god) {
    add(ply - 1, 2);
    add(ply, 1);
  }
  for (const { ply } of bad) {
    add(ply - 1, 2);
    add(ply, 1);
  }
  return plies;
}

/**
 * 局面の列を、探索関数ごとに連続した区間へ分け、区間の中を終局側から読ませる。
 * 早く終わった探索関数は、残りの最も多い区間の序盤側を引き取る。
 */
async function runScan(plies, lanes, runJob) {
  const size = Math.ceil(plies.length / lanes.length);
  const queues = lanes.map((_, index) => plies.slice(index * size, (index + 1) * size).reverse());
  await Promise.all(lanes.map(async (lane, index) => {
    for (;;) {
      let ply = queues[index].shift();
      if (ply === undefined) {
        const donor = queues.reduce((most, queue) => (queue.length > most.length ? queue : most), []);
        ply = donor.pop();
      }
      if (ply === undefined) return;
      if (!(await runJob(lane, ply))) return;
    }
  }));
}

/** 局面を終局側から順に、空いた探索関数へ渡す。 */
async function runQueue(plies, lanes, runJob) {
  const queue = [...plies].sort((left, right) => right - left);
  await Promise.all(lanes.map(async (lane) => {
    for (let ply = queue.shift(); ply !== undefined; ply = queue.shift()) {
      if (!(await runJob(lane, ply))) return;
    }
  }));
}

/**
 * 次善手の評価値を、比べる読みの最善手の評価値に合わせて置き直す。
 * 次善手まである読みが別の探索量のときは、その読みでの最善手との差を保つ。
 */
function alignedSecondScore(pairRead, secondRead) {
  const second = rankOf(secondRead?.candidates, 2)?.score;
  if (!second || !pairRead || secondRead === pairRead) return second;
  const pairBest = rankOf(pairRead.candidates, 1)?.score;
  const secondBest = rankOf(secondRead.candidates, 1)?.score;
  if (pairBest?.type !== "cp" || secondBest?.type !== "cp" || second.type !== "cp") return second;
  return { type: "cp", value: pairBest.value - (secondBest.value - second.value) };
}

/**
 * 棋力診断(skill-estimate.mjs)に使う1手の損。指した手が、着手前の読みのいちばん良い手なら0、2番目の手なら
 * 同じ読みの中の1番目と2番目の差にする。着手前と着手後を別々に読んだ評価値の差(loss)は、読みのぶれで
 * 最善手でも損が出るため。読みの候補にない手は、そのままlossを使う(docs/design/skill-measure-design.mdの7章)。
 */
function readLoss(read, playedMove, loss) {
  const best = rankOf(read?.candidates, 1);
  if (best?.move === playedMove) return 0;
  const second = rankOf(read?.candidates, 2);
  const bestScore = comparable(best?.score);
  const secondScore = comparable(second?.score);
  if (second?.move === playedMove && bestScore !== undefined && secondScore !== undefined) return Math.max(0, bestScore - secondScore);
  return loss;
}

/**
 * 段階解析の結果から、グラフの点と指し手の判定を作る。神の一手は上位3手に絞る。
 * steps[ply]は{ sfen, lastMove, label }。labelは「▲7六歩」のような指し手の表記。
 */
export function analysisPointsFromResults(steps, results, contexts = []) {
  const points = [];
  for (let ply = 0; ply < steps.length; ply += 1) {
    const read = deepestRead(results[ply]);
    const best = rankOf(read?.candidates, 1);
    const side = sideToMove(steps[ply].sfen);
    const score = scoreForBlack(best?.score, side);
    const graphValue = scoreToGraphValue(score);
    if (!score || graphValue === undefined) continue;
    const previous = points.at(-1);
    const before = results[ply - 1];
    const judged = ply > 0 && previous?.ply === ply - 1 && before;
    let annotation = null;
    let moveMeasure = null;
    if (judged) {
      const context = contexts[ply] ?? contextWithUgly(steps, ply);
      const beforeSide = sideToMove(steps[ply - 1].sfen);
      const pair = pairedReads(before, results[ply]);
      const secondRead = deepestRead(before, true);
      const beforeBestScore = scoreForBlack(rankOf(pair.before?.candidates, 1)?.score, beforeSide);
      const afterScore = scoreForBlack(rankOf(pair.after?.candidates, 1)?.score, side);
      const measured = analyzedMoveLoss({ mover: beforeSide, beforeBestScore, afterScore });
      if (measured) moveMeasure = { mover: beforeSide, ...measured, measureLoss: readLoss(deepestRead(before), steps[ply].lastMove, measured.loss) };
      annotation = classifyAnalyzedMove({
        ply,
        mover: beforeSide,
        playedMove: steps[ply].lastMove,
        bestMove: rankOf(pair.before?.candidates, 1)?.move,
        beforeBestScore: scoreForBlack(rankOf(pair.before?.candidates, 1)?.score, beforeSide),
        beforeSecondScore: scoreForBlack(alignedSecondScore(pair.before, secondRead), beforeSide),
        afterScore: scoreForBlack(rankOf(pair.after?.candidates, 1)?.score, side),
        godMove: context.judge === "pending" ? null : context.judge === "human" ? godByHuman(steps, results, ply) : judgeGodMove({
          move: steps[ply].lastMove,
          deepCandidates: secondRead?.candidates ?? [],
          shallowCandidates: before.shallow ?? [],
          trivial: context.trivial,
          obvious: context.obvious,
          sacrifice: context.sacrifice,
          ugly: context.ugly,
        }),
      });
    }
    points.push({
      ply,
      graphValue,
      label: ply === 0 ? "開始局面" : `${ply}手目 ${steps[ply].label || steps[ply].lastMove}`,
      scoreLabel: formatAnalysisScore(score),
      bestMove: best?.move,
      pv: best?.pv ?? [],
      score,
      secondScore: scoreForBlack(rankOf(deepestRead(results[ply], true)?.candidates, 2)?.score, side),
      annotation,
      // その手の評価値の損と着手前の形勢。棋力診断(skill-estimate.mjs)が使う。
      moveMeasure,
    });
  }
  return markHabuMagic(capGodMoves(points), steps, results, contexts);
}

/**
 * 棋譜を3段階で解析し、局面ごとの結果({ reads, shallow })の配列を返す。readsは{ nodes, multiPv, candidates }の配列。
 * 途中経過はonResultsへ渡す(結果の配列は同じものを更新する)。onProgressには段階と、その段階の進み具合を渡す。
 * isCancelledが真になったら、読み終えた局面までで止める。
 * @param {{
 *   steps: { sfen: string, lastMove: string, label?: string }[],
 *   lanes: ((sfen: string, options: { nodes: number, multiPv: number, maxTimeMs: number, fresh?: boolean, searchMoves?: string[] }, ply: number) => Promise<{ candidates?: any[] }>)[],
 *   plan?: typeof STAGED_ANALYSIS_PLANS.desktop,
 *   stages?: ("scan" | "review" | "focus")[],
 *   results?: any[],
 *   isCancelled?: () => boolean,
 *   predict?: ((input: { initialSfen: string, moves: string[], rating: number, legalMoves: string[] }) => Promise<{ usi: string, probability: number }[] | null>) | null,
 *   onResults?: (results: any[], contexts: any[]) => void,
 *   onProgress?: (progress: { stage: string, done: number, total: number }) => void,
 * }} options
 * predictは人間の指し手の予測。使えないときはnullを返す(その手は今までの判定で決める)。
 * resultsに前回の結果を渡すと、読み終えた探索量の局面は読み直さない(図鑑の「深く解析」)。
 */
export async function analyzeKifuStaged({
  steps,
  lanes,
  plan = STAGED_ANALYSIS_PLANS.desktop,
  stages = ["scan", "review", "focus"],
  results = [],
  isCancelled = () => false,
  predict = null,
  onResults = () => {},
  onProgress = () => {},
}) {
  if (!lanes?.length) throw new Error("探索関数がありません");
  const usesHuman = Boolean(predict) && stages.includes("focus");
  // judgeは神の一手の決め方。pendingは予測を待っている(名前を付けない)、humanは予測で決める、なければ今までの判定。
  const contexts = steps.map((step, ply) => (
    ply > 0 ? { ...contextWithUgly(steps, ply), ...(usesHuman ? { judge: "pending" } : {}) } : null
  ));
  let progress = { stage: "", done: 0, total: 0 };
  const report = () => onProgress({ ...progress });
  /** その探索量・MultiPVで読み終えているか。 */
  const hasRead = (ply, nodes, multiPv) => readsOf(results[ply]).some((read) => read.nodes >= nodes && read.multiPv >= multiPv);

  /** 局面を読み、探索量ごとの読みとして残す。同じ探索量の読みは置き換える。 */
  const search = (budget, multiPvFor) => async (lane, ply) => {
    if (isCancelled()) return false;
    const multiPv = Math.max(multiPvFor(ply), nextMoveIsBest(steps, results, ply) ? 2 : 1);
    const { candidates = [] } = await lane(steps[ply].sfen, { nodes: budget.nodes, multiPv, maxTimeMs: budget.maxTimeMs }, ply);
    if (isCancelled()) return false;
    if (rankOf(candidates, 1)) {
      const reads = readsOf(results[ply]).filter((read) => read.nodes !== budget.nodes);
      results[ply] = {
        ...results[ply], reads: [...reads, { nodes: budget.nodes, multiPv, candidates }], shallow: results[ply]?.shallow ?? null,
      };
    }
    progress.done += 1;
    report();
    onResults(results, contexts);
    return true;
  };

  /** 神の一手になりうる局面だけ、褒め言葉と同じ浅い読みをする。 */
  const shallowPass = async () => {
    const plies = steps.map((_, ply) => ply)
      .filter((ply) => results[ply] && !results[ply].shallow && !contexts[ply + 1]?.judge && needsShallow(steps, results, ply));
    await runQueue(plies, lanes, async (lane, ply) => {
      if (isCancelled()) return false;
      const { candidates = [] } = await lane(steps[ply].sfen, plan.shallow, ply);
      if (isCancelled()) return false;
      results[ply] = { ...results[ply], reads: readsOf(results[ply]), shallow: candidates };
      return true;
    });
    onResults(results, contexts);
  };

  /** 選んだ局面のうち、まだその探索量で読んでいない局面を読む。 */
  const deepen = async (stage, plies, budget) => {
    for (const [ply, multiPv] of plies) if (hasRead(ply, budget.nodes, multiPv)) plies.delete(ply);
    progress = { stage, done: 0, total: plies.size };
    report();
    await runQueue([...plies.keys()], lanes, search(budget, (ply) => plies.get(ply)));
  };

  /**
   * 候補の手に、強い人がその手を選ぶ確率を付ける。1手ずつ順に予測する(予測の窓口は1つなので)。
   * 読み直すと形が変わり、確率の要る手も変わるので、読み直すたびに足りない手だけを足す(△3六歩のように、相手の間違いが後から見える手)。
   */
  let humanFailed = false;
  const humanPass = async () => {
    const moves = steps.slice(1).map((step) => step.lastMove);
    const wanted = new Set(selectHumanPlies(steps, results, contexts));
    for (const ply of wanted) {
      if (isCancelled() || humanFailed) return;
      if (results[ply - 1].human) continue;
      let predictions = null;
      try {
        predictions = await unlessCancelled(predict({
          initialSfen: steps[0].sfen, moves: moves.slice(0, ply - 1), rating: STRONG_HUMAN_RATING,
          legalMoves: enumerateLegalMoves(Position.newBySFEN(steps[ply - 1].sfen)).map(({ usi }) => usi),
        }), isCancelled);
      } catch {
        predictions = null;
      }
      if (isCancelled()) return;
      const played = predictions?.find(({ usi }) => usi === moves[ply - 1])?.probability;
      if (!Number.isFinite(played)) {
        // 予測が動かない端末では、全部の手を今までの判定にそろえる(1局の中で決め方を混ぜない)。
        humanFailed = true;
        break;
      }
      results[ply - 1] = { ...results[ply - 1], human: { played, top: predictions.slice(0, HUMAN_READ_MOVES) } };
    }
    for (const context of contexts) if (context) context.judge = humanFailed ? undefined : "human";
  };

  /** 神の一手の候補を、人が指しそうな手と並べて読む。 */
  const humanReadPass = async (plies, budget) => {
    await runQueue(plies.map((ply) => ply - 1).filter((ply) => !results[ply].humanRead), lanes, async (lane, ply) => {
      if (isCancelled()) return false;
      const best = rankOf(deepestRead(results[ply])?.candidates, 1)?.move;
      const searchMoves = [...new Set([steps[ply + 1].lastMove, ...results[ply].human.top.map(({ usi }) => usi), best])].filter(Boolean);
      const { candidates = [] } = await lane(steps[ply].sfen, {
        nodes: Math.min(budget.nodes, HUMAN_READ_MAX_NODES), maxTimeMs: Math.min(budget.maxTimeMs, HUMAN_READ_MAX_MS),
        multiPv: searchMoves.length, searchMoves,
      }, ply);
      if (isCancelled()) return false;
      results[ply] = { ...results[ply], humanRead: candidates.map(({ move, score }) => ({ move, score })) };
      return true;
    });
  };

  if (stages.includes("scan")) {
    const multiPv = plan.scan.multiPv ?? 1;
    const plies = steps.map((_, ply) => ply).filter((ply) => !hasRead(ply, plan.scan.nodes, multiPv));
    progress = { stage: "scan", done: 0, total: plies.length };
    report();
    await runScan(plies, lanes, search(plan.scan, () => multiPv));
  }
  const predicting = usesHuman && !isCancelled() ? humanPass() : null;
  if (stages.includes("review") && !isCancelled()) {
    await deepen("review", selectReviewPlies(steps, results, contexts, plan.review), plan.review);
  }
  await predicting;
  if (usesHuman && !isCancelled()) await humanPass();
  if (!isCancelled()) await shallowPass();
  if (stages.includes("focus") && !isCancelled()) {
    const points = analysisPointsFromResults(steps, results, contexts);
    const plies = selectFocusPlies(points, plan.focus, steps, results);
    const human = usesHuman ? selectHumanFocus(steps, results, contexts, plan.focus) : { god: [], magic: [] };
    for (const ply of [...human.god, ...human.magic.flatMap((magic) => [magic.ply, magic.revealPly])]) {
      for (const at of [ply - 1, ply]) plies.set(at, Math.max(plies.get(at) ?? 1, 1));
    }
    if (human.god.length) await humanReadPass(human.god, plan.focus);
    if (!isCancelled()) await deepen("focus", plies, plan.focus);
    if (human.magic.length && !isCancelled()) await humanPass();
    for (const { ply } of human.magic) contexts[ply].magicRead = true;
    if (!isCancelled()) await shallowPass();
  }
  return results;
}
