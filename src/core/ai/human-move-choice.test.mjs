import { describe, expect, it, vi } from "vitest";
import { childlikePredictions, chooseHumanMove, humanCandidates, tidyPredictions, tryHumanMove } from "./human-move-choice.mjs";
import { PERSONA_BANDS, POLICY_MAX_LEVEL, POLICY_RATING_RANGE, characterPolicy, grownStrength, policyForLevel } from "./human-policy-levels.mjs";
import { CPU_STRENGTH_PRESETS, getStrengthSearchSettings } from "./strength-settings.mjs";

const START = "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1";
const plain = { level: 15, rating: 0, focus: 1, tau: 0, nodes: 0, greedy: 0, checks: 0, unaware: 0 };
const cp = (value) => ({ type: "cp", value });

describe("候補", () => {
  it("100回に1回も指さない手は、候補にしない", () => {
    const rows = humanCandidates([{ usi: "a", probability: 0.6 }, { usi: "b", probability: 0.3 }, { usi: "c", probability: 0.009 }, { usi: "d", probability: 0.001 }]);
    expect(rows.map(({ usi }) => usi)).toEqual(["a", "b"]);
  });
  it("どの手も薄い局面でも、1手は残す", () => {
    expect(humanCandidates([{ usi: "a", probability: 0.009 }, { usi: "b", probability: 0.008 }])).toHaveLength(1);
  });
});

describe("選び方", () => {
  const predictions = [{ usi: "7g7f", probability: 0.5 }, { usi: "2g2f", probability: 0.3 }, { usi: "9g9f", probability: 0.2 }];
  const legalMoves = predictions.map(({ usi }) => usi);

  it("読まないLvは、確率のとおりに選ぶ", async () => {
    const at = async (r) => (await chooseHumanMove({ predictions, policy: plain, sfen: START, legalMoves, random: () => r })).move;
    expect(await at(0.1)).toBe("7g7f");
    expect(await at(0.6)).toBe("2g2f");
    expect(await at(0.95)).toBe("9g9f");
  });

  it("読むLvは、気づいた大きな損の手をほとんど選ばない", async () => {
    const verify = vi.fn(async (moves) => ({ candidates: moves.map((move, i) => ({ move, rank: i + 1, score: cp(move === "2g2f" ? 50 : -900) })) }));
    const policy = { ...plain, tau: 100, nodes: 1000 };
    for (const r of [0.01, 0.5, 0.99]) {
      const choice = await chooseHumanMove({ predictions, policy, sfen: START, legalMoves, verify, random: () => r });
      expect(choice.move).toBe("2g2f");
    }
    expect(verify).toHaveBeenCalledWith(["7g7f", "2g2f", "9g9f"], 1000);
  });

  it("作戦の手を優先し、損が大きいときは指さない", async () => {
    const search = (score) => ({ move: "7g7f", candidates: [{ rank: 1, move: "7g7f", score: cp(0) }, { rank: 2, move: "9g9f", score: cp(score) }] });
    const input = { predictions, policy: plain, sfen: START, legalMoves, planMove: "9g9f", planScoreLossLimit: 200, random: () => 0.1 };
    expect((await chooseHumanMove({ ...input, search: search(-100) })).move).toBe("9g9f");
    expect((await chooseHumanMove({ ...input, search: search(-600) })).move).toBe("7g7f");
  });

  it("許していない手は選ばない", async () => {
    const choice = await chooseHumanMove({ predictions, policy: plain, sfen: START, legalMoves: ["2g2f"], random: () => 0.1 });
    expect(choice.move).toBe("2g2f");
  });

  it("大損の手を指したら、見落としとして、気づかなかったことを残す", async () => {
    // 5五の飛車がタダで取られる局面で、関係のない手を指す。
    const sfen = "4k4/9/9/4p4/4R4/9/9/9/4K4 b - 1";
    const choice = await chooseHumanMove({ predictions: [{ usi: "5i4i", probability: 1 }], policy: plain, sfen, legalMoves: ["5i4i", "5e5d"],
      search: { move: "5e5d", candidates: [{ rank: 1, move: "5e5d", score: cp(900) }, { rank: 2, move: "5i4i", score: cp(-200) }] }, random: () => 0.5 });
    expect(choice.kind).toBe("oversight");
    expect(choice.oversights.some(({ kind, square }) => kind === "hanging" && square === "5e")).toBe(true);
  });
});

describe("人間の弱さに見えない癖", () => {
  const history = ["6i6h", "3c3d"];
  const sfen = "lnsgkgsnl/1r5b1/pppppp1pp/6p2/9/9/PPPPPPPPP/1B1G3R1/LNS1KGSNL b - 3";
  it("直前の自分の手を戻すだけの手は選びにくい", () => {
    const base = [{ usi: "6h6i", probability: 0.5 }, { usi: "7g7f", probability: 0.5 }];
    const [first, second] = tidyPredictions(base, { sfen, moveHistory: history, rating: -1500 });
    expect(first.usi).toBe("7g7f");
    expect(second.probability).toBeLessThan(0.1);
    expect(tidyPredictions(base, { sfen, moveHistory: history, rating: 1800 })).toBe(base);
  });
  it("角の不成は、成る手に合わせる", () => {
    const board = "lnsgkgsnl/1r5b1/pppppp1pp/6p2/9/2P6/PP1PPPPPP/1B5R1/LNSGKGSNL b - 3";
    const tidy = new Map(tidyPredictions([{ usi: "8h2b", probability: 0.6 }, { usi: "8h2b+", probability: 0.4 }], { sfen: board, moveHistory: [], rating: -1500 })
      .map(({ usi, probability }) => [usi, probability]));
    expect(tidy.get("8h2b+")).toBe(1);
    expect(tidy.get("8h2b")).toBe(0);
  });
});

describe("覚えたての子供らしさ", () => {
  // 先手の飛車が5四の歩に当てられていて、2三の金がタダで取れる。
  const sfen = "8k/9/7g1/4p4/4R4/9/9/7R1/K8 b - 1";
  const base = [{ usi: "5e9e", probability: 0.5 }, { usi: "2h2c+", probability: 0.2 }, { usi: "9i8h", probability: 0.3 }];
  const child = (extra) => new Map(childlikePredictions(base, sfen, { greedy: 0, checks: 0, unaware: 0, ...extra }).map(({ usi, probability }) => [usi, probability]));

  it("取れる駒を取りたがる", () => expect(child({ greedy: 1 }).get("2h2c+")).toBeGreaterThan(0.3));
  it("取られそうな駒を逃がす手を選びにくい", () => expect(child({ unaware: 2 }).get("5e9e")).toBeLessThan(0.3));
  it("子供らしさのないLvでは、何も変えない", () => expect(childlikePredictions(base, sfen, { greedy: 0, checks: 0, unaware: 0 })).toBe(base));
});

describe("Lvごとの値", () => {
  it("人物像の帯は、Lv0〜50をすき間も重なりもなく分ける", () => {
    expect(PERSONA_BANDS.flatMap(({ from, to }) => Array.from({ length: to - from + 1 }, (_, i) => from + i))).toEqual(CPU_STRENGTH_PRESETS.map(({ level }) => level));
    expect(policyForLevel(PERSONA_BANDS[0].to).unaware).toBeGreaterThan(0);
    expect(policyForLevel(PERSONA_BANDS[1].from).unaware).toBe(0);
  });

  it("Lv0〜44は予測で指し、上の6つのLvは今までどおり", () => {
    for (const { level, value } of CPU_STRENGTH_PRESETS) {
      expect(Boolean(getStrengthSearchSettings(value).policy)).toBe(level <= POLICY_MAX_LEVEL);
    }
    expect(getStrengthSearchSettings(CPU_STRENGTH_PRESETS[50].value)).toMatchObject({ nodes: 540000, searchThreads: 2, multiPv: 1, bestMoveRate: 1 });
  });

  it("Lvが上がるほど、棋力が下がったり読みが浅くなったりしない(子供らしさのないLvから)", () => {
    let last = policyForLevel(9);
    for (let level = 10; level <= POLICY_MAX_LEVEL; level += 1) {
      const next = policyForLevel(level);
      expect(next.rating).toBeGreaterThanOrEqual(last.rating);
      expect(next.nodes).toBeGreaterThanOrEqual(last.nodes);
      if (last.tau) expect(next.tau).toBeLessThanOrEqual(last.tau);
      last = next;
    }
  });

  it("大会の棋士は、いちばん下のLvでも覚えたての子供にしない", () => {
    expect(policyForLevel(1).unaware).toBeGreaterThan(0);
    expect(grownStrength({ policy: policyForLevel(1) }).policy).toMatchObject({ level: 1, greedy: 0, checks: 0, unaware: 0 });
    const top = getStrengthSearchSettings(CPU_STRENGTH_PRESETS[50].value);
    expect(grownStrength(top)).toBe(top);
  });

  it("手堅い棋士は棋力の値が上がり、うっかりの棋士は下がる", () => {
    const base = characterPolicy(policyForLevel(20), {});
    expect(characterPolicy(policyForLevel(20), { steady: 1 }).rating).toBeGreaterThan(base.rating);
    expect(characterPolicy(policyForLevel(20), { overlook: 1 }).rating).toBeLessThan(base.rating);
    expect(characterPolicy(policyForLevel(1), { overlook: 2 }).rating).toBeGreaterThanOrEqual(POLICY_RATING_RANGE.min);
  });
});

describe("予測が使えないとき", () => {
  const strength = getStrengthSearchSettings(30000);
  it("nullを返して、今までの選び方に任せる", async () => {
    const input = { strength, sfen: START, legalMoves: ["7g7f"], moveHistory: [] };
    expect(await tryHumanMove({ ...input, predict: null })).toBeNull();
    expect(await tryHumanMove({ ...input, predict: async () => null })).toBeNull();
    expect(await tryHumanMove({ ...input, strength: getStrengthSearchSettings(480000), predict: async () => [{ usi: "7g7f", probability: 1 }] })).toBeNull();
    expect((await tryHumanMove({ ...input, predict: async () => [{ usi: "7g7f", probability: 1 }] })).move).toBe("7g7f");
  });
});
