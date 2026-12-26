<template>
  <!--
    今日の対局のシート(docs/design/today-match-design.mdの5章)。ホームの札・「つぎはこれ」・大会の選択から開く。
    はじめ(曜日を選ぶ)・対局の準備・日程と道のり・ほかの棋士の結果(10章)・分身の結果の5つを、1つの枠で切り替える。どれも閉じればホーム。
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
          <p>毎週1局ずつ、カレンダーどおりに進む大会だよ。はじめは竜王戦、終わったら名人戦。対局の日にホームを開くと、あなたの対局が待っているよ。</p>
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
            <div><span><b>{{ pending.opponent.name }}</b><small>{{ pending.opponent.dan }}<em v-if="between?.rival" class="today-sheet__foe" data-foe-tag>好敵手</em></small></span><span class="today-sheet__tok" aria-hidden="true">{{ pending.opponent.name.slice(0, 1) }}</span></div>
          </div>
          <ol v-if="cells.length && shape !== 'low'" class="today-sheet__cells" :style="{ '--n': cells.length }">
            <li v-for="cell in cells" :key="cell.label" :class="`is-${cell.state}`">{{ cell.label }}<b>{{ CELL_MARKS[cell.state] }}</b></li>
          </ol>
          <p class="today-sheet__stake"><span>勝てば<b>{{ pending.stakes.win }}</b></span><span>負ければ<b>{{ pending.stakes.lose }}</b></span></p>
          <!-- 相手とのあいだの1行: 研究・覚え書き、なければ通算成績(好敵手なら名前の下の札も。docs/design/rival-design.mdの6章)。 -->
          <p v-if="opponentTip" class="today-sheet__hope" data-today-memory>{{ opponentTip }}</p>
          <template v-if="junni && pending.phase === 'junni'">
            <p v-if="shape !== 'low'" class="today-sheet__hope" data-today-outlook>{{ junni.line }}</p>
            <p class="today-sheet__set"><span>いま{{ junni.rows.find(({ you }) => you)?.place }}位</span><button type="button" :aria-expanded="tableOpen" data-today-table-open @click="tableOpen = !tableOpen">{{ tableOpen ? "順位表を閉じる" : "順位表を見る" }}</button></p>
            <JunniTable v-if="tableOpen" :rows="junni.rows" />
          </template>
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
          <p class="today-sheet__when" data-today-when>{{ line }}<small v-if="honor">{{ honor }}</small></p>
          <!-- 次の期の棋戦は、1局目を指すまで選び直せる(11-2)。替わるのはこの期だけ。 -->
          <p v-if="match.other" class="today-sheet__set" data-today-event><span>この期は {{ eventInfo.name }}</span><button type="button" data-today-event-switch @click="emit('event')">{{ match.other }}にする</button></p>
          <ol class="today-sheet__road">
            <li v-for="row in match.road" :key="row.id" :class="`is-${row.state}`">
              <i aria-hidden="true">{{ ROAD_MARKS[row.state] }}</i><span>{{ row.label }}<small>{{ row.note }}</small></span><b>{{ row.text }}</b>
            </li>
          </ol>
          <section v-if="junni" class="today-sheet__field" data-today-junni>
            <h3>{{ junni.title }}<b>{{ junni.note }}</b></h3>
            <JunniTable :rows="junni.rows" />
            <p v-if="junni.line">{{ junni.line }}</p>
          </section>
          <div v-if="!paused && dates.length" class="today-sheet__dates" :style="{ '--n': dates.length }">
            <span v-for="cell in dates" :key="cell.day">{{ cell.label }}<b>{{ dayText(cell.day) }}</b></span>
          </div>
          <p v-if="news" class="today-sheet__set"><span>ほかの棋士の結果</span><button type="button" data-today-news-open @click="emit('news')">見る</button></p>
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

        <!-- ほかの棋士の結果: いま出た1つと、自分の道とのつながり。この期の一覧は、押したときだけ出す(10-5)。 -->
        <div v-else-if="view === 'news' && news" class="today-sheet__body today-sheet__body--news" data-today-news>
          <div class="today-sheet__duel">
            <p>{{ news.day }}<b>{{ news.title }}</b></p>
            <div class="is-win"><i aria-hidden="true">{{ news.versus ? "" : "○" }}</i><b>{{ news.winner.name }}<small>{{ news.winner.dan }}</small></b><span>{{ news.versus ? "挑戦者" : news.score || "勝ち" }}</span></div>
            <div><i aria-hidden="true">{{ news.versus ? "" : "●" }}</i><b>{{ news.loser.name }}<small>{{ news.loser.dan }}</small></b><span v-if="!news.score && !news.versus">負け</span></div>
          </div>
          <div class="today-sheet__link"><p v-for="text in news.lines" :key="text">{{ text }}</p></div>
          <section v-if="news.field" class="today-sheet__field">
            <h3>{{ news.field.title }}<b>{{ news.field.count }}</b></h3>
            <JunniTable v-if="news.field.table" :rows="news.field.table" />
            <ul v-else>
              <li v-for="person in news.field.people" :key="person.id" :class="`is-${person.state}`"><span>{{ person.name }}</span><small v-if="person.note">{{ person.note }}</small></li>
            </ul>
          </section>
          <ol v-if="listOpen" class="today-sheet__list" data-today-news-list>
            <li v-for="item in news.list" :key="item.key"><time>{{ item.day }}</time><span><small>{{ item.title }}</small>{{ item.text }}</span><b v-if="item.score">{{ item.score }}</b></li>
          </ol>
          <div class="today-sheet__btns">
            <button type="button" :aria-expanded="listOpen" data-today-news-all @click="listOpen = !listOpen">{{ listOpen ? "一覧を閉じる" : "結果の一覧" }}</button>
            <button type="button" data-today-detail @click="emit('detail')">日程と道のり</button>
            <button ref="mainButton" type="button" class="today-sheet__go" data-today-back @click="emit('back')">戻る</button>
          </div>
        </div>

        <!-- 分身の結果 -->
        <div v-else-if="view === 'proxy' && match?.proxy" class="today-sheet__body" :class="{ 'today-sheet__body--news': match.proxy.closing }">
          <p data-today-proxy>{{ proxyText(match.proxy) }}</p>
          <section v-if="match.proxy.closing" class="today-sheet__field">
            <h3>順位戦の最後の表</h3>
            <JunniTable :rows="match.proxy.closing.rows" />
          </section>
          <p v-if="match.proxy.closing">{{ match.proxy.closing.text }}</p>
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
import JunniTable from "./JunniTable.vue";
import PregamePicker, { type PickerSection, type PickerValue } from "../parts/PregamePicker.vue";
import type { EngineFactory } from "../../composables/match/analysisEngines";
import type { TodayView } from "../../composables/match/useTodayMatch";
import { dotHeading } from "../../core/home/dot-banner.mjs";
import { dotImage } from "../home/dot-image";
import { describeToday, todaySceneId, todaySceneSeen, todayStatus, TODAY_WORLD_SPREAD } from "../../core/events/today/today-match.mjs";
import { eventOf } from "../../core/events/today/today-events.mjs";
import { describeJunni } from "../../core/events/today/today-junni-view.mjs";
import { describeNews } from "../../core/events/today/today-news-view.mjs";
import { dayText, dayTextLong, deadlineOf, firstWeekday, WEEKDAYS, weekdayOf } from "../../core/events/today/today-schedule.mjs";
import { dateCells, gameCells, proxyNext, proxyText, scheduleLine, sheetTitle } from "../../core/events/today/today-words.mjs";
import { GROUP_MEAN_RATING, WORLD_BASE_RATING } from "../../core/events/ryuo/ryuo-strength.mjs";
import { difficultyName, difficultyOptions, type loadTournamentWorld } from "../../core/world/tournament-world.mjs";
import type { RivalView } from "../../composables/match/useRivals";
import { LEARNING_ASSIST_LIMITS } from "../../core/match/learning-setup.mjs";
import { stageVenue, todayVenueEvent } from "../../core/match/match-stage.mjs";
import { fillScene } from "../../core/story/novel-direction.mjs";
import { parseNovelScript } from "../../core/story/novel-script.mjs";
import { todayProxyRelay } from "../../core/relay/relay-games.mjs";

const props = defineProps<{
  view: Exclude<TodayView, "">;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  /** 相手の、前の対局の研究か覚え書きの1行(なければ空。docs/design/opponent-memory-design.mdの5章)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  memoryTip: (pending: any) => string;
  /** 相手との間柄(好敵手か・通算成績)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rivalView: (pending: any, event: "today") => RivalView;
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
  /** 推しの棋士(いなければ空)。 */
  oshiId: string;
}>();
const emit = defineEmits<{
  close: [];
  back: [];
  detail: [];
  news: [];
  begin: [choice: { weekday: number; now: boolean }];
  play: [];
  "resume-game": [];
  event: [];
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
/** 次の相手との間柄(好敵手か・通算成績)と、札の1行。 */
const between = computed(() => (pending.value ? props.rivalView(pending.value, "today") : null));
const opponentTip = computed(() => (pending.value ? props.memoryTip(pending.value) || between.value?.tip || "" : ""));
const status = computed(() => todayStatus(props.state, props.today));
/** いまの期の棋戦(名前・タイトル)。 */
const eventInfo = computed(() => eventOf(props.state?.run));
const paused = computed(() => status.value.kind === "paused");
const title = computed(() => sheetTitle(props.view, props.state));
const heading = computed(() => dotHeading(title.value));
const headingSrc = computed(() => (props.green ? "" : dotImage(heading.value)));
const headNote = computed(() => {
  if (props.view === "start") return "週に1局の大会";
  if (props.view === "news") return `第${news.value?.no}期 ${news.value?.event}`;
  const no = props.view === "proxy" ? props.state.proxy.no : match.value?.no;
  if (props.view === "proxy") return `第${no}期 ${props.state.proxy.label}`;
  const venue = props.view === "prep" && pending.value?.phase === "finals" ? stageVenue(todayVenueEvent(props.state.run), no, pending.value.gameNo) : "";
  return `第${no}期 ${eventInfo.value.name}${venue ? `　${venue}` : ""}`;
});

// ---- ほかの棋士の結果(まだ1つも出ていなければnull)
const news = computed(() => describeNews(props.state, props.today, { oshiId: props.oshiId }));
const listOpen = ref(false);

// ---- はじめ
const todayWeekday = computed(() => weekdayOf(props.today));
const weekday = ref(todayWeekday.value);
const firstDay = computed(() => firstWeekday(weekday.value, props.today));

// ---- 準備
const cells = computed(() => gameCells(match.value));
const wins = computed(() => (match.value?.marks ?? []).filter(Boolean).length);
const myRole = computed(() => (pending.value?.phase !== "finals" ? "" : match.value?.mode === "defense" ? eventInfo.value.title : "挑戦者"));
const lateText = computed(() => {
  if (status.value.kind === "last") return "延期中。指せるのは今日まで";
  return status.value.kind === "late" ? `延期中。${dayTextLong(deadlineOf(props.state.schedule))}まで指せる。あと${status.value.days}日` : "";
});
const assistText = (value: number) => LEARNING_ASSIST_LIMITS.find((item) => item.value === value)?.label ?? `${value}回`;

// ---- 名人戦の順位戦の表(ほかの棋戦の期はnull)。準備のシートでは、いちばん大きなボタンが下へ押し出されないように、はじめは閉じる
const junni = computed(() => describeJunni(props.state, props.today));
const tableOpen = ref(false);

// ---- 日程
/** 持っているタイトル。竜王と名人の両方なら、並べて出す。 */
const honor = computed(() => {
  const { titles = [], reigns = 0 } = match.value ?? {};
  return titles.length > 1 ? titles.join("・") : reigns ? `${eventInfo.value.title} 通算${reigns}期` : titles[0] ?? "";
});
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
          bottom: { label: eventInfo.value.floor, rating: GROUP_MEAN_RATING[6] }, top: { label: eventInfo.value.title, rating: TOP_RATING }, recommended: props.recommendedDifficulty,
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
/** 竜王・名人の強さの目安(大会の入口と同じ)。 */
const TOP_RATING = 2130;
function pick(key: string, value: PickerValue) {
  if (key === "difficulty") {
    picker.value = "";
    if (Number(value) !== match.value?.settings.difficulty) emit("difficulty", Number(value));
  } else emit("settings", { [key]: key === "coachLevel" ? String(value) : Number(value) });
}

/*
 * 節目の場面(8章の4)。七番勝負の第1局・勝てばタイトルの局・最終局の前に、台本のファイル(src/story/scenes/today-*.md)があれば出す。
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
  listOpen.value = false;
  tableOpen.value = false;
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

<style scoped src="./today-sheet.css"></style>
