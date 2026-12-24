<template>
  <!--
    遊びの札の小さな字(docs/design/tournament-design.mdの案E)。何をするところか(持ち味)と、いまどこまでか(記録)の2行。
    記録は、できてから出す。狭い所では、囲む側の --play-trait を none にすると、記録があるときは記録だけになる。
    2つの文を言う持ち味(師匠の1年)は、文ごとに分けておく(棋士の道の細い帯では、後の文だけにする。ProRoad.vue)。
  -->
  <span class="play-note__trait" :class="{ 'is-second': record }"><span v-for="(part, index) in parts" :key="index" :class="{ 'play-note__first': index < parts.length - 1 }">{{ part }}</span></span>
  <span v-if="record" class="play-note__record">{{ record }}</span>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ trait: string; record?: string }>();
const parts = computed(() => props.trait.split(/(?<=。)/));
</script>

<style>
.play-note__trait,
.play-note__record { display: block; word-break: auto-phrase; text-wrap: balance; }
.play-note__trait { color: #fffcf4; }
.play-note__trait.is-second { display: var(--play-trait, block); }
.play-note__record { color: #ffc27a; }
</style>
