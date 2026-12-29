import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { useGreeting } from "./useGreeting";
import { GREETING_MS } from "../../core/match/greeting.mjs";

function setup(options: { mate?: boolean } = {}) {
  const live = ref(true);
  const ply = ref(0);
  const rivalPly = ref(0);
  const ending = ref<{ outcome: "won" | "lost" | "draw"; resigned: boolean } | null>(null);
  const shown: string[] = [];
  let line: (() => void) | null = null;
  const changed = vi.fn();
  const greeting = useGreeting({
    enabled: () => true,
    live: () => live.value,
    ply: () => ply.value,
    rivalMove: () => (rivalPly.value ? { ply: rivalPly.value, fact: "plain" } : null),
    rival: (whole) => ({ name: options.mate ? (whole ? "岡本・工藤" : "工藤") : "岡本", who: { character: { attack: 0.6 } } }),
    mate: () => (options.mate ? { id: "momoka", name: "百花", call: "あゆむさん", moved: true } : null),
    ending: () => ending.value,
    takeLine: () => { const taken = line; line = null; return taken; },
    sound: () => {},
    changed,
  });
  const move = async (to: number) => { ply.value = to; rivalPly.value = to; await nextTick(); };
  return { live, ply, ending, greeting, shown, changed, move, setLine: (show: () => void) => { line = show; } };
}

describe("礼とひとこと", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(Math, "random").mockReturnValue(0); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("始めの礼は1回押すだけで、あなたの言葉→相手の返事→消える", () => {
    const { greeting, changed } = setup();
    greeting.press();
    expect(greeting.opened.value).toBe(false);
    expect(greeting.line.value).toMatchObject({ from: "you", name: "あなた", text: "「よろしくお願いします」" });
    vi.advanceTimersByTime(GREETING_MS.mine);
    expect(greeting.line.value).toMatchObject({ from: "reply", name: "岡本", text: "「はい、今日も手は抜きませんよ」" });
    vi.advanceTimersByTime(GREETING_MS.reply);
    expect(greeting.line.value).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
    // もう押しても、相手が指すまで何も起きない。
    greeting.press();
    expect(greeting.line.value).toBeNull();
  });

  it("返事のあいだに来た速報は、返事のあとに順に出す。出ていた速報も出し直す", async () => {
    const { greeting, shown, move, setLine } = setup();
    await move(6);
    setLine(() => shown.push("出ていた速報"));
    greeting.press();
    expect(greeting.opened.value).toBe(true);
    greeting.say("hard");
    expect(greeting.hold(() => shown.push("新しい速報"))).toBe(true);
    expect(shown).toEqual([]);
    vi.advanceTimersByTime(GREETING_MS.mine + GREETING_MS.reply);
    expect(shown).toEqual(["出ていた速報", "新しい速報"]);
    expect(greeting.hold(() => shown.push("x"))).toBe(false);
  });

  it("返事を押すと、すぐ消えて待たせていた行が出る", async () => {
    const { greeting, shown, move } = setup();
    await move(6);
    greeting.press();
    greeting.say("good");
    greeting.hold(() => shown.push("速報"));
    greeting.endLine();
    expect(greeting.line.value).toBeNull();
    expect(shown).toEqual(["速報"]);
    vi.advanceTimersByTime(5000);
    expect(shown).toEqual(["速報"]);
  });

  it("終局したら札と返事をしまい、結果の窓でお礼を言える", async () => {
    const { greeting, live, ending, ply, move } = setup();
    await move(6);
    greeting.press();
    live.value = false;
    ending.value = { outcome: "lost", resigned: true };
    await nextTick();
    expect(greeting.shown.value).toBe(false);
    expect(greeting.opened.value).toBe(false);
    expect(greeting.ending.value).toEqual({ mine: "あなた「参りました」", text: "岡本「ありがとうございました」", done: false });
    greeting.giveThanks();
    expect(greeting.ending.value).toEqual({ mine: "あなた「ありがとうございました」", text: "岡本「また指しましょう。次も攻めます」", done: true });
    // 終局のまま読み直しても、お礼は済んだまま。
    const saved = JSON.parse(JSON.stringify(greeting.snapshot()));
    greeting.restore(saved, ply.value);
    expect(greeting.ending.value).toMatchObject({ text: "岡本「また指しましょう。次も攻めます」", done: true });
  });

  it("ペア将棋は、始めの礼を2人が並んで返し、「いい手」は相棒が返す", async () => {
    const { greeting, move } = setup({ mate: true });
    greeting.press();
    vi.advanceTimersByTime(GREETING_MS.mine);
    expect(greeting.line.value?.name).toBe("岡本・工藤");
    await move(8);
    expect(greeting.words.value.map(({ id }) => id)).toEqual(["mate", "praise", "hard"]);
    greeting.press();
    greeting.say("mate");
    vi.advanceTimersByTime(GREETING_MS.mine);
    expect(greeting.line.value).toMatchObject({ name: "百花", text: "「やったー！ あゆむさんにほめられた！」" });
  });

  it("次の対局では、また始めの礼から", async () => {
    const { greeting, move } = setup();
    greeting.press();
    await move(6);
    greeting.reset();
    await move(0);
    expect(greeting.mode.value).toBe("bow");
    expect(greeting.line.value).toBeNull();
  });
});
