<template>
  <!--
    近くの遊び(育つ景色。docs/design/home-roadmap-design.mdの10章)。あそぶのタブと大会の選択で使う。
    いま近くに見える遊び・この先に見えるもの1つ・「ほかの遊びを全部見る」の3つ。鍵はかけない。
  -->
  <div class="play-near" :class="{ 'play-near--few': items.length <= 3, 'play-near--odd': items.length % 2 === 1 }" data-play-near>
    <div class="play-near__cards">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="play-near__card"
        :class="`play-near__card--${item.id}`"
        v-bind="item.attrs"
        :data-near="item.id"
        @click="emit('open', item.id)"
      >
        <HomeIcon :name="item.icon" />
        <span class="play-near__name">{{ item.label }}</span>
        <small><PlayNote :trait="item.trait" :record="item.record" /></small>
        <span v-if="item.tag" class="play-near__tag" :class="{ 'play-near__tag--new': item.tag === 'NEW' }" :data-near-tag="item.tag">{{ item.tag }}</span>
      </button>
    </div>
    <slot />
    <p v-if="ahead" class="play-near__ahead" data-near-ahead>
      <HomeIcon :name="ahead.icon" />
      <span><b>この先に見えるもの</b><small>{{ ahead.hint }}</small></span>
    </p>
    <button type="button" class="play-near__more" data-play-all @click="emit('all')">
      <span>ほかの遊びを全部見る</span><small>{{ more }}個 <span aria-hidden="true">›</span></small>
    </button>
  </div>
</template>

<script setup lang="ts">
import HomeIcon from "./HomeIcon.vue";
import PlayNote from "../parts/PlayNote.vue";

export type NearItem = { id: string; label: string; icon: string; trait: string; record?: string; tag?: string; attrs?: Record<string, string> };
defineProps<{ items: NearItem[]; ahead: { icon: string; hint: string } | null; more: number }>();
const emit = defineEmits<{ open: [id: string]; all: [] }>();
</script>

<style>
.play-near { display: flex; flex: 1 1 0; flex-direction: column; gap: 0.75em; width: 100%; min-height: 0; }
.play-near__cards { display: grid; flex: 0 1 auto; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(56px, 7.4em); gap: 0.75em; min-height: 0; }
.play-near--few .play-near__cards { grid-template-columns: minmax(0, 1fr); }
.play-near--odd:not(.play-near--few) .play-near__card:first-child { grid-column: 1 / -1; }
.shogi-game .play-near__card {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-areas: "icon name" "icon note";
  align-content: center;
  align-items: center;
  justify-items: start;
  gap: 0.1em 0.8em;
  min-width: 0;
  min-height: 56px;
  padding: 0.4em 0.9em;
  border: 1.5px solid rgba(255, 252, 244, 0.32);
  border-radius: 1em;
  color: #fffcf4;
  background: #34546b;
  box-shadow: none;
  text-align: left;
}
.play-near--few .play-near__card { padding-inline: 1.4em; }
.shogi-game .play-near__card--ryuo { border: 2px solid var(--amber, #f1a54c); background: #2b465b; }
.shogi-game .play-near__card--story { border: 2px solid var(--story, #b9aef5); }
.play-near__card .home-icon { grid-area: icon; width: 2.4em; height: 2.4em; }
.play-near__name { grid-area: name; align-self: end; font-size: max(14px, 1.12em); font-weight: 900; line-height: 1.3; white-space: nowrap; }
.play-near--few .play-near__name { font-size: 1.3em; }
.play-near__card small { grid-area: note; align-self: start; max-width: 100%; color: #dfe7ec; font-size: max(12px, 0.8em); font-weight: 700; line-height: 1.35; word-break: auto-phrase; }
.play-near__tag { position: absolute; top: -0.6em; right: 0.8em; padding: 0.05em 0.7em; border-radius: 999px; color: #172632; background: var(--amber, #f1a54c); font-size: max(12px, 0.8em); font-weight: 900; line-height: 1.4; }
.play-near__tag--new { background: #fffcf4; }
.play-near__ahead { display: flex; align-items: center; gap: 0.9em; margin: 0; padding: 0.6em 1em; border: 2px dashed rgba(255, 252, 244, 0.4); border-radius: 1em; color: #fffcf4; }
/* まだ遠い遊びは、形だけを影で見せる。 */
.play-near__ahead .home-icon { flex: none; width: 2.2em; height: 2.2em; filter: brightness(0); opacity: 0.6; }
.play-near__ahead b { display: block; font-size: max(12px, 0.95em); font-weight: 900; }
.play-near__ahead small { display: block; color: #ffc27a; font-size: max(12px, 0.85em); font-weight: 700; }
.shogi-game .play-near__more { display: flex; justify-content: space-between; align-items: center; min-height: 48px; padding: 0.4em 1.1em; border: 1.5px solid rgba(255, 252, 244, 0.32); border-radius: 1em; color: #fffcf4; background: #22384a; box-shadow: none; font-size: max(13px, 1em); font-weight: 800; }
.play-near__more small { color: #ffc27a; font-size: max(12px, 0.85em); font-weight: 800; }
@media (hover: hover) {
  .shogi-game :is(.play-near__card, .play-near__more):not(:disabled):hover { border-color: #fffcf4; }
}
/* 背の低い画面: 札を横に3枚か4枚ずつ並べ、この先の札と「全部見る」を1段に置く。 */
.shogi-home--low .play-near { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: center; gap: 0.7em; }
.shogi-home--low .play-near > .play-near__cards,
.shogi-home--low .play-near > .pro-road { grid-column: 1 / -1; }
.shogi-home--low .play-near__cards { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: minmax(56px, auto); }
.shogi-home--low .play-near:not(.play-near--few) .play-near__cards { grid-template-columns: repeat(4, minmax(0, 1fr)); }
@media (max-width: 800px) {
  .shogi-home--low .play-near:not(.play-near--few) .play-near__card small { display: none; }
  .shogi-home--low .play-near:not(.play-near--few) .play-near__name { grid-row: 1 / -1; align-self: center; }
}
.shogi-game .shogi-home--low .play-near__card:first-child { grid-column: auto; }
.shogi-game .shogi-home--low .play-near__card { padding-inline: 0.8em; }
.shogi-home--low .play-near__more:last-child { grid-column: auto; }
/* 棋士の道の帯も並ぶ人は、名前だけにして1画面に収める。 */
.shogi-game .shogi-home--low .play-near .pro-road__note,
.shogi-home--low .play-near:has(.pro-road) .play-near__card small { display: none; }
.shogi-home--low .play-near:has(.pro-road),
.shogi-home--low .play-near:has(.pro-road) .play-near__cards { gap: 0.5em; }
.shogi-home--low .play-near:has(.pro-road) .play-near__name { grid-row: 1 / -1; align-self: center; }
/* 小さいスマホの縦: 記録ができるまで、名前だけにする。 */
@media (orientation: portrait) and (max-height: 620px) {
  .play-near:not(.play-near--few) .play-near__card small { display: none; }
  .play-near:not(.play-near--few) .play-near__name { grid-row: 1 / -1; align-self: center; }
  .play-near__cards { gap: 0.6em; }
}
</style>
