<template>
  <!--
    礼とひとこと(docs/design/greeting-design.mdの4-1)。相手の札の右の端の「礼」と、そこから開く言葉の札、返事の行。
    札に重ねて置くので、行も盤の大きさも変わらない。返事が出ているあいだは、同じ場所の行を隠す(対局画面のCSS)。
  -->
  <aside ref="root" class="greeting" :class="`greeting--${place}`" @keydown.esc.stop="closeByKey">
    <p
      v-if="line"
      class="greeting__line"
      :class="`greeting__line--${line.from}`"
      role="status"
      aria-live="polite"
      :data-greeting-line="line.from"
      @click="$emit('dismiss')"
    ><b :key="line.id" :title="`${line.name}${line.text}`"><i v-if="line.speech" :data-greeting-name="line.from">{{ line.name }}</i>{{ line.speech ? "" : line.name }}{{ line.text }}</b></p>
    <button
      ref="chip"
      type="button"
      class="greeting__chip"
      :disabled="mode === 'rest'"
      :aria-label="mode === 'bow' ? GREETING_TEXT.bowLabel : mode === 'talk' ? GREETING_TEXT.talkLabel : GREETING_TEXT.restLabel"
      :title="mode === 'bow' ? GREETING_TEXT.bowLabel : mode === 'talk' ? GREETING_TEXT.talkLabel : GREETING_TEXT.restLabel"
      :aria-expanded="mode === 'talk' ? opened : undefined"
      :data-greeting-chip="mode"
      @click="$emit('press')"
    >{{ GREETING_TEXT.chip }}</button>
    <div v-if="opened" class="greeting__sheet" role="menu" :aria-label="place === 'pair' ? GREETING_TEXT.pairTitle : GREETING_TEXT.title" data-greeting-sheet>
      <p>{{ place === "pair" ? GREETING_TEXT.pairTitle : GREETING_TEXT.title }}</p>
      <button v-for="word in words" :key="word.id" type="button" role="menuitem" :data-greeting-word="word.id" @click="$emit('say', word.id)">
        <small v-if="word.note">{{ word.note }}</small>{{ word.text }}
      </button>
      <!-- 投了と同じ道。いつもの確認が開くことを、小さく添えて先に示す(3章の2)。 -->
      <button type="button" role="menuitem" class="greeting__resign" data-greeting-word="resign" @click="$emit('resign')">
        {{ GREETING_WORDS.resign }}<small>{{ GREETING_TEXT.resignNote }}</small>
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { GREETING_TEXT, GREETING_WORDS } from "../../data/greeting-lines.mjs";

type TalkWord = "praise" | "hard" | "good" | "mate";
const props = defineProps<{
  /** 置く場所。band: 大会の札のいちばん下 / pair: ペア将棋の札のいちばん上 / plain: ふつうのCPU戦の札 */
  place: "band" | "pair" | "plain";
  mode: string;
  words: { id: TalkWord; text: string; note: string }[];
  opened: boolean;
  line: { id: number; from: "you" | "reply"; name: string; text: string; speech: boolean } | null;
}>();
const emit = defineEmits<{ press: []; say: [word: TalkWord]; resign: []; close: []; dismiss: [] }>();

const root = ref<HTMLElement>();
const chip = ref<HTMLButtonElement>();
function closeByKey() {
  if (!props.opened) return;
  emit("close");
  chip.value?.focus();
}
// 札の外を押したら閉じる。押した盤の駒は、そのまま動かせる。
function outside(event: PointerEvent) {
  if (root.value && !event.composedPath().includes(root.value)) emit("close");
}
const release = () => window.removeEventListener("pointerdown", outside, true);
watch(() => props.opened, (now) => {
  release();
  if (now) window.addEventListener("pointerdown", outside, true);
});
onBeforeUnmount(release);
</script>

<style scoped>
.greeting { position: absolute; inset: 0; z-index: 3; margin: 0; pointer-events: none; }
.greeting > * { pointer-events: auto; }
.shogi-game .greeting .greeting__chip { position: absolute; right: 0.5em; display: grid; place-items: center; width: 30px; height: 1.5em; min-height: 0; padding: 0; border: 1px solid var(--amber); border-radius: 4px; color: var(--ivory); background: #2b465b; box-shadow: none; font-size: clamp(13px, 1.1em, 15px); font-weight: 900; line-height: 1; }
/* 始めの礼だけ、橙の面で誘う。対局中は、盤より目立たないように縁だけ。 */
.shogi-game .greeting .greeting__chip[data-greeting-chip="bow"] { color: #172632; background: var(--amber); }
.shogi-game .greeting .greeting__chip:disabled { border-color: rgba(255, 252, 244, 0.28); color: rgba(255, 252, 244, 0.5); background: rgba(43, 70, 91, 0.6); box-shadow: none; }
/* 見た目は小さく、押せる範囲は44px。大会の札では、押しても何も起きない上の行(中継)の側へ多めに広げる。 */
.greeting__chip::after { content: ""; position: absolute; inset: -13px -8px; }
.shogi-game .greeting--band .greeting__chip { bottom: 1px; height: 1.36em; }
.greeting--band .greeting__chip::after { inset: -22px -8px -5px; }
.greeting--pair .greeting__chip, .greeting--plain .greeting__chip { top: 0.35em; }
.shogi-game--stack.shogi-game--narrow .greeting--plain .greeting__chip { top: 0; bottom: 0; margin-block: auto; }

.shogi-game .greeting .greeting__line { position: absolute; left: 0.8em; right: calc(0.5em + 38px); display: flex; align-items: center; min-width: 0; margin: 0; color: var(--ivory); font-size: max(11px, 0.9em); line-height: 1.4; cursor: default; }
.shogi-game .greeting .greeting__line b { display: -webkit-box; flex: 1 1 auto; min-width: 0; overflow: hidden; color: inherit; font-size: 1em; font-weight: 700; -webkit-box-orient: vertical; -webkit-line-clamp: 2; word-break: auto-phrase; animation: greeting-in 0.2s ease-out both; }
.greeting__line i { font-style: normal; }
.shogi-game .greeting .greeting__line--you b { color: var(--amber); }
.greeting--band .greeting__line { bottom: 0.3em; min-height: 1.6em; }
.greeting--pair .greeting__line { top: 0.3em; height: 3.2em; }
.greeting--plain .greeting__line { top: 0; bottom: 0; }

.greeting__sheet { position: absolute; z-index: 30; top: calc(100% + 6px); right: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: min(300px, 100%); padding: 10px; border: 1px solid var(--amber); border-top-width: 3px; border-radius: 4px; background: #172632; box-shadow: 0 8px 20px rgba(7, 18, 26, 0.55); animation: greeting-in 0.14s ease-out both; }
.greeting__sheet p { grid-column: 1 / -1; margin: 0; color: var(--muted); font-size: 13px; }
.shogi-game .greeting .greeting__sheet button { display: flex; flex-wrap: wrap; gap: 0 6px; align-items: baseline; justify-content: center; align-content: center; min-height: 46px; padding: 4px 6px; font-size: 16px; }
.greeting__sheet small { font-size: 12px; font-weight: 700; opacity: 0.85; }
.shogi-game .greeting .greeting__sheet .greeting__resign { border-color: rgba(255, 252, 244, 0.35); background: transparent; }

@keyframes greeting-in { from { opacity: 0; transform: translateY(3px); } }
@media (prefers-reduced-motion: reduce) {
  .shogi-game .greeting .greeting__line b, .greeting__sheet { animation: none; }
}
</style>
