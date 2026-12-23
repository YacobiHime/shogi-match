<template>
  <!--
    遊びの札の小さな字(docs/design/tournament-design.mdの案E)。何をするところか(持ち味)と、いまどこまでか(記録)の2行。
    記録は、できてから出す。狭い所では、囲む側の --play-trait を none にすると、記録があるときは記録だけになる。
  -->
  <span class="play-note__trait" :class="{ 'is-second': record }">{{ trait }}</span>
  <span v-if="record" class="play-note__record">{{ record }}</span>
</template>

<script setup lang="ts">
defineProps<{ trait: string; record?: string }>();
</script>

<style>
.play-note__trait,
.play-note__record { display: block; word-break: auto-phrase; text-wrap: balance; }
.play-note__trait { color: #fffcf4; }
.play-note__trait.is-second { display: var(--play-trait, block); }
.play-note__record { color: #ffc27a; }
</style>
