<template>
  <!--
    ノベルの場面(docs/design/novel-scene-design.md。台本の形はdocs/design/team-battle-design.mdの6章)。後の物語モードでも使う。
    押す(クリック・Enter・Space・→・ホイールの下)と、文の出かけは全部出し、出ていれば次の行。
    窓の操作の帯: ログ(読み返し)・オート・隠す・設定(文字とオートの速さ)。右上の「飛ばす」は、まだ読んでいない場面ならあらすじを見せる。
    Ctrlを押している間は読んだ行を早送り、右クリック・Hで窓を隠す、↑・ホイールの上でログ(4-2)。
    選択肢のある行(choices)は、文が出きったら答えのボタンを出し、選ぶと返しの行が続く(将棋まつりのトークショー)。
  -->
  <div
    ref="root"
    class="novel"
    :class="[`novel--${scene.background}`, { 'novel--hidden': hidden, 'novel--choosing': choosing, 'novel--quake': screenFx === 'quake' }]"
    role="dialog"
    aria-modal="true"
    :aria-label="scene.title"
    tabindex="-1"
    data-novel
    @click="onScreenClick"
    @keydown="onKeydown"
    @keyup="onKeyup"
    @wheel="onWheel"
    @contextmenu.prevent="onContextMenu"
    @blur="stopFastForward"
  >
    <p class="novel__place" :class="{ 'novel__place--intro': placeIntro }" aria-hidden="true" data-novel-place>
      <span class="novel__place-text">{{ scene.title }}</span>
    </p>
    <!--
      背景と立ち絵の層(12章)。背景は重ねて替わり、色(回想・暗く)は層ぜんたいに掛ける。揺れもこの層だけ(文は揺らさない。G:3-2)。
      立ち絵は上半身を映す: 頭から腰(絵の高さの47%)を窓の上に出し、下は窓の後ろへ(7章)。
    -->
    <div class="novel__world" :class="`novel__world--${stage.tone}`" aria-hidden="true">
      <Transition name="novel-bg">
        <div :key="stage.bg" class="novel__bg" :style="{ background: novelBackground(stage.bg) }" />
      </Transition>
      <div
        class="novel__stage"
        :class="{ 'novel__stage--pair': castView.length === 2, 'novel__stage--trio': castView.length >= 3 }"
        :style="{ '--aspect': stageAspect }"
      >
        <TransitionGroup name="novel-actor">
          <div
            v-for="person in castView"
            :key="person.who"
            class="novel__person"
            :class="[
              `novel__person--${person.seat}`,
              {
                'novel__person--active': person.who === line.who,
                'novel__person--quiet': line.who !== 'narration' && person.who !== line.who,
                'novel__person--hop': person.who === hopWho,
                'novel__person--enter': entering,
              },
            ]"
            :style="{ '--scale': person.scale, '--ratio': person.ratio, '--from-x': person.fromX }"
            :data-novel-person="person.who"
          >
            <img
              class="novel__figure"
              :class="actNow[person.who] ? `novel__figure--${actNow[person.who]}` : ''"
              :src="person.src"
              :srcset="person.srcset"
              sizes="(orientation: portrait) 70vw, 40vw"
              alt=""
              draggable="false"
            >
            <span v-if="emoteNow[person.who]" :key="`${person.who}-${emoteKey}`" class="novel__emote" :class="`novel__emote--${emoteNow[person.who]}`" data-novel-emote>{{ emoteGlyph(emoteNow[person.who]) }}</span>
          </div>
        </TransitionGroup>
      </div>
    </div>
    <!-- 画面の効果(光る・暗転)。押すのは止めない(pointer-events: none) -->
    <div v-if="screenFx === 'flash' || screenFx === 'blackout'" :key="fxKey" class="novel__fx" :class="`novel__fx--${screenFx}`" aria-hidden="true" data-novel-fx />
    <div v-if="choosing && !hidden" class="novel__choices" role="group" :aria-label="TEXT.choicesLabel" data-novel-choices @click.stop>
      <button
        v-for="(choice, at) in line.choices"
        :key="at"
        ref="choiceButtons"
        type="button"
        class="novel__choice"
        :data-novel-choice="at"
        @click.stop="choose(at)"
      ><span class="novel__choice-no" aria-hidden="true">{{ at + 1 }}</span>{{ choice.label }}</button>
    </div>
    <!-- 窓は隠しても場所を残す(立ち絵の大きさを変えない) -->
    <div class="novel__box" :class="{ 'novel__box--hidden': hidden }" :style="{ '--who': tagColor(line.who) }" data-novel-box>
      <!-- 名前の札: 駒の印と名前。地の文でも行を取っておき、窓の高さを変えない -->
      <p class="novel__name" :class="[`novel__name--${line.who}`, { 'novel__name--empty': !line.name }]" :aria-hidden="!line.name"><span class="novel__name-piece" aria-hidden="true" />{{ line.name || "　" }}</p>
      <!-- まだ出していない字も透明で先に置き、折り返しを最初から決める(文が動かない。4-1) -->
      <p class="novel__text" :class="[{ 'novel__text--narration': line.who === 'narration' }, lineStyle.size ? `novel__text--${lineStyle.size}` : '']" aria-hidden="true"><span>{{ shown }}</span><span class="novel__rest">{{ rest }}</span></p>
      <p class="novel__sr" aria-live="polite">{{ liveText }}</p>
      <div class="novel__footer">
        <span v-if="autoWaiting" :key="autoKey" class="novel__auto-line" :style="{ animationDuration: `${autoMs}ms` }" aria-hidden="true" />
        <div class="novel__bar" role="toolbar" :aria-label="TEXT.toolsLabel" @click.stop="onBarClick">
          <button type="button" class="novel__tool" data-novel-log @click="openLog">{{ TEXT.log }}</button>
          <button type="button" class="novel__tool" :class="{ 'novel__tool--on': autoOn }" :aria-pressed="autoOn" data-novel-auto @click="toggleAuto">{{ TEXT.auto }}</button>
          <button type="button" class="novel__tool" data-novel-hide @click="toggleHide">{{ TEXT.hide }}</button>
          <button type="button" class="novel__tool" data-novel-settings @click="openSettings">{{ TEXT.settings }}</button>
        </div>
        <span class="novel__next" :class="{ 'novel__next--shown': complete && !choosing }" aria-hidden="true" data-novel-next><span class="novel__next-piece" />{{ isLast ? TEXT.end : TEXT.next }}</span>
      </div>
    </div>
    <button v-show="!hidden" type="button" class="novel__skip" data-novel-skip @click.stop="clickSound('tool'); requestSkip()">{{ TEXT.skip }}</button>
    <p v-if="hidden" class="novel__hidden-hint" aria-live="polite">{{ TEXT.hiddenHint }}</p>

    <!-- 読み返し(ログ) -->
    <div v-if="logOpen" class="novel__sheet" role="dialog" aria-modal="true" :aria-label="TEXT.logTitle" data-novel-log-sheet @click.stop="onBackdrop($event, closeOverlay)" @keydown.stop="onSheetKey">
      <div class="novel__panel novel__panel--log">
        <div class="novel__panel-head">
          <h2 class="novel__panel-title">{{ TEXT.logTitle }}</h2>
          <button ref="sheetClose" type="button" class="novel__tool" data-novel-log-close @click="closeOverlay">{{ TEXT.close }}</button>
        </div>
        <ol ref="logList" class="novel__log">
          <li v-if="!backlog.length" class="novel__log-empty">{{ TEXT.logEmpty }}</li>
          <li v-for="(entry, at) in backlog" :key="at" class="novel__log-entry" :style="{ '--who': whoColor(entry.who) }">
            <p v-if="entry.name" class="novel__log-name">{{ entry.name }}</p>
            <p class="novel__log-text" :class="{ 'novel__log-text--narration': entry.who === 'narration' }">{{ entry.text }}</p>
            <p v-if="entry.picked" class="novel__log-picked">{{ TEXT.pickedPrefix }}{{ entry.picked }}</p>
          </li>
        </ol>
      </div>
    </div>

    <!-- 読み方の設定 -->
    <div v-if="settingsOpen" class="novel__sheet" role="dialog" aria-modal="true" :aria-label="TEXT.settingsTitle" data-novel-settings-sheet @click.stop="onBackdrop($event, closeOverlay)" @keydown.stop="onSheetKey">
      <div class="novel__panel">
        <div class="novel__panel-head">
          <h2 class="novel__panel-title">{{ TEXT.settingsTitle }}</h2>
          <button ref="sheetClose" type="button" class="novel__tool" data-novel-settings-close @click="closeOverlay">{{ TEXT.close }}</button>
        </div>
        <p class="novel__setting-label">{{ TEXT.textSpeed }}</p>
        <div class="novel__options" role="group" :aria-label="TEXT.textSpeed">
          <button
            v-for="(speed, id) in TEXT_SPEEDS"
            :key="id"
            type="button"
            class="novel__option"
            :class="{ 'novel__option--on': settings.text === id }"
            :aria-pressed="settings.text === id"
            :data-novel-text-speed="id"
            @click="setSetting({ text: id })"
          >{{ speed.label }}</button>
        </div>
        <p class="novel__setting-label">{{ TEXT.autoSpeed }}</p>
        <div class="novel__options" role="group" :aria-label="TEXT.autoSpeed">
          <button
            v-for="(speed, id) in AUTO_SPEEDS"
            :key="id"
            type="button"
            class="novel__option"
            :class="{ 'novel__option--on': settings.auto === id }"
            :aria-pressed="settings.auto === id"
            :data-novel-auto-speed="id"
            @click="setSetting({ auto: id })"
          >{{ speed.label }}</button>
        </div>
        <p class="novel__setting-label">{{ TEXT.voice }}</p>
        <div class="novel__options" role="group" :aria-label="TEXT.voice">
          <button
            v-for="(style, id) in VOICE_STYLES"
            :key="id"
            type="button"
            class="novel__option"
            :class="{ 'novel__option--on': settings.voice === id }"
            :aria-pressed="settings.voice === id"
            :data-novel-voice="id"
            @click="setSetting({ voice: id }); previewVoice()"
          >{{ style.label }}</button>
        </div>
        <p class="novel__setting-label">{{ TEXT.volume }}</p>
        <div class="novel__options" role="group" :aria-label="TEXT.volume">
          <button
            v-for="(level, id) in VOICE_VOLUMES"
            :key="id"
            type="button"
            class="novel__option"
            :class="{ 'novel__option--on': settings.volume === id }"
            :aria-pressed="settings.volume === id"
            :data-novel-volume="id"
            :disabled="settings.voice === 'off'"
            @click="setSetting({ volume: id }); previewVoice()"
          >{{ level.label }}</button>
        </div>
        <p class="novel__note" data-novel-voice-note>{{ TEXT.voiceNote }}</p>
        <p class="novel__keys">{{ TEXT.keysNote }}</p>
      </div>
    </div>

    <!-- 飛ばす前のあらすじ(まだ読んでいない場面だけ。4-2) -->
    <div v-if="summaryOpen" class="novel__sheet" role="dialog" aria-modal="true" :aria-label="TEXT.summaryTitle" data-novel-summary @click.stop="onBackdrop($event, closeOverlay)" @keydown.stop="onSheetKey">
      <div class="novel__panel">
        <h2 class="novel__panel-title">{{ TEXT.summaryTitle }}</h2>
        <p class="novel__summary">{{ scene.summary }}</p>
        <p v-if="hasChoices" class="novel__summary-note">{{ TEXT.choiceSkipNote }}</p>
        <div class="novel__panel-actions">
          <button type="button" class="novel__option" data-novel-keep-reading @click="closeOverlay">{{ TEXT.keepReading }}</button>
          <button ref="sheetClose" type="button" class="novel__option novel__option--go" data-novel-skip-now @click="finish">{{ TEXT.skipNow }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { portraitAspect, portraitScale, portraitUrl } from "../../core/events/team/team-story.mjs";
import { EMOTE_MS, NOVEL_EMOTES, NOVEL_SCREEN, lineDirection, lineMotionMs, lineStartDelayMs, speedFactor, stageAt } from "../../core/story/novel-direction.mjs";
import { sfxPlan } from "../../core/story/novel-sound.mjs";
import {
  AUTO_SPEEDS,
  FAST_FORWARD_MS,
  NOVEL_UI_TEXT as TEXT,
  PLACE_CARD_MS,
  TEXT_SPEEDS,
  autoWaitMs,
  backlogEntries,
  charDelayMs,
  faceChangedAt,
  isLineRead,
  lineKey,
  loadNovelRead,
  loadNovelSettings,
  markLineRead,
  novelBackground,
  saveNovelRead,
  saveNovelSettings,
  shouldShowSummary,
} from "../../core/story/novel-ui.mjs";
import { VOICE_STYLES, VOICE_VOLUMES, blipPlan, clickPlan } from "../../core/story/novel-sound.mjs";
import { createNovelAudio } from "../../audio/novel-audio";

type SceneChoice = { label: string; value?: string; reply?: SceneLine[] };
/** 行。演出の欄(act・emote・enter・bgなど)はcore/story/novel-direction.mjsのDIRECTION_KEYS(12章)。 */
type SceneLine = { who: string; face: string; name: string; text: string; choices?: SceneChoice[]; [direction: string]: unknown };
type Scene = { id: string; title: string; summary?: string; background: string; cast: string[]; start?: string[]; lines: SceneLine[] };
type NovelSettings = ReturnType<typeof loadNovelSettings>;

/** startAtは、はじめに見せる行の番号(試し読みのページの「この行から」)。 */
const props = defineProps<{ scene: Scene; assetBaseUrl: string; startAt?: number }>();
const emit = defineEmits<{ done: []; choose: [payload: { line: number; choice: number; value: string }] }>();

/** 話す人の色。ログ(暗い地)は淡い色、名前の札の駒の印と帯(明るい地)は濃い色(4-1・7章)。 */
const WHO_COLORS: Record<string, string> = { hanane: "#9ed8c0", momoka: "#ffb3c6", you: "#ffd59a", host: "#c3ccd4" };
const TAG_COLORS: Record<string, string> = { hanane: "#3f8f76", momoka: "#d9577f", you: "#c98523", host: "#6d7c89" };
const whoColor = (who: string) => WHO_COLORS[who] ?? "#fffcf4";
const tagColor = (who: string) => TAG_COLORS[who] ?? "#8a6a43";
/** 表情が変わったときの跳ね(ミリ秒。4-3)。 */
const HOP_MS = 240;
/** ホイールを続けて回したときに、1回として数える間(ミリ秒)。 */
const WHEEL_GAP_MS = 280;

const storage = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

const root = ref<HTMLElement | null>(null);
const choiceButtons = ref<HTMLButtonElement[]>([]);
const sheetClose = ref<HTMLButtonElement | null>(null);
const logList = ref<HTMLElement | null>(null);
const index = ref(Math.max(0, Math.min(props.startAt ?? 0, props.scene.lines.length - 1)));
const count = ref(0);
/** いま見せている行(選んだ答えの返しを差し込む)。 */
const lines = ref<SceneLine[]>([...props.scene.lines]);
/** 行の番号 → 選んだ答え(ログに出す)。 */
const picks = ref<Record<number, string>>({});
const settings = ref<NovelSettings>(loadNovelSettings(storage()));
let read = loadNovelRead(storage());

const autoOn = ref(false);
const hidden = ref(false);
const logOpen = ref(false);
const settingsOpen = ref(false);
const summaryOpen = ref(false);
const placeIntro = ref(true);
/** はじめに立ち絵が出てくるあいだ(4-3)。終わったら外し、跳ねのあとに出る動きを繰り返さない。 */
const entering = ref(true);
const hopWho = ref("");
const liveText = ref("");
const autoMs = ref(0);
const autoKey = ref(0);

let typingTimer: ReturnType<typeof setInterval> | null = null;
let autoTimer: ReturnType<typeof setTimeout> | null = null;
let fastTimer: ReturnType<typeof setInterval> | null = null;
let placeTimer: ReturnType<typeof setTimeout> | null = null;
let hopTimer: ReturnType<typeof setTimeout> | null = null;
let enterTimer: ReturnType<typeof setTimeout> | null = null;
let waitTimer: ReturnType<typeof setTimeout> | null = null;
let motionTimer: ReturnType<typeof setTimeout> | null = null;
let fxTimer: ReturnType<typeof setTimeout> | null = null;
/** いまの行の演出(12章): 人ごとの動き・漫符、画面の効果。 */
const actNow = ref<Record<string, string>>({});
const emoteNow = ref<Record<string, string>>({});
const emoteKey = ref(0);
const screenFx = ref("");
const fxKey = ref(0);
let lastWheel = 0;
/** 文字の音とクリックの音(11章)。音はその場で作る。 */
const audio = createNovelAudio();
let lastBlipAt = -Infinity;
const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
/** 出た1字の音(句読点・空白では黙り、速いときは数字おき。novel-sound.mjsのblipPlan)。 */
function blipChar(char: string | undefined) {
  if (!char || fastTimer) return;
  const now = nowMs();
  const plan = blipPlan({ char, who: line.value.who, style: settings.value.voice, sinceLastMs: now - lastBlipAt, volume: settings.value.volume });
  if (!plan) return;
  lastBlipAt = now;
  audio.blip(plan);
}
/** 押した音(進む・答え・下の帯のボタン)。文字の音の設定とは別で、効果音のオン/オフだけに従う。 */
function clickSound(kind: "click" | "choice" | "tool") {
  audio.click(clickPlan(kind));
}
/** 下の帯は、ボタンを押したときだけ鳴らす(帯のすき間では鳴らさない)。 */
function onBarClick(event: MouseEvent) {
  if ((event.target as HTMLElement | null)?.closest?.("button")) clickSound("tool");
}

const line = computed<SceneLine>(() => lines.value[index.value] ?? { who: "narration", face: "neutral", name: "", text: "" });
const chars = computed(() => Array.from(line.value.text));
const shown = computed(() => chars.value.slice(0, count.value).join(""));
const rest = computed(() => chars.value.slice(count.value).join(""));
const complete = computed(() => count.value >= chars.value.length);
const isLast = computed(() => index.value >= lines.value.length - 1);
/** 答えを選ぶところ(文が出きったら、ボタンを出して待つ)。 */
const choosing = computed(() => complete.value && Boolean(line.value.choices?.length));
const overlayOpen = computed(() => logOpen.value || settingsOpen.value || summaryOpen.value);
const hasChoices = computed(() => props.scene.lines.some((entry) => entry.choices?.length));
const backlog = computed(() => backlogEntries(lines.value, index.value, complete.value, picks.value));
/** オートで次の行を待っているところ(待ちの線を出す)。 */
const autoWaiting = computed(() => autoOn.value && complete.value && !choosing.value && !overlayOpen.value && !hidden.value);

/** いまの行の舞台(出ている人・席・表情・背景・色。core/story/novel-direction.mjsのstageAt)。 */
const stage = computed(() => stageAt(props.scene, lines.value, index.value));
/** その行の文の見せ方(大きさ)。 */
const lineStyle = computed(() => lineDirection(line.value));
/** 登場の向きごとの、入ってくる前の横のずれ。 */
const FROM_X: Record<string, string> = { left: "-40cqw", right: "40cqw", fade: "0px" };

/** 出ている人ごとの立ち絵(席・表情・大きさ)。 */
const castView = computed(() => stage.value.onStage.map((who) => {
  const face = stage.value.faces[who] ?? "neutral";
  return {
    who,
    seat: stage.value.seats[who] ?? "center",
    scale: portraitScale(who, props.scene.cast),
    ratio: portraitAspect(who),
    fromX: FROM_X[stage.value.entering[who] ?? "fade"] ?? "0px",
    src: portraitUrl(props.assetBaseUrl, who, face),
    srcset: `${portraitUrl(props.assetBaseUrl, who, face, { small: true })} 320w, ${portraitUrl(props.assetBaseUrl, who, face)} 800w`,
  };
}));
const emoteGlyph = (id: string) => NOVEL_EMOTES[id as keyof typeof NOVEL_EMOTES]?.glyph ?? "";

/** 立ち絵の大きさをそろえる幅÷高さ(出ている人のうち、いちばん横に広い絵。みんな同じ縮尺にする)。 */
const stageAspect = computed(() => Math.max(...props.scene.cast.map((who) => portraitAspect(who)), 0.3));

const reducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

function stopTyping() {
  if (typingTimer) clearInterval(typingTimer);
  typingTimer = null;
  if (waitTimer) clearTimeout(waitTimer);
  waitTimer = null;
}

function startTyping() {
  stopTyping();
  liveText.value = line.value.text;
  const total = chars.value.length;
  const delay = Math.round(charDelayMs(settings.value) * speedFactor(line.value));
  if (reducedMotion() || delay <= 0) {
    count.value = total;
    return;
  }
  count.value = 0;
  const run = () => {
    waitTimer = null;
    typingTimer = setInterval(() => {
      count.value += 1;
      blipChar(chars.value[count.value - 1]);
      if (count.value >= total) stopTyping();
    }, delay);
  };
  // 間(wait)と暗転の明けを待ってから出す。押せば待たずに全部出る(revealAll)。早送りでは待たない。
  const wait = fastTimer ? 0 : lineStartDelayMs(line.value);
  if (wait > 0) waitTimer = setTimeout(run, wait);
  else run();
}

/** 行の演出を始める(動き・漫符・画面・効果音)。見た目だけで、押して進むのは止めない(G:3-2)。 */
async function playDirection() {
  const dir = lineDirection(line.value);
  if (motionTimer) clearTimeout(motionTimer);
  if (fxTimer) clearTimeout(fxTimer);
  actNow.value = {};
  emoteNow.value = {};
  screenFx.value = "";
  if (!fastTimer) for (const id of dir.sfx) {
    const plan = sfxPlan(id);
    if (plan) audio.sfx(plan);
  }
  // 同じ動きが続いても、もう一度動かす(一度外して描き直してから付ける)。
  await nextTick();
  void root.value?.offsetWidth;
  const acts: Record<string, string> = {};
  for (const item of dir.acts) if (item.who && item.act) acts[item.who] = item.act;
  const emotes: Record<string, string> = {};
  for (const item of dir.emotes) if (item.who && item.emote) emotes[item.who] = item.emote;
  if (!reducedMotion()) actNow.value = acts;
  emoteNow.value = emotes;
  emoteKey.value += 1;
  const motionMs = Math.max(lineMotionMs(line.value), Object.keys(emotes).length ? EMOTE_MS : 0);
  if (motionMs > 0) motionTimer = setTimeout(() => { actNow.value = {}; emoteNow.value = {}; }, motionMs + 40);
  if (dir.screen && dir.screen in NOVEL_SCREEN) {
    screenFx.value = dir.screen;
    fxKey.value += 1;
    const ms = NOVEL_SCREEN[dir.screen as keyof typeof NOVEL_SCREEN].ms;
    fxTimer = setTimeout(() => { screenFx.value = ""; }, reducedMotion() ? Math.min(ms, 300) : ms);
  }
}

function revealAll() {
  stopTyping();
  count.value = chars.value.length;
}

function stopAutoTimer() {
  if (autoTimer) clearTimeout(autoTimer);
  autoTimer = null;
}

function stopFastForward() {
  if (fastTimer) clearInterval(fastTimer);
  fastTimer = null;
}

function finish() {
  stopTyping();
  stopAutoTimer();
  stopFastForward();
  summaryOpen.value = false;
  emit("done");
}

function advance() {
  if (!complete.value) {
    revealAll();
    return;
  }
  // 答えを選ぶまでは進まない。
  if (choosing.value) return;
  if (isLast.value) {
    finish();
    return;
  }
  index.value += 1;
}

/** 答えを選ぶ: 返しの行を次に差し込んで進む。 */
function choose(at: number) {
  const choice = line.value.choices?.[at];
  if (!choice) return;
  clickSound("choice");
  emit("choose", { line: index.value, choice: at, value: choice.value ?? "" });
  picks.value = { ...picks.value, [index.value]: choice.label };
  const next = [...lines.value];
  next.splice(index.value + 1, 0, ...(choice.reply ?? []));
  next[index.value] = { ...line.value, choices: undefined };
  lines.value = next;
  index.value += 1;
  root.value?.focus();
}

function onScreenClick() {
  if (hidden.value) {
    hidden.value = false;
    return;
  }
  if (overlayOpen.value) return;
  userAdvance();
}

/** 人が押して進む(押した音を鳴らす。オートと早送りでは鳴らさない)。 */
function userAdvance() {
  if (!choosing.value) clickSound("click");
  advance();
}

/** シートの外側(暗いところ)を押したら閉じる。 */
function onBackdrop(event: MouseEvent, close: () => void) {
  if (event.target === event.currentTarget) close();
}

function focusSheet() {
  void nextTick(() => sheetClose.value?.focus());
}

function openLog() {
  stopFastForward();
  logOpen.value = true;
  focusSheet();
  // 新しい行が下。開いたら最後の行を見せる。
  void nextTick(() => {
    if (logList.value) logList.value.scrollTop = logList.value.scrollHeight;
  });
}

function openSettings() {
  stopFastForward();
  settingsOpen.value = true;
  focusSheet();
}

function requestSkip() {
  stopFastForward();
  if (shouldShowSummary(read, props.scene)) {
    summaryOpen.value = true;
    focusSheet();
    return;
  }
  finish();
}

function closeOverlay() {
  logOpen.value = false;
  settingsOpen.value = false;
  summaryOpen.value = false;
  void nextTick(() => root.value?.focus());
}

function toggleAuto() {
  autoOn.value = !autoOn.value;
}

/** 右クリックで窓を隠す。タッチの長押しでは隠さない(押しまちがいで消えないように)。 */
function onContextMenu(event: MouseEvent) {
  if ((event as PointerEvent).pointerType === "touch") return;
  toggleHide();
}

function toggleHide() {
  if (overlayOpen.value) return;
  stopFastForward();
  hidden.value = !hidden.value;
  if (!hidden.value) void nextTick(() => root.value?.focus());
}

/** 文字の音を選んだら、いま話している人の声で数字だけ試しに鳴らす。 */
function previewVoice() {
  const sample = Array.from("将棋の音");
  sample.forEach((char, at) => setTimeout(() => {
    const plan = blipPlan({ char, who: line.value.who, style: settings.value.voice, sinceLastMs: Infinity, volume: settings.value.volume });
    if (plan) audio.blip(plan);
  }, at * 90));
}

function setSetting(patch: Partial<NovelSettings>) {
  settings.value = { ...settings.value, ...patch } as NovelSettings;
  saveNovelSettings(storage(), settings.value);
  // 文字の速さを変えたら、出かけの行にもすぐ効かせる。
  if (patch.text && !complete.value && charDelayMs(settings.value) <= 0) revealAll();
}

/** Ctrlの早送り: 読んだ行だけ進み、まだ読んでいない行・選択肢で止まる(4-2)。 */
function fastStep() {
  if (overlayOpen.value || hidden.value || choosing.value) {
    stopFastForward();
    return;
  }
  if (!isLineRead(read, props.scene.id, lineKey(line.value))) {
    stopFastForward();
    return;
  }
  advance();
}

function startFastForward() {
  if (fastTimer) return;
  fastStep();
  fastTimer = setInterval(fastStep, FAST_FORWARD_MS);
}

function onSheetKey(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    closeOverlay();
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    if (goBack()) event.preventDefault();
    return;
  }
  if (overlayOpen.value) return;
  if (event.key === "Control") {
    if (!event.repeat) startFastForward();
    return;
  }
  if (hidden.value) {
    event.preventDefault();
    hidden.value = false;
    return;
  }
  if (choosing.value && /^[1-9]$/.test(event.key)) {
    const at = Number(event.key) - 1;
    if (line.value.choices?.[at]) {
      event.preventDefault();
      choose(at);
    }
    return;
  }
  // ボタンの上のEnter・Spaceは、そのボタンを押す。
  if ((event.target as HTMLElement | null)?.closest?.("button")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === "Enter" || key === " " || key === "ArrowRight" || key === "ArrowDown") {
    event.preventDefault();
    userAdvance();
  } else if (key === "ArrowUp") {
    event.preventDefault();
    openLog();
  } else if (key === "a") {
    toggleAuto();
  } else if (key === "h") {
    toggleHide();
  }
}

function onKeyup(event: KeyboardEvent) {
  if (event.key === "Control") stopFastForward();
}

function onWheel(event: WheelEvent) {
  if (overlayOpen.value || hidden.value || !event.deltaY) return;
  const now = Date.now();
  if (now - lastWheel < WHEEL_GAP_MS) return;
  lastWheel = now;
  if (event.deltaY < 0) openLog();
  else userAdvance();
}

/** 戻る操作。開いているシート・隠した窓を先に閉じたら真(4-2)。 */
function goBack() {
  if (overlayOpen.value) closeOverlay();
  else if (hidden.value) toggleHide();
  else return false;
  return true;
}

function showPlaceCard() {
  if (placeTimer) clearTimeout(placeTimer);
  if (enterTimer) clearTimeout(enterTimer);
  entering.value = true;
  enterTimer = setTimeout(() => { entering.value = false; }, 300);
  placeIntro.value = true;
  placeTimer = setTimeout(() => {
    placeIntro.value = false;
  }, reducedMotion() ? PLACE_CARD_MS / 2 : PLACE_CARD_MS);
}

// 行が変わったら文字送りを始め、表情が変わった人を小さく跳ねさせる(4-3)。
watch(index, (at) => {
  startTyping();
  void playDirection();
  if (hopTimer) clearTimeout(hopTimer);
  // 台本で動きを書いた人は、表情の跳ねを重ねない。
  const acted = lineDirection(line.value).acts.some((item) => item.who === line.value.who);
  hopWho.value = !reducedMotion() && !acted && faceChangedAt(lines.value, at) ? line.value.who : "";
  if (hopWho.value) hopTimer = setTimeout(() => { hopWho.value = ""; }, HOP_MS);
});
// 文が出きったら、読んだ印を付ける(Ctrlの早送りと「飛ばす」で使う)。文字の速さが「すぐ」でも付くよう、行の変わり目も見る。
watch([complete, index], ([done]) => {
  if (!done) return;
  const next = markLineRead(read, props.scene.id, lineKey(line.value));
  if (next !== read) {
    read = next;
    saveNovelRead(storage(), read);
  }
}, { immediate: true });
// オート: 文が出きってから、文の長さに合わせて待って進む。選択肢・シート・隠しているあいだは止まる。
watch([autoWaiting, index], () => {
  stopAutoTimer();
  if (!autoWaiting.value) return;
  autoMs.value = autoWaitMs(line.value.text, settings.value);
  autoKey.value += 1;
  autoTimer = setTimeout(() => {
    autoTimer = null;
    if (autoWaiting.value) advance();
  }, autoMs.value);
});
watch(() => props.scene.id, () => {
  lines.value = [...props.scene.lines];
  picks.value = {};
  index.value = 0;
  startTyping();
  void playDirection();
  showPlaceCard();
});
// 答えのボタンが出たら、最初のボタンへ(キーボードでも選べる)。
watch(choosing, (open) => {
  if (open) void nextTick(() => choiceButtons.value[0]?.focus());
});

onMounted(() => {
  startTyping();
  void playDirection();
  showPlaceCard();
  root.value?.focus();
});
onBeforeUnmount(() => {
  audio.close();
  stopTyping();
  stopAutoTimer();
  stopFastForward();
  if (placeTimer) clearTimeout(placeTimer);
  if (hopTimer) clearTimeout(hopTimer);
  if (enterTimer) clearTimeout(enterTimer);
  if (motionTimer) clearTimeout(motionTimer);
  if (fxTimer) clearTimeout(fxTimer);
});

defineExpose({ finish, goBack });
</script>

<style scoped>
.novel {
  --novel-ink: #fffcf4;
  --novel-paper-ink: #3b2a1a;
  --novel-line: rgba(255, 252, 244, 0.38);
  --novel-accent: var(--amber, #f1a54c);
  --novel-enter-ms: 240ms;
  --novel-shift-ms: 160ms;
  /* 文の大きさ: 画面の幅と高さで決める(スマホ縦で約18px、デスクトップで約28px)。7章 */
  --novel-text-size: clamp(1.12rem, min(2.4vw, 4.2vh) + 0.4rem, 1.8rem);
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
  color: var(--novel-ink);
  cursor: pointer;
  user-select: none;
  outline: none;
  background: #1d303f;
}
/* 背景はCSSで描く(教室の夕方・会館・会場・夜)。色はcore/story/novel-ui.mjsのNOVEL_BACKGROUND_CSS(ストーリー選択のカードと同じ)。 */

/* 場所の札: はじめは大きな帯で出て、少しして左上の小さな札になる(4-3)。押して読むのは止めない。 */
.novel__place {
  position: absolute;
  top: 0.6em;
  left: 0;
  z-index: 2;
  max-width: calc(100% - 7.5em);
  margin: 0;
  padding: 0.3em 1em 0.3em 0.9em;
  border-left: 0.25em solid var(--novel-accent);
  border-radius: 0 999px 999px 0;
  background: rgba(18, 30, 40, 0.6);
  color: rgba(255, 252, 244, 0.92);
  font-size: 0.85em;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
  transition: font-size 320ms ease, padding 320ms ease, background 320ms ease;
  animation: novel-place-in 320ms ease-out;
  pointer-events: none;
}
.novel__place--intro {
  padding: 0.55em 1.8em 0.55em 1.1em;
  background: rgba(18, 30, 40, 0.82);
  font-size: 1.2em;
}
.novel--hidden .novel__place { visibility: hidden; }

/*
 * 立ち絵: 画面いっぱいに大きく映す(9章)。頭を画面の上の端の近くに置き、絵の高さhは
 * 「画面の高さ÷映す割合(頭から腰の下まで、絵の48%)」と「1人の幅÷絵の縦横比」の小さいほう。腰から下は文の窓の後ろへ沈む。
 * 縦横比は出ている人でそろえ、みんな同じ縮尺にする。背の低い人は足元をそろえて縮める(--scale。8章)。
 */
/* 背景と立ち絵の層(12章)。背景は重ねて替わり(0.5秒)、色(回想・暗く)は層ぜんたいに掛ける */
.novel__world {
  position: absolute;
  inset: 0;
  z-index: 0;
  transition: filter 400ms ease;
}
.novel__world--memory { filter: sepia(0.75) saturate(0.8) brightness(0.95); }
.novel__world--dim { filter: brightness(0.62) saturate(0.85); }
.novel__bg { position: absolute; inset: 0; }
.novel-bg-enter-active, .novel-bg-leave-active { transition: opacity 500ms ease; }
.novel-bg-enter-from, .novel-bg-leave-to { opacity: 0; }
.novel-bg-leave-active { z-index: 0; }
.novel--quake .novel__world { animation: novel-quake 400ms ease-out; }
.novel__stage {
  --bust: 0.48;
  --headroom: 6cqh;
  --slot: 84cqw;
  position: absolute;
  inset: 0;
  z-index: 0;
  container-type: size;
  transition: filter var(--novel-shift-ms) ease;
}
.novel__stage--pair { --slot: 64cqw; }
.novel__stage--trio { --slot: 46cqw; }
.novel--choosing .novel__stage { filter: brightness(0.72); }
.novel__person {
  --h: min(calc((100cqh - var(--headroom)) / var(--bust)), calc(var(--slot) / var(--aspect, 0.344)));
  position: absolute;
  top: calc(var(--headroom) + var(--h) * (1 - var(--scale, 1)));
  height: calc(var(--h) * var(--scale, 1));
  /* 幅は絵の縦横比から決める(人ごとに違う。12章で立ち絵を包みにした) */
  width: calc(var(--h) * var(--scale, 1) * var(--ratio, 0.344));
  translate: -50% 0;
  transition: filter var(--novel-shift-ms) ease, transform var(--novel-shift-ms) ease, left 320ms ease, translate 320ms ease-out, opacity 320ms ease;
}
.novel__figure {
  display: block;
  width: 100%;
  height: 100%;
  max-width: none;
  object-fit: contain;
  transform-origin: 50% 46%;
}
/* 登場(横から・ふわっと)と退場(薄くなって消える)。12-2 */
.novel-actor-enter-from { opacity: 0; translate: calc(-50% + var(--from-x, 0px)) 3%; }
.novel-actor-leave-to { opacity: 0; translate: -50% 2%; }
.novel__person--center { left: 50%; }
.novel__person--left { left: 28%; }
.novel__person--right { left: 72%; }
.novel__stage--trio .novel__person--left { left: 20%; }
.novel__stage--trio .novel__person--right { left: 80%; }
.novel__person--enter { animation: novel-person-in var(--novel-enter-ms) ease-out; }
.novel__person--quiet { filter: brightness(0.84) saturate(0.9); transform: translateY(1%); }
.novel__person--active { filter: none; transform: translateY(-0.6%); }
.novel__person--hop { animation: novel-hop 240ms ease-out; }

/* キャラの動き(core/story/novel-direction.mjsのNOVEL_ACTS。長さはmsと同じ)。絵だけを動かし、席は動かさない */
.novel__figure--hop { animation: novel-act-hop 260ms ease-out; }
.novel__figure--jump { animation: novel-act-jump 620ms ease-out; }
.novel__figure--nod { animation: novel-act-nod 420ms ease-in-out; }
.novel__figure--shake { animation: novel-act-shake 480ms ease-in-out; }
.novel__figure--tilt { animation: novel-act-tilt 600ms ease-in-out; }
.novel__figure--bow { animation: novel-act-bow 700ms ease-in-out; }
.novel__figure--shiver { animation: novel-act-shiver 500ms linear; }
.novel__figure--lean { animation: novel-act-lean 420ms ease-out; }
.novel__figure--recoil { animation: novel-act-recoil 360ms ease-out; }
.novel__figure--sink { animation: novel-act-sink 700ms ease-in-out; }

/* 漫符: 頭の上にぽんと出て消える(1.1秒) */
.novel__emote {
  position: absolute;
  top: calc(var(--h) * 0.015);
  left: 68%;
  display: grid;
  place-items: center;
  min-width: 1.7em;
  height: 1.7em;
  padding: 0 0.2em;
  border: 0.12em solid #3b2a1a;
  border-radius: 999px;
  background: #fffcf4;
  color: #3b2a1a;
  font-size: clamp(1.1rem, 4.2cqh, 2.4rem);
  font-weight: 900;
  line-height: 1;
  box-shadow: 0 0.15em 0.4em rgba(0, 0, 0, 0.3);
  animation: novel-emote 1100ms ease-out both;
}
.novel__emote--surprise, .novel__emote--anger { color: #c4402a; }
.novel__emote--heart { color: #d9577f; }
.novel__emote--question, .novel__emote--idea { color: #34488f; }
.novel__emote--note, .novel__emote--sparkle { color: #2e7d4f; }

/* 画面の効果: 光る・暗転(揺れはnovel__world)。押すのは止めない */
.novel__fx { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
.novel__fx--flash { background: #fffdf6; animation: novel-flash 220ms ease-out both; }
.novel__fx--blackout { background: #05070a; animation: novel-blackout 900ms ease-in-out both; }

.novel__choices {
  /* 選択肢は立ち絵の段の下のほうに重ねる(立ち絵の段を縮めない) */
  position: relative;
  z-index: 2;
  grid-row: 1;
  grid-column: 1;
  align-self: end;
  display: grid;
  gap: 0.5em;
  width: min(calc(100% - 2.4em), 46rem);
  margin: 0 auto 0.8em;
  cursor: default;
}
.novel .novel__choice {
  display: flex;
  align-items: center;
  gap: 0.7em;
  min-height: 48px;
  padding: 0.55em 1.1em 0.55em 0.6em;
  border: 1px solid rgba(160, 110, 50, 0.45);
  border-radius: 0.5em;
  color: var(--novel-paper-ink);
  background: rgba(255, 249, 236, 0.97);
  box-shadow: 0 0.25em 0.8em rgba(0, 0, 0, 0.3);
  font: inherit;
  font-size: calc(var(--novel-text-size) * 0.85);
  font-weight: 800;
  text-align: left;
  cursor: pointer;
  animation: novel-choice-in 200ms ease-out both;
}
.novel .novel__choice:nth-child(2) { animation-delay: 50ms; }
.novel .novel__choice:nth-child(3) { animation-delay: 100ms; }
.novel .novel__choice:hover, .novel .novel__choice:focus-visible { background: #ffe7c2; outline: 0.15em solid var(--novel-accent); }
.novel__choice-no {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 1.7em;
  height: 1.7em;
  border-radius: 50%;
  color: var(--novel-ink);
  background: #8a5a2b;
  font-size: 0.8em;
}

/*
 * 文の窓: 画面の下いっぱいの帯。上の端は透明で、下へ行くほど温かい紙の色になり、立ち絵の腰から下が透けて沈む。
 * 文は大きく、濃い茶色(7章)。中身の幅は読みやすい長さまで。
 */
.novel__box {
  position: relative;
  z-index: 1;
  grid-row: 2;
  grid-column: 1;
  padding: 1.5em max(1rem, calc((100% - 58rem) / 2)) 0.15em;
  color: var(--novel-paper-ink);
  /* 参考の写真のように、立ち絵と背景が透けて見える薄さにする(10章)。文は下の光る縁で読めるようにする */
  background: linear-gradient(180deg, rgba(255, 244, 222, 0) 0, rgba(255, 238, 206, 0.45) 2em, rgba(252, 224, 178, 0.58) 50%, rgba(246, 200, 136, 0.72) 100%);
  box-sizing: border-box;
}
/* 細かい点の模様(窓の濃いところだけ) */
.novel__box::before {
  position: absolute;
  inset: 0;
  z-index: -1;
  background: radial-gradient(rgba(176, 116, 52, 0.12) 1px, transparent 1.5px) 0 0 / 9px 9px;
  -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 2.4em);
  mask-image: linear-gradient(180deg, transparent 0, #000 2.4em);
  content: "";
  pointer-events: none;
}
.novel__box--hidden { visibility: hidden; }
/* 名前の札: 紙の札に点線の縁、左に話す人の色の駒の印、右に同じ色の帯 */
.novel__name {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.55em;
  min-width: 8.5em;
  margin: 0 0 0.3em;
  padding: 0.3em 2.1em 0.3em 0.75em;
  border: 1px solid rgba(150, 100, 45, 0.4);
  border-radius: 0.2em;
  color: var(--novel-paper-ink);
  background: linear-gradient(180deg, #fffaf0, #fff1d8);
  box-shadow: 0 0.12em 0.4em rgba(90, 60, 20, 0.2);
  font-size: calc(var(--novel-text-size) * 0.9);
  font-weight: 900;
  letter-spacing: 0.06em;
  line-height: 1.4;
}
.novel__name::before {
  position: absolute;
  inset: 3px;
  border: 1.5px dashed rgba(185, 135, 70, 0.6);
  border-radius: 1px;
  content: "";
  pointer-events: none;
}
.novel__name::after {
  position: absolute;
  top: 0;
  right: 0.6em;
  bottom: 0;
  width: 0.5em;
  background: var(--who, #8a6a43);
  content: "";
}
.novel__name-piece {
  flex: none;
  width: 0.78em;
  height: 0.95em;
  background: var(--who, #8a6a43);
  clip-path: polygon(50% 0, 86% 16%, 100% 100%, 0 100%, 14% 16%);
}
.novel__name--empty { visibility: hidden; }
.novel__text {
  min-height: calc(1.7em * 3);
  margin: 0 0 0 0.5em;
  font-size: var(--novel-text-size);
  font-weight: 600;
  line-height: 1.7;
  white-space: pre-wrap;
  /* 透ける帯の上でも読めるよう、字のまわりを明るくぼかす */
  text-shadow: 0 0 2px rgba(255, 250, 240, 0.95), 0 0 6px rgba(255, 246, 228, 0.9), 0 0 12px rgba(255, 240, 214, 0.7);
}
.novel__rest { color: transparent; text-shadow: none; }
/* 文の大きさ(その行だけ)。行の高さは変えず、窓の高さを動かさない(4-1) */
.novel__text--big > span { font-size: 1.3em; line-height: 1; }
.novel__text--small > span { font-size: 0.82em; line-height: 1; }
.novel__text--narration { color: #5b4630; }
.novel__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.novel__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6em;
}
/* 送りの印: 駒の形と「つぎへ」(最後は「おわり」) */
.novel__next {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  margin-right: 0.3em;
  color: #4a321a;
  text-shadow: 0 0 3px rgba(255, 248, 234, 0.95), 0 0 8px rgba(255, 244, 224, 0.85);
  font-size: calc(var(--novel-text-size) * 0.72);
  font-weight: 900;
  letter-spacing: 0.12em;
  opacity: 0;
}
.novel__next-piece {
  width: 0.8em;
  height: 1em;
  background: #4a321a;
  clip-path: polygon(50% 0, 86% 16%, 100% 100%, 0 100%, 14% 16%);
}
.novel__next--shown {
  opacity: 1;
  animation: novel-next 900ms ease-in-out infinite;
}
/* オートの待ちの線: 窓の下の端を左から伸び、伸びきったら次の行(4-1) */
.novel__auto-line {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: var(--novel-accent);
  transform-origin: left center;
  animation: novel-auto-wait linear forwards;
}
.novel__bar {
  display: flex;
  gap: 0.1em;
  cursor: default;
}
.novel .novel__tool {
  box-shadow: none;
  min-width: 44px;
  min-height: 44px;
  padding: 0.2em 0.6em;
  border: 0;
  border-radius: 0.5em;
  color: #5a3f1f;
  text-shadow: 0 0 3px rgba(255, 248, 234, 0.95), 0 0 8px rgba(255, 244, 224, 0.85);
  background: transparent;
  font: inherit;
  font-size: 0.82em;
  font-weight: 800;
  letter-spacing: 0.05em;
  cursor: pointer;
}
.novel .novel__tool:hover, .novel .novel__tool:focus-visible { color: #3b2a1a; background: rgba(140, 90, 30, 0.14); outline: none; }
.novel .novel__tool:focus-visible { box-shadow: 0 0 0 0.12em var(--novel-accent); }
.novel .novel__tool:active { transform: scale(0.94); }
.novel .novel__tool--on { color: #2a1c0e; background: var(--novel-accent); }
.novel .novel__tool--on:hover, .novel .novel__tool--on:focus-visible { color: #2a1c0e; background: #ffc27a; }
/* ログ・設定のシートの中の「閉じる」は暗い地なので明るい字 */
.novel__panel .novel__tool { color: rgba(255, 252, 244, 0.82); }
.novel__panel .novel__tool:hover, .novel__panel .novel__tool:focus-visible { color: var(--novel-ink); background: rgba(255, 252, 244, 0.12); }

.novel .novel__skip {
  box-shadow: none;
  position: absolute;
  top: 0.55em;
  right: 0.8em;
  z-index: 2;
  min-height: 44px;
  padding: 0.3em 1.1em;
  border: 0.1em solid rgba(255, 252, 244, 0.6);
  border-radius: 999px;
  color: var(--novel-ink);
  background: rgba(23, 38, 50, 0.7);
  font: inherit;
  font-size: 0.85em;
  font-weight: 800;
  cursor: pointer;
}
.novel__hidden-hint {
  position: absolute;
  left: 50%;
  bottom: 1em;
  z-index: 2;
  margin: 0;
  padding: 0.3em 1em;
  border-radius: 999px;
  color: var(--novel-ink);
  background: rgba(18, 30, 40, 0.78);
  font-size: 0.85em;
  font-weight: 800;
  translate: -50% 0;
  animation: novel-hint 3.2s ease-in-out forwards;
}

/* シート(ログ・設定・あらすじ) */
.novel__sheet {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  padding: 1em;
  background: rgba(10, 18, 26, 0.6);
  cursor: default;
  animation: novel-fade 160ms ease-out;
}
.novel__panel {
  display: grid;
  gap: 0.6em;
  width: min(100%, 32em);
  max-height: calc(100% - 1em);
  padding: 1em 1.1em 1.1em;
  border: 1px solid var(--novel-line);
  border-radius: 0.9em;
  background: #172632;
  box-shadow: 0 0.4em 1.4em rgba(0, 0, 0, 0.45);
  box-sizing: border-box;
  overflow: auto;
}
.novel__panel--log {
  grid-template-rows: auto minmax(0, 1fr);
  width: min(100%, 40em);
  height: min(100%, 36em);
  overflow: hidden;
}
.novel__panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6em;
}
.novel__panel-title { margin: 0; font-size: 1.05em; font-weight: 900; letter-spacing: 0.06em; }
.novel__log {
  display: grid;
  align-content: start;
  gap: 0.8em;
  margin: 0;
  padding: 0 0.2em 0 0;
  overflow-y: auto;
  list-style: none;
}
.novel__log-empty { color: rgba(255, 252, 244, 0.7); }
.novel__log-entry { padding-left: 0.7em; border-left: 0.22em solid var(--who, #fffcf4); }
.novel__log-name { margin: 0; color: var(--who, #fffcf4); font-size: 0.82em; font-weight: 900; }
.novel__log-text { margin: 0.1em 0 0; line-height: 1.7; white-space: pre-wrap; }
.novel__log-text--narration { color: #c9d4d8; }
.novel__log-picked { margin: 0.25em 0 0; color: var(--novel-accent); font-weight: 800; }
.novel__setting-label { margin: 0.3em 0 0; color: rgba(255, 252, 244, 0.8); font-size: 0.85em; font-weight: 800; }
.novel__options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(5em, 1fr));
  gap: 0.4em;
}
.novel .novel__option {
  box-shadow: none;
  min-height: 44px;
  padding: 0.3em 0.6em;
  border: 1px solid var(--novel-line);
  border-radius: 0.6em;
  color: var(--novel-ink);
  background: rgba(255, 252, 244, 0.06);
  font: inherit;
  font-size: 0.92em;
  font-weight: 800;
  cursor: pointer;
}
.novel .novel__option:hover, .novel .novel__option:focus-visible { background: rgba(255, 252, 244, 0.16); outline: 0.12em solid var(--novel-accent); }
.novel .novel__option--on, .novel .novel__option--go { color: #172632; background: var(--novel-accent); border-color: var(--novel-accent); }
.novel .novel__option--on:hover, .novel .novel__option--go:hover, .novel .novel__option--go:focus-visible { color: #172632; background: #ffc27a; }
.novel__keys { margin: 0.4em 0 0; color: rgba(255, 252, 244, 0.62); font-size: 0.75em; line-height: 1.6; }
/* 効果音の注意書きは、キーの説明と違って、どの画面でも出す(音が鳴らない理由が分かるように。U:5) */
.novel__note { margin: 0.1em 0 0; color: rgba(255, 252, 244, 0.72); font-size: 0.78em; line-height: 1.5; }
.novel__summary { margin: 0; line-height: 1.8; }
.novel__summary-note { margin: 0; color: var(--novel-accent); font-size: 0.9em; font-weight: 800; }
.novel__panel-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5em; margin-top: 0.3em; }

@keyframes novel-next {
  0%, 100% { transform: translateY(0); opacity: 1; }
  50% { transform: translateY(0.2em); opacity: 0.55; }
}
@keyframes novel-place-in {
  from { opacity: 0; transform: translateX(-1.2em); }
  to { opacity: 1; transform: none; }
}
@keyframes novel-person-in {
  from { opacity: 0; transform: translateY(3%); }
  to { opacity: 1; }
}
@keyframes novel-hop {
  0% { transform: translateY(-0.6%); }
  40% { transform: translateY(-2.2%); }
  100% { transform: translateY(-0.6%); }
}
@keyframes novel-act-hop { 0%, 100% { transform: none; } 45% { transform: translateY(-3%); } }
@keyframes novel-act-jump { 0%, 50%, 100% { transform: none; } 22%, 72% { transform: translateY(-4.5%); } }
@keyframes novel-act-nod { 0%, 50%, 100% { transform: none; } 25%, 75% { transform: translateY(1.4%); } }
@keyframes novel-act-shake { 0%, 100% { transform: none; } 20% { transform: translateX(-2.5%); } 45% { transform: translateX(2.5%); } 70% { transform: translateX(-1.5%); } 88% { transform: translateX(0.8%); } }
@keyframes novel-act-tilt { 0%, 100% { transform: none; } 30%, 72% { transform: rotate(-4deg); } }
@keyframes novel-act-bow { 0%, 100% { transform: none; } 35%, 60% { transform: translateY(3.5%) scaleY(0.97); } }
@keyframes novel-act-shiver { 0%, 100% { transform: none; } 10%, 30%, 50%, 70%, 90% { transform: translateX(-0.7%); } 20%, 40%, 60%, 80% { transform: translateX(0.7%); } }
@keyframes novel-act-lean { 0%, 100% { transform: none; } 40%, 70% { transform: translateY(-1%) scale(1.045); } }
@keyframes novel-act-recoil { 0%, 100% { transform: none; } 30% { transform: translateY(-1.5%) rotate(3deg) scale(0.97); } }
@keyframes novel-act-sink { 0%, 100% { transform: none; filter: none; } 35%, 70% { transform: translateY(3%); filter: brightness(0.82); } }
@keyframes novel-emote {
  0% { opacity: 0; transform: translateY(0.4em) scale(0.4); }
  14% { opacity: 1; transform: translateY(-0.1em) scale(1.15); }
  24% { transform: none; }
  80% { opacity: 1; transform: none; }
  100% { opacity: 0; transform: translateY(-0.3em); }
}
@keyframes novel-flash { from { opacity: 0.85; } to { opacity: 0; } }
@keyframes novel-blackout { 0% { opacity: 0; } 40%, 55% { opacity: 1; } 100% { opacity: 0; } }
@keyframes novel-quake {
  0%, 100% { transform: none; }
  12% { transform: translate(-1.2%, 0.6%); }
  26% { transform: translate(1%, -0.5%); }
  42% { transform: translate(-0.7%, 0.4%); }
  60% { transform: translate(0.4%, -0.2%); }
  80% { transform: translate(-0.2%, 0); }
}
@keyframes novel-choice-in {
  from { opacity: 0; transform: translateY(0.4em); }
  to { opacity: 1; transform: none; }
}
@keyframes novel-auto-wait {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
@keyframes novel-hint {
  0% { opacity: 0; }
  12%, 80% { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes novel-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@media (max-width: 700px) {
  .novel__keys { display: none; }
}
/* 縦の画面は幅で大きさが決まるので、2人を少し重ねて大きく映す */
@media (orientation: portrait) {
  .novel__stage { --slot: 96cqw; }
  .novel__stage--pair { --slot: 86cqw; }
  .novel__person--left { left: 25%; }
  .novel__person--right { left: 75%; }
  /* 縦の画面は絵が画面の端からはみ出すので、漫符を頭の内側に寄せる(右の人の漫符が切れないように) */
  .novel__emote { left: 40%; }
}
/* 横向きの低い画面は、文を2行分にし、窓を低くする */
@media (orientation: landscape) and (max-height: 500px) {
  .novel__stage { --headroom: 4cqh; }
  .novel__box { padding-top: 1.1em; }
  .novel__name { margin-bottom: 0.15em; padding-top: 0.15em; padding-bottom: 0.15em; }
  .novel__text { min-height: calc(1.6em * 2); line-height: 1.6; }
  .novel__place { top: 0.4em; }
  .novel__keys { display: none; }
}
/* 広い画面は2行で足りる */
@media (min-width: 1000px) and (min-height: 600px) {
  .novel__text { min-height: calc(1.7em * 2); }
}
@media (prefers-reduced-motion: reduce) {
  .novel__person, .novel__stage, .novel__place { transition: none; animation: none; }
  /* 動き・揺れ・光りはなくし、漫符と色の変化だけ残す(G:3-2)。暗転は短い明るさの変化にする */
  .novel__figure, .novel--quake .novel__world { animation: none; }
  .novel__emote { animation: novel-fade 200ms ease-out both; }
  .novel__fx--flash { animation: none; opacity: 0; }
  .novel__fx--blackout { animation: novel-flash 300ms ease-out both; }
  .novel-bg-enter-active, .novel-bg-leave-active, .novel__world { transition: none; }
  .novel__person--quiet, .novel__person--active { transform: none; }
  .novel__next--shown, .novel .novel__choice, .novel__sheet, .novel__hidden-hint { animation: none; }
  .novel__auto-line { animation-name: none; transform: scaleX(1); opacity: 0.5; }
}
</style>
