<template>
  <!-- 棋士の道の地図の画面(docs/design/pro-road-design.md)。広い画面のホームと、スマホの横のホームの「棋士の道」から開く。駅を閉じるとここへ戻る。 -->
  <section class="pro-road-map" role="dialog" aria-modal="true" aria-label="棋士の道" data-pro-road-map>
    <HomeBackdrop :bg="bg" :asset-base-url="assetBaseUrl" wide dim />
    <header class="pro-road-map__head">
      <button ref="backEl" type="button" class="pro-road-map__back" data-pro-road-close @click="$emit('close')">‹ ホーム</button>
      <h1>棋士の道</h1>
      <p class="pro-road-map__says" data-pro-road-says>{{ road.says }}</p>
    </header>
    <ProRoad class="pro-road-map__road" :road="road" :asset-base-url="assetBaseUrl" map @open="$emit('open', $event)" />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { RoadStation } from "../../core/pro-year/pro-road.mjs";
import HomeBackdrop from "../home/HomeBackdrop.vue";
import ProRoad from "./ProRoad.vue";

defineProps<{ road: { stations: RoadStation[]; here: string; says: string }; assetBaseUrl: string; bg: string }>();
defineEmits<{ open: [id: string]; close: [] }>();

const backEl = ref<HTMLButtonElement | null>(null);
onMounted(() => backEl.value?.focus({ preventScroll: true }));
</script>

<style>
.pro-road-map {
  position: absolute;
  inset: 0;
  z-index: 5;
  isolation: isolate;
  container-type: size;
  box-sizing: border-box;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 0.8em;
  padding: max(0.8em, env(safe-area-inset-top)) max(1em, env(safe-area-inset-right)) max(1em, env(safe-area-inset-bottom)) max(1em, env(safe-area-inset-left));
  overflow: hidden;
  color: #fffcf4;
  background: #131f29;
  font-size: clamp(13px, min(3.6vw, 1.85vh), 21px);
}
.pro-road-map .home-bg__moon { left: 10%; top: 15cqh; width: 13cqh; }
.pro-road-map__head { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 0.6em 0.8em; }
.pro-road-map__head h1 { margin: 0; color: #f1a54c; font-size: 1.35em; font-weight: 900; letter-spacing: 0.12em; }
.shogi-game .pro-road-map__back {
  justify-self: start;
  min-height: 44px;
  padding: 0 1em;
  border: 1.5px solid rgba(255, 252, 244, 0.32);
  border-radius: 999px;
  color: #fffcf4;
  background: #22394b;
  box-shadow: none;
  font-weight: 800;
}
.pro-road-map__says { grid-column: 1 / -1; justify-self: center; margin: 0; padding: 0.55em 1.1em; border-radius: 1em; color: #1d303f; background: #fffcf4; font-weight: 800; line-height: 1.5; word-break: auto-phrase; text-wrap: balance; }
.pro-road-map__road { box-sizing: border-box; width: min(100%, 640px); min-height: 0; margin-inline: auto; padding-top: 0.6em; }
@media (orientation: landscape) {
  .pro-road-map { font-size: clamp(12px, 2.1vh, 21px); padding-bottom: 0; }
  .pro-road-map__head { grid-template-columns: auto auto minmax(0, 1fr); }
  .pro-road-map__says { grid-column: auto; justify-self: end; }
  .pro-road-map__road { width: min(100%, 1180px); }
}
@media (orientation: landscape) and (max-height: 520px) {
  .pro-road-map { --road-rise: 3cqh; --road-base: 13cqh; gap: 0.2em; padding-top: 0.4em; }
  .pro-road--map .pro-road__walker { display: none; }
}
</style>
