<template>
  <!--
    名場面の札の盤の絵(docs/design/highlight-card-design.mdの4-2)。対局と同じ盤の部品を小さく出し、駒台と名札は枠の外に隠す。
    盤の部品は重いので、見えているあいだだけ描く。
  -->
  <span ref="root" class="highlight-board" aria-hidden="true">
    <span v-if="visible && frame" class="highlight-board__inner">
      <ShogiMatchBoard
        :sfen="frame.sfen"
        :last-move="frame.move"
        :allow-move="false"
        :enable-drag-and-drop="false"
        :flip="game.color === 'white'"
        :mobile="true"
        layout="portrait"
        :asset-base-url="assetBaseUrl"
        black-player-name=""
        white-player-name=""
      />
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type PropType } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import { highlightFrame, type HighlightGame } from "../../core/progress/highlight-cards.mjs";

const props = defineProps({
  game: { type: Object as PropType<HighlightGame>, required: true },
  ply: { type: Number, required: true },
  assetBaseUrl: { type: String, default: "." },
});
const root = ref<HTMLElement | null>(null);
const visible = ref(typeof IntersectionObserver === "undefined");
const frame = computed(() => (visible.value ? highlightFrame(props.game, props.ply) : null));
let observer: IntersectionObserver | null = null;
onMounted(() => {
  if (visible.value || !root.value) return;
  observer = new IntersectionObserver((entries) => { visible.value = entries.some(({ isIntersecting }) => isIntersecting); }, { rootMargin: "160px" });
  observer.observe(root.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<style>
/* 縦の盤の枠(878×1128)のうち、9×9の盤(878×960)だけを見せる。上下の駒台(84ずつ)は枠の外。 */
.shogi-game .highlight-board { position: relative; display: block; overflow: hidden; aspect-ratio: 878 / 960; background: #d9b877; isolation: isolate; pointer-events: none; }
.shogi-game .highlight-board__inner { position: absolute; inset: -8.75% 0 auto; display: block; height: 117.5%; }
.shogi-game .highlight-board .shogi-match-theme-controls { display: none; }
</style>
