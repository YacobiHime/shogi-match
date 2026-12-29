import { describe, expect, it } from "vitest";
import { referenceDexEntries, referenceEntryKifu } from "../dex/reference-dex.mjs";
import {
  STAGED_ANALYSIS_PLANS,
  analysisPointsFromResults,
  analyzeKifuStaged,
  moveFacts,
  selectReviewPlies,
} from "./kifu-analysis-pipeline.mjs";

const koyama = referenceEntryKifu(referenceDexEntries("world").find(({ id }) => id === "koyama"));
const cp = (value) => ({ type: "cp", value });

/** 局面ごとに決めた候補を返す探索関数。呼ばれた局面と探索量を記録する。 */
function fakeLane(steps, candidatesFor, calls) {
  return async (sfen, options) => {
    const ply = steps.findIndex((step) => step.sfen === sfen);
    calls.push({ ply, ...options });
    return { candidates: candidatesFor(ply, options) };
  };
}

describe("staged kifu analysis", () => {
  it("reads every position once in the scan with MultiPV 2, from the end of each lane's range", async () => {
    const steps = koyama.steps.slice(0, 9);
    const calls = [];
    const candidates = (ply) => [{ rank: 1, move: "1a1b", score: cp(ply % 2 ? -30 : 30) }];
    const lanes = [fakeLane(steps, candidates, calls), fakeLane(steps, candidates, calls)];
    const results = await analyzeKifuStaged({ steps, lanes, stages: ["scan"] });
    expect(results).toHaveLength(9);
    expect(calls.map(({ ply }) => ply).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(calls.every(({ multiPv, nodes }) => multiPv === 2 && nodes === STAGED_ANALYSIS_PLANS.desktop.scan.nodes)).toBe(true);
    // 2つの区間(0〜4と5〜8)を、それぞれ終局側から読む。
    expect(calls.filter(({ ply }) => ply <= 4).map(({ ply }) => ply)).toEqual([4, 3, 2, 1, 0]);
  });

  it("turns engine scores into black-side graph points and judges each played move", () => {
    const steps = koyama.steps.slice(0, 4);
    // 手番側から見た評価値。2手目の後だけ後手が大きく損をした形にする。
    const results = [50, -40, 1000, -900].map((value) => ({
      reads: [{ nodes: 100, multiPv: 2, candidates: [
        { rank: 1, move: "7g7f", pv: ["7g7f", "3c3d"], score: cp(value) },
        { rank: 2, move: "2g2f", score: cp(value - 10) },
      ] }],
    }));
    const points = analysisPointsFromResults(steps, results);
    // 後手番の局面は符号を反転し、先手から見た値にそろえる。
    expect(points.map(({ graphValue }) => graphValue)).toEqual([50, 40, 1000, 900]);
    expect(points[0].label).toBe("開始局面");
    expect(points[1].label).toBe(`1手目 ${steps[1].label}`);
    expect(points[0].annotation).toBeNull();
    // 先手有利+40から+1000へ変わった2手目（後手の手）は、後手の大きな損として判定する。
    expect(points[2].annotation).toMatchObject({ kind: "mistake", mover: "white" });
  });

  it("measures the loss of a move from the two positions around it", () => {
    const steps = koyama.steps.slice(0, 3);
    const results = [
      { deep: [{ rank: 1, move: steps[1].lastMove, score: cp(100) }] },
      // 後手番から見て+300は、先手から見て-300。先手は100から-300へ400損した。
      { deep: [{ rank: 1, move: "1a1b", score: cp(300) }] },
    ];
    expect(moveFacts(steps, results, 1)).toMatchObject({ loss: 400, playedBest: true, mate: false });
  });

  it("棋力診断の損(measureLoss)は、最善手なら0、2番目の手なら同じ読みの中の差にする(docs/design/skill-measure-design.mdの7章)", () => {
    const steps = koyama.steps.slice(0, 3);
    const read = (first, second, value) => ({ reads: [{ nodes: 100, multiPv: 2, candidates: [
      { rank: 1, move: first, score: cp(value) },
      { rank: 2, move: second, score: cp(value - 70) },
    ] }] });
    // 1手目は読みの1番目の手。着手後の読みとの差(読みのぶれ)で損120に見えても、診断の損は0。
    // 2手目は読みの2番目の手。診断の損は、同じ読みの1番目との差70。
    const results = [read(steps[1].lastMove, "2g2f", 100), read("8c8d", steps[2].lastMove, 20), read("7g7f", "2g2f", 100)];
    const points = analysisPointsFromResults(steps, results);
    expect(points[1].moveMeasure).toMatchObject({ mover: "black", loss: 120, measureLoss: 0 });
    expect(points[2].moveMeasure).toMatchObject({ mover: "white", measureLoss: 70 });
    // 読みの候補にない手は、着手前後の評価値の差のまま。
    const other = analysisPointsFromResults(steps, [read("9g9f", "1g1f", 100), ...results.slice(1)]);
    expect(other[1].moveMeasure.measureLoss).toBe(other[1].moveMeasure.loss);
  });

  it("compares a move's loss only between reads of the same depth", () => {
    const steps = koyama.steps.slice(0, 2);
    const results = [
      { reads: [
        { nodes: 100, multiPv: 2, candidates: [{ rank: 1, move: steps[1].lastMove, score: cp(100) }] },
        { nodes: 1000, multiPv: 2, candidates: [{ rank: 1, move: steps[1].lastMove, score: cp(900) }] },
      ] },
      // 後手番の局面は浅い読みしかない。先手の深い読み(+900)と比べると損に見えるが、浅い読みどうしなら損はない。
      { reads: [{ nodes: 100, multiPv: 1, candidates: [{ rank: 1, move: "1a1b", score: cp(-100) }] }] },
    ];
    expect(moveFacts(steps, results, 1)).toMatchObject({ loss: 0, playedBest: true });
    const points = analysisPointsFromResults(steps, results);
    // グラフは最も深い読みを使う。
    expect(points[0].graphValue).toBe(900);
    expect(points[1].annotation).toBeNull();
  });

  it("re-reads lossy moves and best moves, with MultiPV 2 before each move", () => {
    const steps = koyama.steps.slice(0, 5);
    const results = [
      { deep: [{ rank: 1, move: steps[1].lastMove, score: cp(50) }] },
      { deep: [{ rank: 1, move: "1a1b", score: cp(-40) }] },
      { deep: [{ rank: 1, move: "1a1b", score: cp(40) }] },
      // 3手目で先手が約300損した。
      { deep: [{ rank: 1, move: "1a1b", score: cp(260) }] },
      { deep: [{ rank: 1, move: "1a1b", score: cp(-250) }] },
    ];
    const plies = selectReviewPlies(steps, results, []);
    expect([...plies].sort(([a], [b]) => a - b)).toEqual([[0, 2], [1, 1], [2, 2], [3, 1]]);
  });

  it("finds a god move: deep best with a large gap that the shallow read misses", async () => {
    const steps = koyama.steps.slice(0, 3);
    const calls = [];
    const lane = fakeLane(steps, (ply, { multiPv, nodes }) => {
      const played = steps[ply + 1]?.lastMove ?? "1a1b";
      const best = steps[ply].sfen.split(" ")[1] === "w" ? -600 : 600;
      // 浅い読みでは別の手が最善に見える。
      if (nodes === STAGED_ANALYSIS_PLANS.desktop.shallow.nodes) return [{ rank: 1, move: "9g9f", score: cp(100) }];
      const first = { rank: 1, move: played, pv: [played], score: cp(best) };
      // 先手は、指した手(+600)だけが勝ちにつながり、次善手(0)では互角に戻る。
      return multiPv >= 2 ? [first, { rank: 2, move: "9g9f", score: cp(best - 600) }] : [first];
    }, calls);
    const results = await analyzeKifuStaged({ steps, lanes: [lane] });
    const points = analysisPointsFromResults(steps, results);
    expect(points[1].annotation).toMatchObject({ kind: "brilliant", label: "神の一手" });
    // 神の一手の候補は、最後に深い読み(focus)で読み直している。
    expect(results[0].reads.map(({ nodes }) => nodes)).toContain(STAGED_ANALYSIS_PLANS.desktop.focus.nodes);
    expect(calls.some(({ nodes, multiPv }) => nodes === STAGED_ANALYSIS_PLANS.desktop.shallow.nodes && multiPv === 3)).toBe(true);
  });

  it("keeps reads of every depth and skips positions already read deeply enough", async () => {
    const steps = koyama.steps.slice(0, 6);
    let calls = 0;
    const lane = async () => {
      calls += 1;
      return { candidates: [{ rank: 1, move: "1a1b", score: cp(0) }] };
    };
    const results = [];
    results[2] = { reads: [{ nodes: 9e9, multiPv: 2, candidates: [{ rank: 1, move: "1a1b", score: cp(10) }] }], shallow: null };
    await analyzeKifuStaged({ steps, lanes: [lane], stages: ["scan"], results });
    expect(results[2].reads).toHaveLength(1);
    expect(calls).toBe(5);
    expect(results[3].reads).toEqual([
      { nodes: STAGED_ANALYSIS_PLANS.desktop.scan.nodes, multiPv: 2, candidates: [{ rank: 1, move: "1a1b", score: cp(0) }] },
    ]);

    calls = 0;
    await analyzeKifuStaged({ steps, lanes: [lane], isCancelled: () => calls >= 2 });
    expect(calls).toBe(2);
  });
});

describe("人間の指し手の予測を使う解析(docs/design/magic-move-design.mdの10章)", () => {
  const steps = koyama.steps.slice(30, 44).map((step) => ({ ...step }));
  const focus = STAGED_ANALYSIS_PLANS.desktop.focus.nodes;
  /** ratesは、局面ごとの、1手目を指した側の評価値。手番側の値に直して返す。 */
  const laneFor = (values, calls, bestAt = () => "", humanGap = 900) => fakeLane(steps, (ply, { searchMoves }) => {
    const score = ply % 2 === 0 ? values[ply] : -values[ply];
    if (searchMoves) return searchMoves.map((move, index) => ({ rank: index + 1, move, score: cp(move === steps[ply + 1].lastMove ? score : score - humanGap) }));
    return [{ rank: 1, move: bestAt(ply) || "1a1b", score: cp(score) }, { rank: 2, move: "9a9b", score: cp(score - humanGap) }];
  }, calls);
  const predictWith = (chances, asked = []) => async ({ moves, legalMoves, rating }) => {
    const ply = moves.length + 1;
    asked.push({ ply, rating });
    const played = steps[ply].lastMove;
    const others = legalMoves.filter((usi) => usi !== played).slice(0, 3);
    const chance = chances[ply] ?? 0.5;
    return [{ usi: played, probability: chance }, ...others.map((usi) => ({ usi, probability: (1 - chance) / 3 }))]
      .sort((left, right) => right.probability - left.probability);
  };
  const analyze = async (values, predict, bestAt, humanGap) => {
    const calls = [];
    let contexts = [];
    const results = await analyzeKifuStaged({ steps, lanes: [laneFor(values, calls, bestAt, humanGap)], predict, onResults: (_, latest) => { contexts = latest; } });
    return { calls, points: analysisPointsFromResults(steps, results, contexts) };
  };

  it("人がまず選ばない最善手を神の一手とし、AIの選んだ手と違っていてもよい", async () => {
    const asked = [];
    const { calls, points } = await analyze(steps.map(() => 0), predictWith({ 5: 0.0005 }, asked));
    expect(points[5].annotation).toMatchObject({ kind: "brilliant", label: "神の一手", probability: 0.0005 });
    expect(points.filter(({ annotation }) => annotation?.kind === "brilliant")).toHaveLength(1);
    expect(asked.every(({ rating }) => rating === 2700)).toBe(true);
    // 並べて読むのは、確率の低い手だけ。
    expect(calls.filter(({ searchMoves }) => searchMoves).map(({ ply }) => ply)).toEqual([4]);
  });

  it("勝勢の局面で評価値だけが大きく下がっても、神の一手を悪手と呼ばない(▲5二銀)", async () => {
    // 人が指しそうな手では勝てない局面で、指した手だけが勝ち。評価値は5000から3700へ下がる。
    const { points } = await analyze(steps.map((_, ply) => (ply < 5 ? 5000 : 3700)), predictWith({ 5: 0.00004 }), undefined, 5000);
    expect(points[5].annotation).toMatchObject({ kind: "brilliant" });
  });

  it("羽生マジックは深く読み直してから付け、形勢が良くなった手に印を残す", async () => {
    const values = steps.map((_, ply) => (ply < 3 ? 0 : ply < 6 ? -400 : 900));
    const { calls, points } = await analyze(values, predictWith({ 3: 0.01, 6: 0.4 }));
    expect(points[3].annotation).toMatchObject({ kind: "magic", label: "羽生マジック", base: "dubious", revealPly: 6 });
    expect(points[6].magicFrom).toBe(3);
    for (const ply of [2, 3, 5, 6]) expect(calls.some((call) => call.ply === ply && call.nodes === focus)).toBe(true);
    // 相手の間違いが、強い人ならまず指さない手なら、ただのうっかり。
    const careless = await analyze(values, predictWith({ 3: 0.01, 6: 0.02 }));
    expect(careless.points[3].annotation).toMatchObject({ kind: "dubious" });
  });

  it("読み直して初めて見えた相手の間違いにも、確率を足して羽生マジックと判定する(△3六歩)", async () => {
    // 軽い読みでは自分が5手目にもう一度間違えたように見えて、6手目が候補から外れる。深く読むと間違えていない。
    const shallow = steps.map((_, ply) => (ply < 3 ? 0 : ply < 5 ? -400 : ply < 6 ? -1000 : 900));
    const deep = steps.map((_, ply) => (ply < 3 ? 0 : ply < 6 ? -400 : 900));
    const [quick, slow] = [laneFor(shallow, []), laneFor(deep, [])];
    const lane = (sfen, options) => (options.nodes > STAGED_ANALYSIS_PLANS.desktop.scan.nodes ? slow : quick)(sfen, options);
    let contexts = [];
    const results = await analyzeKifuStaged({ steps, lanes: [lane], predict: predictWith({ 3: 0.01, 6: 0.4 }), onResults: (_, latest) => { contexts = latest; } });
    expect(analysisPointsFromResults(steps, results, contexts)[3].annotation).toMatchObject({ kind: "magic", revealPly: 6 });
  });

  it("予測が使えない端末では、今までの判定のまま解析する", async () => {
    const values = steps.map(() => 0);
    const best = (ply) => steps[ply + 1]?.lastMove ?? "";
    const without = await analyze(values, null, best);
    for (const predict of [async () => null, async () => { throw new Error("読めない"); }]) {
      const fallback = await analyze(values, predict, best);
      expect(fallback.points).toEqual(without.points);
    }
  });

  it("予測を待っているあいだに解析をやめたら、すぐに終わる", async () => {
    let cancelled = false;
    const calls = [];
    const running = analyzeKifuStaged({
      steps, lanes: [laneFor(steps.map(() => 0), calls)], isCancelled: () => cancelled,
      predict: () => { cancelled = true; return new Promise(() => {}); },
    });
    await expect(running).resolves.toBeDefined();
  });
});
