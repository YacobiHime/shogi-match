import { describe, expect, it } from "vitest";
import { SIEGE_ATTACKER_HAND, SIEGE_CASTLES, nextSiegeGoal, siegeCastle, siegePieces, siegeStars, siegeStartSfen } from "./castle-siege.mjs";
import { chooseSiegeMove, playSiegeMove, siegeStatus, siegeThreat } from "./castle-siege-ai.mjs";
import { SIEGE_LESSONS, tutorialLesson } from "./tutorial-curriculum.mjs";
import { emptyTutorialProgress, loadTutorialProgress, recordSiegeResult, saveTutorialProgress, siegeBest } from "./tutorial-progress.mjs";

const memoryStorage = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
};

describe("囲いで凌ぐ(23章)", () => {
  it("6つの囲いの目標は★1<★2<★3で、★3は30手まで", () => {
    expect(SIEGE_CASTLES.map(({ id }) => id)).toEqual(["funagakoi", "mino", "yagura", "silver-crown", "anaguma", "big4"]);
    for (const castle of SIEGE_CASTLES) {
      const [one, two, three] = castle.goals;
      expect(one).toBeGreaterThan(0);
      expect(two).toBeGreaterThan(one);
      expect(three).toBeGreaterThan(two);
      expect(three).toBeLessThanOrEqual(30);
    }
    expect(siegeCastle("big4")?.label).toBe("ビッグ4");
    expect(siegeCastle("nothing")).toBeNull();
  });

  it("囲いの駒は玉と金銀と自陣の桂香歩だけで、飛車と角は入れない", () => {
    for (const castle of SIEGE_CASTLES) {
      const pieces = siegePieces(castle.castleId);
      expect(pieces.filter(({ kind }) => kind === "K")).toHaveLength(1);
      expect(pieces.some(({ kind }) => kind === "R" || kind === "B")).toBe(false);
    }
    const big4 = siegePieces("big4").map(({ kind, square }) => `${kind}${square}`);
    expect(big4).toEqual(expect.arrayContaining(["K9i", "S8g", "S7g", "G8h", "G7h", "L9h", "N8i"]));
  });

  it("はじめの局面は後手(攻める側)の手番で、後手は玉も盤の駒もなく持ち駒だけ", () => {
    const sfen = siegeStartSfen("big4");
    const [board, turn, hand] = sfen.split(" ");
    expect(turn).toBe("w");
    expect(hand).toBe(SIEGE_ATTACKER_HAND);
    expect(board).not.toMatch(/[a-z]/);
    expect(siegeStatus(sfen)).toEqual({ mated: false, defenderToMove: false, check: false });
  });

  it("★は届いた目標の数、次の目標は届いていないいちばん近い目標", () => {
    const goals = [5, 10, 15];
    expect(siegeStars(0, goals)).toBe(0);
    expect(siegeStars(5, goals)).toBe(1);
    expect(siegeStars(14, goals)).toBe(2);
    expect(siegeStars(15, goals)).toBe(3);
    expect(nextSiegeGoal(3, goals)).toBe(5);
    expect(nextSiegeGoal(10, goals)).toBe(15);
    expect(nextSiegeGoal(15, goals)).toBeNull();
  });

  it("攻め手は、1手で詰む局面では詰ませる", () => {
    // 先手の玉9九、8九に桂、9八に香。後手は8七に歩、持ち駒に金。8八金で詰み(8八は歩が守る)。
    const sfen = "9/9/9/9/9/9/1p7/L8/KN7 w g 1";
    const choice = chooseSiegeMove(sfen, { timeMs: 200 });
    expect(choice).toEqual({ move: "G*8h", mate: true });
    expect(playSiegeMove(sfen, "nothing")).toBeNull();
    const mated = siegeStatus(playAttack(sfen, choice.move));
    expect(mated.mated).toBe(true);
  });

  it("受ける側の手は合法手だけ指せ、詰めろなら1手で詰む手を返す", () => {
    const start = siegeStartSfen("funagakoi");
    expect(playSiegeMove(start, "7h6h")).toBeNull(); // 後手の手番なので先手は指せない
    // 先手の手番で、後手が金を持ち、8八金で詰む形(詰めろ)。
    const threat = "9/9/9/9/9/9/1p7/L8/KN7 b g 1";
    expect(siegeThreat(threat)).toBe("G*8h");
    expect(playSiegeMove(threat, "9i9h")).toBeNull(); // 自分の香がいる
    expect(playSiegeMove(threat, "8i7g")).toMatch(/ w /);
  });

  it("どの囲いのレッスンも、説明と凌ぐの2ステップで、いつでも遊べる", () => {
    expect(SIEGE_LESSONS).toHaveLength(SIEGE_CASTLES.length);
    for (const lesson of SIEGE_LESSONS) {
      expect(lesson.free).toBe(true);
      expect(lesson.steps.map(({ type }) => type)).toEqual(["explain", "siege"]);
      expect(siegeCastle(lesson.steps[1].castle)).not.toBeNull();
      expect(tutorialLesson(lesson.id)?.id).toBe(lesson.id);
      for (const step of lesson.steps) expect(step.speech.length).toBeLessThanOrEqual(60);
    }
  });

  it("自己ベストは長いときだけ書きかえ、保存して読み戻せる", () => {
    let progress = emptyTutorialProgress();
    expect(siegeBest(progress, "big4")).toBe(0);
    progress = recordSiegeResult(progress, "big4", 12);
    progress = recordSiegeResult(progress, "big4", 8);
    expect(siegeBest(progress, "big4")).toBe(12);
    const storage = memoryStorage();
    saveTutorialProgress(storage, progress);
    expect(siegeBest(loadTutorialProgress(storage), "big4")).toBe(12);
  });
});

function playAttack(sfen, usi) {
  // 後手の手を指す(playSiegeMoveは手番の側の合法手を指すので、後手の手番の局面でも使える)。
  const next = playSiegeMove(sfen, usi);
  if (!next) throw new Error(`指せない手: ${usi}`);
  return next;
}
