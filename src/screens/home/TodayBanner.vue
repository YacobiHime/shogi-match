<template>
  <!-- 今日の対局の札(紺と橙・あたたかい・青のホーム)。背景の月や山と同じベタ塗りのドットだけで描く(docs/design/today-match-design.mdの6章)。
       言葉は押すボタンのaria-labelにあるので、絵には付けない。 -->
  <span class="today-dot" :class="{ 'today-dot--in': banner.kind === 'day' }" :style="{ '--w': picture.width }"><img :src="src" alt="" draggable="false"></span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { dotBanner } from "../../core/home/dot-banner.mjs";
import type { TodayBanner } from "../../core/events/today/today-words.mjs";
import { dotImage } from "./dot-image";

const props = defineProps<{ banner: TodayBanner }>();
const picture = computed(() => dotBanner(props.banner));
const src = computed(() => dotImage(picture.value));
</script>
