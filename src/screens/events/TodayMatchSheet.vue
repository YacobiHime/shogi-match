<template>
  <!--
    今日の対局のシート(docs/design/today-match-design.mdの5章)。ホームの札・「つぎはこれ」・大会の選択から開く。
    はじめ(曜日を選ぶ)・対局の準備・日程と道のり・分身の結果の4つを、1つの枠で切り替える。どれも閉じればホーム。
    紺と橙・あたたかい・青のホームではドットの字と橙の縁、緑のホームでは赤と金の見出し(6章)。
  -->
  <RelayViewer
    v-if="relay"
    ref="relayEl"
    :spec="relay"
    :asset-base-url="assetBaseUrl"
    :engine-factory="relayEngineFactory"
    :compact="compact"
    @close="relay = null"
  />
  <NovelScene v-else-if="scene" ref="sceneEl" :scene="scene.scene" :asset-base-url="assetBaseUrl" @done="finishScene" />
  <div v-else class="today-veil" :class="[`today-veil--${shape}`, green ? 'today-veil--green' : 'today-veil--dot']" data-today-sheet :data-view="view" @click.self="emit('close')">
    <section v-if="!sceneLoading" ref="panel" class="today-sheet" role="dialog" aria-modal="true" aria-labelledby="today-sheet-title">
      <div class="today-sheet__scroll">
        <header class="today-sheet__head">
          <small>{{ headNote }}</small>
          <h2 id="today-sheet-title" :aria-label="title">
            <template v-if="green">{{ title }}</template>
            <img v-else :src="headingSrc" :style="{ '--w': heading.width }" alt="" draggable="false">
          </h2>
        </header>

        <!-- はじめ: 曜日を選ぶだけ。選んだ日が今日なら、そのまま1局目へ(D:3-3 すぐに遊ばせる)。 -->
        <div v-if="view === 'start'" class="today-sheet__body">
          <p>毎週1局ずつ、カレンダーどおりに進む竜王戦だよ。対局の日にホームを開くと、あなたの対局が待っているよ。</p>
          <p id="today-weekday-label" class="today-sheet__ask">毎週 何曜日に指す？</p>
          <div class="today-sheet__days" role="radiogroup" aria-labelledby="today-weekday-label">
            <button v-for="(label, index) in WEEKDAYS" :key="label" type="button" role="radio" :aria-checked="weekday === index" :aria-label="`${label}曜日`" :data-today-weekday="index" @click="weekday = index">{{ label }}</button>
          </div>
          <p class="today-sheet__note">指せなかった週は、次の対局の前の日まで延ばせるよ。曜日はあとで変えられるよ。</p>
          <div class="today-sheet__btns">
            <button ref="mainButton" type="button" class="today-sheet__go" data-today-begin @click="emit('begin', { weekday, now: weekday === todayWeekday })">{{ weekday === todayWeekday ? "今日の1局目へ" : `${dayTextLong(firstDay)}から始める` }}</button>
            <button v-if="weekday !== todayWeekday" type="button" data-today-begin-now @click="emit('begin', { weekday, now: true })">1局目は今日指す</button>
            <button type="button" :class="{ 'today-sheet__wide': weekday === todayWeekday }" data-today-close @click="emit('close')">あとで</button>
          </div>
        </div>

        <!-- 対局の準備 -->
        <div v-else-if="view === 'prep' && pending" class="today-sheet__body">
          <p v-if="lateText" class="today-sheet__till" data-today-till>{{ lateText }}</p>
          <div class="today-sheet__vs">
            <div><span class="today-sheet__tok today-sheet__tok--me" aria-hidden="true">{{ playerName.slice(0, 1) }}</span><span><b>{{ playerName }}</b><small v-if="myRole">{{ myRole }}</small></span></div>
            <strong>{{ cells.length ? `${wins}-${match.marks.length - wins}` : "対" }}</strong>
            <div><span><b>{{ pending.opponent.name }}</b><small>{{ pending.opponent.dan }}</small></span><span class="today-sheet__tok" aria-hidden="true">{{ pending.opponent.name.slice(0, 1) }}</span></div>
          </div>
          <ol v-if="cells.length && shape !== 'low'" class="today-sheet__cells" :style="{ '--n': cells.length }">
            <li v-for="cell in cells" :key="cell.label" :class="`is-${cell.state}`">{{ cell.label }}<b>{{ CELL_MARKS[cell.state] }}</b></li>
          </ol>
          <p class="today-sheet__stake"><span>勝てば<b>{{ pending.stakes.win }}</b></span><span>負ければ<b>{{ pending.stakes.lose }}</b></span></p>
          <p class="today-sheet__set"><span>{{ pending.color === "black" ? "先手" : "後手" }}　閃き{{ assistText(match.settings.hintLimit) }}・待った{{ assistText(match.settings.undoLimit) }}</span><button type="button" data-today-settings @click="picker = 'assist'">変える</button></p>
          <div class="today-sheet__btns">
            <button v-if="suspendedMoves !== null" ref="mainButton" type="button" class="today-sheet__go" data-today-resume @click="emit('resume-game')">対局を再開（{{ suspendedMoves }}手目まで）</button>
            <button v-else ref="mainButton" type="button" class="today-sheet__go" data-today-play @click="emit('play')">対局を始める</button>
            <button type="button" data-today-detail @click="emit('detail')">日程と道のり</button>
            <button type="button" data-today-close @click="emit('close')">あとで</button>
          </div>
        </div>

        <!-- 日程と道のり -->
        <div v-else-if="view === 'detail' && match" class="today-sheet__body today-sheet__body--road">
          <p class="today-sheet__when" data-today-when>{{ line }}<small v-if="match.reigns">竜王 通算{{ match.reigns }}期</small></p>
          <ol class="today-sheet__road">
            <li v-for="row in match.road" :key="row.id" :class="`is-${row.state}`">
              <i aria-hidden="true">{{ ROAD_MARKS[row.state] }}</i><span>{{ row.label }}<small>{{ row.note }}</small></span><b>{{ row.text }}</b>
            </li>
          </ol>
          <div v-if="!paused && dates.length" class="today-sheet__dates" :style="{ '--n': dates.length }">
            <span v-for="cell in dates" :key="cell.day">{{ cell.label }}<b>{{ dayText(cell.day) }}</b></span>
          </div>
          <div class="today-sheet__set">
            <span>毎週 {{ WEEKDAYS[match.schedule.weekday] }}曜日が対局日</span>
            <button type="button" :aria-expanded="weekdayOpen" data-today-weekday-open @click="weekdayOpen = !weekdayOpen">曜日を変える</button>
          </div>
          <div v-if="weekdayOpen" class="today-sheet__days" role="radiogroup" aria-label="対局の曜日">
            <button v-for="(label, index) in WEEKDAYS" :key="label" type="button" role="radio" :aria-checked="match.schedule.weekday === index" :aria-label="`${label}曜日`" :data-today-weekday="index" @click="emit('weekday', index)">{{ label }}</button>
          </div>
          <p class="today-sheet__set" data-today-difficulty><span>相手の強さ　難易度 {{ difficultyName(match.settings.difficulty) }}</span><button type="button" data-today-difficulty-open @click="picker = 'difficulty'">変える</button></p>
          <p class="today-sheet__set">
            <span>{{ paused ? "お休み中。再開は今日から" : "忙しいときは止めておける" }}</span>
            <button v-if="paused" type="button" data-today-unpause @click="emit('unpause')">再開する</button>
            <button v-else type="button" data-today-pause @click="emit('pause')">しばらく休む</button>
          </p>
          <div class="today-sheet__btns"><button ref="mainButton" type="button" class="today-sheet__go" data-today-back @click="emit('back')">戻る</button></div>
        </div>

        <!-- 分身の結果 -->
        <div v-else-if="view === 'proxy' && match?.proxy" class="today-sheet__body">
          <p data-today-proxy>{{ proxyText(match.proxy) }}</p>
          <div class="today-sheet__btns">
            <button ref="mainButton" type="button" class="today-sheet__go" data-today-next @click="emit('proxy-next', onward.view)">{{ onward.label }}</button>
            <button type="button" data-today-relay @click="relay = todayProxyRelay(match.proxy)">棋譜を見る</button>
            <button type="button" data-today-close @click="emit('close')">あとで</button>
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
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, watch } from "vue";
import PregamePicker, { type PickerSection, type PickerValue } from "../parts/PregamePicker.vue";
import type { EngineFactory } from "../../composables/match/analysisEngines";
import type { TodayView } from "../../composables/match/useTodayMatch";
import { dotHeading } from "../../core/home/dot-banner.mjs";
import { dotImage } from "../home/dot-image";
import { describeToday, todaySceneId, todaySceneSeen, todayStatus, TODAY_WORLD_SPREAD } from "../../core/events/today/today-match.mjs";
import { dayText, dayTextLong, deadlineOf, firstWeekday, WEEKDAYS, weekdayOf } from "../../core/events/today/today-schedule.mjs";
import { dateCells, gameCells, proxyNext, proxyText, scheduleLine, sheetTitle } from "../../core/events/today/today-words.mjs";
import { GROUP_MEAN_RATING, WORLD_BASE_RATING } from "../../core/events/ryuo/ryuo-strength.mjs";
import { difficultyName, difficultyOptions, type loadTournamentWorld } from "../../core/world/tournament-world.mjs";
import { LEARNING_ASSIST_LIMITS } from "../../core/match/learning-setup.mjs";
import { stageVenue } from "../../core/match/match-stage.mjs";
import { fillScene } from "../../core/story/novel-direction.mjs";
import { parseNovelScript } from "../../core/story/novel-script.mjs";
import { todayProxyRelay } from "../../core/relay/relay-games.mjs";

const props = defineProps<{
  view: Exclude<TodayView, "">;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  today: string;
  /** 緑のホームか(見出しの作りが変わる)。 */
  green: boolean;
  /** ホームの形(縦・横・背の低い横)。 */
  shape: "tall" | "wide" | "low";
  assetBaseUrl: string;
  playerName: string;
  /** 中断している今日の対局の手数(なければnull)。 */
  suspendedMoves: number | null;
  world: ReturnType<typeof loadTournamentWorld>;
  userLevel: number;
  recommendedDifficulty: number;
  relayEngineFactory: () => Promise<EngineFactory>;
  compact: boolean;
}>();
const emit = defineEmits<{
  close: [];
  back: [];
  detail: [];
  begin: [choice: { weekday: number; now: boolean }];
  play: [];
  "resume-game": [];
  weekday: [weekday: number];
  pause: [];
  unpause: [];
  settings: [change: { coachLevel?: string; hintLimit?: number; undoLimit?: number }];
  difficulty: [difficulty: number];
  "proxy-next": [view: "prep" | "detail"];
  "scene-seen": [id: string];
  "lazy-error": [error: unknown];
}>();

const CELL_MARKS = { win: "○", loss: "●", now: "次", later: "-" } as const;
const ROAD_MARKS: { [state: string]: string } = { done: "✓", now: "▶", later: "・" };

const lazy = (loader: () => Promise<unknown>) => defineAsyncComponent({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  loader: loader as () => Promise<any>,
  onError(error, _retry, fail) {
    emit("lazy-error", error);
    fail();
  },
});
const RelayViewer = lazy(() => import("../relay/RelayViewer.vue"));
const NovelScene = lazy(() => import("../parts/NovelScene.vue"));

const match = computed(() => describeToday(props.state));
const pending = computed(() => match.value?.pending ?? null);
const status = computed(() => todayStatus(props.state, props.today));
const paused = computed(() => status.value.kind === "paused");
const title = computed(() => sheetTitle(props.view, props.state));
const heading = computed(() => dotHeading(title.value));
const headingSrc = computed(() => (props.green ? "" : dotImage(heading.value)));
const headNote = computed(() => {
  if (props.view === "start") return "週に1局の竜王戦";
  const no = props.view === "proxy" ? props.state.proxy.no : match.value?.no;
  if (props.view === "proxy") return `第${no}期 ${props.state.proxy.label}`;
  const venue = props.view === "prep" && pending.value?.phase === "finals" ? stageVenue("today", no, pending.value.gameNo) : "";
  return `第${no}期 竜王戦${venue ? `　${venue}` : ""}`;
});

// ---- はじめ
const todayWeekday = computed(() => weekdayOf(props.today));
const weekday = ref(todayWeekday.value);
const firstDay = computed(() => firstWeekday(weekday.value, props.today));

// ---- 準備
const cells = computed(() => gameCells(match.value));
const wins = computed(() => (match.value?.marks ?? []).filter(Boolean).length);
const myRole = computed(() => (pending.value?.phase !== "finals" ? "" : match.value?.mode === "defense" ? "竜王" : "挑戦者"));
const lateText = computed(() => {
  if (status.value.kind === "last") return "延期中。指せるのは今日まで";
  return status.value.kind === "late" ? `延期中。${dayTextLong(deadlineOf(props.state.schedule))}まで指せる。あと${status.value.days}日` : "";
});
const assistText = (value: number) => LEARNING_ASSIST_LIMITS.find((item) => item.value === value)?.label ?? `${value}回`;

// ---- 日程
const line = computed(() => (match.value ? scheduleLine(props.state, props.today) : ""));
const dates = computed(() => dateCells(match.value));
const weekdayOpen = ref(false);

// ---- 分身の結果
const onward = computed(() => proxyNext(props.state, props.today));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const relay = shallowRef<any>(null);
const relayEl = ref<{ goBack?: () => boolean } | null>(null);

// ---- 選択シート(大会の入口と同じもの)
const picker = ref<"" | "assist" | "difficulty">("");
const COACH_OPTIONS = [{ value: "off", label: "なし" }, { value: "encourage", label: "応援のみ" }, { value: "detailed", label: "詳しい助言" }];
const pickerConfig = computed<{ title: string; sections: PickerSection[]; note: string } | null>(() => {
  const settings = match.value?.settings;
  if (!settings || !picker.value) return null;
  if (picker.value === "difficulty") {
    return {
      title: "難易度を変える", note: "選び直すと、次の対局から強さが変わるよ。ここまでの勝ち負けはそのまま。選んだ世界は、ほかの大会でも使うよ。",
      sections: [{
        key: "difficulty", value: settings.difficulty,
        groups: [{ options: difficultyOptions({
          stored: props.world, playerLevel: props.userLevel, base: WORLD_BASE_RATING, spread: TODAY_WORLD_SPREAD,
          bottom: { label: "6組", rating: GROUP_MEAN_RATING[6] }, top: { label: "竜王", rating: TOP_RATING }, recommended: props.recommendedDifficulty,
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
      { key: "coachLevel", label: "やこび姫の助言", value: settings.coachLevel, groups: [{ options: COACH_OPTIONS }] },
    ],
  };
});
/** 竜王の強さの目安(竜王戦の入口と同じ)。 */
const TOP_RATING = 2130;
function pick(key: string, value: PickerValue) {
  if (key === "difficulty") {
    picker.value = "";
    if (Number(value) !== match.value?.settings.difficulty) emit("difficulty", Number(value));
  } else emit("settings", { [key]: key === "coachLevel" ? String(value) : Number(value) });
}

/*
 * 節目の場面(8章の4)。七番勝負の第1局・勝てば竜王の局・最終局の前に、台本のファイル(src/story/scenes/today-*.md)があれば出す。
 * 台本はユーザーが書く。ファイルがない局は、そのまま準備を出す。
 */
const SCENE_FILES = import.meta.glob("../../story/scenes/today-*.md", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;
const sceneFile = (id: string) => `../../story/scenes/${id}.md`;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const scene = shallowRef<{ id: string; scene: any } | null>(null);
const sceneEl = ref<{ goBack?: () => boolean } | null>(null);
const dueScene = computed(() => {
  if (props.view !== "prep" || props.suspendedMoves !== null) return "";
  const id = todaySceneId(props.state?.run);
  return id && Object.hasOwn(SCENE_FILES, sceneFile(id)) && !todaySceneSeen(props.state, id) ? id : "";
});
const sceneLoading = ref(false);
watch(dueScene, async (id) => {
  if (!id) return;
  sceneLoading.value = true;
  try {
    const parsed = parseNovelScript(await SCENE_FILES[sceneFile(id)]());
    if (!parsed.problems.some(({ level }: { level: string }) => level === "error")) scene.value = { id, scene: fillScene(parsed.scene, { playerName: props.playerName, vars: { opponent: pending.value?.opponent?.name ?? "" } }) };
  } catch (error) {
    // 場面が読めなくても、対局には進める。
    emit("lazy-error", error);
  }
  sceneLoading.value = false;
}, { immediate: true });
function finishScene() {
  if (scene.value) emit("scene-seen", scene.value.id);
  scene.value = null;
}

// 開いたとき・切り替えたときは、いちばん大きなボタンへ(Enterで進める)。
const panel = ref<HTMLElement | null>(null);
const mainButton = ref<HTMLButtonElement | null>(null);
watch([() => props.view, scene, relay, sceneLoading], async () => {
  weekdayOpen.value = false;
  await nextTick();
  if (!panel.value) return;
  panel.value.querySelector(".today-sheet__scroll")?.scrollTo({ top: 0 });
  mainButton.value?.focus({ preventScroll: true });
}, { immediate: true });

/** 戻る操作。重ねて開いたもの(中継・場面のログ・選択シート)から閉じる。なければfalse(シートを閉じるのは呼んだ側)。 */
function goBack() {
  if (relay.value) {
    if (!relayEl.value?.goBack?.()) relay.value = null;
    return true;
  }
  if (scene.value) return Boolean(sceneEl.value?.goBack?.());
  if (picker.value) {
    picker.value = "";
    return true;
  }
  return false;
}
defineExpose({ goBack });
</script>

<style scoped>
.today-veil { position: absolute; z-index: 90; inset: 0; display: grid; align-items: end; justify-items: center; padding-top: 24px; background: #0b141cb8; animation: today-fade 0.18s; }
.today-veil--wide, .today-veil--low { align-items: center; padding: 12px; }
@keyframes today-fade { from { opacity: 0; } }
.today-sheet { display: flex; width: 100%; max-width: 640px; min-height: 0; max-height: 100%; color: #fffcf5; background: #1d303f; font-size: 15px; line-height: 1.5; animation: today-rise 0.24s cubic-bezier(0.2, 1, 0.4, 1); }
@keyframes today-rise { from { translate: 0 40px; opacity: 0; } }
.today-sheet__scroll { flex: 1; min-width: 0; overflow-y: auto; overscroll-behavior: contain; background: #1d303f; }
.today-sheet__head { padding: 14px 16px 12px; text-align: center; background: #2b465b; }
.today-sheet__head small { display: block; font-size: 13px; font-weight: 700; }
.today-sheet__head h2 { margin: 6px 0 2px; line-height: 1.2; }
.today-sheet__head h2 img { display: block; width: calc(var(--w) * 1.5px); max-width: 100%; margin: 0 auto; image-rendering: pixelated; }
.today-sheet__body { display: grid; gap: 12px; padding: 14px 16px calc(16px + env(safe-area-inset-bottom, 0px)); }
.today-sheet p, .today-sheet ol { margin: 0; padding: 0; list-style: none; }
.today-sheet__ask { font-size: 17px; font-weight: 900; }
.today-sheet__note { color: #d8d0ff; font-size: 13px; }

.today-sheet button { min-width: 44px; min-height: 44px; padding: 0 16px; border: 2px solid #6d8496; border-radius: 0; color: #fffcf5; background: #2b465b; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
/* 触れたときも、橙の面のボタンは橙のまま(対局画面の決まりの灰色の上では、暗い字が読みにくい)。 */
@media (hover: hover) {
  .shogi-game .today-sheet :is(.today-sheet__go, [aria-pressed="true"], [aria-checked="true"]):not(:disabled):hover { border-color: #fffcf5; background-color: #f6b968; }
}
.today-sheet button:active { translate: 0 2px; }
.today-sheet button:focus-visible { outline: 3px solid #fffcf5; outline-offset: 2px; }
.today-sheet__btns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.today-sheet__wide { grid-column: 1 / -1; }
.today-sheet .today-sheet__go { grid-column: 1 / -1; min-height: 58px; border: 4px solid #fffcf5; color: #1d303f; background: #f1a54d; font-size: 20px; font-weight: 900; }
.today-sheet .today-sheet__go:focus-visible { outline-color: #f1a54d; }
.today-sheet__days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
.today-sheet .today-sheet__days button { min-width: 0; min-height: 48px; padding: 0; font-size: 17px; font-weight: 900; }
.today-sheet .today-sheet__days [aria-checked="true"] { border-color: #fffcf5; color: #1d303f; background: #f1a54d; }

.today-sheet__till { padding: 8px 12px; color: #97400a; background: #fffcf5; font-size: 14px; font-weight: 900; text-align: center; }
.today-sheet p.today-sheet__till { padding: 8px 12px; }
.today-sheet__vs { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; }
.today-sheet__vs > div { display: flex; min-width: 0; align-items: center; gap: 10px; }
.today-sheet__vs > div > span:not(.today-sheet__tok) { min-width: 0; }
.today-sheet__vs > div:last-child { justify-content: flex-end; text-align: right; }
.today-sheet__vs b { display: block; overflow-wrap: anywhere; font-size: 17px; line-height: 1.25; }
.today-sheet__vs small { color: #d8d0ff; font-size: 13px; }
.today-sheet__vs strong { font-size: 34px; line-height: 1; }
.today-sheet__tok { display: grid; flex: none; place-items: center; width: 48px; height: 48px; border: 2px solid #fffcf5; color: #1d303f; background: #f1a54d; font-size: 25px; font-weight: 900; }
.today-sheet__tok--me { border: 0; background: #fffcf5; clip-path: polygon(50% 0, 88% 18%, 100% 100%, 0 100%, 12% 18%); }
.today-sheet__cells { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 5px; }
.today-sheet__cells li { display: grid; justify-items: center; padding: 4px 0; background: #2b465b; font-size: 12px; line-height: 1.35; }
.today-sheet__cells b { color: #f1a54d; font-size: 18px; }
.today-sheet__cells .is-loss b { color: #b9c7d2; }
.today-sheet__cells .is-later { outline: 1px dashed #6d8496; outline-offset: -1px; color: #b9c7d2; background: none; }
.today-sheet__cells .is-later b { color: #b9c7d2; }
.today-sheet__cells .is-now, .today-sheet__cells .is-now b { color: #1d303f; background: #f1a54d; }
.today-sheet__stake { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 14px; }
.today-sheet__stake span { padding: 6px 10px; border-left: 4px solid #f1a54d; background: #2b465b; }
.today-sheet__stake span + span { border-color: #7d93a4; }
.today-sheet__stake b { display: block; font-size: 15px; }
.today-sheet__set { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 14px; }
.today-sheet__set button { flex: none; white-space: nowrap; }

.today-sheet__when { font-size: 16px; font-weight: 900; }
.today-sheet__when small { margin-left: 1em; color: #d8d0ff; font-size: 13px; }
.today-sheet__road { display: grid; gap: 6px; }
.today-sheet__road li { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 12px; background: #2b465b; }
.today-sheet__road i { color: #8fd18a; font-style: normal; font-weight: 900; }
.today-sheet__road small { display: block; color: #d8d0ff; font-size: 13px; }
.today-sheet__road .is-later { outline: 1px dashed #6d8496; outline-offset: -1px; color: #d3dde4; background: none; }
.today-sheet__road .is-later i { color: #6d8496; }
.today-sheet__road .is-now, .today-sheet__road .is-now :is(i, small) { color: #1d303f; background: #f1a54d; }
.today-sheet__dates { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 6px; }
.today-sheet__dates span { padding: 6px 2px; background: #2b465b; font-size: 13px; line-height: 1.4; text-align: center; }
.today-sheet__dates b { display: block; font-size: 16px; }

/* 紺と橙: ドットの角を落とした橙の縁(背景の札と同じベタ塗り)。 */
.today-veil--dot .today-sheet { border-top: 4px solid #f1a54d; }
.today-veil--dot:is(.today-veil--wide, .today-veil--low) .today-sheet { border: 0; padding: 4px; background: #f1a54d; clip-path: polygon(4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px), 0 4px, 4px 4px); }

/* 緑: 赤と金の見出し(見本のまま)。 */
.today-veil--green .today-sheet__head { padding-top: 11px; border-top: 3px solid #e9b75b; border-bottom: 3px solid #e9b75b; background: linear-gradient(#a92a2b, #6d1417); }
.today-veil--green .today-sheet__head small { color: #ffe3a1; }
.today-veil--green .today-sheet__head h2 { margin: 2px 0; font: 800 28px/1.2 "Hiragino Mincho ProN", "Yu Mincho", "Shippori Mincho B1", serif; }
.today-veil--green.today-veil--wide .today-sheet { border: 3px solid #d99a35; }
.today-veil--green.today-veil--wide .today-sheet__head { border-top: 0; }
.today-veil--green .today-sheet .today-sheet__go { border: 0; border-bottom: 5px solid #b86f1c; }
.today-veil--green .today-sheet__tok:not(.today-sheet__tok--me) { background: #d9b95f; }
.today-veil--green :is(.today-sheet__cells, .today-sheet__road) .is-now { outline: 2px solid #f1a54d; outline-offset: -2px; color: #fffcf5; background: #6d1417; }
.today-veil--green :is(.today-sheet__cells, .today-sheet__road) .is-now :is(b, i) { color: #ffd77a; background: none; }
.today-veil--green .today-sheet__road .is-now small { color: #d8d0ff; background: none; }
.today-veil--green .today-sheet__road .is-now b { color: #fffcf5; }

/* 背の低い横(スマホの横)。縦の余白を詰め、道のりとボタンを横に並べる。 */
.today-veil--low .today-sheet__head { padding: 6px; }
.today-veil--low .today-sheet__head h2 { margin: 2px 0; }
.today-veil--low .today-sheet__head h2 img { width: calc(var(--w) * 1px); }
.today-veil--low .today-sheet__body { gap: 8px; padding: 8px 14px 10px; }
.today-veil--low .today-sheet__body--road { grid-template-columns: 1fr 1fr; gap: 6px 16px; }
.today-veil--low .today-sheet__body--road > :is(.today-sheet__when, .today-sheet__road, .today-sheet__dates, .today-sheet__days, .today-sheet__btns) { grid-column: 1 / -1; }
.today-veil--low .today-sheet__road { grid-template-columns: 1fr 1fr; }
.today-veil--low .today-sheet__road li { padding: 4px 10px; }
.today-veil--low .today-sheet .today-sheet__go { min-height: 48px; }
.today-veil--low .today-sheet__body:not(.today-sheet__body--road) .today-sheet__btns { grid-template-columns: 1fr 1fr 2fr; }
.today-veil--low .today-sheet__body:not(.today-sheet__body--road) .today-sheet__go { grid-column: auto; order: 3; }
.today-veil--low .today-sheet__wide { grid-column: 1 / 3; }
/* 日程は背が足りず縦に送る。「戻る」はいつも下に見せる。 */
.today-veil--low .today-sheet__body--road .today-sheet__btns { position: sticky; bottom: -10px; margin: 0 -14px -10px; padding: 6px 14px 10px; background: #1d303f; }
.today-veil--low .today-sheet__go { word-break: auto-phrase; text-wrap: balance; }

.today-sheet__picker :deep(.pregame-picker) { position: fixed; z-index: 200; }
@media (prefers-reduced-motion: reduce) {
  .today-veil, .today-sheet { animation: none; }
}
</style>
