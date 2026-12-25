<template>
  <!--
    詰将棋解答選手権(docs/design/jantama-reference-design.mdの21章)。大会の画面(ShogiTournament.vue)の上に重ねて出す。
    部門を選ぶ → 3つの区間(早解き・連続・読み切り)を5人で同時に解く → 区間の結果 → 最後の結果と記録の帯。
  -->
  <div class="tsume-champ" role="dialog" aria-modal="true" aria-labelledby="tsume-champ-title" data-tsume-champ>
    <header class="tsume-champ__bar">
      <button type="button" class="tsume-champ__back" data-tsume-back @click="pressBack">
        <span aria-hidden="true">←</span> 戻る
      </button>
      <h2 id="tsume-champ-title" class="tsume-champ__title">
        <span :class="{ 'tsume-champ__title-long': run && stage !== 'entry' }">詰将棋解答選手権</span><small v-if="run && stage !== 'entry'">{{ division.label }}</small>
      </h2>
      <p v-if="stage === 'play'" class="tsume-champ__clock" :class="{ 'tsume-champ__clock--low': remainingMs <= 30000 }" data-tsume-clock>
        <small>{{ sectionDef.label }}</small>{{ clockDigits(remainingMs) }}
      </p>
    </header>

    <!-- 部門を選ぶ -->
    <section v-if="stage === 'entry'" class="tsume-champ__entry" aria-label="部門を選ぶ">
      <div class="tsume-champ__intro">
        <img class="tsume-champ__chara" :src="charaUrl" alt="" aria-hidden="true">
        <p>5人で同じ詰将棋を同時に解く大会だよ。区間ごとに決まりが変わるから、最後まで順位が入れ替わるよ！</p>
      </div>
      <ol class="tsume-champ__rules">
        <li v-for="item in CHAMP_SECTIONS" :key="item.id"><strong>{{ item.label }}</strong>{{ item.rule }}</li>
      </ol>
      <div class="tsume-champ__divisions">
        <button
          v-for="item in CHAMP_DIVISIONS"
          :key="item.id"
          type="button"
          class="tsume-champ__division"
          :data-tsume-division="item.id"
          @click="startRun(item.id)"
        >
          <span class="tsume-champ__division-seal" aria-hidden="true">{{ item.seal }}</span>
          <strong>{{ item.label }}</strong>
          <small>{{ item.note }}・1区間{{ item.limitMs / 60000 }}分{{ item.hint ? "・ヒントあり" : "" }}</small>
          <small v-if="record.divisions[item.id]" class="tsume-champ__division-best" data-tsume-best>
            自己ベスト {{ record.divisions[item.id].best }}点<template v-if="record.divisions[item.id].wins">・優勝{{ record.divisions[item.id].wins }}回</template>
          </small>
          <small v-else class="tsume-champ__division-best">はじめての挑戦</small>
        </button>
      </div>
    </section>

    <!-- 解く -->
    <section v-else-if="stage === 'play' || stage === 'retry'" class="tsume-champ__play" :class="{ 'tsume-champ__play--narrow': isNarrow }">
      <div v-if="stage === 'play'" class="tsume-champ__side">
        <button
          v-if="sectionCard"
          type="button"
          class="tsume-champ__section-card"
          data-tsume-section-card
          @click="sectionCard = false"
        >
          <strong>{{ sectionDef.label }}</strong><span>{{ sectionDef.rule }}</span>
        </button>
        <TransitionGroup tag="ol" name="tsume-champ-rank" class="tsume-champ__standings" aria-label="いまの順位" data-tsume-standings>
          <li
            v-for="row in liveStandings"
            :key="row.id"
            class="tsume-champ__row"
            :class="{ 'tsume-champ__row--you': row.you }"
            :data-tsume-player="row.id"
          >
            <span class="tsume-champ__row-name">{{ row.name }}<small>{{ row.label }}</small></span>
            <span class="tsume-champ__marks" aria-hidden="true">
              <i
                v-for="(mark, index) in row.marks"
                :key="index"
                class="tsume-champ__mark"
                :class="[mark ? `tsume-champ__mark--${mark}` : '', row.you && index === problemIndex && !mark ? 'tsume-champ__mark--now' : '']"
              >{{ mark === "solved" ? "●" : mark === "miss" ? "×" : mark === "skip" ? "－" : "○" }}</i>
            </span>
            <span class="tsume-champ__row-points">{{ row.total }}<small>点</small></span>
          </li>
        </TransitionGroup>
        <p class="tsume-champ__notice" aria-live="polite" data-tsume-notice>{{ notice }}</p>
      </div>
      <div ref="boardWrapEl" class="tsume-champ__board-wrap">
        <div class="tsume-champ__board" :style="boardBoxStyle">
          <ShogiMatchBoard
            v-if="problem"
            :sfen="boardSfen"
            :last-move="lastMove"
            :allow-move="phase === 'question'"
            :enable-drag-and-drop="true"
            :mobile="isNarrow"
            :layout="isNarrow ? 'portrait' : 'standard'"
            :asset-base-url="assetBaseUrl"
            :candidates="[]"
            :mark-squares="boardMarks"
            @usi-move="onBoardMove"
            @resize="onBoardResize"
          />
        </div>
      </div>
      <div class="tsume-champ__panel">
        <p class="tsume-champ__problem" data-tsume-problem>
          <template v-if="stage === 'play'">{{ sectionDef.label }} {{ problemIndex + 1 }}/{{ sectionProblems.length }}問・</template>{{ problemTitle }}
        </p>
        <div class="tsume-champ__speech">
          <img class="tsume-champ__chara" :src="charaUrl" alt="" aria-hidden="true">
          <p aria-live="polite" data-tsume-speech>{{ speech }}</p>
        </div>
        <div class="tsume-champ__actions">
          <button
            v-if="hintAllowed"
            type="button"
            data-tsume-hint
            :disabled="phase !== 'question' || hintUsed"
            @click="showHint"
          >ヒント<small>（点は半分）</small></button>
          <button v-if="stage === 'play'" type="button" data-tsume-skip :disabled="phase !== 'question'" @click="skipProblem">飛ばす</button>
          <template v-else>
            <button v-if="phase !== 'question'" type="button" @click="openRetry(retryTarget!)">もう一度</button>
            <button type="button" class="tsume-champ__primary" data-tsume-retry-done @click="stage = 'result'">結果へ戻る</button>
          </template>
        </div>
      </div>
    </section>

    <!-- 区間の結果 -->
    <section v-else-if="stage === 'section-end'" class="tsume-champ__section-end" aria-label="区間の結果" data-tsume-section-end>
      <h3>{{ endedSection.label }}の結果</h3>
      <p class="tsume-champ__lead">{{ sectionLead }}</p>
      <ol class="tsume-champ__table">
        <li v-for="row in sectionEndRows" :key="row.id" :class="{ 'tsume-champ__row--you': row.you }">
          <span class="tsume-champ__place">{{ row.rank }}位</span>
          <span class="tsume-champ__row-name">{{ row.name }}</span>
          <span>{{ row.points }}点<small v-if="row.bonus">＋{{ row.bonus }}</small></span>
        </li>
      </ol>
      <button type="button" class="tsume-champ__primary" data-tsume-next-section @click="nextSection">
        {{ sectionIndex + 1 < CHAMP_SECTIONS.length ? `次の区間「${CHAMP_SECTIONS[sectionIndex + 1].label}」へ` : "結果を見る" }}
      </button>
    </section>

    <!-- 最後の結果 -->
    <section v-else-if="stage === 'result' && final" class="tsume-champ__result" aria-label="結果" data-tsume-result>
      <div class="tsume-champ__result-head">
        <p v-if="final.rank <= 3" class="tsume-champ__big-rank" data-tsume-rank>{{ final.rank === 1 ? "優勝" : `${final.rank}位` }}</p>
        <p class="tsume-champ__lead">{{ resultLead }}</p>
        <p v-if="newBest" class="tsume-champ__best" data-tsume-new-best>{{ division.label }}の自己ベスト {{ final.total }}点</p>
        <!-- 優勝の称号と、はじめて使えるようになった決め手の演出(21-7)。 -->
        <p v-if="titleLine" class="tsume-champ__best" data-tsume-title>{{ titleLine }}</p>
        <p v-if="unlockLine" class="tsume-champ__best" data-tsume-unlock>{{ unlockLine }}</p>
      </div>
      <ol class="tsume-champ__table tsume-champ__table--final">
        <li class="tsume-champ__table-head" aria-hidden="true">
          <span></span><span></span>
          <span v-for="item in CHAMP_SECTIONS" :key="item.id">{{ item.label }}</span>
          <span>合計</span>
        </li>
        <li v-for="row in final.rows" :key="row.id" :class="{ 'tsume-champ__row--you': row.you }">
          <span class="tsume-champ__place">{{ row.rank }}位</span>
          <span class="tsume-champ__row-name">{{ row.name }}</span>
          <span v-for="(item, index) in row.sections" :key="index">{{ item.points + item.bonus }}</span>
          <strong>{{ row.total }}</strong>
        </li>
      </ol>
      <h3>記録の帯</h3>
      <div class="tsume-champ__timeline" data-tsume-timeline>
        <div v-for="lane in timeline" :key="lane.section" class="tsume-champ__lane">
          <p>{{ lane.label }}<small>{{ lane.limitMs / 60000 }}分</small></p>
          <svg :viewBox="`0 0 100 ${lane.lanes.length * 8}`" preserveAspectRatio="none" role="img" :aria-label="`${lane.label}で、だれがいつ解いたか`">
            <g v-for="(person, row) in lane.lanes" :key="person.id">
              <line x1="0" x2="100" :y1="row * 8 + 4" :y2="row * 8 + 4" :class="person.you ? 'tsume-champ__line--you' : 'tsume-champ__line'" />
              <circle
                v-for="event in person.events"
                :key="event.index"
                :cx="Math.min(99, (event.ms / lane.limitMs) * 100)"
                :cy="row * 8 + 4"
                r="2.2"
                :class="`tsume-champ__dot tsume-champ__dot--${event.result}`"
              />
            </g>
          </svg>
          <ul class="tsume-champ__lane-names">
            <li v-for="person in lane.lanes" :key="person.id" :class="{ 'tsume-champ__row--you': person.you }">{{ person.name }}</li>
          </ul>
        </div>
        <p class="tsume-champ__legend"><i class="tsume-champ__dot--solved">●</i>解けた <i class="tsume-champ__dot--failed">●</i>間違えた <i class="tsume-champ__dot--skipped">●</i>飛ばした</p>
      </div>
      <div v-if="unsolved.length" class="tsume-champ__retry" data-tsume-unsolved>
        <h3>解けなかった問題を解き直す</h3>
        <ul>
          <li v-for="item in unsolved" :key="item.id">
            <button type="button" :data-tsume-retry="item.id" @click="openRetry(item)">
              {{ CHAMP_SECTIONS[item.sectionIndex].label }} {{ item.problemIndex + 1 }}問目<small>{{ titleOf(item.id) }}</small>
            </button>
          </li>
        </ul>
      </div>
      <div class="tsume-champ__result-actions">
        <button type="button" class="tsume-champ__primary" data-tsume-again @click="startRun(division.id)">もう一度（{{ division.label }}）</button>
        <button type="button" data-tsume-divisions @click="stage = 'entry'">部門を選ぶ</button>
      </div>
    </section>

    <!-- 途中でやめるか(UD:5-2) -->
    <div v-if="quitOpen" class="tsume-champ__confirm" role="alertdialog" aria-modal="true" aria-labelledby="tsume-champ-quit" data-tsume-quit @click.self="quitOpen = false">
      <div class="tsume-champ__confirm-panel">
        <p id="tsume-champ-quit">大会をやめる？ この大会の点は残らないよ。</p>
        <div class="tsume-champ__result-actions">
          <button type="button" class="tsume-champ__primary" @click="quitOpen = false">続ける</button>
          <button type="button" data-tsume-quit-ok @click="quitRun">やめる</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import { createMoveSoundPlayer, moveSoundForUsi } from "../../core/effects/move-sound";
import { createSfxAudio } from "../../audio/sfx-audio";
import { uiSoundPlan } from "../../core/effects/ui-sound.mjs";
import { judgeProblemMove, lineSfens, problemById, problemHint } from "../../core/problems/problem-set.mjs";
import { clockDigits } from "../../core/problems/problem-progress.mjs";
import {
  CHAMP_DIVISIONS,
  CHAMP_SECTIONS,
  SECTION_CARD_MS,
  champAwardInput,
  champDivision,
  champFinal,
  champPraise,
  champStandings,
  champTimeline,
  cpuNotice,
  createChampRun,
  loadChampRecord,
  noteChampResult,
  recordChampAnswer,
  saveChampRecord,
  sectionResult,
  unsolvedProblems,
} from "../../core/problems/tsume-champ.mjs";
import { champTitle, longMateWins } from "../../core/problems/tsume-champ-record.mjs";
import { announceUnlocks, finishEffect, loadFinishEffects, saveFinishEffects } from "../../core/effects/finish-effects.mjs";

type Run = ReturnType<typeof createChampRun>;
type Problem = { id: string; kind: string; title: string; sfen: string; plies?: number; line?: readonly string[]; source?: string };
type RetryTarget = { id: string; sectionIndex: number; problemIndex: number };

const props = defineProps({
  assetBaseUrl: { type: String, default: "." },
  playerName: { type: String, default: "" },
  /** 棋士の名簿(チャンピオン戦の相手を選ぶ。なければ決めた名前の棋士)。 */
  roster: { type: Object as PropType<any>, default: null },
});
const emit = defineEmits<{
  back: [];
  /** 3位までに入った。賞状は対局画面が賞状帳に足し、大会の画面が表彰式を開く。 */
  award: [input: NonNullable<ReturnType<typeof champAwardInput>>];
}>();

const storage = typeof localStorage === "undefined" ? null : localStorage;
const record = ref(loadChampRecord(storage));
const charaUrl = computed(() => `${props.assetBaseUrl}/characters/yakobihime-mini.webp?v=4`);

const stage = ref<"entry" | "play" | "section-end" | "result" | "retry">("entry");
const run = ref<Run | null>(null);
const sectionIndex = ref(0);
const problemIndex = ref(0);
const division = computed(() => champDivision(run.value?.division ?? "beginner"));
const sectionDef = computed(() => CHAMP_SECTIONS[Math.min(sectionIndex.value, CHAMP_SECTIONS.length - 1)]);
const sectionProblems = computed(() => run.value?.problems[sectionIndex.value] ?? []);

// ---- 音
const moveSounds = createMoveSoundPlayer(() => props.assetBaseUrl);
onMounted(() => moveSounds.preload());
function playMoveSound(sfen: string, usi: string) {
  const kind = moveSoundForUsi(sfen, usi);
  if (kind) moveSounds.play(kind);
}
const uiAudio = createSfxAudio();
const uiSound = (name: string) => uiAudio.play(uiSoundPlan(name));
onBeforeUnmount(() => uiAudio.close());

// ---- 区間の時計(画面を離れているあいだは止める。相手の時間も同じ時計で進む)
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const elapsed = ref(0);
let clockBase = 0;
let clockStartedAt: number | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
const clockNow = () => clockBase + (clockStartedAt === null ? 0 : now() - clockStartedAt);
const remainingMs = computed(() => Math.max(0, division.value.limitMs - elapsed.value));
function startClock() {
  if (clockStartedAt !== null) return;
  clockStartedAt = now();
  if (!ticker) ticker = setInterval(tick, 250);
}
function pauseClock() {
  clockBase = clockNow();
  clockStartedAt = null;
}
function stopClock() {
  pauseClock();
  if (ticker) clearInterval(ticker);
  ticker = null;
}
function onVisibility() {
  if (stage.value !== "play") return;
  if (document.hidden) pauseClock();
  else startClock();
}
onMounted(() => document.addEventListener("visibilitychange", onVisibility));
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onVisibility);
  stopClock();
  clearTimers();
});

/** 相手が解いた・間違えたら、小さく知らせる(気を散らさない大きさ。UD:4-1)。 */
const notice = ref("");
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
function tick() {
  const before = elapsed.value;
  elapsed.value = clockNow();
  const current = run.value;
  if (!current || stage.value !== "play") return;
  for (const player of current.players) {
    if (player.id === "you") continue;
    const event = current.cpu[player.id]?.[sectionIndex.value]?.find((item) => item.ms > before && item.ms <= elapsed.value);
    if (event) {
      notice.value = cpuNotice(player.name, event.result);
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => { notice.value = ""; }, 2500);
    }
  }
  if (elapsed.value >= division.value.limitMs) endSection(true);
}

const liveStandings = computed(() => (run.value ? champStandings(run.value, sectionIndex.value, elapsed.value) : []));

// ---- 盤と問題
const problem = ref<Problem | null>(null);
const boardSfen = ref("");
const lastMove = ref("");
const step = ref(0);
const stepSfen = ref("");
const stepLastMove = ref("");
const phase = ref<"question" | "waiting" | "done">("question");
const speech = ref("");
const wrongs = ref(0);
const hintUsed = ref(false);
const hintStep = ref<number | null>(null);
let problemStartedAt = 0;
let timers: ReturnType<typeof setTimeout>[] = [];
function clearTimers() {
  for (const timer of timers) clearTimeout(timer);
  timers = [];
}
const problemTitle = computed(() => problem.value?.title ?? "");
const titleOf = (id: string) => (problemById(id) as Problem | null)?.title ?? "";
const hintAllowed = computed(() => (stage.value === "play" ? division.value.hint : stage.value === "retry"));

function loadProblem(id: string) {
  clearTimers();
  const next = problemById(id) as Problem | null;
  problem.value = next;
  if (!next) return;
  boardSfen.value = next.sfen;
  stepSfen.value = next.sfen;
  step.value = 0;
  stepLastMove.value = "";
  lastMove.value = "";
  wrongs.value = 0;
  hintUsed.value = false;
  hintStep.value = null;
  phase.value = "question";
  problemStartedAt = clockNow();
  speech.value = `${next.plies}手で後手玉を詰ませてみよう！`;
}

const currentHint = computed(() => (problem.value ? problemHint(problem.value as any, stepSfen.value, step.value) : null));
function showHint() {
  const hint = currentHint.value;
  if (!hint || hintUsed.value) return;
  hintUsed.value = true;
  hintStep.value = step.value;
  speech.value = hint.text;
}
const boardMarks = computed(() => {
  const square = hintStep.value === step.value && phase.value === "question" ? currentHint.value?.square : "";
  return square ? [{ file: Number(square[0]), rank: square.charCodeAt(1) - 96, tone: "key" as const }] : [];
});

/** 指した手と、相手の応手を少しずつ並べる(問題集と同じ)。 */
function showLine(line: string[]) {
  const sfens = lineSfens(stepSfen.value, line);
  line.forEach((usi, index) => {
    const show = () => {
      boardSfen.value = sfens[index + 1] ?? boardSfen.value;
      lastMove.value = usi;
      playMoveSound(sfens[index], usi);
    };
    if (index === 0) show();
    else timers.push(setTimeout(show, 700 * index));
  });
}

function onBoardMove(usi: string) {
  const current = problem.value;
  if (!current || phase.value !== "question") return;
  sectionCard.value = false;
  const result = judgeProblemMove(current as any, usi, stepSfen.value, step.value);
  if (!result.line.length) {
    speech.value = result.speech;
    return;
  }
  showLine(result.line);
  const replay = 700 * (result.line.length - 1);
  if (result.next) {
    phase.value = "waiting";
    step.value = result.next.step;
    stepSfen.value = result.next.sfen;
    stepLastMove.value = result.line[result.line.length - 1];
    speech.value = "いいね、その調子！";
    timers.push(setTimeout(() => { if (phase.value === "waiting") phase.value = "question"; }, replay));
    return;
  }
  if (result.correct) {
    phase.value = "done";
    uiSound("decide");
    if (stage.value === "retry") {
      speech.value = "解けたね！ 次の大会で同じ形が出たら、すぐ詰ませられるよ！";
      return;
    }
    const at = clockNow();
    answer({ result: "solved", ms: at, wrongs: wrongs.value, hint: hintUsed.value });
    speech.value = champPraise(run.value!, sectionIndex.value, problemIndex.value, at - problemStartedAt);
    timers.push(setTimeout(nextProblem, replay + 900));
    return;
  }
  // 間違えた。読み切りはその問題がそこで終わり、ほかは指し直せる。
  uiSound("miss");
  wrongs.value += 1;
  if (stage.value === "play" && sectionDef.value.id === "exact") {
    phase.value = "done";
    answer({ result: "failed", ms: clockNow(), wrongs: wrongs.value, hint: hintUsed.value });
    speech.value = "読み切りは、1手違うとそこまで。気持ちを切りかえて、次の問題へいこう！";
    timers.push(setTimeout(nextProblem, replay + 1400));
    return;
  }
  phase.value = "waiting";
  speech.value = stage.value === "play" && sectionDef.value.id === "streak" && wrongs.value === 1
    ? `${result.speech} 連続は0からになったけど、この問題を解けばまた積み上がるよ。`
    : result.speech;
  timers.push(setTimeout(() => {
    boardSfen.value = stepSfen.value;
    lastMove.value = stepLastMove.value;
    phase.value = "question";
  }, replay + 1400));
}

function answer(entry: { result: "solved" | "failed" | "skipped"; ms: number; wrongs?: number; hint?: boolean }) {
  if (!run.value) return;
  run.value = recordChampAnswer(run.value, sectionIndex.value, problemIndex.value, entry);
}
function skipProblem() {
  if (phase.value !== "question" || stage.value !== "play") return;
  answer({ result: "skipped", ms: clockNow() });
  speech.value = "飛ばしたよ。次の問題へいこう！";
  nextProblem();
}
function nextProblem() {
  if (stage.value !== "play") return;
  if (problemIndex.value + 1 < sectionProblems.value.length) {
    problemIndex.value += 1;
    loadProblem(sectionProblems.value[problemIndex.value]);
    return;
  }
  endSection(false);
}

// ---- 区間
/** 区間の始めの札(1.2秒。押せば飛ばせる。盤はそのあいだも触れる。G:3-2)。 */
const sectionCard = ref(false);
let sectionCardTimer: ReturnType<typeof setTimeout> | null = null;
function beginSection(index: number) {
  sectionIndex.value = index;
  problemIndex.value = 0;
  clockBase = 0;
  clockStartedAt = null;
  elapsed.value = 0;
  notice.value = "";
  stage.value = "play";
  loadProblem(sectionProblems.value[0]);
  sectionCard.value = true;
  if (sectionCardTimer) clearTimeout(sectionCardTimer);
  sectionCardTimer = setTimeout(() => { sectionCard.value = false; }, SECTION_CARD_MS);
  uiSound("open");
  if (!document.hidden) startClock();
}
const endedSection = computed(() => CHAMP_SECTIONS[sectionIndex.value]);
const sectionEndRows = computed(() => {
  if (!run.value) return [];
  const players = run.value.players;
  return sectionResult(run.value, sectionIndex.value)
    .map((row) => ({ ...row, name: players.find((player) => player.id === row.id)?.name ?? "", you: row.id === "you" }))
    .sort((a, b) => a.rank - b.rank || (a.you ? -1 : b.you ? 1 : 0));
});
const sectionLead = computed(() => {
  const you = sectionEndRows.value.find((row) => row.you);
  if (!you) return "";
  if (you.rank === 1) return `区間1位、ボーナス${you.bonus}点だよ！`;
  if (you.points > 0) return `${you.points}点を取ったよ。${you.bonus ? `区間${you.rank}位でボーナス${you.bonus}点。` : ""}次の区間で取り返そう！`;
  return "この区間は点が入らなかったね。次の区間は決まりが変わるよ！";
});
function endSection(timeUp: boolean) {
  if (stage.value !== "play") return;
  clearTimers();
  stopClock();
  elapsed.value = division.value.limitMs;
  sectionCard.value = false;
  stage.value = "section-end";
  uiSound("open");
  if (timeUp) notice.value = "";
}
function nextSection() {
  if (sectionIndex.value + 1 < CHAMP_SECTIONS.length) {
    beginSection(sectionIndex.value + 1);
    return;
  }
  finishRun();
}

// ---- 大会のはじめと終わり
function startRun(divisionId: string) {
  run.value = createChampRun({ division: divisionId, seed: Date.now(), playerName: props.playerName || "あなた", roster: props.roster });
  final.value = null;
  newBest.value = false;
  beginSection(0);
}
const final = ref<ReturnType<typeof champFinal> | null>(null);
const newBest = ref(false);
const titleLine = ref("");
const unlockLine = ref("");
const timeline = computed(() => (run.value ? champTimeline(run.value) : []));
const unsolved = computed(() => (run.value && stage.value !== "play" ? unsolvedProblems(run.value) : []));
function finishRun() {
  if (!run.value) return;
  sectionIndex.value = CHAMP_SECTIONS.length;
  const result = champFinal(run.value);
  final.value = result;
  const noted = noteChampResult(record.value, { division: run.value.division, total: result.total, rank: result.rank });
  record.value = noted.record;
  newBest.value = noted.newBest && noted.before.played > 0;
  saveChampRecord(storage, noted.record);
  // 優勝したら称号(対局画面が賞状と一緒に渡す)。一般戦以上の優勝は決め手の演出「雷」の解放にも数え、ここで1回だけ知らせる。
  const title = result.rank === 1 ? champTitle(run.value.division, noted.record.divisions[run.value.division]?.wins ?? 0) : null;
  titleLine.value = title ? `称号「${title.label}」` : "";
  unlockLine.value = "";
  if (title && longMateWins(noted.record) > 0) {
    const effects = loadFinishEffects(storage);
    // ほかの演出の知らせは対局の結果の窓に残すため、雷だけを知らせ済みにする。
    if (announceUnlocks(effects, { tsumeWins: longMateWins(noted.record) }).fresh.includes("kaminari")) {
      saveFinishEffects(storage, { ...effects, known: [...(effects.known ?? ["plain"]), "kaminari"] });
      unlockLine.value = `決め手の演出「${finishEffect("kaminari")?.label}」が使えるようになったよ`;
    }
  }
  stage.value = "result";
  const input = champAwardInput(run.value, result, noted.record.runs);
  if (input) emit("award", input);
}
/** 結果の一言。順位が低くても、まず良かったところを言う(D:5-6)。 */
const resultLead = computed(() => {
  const result = final.value;
  const current = run.value;
  if (!result || !current) return "";
  const best = current.user.flatMap((list, s) => list.map((event, p) => ({ event, s, p })))
    .filter(({ event }) => event?.result === "solved")
    .map(({ s, p }) => ({ s, p, plies: (problemById(current.problems[s][p]) as Problem | null)?.plies ?? 0 }))
    .sort((a, b) => b.plies - a.plies)[0];
  const solved = `${result.count}問中${result.solved}問を解いて${result.total}点`;
  if (result.rank === 1) return `${solved}。${division.value.label}優勝、おめでとう！`;
  if (result.rank <= 3) return `${solved}。表彰台だよ！`;
  if (best) return `${solved}。${best.plies}手詰めも解けたね。次はもっと上を目指そう！`;
  return "今回は解けなかったけど、解き直せば次の大会の力になるよ。";
});

// ---- 解き直す(点は入らない)
const retryTarget = ref<RetryTarget | null>(null);
function openRetry(target: RetryTarget) {
  retryTarget.value = target;
  stage.value = "retry";
  loadProblem(target.id);
  speech.value = `解き直しだよ。時間は気にせず、${problem.value?.plies ?? ""}手で詰ませてみよう！`;
}

// ---- 戻る
const quitOpen = ref(false);
function quitRun() {
  quitOpen.value = false;
  clearTimers();
  stopClock();
  run.value = null;
  stage.value = "entry";
}
/** 戻る操作。この画面の中で戻れたら真。部門を選ぶ画面からは大会の選択へ(呼んだ側が戻す)。 */
function goBack() {
  if (quitOpen.value) {
    quitOpen.value = false;
    return true;
  }
  if (stage.value === "play" || stage.value === "section-end") {
    quitOpen.value = true;
    return true;
  }
  if (stage.value === "retry") {
    clearTimers();
    stage.value = "result";
    return true;
  }
  if (stage.value === "result") {
    stage.value = "entry";
    return true;
  }
  return false;
}
function pressBack() {
  if (!goBack()) emit("back");
}
defineExpose({ goBack });

// ---- 盤の大きさ(枠の中に、盤の縦横比で収める)
const narrowQuery = typeof window !== "undefined" && window.matchMedia
  ? window.matchMedia("(max-width: 56rem) and (orientation: portrait), (max-width: 30rem)")
  : null;
const isNarrow = ref(Boolean(narrowQuery?.matches));
const onNarrow = (event: MediaQueryListEvent) => { isNarrow.value = event.matches; };
onMounted(() => narrowQuery?.addEventListener("change", onNarrow));
onBeforeUnmount(() => narrowQuery?.removeEventListener("change", onNarrow));
const boardWrapEl = ref<HTMLElement | null>(null);
const boardBoxStyle = ref<Record<string, string>>({});
const boardAspect = ref(1471 / 959);
function onBoardResize({ width, height }: { width: number; height: number }) {
  if (width > 0 && height > 0 && Math.abs(width / height - boardAspect.value) > 0.005) boardAspect.value = width / height;
}
function layoutBoard() {
  const wrap = boardWrapEl.value;
  if (!wrap) return;
  const width = Math.max(1, Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight * boardAspect.value)));
  boardBoxStyle.value = { width: `${width}px`, height: `${Math.max(1, Math.floor(width / boardAspect.value))}px` };
}
const boardObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => layoutBoard()) : null;
watch(boardWrapEl, (el) => {
  boardObserver?.disconnect();
  if (el) boardObserver?.observe(el);
  layoutBoard();
});
watch([boardAspect, isNarrow], layoutBoard);
onBeforeUnmount(() => boardObserver?.disconnect());

</script>

<style>
.shogi-game .tsume-champ {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 0 0 env(safe-area-inset-bottom);
  color: var(--ivory);
  background: #1e2d3d;
  font-family: "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Yu Gothic", "Meiryo", sans-serif;
  overflow: hidden;
}
.shogi-game .tsume-champ__bar {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.45rem clamp(0.6rem, 2vw, 1.2rem);
  border-bottom: 1px solid rgba(255, 252, 244, 0.16);
}
.shogi-game .tsume-champ__back { flex: none; }
.shogi-game .tsume-champ__title {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: clamp(1rem, 2.4vw, 1.3rem);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.shogi-game .tsume-champ__title small {
  margin-left: 0.5em;
  color: var(--amber);
  font-size: 0.8em;
}
.shogi-game .tsume-champ__clock {
  display: flex;
  flex: none;
  align-items: baseline;
  gap: 0.4em;
  margin: 0;
  font-size: clamp(1.3rem, 4vw, 1.8rem);
  font-variant-numeric: tabular-nums;
  font-weight: 800;
}
.shogi-game .tsume-champ__clock small { color: var(--muted); font-size: 0.55em; font-weight: 700; }
.shogi-game .tsume-champ__clock--low { color: var(--peach); }

/* 部門を選ぶ */
.shogi-game .tsume-champ__entry,
.shogi-game .tsume-champ__section-end,
.shogi-game .tsume-champ__result {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  width: min(100%, 52rem);
  box-sizing: border-box;
  margin: 0 auto;
  padding: 0.8rem clamp(0.7rem, 3vw, 1.5rem) 1.2rem;
}
.shogi-game .tsume-champ__intro,
.shogi-game .tsume-champ__speech {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.shogi-game .tsume-champ__intro p,
.shogi-game .tsume-champ__speech p {
  flex: 1;
  margin: 0;
  padding: 0.5em 0.75em;
  border-radius: 0.6em;
  color: #24313d;
  background: var(--ivory);
  line-height: 1.5;
}
.shogi-game .tsume-champ__chara { flex: none; width: 3.2rem; height: auto; }
.shogi-game .tsume-champ__rules {
  display: grid;
  gap: 0.3rem;
  margin: 0.8rem 0;
  padding: 0;
  list-style: none;
}
.shogi-game .tsume-champ__rules li {
  padding: 0.4em 0.7em;
  border-left: 3px solid var(--amber);
  background: rgba(255, 252, 244, 0.06);
}
.shogi-game .tsume-champ__rules strong { margin-right: 0.6em; color: var(--amber); }
.shogi-game .tsume-champ__divisions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0.6rem;
}
.shogi-game .tsume-champ__division {
  display: grid;
  justify-items: start;
  gap: 0.25rem;
  padding: 0.8rem 0.9rem;
  text-align: left;
}
.shogi-game .tsume-champ__division strong { font-size: 1.2em; }
.shogi-game .tsume-champ__division small { color: var(--muted); font-weight: 600; }
.shogi-game .tsume-champ__division .tsume-champ__division-best { color: var(--peach); }
.shogi-game .tsume-champ__division-seal {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 0.3rem;
  color: #fffcf4;
  background: #a8392c;
  font-family: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif;
}

/* 解く */
.shogi-game .tsume-champ__play {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(13rem, 17rem) minmax(0, 1fr) minmax(13rem, 17rem);
  grid-template-areas: "side board panel";
  gap: 0.7rem;
  padding: 0.6rem clamp(0.5rem, 1.5vw, 1rem);
}
.shogi-game .tsume-champ__side { grid-area: side; display: flex; flex-direction: column; gap: 0.4rem; min-height: 0; position: relative; }
.shogi-game .tsume-champ__board-wrap { grid-area: board; isolation: isolate; display: grid; place-items: center; min-width: 0; min-height: 0; }
.shogi-game .tsume-champ__board { position: relative; }
.shogi-game .tsume-champ__panel { grid-area: panel; display: flex; flex-direction: column; gap: 0.5rem; min-height: 0; }
.shogi-game .tsume-champ__play:not(:has(.tsume-champ__side)) {
  grid-template-columns: minmax(0, 1fr) minmax(14rem, 20rem);
  grid-template-areas: "board panel";
}
.shogi-game .tsume-champ__standings {
  display: grid;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.shogi-game .tsume-champ__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.4rem;
  padding: 0.25rem 0.5rem;
  border-radius: 0.35rem;
  background: rgba(255, 252, 244, 0.07);
}
.shogi-game .tsume-champ__row--you { outline: 2px solid var(--amber); background: rgba(241, 165, 76, 0.16); }
.shogi-game .tsume-champ__row-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 700;
}
.shogi-game .tsume-champ__row-name small { margin-left: 0.4em; color: var(--muted); font-size: 0.75em; font-weight: 600; }
.shogi-game .tsume-champ__row-points { font-size: 1.15em; font-weight: 800; font-variant-numeric: tabular-nums; text-align: right; min-width: 3.2em; }
.shogi-game .tsume-champ__row-points small { font-size: 0.65em; }
.shogi-game .tsume-champ__marks { display: flex; gap: 0.1rem; font-size: 0.8em; }
.shogi-game .tsume-champ__mark { font-style: normal; color: rgba(255, 252, 244, 0.35); }
.shogi-game .tsume-champ__mark--solved { color: #7fd08b; }
.shogi-game .tsume-champ__mark--miss { color: #f08a7c; }
.shogi-game .tsume-champ__mark--skip { color: var(--muted); }
.shogi-game .tsume-champ__mark--now { color: var(--amber); }
.shogi-game .tsume-champ-rank-move { transition: transform 0.35s ease; }
.shogi-game .tsume-champ__notice { min-height: 1.3em; margin: 0; color: var(--muted); font-size: 0.85em; }
.shogi-game .tsume-champ__section-card {
  position: absolute;
  inset: 0 0 auto;
  z-index: 2;
  display: grid;
  gap: 0.2rem;
  padding: 0.6rem 0.8rem;
  text-align: left;
  border-color: var(--amber);
  background: #2b465b;
}
.shogi-game .tsume-champ__section-card strong { color: var(--amber); font-size: 1.25em; }
.shogi-game .tsume-champ__section-card span { font-size: 0.9em; font-weight: 600; }
.shogi-game .tsume-champ__problem { margin: 0; color: var(--amber); font-weight: 700; }
.shogi-game .tsume-champ__actions,
.shogi-game .tsume-champ__result-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.shogi-game .tsume-champ__actions small { font-size: 0.75em; font-weight: 600; }
.shogi-game .tsume-champ__primary { border-color: var(--amber); background: #a0561c; }

/* スマホ縦: 帯を盤の上、話と操作を盤の下に置く */
.shogi-game .tsume-champ__play--narrow {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-areas: "side" "board" "panel";
  gap: 0.4rem;
  padding: 0.4rem 0.5rem;
}
.shogi-game .tsume-champ__play--narrow:not(:has(.tsume-champ__side)) {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-areas: "board" "panel";
}
.shogi-game .tsume-champ__play--narrow .tsume-champ__standings { gap: 0.15rem; font-size: 0.85em; }
.shogi-game .tsume-champ__play--narrow .tsume-champ__row { padding: 0.1rem 0.45rem; }
.shogi-game .tsume-champ__play--narrow .tsume-champ__notice { position: absolute; right: 0.3rem; bottom: -1.3em; }
.shogi-game .tsume-champ__play--narrow .tsume-champ__chara { width: 2.4rem; }
.shogi-game .tsume-champ__play--narrow .tsume-champ__speech p { font-size: 0.9em; padding: 0.35em 0.6em; }
.shogi-game .tsume-champ__play--narrow .tsume-champ__problem { font-size: 0.85em; }
.shogi-game .tsume-champ__play--narrow .tsume-champ__actions button { min-height: 40px; padding: 0.3em 0.8em; }
/* いちばん小さいスマホ縦: 問題の名前・話・ボタンを2行にまとめ、空いた高さを盤へ渡す(盤が139×152pxだった。stable-board-layout-design.mdの12章)。 */
@media (orientation: portrait) and (max-height: 620px) {
  .shogi-game .tsume-champ__play--narrow { gap: 0.25rem; padding-block: 0.25rem; }
  .shogi-game .tsume-champ__play--narrow .tsume-champ__standings { gap: 0.1rem; }
  .shogi-game .tsume-champ__play--narrow .tsume-champ__row { padding-block: 0; }
  .shogi-game .tsume-champ__play--narrow .tsume-champ__panel { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.2rem 0.5rem; align-items: center; }
  .shogi-game .tsume-champ__play--narrow .tsume-champ__problem { grid-column: 1 / -1; }
  .shogi-game .tsume-champ__play--narrow .tsume-champ__chara { display: none; }
  .shogi-game .tsume-champ__play--narrow .tsume-champ__actions { flex-wrap: nowrap; }
}
/* 横長だが狭い画面(スマホの横向き・小さいノート): 帯と話を右の1列にまとめる */
@media (max-width: 64rem) and (orientation: landscape) {
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) {
    grid-template-columns: minmax(0, 1fr) minmax(13rem, 17rem);
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: "board side" "board panel";
  }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__chara { display: none; }
}
/* スマホの横向きは順位表を詰め、「飛ばす」まで1画面に入れる(画面の外に出て押せなかった。stable-board-layout-design.mdの12章)。 */
@media (max-height: 500px) and (orientation: landscape) {
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) { row-gap: 0.3rem; padding-block: 0.4rem; }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__standings { gap: 0.15rem; font-size: 0.85em; }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__row { padding: 0.05rem 0.45rem; }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__row small { font-size: 10.5px; }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__side { gap: 0.1rem; }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__panel { gap: 0.3rem; overflow-y: auto; }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__problem { font-size: 0.85em; }
  .shogi-game .tsume-champ__play:not(.tsume-champ__play--narrow) .tsume-champ__speech p { margin: 0; padding: 0.3em 0.6em; font-size: 0.9em; }
}

/* 区間と大会の結果 */
.shogi-game .tsume-champ__section-end h3,
.shogi-game .tsume-champ__result h3 { margin: 1rem 0 0.4rem; color: var(--amber); }
.shogi-game .tsume-champ__lead { margin: 0.3rem 0 0.8rem; line-height: 1.5; }
.shogi-game .tsume-champ__table {
  display: grid;
  gap: 0.25rem;
  margin: 0 0 1rem;
  padding: 0;
  list-style: none;
}
.shogi-game .tsume-champ__table li {
  display: grid;
  grid-template-columns: 3em minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.6rem;
  border-radius: 0.35rem;
  background: rgba(255, 252, 244, 0.07);
}
.shogi-game .tsume-champ__table--final li { grid-template-columns: 3em minmax(0, 1fr) repeat(3, 3.6em) 3.6em; text-align: right; }
.shogi-game .tsume-champ__table--final li > :nth-child(2) { text-align: left; }
.shogi-game .tsume-champ__table .tsume-champ__table-head { background: none; color: var(--muted); font-size: 0.75em; padding-block: 0; white-space: nowrap; }
@media (max-width: 30rem) {
  .shogi-game .tsume-champ__table--final li {
    grid-template-columns: 2.3em minmax(0, 1fr) repeat(3, 2.6em) 2.8em;
    gap: 0.25rem;
    padding-inline: 0.4rem;
    font-size: 0.9em;
  }
  .shogi-game .tsume-champ__table--final .tsume-champ__table-head { font-size: 0.65em; }
}
.shogi-game .tsume-champ__table small { margin-left: 0.3em; color: var(--peach); }
.shogi-game .tsume-champ__place { color: var(--muted); font-weight: 700; text-align: left; }
.shogi-game .tsume-champ__result-head { text-align: center; }
.shogi-game .tsume-champ__big-rank {
  margin: 0.4rem 0 0;
  color: var(--amber);
  font-family: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif;
  font-size: clamp(2.4rem, 9vw, 3.6rem);
  font-weight: 800;
}
.shogi-game .tsume-champ__best { display: inline-block; margin: 0 0 0.6rem; padding: 0.2em 0.8em; border-radius: 1em; color: #24313d; background: var(--peach); font-weight: 700; }
.shogi-game .tsume-champ__timeline { display: grid; gap: 0.6rem; }
.shogi-game .tsume-champ__lane {
  display: grid;
  grid-template-columns: 7em minmax(0, 1fr);
  grid-template-areas: "label label" "names chart";
  column-gap: 0.5rem;
}
.shogi-game .tsume-champ__lane > p { grid-area: label; margin: 0 0 0.2rem; font-weight: 700; }
.shogi-game .tsume-champ__lane > p small { margin-left: 0.5em; color: var(--muted); font-weight: 600; }
.shogi-game .tsume-champ__lane svg { grid-area: chart; width: 100%; height: calc(5 * 1.35em); }
.shogi-game .tsume-champ__lane-names {
  grid-area: names;
  display: grid;
  grid-auto-rows: 1.35em;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.85em;
  line-height: 1.35em;
}
.shogi-game .tsume-champ__lane-names li { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shogi-game .tsume-champ__lane-names .tsume-champ__row--you { outline: none; background: none; color: var(--amber); font-weight: 700; }
.shogi-game .tsume-champ__line { stroke: rgba(255, 252, 244, 0.2); stroke-width: 0.4; vector-effect: non-scaling-stroke; }
.shogi-game .tsume-champ__line--you { stroke: var(--amber); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.shogi-game .tsume-champ__dot--solved { fill: #7fd08b; color: #7fd08b; }
.shogi-game .tsume-champ__dot--failed { fill: #f08a7c; color: #f08a7c; }
.shogi-game .tsume-champ__dot--skipped { fill: #9aa7b1; color: #9aa7b1; }
.shogi-game .tsume-champ__legend { margin: 0; color: var(--muted); font-size: 0.85em; }
.shogi-game .tsume-champ__legend i { font-style: normal; margin-left: 0.6em; }
.shogi-game .tsume-champ__retry ul { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
.shogi-game .tsume-champ__retry button { display: grid; justify-items: start; text-align: left; }
.shogi-game .tsume-champ__retry small { color: var(--muted); font-size: 0.8em; font-weight: 600; }
.shogi-game .tsume-champ__result-actions { margin-top: 1rem; }
.shogi-game .tsume-champ__confirm {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgba(10, 20, 30, 0.6);
}
.shogi-game .tsume-champ__confirm-panel {
  width: min(100%, 24rem);
  padding: 1rem 1.2rem;
  border: 1px solid var(--amber);
  border-radius: 0.5rem;
  background: #24384a;
}
.shogi-game .tsume-champ__confirm-panel p { margin: 0; line-height: 1.5; }
/* スマホ縦の見出し: 大会の名前と時計が並びきらず重なっていたので、部門の名前だけを残す(stable-board-layout-design.mdの12章)。 */
@media (max-width: 30rem) {
  .shogi-game .tsume-champ__title-long { display: none; }
  .shogi-game .tsume-champ__title small { margin-left: 0; font-size: 1em; }
  .shogi-game .tsume-champ__row-name small,
  .shogi-game .tsume-champ__row-points small { font-size: max(10.5px, 0.7em); }
}
@media (prefers-reduced-motion: reduce) {
  .shogi-game .tsume-champ-rank-move { transition: none; }
}
</style>
