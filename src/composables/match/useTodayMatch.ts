import { computed, ref, shallowRef } from "vue";
import {
  createTodayMatch, describeToday, isPlayable, loadTodayMatch, pauseToday, resumeToday, saveTodayMatch, seeTodayProxy, seeTodayScene, setTodaySettings,
  setTodayWeekday, switchTodayEvent, syncToday, todayStatus,
} from "../../core/events/today/today-match.mjs";
import { publishedNews, seeTodayNews } from "../../core/events/today/today-news.mjs";
import { todayNewsBanner } from "../../core/events/today/today-news-view.mjs";
import { loadOshi } from "../../core/events/ryuo/ryuo-oshi.mjs";
import { localDay } from "../../core/events/today/today-schedule.mjs";
import { todayBanner, todayCardNote, todayNext } from "../../core/events/today/today-words.mjs";

/** シートの種類。閉じていれば空。 */
export type TodayView = "" | "start" | "prep" | "detail" | "news" | "proxy";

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
 * 今日の対局(docs/design/today-match-design.md)。現実の日付で週に1局ずつ進む竜王戦と名人戦の、保存・札・シートの開け閉め。
 * 日付は、ホームを開いたときと画面に戻ってきたときに読み直す(対局中は動かさない)。
 */
export function useTodayMatch(input: TodayMatchInput) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const state = shallowRef<any>(loadTodayMatch(input.storage()));
  const today = ref(localDay());
  const view = ref<TodayView>("");
  /** 推しの棋士(知らせに出たら一言添える)。 */
  const oshiId = ref("");
  /** シートの中で開いてきた順(戻ると1つ前へ)。 */
  let trail: TodayView[] = [];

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
  /** ほかの棋士の結果の札(10章)。 */
  const news = computed(() => todayNewsBanner(state.value, today.value));
  const next = computed(() => todayNext(state.value, today.value));
  const note = computed(() => todayCardNote(state.value, today.value));

  /** 札・「つぎはこれ」・大会の選択から開く。指せる日は準備、分身が指していれば結果、ほかの日は日程。 */
  function open() {
    sync();
    trail = [];
    const { kind } = status.value;
    view.value = kind === "none" ? "start" : kind === "proxy" ? "proxy" : isPlayable(kind) ? "prep" : "detail";
  }
  function close() {
    // 結果を見て閉じたら、ホームの札を次の対局へ進める。
    if (view.value === "proxy") save(seeTodayProxy(state.value));
    trail = [];
    view.value = "";
  }
  /** シートの中で次の画面へ。1つ前の画面を開くときは、戻るのと同じ。 */
  function turnTo(to: TodayView) {
    if (trail.at(-1) === to) trail.pop();
    else if (view.value) trail.push(view.value);
    view.value = to;
  }
  const openDetail = () => turnTo("detail");
  /** ほかの棋士の結果を開く。ホームの札からと、日程と道のりから。開いたら、札は次の知らせまで出さない。 */
  function openNews() {
    if (!view.value) sync();
    if (!publishedNews(state.value, today.value).length) return open();
    oshiId.value = loadOshi(input.storage());
    turnTo("news");
    const seen = seeTodayNews(state.value, today.value);
    if (seen !== state.value) save(seen);
  }
  /** 戻る操作。開いてきた順に戻り、最初の画面ならホームへ。日付が変わって指せなくなった準備へは戻らない。 */
  function goBack() {
    const before = trail.pop();
    if (before && (before !== "prep" || isPlayable(status.value.kind))) view.value = before;
    else close();
  }

  /** 曜日を選んで始める。nowなら、1局目を今日指す。 */
  function begin({ weekday, now }: { weekday: number; now: boolean }) {
    today.value = localDay();
    save(createTodayMatch({ weekday, today: today.value, startNow: now, roster: input.roster(), world: input.world(), userLevel: input.userLevel(), seed: Date.now() }));
    trail = [];
    view.value = isPlayable(status.value.kind) ? "prep" : "detail";
  }
  /** 分身の結果を見て、次へ進む。 */
  function leaveProxy(to: "prep" | "detail") {
    save(seeTodayProxy(state.value));
    trail = [];
    view.value = to;
  }

  return {
    state, today, view, status, described, banner, news, oshiId, next, note, save, sync, open, close, openDetail, openNews, goBack, begin, leaveProxy,
    // 曜日を変えたとき・再開したときは、ほかの棋士の結果を出す日も決め直す。
    setWeekday(weekday: number) {
      save(setTodayWeekday(state.value, { weekday, today: today.value }));
      sync();
    },
    /** この期の棋戦を選び直す(1局目を指すまで)。 */
    switchEvent() {
      save(switchTodayEvent(state.value, { today: today.value, roster: input.roster(), world: input.world(), userLevel: input.userLevel() }));
    },
    pause: () => save(pauseToday(state.value)),
    resume() {
      save(resumeToday(state.value, today.value));
      sync();
    },
    setSettings: (change: { coachLevel?: string; hintLimit?: number; undoLimit?: number }) => save(setTodaySettings(state.value, change)),
    sceneSeen: (id: string) => save(seeTodayScene(state.value, id)),
  };
}
