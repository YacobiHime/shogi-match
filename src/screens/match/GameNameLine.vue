<template>
  <!--
    結果の窓の、1局の名前(docs/design/game-climax-design.mdの2-3)。名場面の札に残した場面は、下の小さな字にまとめる(行を増やさない)。
    右の小さなボタンは、この1局を画像にする(docs/design/highlight-card-design.mdの8章)。
  -->
  <div class="game-name-line" data-result-name>
    <p><small>{{ GAME_NAME_TEXT.label }}</small><strong>{{ name }}</strong></p>
    <button type="button" class="game-name-line__share" data-share-open @click="emit('share')">{{ GAME_NAME_TEXT.share }}</button>
    <small v-if="highlights.length" class="game-name-line__kept" data-result-highlight>名場面「{{ highlights.join("」「") }}」を{{ HIGHLIGHT_TEXT.resultNote }}</small>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from "vue";
import { GAME_NAME_TEXT } from "../../data/game-name-lines.mjs";
import { HIGHLIGHT_TEXT } from "../../data/highlight-text.mjs";

defineProps({
  name: { type: String, required: true },
  /** 名場面の札に残した場面の題。 */
  highlights: { type: Array as PropType<string[]>, default: () => [] },
});
const emit = defineEmits<{ share: [] }>();
</script>

<style>
.shogi-game .game-name-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.1em 0.6em;
  margin: 0.4em 0;
  padding: 0.3em 0.6em 0.35em;
  border-left: 5px solid #f1a54c;
  color: #fffcf4;
  background: #172632;
  text-align: left;
}
.shogi-game .game-name-line p { display: grid; margin: 0; line-height: 1.3; }
.shogi-game .game-name-line p small { color: #f1a54c; font-size: max(var(--read-min, 0px), 0.72em); font-weight: 800; }
.shogi-game .game-name-line strong { font-size: 1.2em; font-weight: 900; }
.shogi-game .game-name-line__share {
  min-height: 44px; margin: 0; padding: 0 0.8em; border: 2px solid rgba(255, 252, 244, 0.45); border-radius: 0.4em; color: #fffcf4; background: #2b465b;
  font: inherit; font-size: max(var(--read-min, 0px), 0.82em); font-weight: 800; white-space: nowrap; box-shadow: none; cursor: pointer;
}
.shogi-game .game-name-line__share:focus-visible { outline: 3px solid #fffcf4; outline-offset: 2px; }
.shogi-game .game-name-line__kept { grid-column: 1 / -1; color: #e7b3f2; font-size: max(var(--read-min, 0px), 0.76em); font-weight: 700; }
</style>
