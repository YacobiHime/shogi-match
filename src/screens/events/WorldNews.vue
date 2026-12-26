<template>
  <!--
    棋界ニュース(docs/design/tournament-design.mdの「決めたこと（2026-12-11）」の案A)。竜王戦・名人戦の期を終えた表彰式のあとに1面を開き、
    大会の選択の「記録」の札から読み返す。中身は core/world/world-news.mjs。見出しは0.25秒ずつ上から出し、押すと全部出す。
    閉じるボタンははじめから押せる(読み返せるので待たせない。D:9-1)。
  -->
  <div class="world-news" role="dialog" aria-modal="true" aria-labelledby="world-news-title" data-world-news :data-world-news-event="current.event" @click="revealAll">
    <article class="world-news__sheet" :class="{ 'world-news__sheet--new': fresh }">
      <header class="world-news__mast">
        <strong class="world-news__brand">棋界ニュース</strong>
        <div v-if="list.length > 1" class="world-news__tabs" role="group" aria-label="大会">
          <button
            v-for="item in list"
            :key="item.event"
            type="button"
            :class="['world-news__tab', { 'world-news__tab--on': item.event === current.event }]"
            :aria-pressed="item.event === current.event"
            :data-world-news-tab="item.event"
            @click.stop="pick(item.event)"
          >{{ item.event === "meijin" ? "名人戦" : "竜王戦" }}</button>
        </div>
      </header>
      <h2 id="world-news-title" class="world-news__title">{{ current.title }}</h2>
      <ol v-if="current.items.length" class="world-news__items">
        <li
          v-for="(item, index) in current.items"
          :key="`${current.id}-${index}`"
          :class="['world-news__item', `world-news__item--${item.kind}`, { 'world-news__item--lead': index === 0, 'world-news__item--wait': index >= shown }]"
          :data-news-item="item.kind"
        >
          <strong class="world-news__head">{{ item.head }}</strong>
          <span v-if="item.body" class="world-news__body">{{ item.body }}</span>
        </li>
      </ol>
      <p v-else class="world-news__quiet">この1年、大きな動きはなかった。</p>
      <!-- 棋士人生の目標(案D)。この期に越えた段の判子と、次の段。 -->
      <section v-if="current.goals" :class="['world-news__goals', { 'world-news__goals--wait': shown < current.items.length }]" aria-label="棋士人生の目標" data-news-goals>
        <h3>棋士人生の目標</h3>
        <p v-if="current.goals.crossed.length" class="world-news__stamps">
          <span v-for="tier in current.goals.crossed" :key="tier.id" class="world-news__stamp" :data-news-stamp="tier.id">{{ tier.label }}</span>
          <small>を越えた</small>
        </p>
        <p v-if="current.goals.next" class="world-news__next">{{ current.goals.next }}</p>
      </section>
      <button ref="doneButton" type="button" class="world-news__done" data-world-news-close @click.stop="close">{{ buttonText }}</button>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";

type NewsItem = { kind: string; head: string; body: string };
type News = {
  id: string; event: "ryuo" | "meijin"; no: number; title: string; items: NewsItem[];
  goals: { crossed: { id: string; label: string }[]; next: string } | null; seen: boolean;
};

const props = defineProps({
  /** 読めるニュース(竜王戦・名人戦の、いちばん新しい期のもの)。 */
  news: { type: Array as PropType<News[]>, required: true },
  /** はじめに開く大会。 */
  initial: { type: String as PropType<"ryuo" | "meijin">, default: "ryuo" },
  /** 表彰式のあとに開いた(紙面が飛び込む動き)か、記録の札から読み返すか。 */
  fresh: { type: Boolean, default: false },
  buttonText: { type: String, default: "閉じる" },
});
/** 閉じたとき、読んだ大会(はじめに開いた大会と、切り替えて見た大会)。 */
const emit = defineEmits<{ close: [viewed: ("ryuo" | "meijin")[]] }>();

const list = computed(() => props.news.filter(Boolean));
const event = ref<"ryuo" | "meijin">(props.initial);
const current = computed(() => list.value.find((item) => item.event === event.value) ?? list.value[0]);

/** 見出しを0.25秒ずつ出す。動きを減らす設定なら、はじめから全部。 */
const STEP_MS = 250;
const shown = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;
function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}
function reducedMotion() {
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}
function startReveal() {
  stopTimer();
  const total = current.value?.items.length ?? 0;
  if (reducedMotion()) {
    shown.value = total;
    return;
  }
  shown.value = 0;
  timer = setInterval(() => {
    shown.value += 1;
    if (shown.value >= total) stopTimer();
  }, STEP_MS);
}
/** 紙面を押すと、残りの見出しをすぐ出す。 */
function revealAll() {
  stopTimer();
  shown.value = current.value?.items.length ?? 0;
}
const viewed = new Set<"ryuo" | "meijin">([props.initial]);
function pick(next: "ryuo" | "meijin") {
  if (next === event.value) return;
  event.value = next;
  viewed.add(next);
}
watch(() => current.value?.id, startReveal);

const doneButton = ref<HTMLButtonElement | null>(null);
function close() {
  stopTimer();
  emit("close", [...viewed]);
}
/** 戻る操作で閉じる。 */
function goBack() {
  close();
  return true;
}
defineExpose({ goBack });

function onKeydown(keyEvent: KeyboardEvent) {
  if (keyEvent.defaultPrevented || keyEvent.key !== "Escape") return;
  keyEvent.preventDefault();
  close();
}
onMounted(() => {
  startReveal();
  window.addEventListener("keydown", onKeydown);
  void nextTick(() => doneButton.value?.focus({ preventScroll: true }));
});
onBeforeUnmount(() => {
  stopTimer();
  window.removeEventListener("keydown", onKeydown);
});
</script>

<style>
.shogi-game .world-news {
  position: fixed; inset: 0; z-index: 84; display: grid; place-items: center; box-sizing: border-box;
  padding: max(0.5rem, env(safe-area-inset-top)) 0.5rem max(0.5rem, env(safe-area-inset-bottom));
  background: rgba(15, 28, 38, 0.9);
}
.shogi-game .world-news__sheet {
  display: grid; gap: 0.45rem; width: min(100%, 34rem); max-height: 100%; overflow-y: auto; box-sizing: border-box;
  padding: 0.8rem 1rem 0.9rem; border-radius: 0.3rem; color: #1d1a16; background: #f4efe2;
  background-image: repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.025) 0 1px, transparent 1px 4px);
  box-shadow: 0 0.8rem 2rem rgba(0, 0, 0, 0.5); font-family: "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif;
}
.shogi-game .world-news__sheet--new { animation: world-news-in 420ms cubic-bezier(0.2, 1.1, 0.4, 1); }
.shogi-game .world-news__mast {
  display: flex; align-items: center; gap: 0.5rem; padding-bottom: 0.3rem; border-bottom: 0.2rem double #1d1a16;
}
.shogi-game .world-news__brand { font-size: 1.2rem; font-weight: 900; letter-spacing: 0.15em; }
.shogi-game .world-news__tabs { display: flex; gap: 0.25rem; margin-left: auto; }
.shogi-game .world-news__tab {
  min-width: 44px; min-height: 36px; padding: 0 0.6rem; border: 0.08rem solid #1d1a16; border-radius: 0.2rem;
  color: #1d1a16; background: transparent; font: inherit; font-family: system-ui, sans-serif; font-size: 0.8rem; font-weight: 800; cursor: pointer;
}
.shogi-game .world-news__tab--on { color: #fffcf4; background: #1d303f; }
.shogi-game .world-news__title { margin: 0; font-size: 0.88rem; font-weight: 800; color: #4a443b; }
.shogi-game .world-news__items { display: grid; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
.shogi-game .world-news__item {
  display: grid; gap: 0.1rem; padding-bottom: 0.35rem; border-bottom: 0.06rem solid rgba(29, 26, 22, 0.35);
  transition: opacity 220ms ease, transform 220ms ease;
}
.shogi-game .world-news__item--wait { opacity: 0; transform: translateY(0.4rem); }
.shogi-game .world-news__head { font-size: 1.02rem; font-weight: 900; line-height: 1.35; }
.shogi-game .world-news__item--lead .world-news__head { font-size: clamp(1.25rem, 5.6vw, 1.7rem); line-height: 1.25; }
.shogi-game .world-news__item--rival .world-news__head { padding-left: 0.45rem; border-left: 0.3rem solid #6b4fb3; }
.shogi-game .world-news__item--foe .world-news__head { padding-left: 0.45rem; border-left: 0.3rem solid #a8452f; }
.shogi-game .world-news__item--title .world-news__head { color: #b3261e; }
.shogi-game .world-news__body { font-size: 0.84rem; line-height: 1.6; }
.shogi-game .world-news__quiet { margin: 0; font-size: 0.9rem; }
.shogi-game .world-news__goals {
  display: grid; gap: 0.2rem; padding: 0.4rem 0.55rem; border: 0.08rem solid #1d1a16;
  transition: opacity 220ms ease;
}
.shogi-game .world-news__goals--wait { opacity: 0; }
.shogi-game .world-news__goals h3 { margin: 0; font-size: 0.78rem; font-weight: 900; letter-spacing: 0.1em; }
.shogi-game .world-news__stamps { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; margin: 0; }
.shogi-game .world-news__stamp {
  display: inline-grid; place-items: center; min-width: 3rem; padding: 0.15rem 0.45rem; border: 0.15rem solid #b3261e; border-radius: 0.35rem;
  color: #b3261e; font-weight: 900; transform: rotate(-6deg); animation: world-news-stamp 360ms cubic-bezier(0.2, 1.4, 0.4, 1) both;
}
.shogi-game .world-news__goals--wait .world-news__stamp { animation: none; }
.shogi-game .world-news__stamps small { font-size: 0.8rem; font-weight: 800; }
.shogi-game .world-news__next { margin: 0; font-size: 0.86rem; font-weight: 800; }
.shogi-game .world-news__done {
  min-height: 44px; margin-top: 0.15rem; border: 0; border-radius: 999px; color: #fffcf4; background: #1d303f;
  font: inherit; font-family: system-ui, sans-serif; font-weight: 900; cursor: pointer;
}
@keyframes world-news-in { from { transform: translateY(1.5rem) scale(0.94); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes world-news-stamp { from { transform: rotate(-6deg) scale(2); opacity: 0; } to { transform: rotate(-6deg) scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .shogi-game .world-news__sheet--new, .shogi-game .world-news__stamp { animation: none; }
  .shogi-game .world-news__item, .shogi-game .world-news__goals { transition: none; }
}
</style>
