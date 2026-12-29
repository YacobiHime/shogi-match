import { describe, expect, it, vi } from "vitest";
import { useRareMoves } from "./useRareMoves";

const cp = (value: number) => ({ type: "cp", value });
const SFEN = "4k4/9/9/9/9/9/2P4P1/9/4K4 b - 1";

function setup(predict: any = async ({ moves }: any) => [{ usi: moves.length % 2 ? "5a4a" : "2g2f", probability: 0.9 }]) {
  const moves: string[] = [];
  const reveal = vi.fn();
  const readMoves = vi.fn(async () => []);
  const rare = useRareMoves({ predict, enabled: () => true, magic: () => true, game: () => ({ moves, initialSfen: SFEN }), readMoves, reveal });
  return { rare, moves, reveal, readMoves };
}
const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });

describe("対局中の神の一手と羽生マジックのつなぎ", () => {
  it("自分の手番の読みが届いたところで、羽生マジックを1回だけ明かす", async () => {
    const { rare, moves, reveal } = setup();
    await rare.read(0, cp(0));
    moves.push("7g7f");
    rare.played(1);
    await settle();
    expect(await rare.judge(1, { before: cp(0), after: cp(-600) })).toEqual({ god: null, chance: 0 });
    moves.push("5a4a");
    await rare.read(2, cp(900));
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(reveal).toHaveBeenCalledWith({ ply: 1, revealPly: 2, probability: 0 });
    await rare.read(2, cp(900));
    expect(reveal).toHaveBeenCalledTimes(1);
  });
  it("待ったで消えた手の答えが後から届いても、何もしない", async () => {
    let answer: (value: unknown) => void = () => {};
    const { rare, moves, reveal } = setup(async ({ moves: before }: any) => (before.length % 2 ? new Promise((resolve) => { answer = resolve; }) : [{ usi: "2g2f", probability: 0.9 }]));
    await rare.read(0, cp(0));
    moves.push("7g7f");
    rare.played(1);
    await settle();
    await rare.judge(1, { before: cp(0), after: cp(-600) });
    moves.push("5a4a");
    const reading = rare.read(2, cp(900));
    moves.length = 0;
    rare.trim(0);
    answer([{ usi: "5a4a", probability: 0.9 }]);
    await reading;
    expect(reveal).not.toHaveBeenCalled();
  });
  it("予測を使えない端末ではnull(前の判定)。遅れて間に合わない手は、神の一手と言わない", async () => {
    const none = setup(async () => null);
    none.moves.push("7g7f");
    none.rare.played(1);
    expect(await none.rare.judge(1, { before: cp(0), after: cp(0) })).toBeNull();
    const late = setup(() => new Promise(() => {}));
    late.moves.push("7g7f");
    late.rare.played(1);
    expect(await late.rare.judge(1, { before: cp(0), after: cp(0) })).toEqual({ god: null });
  });
});
