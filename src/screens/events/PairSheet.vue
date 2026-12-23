<template>
  <!--
    ペア将棋のシート(docs/design/pair-shogi-design.mdの5-1)。あそぶのタブ・大会の選択から開く。形は今日の対局のシートと同じ(today-sheet.css)。
    ペア杯の途中と終わったあとは4組の表、ほかは相棒を選ぶところ。閉じればホーム。
  -->
  <div class="today-veil" :class="[`today-veil--${shape}`, green ? 'today-veil--green' : 'today-veil--dot']" data-pair-sheet :data-view="cup ? 'cup' : 'pick'" @click.self="emit('close')">
    <section ref="panel" class="today-sheet" role="dialog" aria-modal="true" aria-labelledby="pair-sheet-title">
      <div class="today-sheet__scroll">
        <header class="today-sheet__head">
          <small>{{ cup ? `${mateName}と組んで、4組の勝ち抜き` : "あなた → 相手 → 相棒 → 相手の順に、1手ずつ" }}</small>
          <h2 id="pair-sheet-title" :aria-label="title">
            <template v-if="green">{{ title }}</template>
            <img v-else :src="headingSrc" :style="{ '--w': heading.width }" alt="" draggable="false">
          </h2>
        </header>

        <!-- 相棒を選ぶ。選ぶのは相棒だけで、すぐ始められる(D:3-3)。 -->
        <div v-if="!cup" class="today-sheet__body pair-pick">
          <div class="pair-cards" role="radiogroup" aria-label="相棒">
            <button
              v-for="card in cards"
              :key="card.id"
              type="button"
              role="radio"
              class="pair-card"
              :aria-checked="partner === card.id"
              :disabled="!card.unlocked"
              :data-pair-partner="card.id"
              @click="partner = card.id"
            >
              <img v-if="card.unlocked && card.face" class="pair-card__face" :class="`is-${card.face.kind}`" :src="card.face.src" alt="" draggable="false">
              <span v-else class="pair-card__face" aria-hidden="true">？</span>
              <b>{{ card.unlocked ? card.short : "まだ会っていない" }}</b>
              <span class="pair-card__way">{{ card.unlocked ? PAIR_WAYS[card.id] : card.meet }}</span>
              <small v-if="card.record">{{ card.record }}<template v-if="card.bestLinks"><br>連携 最多{{ card.bestLinks }}回</template></small>
            </button>
          </div>
          <p class="today-sheet__set" data-pair-difficulty><span>相手の強さ　難易度 {{ difficultyName(settings.difficulty) }}</span><button type="button" data-pair-difficulty-open @click="picker = 'difficulty'">変える</button></p>
          <p class="today-sheet__set"><span>{{ assistLine }}</span><button type="button" data-pair-assist-open @click="picker = 'assist'">変える</button></p>
          <div class="today-sheet__btns">
            <button v-if="suspendedMoves !== null" ref="mainButton" type="button" class="today-sheet__go" data-pair-resume @click="emit('resume-game')">対局を再開（{{ suspendedMoves }}手目まで）</button>
            <button v-if="suspendedMoves !== null" type="button" data-pair-single @click="emit('start', 'single', partner)">新しく1局指す</button>
            <button v-else ref="mainButton" type="button" class="today-sheet__go" data-pair-single @click="emit('start', 'single', partner)">{{ nameOf(partner) }}と1局指す</button>
            <button type="button" data-pair-cup @click="emit('start', 'cup', partner)">ペア杯に出る（2局）</button>
            <button type="button" :class="{ 'today-sheet__wide': suspendedMoves !== null }" data-pair-close @click="emit('close')">あとで</button>
          </div>
        </div>

        <!-- ペア杯の表 -->
        <div v-else class="today-sheet__body pair-cup">
          <p v-if="cup.done" class="today-sheet__till" data-pair-result>{{ resultText }}</p>
          <div v-for="(match, index) in semis" :key="index" class="pair-match">
            <small>準決勝</small>
            <span v-for="team in match" :key="team.id" class="pair-team" :class="{ 'is-you': team.you, 'is-out': team.out }"><b>{{ team.names.join("・") }}</b><small>{{ team.you ? "あなたの組" : team.label }}</small></span>
          </div>
          <div v-if="finalists.length" class="pair-match pair-match--final">
            <small>決勝</small>
            <span v-for="team in finalists" :key="team.id" class="pair-team" :class="{ 'is-you': team.you, 'is-out': team.out }"><b>{{ team.names.join("・") }}</b><small>{{ team.champion ? "優勝" : team.you ? "あなたの組" : team.label }}</small></span>
          </div>
          <template v-if="!cup.done && cup.pending">
            <p class="today-sheet__set" data-pair-next><span><b>{{ cup.pending.label }}</b>　{{ cup.pending.color === "black" ? "先手" : "後手" }}　{{ cup.pending.stakes.goal }}</span></p>
            <p v-if="!leaving" class="today-sheet__set" data-pair-difficulty><span>相手の強さ　難易度 {{ difficultyName(settings.difficulty) }}</span><button type="button" data-pair-difficulty-open @click="picker = 'difficulty'">変える</button></p>
            <p v-if="!leaving" class="today-sheet__set"><span>{{ assistLine }}</span><button type="button" data-pair-assist-open @click="picker = 'assist'">変える</button></p>
            <!-- やめるは取り消せないので、もう一度押してもらう(UD:5-2)。 -->
            <div v-if="leaving" class="today-sheet__btns pair-leave" data-pair-leave-confirm>
              <p class="today-sheet__wide">ペア杯をやめる？ ここまでの勝ち上がりは消えるよ。相棒との記録と絆は残るよ。</p>
              <button ref="mainButton" type="button" data-pair-leave-cancel @click="leaving = false">続ける</button>
              <button type="button" data-pair-leave-ok @click="leave">やめる</button>
            </div>
            <div v-else class="today-sheet__btns">
              <button v-if="suspendedMoves !== null" ref="mainButton" type="button" class="today-sheet__go" data-pair-resume @click="emit('resume-game')">対局を再開（{{ suspendedMoves }}手目まで）</button>
              <button v-else ref="mainButton" type="button" class="today-sheet__go" data-pair-play @click="emit('play')">対局を始める</button>
              <button type="button" data-pair-leave @click="leaving = true">ペア杯をやめる</button>
              <button type="button" data-pair-close @click="emit('close')">あとで</button>
            </div>
          </template>
          <div v-else class="today-sheet__btns">
            <button ref="mainButton" type="button" class="today-sheet__go" data-pair-again @click="emit('clear')">また相棒と組む</button>
            <button type="button" class="today-sheet__wide" data-pair-close @click="emit('close')">ホームへ</button>
          </div>
        </div>
      </div>
    </section>
    <div v-if="pickerConfig" class="today-sheet__picker">
      <PregamePicker :title="pickerConfig.title" :sections="pickerConfig.sections" :note="pickerConfig.note" @select="pick" @close="picker = ''" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import PregamePicker, { type PickerSection, type PickerValue } from "../parts/PregamePicker.vue";
import { dotHeading } from "../../core/home/dot-banner.mjs";
import { dotImage } from "../home/dot-image";
import { describePair, pairPartnerName, pairRecord, pairRivalExtra, PAIR_WORLD_SPREAD } from "../../core/events/pair/pair-cup.mjs";
import { GROUP_MEAN_RATING, WORLD_BASE_RATING } from "../../core/events/ryuo/ryuo-strength.mjs";
import { LEARNING_ASSIST_LIMITS } from "../../core/match/learning-setup.mjs";
import type { partnerCards } from "../../core/progress/partner.mjs";
import { difficultyName, difficultyOptions, type loadTournamentWorld } from "../../core/world/tournament-world.mjs";

const props = defineProps<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  settings: { coachLevel: string; hintLimit: number; undoLimit: number; difficulty: number };
  /** 緑のホームか(見出しの作りが変わる)。 */
  green: boolean;
  /** ホームの形(縦・横・背の低い横)。 */
  shape: "tall" | "wide" | "low";
  /** 相棒の一覧(出会ったか・絆)と、顔。 */
  partners: ReturnType<typeof partnerCards>;
  face: (partner: string) => { src: string; kind: string } | null;
  /** 中断しているペア将棋の手数(なければnull)。 */
  suspendedMoves: number | null;
  world: ReturnType<typeof loadTournamentWorld>;
  userLevel: number;
  recommendedDifficulty: number;
}>();
const emit = defineEmits<{
  close: [];
  start: [kind: "single" | "cup", partner: string];
  play: [];
  "resume-game": [];
  settings: [change: { coachLevel?: string; hintLimit?: number; undoLimit?: number }];
  difficulty: [difficulty: number];
  leave: [];
  clear: [];
}>();

/** 相棒ごとの指し方(3-1)。強さでなく、何を大事にするかを言う。 */
const PAIR_WAYS: Record<string, string> = { yakobihime: "あなたの次の手が良くなる手を指す", hanane: "合わせないけど、いちばん強い", momoka: "あなたの手の続きを指す" };

const nameOf = pairPartnerName;
const cup = computed(() => (props.state.run?.kind === "cup" ? describePair(props.state) : null));
const mateName = computed(() => (cup.value ? nameOf(cup.value.partner) : ""));
const title = computed(() => (cup.value ? "ペア杯" : "ペア将棋"));
const heading = computed(() => dotHeading(title.value));
const headingSrc = computed(() => (props.green ? "" : dotImage(heading.value)));

// ---- 相棒を選ぶ
const cards = computed(() => props.partners.map((card) => {
  const record = pairRecord(props.state, card.id);
  return { ...card, face: props.face(card.id), record: record.games ? `${record.wins}勝${record.games - record.wins}敗` : "", bestLinks: record.bestLinks };
}));
const unlocked = (id: string) => props.partners.some((card) => card.id === id && card.unlocked);
/** はじめは、前に組んだ相棒。なければ、ふだんの相棒。 */
const partner = ref([props.state.partner, props.partners.find(({ selected }) => selected)?.id ?? ""].find(unlocked) ?? "yakobihime");

// ---- ペア杯の表
const teamsOf = (ids: string[]) => ids.flatMap((id) => cup.value?.teams.find((team) => team.id === id) ?? []);
const semis = computed(() => [teamsOf(["us", "t1"]), teamsOf(["t2", "t3"])]);
const finalists = computed(() => cup.value?.teams.filter(({ inFinal }) => inFinal) ?? []);
const resultText = computed(() => {
  const outcome = cup.value?.result?.outcome;
  return outcome === "champion" ? `${mateName.value}と優勝！` : outcome === "runner-up" ? `${mateName.value}と準優勝。あと1勝だったね` : `準決勝まで。優勝は${cup.value?.teams.find(({ champion }) => champion)?.names.join("・") ?? ""}`;
});
const leaving = ref(false);
function leave() {
  leaving.value = false;
  emit("leave");
}

// ---- 選択シート(大会の入口と同じもの)
const limitText = (value: number) => LEARNING_ASSIST_LIMITS.find((item) => item.value === value)?.label ?? `${value}回`;
const assistLine = computed(() => `閃き${limitText(props.settings.hintLimit)}・待った${limitText(props.settings.undoLimit)}`);
const picker = ref<"" | "assist" | "difficulty">("");
const COACH_OPTIONS = [{ value: "off", label: "なし" }, { value: "encourage", label: "応援のみ" }, { value: "detailed", label: "詳しい助言" }];
const pickerConfig = computed<{ title: string; sections: PickerSection[]; note: string } | null>(() => {
  const { settings } = props;
  if (!picker.value) return null;
  if (picker.value === "difficulty") {
    return {
      title: "相手の強さ", note: "相棒の強さは、いつもあなたと同じくらい。選んだ世界は、ほかの大会でも使うよ。",
      sections: [{
        key: "difficulty", value: settings.difficulty,
        groups: [{ options: difficultyOptions({
          stored: props.world, playerLevel: props.userLevel, base: WORLD_BASE_RATING, spread: PAIR_WORLD_SPREAD,
          bottom: { label: "6組", rating: GROUP_MEAN_RATING[6] }, top: { label: "2組", rating: GROUP_MEAN_RATING[2] }, recommended: props.recommendedDifficulty, extra: pairRivalExtra(props.userLevel),
        }) }],
      }],
    };
  }
  const limits = LEARNING_ASSIST_LIMITS.map(({ value, label }) => ({ value, label }));
  return {
    title: "対局の助け", note: "次の対局からも、この設定で指すよ。",
    sections: [
      { key: "hintLimit", label: "閃き", value: settings.hintLimit, groups: [{ options: limits }] },
      { key: "undoLimit", label: "待った", value: settings.undoLimit, groups: [{ options: limits }] },
      { key: "coachLevel", label: "助言と相棒の声", value: settings.coachLevel, groups: [{ options: COACH_OPTIONS }] },
    ],
  };
});
function pick(key: string, value: PickerValue) {
  if (key === "difficulty") {
    picker.value = "";
    if (Number(value) !== props.settings.difficulty) emit("difficulty", Number(value));
  } else emit("settings", { [key]: key === "coachLevel" ? String(value) : Number(value) });
}

// 開いたとき・切り替えたときは、いちばん大きなボタンへ(Enterで進める)。
const panel = ref<HTMLElement | null>(null);
const mainButton = ref<HTMLButtonElement | null>(null);
watch([() => Boolean(cup.value), leaving], async () => {
  await nextTick();
  if (!leaving.value) panel.value?.querySelector(".today-sheet__scroll")?.scrollTo({ top: 0 });
  mainButton.value?.focus({ preventScroll: true });
}, { immediate: true });

/** 戻る操作。重ねて開いたものから閉じる。なければfalse(シートを閉じるのは呼んだ側)。 */
function goBack() {
  if (picker.value) {
    picker.value = "";
    return true;
  }
  if (leaving.value) {
    leaving.value = false;
    return true;
  }
  return false;
}
defineExpose({ goBack });
</script>

<style scoped src="./today-sheet.css"></style>
<style scoped>
.pair-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.today-sheet .pair-card { display: grid; align-content: start; justify-items: center; gap: 4px; min-width: 0; padding: 10px 6px; line-height: 1.35; }
.today-sheet .pair-card[aria-checked="true"] { border-color: #fffcf5; color: #1d303f; background: #f1a54d; }
.today-sheet .pair-card:disabled { border-style: dashed; color: #b9c7d2; background: none; cursor: default; opacity: 1; }
.pair-card__face { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 4px; background: #e9eef1; font-size: 26px; object-fit: cover; object-position: 50% 4%; }
.pair-card__face.is-sprite { background: #1d303f; object-fit: contain; image-rendering: pixelated; }
.pair-card:disabled .pair-card__face { background: #2b465b; }
.pair-card b { font-size: 16px; font-weight: 900; }
.pair-card:disabled b { word-break: auto-phrase; font-size: 13px; text-wrap: balance; }
.pair-card__way { word-break: auto-phrase; font-size: 12.5px; text-wrap: balance; }
.pair-card small { word-break: auto-phrase; font-size: 12px; }

.pair-match { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 6px; }
.pair-match > small { grid-column: 1 / -1; color: #d8d0ff; font-size: 13px; font-weight: 700; }
.pair-team { display: grid; align-content: center; min-width: 0; padding: 6px 10px; border-left: 4px solid #7d93a4; background: #2b465b; }
.pair-team b { overflow-wrap: anywhere; font-size: 14.5px; line-height: 1.35; }
.pair-team small { color: #d8d0ff; font-size: 12.5px; }
.pair-team.is-you { border-color: #f1a54d; }
.pair-team.is-out { outline: 1px dashed #6d8496; outline-offset: -1px; color: #b9c7d2; background: none; }
.pair-team.is-out small { color: #b9c7d2; }
.pair-match--final .pair-team:not(.is-out) { color: #1d303f; background: #f1a54d; }
.pair-match--final .pair-team:not(.is-out) small { color: #1d303f; }

/* 背の低い横(スマホの横)。相棒の札は顔を左に置き、設定の2行を横に並べる。 */
.today-veil--low .pair-pick { grid-template-columns: 1fr 1fr; gap: 8px 16px; }
.today-veil--low .pair-pick > :is(.pair-cards, .today-sheet__btns) { grid-column: 1 / -1; }
.today-veil--low .pair-card { grid-template-columns: 52px minmax(0, 1fr); justify-items: start; gap: 0 8px; padding: 6px 8px; text-align: left; }
.today-veil--low .pair-card__face { grid-row: 1 / 4; width: 52px; height: 52px; }
.today-veil--low .pair-cup { grid-template-columns: 1fr 1fr; gap: 6px 16px; }
.today-veil--low .pair-cup > :is(.today-sheet__till, .pair-match--final, [data-pair-next], .today-sheet__btns) { grid-column: 1 / -1; }
.today-veil--low .today-sheet:has(.pair-cup) { max-width: 780px; }
.today-veil--low .pair-team { padding: 3px 8px; }
.today-veil--low .pair-team b { font-size: 13.5px; }
.today-veil--low .pair-leave { grid-template-columns: 1fr 1fr !important; }
.today-veil--low .pair-leave .today-sheet__wide { grid-column: 1 / -1; }
.today-veil--low .today-sheet__btns button { word-break: auto-phrase; text-wrap: balance; }
</style>
