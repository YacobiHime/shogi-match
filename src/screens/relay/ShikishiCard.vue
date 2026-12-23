<template>
  <!--
    解説の棋士の色紙(docs/design/board-commentary-event-design.mdの5章)。縦書きの揮毫・署名・朱の落款と、宛名。
    紙は賞状と同じ色のベタ塗り。字の大きさは紙の幅から決めるので、小さく並べても大きく見せても同じ形になる。
  -->
  <figure class="shikishi" :aria-label="`${name}${dan}の色紙「${word}」`" role="img">
    <div class="shikishi__paper" aria-hidden="true">
      <p v-if="to" class="shikishi__to"><VerticalText :text="to" /></p>
      <p :class="['shikishi__word', `shikishi__word--${Math.min(4, [...word].length)}`]"><VerticalText :text="word" /></p>
      <p class="shikishi__sign">
        <VerticalText :text="signText" />
        <span class="shikishi__seal">{{ seal }}</span>
      </p>
    </div>
  </figure>
</template>

<script setup lang="ts">
import { computed } from "vue";
import VerticalText from "../parts/VerticalText.vue";

const props = defineProps<{ word: string; name: string; dan: string; to?: string }>();

/** 署名(段位・称号と名前)。 */
const signText = computed(() => `${props.dan}　${props.name}`.trim());
/** 落款の字は、名前の最後の1字。 */
const seal = computed(() => [...props.name].at(-1) ?? "");
</script>

<style>
.shogi-game .shikishi { container-type: inline-size; width: 100%; margin: 0; }
.shogi-game .shikishi__paper {
  position: relative; box-sizing: border-box; display: grid; place-items: center; width: 100%; aspect-ratio: 8 / 9;
  border: 0.9cqw solid #b98a3e; color: #1c1712; background: #fbf6e6;
  font-family: "Yu Mincho", "YuMincho", "Hiragino Mincho ProN", "Noto Serif JP", serif; font-weight: 700;
}
.shogi-game .shikishi__paper p { margin: 0; line-height: 1; writing-mode: vertical-rl; }
.shogi-game .shikishi__word { font-size: 23cqw; }
.shogi-game .shikishi__word--1 { font-size: 46cqw; }
.shogi-game .shikishi__word--2 { font-size: 38cqw; }
.shogi-game .shikishi__word--3 { font-size: 29cqw; }
.shogi-game .shikishi__to { position: absolute; top: 5cqw; right: 5cqw; font-size: 5.4cqw; }
.shogi-game .shikishi__sign { position: absolute; bottom: 5cqw; left: 6cqw; display: flex; align-items: center; gap: 2cqw; font-size: 6cqw; }
.shogi-game .shikishi__seal {
  display: grid; place-items: center; width: 9cqw; height: 9cqw; border-radius: 1cqw; color: #fbf6e6; background: #b3372b;
  font-size: 6.4cqw; line-height: 1; writing-mode: horizontal-tb;
}
</style>
