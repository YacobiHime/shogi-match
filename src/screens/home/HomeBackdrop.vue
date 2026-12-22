<template>
  <!-- ホームの背景(docs/design/home-roadmap-design.mdの9-19)。選んだ1枚だけを描く。ほかのタブではdimで暗くし、札の一覧を主役にする(UD:4)。 -->
  <div class="home-bg" :class="[`home-bg--${bg}`, { 'home-bg--dim': dim, 'home-bg--thumb': thumb }]" :data-home-bg="thumb ? undefined : bg" aria-hidden="true">
    <img v-if="bg === 'room'" :src="`${assetBaseUrl}/home/room-${wide || thumb ? 'landscape' : 'portrait'}.webp?v=1`" alt="" draggable="false">
    <!-- 今までの形のホームの部屋(9-20)。時刻で色が変わる。 -->
    <div v-else-if="bg === 'clock'" class="home-bg__room" :class="`home-bg__room--${dayPart(new Date().getHours())}`"></div>
    <div v-else class="home-bg__art" v-html="art"></div>
    <div v-if="bg === 'star' && !thumb" class="home-bg__moon" v-html="moonArt()"></div>
    <div v-if="bg !== 'star' && bg !== 'clock' && !thumb" class="home-bg__light"></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { backdropArt, moonArt } from "./home-backdrop-art";
import { dayPart } from "../../core/home/home-skin.mjs";

const props = defineProps<{ bg: string; assetBaseUrl: string; wide?: boolean; dim?: boolean; thumb?: boolean }>();
const art = computed(() => backdropArt(props.bg));
</script>
