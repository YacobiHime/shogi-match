import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { HomeBanner } from "../../core/home/home-lobby.mjs";

/** ひとりでにめくる間隔(ms)。指や矢印で送ったあとも、この時間はめくらない(docs/design/home-roadmap-design.mdの9-22の2)。 */
const BANNER_MS = 6000;

/**
 * ホームのお知らせの何枚目を出しているか(9-6・9-22の2)。見えているあいだだけめくり、指を乗せているあいだと、
 * 動きを減らす設定ではめくらない。
 */
export function useHomeBanner(options: { list: () => HomeBanner[]; shown: () => boolean }) {
  const position = ref(0);
  /** 直前に送った向き(1は次、-1は前)。出てくる側を決める。 */
  const direction = ref(1);
  const count = computed(() => options.list().length);
  const index = computed(() => (count.value ? ((position.value % count.value) + count.value) % count.value : 0));
  const current = computed(() => options.list()[index.value] ?? null);
  let held = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  function stop() {
    if (timer) clearInterval(timer);
    timer = undefined;
  }
  const turning = computed(() => options.shown() && count.value > 1);
  function restart() {
    stop();
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!turning.value || reduced) return;
    timer = setInterval(() => {
      if (!held) move(1);
    }, BANNER_MS);
  }
  function move(step: number) {
    direction.value = step < 0 ? -1 : 1;
    position.value = index.value + step;
  }
  /** 指か矢印で送った。 */
  function step(by: number) {
    move(by);
    restart();
  }
  watch(turning, restart, { immediate: true });
  onBeforeUnmount(stop);
  return { index, count, current, direction, step, hold: (on: boolean) => { held = on; } };
}
