<template>
  <!-- 読み切って勝った瞬間の言葉(docs/design/read-out-design.mdの3章)。寄せの言葉(shogi-game__finish-mate)と同じ形。 -->
  <em :class="['shogi-game__finish-mate', `shogi-game__finish-mate--${win.tier}`]" data-finish-read-out>
    {{ win.text }}<small v-if="win.best">{{ READ_OUT_TEXT.best }}！</small>
  </em>
</template>

<script setup lang="ts">
import type { PropType } from "vue";
import type { ReadOutWin } from "../../composables/match/useReadOut";
import { READ_OUT_TEXT } from "../../data/read-out-lines.mjs";

defineProps({ win: { type: Object as PropType<ReadOutWin>, required: true } });
</script>
