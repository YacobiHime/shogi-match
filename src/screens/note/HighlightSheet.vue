<template>
  <!--
    名場面の札を押したとき(docs/design/highlight-card-design.mdの4-3)。場面を大きな盤で見せ、前後の手順を動かす。
    その場面から指す・研究で開く・表紙にする・留める・消す。
  -->
  <div
    class="shogi-note__sheet highlight-sheet"
    role="dialog"
    aria-modal="true"
    aria-labelledby="highlight-sheet-title"
    data-highlight-sheet
    @click.self="emit('close')"
    @keydown.esc.stop="emit('close')"
    @keydown.left.prevent="step(-1)"
    @keydown.right.prevent="step(1)"
  >
    <div class="highlight-sheet__panel" :class="`highlight-card--${view.kind}`">
      <header class="highlight-sheet__head">
        <div>
          <h2 id="highlight-sheet-title">{{ view.title }}</h2>
          <p>{{ headline }}</p>
        </div>
        <button ref="closeButton" type="button" class="highlight-sheet__close" aria-label="閉じる" data-highlight-close @click="emit('close')">×</button>
      </header>

      <div ref="stageEl" class="highlight-sheet__stage">
        <div class="highlight-sheet__board" :style="boardBoxStyle">
          <ShogiMatchBoard
            v-if="frame"
            :sfen="frame.sfen"
            :last-move="frame.move"
            :allow-move="false"
            :enable-drag-and-drop="false"
            :flip="view.flip"
            :mobile="true"
            layout="portrait"
            :asset-base-url="assetBaseUrl"
            :black-player-name="view.flip ? view.vs : 'あなた'"
            :white-player-name="view.flip ? 'あなた' : view.vs"
            @resize="onBoardResize"
          />
        </div>
      </div>

      <div class="highlight-sheet__side">
        <!-- 動かしても高さが変わらないよう、手の行と「何が良かったか」の欄はいつも取っておく。 -->
        <div class="highlight-sheet__said">
          <p class="highlight-sheet__move" aria-live="polite" data-highlight-move>
            <b>{{ frame?.ply ? `${frame.ply}手目 ${frame.text}` : "はじめの局面" }}</b><em v-if="frame?.ply === view.ply">この一手</em>
          </p>
          <ul class="highlight-sheet__good">
            <li v-for="reason in view.reasons" :key="reason.title"><template v-if="view.reasons.length > 1"><b>{{ reason.title }}</b></template>{{ reason.good }}</li>
          </ul>
          <button type="button" class="highlight-sheet__share" data-share-open @click="share">{{ GAME_NAME_TEXT.share }}</button>
        </div>
        <div class="highlight-sheet__steps" role="group" aria-label="前後の手順">
          <button type="button" class="shogi-note__button" :disabled="index <= 0" data-highlight-prev @click="step(-1)">前へ</button>
          <button type="button" class="shogi-note__button" data-highlight-play @click="togglePlay">{{ playing ? "止める" : "再生" }}</button>
          <button type="button" class="shogi-note__button" :disabled="index >= frames.length - 1" data-highlight-next @click="step(1)">次へ</button>
        </div>
        <button type="button" class="shogi-note__button shogi-note__button--primary" data-highlight-fight @click="fight">{{ startPly + 1 }}手目から指す</button>
        <div v-if="!removing" class="highlight-sheet__tools">
          <button type="button" class="shogi-note__button" data-highlight-research @click="research">研究で開く</button>
          <button type="button" class="shogi-note__button" :aria-pressed="view.cover" data-highlight-cover @click="toggleCover">{{ view.cover ? "表紙にした" : "表紙にする" }}</button>
          <button type="button" class="shogi-note__button" :aria-pressed="view.pinned" data-highlight-pin @click="togglePin">{{ view.pinned ? "留めた" : "留める" }}</button>
          <button type="button" class="shogi-note__button" data-highlight-remove @click="askRemove">消す</button>
        </div>
        <div v-else class="highlight-sheet__tools highlight-sheet__tools--confirm" role="group" aria-label="この札を消す？">
          <span>この札を消す？</span>
          <button ref="keepButton" type="button" class="shogi-note__button" data-highlight-keep @click="removing = false">残す</button>
          <button type="button" class="shogi-note__button" data-highlight-remove-yes @click="emit('remove', view.id)">消す</button>
        </div>
        <p class="highlight-sheet__note" aria-live="polite" data-highlight-note>{{ note || "同じ強さの相手と指すよ。レーティングには数えないよ。" }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import { STANDARD_SFEN } from "../../board/game-state";
import { HIGHLIGHT_PIN_LIMIT, highlightFrames, highlightMoves, playFrom, replayRange, type highlightView } from "../../core/progress/highlight-cards.mjs";
import { GAME_NAME_TEXT } from "../../data/game-name-lines.mjs";
import { HIGHLIGHT_TEXT } from "../../data/highlight-text.mjs";
import { partnerEntry } from "../../core/progress/partner.mjs";

/** 再生の1手の間と、場面の手で止まる長さ。 */
const STEP_MS = 850;
const SCENE_MS = 2000;

const props = defineProps({
  view: { type: Object as PropType<ReturnType<typeof highlightView>>, required: true },
  /** もう留められないか(留められる数に届いた)。 */
  pinFull: { type: Boolean, default: false },
  assetBaseUrl: { type: String, default: "." },
});
const emit = defineEmits<{
  close: [];
  /** この場面から指す。 */
  play: [scene: { sfen: string; color: "black" | "white"; level: number | null; title: string }];
  /** 1局全部を、研究モードで開く。 */
  research: [request: { sfen: string; moves: string[]; ply: number; name: string }];
  cover: [id: string];
  pin: [id: string, on: boolean];
  remove: [id: string];
  /** この場面を画像にする(docs/design/highlight-card-design.mdの8章)。 */
  share: [];
}>();

const range = computed(() => replayRange(props.view.game, props.view.card));
const frames = computed(() => highlightFrames(props.view.game, range.value.start, range.value.end));
const sceneIndex = computed(() => Math.max(0, frames.value.findIndex(({ ply }) => ply === props.view.ply)));
const index = ref(sceneIndex.value);
const frame = computed(() => frames.value[index.value] ?? null);
const headline = computed(() => [
  props.view.name, props.view.match, props.view.vs ? `対 ${props.view.vs}` : "", props.view.game.partner ? `${partnerEntry(props.view.game.partner).short}と二人で` : "", props.view.date,
].filter(Boolean).join("・"));

// ---- 再生。自動では始めない(押した人だけが見る)。
const playing = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
function stop() {
  playing.value = false;
  clearTimeout(timer);
}
function tick() {
  if (index.value >= frames.value.length - 1) {
    stop();
    return;
  }
  index.value += 1;
  timer = setTimeout(tick, index.value === sceneIndex.value ? SCENE_MS : STEP_MS);
}
function togglePlay() {
  if (playing.value) {
    stop();
    return;
  }
  // 場面か終わりにいるときは、少し前から見せる。途中で止めたときは、そこから続ける。
  if (index.value === sceneIndex.value || index.value >= frames.value.length - 1) index.value = 0;
  playing.value = true;
  timer = setTimeout(tick, STEP_MS);
}
function step(by: number) {
  stop();
  index.value = Math.min(frames.value.length - 1, Math.max(0, index.value + by));
}

// ---- 札の使い道
const startPly = computed(() => playFrom(props.view.game, props.view.card));
function fight() {
  stop();
  const start = highlightFrames(props.view.game, startPly.value, startPly.value).at(-1);
  if (start) emit("play", { sfen: start.sfen, color: props.view.game.color, level: props.view.game.level, title: props.view.title });
}
function share() {
  stop();
  emit("share");
}
function research() {
  stop();
  const { game } = props.view;
  emit("research", { sfen: game.sfen || STANDARD_SFEN, moves: highlightMoves(game), ply: frame.value?.ply ?? props.view.ply, name: `名場面 ${props.view.title}` });
}
const note = ref("");
function toggleCover() {
  note.value = props.view.cover ? "" : HIGHLIGHT_TEXT.covered;
  emit("cover", props.view.cover ? "" : props.view.id);
}
function togglePin() {
  if (!props.view.pinned && props.pinFull) {
    note.value = HIGHLIGHT_TEXT.pinFull(HIGHLIGHT_PIN_LIMIT);
    return;
  }
  note.value = props.view.pinned ? "" : HIGHLIGHT_TEXT.pinned;
  emit("pin", props.view.id, !props.view.pinned);
}
const removing = ref(false);
const keepButton = ref<HTMLButtonElement | null>(null);
function askRemove() {
  removing.value = true;
  void nextTick(() => keepButton.value?.focus());
}

const closeButton = ref<HTMLButtonElement | null>(null);
onMounted(() => { void nextTick(() => closeButton.value?.focus()); });

// 盤の枠を、描かれる盤と同じ大きさにする(TeamPeekSheet.vueと同じ方法)。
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
onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
});
</script>

<style>
/* 行の高さを画面までにする(盤の枠の大きさが、盤の中身で伸びないように)。 */
.shogi-game .shogi-note__sheet.highlight-sheet { grid-template-rows: minmax(0, 1fr); }
.shogi-game .highlight-sheet__panel {
  position: relative; box-sizing: border-box; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; gap: 0.5rem;
  width: min(100%, 30rem); height: min(100%, 56rem); padding: 0.7rem 0.8rem 0.8rem; border: 0.16rem solid var(--card-tone, #8fb7d9); border-radius: 0.8rem; color: #fffcf4; background: #172632;
}
.shogi-game .highlight-sheet__head { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; }
.shogi-game .highlight-sheet__head > div { min-width: 0; }
.shogi-game .highlight-sheet__head h2 { margin: 0; color: var(--card-tone, #fffcf4); font-size: 1.2rem; font-weight: 900; line-height: 1.3; }
.shogi-game .highlight-sheet__head p { margin: 0; color: rgba(255, 252, 244, 0.8); font-size: 0.76rem; line-height: 1.4; }
.shogi-game .highlight-sheet__close {
  flex: none; width: 44px; height: 44px; min-height: 0; padding: 0; border: 0.1rem solid rgba(255, 252, 244, 0.45); border-radius: 50%; color: #fffcf4; background: #2b465b; font: inherit; font-size: 1.3rem; cursor: pointer;
}
.shogi-game .highlight-sheet__stage { display: grid; place-items: center; min-height: 0; overflow: hidden; }
.shogi-game .highlight-sheet__board { position: relative; isolation: isolate; }
.shogi-game .highlight-sheet__board .shogi-match-theme-controls { display: none; }
.shogi-game .highlight-sheet__side { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
.shogi-game .highlight-sheet__move { display: flex; align-items: center; gap: 0.5rem; min-height: 1.5rem; margin: 0; font-size: 1rem; }
.shogi-game .highlight-sheet__move em { padding: 0.05rem 0.55rem; border-radius: 999px; color: #172632; background: var(--card-tone, #fffcf4); font-size: 0.75em; font-style: normal; font-weight: 900; }
/* 画像にするボタンは、手の行と「何が良かったか」の右に置く(行を足すと、下の道具の段が小さなスマホで切れる)。 */
.shogi-game .highlight-sheet__said { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 0.6rem; align-items: center; }
.shogi-game .highlight-sheet__said > p, .shogi-game .highlight-sheet__said > ul { grid-column: 1; }
.shogi-game .highlight-sheet__share {
  grid-area: 1 / 2 / span 2 / auto; min-height: 44px; padding: 0 0.8rem; border: 0.1rem solid rgba(255, 252, 244, 0.45); border-radius: 0.5rem;
  color: #fffcf4; background: #2b465b; font: inherit; font-size: 0.8rem; font-weight: 800; white-space: nowrap; cursor: pointer;
}
.shogi-game .highlight-sheet__move b, .shogi-game .highlight-sheet__move em { white-space: nowrap; }
@media (max-width: 380px) {
  .shogi-game .highlight-sheet__said { column-gap: 0.3rem; }
  .shogi-game .highlight-sheet__move { gap: 0.3rem; font-size: 0.88rem; }
  .shogi-game .highlight-sheet__share { padding: 0 0.5rem; }
}
.shogi-game .highlight-sheet__share:focus-visible { outline: 0.2rem solid #fffcf4; outline-offset: 0.1rem; }
.shogi-game .highlight-sheet__good { display: grid; gap: 0.1rem; margin: 0; padding: 0; list-style: none; font-size: 0.86rem; line-height: 1.5; }
.shogi-game .highlight-sheet__good b { margin-right: 0.5em; }
.shogi-game .highlight-sheet__steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.4rem; }
.shogi-game .highlight-sheet .shogi-note__button { min-width: 0; min-height: 44px; padding: 0 0.3rem; }
.shogi-game .highlight-sheet .shogi-note__button:disabled { opacity: 0.4; cursor: default; }
.shogi-game .highlight-sheet .shogi-note__button:focus-visible, .shogi-game .highlight-sheet__close:focus-visible { outline: 0.2rem solid #fffcf4; outline-offset: 0.1rem; }
.shogi-game .highlight-sheet__tools { display: grid; grid-template-columns: 1.15fr 1.15fr 0.8fr 0.7fr; gap: 0.35rem; }
.shogi-game .highlight-sheet__tools .shogi-note__button { font-size: 0.8rem; }
.shogi-game .highlight-sheet__tools .shogi-note__button[aria-pressed="true"] { border-color: var(--card-tone, #fffcf4); color: #172632; background: var(--card-tone, #fffcf4); }
.shogi-game .highlight-sheet__tools--confirm { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr); align-items: center; font-size: 0.9rem; font-weight: 800; }
.shogi-game .highlight-sheet__note { min-height: 1.4em; margin: 0; color: rgba(255, 252, 244, 0.8); font-size: 0.76rem; line-height: 1.4; }
/* 縦の画面で背が足りないとき: 盤は見て分かる大きさより縮めず、足りない分は札ごと縦に送る。 */
@media (orientation: portrait) {
  .shogi-game .highlight-sheet__panel { grid-template-rows: auto minmax(17rem, 1fr) auto; overflow-y: auto; overscroll-behavior: contain; }
}
/* 横向きの低い画面と、広い画面は、盤を左、説明とボタンを右に並べる。 */
@media (orientation: landscape) {
  .shogi-game .highlight-sheet__panel {
    grid-template-areas: "stage ." "stage head" "stage side" "stage ."; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); grid-template-rows: minmax(0, 1fr) auto auto minmax(0, 1fr);
    column-gap: 0.9rem; width: min(100%, 56rem); height: min(100%, 40rem);
  }
  .shogi-game .highlight-sheet__head { grid-area: head; }
  .shogi-game .highlight-sheet__close { position: absolute; top: 0.6rem; right: 0.6rem; }
  .shogi-game .highlight-sheet__stage { grid-area: stage; }
  .shogi-game .highlight-sheet__side { grid-area: side; }
}
@media (orientation: landscape) and (max-height: 480px) {
  .shogi-game .shogi-note__sheet.highlight-sheet { padding: 6px 12px; }
  .shogi-game .highlight-sheet__panel { grid-template-areas: "stage head" "stage side"; grid-template-rows: auto minmax(0, 1fr); padding: 0.4rem 0.6rem; row-gap: 0.25rem; }
  .shogi-game .highlight-sheet__head { min-height: 44px; padding-right: 52px; }
  .shogi-game .highlight-sheet__close { top: 0.4rem; right: 0.5rem; }
  .shogi-game .highlight-sheet__head h2 { font-size: 1.05rem; }
  .shogi-game .highlight-sheet__side { gap: 0.3rem; align-content: start; min-height: 0; overflow-y: auto; }
}
</style>
