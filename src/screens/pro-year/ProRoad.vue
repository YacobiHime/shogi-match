<template>
  <!--
    棋士の道の4つの駅(docs/design/pro-road-design.md)。あそぶのタブと大会の選択では1段の帯(strip)、地図の画面では上っていく道(map)。
    押すとその駅を開く。鍵はかけない。「つぎ」の印は地図だけに付ける(帯では「つぎはこれ」と別の先を勧めないため。docs/design/home-roadmap-design.mdの10章)。目印の駒は、対局で使う駒の絵。
  -->
  <ol class="pro-road" :class="map ? 'pro-road--map' : 'pro-road--strip'" data-pro-road>
    <li
      v-for="(station, index) in road.stations"
      :key="station.id"
      class="pro-road__stop"
      :class="[`is-${map || station.state !== 'next' ? station.state : 'open'}`, { 'is-linked': station.linked, 'is-here': map && station.id === road.here }]"
      :style="{ '--step': index }"
    >
      <button type="button" class="pro-road__card" :data-road-station="station.id" :data-road-state="station.state" @click="$emit('open', station.id)">
        <span class="pro-road__piece"><img :src="pieceUrl(station.piece)" alt="" draggable="false"></span>
        <span class="pro-road__name">{{ station.label }}</span>
        <small class="pro-road__note"><PlayNote :trait="station.lead" :record="station.note" /></small>
        <span v-if="station.tag && (map || station.state !== 'next')" class="pro-road__tag">{{ station.tag }}</span>
      </button>
      <img v-if="map && station.id === road.here" class="pro-road__walker" :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`" alt="" draggable="false">
      <p v-if="map && station.link" class="pro-road__link">{{ station.link }}</p>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { RoadStation } from "../../core/pro-year/pro-road.mjs";
import PlayNote from "../parts/PlayNote.vue";

const props = defineProps<{ road: { stations: RoadStation[]; here: string }; assetBaseUrl: string; map?: boolean }>();
defineEmits<{ open: [id: string] }>();

const pieceUrl = (piece: string) => `${props.assetBaseUrl}/piece/hitomoji_wood/black_${piece}.webp`;
</script>

<style>
.pro-road { box-sizing: border-box; margin: 0; padding: 0; list-style: none; }
.pro-road__stop { position: relative; min-width: 0; }
.pro-road__piece img { display: block; width: auto; height: var(--piece-h); filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.45)); }
.shogi-game .pro-road__card {
  position: relative;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 44px;
  border: 1.5px solid rgba(255, 252, 244, 0.32);
  border-radius: 1em;
  color: #fffcf4;
  background: rgba(52, 84, 107, 0.96);
  box-shadow: none;
}
.pro-road__name { max-width: 100%; font-weight: 900; white-space: nowrap; }
.pro-road__note { max-width: 100%; color: #dfe7ec; font-weight: 700; line-height: 1.35; overflow-wrap: anywhere; word-break: auto-phrase; text-wrap: balance; }
.pro-road__tag { position: absolute; top: -0.7em; right: 0.6em; padding: 0.05em 0.6em; border-radius: 999px; color: #172632; background: #fed4bb; font-size: 0.78em; font-weight: 900; }
.pro-road__stop:is(.is-going, .is-next) .pro-road__card { border: 2px solid #f1a54c; }
.pro-road__stop:is(.is-going, .is-next) .pro-road__tag { background: #f1a54c; }

/* 帯(あそぶのタブ・大会の選択)。駒を1本の道でつなぐ。手にしたつながりは橙の道になる。 */
.pro-road--strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.6em; }
.pro-road--strip .pro-road__stop { container-type: inline-size; }
.shogi-game .pro-road--strip .pro-road__card { display: grid; justify-items: center; align-content: center; gap: 0.2em; height: 100%; padding: 0.5em 0.1em; text-align: center; }
.pro-road--strip { --piece-h: clamp(26px, 2.9em, 52px); }
.pro-road--strip .pro-road__name { font-size: min(1em, 15cqi); }
.pro-road--strip .pro-road__note { font-size: max(10.5px, min(0.78em, 11cqi)); letter-spacing: -0.03em; }
/* 細い帯では、2つの文を言う持ち味(師匠の1年)は、選ぶ手がかりになる後の文だけにする(2行に収める)。 */
@container (max-width: 140px) { .pro-road--strip .play-note__first { display: none; } }
.pro-road--strip .pro-road__stop:not(:last-child)::after {
  content: "";
  position: absolute;
  top: calc(50% - 2px);
  left: 100%;
  width: 0.6em;
  height: 4px;
  background: rgba(255, 252, 244, 0.4);
}
.pro-road--strip .pro-road__stop.is-linked::after { background: #f1a54c; }

/* 地図(縦): 下から上へ上る。左右に少しずつ振って、道をたどる。 */
.pro-road--map { display: flex; flex-direction: column-reverse; justify-content: space-between; gap: 0.3em; height: 100%; }
.pro-road--map .pro-road__stop { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; flex: 1 1 0; align-content: end; }
.pro-road--map .pro-road__stop:last-child { flex: 0 0 auto; }
.pro-road--map .pro-road__stop > .pro-road__card { grid-row: 3; width: 86%; }
.pro-road--map .pro-road__stop:nth-child(even) > .pro-road__card { margin-left: 14%; }
.shogi-game .pro-road--map .pro-road__card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-areas: "piece name" "piece note";
  align-content: center;
  justify-items: start;
  gap: 0.1em 0.9em;
  min-height: 5.2em;
  padding: 0.6em 1em;
  text-align: left;
}
.pro-road--map { --piece-h: 3.6em; }
.pro-road--map .pro-road__piece { grid-area: piece; }
.pro-road--map .pro-road__name { grid-area: name; align-self: end; font-size: 1.3em; }
.pro-road--map .pro-road__note { grid-area: note; font-size: 0.88em; }
.pro-road--map .pro-road__walker { position: absolute; z-index: 1; right: 15.5%; bottom: 0.45em; height: 4.4em; image-rendering: pixelated; pointer-events: none; }
.pro-road--map .pro-road__stop:nth-child(even) .pro-road__walker { right: 1.5%; }
.pro-road--map .is-here .pro-road__card { padding-right: 4.6em; }
.pro-road--map .pro-road__tag { right: auto; left: 1em; }
.pro-road__link {
  grid-row: 1 / 3;
  position: relative;
  align-self: stretch;
  display: grid;
  align-items: center;
  margin: 0 0 0 calc(50% - 4.6em);
  padding-left: 1.1em;
  color: #cfd8de;
  font-size: 0.82em;
  font-weight: 700;
  line-height: 1.4;
  white-space: nowrap;
}
.pro-road__link::before {
  content: "";
  position: absolute;
  inset: 0.35em auto 0.35em 0;
  width: 6px;
  background: repeating-linear-gradient(to top, rgba(255, 252, 244, 0.5) 0 6px, transparent 6px 14px);
}
.is-linked > .pro-road__link { color: #fed4bb; }
.is-linked > .pro-road__link::before { background: repeating-linear-gradient(to top, #f1a54c 0 6px, transparent 6px 14px); }

/* 地図(横): 左から右へ、石段を上る。 */
@media (orientation: landscape) {
  .pro-road--map { --piece-h: min(5em, 15cqh); display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; align-items: end; }
  .pro-road--map .pro-road__stop { --rise: calc(var(--step) * var(--road-rise, 7cqh)); display: flex; flex-direction: column; justify-content: flex-end; height: 100%; }
  .pro-road--map .pro-road__stop > .pro-road__card { flex: none; width: auto; margin: 0 0.45em 0.6em; }
  .pro-road--map .pro-road__stop:nth-child(even) > .pro-road__card { margin-left: 0.45em; }
  .shogi-game .pro-road--map .pro-road__card {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "piece" "name" "note";
    align-content: start;
    justify-items: center;
    gap: 0.3em;
    padding: 1em 0.7em 0.9em;
    text-align: center;
  }
  .pro-road--map .is-here .pro-road__card { padding-right: 0.7em; }
  .pro-road--map .pro-road__note { min-height: 2.7em; }
  .pro-road--map .pro-road__walker,
  .pro-road--map .pro-road__stop:nth-child(even) .pro-road__walker { position: static; order: -1; align-self: center; height: min(7em, 19cqh); margin-bottom: 0.2em; }
  .pro-road__link,
  .pro-road--map .pro-road__stop:last-child::after {
    content: "";
    box-sizing: border-box;
    flex: none;
    display: block;
    height: calc(var(--road-base, 11cqh) + var(--rise));
    margin: 0;
    padding: 0.8em 0.9em;
    border-top: 6px solid rgba(255, 252, 244, 0.5);
    background: #22394b;
    text-align: center;
    white-space: normal;
  }
  .pro-road__link::before { content: none; }
  .is-linked > .pro-road__link { border-top-color: #f1a54c; }
}
</style>
