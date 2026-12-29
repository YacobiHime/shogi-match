<template>
  <div class="shogi-dex shogi-dex--catalog" role="dialog" aria-modal="true" aria-labelledby="shogi-dex-title">
    <header class="shogi-dex__header">
      <button type="button" class="shogi-dex__back" @click="emit('close')">
        <span aria-hidden="true">←</span> {{ backLabel }}
      </button>
      <h1 id="shogi-dex-title">定跡図鑑</h1>
      <!-- 自作の定跡(docs/design/custom-opening-design.md)。自分の駒だけで指せる定跡は、その続きを作れる。 -->
      <button type="button" class="shogi-dex__make" data-dex-make @click="makeOpening">
        {{ developable ? "この定跡を発展させる" : "定跡を作る" }}
      </button>
    </header>

    <div class="shogi-dex__modes" role="tablist" aria-label="定跡の種類">
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'strategy'"
        :class="{ 'shogi-dex__mode--active': tab === 'strategy' }"
        @click="switchTab('strategy')"
      >
        <span class="shogi-dex__mode-icon" aria-hidden="true">攻</span>
        <span class="shogi-dex__mode-label">戦法</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'castle'"
        :class="{ 'shogi-dex__mode--active': tab === 'castle' }"
        @click="switchTab('castle')"
      >
        <span class="shogi-dex__mode-icon" aria-hidden="true">守</span>
        <span class="shogi-dex__mode-label">囲い</span>
      </button>
    </div>

    <!-- 迷ったら、戦法占い。結果から、その作戦で指す・完成形から指す・図鑑で見るを選べる。 -->
    <button type="button" class="shogi-dex__fortune-open" data-fortune-open @click="fortuneOpen = true">
      <span>迷ったら、やこび姫に占ってもらう</span>
      <small>3つの質問で、あなたに合う戦法が分かるよ</small>
    </button>

    <!-- 小さい画面では定跡一覧をハンバーガーメニューにまとめる。 -->
    <button
      v-if="isNarrow"
      type="button"
      class="shogi-dex__list-toggle"
      :aria-expanded="listOpen"
      aria-controls="shogi-dex-list"
      @click="listOpen = !listOpen"
    >
      <span aria-hidden="true">☰</span>
      <span>定跡一覧</span>
      <small v-if="selectedDefinition">現在：{{ selectedDefinition.label }}</small>
    </button>

    <div class="shogi-dex__body">
      <nav
        id="shogi-dex-list"
        class="shogi-dex__list"
        :class="{ 'shogi-dex__list--open': listOpen }"
        aria-label="定跡一覧"
      >
        <button
          v-if="isNarrow"
          type="button"
          class="shogi-dex__list-close"
          @click="listOpen = false"
        >✕ 閉じる</button>
        <section v-for="group in groups" :key="group.id" class="shogi-dex__group">
          <h2>{{ group.label }}</h2>
          <ul>
            <li v-for="item in group.items" :key="item.id">
              <button
                type="button"
                :class="{ 'shogi-dex__item--active': item.id === selectedId }"
                @click="selectItem(item.id)"
              >
                <span>{{ item.label }}</span>
                <small v-if="item.sideTag" class="shogi-dex__side-tag">{{ item.sideTag }}</small>
                <small
                  v-if="item.collected"
                  class="shogi-dex__got"
                  :aria-label="`対局で${item.collected}回組んだ`"
                  :title="`対局で${item.collected}回組んだ`"
                >★{{ item.collected > 1 ? item.collected : "" }}</small>
              </button>
            </li>
          </ul>
        </section>
      </nav>

      <section v-if="selectedDefinition" class="shogi-dex__detail">
        <div class="shogi-dex__main">
          <div class="shogi-dex__detail-head">
            <h2>{{ selectedDefinition.label }}</h2>
            <span v-if="flipped" class="shogi-dex__side-note">後手から見た盤面</span>
            <button
              type="button"
              class="shogi-dex__flip"
              :aria-pressed="flipped"
              @click="flipped = !flipped"
            ><span aria-hidden="true">⇅</span> 盤を反転</button>
          </div>
          <div class="shogi-dex__stage">
            <!-- 小さい画面では盤の横の矢印だけで前後できる。 -->
            <button
              v-if="isNarrow"
              type="button"
              class="shogi-dex__stage-nav"
              aria-label="前の局面へ戻る"
              :disabled="stepIndex === 0"
              @click="stepIndex -= 1"
            >◀</button>
            <div class="shogi-dex__board" :class="{ 'shogi-dex__board--done': stepIndex >= steps.length - 1 }">
              <ShogiMatchBoard
                :sfen="currentStep.sfen"
                :last-move="currentStep.lastMove"
                :allow-move="false"
                :enable-drag-and-drop="false"
                :flip="flipped"
                :mobile="isNarrow"
                :layout="isNarrow ? 'portrait' : 'standard'"
                :asset-base-url="assetBaseUrl"
              />
            </div>
            <button
              v-if="isNarrow"
              type="button"
              class="shogi-dex__stage-nav"
              aria-label="次の局面へ進む"
              :disabled="stepIndex >= steps.length - 1"
              @click="stepIndex += 1"
            >▶</button>
          </div>
          <div v-if="isNarrow" class="shogi-dex__stage-count" aria-live="polite">
            {{ stepIndex }}/{{ steps.length - 1 }}手目
          </div>
          <div v-if="!isNarrow" class="shogi-dex__controls">
            <button type="button" :disabled="stepIndex === 0" @click="stepIndex = 0">最初へ</button>
            <button type="button" :disabled="stepIndex === 0" @click="stepIndex -= 1">◀ 戻る</button>
            <span class="shogi-dex__step-count">{{ stepIndex }}/{{ steps.length - 1 }}手目</span>
            <button type="button" :disabled="stepIndex >= steps.length - 1" @click="stepIndex += 1">進む ▶</button>
            <button type="button" :disabled="stepIndex >= steps.length - 1" @click="stepIndex = steps.length - 1">完成形へ</button>
          </div>
          <ol v-if="!isNarrow" class="shogi-dex__moves" ref="moveListEl">
            <li v-for="(step, index) in steps" :key="index">
              <button
                type="button"
                :class="{ 'shogi-dex__move--current': stepIndex === index }"
                :aria-current="stepIndex === index ? 'step' : undefined"
                @click="stepIndex = index"
              >
                <span v-if="index === 0">初期局面</span>
                <template v-else>
                  <span>{{ index }}</span><span>{{ step.label }}</span>
                  <small v-if="step.routine" class="shogi-dex__move-routine">{{ step.routine }}</small>
                </template>
              </button>
            </li>
          </ol>
        </div>

        <div class="shogi-dex__explanation-col">
          <div v-if="explanation" class="shogi-dex__explanation">
            <div class="shogi-dex__speech">
              <img
                class="shogi-dex__chara"
                :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`"
                alt=""
                aria-hidden="true"
              >
              <p>{{ explanation.overview }}</p>
            </div>
            <dl>
              <div v-for="row in explanationRows" :key="row.label">
                <dt>{{ row.label }}</dt>
                <dd>{{ row.text }}</dd>
              </div>
            </dl>
          </div>
          <p v-else class="shogi-dex__no-explanation">
            <img
              class="shogi-dex__chara"
              :src="`${assetBaseUrl}/characters/yakobihime-mini.webp?v=4`"
              alt=""
              aria-hidden="true"
            >
            この定跡の解説はまだ用意できてないんだ……ごめんね！手順と盤面は見られるよ！
          </p>
        </div>
      </section>
    </div>

    <div
      v-if="fortuneOpen"
      class="shogi-dex__fortune"
      role="dialog"
      aria-modal="true"
      aria-label="戦法占い"
      @click.self="fortuneOpen = false"
    >
      <div class="shogi-dex__fortune-panel">
        <header>
          <h2>戦法占い</h2>
          <button type="button" class="shogi-dex__fortune-close" aria-label="閉じる" @click="fortuneOpen = false">×</button>
        </header>
        <div class="shogi-dex__fortune-body">
          <OpeningFortune
            :asset-base-url="assetBaseUrl"
            :actions="canPlay ? ['play', 'practice', 'dex'] : ['dex']"
            @action="onFortuneAction"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import OpeningFortune, { type FortuneAction } from "./OpeningFortune.vue";
import { openingPlanById } from "../../core/opening/opening-catalog.mjs";
import { STANDARD_SFEN } from "../../board/game-state";
import {
  OPENING_CASTLES,
  OPENING_CASTLE_GROUPS,
  OPENING_GUIDE_ROUTINES,
  OPENING_STRATEGIES,
} from "../../core/opening/opening-guide.mjs";
import { developableBases } from "../../core/opening/my-openings.mjs";
import { openingExplanation } from "../../core/opening/opening-explanations.mjs";
import { formatHintMove } from "../../core/coach/match-assists.mjs";
import { buildOpeningDexSteps } from "../../core/dex/opening-dex-replay.mjs";
import { loadCollection } from "../../core/progress/collection.mjs";

const props = defineProps({
  assetBaseUrl: { type: String, default: "." },
  // 教室から開くときに最初に表示する戦法・囲い。囲いのIDなら囲いのタブで開く。
  initialId: { type: String, default: "" },
  // 教室から重ねて開いたときは教室へ戻るため、「戻る」とだけ表示する。
  backLabel: { type: String, default: "戻る" },
  // 対局中に開いたときは、占いの結果から新しい対局を始めない(指している対局が消えるため)。
  canPlay: { type: Boolean, default: true },
});
const emit = defineEmits<{
  close: [];
  // 戦法占いの結果から、その作戦で対局する(practiceは完成形から指す学習対局)。
  "play-plan": [planId: string, practice: boolean];
  // 定跡を作る画面を開く。baseは発展させるもとの定跡(なければ新しく作る)。
  "make-opening": [base: { kind: "strategy" | "castle"; id: string } | null];
}>();

type DexDefinition = { id: string; label: string; blackMoves?: string[]; availability?: { colors?: string[] } };
type DexStep = { sfen: string; label: string; lastMove: string; routine: string | null };

const STRATEGY_GROUP_LABELS = [
  { id: "ibisha", label: "居飛車/基本戦法" },
  { id: "aigakari", label: "対居飛車／相掛かり" },
  { id: "yokofudori", label: "対居飛車／横歩取り" },
  { id: "yagura", label: "対居飛車／矢倉" },
  { id: "kakugawari", label: "対居飛車／角換わり" },
  { id: "gangi", label: "対居飛車／雁木" },
  { id: "anti-ranging", label: "対振り飛車／居飛車側" },
  { id: "shiken", label: "四間飛車" },
  { id: "sangen", label: "三間飛車" },
  { id: "nakabisha", label: "中飛車" },
  { id: "mukai", label: "向かい飛車" },
  { id: "special", label: "奇襲・特殊戦法" },
];

const initialIsCastle = OPENING_CASTLES.some((item: any) => item.id === props.initialId);
const initialIsStrategy = OPENING_STRATEGIES.some((item: any) => item.id === props.initialId);
const tab = ref<"strategy" | "castle">(initialIsCastle ? "castle" : "strategy");
const selectedId = ref(initialIsCastle || initialIsStrategy ? props.initialId : "ibisha");
const stepIndex = ref(0);
const listOpen = ref(false);
const moveListEl = ref<HTMLElement | null>(null);

// 狭い画面では縦長レイアウトの盤に切り替え、駒を見やすくする。
const narrowMediaQuery = typeof window !== "undefined" && window.matchMedia
  ? window.matchMedia("(max-width: 56rem)")
  : null;
const isNarrow = ref(Boolean(narrowMediaQuery?.matches));
function onNarrowChange(event: MediaQueryListEvent) {
  isNarrow.value = event.matches;
  if (!event.matches) listOpen.value = false;
}
onMounted(() => narrowMediaQuery?.addEventListener("change", onNarrowChange));
onBeforeUnmount(() => narrowMediaQuery?.removeEventListener("change", onNarrowChange));

// 自作の定跡は図鑑に並べない(作る画面と作戦カードで扱う)。
const definitions = computed<DexDefinition[]>(() => (
  (tab.value === "strategy" ? OPENING_STRATEGIES : OPENING_CASTLES).filter((item: any) => !item.custom)
));
const developableIds = computed(() => new Set(developableBases().map(({ kind, id }) => `${kind}:${id}`)));
const developable = computed(() => developableIds.value.has(`${tab.value}:${selectedId.value}`));
function makeOpening() {
  emit("make-opening", developable.value ? { kind: tab.value === "castle" ? "castle" : "strategy", id: selectedId.value } : null);
}
const groups = computed(() => {
  const items = definitions.value;
  if (tab.value === "strategy") {
    return STRATEGY_GROUP_LABELS.map((group) => ({
      id: group.id,
      label: group.label,
      items: items.filter((item: any) => item.family === group.id).map(toListItem),
    })).filter((group) => group.items.length);
  }
  return OPENING_CASTLE_GROUPS.map((group: any) => ({
    id: group.id,
    label: group.label.split("／").pop() ?? group.label,
    items: items.filter((item: any) => item.menuGroup === group.id).map(toListItem),
  })).filter((group) => group.items.length)
    // 分類のない定跡も一覧に残す。
    .concat({
      id: "uncategorized",
      label: "その他",
      items: items.filter((item: any) => !item.menuGroup).map(toListItem),
    })
    .filter((group) => group.items.length);
});
function toListItem(item: any) {
  const colors = item.availability?.colors;
  const sideTag = Array.isArray(colors) && colors.length === 1
    ? (colors[0] === "white" ? "後手" : "先手")
    : "";
  return { id: item.id, label: item.label, sideTag, collected: collection.formations[item.label]?.count ?? 0 };
}
// 対局で組んだことのある戦法・囲いには★を付ける(core/progress/collection.mjsのコレクション)。
const collection = loadCollection((() => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
})());
const selectedDefinition = computed(() => (
  definitions.value.find((item) => item.id === selectedId.value) ?? null
));
const isWhiteSide = computed(() => {
  const colors = (selectedDefinition.value as any)?.availability?.colors;
  return Array.isArray(colors) && colors.length === 1 && colors[0] === "white";
});
// 後手専用の戦法は後手から見た盤面で開き、どの定跡も利用者が反転できる。
const flipped = ref(false);
watch(selectedDefinition, () => { flipped.value = isWhiteSide.value; }, { immediate: true });
const currentStep = computed(() => (
  steps.value[Math.min(stepIndex.value, steps.value.length - 1)] ?? { sfen: STANDARD_SFEN, label: "", lastMove: "", routine: null }
));
const explanation = computed(() => openingExplanation(selectedId.value));
// 戦法と囲いで解説の項目を切り替える。囲いは「弱点／発展形／相性の良い戦法」の3項目。
const explanationRows = computed(() => {
  const entry = explanation.value as any;
  if (!entry) return [];
  if (tab.value === "castle") {
    return [
      { label: "弱点", text: entry.weakness },
      { label: "発展形", text: entry.development },
      { label: "相性の良い戦法", text: entry.compatibleStrategies },
    ].filter((row) => row.text);
  }
  return [
    { label: "目的", text: entry.aim },
    { label: "相性の良い囲い", text: entry.castles },
    { label: "コツ", text: entry.tip },
    { label: "注意点", text: entry.caution },
  ].filter((row) => row.text);
});

function switchTab(next: "strategy" | "castle") {
  if (tab.value === next) return;
  tab.value = next;
  const first = tab.value === "strategy" ? OPENING_STRATEGIES[0] : OPENING_CASTLES[0];
  selectedId.value = (first as any)?.id ?? "";
}
function selectItem(id: string) {
  selectedId.value = id;
  // 一覧から選んだらメニューを閉じる。
  listOpen.value = false;
}

// ===== 戦法占い =====
const fortuneOpen = ref(false);
function onFortuneAction(kind: FortuneAction, planId: string) {
  fortuneOpen.value = false;
  if (kind !== "dex") {
    emit("play-plan", planId, kind === "practice");
    return;
  }
  // 図鑑で見る: 矢倉のカードは矢倉戦法の項目、ほかは戦法の項目を開く。
  const plan = openingPlanById(planId);
  const id = [plan?.explanation, plan?.strategyId].find((candidate) => (
    candidate && OPENING_STRATEGIES.some((item: any) => item.id === candidate)
  ));
  if (!id) return;
  tab.value = "strategy";
  selectItem(id);
  stepIndex.value = 0;
}
function onFortuneKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && fortuneOpen.value) {
    event.stopPropagation();
    fortuneOpen.value = false;
  }
}
onMounted(() => window.addEventListener("keydown", onFortuneKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onFortuneKeydown));

// 定跡の手順を平手の初期局面から再生する。後手専用の戦法は左右を反転し、
// 「@角換わり」のような定型手順は、相手の応手を含む代表進行を1手ずつ展開する。
const steps = computed<DexStep[]>(() => buildOpeningDexSteps(
  selectedDefinition.value,
  {
    whiteSide: isWhiteSide.value,
    initialSfen: STANDARD_SFEN,
    routines: OPENING_GUIDE_ROUTINES as any,
    formatLabel: (usi: string, beforeSfen: string) => formatHintMove(usi, beforeSfen),
  },
));

// 定跡を選んだ直後は完成形を表示する。
watch(selectedId, () => { stepIndex.value = steps.value.length - 1; });
watch(steps, () => { stepIndex.value = steps.value.length - 1; }, { immediate: true });
watch(stepIndex, async () => {
  await nextTick();
  moveListEl.value?.querySelector(".shogi-dex__move--current")
    ?.scrollIntoView({ block: "nearest" });
});
</script>

<style>
.shogi-game .shogi-dex {
  /* 解説の文字は画面幅に合わせて、スマホで約14px、PCで16〜20pxに変える。 */
  --dex-text: clamp(0.9rem, 0.55rem + 0.6vw, 1.25rem);
  position: absolute;
  inset: 0;
  z-index: 6;
  display: flex;
  flex-direction: column;
  background: #1d303f;
  color: var(--ink, #fffcf4);
  font-family: "Courier New", "Hiragino Kaku Gothic ProN", "Yu Gothic", monospace;
}
/*
 * 教室・問題集・図鑑・大会・やこびノートの共通の枠。
 * 開いたときは約0.2秒で下から浮かび上がらせ、何が開いたかを目で追えるようにする（動きを減らす設定では止める）。
 */
.shogi-game .shogi-dex,
.shogi-game .shogi-home {
  animation: shogi-screen-enter 180ms ease-out both;
}
@keyframes shogi-screen-enter {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .shogi-game .shogi-dex,
  .shogi-game .shogi-home {
    animation: none;
  }
}
/* 見出しの帯は本文より一段暗くし、どの画面でも同じ高さ・同じ位置に戻るボタンと題名を置く。 */
.shogi-game .shogi-dex__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1rem;
  padding: 0.6rem 1rem;
  border-bottom: 2px solid rgba(241, 165, 76, 0.45);
  background: #172632;
}
.shogi-game .shogi-dex__make {
  margin-left: auto;
  min-height: 40px;
  padding: 0.3rem 0.8rem;
  border-radius: 999px;
  border: 1px solid rgba(241, 165, 76, 0.7);
  background: transparent;
  color: #f8e3c0;
  font: inherit;
  font-size: 0.9rem;
  white-space: nowrap;
}
.shogi-game .shogi-dex__header h1 {
  margin: 0;
  font-size: 1.3rem;
  letter-spacing: 0.12em;
}
/* 戻るボタンは、大会の選択画面（shogi-homeの見た目）でも同じ形にする。 */
.shogi-game .shogi-dex .shogi-dex__back,
.shogi-game .shogi-home .shogi-dex__back {
  min-height: 2.75rem;
  padding: 0.4rem 1.1rem 0.4rem 0.9rem;
  border: 2px solid rgba(255, 252, 244, 0.55);
  border-radius: 999px;
  color: #fffcf4;
  background: rgba(255, 252, 244, 0.08);
  box-shadow: 0 3px 0 rgba(10, 25, 35, 0.75);
  font: 700 1rem/1.2 inherit;
  font-family: inherit;
  cursor: pointer;
}
/*
 * 背の低い画面(スマホの横向き)では、見出しを細くして中身の高さを空ける。
 * 図鑑・教室・問題集・やこびノート・大会の見出しはこの形を共通で使う。
 */
@media (max-height: 500px) {
  .shogi-game .shogi-dex__header {
    flex-wrap: nowrap;
    gap: 0.6rem;
    padding: 0.3rem 0.8rem;
  }
  .shogi-game .shogi-dex__header h1 {
    overflow: hidden;
    font-size: 1.05rem;
    letter-spacing: 0.06em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .shogi-game .shogi-dex .shogi-dex__back,
  .shogi-game .shogi-home .shogi-dex__back {
    min-height: 2.75rem;
    padding: 0.2rem 0.8rem;
    font-size: 0.9rem;
  }
}
.shogi-game .shogi-dex__modes {
  display: flex;
  gap: 0.6rem;
  padding: 0.6rem 1rem 0;
}
.shogi-game .shogi-dex .shogi-dex__modes button {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  max-width: 14rem;
  min-height: 2.9rem;
  padding: 0.4rem 0.9rem;
  border: 1px solid rgba(255, 252, 244, 0.5);
  border-radius: 0.6rem;
  color: #fffcf4;
  background: rgba(255, 252, 244, 0.06);
  font-family: inherit;
  cursor: pointer;
}
.shogi-game .shogi-dex .shogi-dex__modes button:hover {
  background: rgba(255, 252, 244, 0.14);
}
.shogi-game .shogi-dex .shogi-dex__modes button.shogi-dex__mode--active {
  color: #172632;
  background: #f1a54c;
  border-color: #f1a54c;
}
.shogi-dex__mode-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 1.9rem;
  height: 1.9rem;
  border: 1px solid currentcolor;
  border-radius: 50%;
  font-size: 0.95rem;
  font-weight: 700;
}
.shogi-dex__mode-label {
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.15em;
}
.shogi-game .shogi-dex__body {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  flex: 1;
  min-height: 0;
  /* 盤面内部の巨大なz-index要素が一覧オーバーレイの上に出ないよう、
     独自のstacking contextに閉じ込める。 */
  position: relative;
  z-index: 0;
}
.shogi-game .shogi-dex__list {
  overflow-y: auto;
  padding: 0.5rem 0.4rem 1rem;
  border-right: 1px solid rgba(255, 252, 244, 0.25);
}
.shogi-game .shogi-dex .shogi-dex__list-toggle {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0.55rem 0.6rem 0;
  min-height: 2.75rem;
  padding: 0.3rem 0.8rem;
  border: 1px solid rgba(255, 252, 244, 0.5);
  border-radius: 0.5rem;
  color: #fffcf4;
  background: rgba(255, 252, 244, 0.08);
  font: 700 0.9rem/1.2 inherit;
  font-family: inherit;
  cursor: pointer;
}
.shogi-game .shogi-dex__list-toggle small {
  margin-left: auto;
  overflow: hidden;
  color: #f1a54c;
  font-size: 0.72rem;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.shogi-game .shogi-dex .shogi-dex__list-close {
  min-height: 2.75rem;
  margin: 0.5rem 0.4rem 0.2rem;
  padding: 0.25rem 0.8rem;
  border: 1px solid rgba(255, 252, 244, 0.5);
  border-radius: 999px;
  color: #fffcf4;
  background: transparent;
  font: 700 0.8rem/1.2 inherit;
  font-family: inherit;
  cursor: pointer;
}
.shogi-game .shogi-dex__group h2 {
  margin: 0.6rem 0.3rem 0.25rem;
  font-size: 0.72rem;
  color: #f1a54c;
  letter-spacing: 0.08em;
}
.shogi-dex__group ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.shogi-dex__group li {
  margin: 0;
}
.shogi-game .shogi-dex .shogi-dex__group button {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.25rem 0.55rem;
  border: 0;
  border-radius: 0.35rem;
  color: inherit;
  background: transparent;
  font: 500 0.82rem/1.35 inherit;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}
.shogi-game .shogi-dex .shogi-dex__group button:hover {
  background: rgba(255, 252, 244, 0.12);
}
.shogi-game .shogi-dex .shogi-dex__item--active,
.shogi-game .shogi-dex .shogi-dex__item--active:hover {
  color: #172632;
  background: #fffcf4;
}
.shogi-game .shogi-dex__side-tag {
  flex: none;
  padding: 0 0.3rem;
  border: 1px solid #f1a54c;
  border-radius: 0.3rem;
  color: #f1a54c;
  font-size: 0.62rem;
  line-height: 1.3;
}
/* 対局で組んだことのある戦法・囲いの★。2回目からは回数を添える。 */
.shogi-game .shogi-dex__got {
  flex: none;
  margin-left: auto;
  color: #f1a54c;
  font-size: 0.72rem;
  font-weight: 800;
  text-shadow: 0 1px 0 rgba(23, 38, 50, 0.6);
}
.shogi-game .shogi-dex__detail {
  display: flex;
  align-items: stretch;
  gap: 0.7rem;
  min-width: 0;
  padding: 0.6rem 1rem 1rem;
  overflow-y: auto;
}
/* 左列：盤と操作系。右列：解説。盤は残った高さいっぱいに広がる。 */
/* 左列のbasisを0にし、盤の幅が解説列を押し潰さないようにする。 */
.shogi-game .shogi-dex__main {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
}
.shogi-game .shogi-dex__explanation-col {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  flex: 0 1 clamp(16rem, 30vw, 34rem);
  min-width: min(15rem, 40vw);
  overflow-y: auto;
}
.shogi-dex__detail-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.6rem;
  flex: none;
}
.shogi-game .shogi-dex__detail-head h2 {
  margin: 0;
  font-size: calc(var(--dex-text) * 1.3);
}
.shogi-game .shogi-dex__side-note {
  color: #f1a54c;
  font-size: 0.72rem;
}
.shogi-game .shogi-dex .shogi-dex__flip {
  align-self: center;
  margin-left: auto;
  min-height: 2.75rem;
  padding: 0.25rem 0.75rem;
  border: 1px solid rgba(255, 252, 244, 0.5);
  border-radius: 999px;
  color: #fffcf4;
  background: transparent;
  font: 700 0.8rem/1.2 inherit;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.shogi-game .shogi-dex .shogi-dex__flip[aria-pressed="true"] {
  color: #172632;
  background: #f1a54c;
  border-color: #f1a54c;
}
.shogi-game .shogi-dex__stage {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  flex: 1 1 0;
  min-height: 11rem;
  width: 100%;
}
.shogi-game .shogi-dex__stage-nav {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 3rem;
  height: 4.5rem;
  border: 1px solid rgba(255, 252, 244, 0.5);
  border-radius: 0.5rem;
  color: #fffcf4;
  background: rgba(255, 252, 244, 0.08);
  font: 700 1.1rem/1 inherit;
  font-family: inherit;
  cursor: pointer;
}
.shogi-game .shogi-dex__stage-nav:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.shogi-game .shogi-dex__board {
  height: 100%;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  /* 標準レイアウトの盤の縦横比(1471/959)。高さに合わせて幅を決める。 */
  aspect-ratio: 1471 / 959;
}
.shogi-game .shogi-dex__stage-count {
  align-self: center;
  font-size: 0.85rem;
}
/* 対局画面と同様、図鑑では盤・駒の着せ替えUIを隠す。 */
.shogi-game .shogi-dex .shogi-match-theme-controls {
  display: none;
}
.shogi-game .shogi-dex__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  flex: none;
}
.shogi-game .shogi-dex .shogi-dex__controls button {
  min-height: 2.75rem;
  padding: 0.3rem 0.8rem;
  border: 1px solid rgba(255, 252, 244, 0.5);
  border-radius: 0.4rem;
  color: #fffcf4;
  background: rgba(255, 252, 244, 0.08);
  font: 700 0.8rem/1.2 inherit;
  font-family: inherit;
  cursor: pointer;
}
.shogi-game .shogi-dex .shogi-dex__controls button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.shogi-game .shogi-dex__step-count {
  /* 手数の桁が変わっても、前後のボタンが横へずれないよう幅を固定する。 */
  min-width: 6.5em;
  text-align: center;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}
.shogi-game .shogi-dex__moves {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  flex: none;
  margin: 0;
  padding: 0.4rem;
  list-style: none;
  border: 1px solid rgba(255, 252, 244, 0.25);
  border-radius: 0.5rem;
  max-height: 7.5rem;
  overflow-y: auto;
}
.shogi-game .shogi-dex .shogi-dex__moves button {
  display: inline-flex;
  align-items: baseline;
  gap: 0.3rem;
  min-height: 1.8rem;
  padding: 0.2rem 0.55rem;
  border: 1px solid rgba(255, 252, 244, 0.35);
  border-radius: 0.35rem;
  color: inherit;
  background: transparent;
  font: 500 0.78rem/1.3 inherit;
  font-family: inherit;
  cursor: pointer;
}
.shogi-game .shogi-dex .shogi-dex__move--current,
.shogi-game .shogi-dex .shogi-dex__move--current:hover {
  color: #172632;
  background: #f1a54c;
  border-color: #f1a54c;
}
.shogi-game .shogi-dex__move-routine {
  color: #f1a54c;
}
.shogi-game .shogi-dex .shogi-dex__move--current .shogi-dex__move-routine {
  color: #172632;
}
.shogi-game .shogi-dex__explanation {
  padding: 0.7rem 0.9rem;
  border: 1px solid rgba(255, 252, 244, 0.35);
  border-radius: 0.6rem;
  background: rgba(29, 48, 63, 0.6);
}
.shogi-game .shogi-dex__speech {
  display: flex;
  align-items: flex-end;
  gap: 0.6rem;
  margin: 0 0 0.4rem;
  font-size: calc(var(--dex-text) * 1.08);
  font-weight: 700;
  line-height: 1.5;
}
.shogi-game .shogi-dex__speech p {
  margin: 0;
}
.shogi-game .shogi-dex__chara {
  flex: none;
  height: clamp(88px, 13vh, 120px);
  width: auto;
  pointer-events: none;
  image-rendering: pixelated;
  animation: shogi-dex-chara-float 4.5s ease-in-out infinite;
}
@keyframes shogi-dex-chara-float {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-5px);
  }
}
.shogi-game .shogi-dex__no-explanation {
  display: flex;
  align-items: flex-end;
  gap: 0.6rem;
  margin: 0;
  color: rgba(255, 252, 244, 0.8);
  font-size: var(--dex-text);
}
.shogi-game .shogi-dex__explanation dl {
  margin: 0;
}
.shogi-game .shogi-dex__explanation dl > div {
  display: flex;
  gap: 0.6rem;
  margin-top: 0.55em;
  font-size: var(--dex-text);
}
.shogi-game .shogi-dex__explanation dt {
  flex: none;
  width: 7.5em;
  color: #f1a54c;
  font-size: 0.9em;
  line-height: 1.7;
}
.shogi-game .shogi-dex__explanation dd {
  margin: 0;
  font-size: 1em;
  line-height: 1.65;
}
@media (max-width: 56rem) {
  .shogi-game .shogi-dex__modes {
    gap: 0.4rem;
    padding: 0.5rem 0.6rem 0;
  }
  .shogi-game .shogi-dex .shogi-dex__modes button {
    min-height: 2.75rem;
    padding: 0.3rem 0.6rem;
  }
  .shogi-game .shogi-dex__body {
    grid-template-columns: 1fr;
    /* 詳細の高さは内容に任せ、はみ出した盤が解説に被らないようにする。 */
    grid-template-rows: auto;
    overflow-y: auto;
  }
  /* 一覧は非表示にし、ハンバーガーからオーバーレイで開く。
     fixedにして詳細のスクロールから切り離し、盤面内部の巨大なz-index
     (1000000)を超える値で最前面に置く。 */
  .shogi-game .shogi-dex__list {
    display: none;
    border-right: 0;
  }
  .shogi-game .shogi-dex__list--open {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 1000001;
    background: #1d303f;
    padding-bottom: 1rem;
  }
  .shogi-game .shogi-dex__detail {
    flex-direction: column;
    overflow-y: visible;
    padding: 0.5rem 0.6rem 1rem;
  }
  .shogi-game .shogi-dex__main {
    flex: none;
  }
  .shogi-game .shogi-dex__explanation-col {
    flex: none;
    overflow-y: visible;
  }
  .shogi-game .shogi-dex__explanation dl > div {
    flex-direction: column;
    gap: 0.1rem;
  }
  .shogi-game .shogi-dex__explanation dt {
    width: auto;
  }
  .shogi-game .shogi-dex__stage {
    flex: none;
    align-self: center;
    width: 100%;
    max-width: 28rem;
  }
  .shogi-game .shogi-dex__board {
    flex: 1;
    height: auto;
    /* 縦長レイアウトの盤の縦横比(878/1128)に合わせ、盤を最大化する。 */
    aspect-ratio: 878 / 1128;
  }
  .shogi-game .shogi-dex__stage-nav {
    width: 2.75rem;
    height: 4rem;
  }
}
/*
 * 背の低い横長の画面(スマホの横向き)の定跡図鑑・駒図鑑・手筋図鑑・将棋界図鑑・用語辞典。
 * 縦に積むと見出しと切り替えで高さを使い切り、盤が画面の外へ切れるので、
 * 左に盤の列、右に切り替え・一覧・解説の列を置く2列にする(UI_Nintendo_Implementation.md 7-5の1)。
 * 盤は残りの高さいっぱいに置き、長い解説は右の列の枠の中だけで動かす。
 */
@media (orientation: landscape) and (max-height: 500px) and (max-width: 56rem) {
  .shogi-game .shogi-dex--catalog {
    /* 盤の高さ = 画面の高さ - 見出し・盤の上の題名・手数・余白。 */
    --dex-board-h: calc(100dvh - 9rem);
    display: grid;
    grid-template-columns: fit-content(60%) minmax(0, 1fr);
    grid-template-rows: auto auto auto auto minmax(0, 1fr);
    grid-auto-flow: column;
  }
  .shogi-game .shogi-dex--catalog > .shogi-dex__header {
    grid-column: 1 / -1;
    grid-row: 1;
  }
  .shogi-game .shogi-dex--catalog > .shogi-dex__modes,
  .shogi-game .shogi-dex--catalog > .shogi-dex__fortune-open,
  .shogi-game .shogi-dex--catalog > .shogi-dex__list-toggle {
    grid-column: 2;
  }
  .shogi-game .shogi-dex--catalog > .shogi-dex__modes { grid-row: 2; padding: 0.4rem 0.6rem 0; }
  .shogi-game .shogi-dex--catalog > .shogi-dex__fortune-open { grid-row: 3; margin: 0.35rem 0.6rem 0; }
  .shogi-game .shogi-dex--catalog > .shogi-dex__list-toggle { grid-row: 4; margin: 0.35rem 0.6rem 0; }
  /* 占いの補足の文は省き、見出しの文だけ残す(7-5の3)。 */
  .shogi-game .shogi-dex--catalog > .shogi-dex__fortune-open small { display: none; }
  .shogi-game .shogi-dex--catalog .shogi-dex__body,
  .shogi-game .shogi-dex--catalog .shogi-dex__detail {
    display: contents;
  }
  /* 盤の列。盤の中の大きなz-indexが占いの札の上に出ないよう、この列で閉じ込める。 */
  .shogi-game .shogi-dex--catalog .shogi-dex__main {
    grid-column: 1;
    grid-row: 2 / -1;
    position: relative;
    z-index: 0;
    gap: 0.35rem;
    min-height: 0;
    padding: 0.4rem 0.2rem 0.4rem 0.6rem;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .shogi-game .shogi-dex--catalog .shogi-dex__explanation-col {
    grid-column: 2;
    grid-row: 5;
    min-width: 0;
    min-height: 0;
    padding: 0.5rem 0.6rem 0.6rem;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .shogi-game .shogi-dex--catalog .shogi-dex__stage {
    flex: none;
    width: auto;
    max-width: none;
  }
  .shogi-game .shogi-dex--catalog .shogi-dex__board,
  .shogi-game .shogi-dex--catalog .shogi-reference-dex__board-frame > .shogi-dex__board {
    flex: none;
    width: auto;
    height: var(--dex-board-h);
    aspect-ratio: 878 / 1128;
  }
  .shogi-game .shogi-dex--catalog .shogi-reference-dex__board-frame {
    flex: none;
    height: auto;
  }
  /* 棋譜は盤の上下に対局者の欄と今の手があるので、その分だけ盤を小さくする。 */
  .shogi-game .shogi-dex--catalog .shogi-reference-dex__board-frame > .shogi-dex__board {
    height: calc(var(--dex-board-h) - var(--player-bar) * 2 - var(--move-caption));
  }
  .shogi-game .shogi-dex--catalog .shogi-dex__stage-nav {
    width: 2.75rem;
    height: 4rem;
  }
  .shogi-game .shogi-dex--catalog .shogi-dex__detail-head h2 {
    font-size: 1.05rem;
  }
  .shogi-game .shogi-dex--catalog .shogi-dex__chara {
    height: 64px;
  }
}
/* 戦法占い。図鑑の上に、明るい用紙の札で重ねる。 */
.shogi-game .shogi-dex__fortune-open {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1em 0.7em;
  align-items: baseline;
  margin: 0.4em 0.6em 0.2em;
  min-height: max(2.75em, 44px);
  padding: 0.4em 0.9em;
  border: 2px dashed #c98a3d;
  border-radius: 0.5em;
  color: #fffcf4;
  background: rgba(201, 138, 61, 0.22);
  box-shadow: none;
  text-align: left;
}
.shogi-dex__fortune-open span {
  font-weight: 800;
}
.shogi-dex__fortune-open small {
  font-size: 0.8em;
  opacity: 0.85;
}
.shogi-dex__fortune {
  position: absolute;
  z-index: 20;
  inset: 0;
  display: grid;
  place-items: center;
  padding: clamp(0.4em, 3vw, 2em);
  background: rgba(23, 38, 50, 0.6);
}
.shogi-dex__fortune-panel {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  width: min(34em, 100%);
  max-height: 100%;
  overflow: hidden;
  border: 3px solid #c98a3d;
  border-radius: 0.6em;
  color: #1d303f;
  background: #fffcf4;
  box-shadow: 0 1em 2.6em rgba(7, 18, 26, 0.5);
}
.shogi-dex__fortune-panel header {
  position: relative;
  padding: 0.55em 3em;
  /* ×の押せる高さ(44px以上、UI_Nintendo_Implementation.mdの7-4)を保つ。 */
  display: grid;
  align-content: center;
  min-height: 44px;
  box-sizing: border-box;
  background: #c98a3d;
  text-align: center;
}
.shogi-dex__fortune-panel h2 {
  margin: 0;
  color: #fffcf4;
  font-size: 1.1em;
}
/* 見出しの帯の高さいっぱいに置く(transformで寄せると、ボタン共通の押したときの動きで指の下から逃げる)。 */
.shogi-game .shogi-dex__fortune-close {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: grid;
  place-items: center;
  width: max(2.4em, 44px);
  min-height: 0;
  padding: 0;
  border: 0;
  color: #fffcf4;
  background: transparent;
  box-shadow: none;
  font-size: 1.2em;
}
.shogi-dex__fortune-body {
  padding: 0.8em;
  overflow: auto;
  overscroll-behavior: contain;
}
@media (hover: hover) {
  .shogi-game .shogi-dex__fortune-close:not(:disabled):hover {
    background-color: transparent;
  }
}
</style>
