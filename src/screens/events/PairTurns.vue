<template>
  <!--
    ペア将棋の手番の帯(docs/design/pair-shogi-design.mdの5-2)。指す順に4人の名前と、それぞれの最後の手。いま指す人を橙で示す。
    自分の番に戻ってきたとき、あいだの3手をここで読み返せる。高さは決めておき、手が進んでも盤の大きさを変えない。
  -->
  <ol class="pair-turns" aria-label="指す順番" data-pair-turns>
    <li
      v-for="turn in turns"
      :key="turn.seat"
      class="pair-turns__seat"
      :class="{ 'is-now': turn.now, 'is-ours': turn.ours }"
      :aria-current="turn.now ? 'step' : undefined"
      :data-pair-seat="turn.seat"
    >
      <span class="pair-turns__face" aria-hidden="true">
        <img v-if="turn.face" :class="`is-${turn.face.kind}`" :src="turn.face.src" alt="" draggable="false"><template v-else>{{ turn.token }}</template>
      </span>
      <b>{{ turn.name }}</b>
      <span class="pair-turns__move">{{ turn.last || "―" }}</span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { PairTurn } from "../../composables/match/usePairMatch";

defineProps<{ turns: PairTurn[] }>();
</script>

<style scoped>
.shogi-game .pair-turns { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; margin: 2px 0 0; padding: 0; list-style: none; container-type: inline-size; }
.pair-turns__seat { display: grid; grid-template: "face name" 18px "move move" 18px / auto minmax(0, 1fr); align-items: center; column-gap: 4px; min-width: 0; padding: 2px 4px; border: 2px solid transparent; border-radius: 4px; color: #fffcf4; background: #2b465b; font-size: 12px; line-height: 18px; }
/* 自分のペアは白い縁、いま指す人は橙の面。色だけでなく、縁と面で見分ける(UD:4-1)。 */
.pair-turns__seat.is-ours { border-color: #d3dde4; }
.pair-turns__seat.is-now { border-color: #fffcf4; color: #172632; background: #f1a54c; }
.pair-turns__face { grid-area: face; display: grid; place-items: center; width: 17px; height: 17px; overflow: hidden; border-radius: 3px; color: #172632; background: #d9b860; font-size: 11px; font-weight: 900; line-height: 1; }
.is-ours .pair-turns__face { background: #fffcf4; }
.pair-turns__face img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 4%; }
.pair-turns__face img.is-sprite { object-fit: cover; object-position: 50% 0; image-rendering: pixelated; background: #2b465b; }
.shogi-game .pair-turns .pair-turns__seat b { grid-area: name; overflow: hidden; color: inherit; font-size: 12px; font-weight: 900; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .pair-turns .pair-turns__move { grid-area: move; overflow: hidden; color: inherit; font-size: 13px; text-align: center; white-space: nowrap; }
/* 細い欄(PCの左の列)では、顔をしまって名前と手を読ませる。 */
@container (max-width: 330px) {
  .pair-turns__face { display: none; }
  .pair-turns__seat { grid-template-areas: "name name" "move move"; padding-inline: 2px; }
  .shogi-game .pair-turns .pair-turns__seat b { text-align: center; }
  .shogi-game .pair-turns .pair-turns__move { font-size: 12px; }
}
</style>
