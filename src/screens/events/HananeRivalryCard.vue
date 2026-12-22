<template>
  <!--
    羽音との因縁の札(docs/design/tournament-design.mdの案C)。通算成績・連勝・竜王戦の組と順位戦のクラス・タイトル・どちらが先に上がったか。
    羽音の一言は、いまある台詞を立場で選ぶ(hanane-rivalry.mjsのrivalryLine)。大会の画面の入口・次の相手・くわしい結果で共通。
  -->
  <section class="hanane-rivalry" aria-label="羽音との因縁" data-hanane-rivalry>
    <p class="hanane-rivalry__quote" data-rivalry-line><span>{{ view.name }}</span>「{{ view.line }}」</p>
    <dl class="hanane-rivalry__rows">
      <div data-rivalry-record>
        <dt>通算</dt>
        <dd>{{ view.record }}<small v-if="view.byEvent.length">（{{ view.byEvent.join("・") }}）</small><small v-if="view.streak">{{ view.streak }}</small></dd>
      </div>
      <div data-rivalry-ryuo><dt>竜王戦</dt><dd>あなた {{ view.ryuo.user }}・羽音 {{ view.ryuo.hanane }}</dd></div>
      <div v-if="view.junni.user || view.junni.hanane" data-rivalry-junni>
        <dt>順位戦</dt><dd>あなた {{ view.junni.user || "—" }}・羽音 {{ view.junni.hanane || "—" }}</dd>
      </div>
      <div data-rivalry-titles><dt>タイトル</dt><dd>あなた {{ view.titles.user }}・羽音 {{ view.titles.hanane }}</dd></div>
      <div v-if="view.races.length" data-rivalry-races><dt>先に上へ</dt><dd><span v-for="race in view.races" :key="race">{{ race }}</span></dd></div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import type { PropType } from "vue";
import type { rivalryView } from "../../core/events/hanane-rivalry.mjs";

defineProps({
  view: { type: Object as PropType<NonNullable<ReturnType<typeof rivalryView>>>, required: true },
});
</script>

<style>
.shogi-game .hanane-rivalry { display: grid; gap: 0.5rem; min-width: 0; }
.shogi-game .hanane-rivalry__quote { margin: 0; padding: 0.45rem 0.6rem; border-left: 4px solid #8a5ad1; border-radius: 0.2rem; background: rgba(138, 90, 209, 0.14); line-height: 1.5; overflow-wrap: anywhere; }
.shogi-game .hanane-rivalry__quote span { display: block; color: #d9c4ff; font-size: 0.78em; font-weight: 800; }
.shogi-game .hanane-rivalry__rows { display: grid; gap: 0.3rem; margin: 0; }
.shogi-game .hanane-rivalry__rows > div { display: grid; grid-template-columns: 5.5em minmax(0, 1fr); gap: 0.5rem; }
.shogi-game .hanane-rivalry__rows dt { color: rgba(255, 252, 244, 0.65); font-size: 0.82em; font-weight: 700; }
.shogi-game .hanane-rivalry__rows dd { display: grid; gap: 0.1rem; margin: 0; font-size: 0.9em; overflow-wrap: anywhere; }
.shogi-game .hanane-rivalry__rows small { color: rgba(255, 252, 244, 0.7); font-size: 0.85em; }
</style>
