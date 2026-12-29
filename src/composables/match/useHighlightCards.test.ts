import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { useHighlightCards } from "./useHighlightCards";
import { coverHighlight, HIGHLIGHTS_KEY, loadHighlights, saveHighlights } from "../../core/progress/highlight-cards.mjs";

function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => map.set(key, value) } as unknown as Storage;
}
const MOVES = Array.from({ length: 40 }, (_, index) => (index % 2 ? "3c3d" : "7g7f"));
const match = (over = {}) => ({
  own: true, won: true, checkmate: false, opponent: "竹内誠", event: "ryuo", eventText: "第7期 竜王戦", level: 20, color: "black" as const, sfen: "", moves: [...MOVES, "7g7f"], partner: "",
  feats: [], milestone: null, crowned: false, ...over,
});

describe("名場面の札の、対局中の控えと終局の記録(docs/design/highlight-card-design.mdの5章)", () => {
  it("ほめた手を控え、終局で札にして、題を結果の窓に出す", () => {
    const storage = memoryStorage();
    const cards = useHighlightCards({ storage: () => storage, homeShown: () => false });
    cards.note("reversal", 11);
    cards.note("god", 21, { sacrifice: true });
    cards.finish(match({ crowned: true, milestone: { title: "竜王になった！", weight: "max" } }));
    expect(cards.saved.value).toEqual(["竜王になった", "神の一手"].reverse());
    expect(loadHighlights(storage).cards.map(({ ply }) => ply)).toEqual([41, 21]);
  });

  it("待ったで消えた手の控えは残さない。中断した対局の控えは戻る", () => {
    const storage = memoryStorage();
    const cards = useHighlightCards({ storage: () => storage, homeShown: () => false });
    cards.note("god", 21);
    cards.note("god", 31);
    cards.trim(29);
    const kept = JSON.parse(JSON.stringify(cards.snapshot()));
    const restored = useHighlightCards({ storage: () => storage, homeShown: () => false });
    restored.restore([...kept, { kind: "god", ply: 999 }, { kind: "?" }, { kind: "magic", ply: 30, reveal: 999 }, null], 41);
    restored.finish(match({ won: false }));
    expect(loadHighlights(storage).cards.map(({ ply }) => ply)).toEqual([21]);
    restored.reset();
    expect(restored.snapshot()).toEqual([]);
    expect(restored.saved.value).toEqual([]);
    restored.restore(undefined, 10);
    expect(restored.snapshot()).toEqual([]);
  });

  it("残さない対局・残す場面のない対局では、何も書かない。保存できないときは、残したと言わない", () => {
    const storage = memoryStorage();
    const cards = useHighlightCards({ storage: () => storage, homeShown: () => false });
    cards.note("god", 21);
    cards.finish(match({ own: false }));
    cards.reset();
    cards.finish(match());
    expect(storage.getItem(HIGHLIGHTS_KEY)).toBeNull();
    const full = { getItem: () => null, setItem: () => { throw new Error("いっぱい"); } } as unknown as Storage;
    const failed = useHighlightCards({ storage: () => full, homeShown: () => false });
    failed.note("god", 21);
    failed.finish(match());
    expect(failed.saved.value).toEqual([]);
  });

  it("ノートで選んだ表紙を、ホームに戻ったときに読み直して話題にする", async () => {
    const storage = memoryStorage();
    const home = ref(false);
    const cards = useHighlightCards({ storage: () => storage, homeShown: () => home.value });
    cards.note("god", 21);
    cards.finish(match());
    expect(cards.coverTopic.value).toBeNull();
    const state = loadHighlights(storage);
    saveHighlights(storage, coverHighlight(state, state.cards[0].id));
    home.value = true;
    await nextTick();
    expect(cards.coverTopic.value).toEqual({ scene: "神の一手" });
  });
});
