<template>
  <!-- 名場面の一覧(docs/design/highlight-card-design.mdの4-2)。表紙が先頭、ほかは新しい順。札がなければ、どうすると残るかを1文で。 -->
  <section class="shogi-note__card shogi-note__album" aria-label="名場面" data-note-highlights>
    <template v-if="views.length">
      <p class="shogi-note__hint" :class="{ 'highlight-album__warn': almostFull }">{{ almostFull ? HIGHLIGHT_TEXT.almostFull : HIGHLIGHT_TEXT.lead }}</p>
      <ul v-scroll-more class="shogi-note__album-grid shogi-note__scroll highlight-album">
        <li v-for="view in views" :key="view.id">
          <button
            type="button"
            class="highlight-card"
            :class="[`highlight-card--${view.kind}`, { 'highlight-card--cover': view.cover }]"
            :data-highlight-card="view.id"
            :aria-label="`${view.title}。${view.vs ? `${view.vs}との対局、` : ''}${view.ply}手目、${view.date}${view.cover ? '。表紙' : ''}${view.pinned ? '。留めた札' : ''}`"
            @click="emit('open', view.id)"
          >
            <HighlightBoard :game="view.game" :ply="view.ply" :asset-base-url="assetBaseUrl" />
            <span class="highlight-card__title">{{ view.title }}</span>
            <span class="highlight-card__info">
              <b>{{ view.vs || "対局" }}</b>
              <small>{{ view.ply }}手目・{{ view.date }}</small>
            </span>
            <span v-if="view.cover || view.pinned || view.fresh" class="highlight-card__marks">
              <em v-if="view.cover">表紙</em>
              <em v-if="view.pinned">留めた</em>
              <em v-if="view.fresh" class="highlight-card__new">NEW</em>
            </span>
          </button>
        </li>
      </ul>
    </template>
    <div v-else class="highlight-album__empty" data-note-highlights-empty>
      <p>{{ HIGHLIGHT_TEXT.empty }}</p>
      <button type="button" class="shogi-note__button shogi-note__button--primary" @click="emit('start-match')">対局する</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { type PropType } from "vue";
import { vScrollMore } from "../../composables/vScrollMore";
import { HIGHLIGHT_TEXT } from "../../data/highlight-text.mjs";
import type { highlightView } from "../../core/progress/highlight-cards.mjs";
import HighlightBoard from "./HighlightBoard.vue";

defineProps({
  views: { type: Array as PropType<ReturnType<typeof highlightView>[]>, required: true },
  almostFull: { type: Boolean, default: false },
  assetBaseUrl: { type: String, default: "." },
});
const emit = defineEmits<{ open: [id: string]; "start-match": [] }>();
</script>

<style>
/* 札。盤の絵を大きく、下に題の帯。帯の色で場面の種類が分かる(題も必ず出す。U:7-4)。どれもベタ塗り。 */
.shogi-game .highlight-album.shogi-note__album-grid { grid-template-columns: repeat(auto-fill, minmax(9.2rem, 1fr)); gap: 0.7rem; }
.shogi-game .highlight-card {
  --card-tone: #8fb7d9;
  position: relative; display: grid; grid-template-columns: minmax(0, 1fr); width: 100%; min-width: 0; padding: 0; overflow: hidden;
  border: 0.16rem solid var(--card-tone); border-radius: 0.6rem; color: #fffcf4; background: #172632; box-shadow: none;
  font: inherit; text-align: left; cursor: pointer;
}
.shogi-game .highlight-card--crown { --card-tone: #f1a54c; }
.shogi-game .highlight-card--god { --card-tone: #d8d0ff; }
.shogi-game .highlight-card--magic { --card-tone: #a9e0ea; }
.shogi-game .highlight-card--mate { --card-tone: #f0a08c; }
.shogi-game .highlight-card--feat { --card-tone: #9fd3a8; }
.shogi-game .highlight-card:focus-visible { outline: 0.2rem solid #fffcf4; outline-offset: 0.1rem; }
@media (hover: hover) {
  .shogi-game .highlight-card:hover { border-color: #fffcf4; }
}
.shogi-game .highlight-card__title {
  min-width: 0; padding: 0.28rem 0.55rem; overflow: hidden; color: #172632; background: var(--card-tone);
  font-size: 0.95em; font-weight: 900; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap;
}
.shogi-game .highlight-card__info { display: grid; gap: 0.05rem; min-width: 0; padding: 0.35rem 0.55rem 0.45rem; }
.shogi-game .highlight-card__info b { overflow: hidden; font-size: 0.85em; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .highlight-card__info small { color: rgba(255, 252, 244, 0.75); font-size: 0.74em; }
.shogi-game .highlight-card__marks { position: absolute; top: 0.3rem; left: 0.3rem; display: flex; gap: 0.2rem; }
.shogi-game .highlight-card__marks em { padding: 0.05rem 0.45rem; border-radius: 999px; color: #fffcf4; background: #172632; font-size: 0.7em; font-style: normal; font-weight: 900; line-height: 1.5; }
.shogi-game .highlight-card__marks .highlight-card__new { color: #172632; background: #fffcf4; }
.shogi-game .highlight-album__warn { color: #fffcf4; font-weight: 700; }
.shogi-game .highlight-album__empty { display: grid; gap: 0.9rem; align-content: center; justify-items: center; flex: 1 1 0; min-height: 0; }
.shogi-game .highlight-album__empty p { max-width: 26em; margin: 0; font-size: 0.95em; font-weight: 700; line-height: 1.7; }
.shogi-game .highlight-album__empty .shogi-note__button { width: auto; min-width: 11rem; min-height: 44px; }
/* 背の低い画面でも、残り方の文は隠さない(札の一覧の説明は、ほかのページと同じに省く)。 */
@media (max-height: 700px) {
  .shogi-game .shogi-note__album > .shogi-note__hint.highlight-album__warn:first-child { display: block; }
  .shogi-game .highlight-album__empty { gap: 0.5rem; }
}
@media (max-height: 480px) {
  /* スマホの横向きは、盤を左、題を右に並べる(縦に積むと、題が枠の下に隠れる)。 */
  .shogi-game .highlight-album.shogi-note__album-grid { grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: 0.5rem; }
  .shogi-game .highlight-card { grid-template-columns: 7rem minmax(0, 1fr); grid-template-rows: auto 1fr; }
  .shogi-game .highlight-card .highlight-board { grid-row: 1 / -1; }
}
</style>
