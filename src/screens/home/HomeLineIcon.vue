<template>
  <!-- ホームのあたたかい色・青の線のアイコン(docs/design/home-roadmap-design.mdの9-19)。形のないものはドット絵のHomeIconを出す。 -->
  <HomeIcon v-if="!line || !SHAPES[name]" :name="name" />
  <!-- eslint-disable-next-line vue/no-v-html (決まった文字列だけ) -->
  <svg v-else class="home-icon home-icon--line" viewBox="0 0 24 24" aria-hidden="true" v-html="SHAPES[name]"></svg>
</template>

<script setup lang="ts">
import HomeIcon from "./HomeIcon.vue";

defineProps<{ name: string; line?: boolean }>();

/** class="f"は薄い塗り、"s"は濃い塗り。 */
const SHAPES: Record<string, string> = {
  tournament: '<path class="f" d="M7 4h10v6a5 5 0 0 1-10 0z"/><path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.4 5M17 6h3c0 3-1 5-3.4 5M12 15v4M8 20h8"/>',
  weekly: '<path class="f" d="M8 6.500h8c3.500 3 3.500 7 0 10H8c-3.500-3-3.500-7 0-10z"/><path d="M9 4h6v2.500H9zM8 6.500h8c3.500 3 3.500 7 0 10H8c-3.500-3-3.500-7 0-10zM9 16.500h6V18H9zM6 9.500h12M6 13.500h12M12 18v4M12 2v2"/>',
  story: '<path class="f" d="M12 7c2-2 5-2 8-1.500v12c-3-.5-6-.5-8 1.500z"/><path d="M12 7C10 5 7 5 4 5.500v12c3-.5 6-.5 8 1.500 2-2 5-2 8-1.500v-12C17 5 14 5 12 7zM12 7v12"/>',
  match: '<path class="f" d="M5 5h14v14H5z"/><path d="M4 4h16v16H4zM9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>',
  endgame: '<path class="f" d="m12 3 5.5 3L20 21H4L6.5 6z"/><path d="m12 3 5.500 3L20 21H4L6.500 6zM9 10h6M9.500 13.500h5M9 17h6M12 10v7"/>',
  "pro-year": '<path class="f" d="M4 9h16v11H4z"/><path d="M4 5h16v15H4zM4 9.500h16M8 3v4M16 3v4M8 13h2M14 13h2M8 16.500h2"/>',
  road: '<path class="f" d="M4 16h5v-4h5V8h6v12H4z"/><path d="M4 20v-4h5v-4h5V8h6M4 20h16M20 8V3M20 3h-4.500v3H20"/>',
  disciple: '<path class="f" d="M12 19 3 10a13 13 0 0 1 18 0z"/><path d="M12 19 3 10a13 13 0 0 1 18 0zM12 19 8.300 7M12 19l3.700-12"/><circle class="s" cx="12" cy="19" r="1.600"/>',
  tutorial: '<path class="f" d="m12 5 9 4-9 4-9-4z"/><path d="m12 5 9 4-9 4-9-4zM7 11v5c3 2.500 7 2.500 10 0v-5M21 9v6"/>',
  problems: '<path class="f" d="m12 3 5.500 3L20 21H4L6.500 6z"/><path d="m12 3 5.500 3L20 21H4L6.500 6zM10 11c0-2.500 4-2.500 4 0 0 1.500-2 1.700-2 3.200"/><circle class="s" cx="12" cy="17.300" r="1.100"/>',
  brain: '<path class="f" d="M8 7h8c3 3 3 7 0 10H8c-3-3-3-7 0-10z"/><path d="M8 7h8c3 3 3 7 0 10H8c-3-3-3-7 0-10zM9 4h6v3H9zM9 17h6v3H9zM6 12h12M12 2v2"/>',
  dex: '<path class="f" d="M5 4h11v13H5z"/><path d="M17 10V4H6.500A2.500 2.500 0 0 0 4 6.500v11A2.500 2.500 0 0 0 6.500 20H11M4 17.500A2.500 2.500 0 0 1 6.500 15H11M8 8h5"/><circle cx="16.500" cy="16" r="3.300"/><path d="m19 18.500 2.500 2.500"/>',
  research: '<path class="f" d="m7 15-2 4c-.5 1 0 2 1 2h12c1 0 1.500-1 1-2l-2-4z"/><path d="M10 3v6L5 19c-.5 1 0 2 1 2h12c1 0 1.500-1 1-2L14 9V3M8.500 3h7M7.200 15h9.600"/>',
  note: '<path class="f" d="M7 4h12v16H7z"/><path d="M6 4h13v16H6zM9.500 4v16M4 8h3M4 12h3M4 16h3M12.500 9h3.500M12.500 13h3.500"/>',
  goals: '<path class="f" d="M6 5c4-2 8 2 12 0v9c-4 2-8-2-12 0z"/><path d="M6 21V5c4-2 8 2 12 0v9c-4 2-8-2-12 0"/>',
  award: '<path class="f" d="M4 5h16v11H4z"/><path d="M12 17H4V5h16v12h-1M8 9h8M8 12.500h4"/><circle cx="15.500" cy="15" r="2.300"/><path d="M14 17v4l1.500-1 1.500 1v-4"/>',
  news: '<path class="f" d="M4 5h12v14H4z"/><path d="M16 5H4v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9h-4zM16 5v12a2 2 0 0 0 2 2M7 9h6v3H7zM7 15.500h6"/>',
  dress: '<path class="f" d="M12 3a9 9 0 0 0 0 18c2 0 2.200-1.500 1.500-2.700-.8-1.400 0-3.300 2-3.300H18a3 3 0 0 0 3-3c0-5-4-9-9-9z"/><path d="M12 3a9 9 0 0 0 0 18c2 0 2.200-1.500 1.500-2.700-.8-1.400 0-3.300 2-3.300H18a3 3 0 0 0 3-3c0-5-4-9-9-9z"/><circle class="s" cx="7.500" cy="12" r="1.300"/><circle class="s" cx="10" cy="7.500" r="1.300"/><circle class="s" cx="15" cy="7.500" r="1.300"/>',
  view: '<path class="f" d="M2.500 12C7 5 17 5 21.500 12 17 19 7 19 2.500 12z"/><path d="M2.500 12C7 5 17 5 21.500 12 17 19 7 19 2.500 12z"/><circle class="s" cx="12" cy="12" r="2.800"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  home: '<path class="f" d="m4 11 8-7 8 7v9H4z"/><path d="m3 11.500 9-8 9 8M5.500 10v10h13V10M10 20v-6h4v6"/>',
  day: '<path class="f" d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 0-4 0-7 2-9.500z"/><path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 0-4 0-7 2-9.500z"/>',
};
</script>
