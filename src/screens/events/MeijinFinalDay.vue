<template>
  <!--
    順位戦の最終局の一斉対局(docs/design/meijin-design.mdの17-4)。自分の最終局のあと、同じ日のほかの盤の結果が1局ずつ届く。
    自分の昇級を左右する盤ほどあと。昇級が決まった局で判子を押す。押すと残りを全部出す。
  -->
  <section class="meijin__main meijin-final" :aria-label="day.title">
    <div class="shogi-tournament__stagehead">
      <h2>{{ day.title }}</h2>
      <p>{{ day.clsLabel }}の最終局。ほかの盤の結果が届くよ</p>
    </div>
    <ol class="meijin-final__boards" data-final-boards>
      <li v-for="(step, index) in day.steps" :key="step.key" :class="['meijin-final__board', { 'meijin-final__board--in': index < shown }]" data-final-board>
        <span :class="sideClass(step.a, index)"><i aria-hidden="true">{{ mark(step.a, index) }}</i><b>{{ step.a.name }}</b><small>{{ step.a.dan }}</small></span>
        <em>{{ index < shown ? "終局" : "対局中" }}</em>
        <span v-if="step.b" :class="[sideClass(step.b, index), 'meijin-final__side--right']"><small>{{ step.b.dan }}</small><b>{{ step.b.name }}</b><i aria-hidden="true">{{ mark(step.b, index) }}</i></span>
        <span v-else class="meijin-final__side meijin-final__side--right"><small>ほかの相手</small></span>
      </li>
    </ol>
  </section>
  <section class="shogi-tournament__hud meijin-final__hud" aria-label="あなたの最終局" aria-live="polite" data-meijin-final>
    <p class="shogi-tournament__hud-role">あなたの最終局</p>
    <p class="shogi-tournament__hud-name">{{ day.win ? "勝ち" : "負け" }} <small :class="['meijin-final__status', `meijin-final__status--${status}`]" data-final-status>{{ statusText }}</small></p>
    <div class="meijin-final__verdict">
      <p v-if="stampShown && day.stamp" class="meijin__stamp meijin__stamp--promote meijin-final__stamp" data-final-stamp>{{ day.stamp.seal }}<small>{{ day.stamp.title }}</small></p>
      <dl v-if="done" class="meijin-final__lines">
        <template v-for="line in day.lines" :key="line.label"><dt>{{ line.label }}</dt><dd>{{ line.names.join("・") }}</dd></template>
      </dl>
    </div>
    <p :class="['shogi-tournament__tip-line', 'meijin-final__tip', { 'meijin-final__tip--waiting': !done }]" :aria-hidden="!done">
      <img class="shogi-tournament__tip-face" :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`" alt="" draggable="false">
      <span class="shogi-tournament__tip-text">{{ done ? day.line : "" }}</span>
    </p>
    <button v-if="done" type="button" class="shogi-tournament__start" data-final-next @click="emit('done')">{{ nextText }}</button>
    <button v-else type="button" class="shogi-tournament__sub meijin-final__skip" data-final-skip @click="skip">結果を全部見る</button>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type PropType } from "vue";
import { FINAL_DAY_STEP_MS, type meijinFinalDay } from "../../core/events/meijin-final-day.mjs";
import { createMoveSoundPlayer } from "../../core/effects/move-sound";

type Day = NonNullable<ReturnType<typeof meijinFinalDay>>;
const props = defineProps({
  day: { type: Object as PropType<Day>, required: true },
  /** 締めのボタンの言葉(結果へ・プレーオフへ・名人戦七番勝負へ)。 */
  nextText: { type: String, default: "結果へ" },
  assetBaseUrl: { type: String, default: "." },
});
const emit = defineEmits<{ done: [] }>();

/** 届いた盤の数。 */
const shown = ref(0);
/** 判子と締めを出す(最後の盤のあと、ひと呼吸おく)。 */
const done = ref(false);
const status = computed(() => (shown.value ? props.day.steps[shown.value - 1].status : props.day.start));
const stampShown = computed(() => Boolean(props.day.stamp) && (done.value || status.value === "clinched"));
const statusText = computed(() => {
  if (props.day.stamp && stampShown.value) return "決まった！";
  if (done.value) return "";
  return status.value === "clinched" ? "もう決まっている" : status.value === "others" ? "ほかの盤の結果待ち" : "";
});
const mark = (side: Day["steps"][number]["a"], index: number) => (index < shown.value ? (side.win ? "○" : "●") : "");
const sideClass = (side: Day["steps"][number]["a"], index: number) => ["meijin-final__side", index < shown.value ? (side.win ? "is-win" : "is-loss") : ""];

const sounds = createMoveSoundPlayer(() => props.assetBaseUrl);
let timer: ReturnType<typeof setTimeout> | undefined;
let stamped = false;
function stampSound() {
  if (stamped || !stampShown.value) return;
  stamped = true;
  sounds.play("stamp");
}
function tick() {
  if (shown.value < props.day.steps.length) {
    shown.value += 1;
    stampSound();
    timer = setTimeout(tick, FINAL_DAY_STEP_MS);
    return;
  }
  done.value = true;
  stampSound();
}
function skip() {
  clearTimeout(timer);
  shown.value = props.day.steps.length;
  done.value = true;
  stampSound();
}
onMounted(() => {
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) skip();
  else timer = setTimeout(tick, 900);
});
onBeforeUnmount(() => clearTimeout(timer));
</script>

<style>
.shogi-game .meijin-final__boards { display: grid; flex: 1 1 0; align-content: start; gap: 0.35rem; min-height: 0; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.shogi-game .meijin-final__board {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
  min-height: 2.5rem;
  padding: 0.25rem 0.7rem;
  border: 2px solid #33475f;
  border-radius: 0.5rem;
  color: #c9d6e6;
  background: #172632;
}
.shogi-game .meijin-final__board--in { border-color: #f1a54c; animation: meijin-final-in 220ms ease-out; }
@keyframes meijin-final-in { from { background: #f1a54c; } }
.shogi-game .meijin-final__board em { color: #9fb3c8; font-size: max(var(--read-min, 0px), 0.72em); font-style: normal; font-weight: 800; }
.shogi-game .meijin-final__side { display: flex; align-items: baseline; gap: 0.35rem; min-width: 0; }
.shogi-game .meijin-final__side--right { justify-content: flex-end; }
.shogi-game .meijin-final__side b { overflow: hidden; font-weight: 900; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .meijin-final__side small { flex: none; color: #9fb3c8; font-size: max(var(--read-min, 0px), 0.72em); font-weight: 700; }
.shogi-game .meijin-final__side i { flex: none; width: 1.1em; font-style: normal; font-weight: 900; text-align: center; }
.shogi-game .meijin-final__side.is-win { color: #fffcf4; }
.shogi-game .meijin-final__side.is-win i { color: #f1a54c; }
.shogi-game .meijin-final__side.is-loss { color: #8094a8; }
.shogi-game .meijin-final__status { color: #9fb3c8; }
.shogi-game .meijin-final__status--clinched { color: #f1a54c; }
/* 判子と昇級した棋士の行の場所は、はじめから取っておく(結果が届いても、ボタンが動かない)。 */
.shogi-game .meijin-final__verdict { display: grid; align-content: start; gap: 0.7rem; min-height: 8.4rem; }
.shogi-game .meijin-final__stamp { display: inline-flex; align-items: baseline; gap: 0.6rem; margin: 0.3rem 0 0.2rem 0.3rem; animation: tr-stamp-flat 260ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
.shogi-game .meijin-final__stamp small { font-size: 0.62em; }
.shogi-game .meijin-final__lines { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.25rem 0.7rem; margin: 0; font-size: 0.9em; }
.shogi-game .meijin-final__lines dt { color: #9fb3c8; font-weight: 800; white-space: nowrap; }
.shogi-game .meijin-final__lines dd { margin: 0; color: #fffcf4; font-weight: 800; }
.shogi-game .meijin-final__tip { margin: 0; cursor: default; }
.shogi-game .meijin-final__tip--waiting { visibility: hidden; }
.shogi-game .meijin-final__hud > .shogi-tournament__start { margin-top: auto; }
.shogi-game .meijin-final__hud > .meijin-final__skip { min-height: 3.4rem; margin-top: auto; }
@media (prefers-reduced-motion: reduce) {
  .shogi-game .meijin-final__board--in,
  .shogi-game .meijin-final__stamp { animation: none; }
}
</style>
