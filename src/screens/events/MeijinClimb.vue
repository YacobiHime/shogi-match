<template>
  <!--
    今期の足場(docs/design/meijin-design.mdの17-2)。横が回戦、縦が勝ち数で、勝つと塔の足場を1段登り、負けると同じ高さで横へ進む。
    点線の昇級ラインとの高さの差が「あと何勝」になる。図は枠の大きさのまま描く(横長でも縦長でも、足場が枠いっぱいに広がる)。
  -->
  <div ref="boxEl" class="meijin-climb" data-meijin-climb>
    <svg v-if="size.w" :viewBox="`0 0 ${size.w} ${size.h}`" class="meijin-climb__svg" role="img" :aria-label="climbText(climb)" shape-rendering="crispEdges">
      <g aria-hidden="true">
        <rect v-for="star in stars" :key="star.id" :x="star.x" :y="star.y" :width="star.size" :height="star.size" :fill="star.color" />
        <!-- いまのクラスの階の床と、登った先の階 -->
        <rect x="0" :y="floorY" :width="size.w" :height="size.h - floorY" fill="#3b241b" />
        <rect x="0" :y="floorY" :width="size.w" height="4" fill="#a8553a" />
        <g :transform="`translate(${goal.x}, ${goal.y})`">
          <rect x="0" y="4" :width="goal.w" :height="floorY - goal.y - 4" fill="#33222a" />
          <rect v-for="post in 3" :key="post" :x="(goal.w / 3) * (post - 0.5) - 1" y="4" width="3" :height="floorY - goal.y - 4" fill="#4a2f26" />
          <rect x="-6" y="-2" :width="goal.w + 6" height="7" fill="#2c3b4d" />
          <rect x="-6" y="-2" :width="goal.w + 6" height="2" fill="#f1a54c" />
          <text :x="goal.w / 2 - 2" y="-8" text-anchor="middle" class="meijin-climb__goal">{{ climb.top }}</text>
        </g>
        <!-- 残りを全部勝ったときに届く足場(点線) -->
        <template v-for="step in ahead" :key="`a${step.round}`">
          <rect v-for="dash in 3" :key="dash" :x="step.x + ((dash - 1) * step.w) / 3 + 1" :y="step.y" :width="Math.max(2, step.w / 3 - 3)" height="2" fill="rgba(201, 214, 230, 0.42)" />
        </template>
        <!-- 登ってきた足場 -->
        <g v-for="step in walked" :key="`w${step.round}`" :data-climb-step="step.mark">
          <rect :x="step.x + 2" :y="step.y + 4" width="2" :height="floorY - step.y - 4" fill="#6b4a36" />
          <rect :x="step.x + step.w - 3" :y="step.y + 4" width="2" :height="floorY - step.y - 4" fill="#6b4a36" />
          <rect :x="step.x" :y="step.y" :width="step.w" height="5" :fill="step.mark === 'win' ? '#e0a067' : '#7d6a5c'" />
          <rect :x="step.x" :y="step.y" :width="step.w" height="1" :fill="step.mark === 'win' ? '#ffd9a6' : '#a08d7d'" />
        </g>
        <!-- 回戦の番号と勝ち負け(床の下) -->
        <g v-for="step in columns" :key="`c${step.round}`">
          <text v-if="step.mark" :x="step.x + step.w / 2" :y="floorY + 17" text-anchor="middle" :class="['meijin-climb__mark', `meijin-climb__mark--${step.mark}`]">{{ step.mark === "win" ? "○" : "●" }}</text>
          <text v-else :x="step.x + step.w / 2" :y="floorY + 17" text-anchor="middle" :class="['meijin-climb__no', { 'meijin-climb__no--next': step.round === climb.played }]">{{ step.round + 1 }}</text>
        </g>
        <!-- 昇級ライン -->
        <g v-if="lineY !== null" data-climb-line>
          <rect v-for="dash in lineDashes" :key="dash" :x="dash" :y="lineY - 1" width="7" height="2" fill="#f1a54c" />
          <text :x="8" :y="lineTextY" class="meijin-climb__line">{{ lineLabel }}</text>
        </g>
        <!-- 自分の駒 -->
        <g class="meijin-climb__piece" :class="{ 'meijin-climb__piece--moving': moving }" :style="{ transform: `translate(${piece.x}px, ${piece.y}px)` }">
          <g class="meijin-climb__piece-bob">
            <polygon points="0,-26 9,-22 12,0 -12,0 -9,-22" fill="#0b1320" transform="translate(2, 2)" />
            <polygon points="0,-26 9,-22 12,0 -12,0 -9,-22" fill="#fffcf4" />
            <text x="0" y="-6" text-anchor="middle" class="meijin-climb__piece-char">自</text>
          </g>
        </g>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import { climbText, type meijinClimb } from "../../core/events/meijin-climb.mjs";

const props = defineProps({
  climb: { type: Object as PropType<NonNullable<ReturnType<typeof meijinClimb>>>, required: true },
  /** 対局から戻って、前の段から駒を動かすか。動かし終えたらplayedを出す。 */
  animate: { type: Boolean, default: false },
});
const emit = defineEmits<{ played: [] }>();

// ---- 枠の大きさ
const boxEl = ref<HTMLElement | null>(null);
const size = ref({ w: 0, h: 0 });
let observer: ResizeObserver | null = null;
function measure() {
  const box = boxEl.value;
  if (box) size.value = { w: Math.round(box.clientWidth), h: Math.round(box.clientHeight) };
}
onMounted(() => {
  measure();
  if (typeof ResizeObserver !== "undefined" && boxEl.value) {
    observer = new ResizeObserver(measure);
    observer.observe(boxEl.value);
  }
});
onBeforeUnmount(() => observer?.disconnect());

// ---- 足場の配置
const LEFT = 34;
const BOTTOM = 26;
const TOP = 40;
/** 右端の、登った先の階の幅。 */
const goalWidth = computed(() => Math.round(Math.min(120, Math.max(58, size.value.w * 0.14))));
const floorY = computed(() => size.value.h - BOTTOM);
const columnWidth = computed(() => Math.max(8, (size.value.w - LEFT - goalWidth.value - 8) / props.climb.rounds));
/** 勝ち数の高さ。いちばん上の段(全勝)が、登った先の階の床と同じ高さになる。 */
const heightOf = (wins: number) => Math.round(floorY.value - 6 - ((floorY.value - 6 - TOP) * wins) / props.climb.rounds);
const columns = computed(() => props.climb.steps.map((step, round) => ({
  ...step, round, x: Math.round(LEFT + round * columnWidth.value), w: Math.round(columnWidth.value), y: heightOf(step.wins),
})));
const walked = computed(() => columns.value.filter(({ mark }) => mark));
const ahead = computed(() => columns.value.filter(({ mark }) => !mark).map((step, index) => ({ ...step, y: heightOf(props.climb.wins + index + 1) })));
const goal = computed(() => ({ x: size.value.w - goalWidth.value, y: TOP, w: goalWidth.value }));
const lineY = computed(() => (props.climb.line === null ? null : heightOf(props.climb.line)));
const lineLabel = computed(() => `${props.climb.top === "名人戦" ? "1位の線" : "昇級ライン"} ${props.climb.line}勝`);
/** 線の言葉は、線の上。上がつかえるときは下。 */
const lineTextY = computed(() => (lineY.value === null ? 0 : lineY.value - 6 < 14 ? lineY.value + 14 : lineY.value - 6));
const lineDashes = computed(() => {
  const end = goal.value.x - 10;
  return Array.from({ length: Math.max(0, Math.floor((end - 6) / 12)) }, (_, index) => 6 + index * 12);
});

// ---- 自分の駒
/** 駒の立っている回戦(まだなら-1で、床の左)。動く前は1つ前。 */
const at = ref(props.climb.played - 1 - (props.animate ? 1 : 0));
const moving = ref(false);
const piece = computed(() => {
  const step = columns.value[at.value];
  return step && step.mark ? { x: step.x + step.w / 2, y: step.y } : { x: 18, y: floorY.value };
});
const MOVE_MS = 600;
let timer: ReturnType<typeof setTimeout> | undefined;
function play() {
  if (!props.animate) {
    at.value = props.climb.played - 1;
    return;
  }
  at.value = props.climb.played - 2;
  clearTimeout(timer);
  timer = setTimeout(() => {
    moving.value = true;
    at.value = props.climb.played - 1;
    timer = setTimeout(() => {
      moving.value = false;
      emit("played");
    }, MOVE_MS);
  }, 350);
}
onMounted(play);
watch(() => [props.climb.played, props.animate], (now, before) => {
  // 動かし終えて親がanimateを下ろしたときは、駒はもう新しい段にいる。
  if (now[0] !== before[0] || (now[1] && !before[1])) play();
});
onBeforeUnmount(() => clearTimeout(timer));

/** 星(決まった並び。足場の上の空だけ)。 */
const stars = computed(() => {
  let seed = 23;
  const next = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const colors = ["#fffcf4", "#f1a54c", "#d8d0ff"];
  return Array.from({ length: 16 }, (_, id) => ({
    id, x: Math.round(next() * size.value.w), y: Math.round(next() * (floorY.value - 30)), size: next() < 0.5 ? 2 : 3, color: colors[id % 3],
  }));
});
</script>

<style>
.shogi-game .meijin-climb { position: relative; min-width: 0; min-height: 0; overflow: hidden; border-radius: 0.6rem; background: linear-gradient(#0f1828, #1c2c45 60%, #243755); }
.shogi-game .meijin-climb__svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.shogi-game .meijin-climb text { font-weight: 900; }
.shogi-game .meijin-climb__goal { font-size: 12px; fill: #fffcf4; stroke: #0b1320; stroke-width: 3px; paint-order: stroke; }
.shogi-game .meijin-climb__line { font-size: 12px; fill: #ffc987; stroke: #0b1320; stroke-width: 3px; paint-order: stroke; }
.shogi-game .meijin-climb__no { font-size: 11px; fill: #c9b3a4; }
.shogi-game .meijin-climb__no--next { fill: #ffc987; }
.shogi-game .meijin-climb__mark { font-size: 13px; }
.shogi-game .meijin-climb__mark--win { fill: #f1a54c; }
.shogi-game .meijin-climb__mark--loss { fill: #a9b6c4; }
.shogi-game .meijin-climb__piece-char { font-size: 11px; fill: #1a2433; }
.shogi-game .meijin-climb__piece--moving { transition: transform 600ms cubic-bezier(0.3, 0.7, 0.3, 1); }
.shogi-game .meijin-climb__piece-bob { animation: meijin-pagoda-bob 2.4s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .shogi-game .meijin-climb__piece--moving { transition: none; }
  .shogi-game .meijin-climb__piece-bob { animation: none; }
}
</style>
