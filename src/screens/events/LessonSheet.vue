<template>
  <!--
    負けた相手に教わる感想戦(docs/design/opponent-memory-design.mdの9章)。結果の窓の上に重ねて開き、相手が1か所だけ教えてくれる。
    盤は読むだけ。背景・「閉じる」・Esc・戻る操作で閉じて、結果の窓へ戻る。
  -->
  <div class="lesson" role="dialog" aria-modal="true" aria-labelledby="lesson-title" data-lesson @click.self="emit('close')" @keydown.esc.stop="emit('close')">
    <section class="lesson__panel" :class="{ 'lesson__panel--board': view.point }">
      <header class="lesson__head">
        <span v-if="face" class="lesson__face" :class="`lesson__face--${face.tone}`" aria-hidden="true"><img v-if="face.sprite" :src="face.sprite" alt="" draggable="false"><template v-else>{{ face.char }}</template></span>
        <h2 id="lesson-title"><small>感想戦</small>{{ view.name }}</h2>
      </header>
      <template v-if="view.point">
        <div ref="stageEl" class="lesson__stage">
          <div class="lesson__board" :style="boardBoxStyle">
            <ShogiMatchBoard
              :sfen="view.point.sfen"
              :last-move="view.point.lastMove"
              :candidates="[{ usi: view.point.best, guideKind: 'ai' }]"
              :allow-move="false"
              :enable-drag-and-drop="false"
              :flip="view.color === 'white'"
              :mobile="true"
              layout="portrait"
              :asset-base-url="assetBaseUrl"
              :black-player-name="view.color === 'black' ? 'あなた' : view.name"
              :white-player-name="view.color === 'white' ? 'あなた' : view.name"
              @resize="onBoardResize"
            />
          </div>
        </div>
        <div class="lesson__talk">
          <p :class="view.point.spoken ? 'lesson__speech' : 'lesson__narration'" data-lesson-text>{{ view.point.spoken ? `「${view.point.text}」` : view.point.text }}</p>
          <p class="lesson__played">あなたの手は{{ view.point.playedText }}。矢印が{{ view.point.move }}。</p>
          <p class="lesson__note" data-lesson-note><b>覚え書き</b>{{ view.point.note }}</p>
        </div>
      </template>
      <p v-else-if="view.state === 'none'" class="lesson__narration" data-lesson-none>これという1か所は、見つかりませんでした。少しずつ差がついた一局でした。</p>
      <p v-else class="lesson__narration" role="status" data-lesson-reading>{{ view.name }}が、盤を見返しています……</p>
      <div class="lesson__buttons">
        <button v-if="view.point" type="button" class="lesson__play" data-lesson-play @click="emit('play')">この局面から指す</button>
        <button ref="closeButton" type="button" class="lesson__close" data-lesson-close @click="emit('close')">閉じる</button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";

type LessonView = {
  name: string;
  color: "black" | "white";
  state: "reading" | "found" | "none";
  point: { sfen: string; lastMove: string; best: string; text: string; spoken: boolean; note: string; move: string; playedText: string } | null;
};
defineProps({
  view: { type: Object as PropType<LessonView>, required: true },
  /** 相手の顔(対局の欄と同じ)。 */
  face: { type: Object as PropType<{ char: string; tone: string; sprite: string } | null>, default: null },
  assetBaseUrl: { type: String, default: "." },
});
const emit = defineEmits<{ close: []; play: [] }>();
const closeButton = ref<HTMLButtonElement | null>(null);
onMounted(() => { void nextTick(() => closeButton.value?.focus()); });

// 盤の枠を、描かれる盤と同じ大きさにする(仲間の盤 TeamPeekSheet.vue と同じ方法)。
const stageEl = ref<HTMLElement | null>(null);
const boardBoxStyle = ref<Record<string, string>>({});
const boardAspect = ref(878 / 1128);
function onBoardResize({ width, height }: { width: number; height: number }) {
  if (width > 0 && height > 0 && Math.abs(width / height - boardAspect.value) > 0.005) boardAspect.value = width / height;
}
function layoutBoardBox() {
  const stage = stageEl.value;
  if (!stage) return;
  const width = Math.max(1, Math.floor(Math.min(stage.clientWidth, stage.clientHeight * boardAspect.value)));
  boardBoxStyle.value = { width: `${width}px`, height: `${Math.max(1, Math.floor(width / boardAspect.value))}px` };
}
const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => layoutBoardBox()) : null;
watch(stageEl, (stage) => {
  observer?.disconnect();
  if (stage) observer?.observe(stage);
  layoutBoardBox();
});
watch(boardAspect, layoutBoardBox);
onBeforeUnmount(() => observer?.disconnect());
</script>

<style>
.shogi-game .lesson {
  /* 結果の窓(z-index 100)の上に重ねる。 */
  position: fixed; inset: 0; z-index: 110; display: grid; grid-template-rows: minmax(0, 1fr); place-items: center;
  box-sizing: border-box; padding: max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom)); background: rgba(10, 18, 30, 0.72);
}
.shogi-game .lesson__panel {
  display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 0.6rem; box-sizing: border-box;
  width: min(30rem, 100%); max-height: 100%; overflow-y: auto; padding: 0.8rem;
  border: 2px solid rgba(255, 252, 244, 0.4); border-radius: 0.8rem; color: #fffcf4; background: #1d303f; box-shadow: 0 8px 0 rgba(0, 0, 0, 0.35);
}
/* 盤のあるときは、文とボタンの残りの高さを盤に使う。盤の最低の大きさを先に取り、入りきらなければ全体を送る。 */
.shogi-game .lesson__panel--board { grid-template-rows: auto minmax(17rem, 1fr) auto auto; height: min(100%, 54rem); }
.shogi-game .lesson__head { display: flex; align-items: center; gap: 0.6rem; }
.shogi-game .lesson__head h2 { display: grid; margin: 0; font-size: 1.05rem; line-height: 1.3; }
.shogi-game .lesson__head small { color: #cfd8de; font-size: 0.78rem; font-weight: 700; }
.shogi-game .lesson__face {
  display: grid; flex: none; place-items: center; width: 2.6rem; height: 2.6rem; overflow: hidden; box-sizing: border-box;
  border: 2px solid #fffcf4; border-radius: 50%; color: #172632; background: #d9b860; font-size: 1.2rem; font-weight: 900;
}
.shogi-game .lesson__face--attack { color: #fffcf4; background: #c8433a; }
.shogi-game .lesson__face--defense { color: #fffcf4; background: #3d6fa5; }
.shogi-game .lesson__face img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 0; image-rendering: pixelated; }
.shogi-game .lesson__stage { display: grid; place-items: center; min-height: 0; overflow: hidden; }
.shogi-game .lesson__board { position: relative; }
.shogi-game .lesson__board .shogi-match-theme-controls { display: none; }
.shogi-game .lesson__talk { display: grid; gap: 0.4rem; }
.shogi-game .lesson__talk p, .shogi-game .lesson__narration { margin: 0; line-height: 1.55; }
.shogi-game .lesson__speech { padding: 0.55rem 0.75rem; border-radius: 0.7rem; color: #1d303f; background: #fffcf4; font-weight: 800; }
.shogi-game .lesson__narration { padding: 0.4rem 0.1rem; font-weight: 700; }
.shogi-game .lesson__played { color: #cfd8de; font-size: 0.82rem; }
.shogi-game .lesson__note { padding: 0.45rem 0.7rem; border-left: 4px solid #f1a54c; background: #2b465b; font-size: 0.92rem; font-weight: 800; }
.shogi-game .lesson__note b { display: block; color: #ffd9a3; font-size: 0.78rem; }
.shogi-game .lesson__buttons { display: grid; gap: 0.4rem; }
.shogi-game .lesson__buttons button { min-height: 44px; border-radius: 999px; font: inherit; font-weight: 900; cursor: pointer; }
.shogi-game .lesson__play { min-height: 52px !important; border: 0; color: #172632; background: #f1a54c; font-size: 1.05rem !important; }
.shogi-game .lesson__close { border: 2px solid rgba(255, 252, 244, 0.45); color: #fffcf4; background: transparent; }
.shogi-game .lesson__buttons button:focus-visible { outline: 3px solid #fffcf4; outline-offset: 2px; }
/* 背の低いスマホは、ボタンを1列に並べて盤を広げる。それでも入りきらない高さなら、ボタンを下に残して送る。 */
@media (orientation: portrait) and (max-height: 720px) {
  .shogi-game .lesson__panel--board .lesson__buttons {
    position: sticky; bottom: -0.8rem; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); margin-bottom: -0.8rem; padding: 0.2rem 0 0.8rem; background: #1d303f;
  }
}
/* 横向きのスマホは、盤の横に文とボタンを並べる。 */
@media (orientation: landscape) and (max-height: 560px) {
  .shogi-game .lesson__panel--board {
    grid-template-areas: "stage head" "stage talk" "stage buttons"; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); grid-template-rows: auto minmax(0, 1fr) auto;
    width: min(100%, 50rem); height: 100%; padding: 0.5rem 0.8rem; column-gap: 0.8rem; row-gap: 0.4rem;
  }
  .shogi-game .lesson__panel--board .lesson__head { grid-area: head; }
  .shogi-game .lesson__panel--board .lesson__stage { grid-area: stage; }
  .shogi-game .lesson__panel--board .lesson__talk { grid-area: talk; align-content: start; min-height: 0; overflow-y: auto; }
  .shogi-game .lesson__panel--board .lesson__buttons { grid-area: buttons; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: end; }
}
</style>
