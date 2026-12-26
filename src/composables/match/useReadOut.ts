import { computed, ref } from "vue";
import {
  addReadOut, armReadOut, emptyReadOut, loadReadOutRecords, readOutOf, readOutOnMove, readOutOnUndo, readOutReady, readOutSpent,
  restoreReadOut, saveReadOutRecords,
} from "../../core/match/read-out.mjs";
import { mateLabel, mateTier } from "../../core/match/mate-finish.mjs";
import { READ_OUT_TEXT } from "../../data/read-out-lines.mjs";

/** 読み切って勝った1局。判子の下の言葉・結果の窓・観戦記・名場面の札に使う。 */
export type ReadOutWin = { plies: number; from: number; label: string; text: string; tier: string; best: boolean };

/**
 * 読み切り(docs/design/read-out-design.md)。対局画面の状態・ボタンの表記・助けの止め方・終局の記録。
 * 決まり(いつ始まり、いつ途切れるか)は core/match/read-out.mjs。
 */
export function useReadOut(input: {
  storage: () => Storage | null;
  /** 使える対局か(CPUとの対局。測定・研究・教室・ペア将棋・2人対局・検討では出さない)。 */
  allowed: () => boolean;
  /** 詰ませて勝った回数(決め手の演出の記録)。1回あればボタンが出る。 */
  mates: () => number;
  /** いま盤に触れる、自分の手番か。 */
  canMove: () => boolean;
  position: () => { sfen: string; plies: number; initialSfen: string };
  sound: () => void;
  changed: () => void;
}) {
  const state = ref(emptyReadOut());
  /** ボタンを出す人か(対局の始めに決め、対局の途中で並びを変えない)。 */
  const unlocked = ref(false);
  const win = ref<ReadOutWin | null>(null);
  /** 「使えるようになった」の知らせ(結果の窓で1回だけ)。 */
  const news = ref("");

  const shown = computed(() => unlocked.value && input.allowed());
  /** 読み切り中。やこび姫の欄を静かにし、形勢の表示を止める。 */
  const quiet = computed(() => state.value.phase === "reading");
  /** その局の残りの閃きと待ったを手放したか。 */
  const spent = computed(() => readOutSpent(state.value));
  const button = computed(() => {
    const { phase, checks } = state.value;
    if (phase === "reading") return { note: READ_OUT_TEXT.reading(checks), hint: READ_OUT_TEXT.hint.reading, pressed: true, disabled: true };
    if (phase === "armed") return { note: READ_OUT_TEXT.armed, hint: READ_OUT_TEXT.hint.armed, pressed: true, disabled: !input.canMove() };
    if (phase !== "idle") return { note: READ_OUT_TEXT.spent, hint: READ_OUT_TEXT.hint.spent, pressed: false, disabled: true };
    const { sfen, plies, initialSfen } = input.position();
    const ready = readOutReady(sfen, plies, initialSfen);
    return { note: READ_OUT_TEXT.ready, hint: ready ? READ_OUT_TEXT.hint.ready : READ_OUT_TEXT.hint.early, pressed: false, disabled: !ready || !input.canMove() };
  });

  function press() {
    if (button.value.disabled) return;
    state.value = armReadOut(state.value);
    if (state.value.phase === "armed") input.sound();
    input.changed();
  }
  /** 自分が1手指した。いま始まったら真(帯とやこび姫の1行を出す)。 */
  function move(ply: number, check: boolean) {
    const before = state.value.phase;
    state.value = readOutOnMove(state.value, { ply, check });
    return before === "armed" && state.value.phase === "reading";
  }
  function undo() {
    state.value = readOutOnUndo(state.value);
  }
  function prepare() {
    unlocked.value = input.mates() > 0;
    win.value = null;
    news.value = "";
  }
  function reset() {
    state.value = emptyReadOut();
    prepare();
  }
  function restore(value: unknown, plies: number) {
    prepare();
    state.value = restoreReadOut(value, plies);
  }

  /**
   * 終局。読み切っていれば記録し、まだ知らせていない人には「使えるようになった」を1回だけ言う。
   * 詰ませて勝った回数を数えたあとに呼ぶ。quietなら知らせず、次の対局の終わりまで取っておく。
   */
  function finish(match: { won: boolean; moves: string[]; initialSfen: string; eventText: string; label: string; opponent: string; quiet?: boolean }) {
    if (!input.allowed()) return;
    const store = input.storage();
    let records = loadReadOutRecords(store);
    const done = match.won ? readOutOf(state.value, match.moves, match.initialSfen) : null;
    if (done) {
      const added = addReadOut(records, { plies: done.plies, at: Date.now(), eventText: match.eventText, label: match.label, opponent: match.opponent });
      records = added.records;
      state.value = { ...state.value, phase: "done" };
      win.value = { ...done, label: mateLabel(done.plies), text: READ_OUT_TEXT.finish(done.plies), tier: mateTier(done.plies), best: added.isBest };
    }
    const tell = !match.quiet && !records.told && input.mates() > 0;
    // もう使ってみた人には、使い方を知らせない。
    if (tell && !spent.value) news.value = unlocked.value ? READ_OUT_TEXT.news.known : READ_OUT_TEXT.news.new;
    if (done || tell) saveReadOutRecords(store, { ...records, told: records.told || tell });
  }

  return { state, shown, quiet, spent, button, win, news, press, move, undo, reset, restore, finish, snapshot: () => state.value };
}
