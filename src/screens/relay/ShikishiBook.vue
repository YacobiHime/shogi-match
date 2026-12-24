<template>
  <!--
    色紙帳(docs/design/board-commentary-event-design.mdの5章)。もらった色紙を新しい順に並べ、押すと大きく見る。
    中継で色紙をもらったときと、やこびノートの「研究ノート」の札から開く。集めた数だけを出し、まだ持っていないものは出さない。
  -->
  <div class="shikishi-book" role="dialog" aria-modal="true" aria-label="色紙帳" data-shikishi-book @click.self="goBack() || emit('close')">
    <div class="shikishi-book__panel">
      <header class="shikishi-book__head">
        <h2>色紙帳<small v-if="book.items.length">{{ total }}枚</small></h2>
        <button ref="closeEl" type="button" data-shikishi-book-close @click="goBack() || emit('close')">{{ shown ? "一覧へ戻る" : "閉じる" }}</button>
      </header>
      <div v-if="shown" class="shikishi-book__one" data-shikishi-one>
        <div class="shikishi-book__big"><ShikishiCard :word="shown.word" :name="shown.name" :dan="shown.dan" :to="to" /></div>
        <div class="shikishi-book__text">
          <p class="shikishi-book__word">{{ shown.word }}</p>
          <p>{{ shikishiNote(shown.word) }}</p>
          <p class="shikishi-book__from">{{ shown.name }}{{ shown.dan }}<template v-if="shown.count > 1">・{{ shown.count }}枚</template><br>{{ shown.label }}</p>
          <button type="button" :aria-pressed="book.motto === shown.id" data-shikishi-motto @click="chooseMotto(shown.id)">{{ book.motto === shown.id ? "✓ 座右の銘にしています" : "座右の銘にする" }}</button>
          <p class="shikishi-book__hint">座右の銘は、大盤解説会のあなたの席に出ます</p>
        </div>
      </div>
      <ul v-else-if="book.items.length" class="shikishi-book__list">
        <li v-for="item in book.items" :key="item.id">
          <button type="button" data-shikishi-item @click="shownId = item.id">
            <ShikishiCard :word="item.word" :name="item.name" :dan="item.dan" />
            <span>{{ item.name }}<small v-if="item.count > 1">×{{ item.count }}</small><small v-if="book.motto === item.id">座右の銘</small></span>
          </button>
        </li>
      </ul>
      <p v-else class="shikishi-book__empty">竜王戦・名人戦・棋士の1年の中継と、高校の団体戦の仲間の局で、大盤解説会が開かれます。次の一手を3問当て合って、当てた人の中から1人に、解説の棋士の色紙が当たります。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import ShikishiCard from "./ShikishiCard.vue";
import { loadShikishi, saveShikishi, setMotto, shikishiNote } from "../../core/relay/shikishi.mjs";
import { loadPlayerName } from "../../core/progress/player-name.mjs";

const emit = defineEmits<{ close: []; motto: [] }>();

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const book = ref(loadShikishi(storage()));
const total = computed(() => book.value.items.reduce((sum, item) => sum + item.count, 0));
const shownId = ref<string | null>(null);
const shown = computed(() => book.value.items.find((item) => item.id === shownId.value) ?? null);
/** 宛名(名前を決めていなければ書かない)。 */
const name = loadPlayerName(storage());
const to = name ? `${name}さんへ` : "";

function chooseMotto(id: string) {
  book.value = setMotto(book.value, book.value.motto === id ? null : id);
  saveShikishi(storage(), book.value);
  emit("motto");
}
/** 1段戻る(大きく見ているときは一覧へ)。戻るものがなければ偽。 */
function goBack() {
  if (!shown.value) return false;
  shownId.value = null;
  return true;
}
defineExpose({ goBack });

const closeEl = ref<HTMLButtonElement | null>(null);
onMounted(() => closeEl.value?.focus({ preventScroll: true }));
</script>

<style>
.shogi-game .shikishi-book { position: fixed; inset: 0; z-index: 130; display: grid; place-items: center; padding: 0.7rem; background: rgba(10, 18, 28, 0.82); }
.shogi-game .shikishi-book__panel {
  display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 0.6rem; box-sizing: border-box; width: min(100%, 46rem); max-height: 100%; padding: 0.8rem;
  border: 2px solid #f1a54c; border-radius: 0.7rem; color: #fffcf4; background: #142231; font-weight: 700;
}
.shogi-game .shikishi-book__head { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; }
.shogi-game .shikishi-book__head h2 { margin: 0; font-size: 1.15rem; }
.shogi-game .shikishi-book__head small { margin-left: 0.6rem; color: #ffd27a; font-size: 0.85rem; }
.shogi-game .shikishi-book button { font: inherit; font-weight: 900; cursor: pointer; }
.shogi-game .shikishi-book button:focus-visible { outline: 3px solid #f1a54c; outline-offset: 2px; }
.shogi-game .shikishi-book__head button,
.shogi-game .shikishi-book__text button { min-height: 44px; padding: 0 0.9rem; border: 2px solid rgba(255, 252, 244, 0.4); border-radius: 0.45rem; color: #fffcf4; background: transparent; }
.shogi-game .shikishi-book__text button[aria-pressed="true"] { border-color: #f1a54c; color: #172632; background: #f1a54c; }
.shogi-game .shikishi-book__list {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(8.2rem, 1fr)); gap: 0.6rem; align-content: start; min-height: 0; margin: 0; padding: 0.2rem; overflow-y: auto; list-style: none;
}
.shogi-game .shikishi-book__list button { display: grid; gap: 0.3rem; width: 100%; padding: 0.35rem; border: 0; border-radius: 0.4rem; color: #fffcf4; background: #1d3246; }
.shogi-game .shikishi-book__list button > span { font-size: 0.82rem; }
.shogi-game .shikishi-book__list button > span small { display: inline-block; margin-left: 0.35rem; color: #ffd27a; }
.shogi-game .shikishi-book__one { display: grid; grid-template-columns: minmax(0, 17rem) minmax(0, 1fr); gap: 1.1rem; align-items: center; min-height: 0; overflow-y: auto; }
.shogi-game .shikishi-book__big { width: 100%; max-width: 62vh; }
.shogi-game .shikishi-book__text { display: grid; gap: 0.5rem; justify-items: start; }
.shogi-game .shikishi-book__text p { margin: 0; line-height: 1.55; }
.shogi-game .shikishi-book__text .shikishi-book__word { color: #ffd27a; font-size: 1.25rem; }
.shogi-game .shikishi-book__text .shikishi-book__from,
.shogi-game .shikishi-book__text .shikishi-book__hint { color: #c8d3de; font-size: 0.84rem; }
.shogi-game .shikishi-book__empty { margin: 0; padding: 0.6rem 0.2rem 1rem; line-height: 1.7; }
@media (max-width: 560px) {
  .shogi-game .shikishi-book__one { grid-template-columns: minmax(0, 1fr); justify-items: center; }
  .shogi-game .shikishi-book__big { max-width: min(16rem, 40vh); }
  .shogi-game .shikishi-book__text { justify-items: center; text-align: center; }
}
</style>
