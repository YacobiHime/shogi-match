import { computed, ref, shallowRef, watch } from "vue";
import { LESSON_MIN_PLIES, findLessonPoint } from "../../core/analysis/lesson-point.mjs";
import { formatHintMove } from "../../core/coach/match-assists.mjs";
import { opponentVoice } from "../../core/match/match-presence.mjs";
import { lessonWords } from "../../data/lesson-lines.mjs";

export type LessonEvent = "ryuo" | "meijin" | "today";
type Found = NonNullable<Awaited<ReturnType<typeof findLessonPoint>>>;
type Reading = Awaited<ReturnType<Parameters<typeof findLessonPoint>[0]["read"]>>;
/** 終わった大会の対局。 */
type LessonGame = {
  event: LessonEvent;
  opponentId: string;
  /** 結果の窓に出ている対局の呼び名(覚え書きに残す)。 */
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  opponent: any;
  color: "black" | "white";
  moves: string[];
  /** 対局中に残した勝率([手数, あなたの勝率%])。 */
  rates: Array<[number, number]>;
};
/** この局面からの指し直し。終わったら、eventの大会の画面へ戻る。 */
type LessonPractice = {
  event: LessonEvent; sfen: string; color: "black" | "white";
  name: string; dan: string; level: number | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  character: any;
  /** 大会の画面へ戻ったときに開く、同じ回戦の中継ボード(大会の対局から離れるときと同じもの)。リロードのあとはない。 */
  board: unknown;
};
type LessonInput = {
  /** 結果の窓が開いているか。 */
  resultOpen: () => boolean;
  /** 感想戦のできる、負けた大会の対局(できなければnull)。 */
  game: () => LessonGame | null;
  compact: () => boolean;
  sfenAt: (ply: number) => string;
  /** 対局のエンジンで、ply手指した局面(playedがあれば、さらにその手を指した局面)を読む。 */
  read: (ply: number, played: string, options: { nodes: number; maxTimeMs: number }) => Promise<Reading>;
  /** 読みを、助言の読みの順番待ちに乗せる(エンジンは一度に1つの読みしかできない)。 */
  enqueue: (task: () => Promise<void>) => void;
  /** 走っている読みを止める。 */
  stop: () => void;
  /** 1か所が見つかったシートを、はじめて見せたとき。 */
  learned: (opponentId: string, lesson: { kind: string; text: string; ply: number; move: string; label: string; at: number }) => void;
  /** いまの対局の、回戦の中継ボード(なければnull)。 */
  board: () => unknown;
  /** 指し直しの対局を始める(対局準備を通してから、practiceを入れて始める)。 */
  play: (practice: LessonPractice) => void;
};

/**
 * 負けた相手に教わる感想戦(docs/design/opponent-memory-design.mdの7〜11章)。結果の窓が開いているあいだに裏で1か所を探し、シートで見せ、その局面から指し直す。
 * 選び方はcore/analysis/lesson-point.mjs、言葉はdata/lesson-lines.mjs。
 */
export function useLessonPoint(input: LessonInput) {
  const open = ref(false);
  const phase = ref<"idle" | "reading" | "found" | "none">("idle");
  const point = shallowRef<Found | null>(null);
  const practice = shallowRef<LessonPractice | null>(null);
  let generation = 0;
  let taught = false;

  const available = computed(() => {
    const game = input.game();
    return Boolean(game && game.moves.length >= LESSON_MIN_PLIES);
  });

  async function search(run: number) {
    const game = input.game();
    const cancelled = () => run !== generation;
    if (!game || cancelled()) return;
    let found: Found | null = null;
    try {
      found = await findLessonPoint({
        moves: game.moves, first: game.color === "black", rates: game.rates, compact: input.compact(), sfenAt: input.sfenAt, read: input.read, cancelled,
      });
    } catch (error) {
      console.error("感想戦の1か所を調べられませんでした。", error);
    }
    if (cancelled()) return;
    point.value = found;
    phase.value = found ? "found" : "none";
  }
  function begin() {
    if (phase.value !== "idle" || !available.value) return;
    phase.value = "reading";
    const run = generation;
    input.enqueue(() => search(run));
  }
  /** 結果の窓が開いたら、1回だけ調べる。 */
  watch(input.resultOpen, (shown) => { if (shown) begin(); });

  /** 対局から離れたとき・ほかの読み(棋譜解析)を始めるとき。 */
  function cancel() {
    generation += 1;
    if (phase.value !== "reading") return;
    phase.value = "idle";
    input.stop();
  }

  const view = computed(() => {
    const game = input.game();
    if (!open.value || !game) return null;
    const base = { name: String(game.opponent?.name ?? "相手"), color: game.color, state: phase.value === "found" || phase.value === "none" ? phase.value : "reading" as const };
    const spot = point.value;
    if (phase.value !== "found" || !spot) return { ...base, point: null };
    const move = formatHintMove(spot.best, spot.sfen);
    return { ...base, point: { ...spot, ...lessonWords(spot, { voice: opponentVoice(game.opponent ?? {}), move }), move, playedText: formatHintMove(spot.played, spot.sfen) } };
  });
  // 1か所を見せたら、覚え書きを残す(次に同じ相手と当たるとき、札に出る)。
  watch(() => view.value?.point, (shown) => {
    const game = input.game();
    if (!shown || !game || taught) return;
    taught = true;
    input.learned(game.opponentId, { kind: shown.kind, text: shown.note, ply: shown.ply, move: shown.move, label: game.label, at: Date.now() });
  });

  return {
    open, available, view, practice, cancel,
    show: () => {
      // 棋譜解析などで調べるのを止めたあとに開いたら、もう一度調べる。
      begin();
      open.value = true;
    },
    /** 教わった局面から指す。 */
    start: () => {
      const game = input.game();
      const spot = point.value;
      if (!game || !spot) return;
      const { name = "相手", dan = "", level = null, character = null } = game.opponent ?? {};
      input.play({ event: game.event, sfen: spot.sfen, color: game.color, name, dan, level, character, board: input.board() });
    },
    again: () => {
      if (practice.value) input.play({ ...practice.value });
    },
    /** 対局準備を開いた(対局から離れた)とき。 */
    clear: () => {
      cancel();
      open.value = false;
      phase.value = "idle";
      point.value = null;
      practice.value = null;
      taught = false;
    },
    snapshot: () => practice.value && { ...practice.value, board: null },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    restore: (saved: any) => {
      practice.value = saved && ["ryuo", "meijin", "today"].includes(saved.event) && typeof saved.sfen === "string" && typeof saved.name === "string"
        ? { event: saved.event, sfen: saved.sfen, color: saved.color === "white" ? "white" : "black", name: saved.name, dan: String(saved.dan ?? ""), level: Number.isFinite(saved.level) ? saved.level : null, character: saved.character ?? null, board: null }
        : null;
    },
  };
}
