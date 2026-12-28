import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { encodeHumanInput, createHumanPolicy, moveIndices } from "./human-policy.mjs";
import { humanPolicyUrls } from "./human-policy-source.mjs";
import { createGameRecord, appendUsiMove, enumerateLegalMoves } from "../../board/game-state";

const legalAfter = (moves) => {
  const record = createGameRecord("lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1");
  for (const usi of moves) expect(appendUsiMove(record, usi)).toBeTruthy();
  return enumerateLegalMoves(record.position).map(({ usi }) => usi);
};

describe("入力の表", () => {
  it("手番側から見た盤と持ち駒にし、前の局面を新しい順に並べる", () => {
    const input = encodeHumanInput({ moves: ["7g7f", "3c3d", "8h2b+"], rating: 900 });
    expect(input.turn).toBe("white");
    // 後手から見ると、2二の馬(先手)は8八の升にある相手の馬。
    expect(input.frames[7 * 9 + 7]).toBe(13 + 14);
    // 先手が角を1枚持っている(相手の持ち駒)。
    expect(input.hands[7 + 4]).toBe(1);
    expect(input.cond[8]).toBe(4);
    expect(input.cond[9]).toBe(900);
    // 1つ前の局面では、後手の角が自分の駒として2二(自分から見て8八)にある。
    expect(input.frames[81 + 7 * 9 + 7]).toBe(5);
  });

  it("手番で升の向きを変え、打つ手は持ち駒の番号にする", () => {
    expect(moveIndices("7g7f", "black")).toEqual([6 * 9 + 6, 6 * 9 + 5, 0]);
    expect(moveIndices("3c3d", "white")).toEqual([6 * 9 + 6, 6 * 9 + 5, 0]);
    expect(moveIndices("B*5e", "black")).toEqual([85, 40, 0]);
    expect(moveIndices("8h2b+", "black")[2]).toBe(1);
  });
});

describe("ファイルの場所", () => {
  it("エンジンと同じvendor/から読む", () => {
    expect(humanPolicyUrls(".", "https://example.com/play/game.html").weights).toBe("https://example.com/play/vendor/human-policy.bin?v=dev");
    expect(humanPolicyUrls("/shogi", "https://example.com/play/game.html").wasm).toBe("https://example.com/shogi/vendor/human-policy.wasm?v=dev");
  });
});

describe("予測", () => {
  let predict;
  beforeAll(async () => {
    const read = (name) => readFileSync(new URL(`../../../vendor/${name}`, import.meta.url));
    const weights = read("human-policy.bin");
    predict = await createHumanPolicy({ wasm: read("human-policy.wasm"),
      weights: weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.byteLength) });
  });

  it("元の計算と同じ確率を返す(▲7六歩△3四歩▲2六歩△4四歩のあと)", () => {
    const moves = ["7g7f", "3c3d", "2g2f", "4c4d"];
    const at = (rating) => new Map(predict({ moves, rating, legalMoves: legalAfter(moves) }).map(({ usi, probability }) => [usi, probability]));
    // 元のモデル(8ビットにする前)の答え。R0は▲2五歩0.451・▲4八銀0.378、R1500は▲4八銀0.648・▲2五歩0.294。
    expect(at(0).get("2f2e")).toBeCloseTo(0.451, 1);
    expect(at(0).get("3i4h")).toBeCloseTo(0.378, 1);
    expect(at(1500).get("3i4h")).toBeCloseTo(0.648, 1);
    expect(at(1500).get("2f2e")).toBeCloseTo(0.294, 1);
  });

  it("合法手だけの確率で、合計は1", () => {
    const legalMoves = legalAfter([]);
    const result = predict({ moves: [], rating: -1500, legalMoves });
    expect(result).toHaveLength(legalMoves.length);
    expect(result.reduce((sum, { probability }) => sum + probability, 0)).toBeCloseTo(1, 5);
    expect(result[0].probability).toBeGreaterThanOrEqual(result[1].probability);
  });

  it("追えない手順や手のない局面ではnull", () => {
    expect(predict({ moves: ["5e5d"], rating: 0, legalMoves: ["7g7f"] })).toBeNull();
    expect(predict({ moves: [], rating: 0, legalMoves: [] })).toBeNull();
  });
});
