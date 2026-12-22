import { onBeforeUnmount, ref } from "vue";

/**
 * 相棒が立つホームの形(docs/design/home-roadmap-design.mdの9-19・9-22の1)。
 * tallは縦向き、wideは高さのある横向き(PC・タブレットの横)、lowは背の低い横向き(スマホの横)。
 * 空は、札が入りきらない小さな横向き(前からのタイトル画面を出す)。
 */
export type HomeShape = "tall" | "wide" | "low" | "";

const HOME_TALL_QUERY = "(orientation: portrait)";
const HOME_WIDE_QUERY = "(orientation: landscape) and (min-width: 640px) and (min-height: 320px)";
/** 大きな札とお知らせを並べられる広さ。足りない横向きはlow。 */
const HOME_ROOMY_QUERY = "(min-width: 960px) and (min-height: 560px)";

/**
 * 画面を回すと3つの条件が同時に変わるが、知らせは1つずつ届く。どれが届いても3つとも見直し、
 * 途中の「どの形でもない」一瞬で、開いているタブやシートを閉じないようにする。
 */
export function useHomeShape() {
  const [tall, wide, roomy] = [HOME_TALL_QUERY, HOME_WIDE_QUERY, HOME_ROOMY_QUERY]
    .map((query) => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query) : null));
  const read = (): HomeShape => {
    if (tall?.matches) return "tall";
    if (!wide?.matches) return "";
    return roomy?.matches ? "wide" : "low";
  };
  const shape = ref<HomeShape>(read());
  const sync = () => { shape.value = read(); };
  for (const media of [tall, wide, roomy]) media?.addEventListener?.("change", sync);
  onBeforeUnmount(() => {
    for (const media of [tall, wide, roomy]) media?.removeEventListener?.("change", sync);
  });
  return shape;
}
