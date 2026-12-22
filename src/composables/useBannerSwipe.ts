import { computed, onBeforeUnmount, ref } from "vue";
import { swipeStep } from "../core/home/home-lobby.mjs";

/** 指についてくる量の上限(px)。送れることが手元で分かればよいので、札は大きく動かさない。 */
const FOLLOW_MAX = 18;
/** 送ったあとに届くclickを、押したことにしない時間(ms)。マウスでは、離したところでclickが来る。 */
const CLICK_GUARD_MS = 400;

/**
 * ホームのお知らせを指で送る(docs/design/home-roadmap-design.mdの9-22の2)。相棒が立つホームと今までの形のホームで使う。
 * handlersをお知らせのボタンにv-onで付け、styleで指についてくるずれを渡す。
 */
export function useBannerSwipe(options: {
  /** 次(1)か前(-1)へ送る。 */
  step: (step: number) => void;
  /** 押した。 */
  press: () => void;
  /** 送る先があるか(2枚以上)。 */
  many: () => boolean;
}) {
  let start: { id: number; x: number; y: number } | null = null;
  let steppedAt = -Infinity;
  const drag = ref(0);
  const style = computed(() => (drag.value ? { translate: `${drag.value}px 0`, transition: "none" } : undefined));
  function end() {
    start = null;
    drag.value = 0;
  }
  const handlers = {
    pointerdown(event: PointerEvent) {
      if (!options.many() || !event.isPrimary || event.button > 0) return;
      start = { id: event.pointerId, x: event.clientX, y: event.clientY };
      // 札の外まで動かしても、離したところまで受け取る。
      (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    },
    pointermove(event: PointerEvent) {
      if (!start || event.pointerId !== start.id) return;
      const dx = event.clientX - start.x;
      const near = Math.abs(dx) <= Math.abs(event.clientY - start.y) ? 0 : dx * 0.4;
      drag.value = Math.round(Math.max(-FOLLOW_MAX, Math.min(FOLLOW_MAX, near)));
    },
    pointerup(event: PointerEvent) {
      if (!start || event.pointerId !== start.id) return;
      const step = swipeStep(event.clientX - start.x, event.clientY - start.y);
      end();
      if (!step) return;
      steppedAt = event.timeStamp;
      options.step(step);
    },
    pointercancel: end,
    keydown(event: KeyboardEvent) {
      if (!options.many() || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      event.preventDefault();
      options.step(event.key === "ArrowRight" ? 1 : -1);
    },
    click(event: MouseEvent) {
      if (event.timeStamp - steppedAt < CLICK_GUARD_MS) return;
      options.press();
    },
  };
  onBeforeUnmount(end);
  return { handlers, style };
}
