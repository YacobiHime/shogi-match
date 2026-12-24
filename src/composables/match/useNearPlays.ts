import { computed, onMounted, ref, watch } from "vue";
import { PLAY_TRAITS } from "../../core/events/play-traits.mjs";
import { type HomeNearState, NEAR_ORDER, farCount, loadHomeNear, nearPlays, saveHomeNear, seeNear } from "../../core/home/home-near.mjs";
import type { NearItem } from "../../screens/home/PlayNearby.vue";

/** 遊びの札の名前と絵。持ち味の1行は、全部の一覧(あそぶのタブ・大会の選択)と同じ言葉。 */
const CARDS: { [id: string]: { label: string; icon: string; trait: string } } = {
  ryuo: { label: "竜王戦", icon: "tournament", trait: PLAY_TRAITS.ryuo },
  match: { label: "自由対局", icon: "match", trait: "相手と持ち時間を選んで指す" },
  story: { label: "物語", icon: "story", trait: "羽音や百花たちの話を読む" },
  pair: { label: "ペア将棋", icon: "pair", trait: PLAY_TRAITS.pair },
  weekly: { label: "今週のお祭り", icon: "weekly", trait: PLAY_TRAITS.weekly },
  today: { label: "今日の対局", icon: "day", trait: PLAY_TRAITS.today },
  team: { label: "団体戦", icon: "team", trait: "羽音と組んで出る" },
  meijin: { label: "名人戦", icon: "meijin", trait: PLAY_TRAITS.meijin },
  tsume: { label: "詰将棋選手権", icon: "tsume", trait: "5人で同時に解く" },
};
/** 大会の選択にはないもの(ホームに札がある)。 */
const HOME_ONLY = ["match", "story"];

/**
 * 育つ景色(docs/design/home-roadmap-design.mdの10章)。近くに見せる遊びと、全部見る・近くだけの切り替え。
 */
export function useNearPlays(input: {
  storage: () => Storage | null;
  records: () => Parameters<typeof nearPlays>[0];
  /** 札の記録の1行(まだなければ空)。 */
  notes: () => { [id: string]: string };
  /** 「つぎはこれ」の行き先の札と、期の途中の札。 */
  target: () => string;
  going: () => { [id: string]: boolean };
  /** 遊びの札が並んだ画面を見ているか。離れたら、NEWの印を消す。 */
  shown: () => boolean;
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
  /** 全部を並べるか(期を終えたか、自分で選んだか)。 */
  const all = computed(() => view.value.open || state.value.all);
  const has = (id: string) => all.value || view.value.near.includes(id);
  /** 札の印は1つだけ。勧める先・期の途中・新しく見えたものの順。 */
  function tag(id: string) {
    if (input.target() === id) return "つぎ";
    if (input.going()[id]) return "つづき";
    return !all.value && view.value.near.includes(id) && !state.value.seen.includes(id) ? "NEW" : "";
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
  return { all, has, tag, play, select, canFold, setAll: (on: boolean) => save({ ...state.value, all: on }) };
}
