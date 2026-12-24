<template>
  <!-- 今日の対局の順位戦の、6人の表(docs/design/today-match-design.mdの11-4)。文を読まなくても、自分が何位かが分かるように、自分の行を橙で囲み、いま動いた2人に印を付ける。
       準備・日程・知らせのシートと、最終局の終局の窓で使う。色は置いた所の字の色に合わせる。 -->
  <table class="junni-table" data-junni-table>
    <thead>
      <tr><th scope="col">順位</th><th scope="col">棋士</th><th scope="col">星</th><th scope="col">勝敗</th></tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.id" :class="{ 'is-you': row.you, 'is-moved': row.moved }" :data-junni-you="row.you || undefined">
        <td>{{ row.place }}</td>
        <th scope="row"><i v-if="row.moved" aria-label="いまの対局">▶</i>{{ row.name }}</th>
        <td :aria-label="marksText(row.marks)"><span v-for="(win, index) in row.marks" :key="index" aria-hidden="true" :class="{ 'is-win': win, 'is-later': win === null }">{{ win === null ? "・" : win ? "○" : "●" }}</span></td>
        <td>{{ row.wins }}勝{{ row.losses }}敗</td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import type { JunniViewRow } from "../../core/events/today/today-junni-view.mjs";

defineProps<{ rows: JunniViewRow[] }>();

/** 読み上げる星(「○●」は読み方が決まらないので言葉にする)。 */
const marksText = (marks: (boolean | null)[]) => marks.map((win) => (win === null ? "まだ" : win ? "勝ち" : "負け")).join("、");
</script>

<style scoped>
.junni-table { width: 100%; border-collapse: collapse; font-size: 14px; line-height: 1.3; text-align: left; }
.junni-table thead th { padding: 0 4px 3px; font-size: 12px; font-weight: 700; opacity: 0.8; }
.junni-table tbody tr { border-top: 1px solid color-mix(in srgb, currentColor 28%, transparent); }
.junni-table :is(td, tbody th) { padding: 5px 4px; }
.junni-table tbody th { overflow-wrap: anywhere; font-weight: 700; }
.junni-table tbody th i { margin-right: 0.3em; color: #f1a54d; font-size: 11px; font-style: normal; }
.junni-table :is(td, th):first-child { width: 2.6em; text-align: center; }
.junni-table tbody td:first-child { font-size: 16px; font-weight: 900; }
.junni-table :is(td, th):nth-child(3) { width: 6em; white-space: nowrap; }
.junni-table tbody td:nth-child(3) span { display: inline-block; width: 1.12em; font-weight: 900; text-align: center; }
.junni-table .is-later { opacity: 0.6; }
.junni-table :is(td, th):nth-child(4) { width: 4.6em; text-align: right; white-space: nowrap; }
.junni-table .is-you { outline: 3px solid #f1a54d; outline-offset: -2px; }
</style>
