<template>
  <!-- 読み切りの結果の窓の行(docs/design/read-out-design.mdの4章)。読み切った1行と、使えるようになった知らせ(1回だけ)。 -->
  <p v-if="win" class="shogi-game__result-mate" data-result-read-out>
    <b>{{ win.label }}</b>を{{ READ_OUT_TEXT.name }}<small v-if="win.best">{{ READ_OUT_TEXT.best }}</small>
  </p>
  <p v-if="news" class="shogi-game__result-feat shogi-game__result-feat--near" data-read-out-news>
    <b>{{ READ_OUT_TEXT.name }}</b>{{ news }}<small>{{ READ_OUT_TEXT.news.how }}</small>
  </p>
</template>

<script setup lang="ts">
import type { PropType } from "vue";
import type { ReadOutWin } from "../../composables/match/useReadOut";
import { READ_OUT_TEXT } from "../../data/read-out-lines.mjs";

defineProps({
  win: { type: Object as PropType<ReadOutWin | null>, default: null },
  news: { type: String, default: "" },
});
</script>
