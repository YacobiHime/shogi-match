<template>
  <!--
    自分の1局を1枚の画像にして、保存・共有する(docs/design/highlight-card-design.mdの8章)。結果の窓と、名場面の札の上に重ねて開く。
    画像は端末の中だけで作る。背景・「閉じる」・Esc・戻る操作で閉じる。
  -->
  <div ref="root" class="share-card" role="dialog" aria-modal="true" aria-labelledby="share-card-title" data-share-card :data-state="share.state.value" @click.self="emit('close')" @keydown.esc.stop="emit('close')">
    <section class="share-card__panel">
      <h2 id="share-card-title">{{ SHARE_TEXT.title }}</h2>
      <div class="share-card__stage">
        <!-- 名前を入れ直しているあいだは、前の画像を出したままにする。 -->
        <img v-if="share.url.value" :src="share.url.value" :alt="alt" data-share-image>
        <p v-else-if="share.state.value === 'failed'" role="alert">{{ SHARE_TEXT.failed }}</p>
        <p v-else role="status">{{ SHARE_TEXT.making }}</p>
      </div>
      <div class="share-card__side">
        <label v-if="playerName" class="share-card__name"><input v-model="share.withName.value" type="checkbox" data-share-name><span>{{ SHARE_TEXT.withName }}<small>{{ playerName }}</small></span></label>
        <div class="share-card__buttons">
          <button v-if="share.state.value === 'failed'" type="button" class="share-card__main" data-share-retry @click="share.make()">{{ SHARE_TEXT.retry }}</button>
          <template v-else>
            <button v-if="share.canShare.value" type="button" class="share-card__main" data-share-send @click="share.share()">{{ SHARE_TEXT.share }}</button>
            <button type="button" :class="{ 'share-card__main': !share.canShare.value }" :disabled="share.state.value !== 'ready'" data-share-save @click="share.save()">{{ SHARE_TEXT.save }}</button>
          </template>
          <button ref="closeButton" type="button" data-share-close @click="emit('close')">{{ SHARE_TEXT.close }}</button>
        </div>
        <p class="share-card__note" aria-live="polite" data-share-note>{{ share.note.value || SHARE_TEXT.hold }}</p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, type PropType } from "vue";
import { useShareCard } from "../../composables/useShareCard";
import type { ShareCard } from "../../core/progress/share-card.mjs";
import { SHARE_TEXT } from "../../data/share-card-lines.mjs";

const props = defineProps({
  card: { type: Object as PropType<ShareCard>, required: true },
  /** 自分の名前。空なら「名前を入れる」を出さない。 */
  playerName: { type: String, default: "" },
  assetBaseUrl: { type: String, default: "." },
});
const emit = defineEmits<{ close: [] }>();
const root = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const share = useShareCard({
  card: () => props.card, assetBaseUrl: () => props.assetBaseUrl, playerName: () => props.playerName,
  fontFamily: () => (root.value && getComputedStyle(root.value).fontFamily) || "sans-serif",
});
const alt = computed(() => [props.card.title, props.card.sub, props.card.moveText, props.card.line].filter(Boolean).join("。"));
onMounted(() => {
  void share.make();
  void nextTick(() => closeButton.value?.focus());
});
</script>

<style>
.shogi-game .share-card {
  /* 結果の窓(z-index 100)と、名場面の札の上に重ねる。 */
  position: fixed; inset: 0; z-index: 120; display: grid; grid-template-rows: minmax(0, 1fr); place-items: center; box-sizing: border-box;
  padding: max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom)); background: rgba(10, 18, 30, 0.8);
}
.shogi-game .share-card__panel {
  display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; gap: 0.6rem; box-sizing: border-box;
  width: min(30rem, 100%); height: min(100%, 50rem); padding: 0.8rem; border: 2px solid #f1a54c; border-radius: 0.8rem; color: #fffcf4; background: #172632;
}
.shogi-game .share-card__panel h2 { margin: 0; font-size: 1.1rem; font-weight: 900; line-height: 1.3; }
.shogi-game .share-card__stage { display: grid; place-items: center; min-height: 0; }
.shogi-game .share-card__stage img { display: block; min-height: 0; max-width: 100%; max-height: 100%; -webkit-touch-callout: default; user-select: auto; }
.shogi-game .share-card__stage p { margin: 0; font-weight: 700; }
.shogi-game .share-card__side { display: grid; gap: 0.45rem; }
.shogi-game .share-card__name { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; font-weight: 800; cursor: pointer; }
.shogi-game .share-card__name input { flex: none; width: 1.4rem; height: 1.4rem; margin: 0; accent-color: #f1a54c; }
.shogi-game .share-card__name small { margin-left: 0.6em; color: rgba(255, 252, 244, 0.8); font-size: 0.8em; }
.shogi-game .share-card__buttons { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 0.5rem; }
.shogi-game .share-card__buttons button {
  min-width: 0; min-height: 48px; padding: 0 0.3rem; border: 2px solid rgba(255, 252, 244, 0.45); border-radius: 0.5rem; color: #fffcf4; background: #2b465b; font: inherit; font-weight: 900; cursor: pointer;
}
.shogi-game .share-card__buttons .share-card__main { border-color: #f1a54c; color: #172632; background: #f1a54c; }
.shogi-game .share-card__buttons button:disabled { opacity: 0.5; cursor: default; }
.shogi-game .share-card__buttons button:focus-visible { outline: 3px solid #fffcf4; outline-offset: 2px; }
.shogi-game .share-card__note { min-height: 2.8em; margin: 0; color: rgba(255, 252, 244, 0.85); font-size: 0.78rem; line-height: 1.4; }
/* 横向きの低い画面は、画像を左、ボタンを右に並べる。 */
@media (orientation: landscape) and (max-height: 560px) {
  .shogi-game .share-card__panel {
    grid-template-areas: "stage title" "stage side"; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); column-gap: 1rem; width: min(44rem, 100%); height: 100%; padding: 0.5rem 0.8rem;
  }
  .shogi-game .share-card__panel h2 { grid-area: title; }
  .shogi-game .share-card__stage { grid-area: stage; aspect-ratio: 4 / 5; height: 100%; }
  .shogi-game .share-card__side { grid-area: side; align-content: end; }
}
</style>
