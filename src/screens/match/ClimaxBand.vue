<template>
  <!--
    対局中の山場の帯(docs/design/game-climax-design.mdの3-3)。最後に動いた駒と反対側の盤の端に、低い帯を1.4秒。
    押せない(盤の操作を止めない)。盤の大きさと位置は変えない。
  -->
  <div
    class="climax-band"
    :class="[`climax-band--${band.side}`, `climax-band--${band.kind}`, { 'climax-band--small': band.small }]"
    :style="{ '--climax-ms': `${band.ms}ms` }"
    role="status"
    aria-live="polite"
    data-climax-band
    :data-climax-kind="band.kind"
  >
    <span>{{ band.lead }}</span>
    <strong>{{ band.name }}</strong>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from "vue";
import type { ClimaxBandView } from "../../composables/match/useGameClimax";

defineProps({ band: { type: Object as PropType<ClimaxBandView>, required: true } });
</script>

<style>
/* 紺の地に橙の縁の、平らな帯。光沢とグラデーションは使わない。 */
.shogi-game .climax-band {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 42;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 0.6em;
  padding: 0.3em 1em 0.35em;
  border-block: 4px solid #f1a54c;
  color: #fffcf4;
  background: #172632;
  pointer-events: none;
  white-space: nowrap;
  animation: climax-band-life var(--climax-ms, 1400ms) linear both;
}
.shogi-game .climax-band--top { top: 13%; }
.shogi-game .climax-band--bottom { bottom: 13%; }
.shogi-game .climax-band span { font-size: clamp(0.85rem, 3.4vmin, 1.2rem); font-weight: 800; }
.shogi-game .climax-band strong { color: #f1a54c; font-size: clamp(1.6rem, 7vmin, 2.8rem); font-weight: 900; letter-spacing: 0.12em; line-height: 1.15; }
.shogi-game .climax-band--small { left: 50%; right: auto; padding: 0.15em 0.9em 0.2em; border: 3px solid #f1a54c; border-radius: 0.5em; translate: -50% 0; }
.shogi-game .climax-band--small strong { font-size: clamp(1.1rem, 4.6vmin, 1.6rem); letter-spacing: 0.08em; }
@keyframes climax-band-life {
  0% { transform: scaleY(0.2); opacity: 0; }
  9% { transform: scaleY(1); opacity: 1; }
  84% { transform: scaleY(1); opacity: 1; }
  100% { transform: scaleY(1); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .shogi-game .climax-band { animation: none; }
}
</style>
