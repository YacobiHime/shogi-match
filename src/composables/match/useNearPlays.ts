import { computed, onMounted, ref, watch } from "vue";
import { PLAY_TRAITS } from "../../core/events/play-traits.mjs";
import { type HomeNearState, NEAR_ORDER, farCount, loadHomeNear, nearNews, nearPlays, saveHomeNear, seeNear, sideTrip } from "../../core/home/home-near.mjs";
import type { NearItem } from "../../screens/home/PlayNearby.vue";

/** 遊びの札の名前と絵。持ち味の1行は、全部の一覧(あそぶのタブ・大会の選択)と同じ言葉。 */
const CARDS: { [id: string]: { label: string; icon: string; trait: string } } = {
  ryuo: { label: "竜王戦", icon: "tournament", trait: PLAY_TRAITS.ryuo },
  match: { label: "自由対局", icon: "match", trait: PLAY_TRAITS.match },
  story: { label: "物語", icon: "story", trait: PLAY_TRAITS.story },
  pair: { label: "ペア将棋", icon: "pair", trait: PLAY_TRAITS.pair },
  weekly: { label: "今週のお祭り", icon: "weekly", trait: PLAY_TRAITS.weekly },
  gonin: { label: "五人抜き", icon: "gonin", trait: PLAY_TRAITS.gonin },
  today: { label: "今日の対局", icon: "day", trait: PLAY_TRAITS.today },
  team: { label: "団体戦", icon: "team", trait: PLAY_TRAITS.team },
  meijin: { label: "名人戦", icon: "meijin", trait: PLAY_TRAITS.meijin },
  tsume: { label: "詰将棋選手権", icon: "tsume", trait: PLAY_TRAITS.tsume },
};
/** 棋士の道は札ではなく帯なので、名前だけ。 */
const nameOf = (id: string) => (id === "road" ? "棋士の道" : CARDS[id].label);
/** 大会の選択にはないもの(ホームに札がある)。 */
const HOME_ONLY = ["match", "story"];

/**
 * 育つ景色(docs/design/home-roadmap-design.mdの10章)。近くに見せる遊びと、全部見る・近くだけの切り替え。
 */
export function useNearPlays(input: {
  storage: () => Storage | null;
  records: () => { touched: string[] } & Omit<NonNullable<Parameters<typeof nearPlays>[0]>, "touched">;
  /** 札の記録の1行(まだなければ空)。 */
  notes: () => { [id: string]: string };
  /** 「つぎはこれ」の行き先の札と、期の途中の札。 */
  target: () => string;
  going: () => { [id: string]: boolean };
  /** 遊びの札が並んだ画面を見ているか。離れたら、NEWの印を消す。 */
  shown: () => boolean;
  /** 対局の結果の窓が開いているか(教室・棋力測定・研究の対局は除く)。 */
  result: () => boolean;
}) {
  const view = computed(() => nearPlays(input.records()));
  const saved = loadHomeNear(input.storage());
  // まだ保存がなければ、画面ができたときに近くにあるものを見たことにする(記録は、この部品より後で用意されるものも見る)。
  const state = ref<HomeNearState>(saved ?? { all: false, seen: [...NEAR_ORDER] });
  if (!saved) onMounted(() => save({ all: false, seen: view.value.near }));
  function save(next: HomeNearState) {
    if (next === state.value) return;
    state.value = next;
    saveHomeNear(input.storage(), next);
  }
  watch(input.shown, (shown, before) => { if (before && !shown) save(seeNear(state.value, view.value.near)); });
  /** 新しく見えて、まだ見ても遊んでもいない遊び。 */
  const fresh = computed(() => {
    const { touched } = input.records();
    return all.value && !view.value.open ? [] : view.value.near.filter((id) => !state.value.seen.includes(id) && !touched.includes(id));
  });
  /** 結果の窓の1行(10-4の4)。1つの遊びは1回だけ知らせ、同じ窓を開き直しても残す。 */
  const news = ref<{ label: string; note: string } | null>(null);
  watch(() => (input.result() ? fresh.value.filter((id) => !state.value.told?.includes(id)).join() : ""), (ids) => {
    if (!ids) return;
    news.value = nearNews(ids.split(",").map(nameOf), view.value.open);
    save({ ...state.value, told: [...(state.value.told ?? []), ...ids.split(",")] });
  });
  /** 「つぎはこれ」の隣の寄り道(10-4の5)。 */
  const side = computed(() => {
    const now = new Date();
    const trip = sideTrip({
      near: view.value.near, fresh: fresh.value, touched: input.records().touched, target: input.target(),
      day: Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000),
    });
    if (!trip) return null;
    return { ...trip, label: trip.id === "match" ? "もう指せる人は、対局へ" : `${trip.fresh ? "新しい遊び" : "寄り道"}：${nameOf(trip.id)}` };
  });
  /** 全部を並べるか(期を終えたか、自分で選んだか)。 */
  const all = computed(() => view.value.open || state.value.all);
  const has = (id: string) => all.value || view.value.near.includes(id);
  /** 札の印は1つだけ。勧める先・期の途中・新しく見えたものの順。 */
  function tag(id: string) {
    if (input.target() === id) return "つぎ";
    if (input.going()[id]) return "つづき";
    return !all.value && fresh.value.includes(id) ? "NEW" : "";
  }
  function cards(skip: string[]) {
    const items: NearItem[] = view.value.near.filter((id) => CARDS[id] && !skip.includes(id)).map((id) => ({
      id, ...CARDS[id], record: input.notes()[id] ?? "", tag: tag(id),
      attrs: (id === "match" ? { "data-play-match": "" } : id === "story" ? { "data-play-story": "" } : { "data-tournament": id }) as Record<string, string>,
    }));
    const { ahead, near } = view.value;
    return {
      items,
      ahead: ahead ? { icon: CARDS[ahead.id].icon, hint: ahead.hint } : null,
      more: farCount(near, NEAR_ORDER.filter((id) => !skip.includes(id))),
      road: near.includes("road"),
    };
  }
  /** あそぶのタブと、大会の選択(横向き)の中身。全部を並べるときはnull。 */
  const play = computed(() => (all.value ? null : cards([])));
  const select = computed(() => (all.value ? null : cards(HOME_ONLY)));
  /** 自分で全部見る形にした人だけに、戻す道を出す。 */
  const canFold = computed(() => state.value.all && !view.value.open);
  return { all, has, side, news, clearNews: () => { news.value = null; }, see: (id: string) => save(seeNear(state.value, [id])), tag, play, select, canFold, setAll: (on: boolean) => save({ ...state.value, all: on }) };
}
