import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import {
  canShowClimax, CLIMAX_HOLD_MS, CLIMAX_MS, CLIMAX_WAIT_MS, climaxRates, CLOCK_LEFT, emptyClimax, hadPain, isReversal, longestSiege, noteClimaxRate, restoreClimax,
  settleSiege, siegesOf, trimClimax, type ClimaxKind, type ClimaxState,
} from "../../core/match/game-climax.mjs";
import { gameNameById, gameNameOf, type GameName } from "../../core/match/game-name.mjs";
import { playerWinRate } from "../../core/match/match-presence.mjs";
import { gameFacts } from "../../core/relay/kansenki-writer.mjs";
import { CLIMAX_TEXT } from "../../data/game-name-lines.mjs";

type Score = { type: "cp" | "mate"; value: number };
/** 盤に重ねる帯。sideは、最後に動いた駒と反対側の端。 */
export type ClimaxBandView = { id: number; kind: ClimaxKind; lead: string; name: string; side: "top" | "bottom"; small: boolean; ms: number };

/** 羽生マジックを明かしてから、この手数のあいだは逆転の帯を出さない。 */
const MAGIC_REVERSAL_PLIES = 2;
/** 強い順。強い山場は、出ている弱い帯と入れ替わる。 */
const RANK: { [kind in ClimaxKind]: number } = { magic: 4, reversal: 3, siege: 2, clock: 1 };

/**
 * 1局の山場と名前(docs/design/game-climax-design.md)。対局画面とのつなぎ。勝率の線を残し、逆転・しのぎ・秒読みの帯を1局に2回まで出し、
 * 終局のときに1局の名前を1回だけ決める。決まりは core/match/game-climax.mjs と game-name.mjs。
 */
export function useGameClimax(input: {
  /** 帯を出せる対局か(CPUとのふつうの対局で、対局中)。 */
  live: () => boolean;
  /** 技の演出の設定。山場の帯も従う。 */
  effect: () => "on" | "simple" | "off";
  /** 形勢を伝えてよいか(助言が「なし」でない)。 */
  tellsRate: () => boolean;
  /** 読み切り中(何も出さない)。 */
  quiet: () => boolean;
  /** 山場より先に見せるもの(王手の知らせ・開幕の札など)と、技の帯が出ているか。 */
  busy: () => boolean;
  game: () => { moves: string[]; initialSfen: string; color: "black" | "white"; flip: boolean };
  /** 逆転した手を、名場面の札の控えに渡す。 */
  noteReversal: (ply: number) => void;
  hold: (ms: number) => void;
  glow: () => void;
  chime: (kind: "reversal" | "siege") => void;
  /** 帯のあとに話す人の一言(8章)。帯を出すときに決め、帯が消えたら言う。話す人がいなければnull。 */
  voice: (kind: ClimaxKind) => (() => void) | null;
}) {
  const state = shallowRef<ClimaxState>(emptyClimax());
  const band = ref<ClimaxBandView | null>(null);
  const name = shallowRef<GameName | null>(null);
  /** 相手の直前の手が王手だったか。nullは、戻した直後などで分からない。 */
  let rivalChecked: boolean | null = false;
  let turnedPly = 0;
  /** 羽生マジックを明かしたときの手数。すぐあとの逆転は同じ出来事なので、帯を重ねない。 */
  let magicPly = -Infinity;
  let bandId = 0;
  let bandTimer: ReturnType<typeof setTimeout> | undefined;
  let voiceTimer: ReturnType<typeof setTimeout> | undefined;
  let waiting: { kind: ClimaxKind; text: { lead: string; name: string }; until: number } | null = null;

  const facts = () => {
    const { moves, initialSfen, color } = input.game();
    return gameFacts(moves, { initialSfen, userColor: color }).moves;
  };

  // ---- 帯
  function clear() {
    clearTimeout(bandTimer);
    clearTimeout(voiceTimer);
    waiting = null;
    band.value = null;
  }
  function show() {
    if (!waiting || input.busy()) return;
    const { kind, text, until } = waiting;
    waiting = null;
    if (performance.now() > until || !input.live() || input.quiet()) return;
    const { moves, flip } = input.game();
    // USIの4文字目が段(a〜i)。盤の上半分の駒なら、帯は下の端に出す。
    const row = (moves.at(-1) ?? "").charCodeAt(3) - 97;
    const small = kind === "clock" || input.effect() === "simple";
    bandId += 1;
    band.value = { id: bandId, kind, ...text, side: (flip ? 8 - row : row) <= 4 ? "bottom" : "top", small, ms: CLIMAX_MS };
    state.value = { ...state.value, shown: [...state.value.shown, kind] };
    clearTimeout(bandTimer);
    bandTimer = setTimeout(() => { band.value = null; }, CLIMAX_MS);
    // 帯(何が起きたか)を読み終えてから、相手か相棒が一言いう。強い帯に入れ替わったら、前の一言は言わない。
    clearTimeout(voiceTimer);
    const say = input.voice(kind);
    if (say) voiceTimer = setTimeout(() => { if (input.live() && !input.quiet()) say(); }, CLIMAX_MS);
    // 羽生マジックの音と光は、明かすところ(対局画面)で神の一手と同じものを出す。
    if (kind === "clock" || kind === "magic") return;
    input.chime(kind);
    if (kind === "reversal" && !small) {
      input.glow();
      input.hold(CLIMAX_HOLD_MS);
    }
  }
  function offer(kind: ClimaxKind, text: { lead: string; name: string }) {
    if (!input.live() || input.quiet() || input.effect() === "off" || !canShowClimax(state.value, kind)) return;
    if (band.value && RANK[band.value.kind] >= RANK[kind]) return;
    if (waiting && RANK[waiting.kind] >= RANK[kind]) return;
    waiting = { kind, text, until: performance.now() + CLIMAX_WAIT_MS };
    show();
  }
  watch(input.busy, (busy) => { if (!busy) show(); });
  onBeforeUnmount(() => { clearTimeout(bandTimer); clearTimeout(voiceTimer); });

  // ---- 対局中
  /** 自分の手番の局面を読んだ値(大会の観戦記の形勢の線と同じもの)。しのいだかも、ここで決まる。 */
  function read(ply: number, score: Score | null | undefined) {
    const rate = playerWinRate(score ?? null);
    if (rate === null) return;
    state.value = noteClimaxRate(state.value, "read", ply, rate * 100);
    settle(ply, rate * 100);
  }
  function settle(ply: number, rate: number) {
    const checks = state.value.siege?.checks ?? 0;
    const { done, shown } = settleSiege(state.value, ply, rate);
    if (!done) return;
    state.value = { ...state.value, siege: null };
    if (shown) offer("siege", CLIMAX_TEXT.siege(checks));
  }
  /** 自分が指した手への評価。逆転したかを控える(帯は、ほめ言葉が決まってからshowReversalで出す)。 */
  function after(ply: number, score: Score | null | undefined, praised: boolean) {
    const rate = playerWinRate(score ?? null);
    if (praised || isReversal(state.value, ply, rate === null ? null : rate * 100)) {
      state.value = { ...state.value, reversals: [...state.value.reversals.filter((at) => at < ply), ply] };
      turnedPly = ply;
      input.noteReversal(ply);
    }
    if (rate === null) return;
    state.value = noteClimaxRate(state.value, "after", ply, rate * 100);
    // やこび姫の読みがない対局では、指したあとの値で決める。
    settle(ply, rate * 100);
  }
  /** 神の一手をほめた手では出さない(神の一手の光と音に譲る)。 */
  function showReversal(ply: number, god: boolean) {
    if (turnedPly !== ply || god || ply - magicPly <= MAGIC_REVERSAL_PLIES || !input.tellsRate() || !hadPain(state.value, ply)) return;
    offer("reversal", CLIMAX_TEXT.reversal);
  }
  /** 羽生マジックを明かす。めったにないので、ほかの帯の数に関わらず出す。labelは「☗9八角」。 */
  function showMagic(label: string) {
    magicPly = input.game().moves.length;
    offer("magic", CLIMAX_TEXT.magic(label));
  }
  /** 1手指した。clockLeftは、持ち時間を使い切った自分の手の残り秒(ほかはnull)。 */
  function move(ply: number, { mine, check, clockLeft }: { mine: boolean; check: boolean; clockLeft: number | null }) {
    if (mine) {
      if (clockLeft === null) return;
      state.value = { ...state.value, clock: [...state.value.clock.filter((at) => at < ply), ply] };
      if (clockLeft >= 1 && clockLeft <= CLOCK_LEFT) offer("clock", CLIMAX_TEXT.clock(clockLeft));
      return;
    }
    if (!check && rivalChecked !== false) {
      const siege = siegesOf(facts()).find(({ answer }) => answer === ply - 1);
      if (siege) state.value = { ...state.value, siege: { ply, checks: siege.checks } };
    }
    // また王手が来たら、「しのいだ」の一言はもう合わない。
    if (check && band.value?.kind === "siege") clearTimeout(voiceTimer);
    rivalChecked = check;
  }
  function trim(plies: number) {
    clear();
    rivalChecked = null;
    turnedPly = 0;
    magicPly = -Infinity;
    name.value = null;
    state.value = trimClimax(state.value, plies);
  }
  function reset() {
    clear();
    rivalChecked = false;
    turnedPly = 0;
    magicPly = -Infinity;
    name.value = null;
    state.value = emptyClimax();
  }
  function restore(value: unknown, plies: number) {
    reset();
    rivalChecked = null;
    state.value = restoreClimax(value, plies);
    name.value = gameNameById(state.value.name);
  }

  // ---- 終局
  /** 名前を1回だけ決める。ownは、自分の1局として残す対局か(測る・習う・調べる・途中から指した対局には付けない)。 */
  function finish(match: { own: boolean; win: boolean | null; reason: string; readOut: boolean }) {
    clear();
    const { moves, initialSfen, color } = input.game();
    name.value = match.own ? gameNameOf({
      moves, initialSfen, userColor: color, rates: rates(), win: match.win, reason: match.reason, reversal: reversal(), readOut: match.readOut,
      clockMoves: state.value.clock.length,
    }) : null;
    state.value = { ...state.value, siege: null, name: name.value?.id ?? "" };
  }
  const rates = () => climaxRates(state.value);
  const reversal = () => state.value.reversals.length > 0;
  /** いちばん長く王手を受けきった手(名場面の札に使う)。 */
  const siege = () => longestSiege(facts());

  return {
    band: computed(() => band.value), name: computed(() => name.value), read, after, showReversal, showMagic, move, trim, reset, restore, finish, rates, reversal, siege, facts, clear,
    snapshot: () => state.value,
  };
}
