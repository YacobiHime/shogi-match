import { computed, shallowRef, watch } from "vue";
import { aimArrows, aimPosition, aimSearchSettings, type AimArrow } from "../../core/coach/aim-view.mjs";

type AimSearch = { nodes: number; maxTimeMs: number; multiPv: number };

/** 裏の読みがほかの用事で止められたときに、読み直す回数。 */
const RETRIES = 2;

/**
 * 自分の手番のたびに、相手の次に指したい手を読んで点線の矢印にする(docs/design/weekly-festival-design.mdの10-3)。
 * 局面が変わったら消し、次の自分の手番でまた読む。始めの手番・待った・リロードのあとも、同じ道で出る。
 */
export function useAimView(input: {
  /** この手番に出す狙いの数。出さないときは0。 */
  lines: () => number;
  /** 自分の手番か(対局中で、検討中でなく、エンジンが動く)。 */
  ready: () => boolean;
  sfen: () => string;
  player: () => "black" | "white";
  mobile: () => boolean;
  /** 助言の待ち行列へ積む。CPUが指す前に、必ず空になる列。 */
  enqueue: (task: () => Promise<void>) => void;
  search: (sfen: string, settings: AimSearch) => Promise<{ candidates: { rank?: number; move?: string }[]; interrupted: boolean }>;
}) {
  const arrows = shallowRef<AimArrow[]>([]);
  /** 読む局面と本数。変わるたびに読み直す。 */
  const key = computed(() => (input.lines() > 0 && input.ready() ? `${input.lines()} ${input.sfen()}` : ""));

  watch(key, (now) => {
    arrows.value = [];
    const target = now ? aimPosition(input.sfen()) : null;
    if (!target) return;
    const lines = input.lines();
    input.enqueue(async () => {
      for (let tries = 0; tries <= RETRIES && key.value === now; tries += 1) {
        // 相手の駒を盤に描き終えてから読む(エンジンの重い計算で、駒の動きを止めない)。
        await new Promise((resolve) => setTimeout(resolve, 16));
        if (key.value !== now) return;
        const { candidates, interrupted } = await input.search(target, aimSearchSettings(input.mobile(), lines));
        if (key.value !== now) return;
        if (interrupted) continue;
        arrows.value = aimArrows(candidates, input.player(), lines);
        return;
      }
    });
  });

  return { arrows };
}
