// 1局の山場(docs/design/game-climax-design.mdの3章)の、対局画面とのつなぎ。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useGameClimax } from "./useGameClimax";

/** 後手の王手が5手目から4回続き、先手が受けきる手順(先手があなた)。 */
const SIEGE_SFEN = "4k4/9/9/9/4r4/9/9/9/5K3 b - 1";
const SIEGE_MOVES = ["4i3i", "5e3e", "3i4i", "3e4e", "4i3i", "4e3e", "3i4i", "3e4e", "4i3i", "4e4a"];

function setup() {
  const busy = ref(false);
  const flags = { live: true, quiet: false, tells: true, effect: "on" as "on" | "simple" | "off" };
  const game = { moves: [] as string[], initialSfen: "", color: "black" as const, flip: false };
  const calls = { reversal: [] as number[], hold: 0, glow: 0, chime: [] as string[], voice: [] as string[] };
  const scope = effectScope();
  const climax = scope.run(() => useGameClimax({
    live: () => flags.live, effect: () => flags.effect, tellsRate: () => flags.tells, quiet: () => flags.quiet, busy: () => busy.value,
    game: () => game, noteReversal: (ply) => calls.reversal.push(ply), hold: () => { calls.hold += 1; }, glow: () => { calls.glow += 1; },
    chime: (kind) => calls.chime.push(kind), voice: (kind) => (kind === "clock" ? null : () => calls.voice.push(kind)),
  }))!;
  const lose = () => [26, 28, 30, 32].forEach((ply) => climax.read(ply, { type: "cp", value: -800 }));
  return { climax, busy, flags, game, calls, lose };
}
const GOOD = { type: "cp" as const, value: 900 };

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }); });
afterEach(() => { vi.useRealTimers(); });

describe("対局中の山場", () => {
  it("逆転: 札の控えに渡し、帯・盤の光・止め・鈴を1回だけ出す。1.4秒で消える", () => {
    const { climax, game, calls, lose } = setup();
    lose();
    game.moves = ["7g7f"];
    climax.after(33, GOOD, false);
    climax.showReversal(33, false);
    expect(climax.band.value).toMatchObject({ kind: "reversal", name: "逆転", side: "top", small: false });
    expect(calls).toMatchObject({ reversal: [33], hold: 1, glow: 1, chime: ["reversal"] });
    vi.advanceTimersByTime(1400);
    expect(climax.band.value).toBeNull();
    climax.read(40, { type: "cp", value: -2000 });
    climax.after(41, GOOD, false);
    climax.showReversal(41, false);
    // 2回目の逆転は、札には残すが帯は出さない。
    expect(calls.reversal).toEqual([33, 41]);
    expect(climax.band.value).toBeNull();
  });
  it("羽生マジック: 逆転の帯より先に出し、すぐあとの逆転の帯は重ねない(札には残す)。音と光は対局画面が出す", () => {
    const { climax, game, calls, lose } = setup();
    lose();
    game.moves = Array.from({ length: 32 }, () => "7g7f");
    climax.showMagic("☗9八角");
    expect(climax.band.value).toMatchObject({ kind: "magic", lead: "☗9八角は", name: "羽生マジック", small: false });
    expect(calls).toMatchObject({ glow: 0, chime: [] });
    vi.advanceTimersByTime(1400);
    climax.after(33, GOOD, false);
    climax.showReversal(33, false);
    expect(climax.band.value).toBeNull();
    expect(calls.reversal).toEqual([33]);
  });
  it("神の一手・助言なし・読み切り中・技の演出なしでは帯を出さず、逆転だけ控える", () => {
    for (const change of [{ tells: false }, { quiet: true }, { effect: "off" as const }, { live: false }, {}]) {
      const { climax, flags, calls, lose } = setup();
      Object.assign(flags, change);
      lose();
      climax.after(33, GOOD, false);
      climax.showReversal(33, !Object.keys(change).length);
      expect(climax.band.value).toBeNull();
      expect(calls.reversal).toEqual([33]);
      expect(climax.reversal()).toBe(true);
    }
  });
  it("技の帯や王手の知らせが終わるのを待つ。遅れたら出さない", async () => {
    for (const [wait, shown] of [[900, true], [2100, false]] as const) {
      const { climax, busy, lose } = setup();
      lose();
      busy.value = true;
      await nextTick();
      climax.after(33, GOOD, false);
      climax.showReversal(33, false);
      expect(climax.band.value).toBeNull();
      vi.advanceTimersByTime(wait);
      busy.value = false;
      await nextTick();
      expect(Boolean(climax.band.value)).toBe(shown);
    }
  });
  it("しのいだ: 4回続いた王手が途切れ、次の勝率が悪くなければ出す。負けている局面では出さない", () => {
    for (const [value, shown] of [[0, true], [-2000, false]] as const) {
      const { climax, game, calls } = setup();
      game.initialSfen = SIEGE_SFEN;
      SIEGE_MOVES.forEach((usi, index) => {
        game.moves = SIEGE_MOVES.slice(0, index + 1);
        climax.move(index + 1, { mine: index % 2 === 0, check: index % 2 === 1 && index < 9, clockLeft: null });
      });
      expect(climax.band.value).toBeNull();
      climax.read(10, { type: "cp", value });
      expect(climax.band.value?.kind ?? null).toBe(shown ? "siege" : null);
      if (shown) expect(climax.band.value).toMatchObject({ lead: "4回の王手を", name: "しのいだ" });
      // 指す手は止めない。
      expect(calls.hold).toBe(0);
      expect(climax.siege()).toMatchObject({ checks: 4, answer: 9 });
    }
  });
  it("間に合った: 秒読みの残り1〜3秒で指したときだけ。音は鳴らさない", () => {
    for (const [left, shown] of [[3, true], [1, true], [0, false], [4, false]] as const) {
      const { climax, calls } = setup();
      climax.move(61, { mine: true, check: false, clockLeft: left });
      expect(climax.band.value?.kind ?? null).toBe(shown ? "clock" : null);
      expect(calls.chime).toEqual([]);
      expect(climax.snapshot().clock).toEqual([61]);
    }
  });
  it("一言: 帯が消えてから1回だけ言う。待った・読み切り・終局では言わず、強い帯に替わったら前の一言は消える", () => {
    const reverse = ({ climax, lose }: ReturnType<typeof setup>) => {
      lose();
      climax.after(33, GOOD, false);
      climax.showReversal(33, false);
      vi.advanceTimersByTime(1000);
    };
    const plain = setup();
    reverse(plain);
    expect(plain.calls.voice).toEqual([]);
    vi.advanceTimersByTime(400);
    expect(plain.calls.voice).toEqual(["reversal"]);
    const stops: ((made: ReturnType<typeof setup>) => void)[] = [
      ({ climax }) => climax.trim(32), ({ flags }) => { flags.quiet = true; }, ({ flags }) => { flags.live = false; },
      ({ climax }) => climax.finish({ own: false, win: true, reason: "resignation", readOut: false }),
    ];
    for (const stop of stops) {
      const made = setup();
      reverse(made);
      stop(made);
      vi.advanceTimersByTime(3000);
      expect(made.calls.voice).toEqual([]);
    }
    const magic = setup();
    reverse(magic);
    magic.climax.showMagic("☗9八角");
    vi.advanceTimersByTime(3000);
    expect(magic.calls.voice).toEqual(["magic"]);
  });
  it("一言: しのいだあと、すぐにまた王手が来たら言わない", () => {
    for (const again of [false, true]) {
      const { climax, game, calls } = setup();
      game.initialSfen = SIEGE_SFEN;
      SIEGE_MOVES.forEach((_, index) => {
        game.moves = SIEGE_MOVES.slice(0, index + 1);
        climax.move(index + 1, { mine: index % 2 === 0, check: index % 2 === 1 && index < 9, clockLeft: null });
      });
      climax.read(10, { type: "cp", value: 0 });
      climax.move(12, { mine: false, check: again, clockLeft: null });
      vi.advanceTimersByTime(1400);
      expect(calls.voice).toEqual(again ? [] : ["siege"]);
    }
  });
  it("待ったで控えが戻り、保存から戻しても続きから数え、終局の名前も戻る", () => {
    const { climax, game, lose } = setup();
    lose();
    climax.after(33, GOOD, false);
    climax.trim(32);
    expect(climax.reversal()).toBe(false);
    climax.after(33, GOOD, false);
    expect(climax.reversal()).toBe(true);
    game.initialSfen = SIEGE_SFEN;
    game.moves = SIEGE_MOVES;
    climax.finish({ own: true, win: true, reason: "resignation", readOut: false });
    expect(climax.name.value?.name).toBe("逆転の一局");
    const next = setup();
    next.climax.restore(JSON.parse(JSON.stringify(climax.snapshot())), 60);
    expect(next.climax.name.value?.name).toBe("逆転の一局");
    expect(next.climax.reversal()).toBe(true);
    next.climax.finish({ own: false, win: true, reason: "resignation", readOut: false });
    expect(next.climax.name.value).toBeNull();
  });
});
