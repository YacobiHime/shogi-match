<template>
  <!--
    大盤解説会の5人の帯(docs/design/board-commentary-event-design.mdの5章)。当てものの札の中に置く。
    席は、名前と3問の印(●当たり・×外れ・○まだ)、下の段に癖の言葉か、選んだ手。当たりは色と印の両方で分かる。
  -->
  <div class="hall-band" data-relay-hall-band>
    <ul class="hall-band__seats">
      <li
        v-for="seat in seats"
        :key="seat.id"
        :class="['hall-band__seat', { 'hall-band__seat--you': seat.you, 'hall-band__seat--hit': seat.result === 'hit', 'hall-band__seat--miss': seat.result === 'miss', 'hall-band__seat--won': seat.won }]"
        :data-hall-seat="seat.id"
      >
        <b>{{ seat.name }}</b>
        <span class="hall-band__marks" role="img" :aria-label="`3問の結果：${marksText(seat)}`">
          <i v-for="(mark, index) in seat.marks" :key="index" :class="mark ? `is-${mark}` : ''" aria-hidden="true">{{ mark === "hit" ? "●" : mark === "miss" ? "×" : "○" }}</i>
        </span>
        <span class="hall-band__pick">{{ seat.won ? "色紙" : seat.pick || seat.tag }}</span>
      </li>
    </ul>
    <p class="hall-band__note" role="status" data-relay-hall-note>{{ note }}</p>
  </div>
</template>

<script setup lang="ts">
import type { HallSeat } from "../../composables/match/useRelayHall";

defineProps<{ seats: HallSeat[]; note: string }>();

const marksText = (seat: HallSeat) => seat.marks.map((mark) => (mark === "hit" ? "当たり" : mark === "miss" ? "外れ" : "まだ")).join("・");
</script>

<style>
.shogi-game .hall-band { grid-column: 1 / -1; display: grid; gap: 0.25rem; min-width: 0; }
.shogi-game .hall-band__seats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.2rem; margin: 0; padding: 0; list-style: none; }
.shogi-game .hall-band__seat {
  display: grid; grid-template-columns: auto auto; justify-content: space-between; align-items: center; column-gap: 0.1rem; min-width: 0;
  padding: 0.15rem 0.25rem; border: 2px solid rgba(255, 252, 244, 0.18); border-radius: 0.35rem; background: #1d3246;
  font-size: 0.75rem; line-height: 1.35; white-space: nowrap;
}
.shogi-game .hall-band__seat b { overflow: hidden; font-weight: 800; }
.shogi-game .hall-band__marks { display: inline-flex; font-size: 0.74rem; letter-spacing: -0.04em; }
.shogi-game .hall-band__marks i { color: rgba(255, 252, 244, 0.45); font-style: normal; }
.shogi-game .hall-band__marks i.is-hit { color: #ffd27a; }
.shogi-game .hall-band__marks i.is-miss { color: #a9b9c9; }
.shogi-game .hall-band__pick { grid-column: 1 / -1; min-height: 1em; overflow: hidden; color: #c8d3de; font-weight: 700; text-align: center; }
.shogi-game .hall-band__seat--you { border-color: #f1a54c; }
.shogi-game .hall-band__seat--hit .hall-band__pick { color: #ffd27a; font-weight: 900; }
.shogi-game .hall-band__seat--miss .hall-band__pick { color: #93a5b7; }
.shogi-game .hall-band__seat--won { border-color: #f1a54c; color: #172632; background: #f1a54c; }
.shogi-game .hall-band__seat--won .hall-band__pick,
.shogi-game .hall-band__seat--won .hall-band__marks i { color: #172632; font-weight: 900; }
.shogi-game .hall-band__note { min-height: 1.4em; margin: 0; color: #fffcf4; font-size: 0.8rem; font-weight: 700; line-height: 1.4; }
/* 広い画面は、席の字を大きくする。 */
@media (min-width: 700px) and (min-height: 701px) {
  .shogi-game .hall-band__seat { font-size: 0.82rem; }
  .shogi-game .hall-band__marks { font-size: 0.86rem; }
  .shogi-game .hall-band__note { font-size: 0.86rem; }
}
</style>
