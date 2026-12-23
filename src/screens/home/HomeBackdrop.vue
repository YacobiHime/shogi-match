<template>
  <!-- ホームの背景(docs/design/home-roadmap-design.mdの9-19)。選んだ1枚だけを描く。ほかのタブではdimで暗くし、札の一覧を主役にする(UD:4)。 -->
  <div class="home-bg" :class="[`home-bg--${bg}`, { 'home-bg--dim': dim, 'home-bg--thumb': thumb, 'home-bg--night': time === 'night' }]" :data-home-bg="thumb ? undefined : bg" aria-hidden="true">
    <img v-if="bg === 'room'" :src="`${assetBaseUrl}/home/room-${wide || thumb ? 'landscape' : 'portrait'}.webp?v=1`" alt="" draggable="false">
    <!-- 今までの形のホームの部屋(9-20)。時刻で色が変わる。 -->
    <div v-else-if="bg === 'clock'" class="home-bg__room" :class="`home-bg__room--${dayPart(hourNow)}`"></div>
    <div v-else class="home-bg__art" v-html="art"></div>
    <div v-if="bg === 'star' && !thumb" class="home-bg__moon" v-html="moonArt()"></div>
    <!-- 時刻の色(9-21)。絵の上に1枚だけ重ねる。見本(thumb)はいつも昼の色。 -->
    <div v-if="time" :class="['home-bg__time', `home-bg__time--${time}`]" :data-home-time="time"></div>
    <div v-if="bg !== 'star' && bg !== 'clock' && !thumb && time !== 'night'" class="home-bg__light"></div>
    <div v-if="time === 'night'" class="home-bg__lamp"></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { backdropArt, moonArt } from "./home-backdrop-art";
import { backdropTime, dayPart } from "../../core/home/home-skin.mjs";

const props = defineProps<{ bg: string; assetBaseUrl: string; wide?: boolean; dim?: boolean; thumb?: boolean; /** いまの時(0〜23)。省くと、開いたときの時計。 */ hour?: number; /** 今日の対局の札が出ているか(札の下の星を描かない)。 */ clear?: boolean }>();
const hourNow = computed(() => props.hour ?? new Date().getHours());
const time = computed(() => (props.thumb ? "" : backdropTime(props.bg, hourNow.value)));
const art = computed(() => backdropArt(props.bg, props.clear));
</script>
