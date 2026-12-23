import { computed, ref, shallowRef } from "vue";
import {
  createTodayMatch, describeToday, isPlayable, loadTodayMatch, pauseToday, resumeToday, saveTodayMatch, seeTodayProxy, seeTodayScene, setTodaySettings,
  setTodayWeekday, syncToday, todayStatus,
} from "../../core/events/today/today-match.mjs";
import { localDay } from "../../core/events/today/today-schedule.mjs";
import { todayBanner, todayCardNote, todayNext } from "../../core/events/today/today-words.mjs";

/** シートの種類。閉じていれば空。 */
export type TodayView = "" | "start" | "prep" | "detail" | "proxy";

type TodayMatchInput = {
  storage: () => Storage | null;
  /** 棋士の名簿(なければ作る)。読むだけで、書き換えない。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roster: () => any;
  /** 期の始めに使う、いつもの世界(大会と同じ物差し)。 */
  world: () => { difficulty: number; world: number | undefined };
  userLevel: () => number;
  userName: () => string;
  /** 分身の能力と得意戦法。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  avatar: (difficulty: number, world: number | undefined) => any;
  /** 今日の対局を指しかけのまま中断しているか(分身に指させない)。 */
  suspended: () => boolean;
  /** 始める前の人にも札を出すか(1局も指していない人には出さない)。 */
  invite: () => boolean;
};

/**
 * 今日の対局(docs/design/today-match-design.md)。現実の日付で週に1局ずつ進む竜王戦の、保存・札・シートの開け閉め。
 * 日付は、ホームを開いたときと画面に戻ってきたときに読み直す(対局中は動かさない)。
 */
export function useTodayMatch(input: TodayMatchInput) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const state = shallowRef<any>(loadTodayMatch(input.storage()));
  const today = ref(localDay());
  const view = ref<TodayView>("");
  /** 準備のシートから日程を開いたか(戻ると準備へ)。 */
  let fromPrep = false;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function save(next: any) {
    state.value = next;
    saveTodayMatch(input.storage(), next);
  }

  /** 日付に合わせる。期限を過ぎていれば分身が1局だけ指し、期が終わっていれば次の期を始める。 */
  function sync() {
    today.value = localDay();
    const current = state.value;
    if (!current) return;
    const world = input.world();
    const next = syncToday(current, {
      today: today.value, suspended: input.suspended(), roster: input.roster(), world, userLevel: input.userLevel(), userName: input.userName(),
      avatar: input.avatar(world.difficulty, world.world),
    });
    if (next !== current) save(next);
  }

  const status = computed(() => todayStatus(state.value, today.value));
  const described = computed(() => describeToday(state.value));
  const banner = computed(() => (state.value || input.invite() ? todayBanner(state.value, today.value) : null));
  const next = computed(() => todayNext(state.value, today.value));
  const note = computed(() => todayCardNote(state.value, today.value));

  /** 札・「つぎはこれ」・大会の選択から開く。指せる日は準備、分身が指していれば結果、ほかの日は日程。 */
  function open() {
    sync();
    fromPrep = false;
    const { kind } = status.value;
    view.value = kind === "none" ? "start" : kind === "proxy" ? "proxy" : isPlayable(kind) ? "prep" : "detail";
  }
  function close() {
    // 結果を見て閉じたら、ホームの札を次の対局へ進める。
    if (view.value === "proxy") save(seeTodayProxy(state.value));
    view.value = "";
  }
  function openDetail() {
    fromPrep = view.value === "prep";
    view.value = "detail";
  }
  /** 戻る操作。準備から開いた日程は準備へ、ほかはホームへ。 */
  function goBack() {
    if (view.value === "detail" && fromPrep && isPlayable(status.value.kind)) view.value = "prep";
    else close();
  }

  /** 曜日を選んで始める。nowなら、1局目を今日指す。 */
  function begin({ weekday, now }: { weekday: number; now: boolean }) {
    today.value = localDay();
    save(createTodayMatch({ weekday, today: today.value, startNow: now, roster: input.roster(), world: input.world(), userLevel: input.userLevel(), seed: Date.now() }));
    fromPrep = false;
    view.value = isPlayable(status.value.kind) ? "prep" : "detail";
  }
  /** 分身の結果を見て、次へ進む。 */
  function leaveProxy(to: "prep" | "detail") {
    save(seeTodayProxy(state.value));
    fromPrep = false;
    view.value = to;
  }

  return {
    state, today, view, status, described, banner, next, note, save, sync, open, close, openDetail, goBack, begin, leaveProxy,
    setWeekday: (weekday: number) => save(setTodayWeekday(state.value, { weekday, today: today.value })),
    pause: () => save(pauseToday(state.value)),
    resume: () => save(resumeToday(state.value, today.value)),
    setSettings: (change: { coachLevel?: string; hintLimit?: number; undoLimit?: number }) => save(setTodaySettings(state.value, change)),
    sceneSeen: (id: string) => save(seeTodayScene(state.value, id)),
  };
}
