<template>
  <!-- 色紙が当たったとき(docs/design/board-commentary-event-design.mdの5章)。再生を止め、押すまで待つ。 -->
  <div class="shikishi-gift" role="dialog" aria-modal="true" aria-label="色紙をもらいました" data-shikishi-gift>
    <div class="shikishi-gift__panel">
      <p class="shikishi-gift__line"><b>やこび姫</b>{{ SHIKISHI_LINES[gift.how] }}</p>
      <div class="shikishi-gift__card"><ShikishiCard :word="gift.item.word" :name="gift.item.name" :dan="gift.item.dan" :to="to" /></div>
      <p class="shikishi-gift__note"><b>{{ gift.item.word }}</b>{{ shikishiNote(gift.item.word) }}<small v-if="!gift.first">（{{ gift.item.count }}枚目）</small></p>
      <div class="shikishi-gift__actions">
        <button type="button" data-shikishi-open-book @click="emit('book')">色紙帳を見る</button>
        <button ref="closeEl" type="button" class="shikishi-gift__go" data-shikishi-close @click="emit('close')">{{ gift.resume ? "続きを見る" : "閉じる" }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import ShikishiCard from "./ShikishiCard.vue";
import { shikishiNote } from "../../core/relay/shikishi.mjs";
import { SHIKISHI_LINES } from "../../data/hall-lines.mjs";
import type { HallGift } from "../../composables/match/useRelayHall";

defineProps<{ gift: HallGift; to: string }>();
const emit = defineEmits<{ close: []; book: [] }>();

const closeEl = ref<HTMLButtonElement | null>(null);
onMounted(() => closeEl.value?.focus({ preventScroll: true }));
</script>

<style>
.shogi-game .shikishi-gift { position: absolute; inset: 0; z-index: 9; display: grid; place-items: center; padding: 0.8rem; overflow-y: auto; background: rgba(10, 18, 28, 0.82); }
.shogi-game .shikishi-gift__panel {
  display: grid; gap: 0.6rem; justify-items: center; box-sizing: border-box; width: min(100%, 25rem); padding: 0.9rem;
  border: 2px solid #f1a54c; border-radius: 0.7rem; color: #fffcf4; background: #142231; font-weight: 700;
}
.shogi-game .shikishi-gift__panel p { margin: 0; line-height: 1.5; }
.shogi-game .shikishi-gift__line b { margin-right: 0.5rem; color: #f1a54c; font-size: 0.85rem; }
.shogi-game .shikishi-gift__card { width: min(100%, 15.5rem, 44vh); animation: shikishi-in 0.35s ease-out both; }
.shogi-game .shikishi-gift__note { font-size: 0.9rem; text-align: center; }
.shogi-game .shikishi-gift__note b { margin-right: 0.6rem; color: #ffd27a; font-size: 1rem; }
.shogi-game .shikishi-gift__actions { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; width: 100%; }
.shogi-game .shikishi-gift__actions button {
  min-height: 48px; padding: 0 0.6rem; border: 2px solid rgba(255, 252, 244, 0.4); border-radius: 0.45rem;
  color: #fffcf4; background: transparent; font: inherit; font-weight: 900; cursor: pointer;
}
.shogi-game .shikishi-gift__actions .shikishi-gift__go { border-color: #86d4a9; color: #172632; background: #86d4a9; }
.shogi-game .shikishi-gift__actions button:focus-visible { outline: 3px solid #f1a54c; outline-offset: 2px; }
@keyframes shikishi-in {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
/* 横長で背の低い画面(スマホの横)は、色紙を左、言葉を右に並べる。 */
@media (orientation: landscape) and (max-height: 600px) {
  .shogi-game .shikishi-gift__panel { grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: 1.2rem; width: min(100%, 42rem); }
  .shogi-game .shikishi-gift__card { grid-row: 1 / 4; width: min(38vw, 66vh); }
  .shogi-game .shikishi-gift__note { text-align: left; }
}
@media (prefers-reduced-motion: reduce) {
  .shogi-game .shikishi-gift__card { animation: none; }
}
</style>
