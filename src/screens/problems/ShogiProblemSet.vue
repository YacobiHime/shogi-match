<template>
  <!-- 見た目は将棋教室と同じ枠（shogi-dex・shogi-tutorial）を使う。 -->
  <div class="shogi-dex shogi-tutorial shogi-problems" role="dialog" aria-modal="true" aria-labelledby="shogi-problems-title">
    <header class="shogi-dex__header">
      <button type="button" class="shogi-dex__back" @click="goBack">
        <span aria-hidden="true">←</span> {{ backLabel }}
      </button>
      <h1 id="shogi-problems-title">{{ view === "problem" && currentProblem ? problemHeading(currentProblem) : PROBLEM_SET_TITLE }}</h1>
      <!--
        解いている時間の時計(docs/design/problem-set-timing-design.mdの3章)。見出しの右にいつも同じ場所で大きく出す。
        正解したら止めて、その時間のまま光らせる。答えを見たら測らないので消す。自己ベストがあれば下に小さく。
      -->
      <p
        v-if="view === 'problem' && currentProblem && !answerSeen"
        class="shogi-problems__timer"
        :class="{ 'shogi-problems__timer--done': answered }"
        role="timer"
        :aria-label="`解いている時間 ${clockText}`"
        data-problem-clock
      >
        <span class="shogi-problems__timer-digits"><span aria-hidden="true">⏱</span>{{ clockDigitsText }}</span>
        <small v-if="currentBestText">ベスト {{ currentBestText }}</small>
      </p>
    </header>

    <!-- 問題の一覧 -->
    <section v-if="view === 'list'" class="shogi-tutorial__shelf" aria-label="問題の一覧">
      <!-- 見た目は定跡図鑑のタブ（shogi-dex__modes）を使う。 -->
      <div class="shogi-dex__modes" role="tablist" aria-label="問題の種類">
        <button
          v-for="item in sectionTabs"
          :key="item.id"
          type="button"
          role="tab"
          :aria-selected="section === item.id"
          :class="{ 'shogi-dex__mode--active': section === item.id }"
          @click="selectSection(item.id)"
        >
          <span class="shogi-dex__mode-label">{{ item.label }}</span>
        </button>
      </div>
      <div class="shogi-dex__speech shogi-tutorial__intro">
        <img class="shogi-dex__chara" :src="charaUrl" alt="" aria-hidden="true">
        <p>{{ listMessage }}</p>
      </div>
      <!-- 間をあけた出し直し。前に苦労した問題を、日をあけて1問だけ出す。解かなくても先へ進める。 -->
      <button
        v-if="reviewDueProblem"
        type="button"
        class="shogi-problems__review"
        data-review-due
        @click="openProblem(reviewDueProblem.id, { review: true })"
      >
        <span class="shogi-problems__review-eyebrow">やこび姫からの1問</span>
        <strong>{{ problemHeading(reviewDueProblem) }}</strong>
        <small>{{ isReviewProblemId(reviewDueProblem.id) ? "あなたの対局で見逃した詰みだよ。今度は見つけられるかな？" : "前に苦労した問題だよ。今度は一発で解けるかな？" }}</small>
      </button>
      <!-- 詰将棋: まず種類（詰将棋・実戦詰将棋）を選ぶ。 -->
      <ol v-if="section === 'tsume' && !tsumeKind" class="shogi-problems__list">
        <li v-for="kind in TSUME_KINDS" :key="kind.id">
          <button type="button" class="shogi-tutorial__lesson" :data-tsume-kind="kind.id" @click="selectTsumeKind(kind.id)">
            <span class="shogi-tutorial__lesson-badge" aria-hidden="true">{{ kind.id === "jissen" ? "実" : "詰" }}</span>
            <span class="shogi-tutorial__lesson-text">
              <strong>{{ kind.label }}</strong>
              <small>{{ TSUME_KIND_NOTES[kind.id] }}（{{ solvedCount(kind.problems) }}/{{ kind.problems.length }}問クリア）</small>
            </span>
          </button>
        </li>
      </ol>
      <!-- 詰将棋の種類を選んだあと: 手数ごとのボタンと、手数も問わないランダム出題。 -->
      <template v-else-if="section === 'tsume' && tsumeKind">
        <h2 class="shogi-problems__group-title">{{ tsumeKindLabel }}</h2>
        <div class="shogi-problems__plies" role="tablist" aria-label="手数">
          <button
            v-for="plies in availablePlies"
            :key="plies"
            type="button"
            role="tab"
            :data-tsume-ply="plies"
            :aria-selected="tsumePlies === plies"
            :class="{ 'shogi-problems__ply--active': tsumePlies === plies }"
            @click="tsumePlies = plies"
          >
            <strong>{{ plies }}手詰め</strong>
            <small>{{ solvedCount(tsumeKindProblems(tsumeKind, plies)) }}/{{ tsumeKindProblems(tsumeKind, plies).length }}</small>
          </button>
          <button type="button" class="shogi-problems__random" @click="openRandomProblem">
            <strong>ランダム出題</strong>
            <small>手数もおまかせ</small>
          </button>
        </div>
      </template>
      <!-- 教室と同じく、まだ解いていない最初の問題へすぐ進めるようにする。 -->
      <button
        v-if="(section !== 'tsume' || tsumeKind) && nextUnsolvedProblem"
        type="button"
        class="shogi-tutorial__continue"
        @click="openProblem(nextUnsolvedProblem.id)"
      >
        つづきから：{{ problemHeading(nextUnsolvedProblem) }}
      </button>
      <ol v-if="section !== 'tsume' || tsumeKind" class="shogi-problems__list">
        <li v-for="problem in listedProblems" :key="problem.id">
          <button type="button" class="shogi-tutorial__lesson" :class="{ 'shogi-tutorial__lesson--cleared': solvedRecord(problem) }" @click="openProblem(problem.id)">
            <span class="shogi-tutorial__lesson-badge" aria-hidden="true">{{ problemBadge(problem) }}</span>
            <span class="shogi-tutorial__lesson-text">
              <strong>{{ problemHeading(problem) }}</strong>
              <small>{{ problemStatus(problem) }}</small>
            </span>
          </button>
        </li>
      </ol>
      <p v-if="section === 'tsume' && tsumeKind !== 'jissen'" class="shogi-problems__credit">
        詰将棋の出典: {{ TSUME_PROBLEM_SOURCE.author }}「<a :href="TSUME_PROBLEM_SOURCE.url" target="_blank" rel="noopener">{{ TSUME_PROBLEM_SOURCE.title }}</a>」（{{ TSUME_PROBLEM_SOURCE.license }}）。機械で作られ、詰みを確かめた問題から選んでいます。
      </p>
      <p v-if="section === 'tsume' && tsumeKind !== 'tsume'" class="shogi-problems__credit">
        実戦詰将棋の出典: {{ JISSEN_TSUME_SOURCE.author }}「<a :href="JISSEN_TSUME_SOURCE.url" target="_blank" rel="noopener">{{ JISSEN_TSUME_SOURCE.title }}</a>」（{{ JISSEN_TSUME_SOURCE.license }}）。やねうら王どうしの対局に出た局面を解き、攻め方の正解が1つだけの問題を選んでいます。
      </p>
      <p v-if="section === 'zukou'" class="shogi-problems__credit">
        出典: {{ ZUKOU_SOURCE.author }}『{{ ZUKOU_SOURCE.title }}』（1755年）。データは<a :href="ZUKOU_SOURCE.dataUrl" target="_blank" rel="noopener">Open Tsume</a>（{{ ZUKOU_SOURCE.license }}）。作者の手順で判定するため、別の手でも詰む場合があります。
      </p>
    </section>

    <!-- 問題 -->
    <section v-else-if="currentProblem" class="shogi-tutorial__lesson-view" aria-label="問題">
      <div ref="stageEl" class="shogi-dex__detail shogi-tutorial__stage">
        <div class="shogi-dex__main">
          <div class="shogi-dex__board" :style="boardBoxStyle">
            <ShogiMatchBoard
              :sfen="boardSfen"
              :last-move="lastMove"
              :allow-move="phase === 'question' || phase === 'solved'"
              :enable-drag-and-drop="true"
              :mobile="isNarrow"
              :layout="isNarrow ? 'portrait' : 'standard'"
              :asset-base-url="assetBaseUrl"
              :flip="boardFlipped"
              :candidates="[]"
              :mark-squares="boardMarks"
              @usi-move="onBoardMove"
              @resize="onBoardResize"
            />
          </div>
        </div>
        <div ref="panelEl" class="shogi-dex__explanation-col shogi-tutorial__panel">
          <div class="shogi-dex__explanation">
            <!-- 「つぎはこれ」の練習: 5問で一区切り。 -->
            <p v-if="drill" class="shogi-problems__drill" data-drill-count>
              {{ props.drill?.title ?? "練習" }} <strong>{{ Math.min(drillSolvedIds.length, drillCount) }}</strong>/{{ drillCount }}問
            </p>
            <div class="shogi-dex__speech">
              <img class="shogi-dex__chara" :src="charaUrl" alt="" aria-hidden="true">
              <p aria-live="polite">{{ speech }}</p>
            </div>
            <!-- 正解のあとに続きを指しているあいだも、正解の表示は残す。 -->
            <p v-if="phase !== 'answer' && (phase === 'wrong' || answered)" class="shogi-tutorial__feedback" :class="`shogi-tutorial__feedback--${phase === 'wrong' ? 'bad' : 'good'}`" role="status">
              {{ phase === "wrong" ? (answered ? "おしい！" : "ざんねん…") : "正解！" }}<small
                v-if="answered && solveResult"
                class="shogi-problems__solve-time"
                :class="{ 'shogi-problems__solve-time--best': solveResult.best }"
                data-solve-time
              >{{ solveResult.text }}</small>
            </p>
            <p v-if="phase === 'solved'" class="shogi-problems__free-note">盤の駒は、先手も後手も自由に動かせるよ。満足するまで確かめてみてね。</p>
            <!-- 答えを見る: 手順を1手ずつ盤に並べる（詰将棋・図巧）。 -->
            <div v-if="phase === 'answer'" class="shogi-tutorial__actions shogi-problems__answer-controls">
              <div class="shogi-problems__answer-steps">
                <button type="button" :disabled="answerIndex === 0" aria-label="最初へ" @click="showAnswerAt(0)">⏮</button>
                <button type="button" :disabled="answerIndex === 0" aria-label="1手戻る" @click="showAnswerAt(answerIndex - 1)">◀</button>
                <button type="button" :disabled="answerIndex === answerSfens.length - 1" aria-label="1手進む" @click="showAnswerAt(answerIndex + 1)">▶</button>
                <button type="button" :disabled="answerIndex === answerSfens.length - 1" aria-label="最後へ" @click="showAnswerAt(answerSfens.length - 1)">⏭</button>
              </div>
              <button type="button" class="shogi-tutorial__primary" @click="retry">解き直す</button>
            </div>
            <div v-else class="shogi-tutorial__actions">
              <button v-if="phase === 'question' && currentHint && hintStep !== step" type="button" @click="showHint">ヒント</button>
              <button v-if="currentProblem.kind === 'line' && phase !== 'waiting'" type="button" @click="openAnswer">答えを見る</button>
              <button v-if="phase === 'wrong'" type="button" class="shogi-tutorial__primary" @click="retryStep">もう一度</button>
              <button v-if="phase === 'solved' && freeMoves.length" type="button" @click="undoFreeMove">1手戻す</button>
              <button v-if="phase === 'solved' && freeMoves.length" type="button" @click="restoreSolvedPosition">全部戻す</button>
              <template v-if="phase === 'solved' && drill">
                <button v-if="drillDone" type="button" class="shogi-tutorial__primary" data-drill-done @click="closeScreen">{{ props.drill?.doneLabel ?? "つぎはこれへ戻る" }}</button>
                <button v-else-if="drillNext" type="button" class="shogi-tutorial__primary" @click="openProblem(drillNext.id)">次の問題</button>
                <button type="button" @click="retry">もう一度解く</button>
              </template>
              <template v-else-if="phase === 'solved'">
                <button v-if="randomMode" type="button" class="shogi-tutorial__primary" @click="openRandomProblem">次の問題（ランダム）</button>
                <button v-else-if="nextProblem" type="button" class="shogi-tutorial__primary" @click="openProblem(nextProblem.id)">次の問題</button>
                <button type="button" @click="retry">もう一度解く</button>
                <button v-if="!nextProblem && !randomMode" type="button" class="shogi-tutorial__primary" @click="view = 'list'">問題一覧へ</button>
              </template>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import { createMoveSoundPlayer, moveSoundForUsi } from "../../core/effects/move-sound";
import {
  PROBLEMS,
  PROBLEM_SECTIONS,
  PROBLEM_SET_TITLE,
  TSUME_KINDS,
  TSUME_PLIES,
  judgeProblemMove,
  lineSfens,
  loadProblemProgress,
  DRILL_PROBLEMS_PER_ROUND,
  drillProblems,
  pickRandomProblem,
  problemById,
  problemHint,
  problemQuestion,
  problemSectionId,
  recordProblemSolved,
  saveProblemProgress,
  sectionProblems,
  tsumeKindPlies,
  tsumeKindProblems,
} from "../../core/problems/problem-set.mjs";
import { formatHintMove } from "../../core/coach/match-assists.mjs";
import { dueReviewId, loadReviewQueue, recordReviewResult, saveReviewQueue } from "../../core/problems/review-queue.mjs";
import { isReviewProblemId, loadReviewProblems, reviewProblemById } from "../../core/problems/review-problems.mjs";
import { loadPlayStreak, recordPlay, savePlayStreak } from "../../core/progress/play-streak.mjs";
import { clockDigits, solveTimeResult, solveTimeText } from "../../core/problems/problem-progress.mjs";
import { appendUsiMove, createGameRecord, enumerateLegalMoves } from "../../board/game-state";
import { JISSEN_TSUME_SOURCE } from "../../data/jissen-tsume-problems.mjs";
import { TSUME_PROBLEM_SOURCE } from "../../data/tsume-problems.mjs";
import { ZUKOU_SOURCE } from "../../data/zukou-problems.mjs";

/** 練習問題（探索で判定）と、詰将棋・図巧（手順で判定、kind: "line"）の共通の形。 */
type Problem = {
  id: string;
  kind: string;
  title: string;
  sfen: string;
  source?: string;
  plies?: number;
  number?: number;
  line?: readonly string[];
  /** 「あなたの対局から」の問題を作った時刻。 */
  at?: number;
};
type SectionId = (typeof PROBLEM_SECTIONS)[number]["id"] | "game";
type TsumeKindId = (typeof TSUME_KINDS)[number]["id"];

const props = defineProps({
  assetBaseUrl: { type: String, default: "." },
  /** 開いたらすぐ出す問題(ホームの「つぎはこれ」の復習の1問・詰みの解き直し)。見つからなければ一覧を出す。 */
  startProblemId: { type: String, default: "" },
  /** startProblemIdを「やこび姫からの1問」として出すか。 */
  startReview: { type: Boolean, default: false },
  /**
   * 「つぎはこれ」の弱点の練習(docs/design/first-play-design.mdの6-1)。5問で一区切りにし、解き終えたら「つぎはこれ」へ戻す。
   * firstProblemIdがあれば、その問題(あなたの対局で逃した詰み)から始める。
   */
  drill: {
    type: Object as PropType<{ section: "practice" | "tsume"; kind?: "tsume" | "jissen"; plies?: number | null; firstProblemId?: string; count?: number; doneLabel?: string; title?: string } | null>,
    default: null,
  },
});
// 練習を閉じるときは、解けた数も知らせる(棋士の1年の詰将棋の仕事。docs/design/pro-year-design.mdの14-3の1)。
const emit = defineEmits<{ close: []; "drill-result": [solved: number] }>();

const charaUrl = computed(() => `${props.assetBaseUrl}/characters/yakobihime-mini.webp?v=4`);
const storage = typeof localStorage === "undefined" ? null : localStorage;
const progress = ref(loadProblemProgress(storage));
/** 復習の箱(core/problems/review-queue.mjs)。一発で解けなかった問題を、日をあけて「やこび姫からの1問」に出す。 */
const reviewQueue = ref(loadReviewQueue(storage));
/**
 * 対局で見逃した詰みの「あなたの対局から」の問題(core/problems/review-problems.mjs)。問題集の問題と同じように開け、
 * 「あなたの対局」の棚に新しい順に並べる(docs/design/missed-mate-problems-design.md)。
 */
const reviewProblems = loadReviewProblems(storage);
const gameProblems = [...reviewProblems].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)) as Problem[];
/** 区分のタブ。問題集の区分に「あなたの対局」を足す(まだ問題がなくても、できる場所を見せる)。 */
const sectionTabs = [...PROBLEM_SECTIONS.map(({ id, label }) => ({ id: id as SectionId, label })), { id: "game" as SectionId, label: "あなたの対局" }];
function listOf(sectionId: SectionId): Problem[] {
  return sectionId === "game" ? gameProblems : sectionProblems(sectionId) as Problem[];
}
function findProblem(id: string): Problem | null {
  return (problemById(id) ?? reviewProblemById(reviewProblems, id)) as Problem | null;
}
const reviewDueProblem = computed(() => {
  const known = new Set(Object.keys(reviewQueue.value.items).filter((id) => findProblem(id)));
  const id = dueReviewId(reviewQueue.value, { knownIds: known });
  return id ? findProblem(id) : null;
});
/** 「やこび姫からの1問」から開いた問題か。問いかけの前に一言添える。 */
const reviewing = ref(false);
function recordReview(problem: Problem, firstTry: boolean) {
  reviewQueue.value = recordReviewResult(reviewQueue.value, problem.id, { firstTry });
  saveReviewQueue(storage, reviewQueue.value);
}

const moveSounds = createMoveSoundPlayer(() => props.assetBaseUrl);
onMounted(() => moveSounds.preload());
function playMoveSound(sfen: string, usi: string) {
  const kind = moveSoundForUsi(sfen, usi);
  if (kind) moveSounds.play(kind);
}

const view = ref<"list" | "problem">("list");
const section = ref<SectionId>("practice");
// 詰将棋の区分では、種類（未選択ならnull）と手数で一覧を絞る。
const tsumeKind = ref<TsumeKindId | null>(null);
const tsumePlies = ref<number>(TSUME_PLIES[0]);
// ランダム出題中か。「次の問題」も、同じ種類からランダムに選ぶ。
const randomMode = ref(false);
const problemId = ref("");
const currentProblem = computed(() => (problemId.value ? findProblem(problemId.value) : null));
/** 後手で詰ませる問題(あなたの対局で後手を持っていたとき)は、盤を反転して、詰ませる側を手前にする。 */
const boardFlipped = computed(() => (currentProblem.value?.sfen ?? "").split(" ")[1] === "w");
const tsumeKindLabel = computed(() => TSUME_KINDS.find(({ id }) => id === tsumeKind.value)?.label ?? "");
/** 選んでいる種類にある手数(詰将棋は1〜15手、実戦詰将棋は1〜7手)。問題がない手数の空ボタンは出さない。 */
const availablePlies = computed(() => (tsumeKind.value ? tsumeKindPlies(tsumeKind.value) : [...TSUME_PLIES]));
/** 一覧に並べる問題。詰将棋は、選んだ種類と手数の問題だけ。 */
const listedProblems = computed(() => {
  if (section.value === "tsume") return tsumeKind.value ? tsumeKindProblems(tsumeKind.value, tsumePlies.value) as Problem[] : [];
  return listOf(section.value);
});
/** 一覧で、まだ解いていない最初の問題。 */
const nextUnsolvedProblem = computed(() => listedProblems.value.find((problem) => !solvedRecord(problem)) ?? null);
// 「次の問題」は、問題を開いた一覧（詰将棋は同じ種類・同じ手数）で次に並ぶ問題。
const nextProblem = computed(() => {
  const problem = currentProblem.value;
  if (!problem) return null;
  const sectionId = problemSectionId(problem) as SectionId;
  const list = (sectionId === "tsume"
    ? tsumeKindProblems(problem.source ?? "", problem.plies ?? null)
    : listOf(sectionId)) as Problem[];
  return list[list.findIndex(({ id }) => id === problem.id) + 1] ?? null;
});

const backLabel = computed(() => "戻る");
function goBack() {
  if (view.value === "problem") {
    clearTimers();
    view.value = "list";
  } else if (section.value === "tsume" && tsumeKind.value) {
    tsumeKind.value = null;
  } else {
    closeScreen();
  }
}
/** 画面を閉じる(練習のときは解けた数も知らせる)。 */
function closeScreen() {
  if (drill.value) emit("drill-result", drillSolvedIds.value.length);
  emit("close");
}
function selectSection(id: SectionId) {
  // 詰将棋のタブを押し直したら、種類の選び直しに戻る。
  if (id === "tsume") tsumeKind.value = null;
  section.value = id;
}
function selectTsumeKind(id: TsumeKindId) {
  tsumeKind.value = id;
  const pliesList = tsumeKindPlies(id);
  // 最初は、まだ解き終えていない最も短い手数を選んでおく。
  tsumePlies.value = pliesList.find((plies) => solvedCount(tsumeKindProblems(id, plies) as Problem[]) < tsumeKindProblems(id, plies).length) ?? pliesList[0] ?? TSUME_PLIES[0];
}
// ブラウザの戻るからも、ヘッダーの戻るボタンと同じ段だけ戻す。
defineExpose({ goBack });

// ===== 一覧 =====
function solvedRecord(problem: Problem) {
  return (progress.value.solved as Record<string, { firstTry: boolean; bestMs?: number }>)[problem.id] ?? null;
}
/** 一覧の「ベスト12.3秒」(時間の記録がある問題だけ)。 */
function bestTimeNote(problem: Problem) {
  const best = solvedRecord(problem)?.bestMs;
  return best ? `・ベスト${solveTimeText(best)}` : "";
}
function solvedCount(problems: readonly Problem[]) {
  return problems.filter((problem) => solvedRecord(problem)).length;
}
function problemBadge(problem: Problem) {
  const record = solvedRecord(problem);
  if (!record) return "▶";
  return record.firstTry ? "★" : "✓";
}
/** 一覧と見出しの問題名。練習問題だけ通し番号を付ける（詰将棋・図巧は名前に番号を含む）。 */
function problemHeading(problem: Problem) {
  if (problem.kind === "line" || isReviewProblemId(problem.id)) return problem.title;
  return `第${PROBLEMS.indexOf(problem as never) + 1}問 ${problem.title}`;
}
function problemStatus(problem: Problem) {
  const record = solvedRecord(problem);
  if (isReviewProblemId(problem.id)) {
    const date = Number.isFinite(problem.at) ? `${new Date(problem.at as number).getMonth() + 1}月${new Date(problem.at as number).getDate()}日の対局から` : "あなたの対局から";
    return `${date}・${record ? (record.firstTry ? "一発で正解！" : "正解ずみ") + bestTimeNote(problem) : "まだ解いていない"}`;
  }
  if (record) return (record.firstTry ? "一発で正解！" : "正解ずみ") + bestTimeNote(problem);
  if (problem.kind === "line") return problem.source === "zukou" ? "作者の手順に沿って解く" : "詰ませる問題";
  return problem.kind === "mate" ? "詰ませる問題" : "逃げる問題";
}
const SECTION_INTROS: Record<SectionId, string> = {
  practice: "やこび姫の将棋問題集へようこそ！ 詰ませ方や逃げ方の問題を出すから、盤で指して答えてね。",
  tsume: "詰将棋は2種類あるよ。駒が少なくて形を覚えやすい「詰将棋」と、本当の対局に出てきた局面の「実戦詰将棋」。どっちに挑戦する？",
  zukou: "江戸時代の名作、伊藤看寿の『将棋図巧』全100問だよ。とっても難しいから、「答えを見る」で手順を眺めるだけでも楽しいよ。",
  game: "あなたが対局で見逃した詰みだよ。今度は見つけて、本番の大会で決めよう！",
};
/** 詰将棋の種類の説明（種類を選ぶボタンに添える）。 */
const TSUME_KIND_NOTES: Record<TsumeKindId, string> = {
  tsume: "駒が少なく、詰ませる形を覚えやすい",
  jissen: "対局に出た局面。盤に駒がいっぱい",
};
const TSUME_KIND_INTROS: Record<TsumeKindId, string> = {
  tsume: "実戦でよく出る形の詰将棋だよ。手数のボタンを選んでね。「ランダム出題」なら、手数もおまかせで出すよ。",
  jissen: "対局に本当に出てきた局面だよ。駒がたくさんあって、どれで王手するか見つけるのが大変！ 手数のボタンを選ぶか、「ランダム出題」で挑戦してね。",
};
const listMessage = computed(() => {
  if (section.value === "tsume" && !tsumeKind.value) return SECTION_INTROS.tsume;
  const list = section.value === "tsume" && tsumeKind.value
    ? tsumeKindProblems(tsumeKind.value) as Problem[]
    : listOf(section.value);
  if (section.value === "game" && !list.length) {
    return "まだ問題はないよ。対局で詰みを見逃すと、対局のあとの解析や振り返りで見つけて、ここに問題にしておくよ。";
  }
  if (section.value === "game" && solvedCount(list) === list.length) return "見逃した詰みを、全部見つけられたね！ この力で、大会の終盤も勝ちきろう！";
  const solved = solvedCount(list);
  if (solved === list.length) return "全問正解！ すごいね！ 何度でも挑戦してみてね。";
  if (solved > 0) return `${list.length}問中${solved}問クリアだよ。この調子でいこう！`;
  return section.value === "tsume" && tsumeKind.value ? TSUME_KIND_INTROS[tsumeKind.value] : SECTION_INTROS[section.value];
});

// ===== 問題 =====
const boardSfen = ref("");
const lastMove = ref("");
// 自分の手が2回以上ある問題で、何回正解したかと、次の手を指す局面。
const step = ref(0);
const stepSfen = ref("");
const stepLastMove = ref("");
const phase = ref<"question" | "waiting" | "wrong" | "solved" | "answer">("question");
const speech = ref("");
const mistakes = ref(0);
// ヒントを使ったか（一発正解の記録に使う）と、ヒントを出している手番。
const hintShown = ref(false);
const hintStep = ref<number | null>(null);
// 問題に正解したか。逃げる問題では、正解のあとも続きの1手を指す。
const answered = ref(false);

// ===== 解く時間(docs/design/problem-set-timing-design.md) =====
// 問題を開いた(解き直した)ときから正解までを測る。画面を離れていたあいだ(タブを切り替えたなど)は数えない。
// 答えを見た問題は、開き直すまで測らない(答えを見てから解いた時間は記録にしない)。
const answerSeen = ref(false);
const solveResult = ref<{ text: string; best: boolean } | null>(null);
const clockMs = ref(0);
let clockBase = 0;
let clockStartedAt: number | null = null;
let clockTimer: ReturnType<typeof setInterval> | null = null;
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
function clockElapsed() {
  return clockBase + (clockStartedAt === null ? 0 : now() - clockStartedAt);
}
function stopClock() {
  clockBase = clockElapsed();
  clockStartedAt = null;
  if (clockTimer) clearInterval(clockTimer);
  clockTimer = null;
  clockMs.value = clockBase;
}
function startClock() {
  if (clockStartedAt !== null) return;
  clockStartedAt = now();
  if (!clockTimer) clockTimer = setInterval(() => { clockMs.value = clockElapsed(); }, 200);
}
function restartClock() {
  if (clockTimer) clearInterval(clockTimer);
  clockTimer = null;
  clockBase = 0;
  clockStartedAt = null;
  clockMs.value = 0;
  solveResult.value = null;
  if (!document.hidden) startClock();
}
/** 画面を離れたら止め、戻ったら続きから測る(解いている途中だけ)。 */
function onVisibility() {
  if (answered.value || answerSeen.value || view.value !== "problem") return;
  if (document.hidden) stopClock();
  else startClock();
}
onMounted(() => document.addEventListener("visibilitychange", onVisibility));
// 問題の画面を離れたら止める(一覧に戻ったあとも時計が進まないように)。
watch(view, (next) => { if (next !== "problem") stopClock(); });
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onVisibility);
  if (clockTimer) clearInterval(clockTimer);
});
const clockText = computed(() => solveTimeText(clockMs.value).replace(/\.\d秒$/, "秒"));
/** 見出しの時計の数字(「0:03」)と、いまの問題の自己ベスト(「0:08」)。 */
const clockDigitsText = computed(() => clockDigits(clockMs.value));
const currentBestText = computed(() => {
  const best = currentProblem.value ? solvedRecord(currentProblem.value)?.bestMs : undefined;
  return best ? clockDigits(best) : "";
});

let timers: ReturnType<typeof setTimeout>[] = [];
function clearTimers() {
  for (const timer of timers) clearTimeout(timer);
  timers = [];
}
onBeforeUnmount(clearTimers);

function resetBoard() {
  clearTimers();
  const problem = currentProblem.value;
  if (!problem) return;
  boardSfen.value = problem.sfen;
  stepSfen.value = problem.sfen;
  step.value = 0;
  stepLastMove.value = "";
  lastMove.value = "";
  answered.value = false;
  hintStep.value = null;
  freeMoves.value = [];
  phase.value = "question";
  restartClock();
  // 「あなたの対局から」の問題は、問いかけ自体が対局の局面だと伝えるので、前置きを付けない。
  speech.value = reviewing.value && !isReviewProblemId(problem.id) ? `前に苦労した問題だよ。${problemQuestion(problem)}` : problemQuestion(problem);
}
function openProblem(id: string, { random = false, review = false } = {}) {
  problemId.value = id;
  randomMode.value = random;
  reviewing.value = review;
  const problem = findProblem(id);
  if (problem) {
    section.value = problemSectionId(problem) as SectionId;
    // 一覧へ戻ったとき、解いた問題の種類と手数が並ぶようにする。
    if (section.value === "tsume") {
      tsumeKind.value = problem.source as TsumeKindId;
      tsumePlies.value = problem.plies ?? TSUME_PLIES[0];
    }
  }
  mistakes.value = 0;
  hintShown.value = false;
  answerSeen.value = false;
  view.value = "problem";
  resetBoard();
}
// ホームの「つぎはこれ」から開いたときは、その問題をすぐ出す。
onMounted(() => {
  if (drill.value) {
    const first = props.drill?.firstProblemId && findProblem(props.drill.firstProblemId) ? props.drill.firstProblemId : drill.value.problems[0]?.id;
    if (first) openProblem(first);
    return;
  }
  if (props.startProblemId && findProblem(props.startProblemId)) openProblem(props.startProblemId, { review: props.startReview });
});

// ===== 「つぎはこれ」の5問の練習 =====
/** 練習で出す問題の並び(開いたときに決める。解いても並びは変えない)。 */
const drill = ref(props.drill ? drillProblems(props.drill, Object.keys(progress.value.solved)) as { problems: Problem[]; plies: number | null } : null);
/** 練習で解いた問題(この画面を開いているあいだ)。 */
const drillSolvedIds = ref<string[]>([]);
/** 練習の問題数(ふだんは5問。詰将棋の仕事は3問)。 */
const drillCount = computed(() => Math.max(1, Number(props.drill?.count) || DRILL_PROBLEMS_PER_ROUND));
const drillDone = computed(() => drillSolvedIds.value.length >= drillCount.value);
/** 練習の次の問題。並びの中で、この練習でまだ解いていない次の問題。 */
const drillNext = computed(() => {
  const list = drill.value?.problems ?? [];
  const start = list.findIndex(({ id }) => id === problemId.value);
  const rest = [...list.slice(start + 1), ...list.slice(0, Math.max(0, start))];
  return rest.find(({ id }) => !drillSolvedIds.value.includes(id)) ?? null;
});
function noteDrillSolved(id: string) {
  if (!drill.value || drillSolvedIds.value.includes(id)) return;
  drillSolvedIds.value = [...drillSolvedIds.value, id];
  if (drillDone.value) speech.value = `${speech.value} ${drillCount.value}問解けたね！ この力で、次の対局も勝ちにいこう！`;
}
/** 選んでいる詰将棋の種類から、手数も問わずランダムに出題する。まだ解いていない問題を優先する。 */
function openRandomProblem() {
  const kind = tsumeKind.value;
  if (!kind) return;
  const problem = pickRandomProblem(tsumeKindProblems(kind) as Problem[], {
    solvedIds: Object.keys(progress.value.solved),
    excludeId: problemId.value,
  });
  if (problem) openProblem(problem.id, { random: true });
}
function retry() {
  resetBoard();
}
/** まちがえたあとは、まちがえた手を指す前の局面からやり直す。 */
function retryStep() {
  const problem = currentProblem.value;
  if (!problem) return;
  if (step.value === 0) {
    resetBoard();
    return;
  }
  clearTimers();
  boardSfen.value = stepSfen.value;
  lastMove.value = stepLastMove.value;
  phase.value = "question";
  speech.value = answered.value
    ? "相手の王手のあとから、もう一度逃げ方を考えてみよう！"
    : "相手の応手のあとから、もう一度考えてみよう！";
}
/**
 * まちがえたあと、逃げられ方や詰まされ方を見せ終えたら、ボタンを押さなくても元の局面に戻して続きを指せるようにする。
 * 台詞はまちがいの説明を残す。「もう一度」ボタンは、待たずに戻したいときのために残す。
 */
const AUTO_RETRY_WAIT_MS = 1800;
function autoRetryStep() {
  if (phase.value !== "wrong") return;
  boardSfen.value = stepSfen.value;
  lastMove.value = stepLastMove.value;
  phase.value = "question";
}
// 練習問題のヒントは1手目だけ。詰将棋・図巧は、どの手番でも次に動かす駒を教える。
const currentHint = computed(() => (currentProblem.value ? problemHint(currentProblem.value, stepSfen.value, step.value) : null));
function showHint() {
  const hint = currentHint.value;
  if (!hint) return;
  hintShown.value = true;
  hintStep.value = step.value;
  speech.value = hint.text;
}

const boardMarks = computed(() => {
  const square = hintStep.value === step.value && phase.value === "question" ? currentHint.value?.square : "";
  return square ? [{ file: Number(square[0]), rank: square.charCodeAt(1) - 96, tone: "key" as const }] : [];
});

// ===== 答えを見る（詰将棋・図巧） =====
const answerIndex = ref(0);
const answerSfens = computed(() => {
  const problem = currentProblem.value;
  return problem?.line ? lineSfens(problem.sfen, [...problem.line]) : [];
});
function showAnswerAt(index: number) {
  const problem = currentProblem.value;
  if (!problem?.line) return;
  const bounded = Math.max(0, Math.min(index, answerSfens.value.length - 1));
  answerIndex.value = bounded;
  boardSfen.value = answerSfens.value[bounded];
  const usi = bounded > 0 ? problem.line[bounded - 1] : "";
  lastMove.value = usi;
  const owner = problem.source === "zukou" ? "作者の手順" : "正解の手順";
  speech.value = bounded === 0
    ? `${owner}を1手ずつ見ていこう。全部で${problem.plies}手だよ。`
    : `${owner} ${bounded}/${problem.plies}手目: ${formatHintMove(usi, answerSfens.value[bounded - 1])}${bounded === problem.plies ? "で詰み！" : ""}`;
  if (usi) playMoveSound(answerSfens.value[bounded - 1], usi);
}
function openAnswer() {
  clearTimers();
  // 答えを見たら、一発正解の記録にはしない。日をあけてもう一度出す。
  hintShown.value = true;
  answerSeen.value = true;
  stopClock();
  if (currentProblem.value && !answered.value) recordReview(currentProblem.value, false);
  phase.value = "answer";
  showAnswerAt(0);
}

/** 指した手と、相手の応手（逃げ方や詰み手順）を、少しずつ盤に並べる。 */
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

// ===== 解き終えたあとの自由な検討 =====
// 解き終えた局面（solvedSfen）から、先手も後手も合法手なら交互に動かせる。freeMovesは動かした手順。
const solvedSfen = ref("");
const solvedLastMove = ref("");
const freeMoves = ref<string[]>([]);
function freeSfens() {
  return lineSfens(solvedSfen.value, freeMoves.value);
}
function showFreePosition() {
  const sfens = freeSfens();
  boardSfen.value = sfens[sfens.length - 1];
  lastMove.value = freeMoves.value[freeMoves.value.length - 1] ?? solvedLastMove.value;
}
function onFreeMove(usi: string) {
  // 解き終えた手順を並べている途中でも、並べ終えた局面から動かす。
  clearTimers();
  const sfens = freeSfens();
  const before = sfens[sfens.length - 1];
  const record = createGameRecord(before);
  if (!appendUsiMove(record, usi)) {
    showFreePosition();
    speech.value = "その手は指せないよ。";
    return;
  }
  freeMoves.value = [...freeMoves.value, usi];
  showFreePosition();
  playMoveSound(before, usi);
  const played = formatHintMove(usi, before);
  if (record.position.checked && enumerateLegalMoves(record.position).length === 0) {
    speech.value = `${played}。これで詰みだね！`;
  } else if (record.position.checked) {
    speech.value = `${played}。王手だよ。`;
  } else {
    speech.value = `${played}。`;
  }
}
function undoFreeMove() {
  freeMoves.value = freeMoves.value.slice(0, -1);
  showFreePosition();
  speech.value = freeMoves.value.length ? "1手戻したよ。" : "解き終えた局面に戻ったよ。";
}
function restoreSolvedPosition() {
  freeMoves.value = [];
  showFreePosition();
  speech.value = "解き終えた局面に戻ったよ。";
}

function onBoardMove(usi: string) {
  if (phase.value === "solved") {
    onFreeMove(usi);
    return;
  }
  const problem = currentProblem.value;
  if (!problem || phase.value !== "question") return;
  const result = judgeProblemMove(problem, usi, stepSfen.value, step.value);
  if (!result.line.length) {
    speech.value = result.speech;
    return;
  }
  showLine(result.line);
  speech.value = result.speech;
  if (result.solved && !answered.value) {
    answered.value = true;
    const firstTry = mistakes.value === 0 && !hintShown.value;
    stopClock();
    const ms = answerSeen.value ? null : clockElapsed();
    solveResult.value = ms === null ? null : solveTimeResult(solvedRecord(problem), ms);
    progress.value = recordProblemSolved(progress.value, problem.id, { firstTry, ms });
    saveProblemProgress(storage, progress.value);
    recordReview(problem, firstTry);
    // 問題を1問解いたら、続けて遊んだ日に数える。
    savePlayStreak(storage, recordPlay(loadPlayStreak(storage)));
    noteDrillSolved(problem.id);
  }
  if (result.next) {
    // 正解でまだ続くときは、相手の応手を並べ終えてから次の手を指せるようにする。
    phase.value = "waiting";
    step.value = result.next.step;
    stepSfen.value = result.next.sfen;
    stepLastMove.value = result.line[result.line.length - 1];
    timers.push(setTimeout(() => { phase.value = "question"; }, 700 * (result.line.length - 1)));
  } else if (result.correct) {
    phase.value = "solved";
    // 自由な検討は、解き終えた手順を並べ終えた局面から始める。
    solvedSfen.value = lineSfens(stepSfen.value, result.line).at(-1) ?? stepSfen.value;
    solvedLastMove.value = result.line[result.line.length - 1];
    freeMoves.value = [];
  } else {
    mistakes.value += 1;
    phase.value = "wrong";
    timers.push(setTimeout(autoRetryStep, 700 * (result.line.length - 1) + AUTO_RETRY_WAIT_MS));
  }
}

// 狭い画面では縦長レイアウトの盤に切り替える（将棋教室と同じ基準）。
const narrowMediaQuery = typeof window !== "undefined" && window.matchMedia
  // 縦長の狭い画面だけ縦長の盤にする。スマホの横向きは、横長の盤の横に台詞を置く。
  ? window.matchMedia("(max-width: 56rem) and (orientation: portrait), (max-width: 30rem)")
  : null;
const isNarrow = ref(Boolean(narrowMediaQuery?.matches));
function onNarrowChange(event: MediaQueryListEvent) { isNarrow.value = event.matches; }
onMounted(() => narrowMediaQuery?.addEventListener("change", onNarrowChange));
onBeforeUnmount(() => narrowMediaQuery?.removeEventListener("change", onNarrowChange));

/*
 * 盤の枠を、描かれる盤と同じ大きさにする（将棋教室と同じ方法）。
 * 台詞欄の高さを引いた残りに、盤の縦横比で収める。
 */
const stageEl = ref<HTMLElement | null>(null);
const panelEl = ref<HTMLElement | null>(null);
const boardBoxStyle = ref<Record<string, string>>({});
const boardAspect = ref(1471 / 959);
function onBoardResize({ width, height }: { width: number; height: number }) {
  if (width > 0 && height > 0 && Math.abs(width / height - boardAspect.value) > 0.005) boardAspect.value = width / height;
}
function layoutBoardBox() {
  const stage = stageEl.value;
  if (!stage) return;
  const style = getComputedStyle(stage);
  const innerWidth = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const innerHeight = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  // 横に並べる画面(スマホの横向き)では、台詞の欄の幅を引いた残りに、縦に並べる画面では高さを引いた残りに収める。
  // 横に並べるかは、教室と同じく--tutorial-sideでも見る(並べ方がgridに変わったとき、縦と見誤って盤が127×139pxに潰れていた)。
  const row = style.getPropertyValue("--tutorial-side").trim() === "1" || style.flexDirection === "row";
  const panelHeight = panelEl.value?.offsetHeight ?? 0;
  const panelWidth = panelEl.value?.offsetWidth ?? 0;
  const gap = parseFloat(row ? style.columnGap : style.rowGap) || 0;
  // 台詞が長くても盤が小さくなりすぎないようにする。
  const minHeight = Math.min(320, window.innerHeight * 0.42);
  const availableHeight = row ? innerHeight : Math.max(minHeight, innerHeight - panelHeight - gap);
  const availableWidth = row ? Math.max(1, innerWidth - panelWidth - gap) : innerWidth;
  const width = Math.max(1, Math.floor(Math.min(availableWidth, availableHeight * boardAspect.value)));
  const height = Math.max(1, Math.floor(width / boardAspect.value));
  boardBoxStyle.value = { width: `${width}px`, height: `${height}px` };
}
const boardBoxObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => layoutBoardBox()) : null;
watch([stageEl, panelEl], ([stage, panel]) => {
  boardBoxObserver?.disconnect();
  if (stage) boardBoxObserver?.observe(stage);
  if (panel) boardBoxObserver?.observe(panel);
  layoutBoardBox();
});
watch(boardAspect, layoutBoardBox);
onBeforeUnmount(() => boardBoxObserver?.disconnect());
</script>

<style>
/* 区分のタブは4つ(「あなたの対局」を足した)。狭い画面では2列×2段に折り返し、横にはみ出さない。 */
.shogi-game .shogi-problems .shogi-dex__modes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 14rem));
  justify-content: center;
}
.shogi-game .shogi-problems .shogi-dex__modes button {
  max-width: none;
  min-width: 0;
}
@media (max-width: 34rem) {
  .shogi-game .shogi-problems .shogi-dex__modes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    justify-content: stretch;
  }
}
.shogi-game .shogi-problems__list {
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.shogi-game .shogi-problems__drill {
  margin: 0 0 6px;
  color: #cfd8de;
  font-size: 0.85rem;
}
.shogi-game .shogi-problems__drill strong {
  color: #fff;
  font-size: 1.05rem;
}
/*
 * 解いている時間の時計(docs/design/problem-set-timing-design.mdの3章)。見出しの右に、数字の幅を固定して大きく出す。
 * 正解したら止めて緑の縁で光らせる(自己ベストの緑と同じ。盤の色とは別の表示)。
 */
.shogi-game .shogi-problems__timer {
  display: grid;
  justify-items: end;
  flex: none;
  margin: 0 0 0 auto;
  padding: 0.2rem 0.65rem;
  border: 0.12rem solid rgba(255, 252, 244, 0.35);
  border-radius: 0.6rem;
  color: #fffcf4;
  background: rgba(15, 24, 40, 0.55);
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
.shogi-game .shogi-problems__timer-digits { display: inline-flex; gap: 0.3rem; align-items: baseline; font-size: 1.35rem; font-weight: 900; letter-spacing: 0.02em; }
.shogi-game .shogi-problems__timer small { color: #cfd8de; font-size: 0.7rem; font-weight: 700; }
.shogi-game .shogi-problems__timer--done { border-color: #9fe0b4; color: #9fe0b4; }
.shogi-game .shogi-problems__solve-time {
  margin-left: 0.6em;
  font-size: 0.85em;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.shogi-game .shogi-problems__solve-time--best { color: #9fe0b4; }
.shogi-game .shogi-problems__free-note {
  margin: 0;
  color: #cfd8de;
  font-size: 0.8rem;
  line-height: 1.5;
}
.shogi-game .shogi-problems__group-title {
  margin: 0.4rem 0 0;
  color: #f1a54c;
  font-size: 0.95rem;
  letter-spacing: 0.08em;
}
.shogi-game .shogi-problems__review {
  display: grid;
  gap: 0.15rem;
  width: min(100%, 40rem);
  margin: 0 auto 1rem;
  padding: 0.7rem 1rem;
  border: 2px solid #d7d1fd;
  border-radius: 0.8rem;
  color: #fffcf4;
  background: #2b465b;
  box-shadow: 0 4px 0 #172632;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.shogi-game .shogi-problems__review-eyebrow {
  color: #d7d1fd;
  font-size: 0.8em;
  font-weight: 800;
  letter-spacing: 0.06em;
}
.shogi-game .shogi-problems__review strong {
  font-size: 1.05em;
}
.shogi-game .shogi-problems__review small {
  color: rgba(255, 252, 244, 0.75);
}
.shogi-game .shogi-problems__credit {
  margin: 0.4rem 0 0;
  color: #cfd8de;
  font-size: 0.75rem;
  line-height: 1.6;
}
.shogi-game .shogi-problems__credit a {
  color: #f1c68a;
}
/* 答えの手順を送る4つのボタンは、狭い画面でも1行に並べ、その下に「解き直す」を置く。 */
.shogi-game .shogi-problems__answer-controls {
  flex-direction: column;
  align-items: stretch;
}
/* 共通の flex: 1 1 6em が縦並びでは高さに効くため、打ち消す。 */
.shogi-game .shogi-problems .shogi-problems__answer-controls > button {
  flex: none;
}
.shogi-game .shogi-problems__answer-steps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.5rem;
}
/* 詰将棋の手数ボタン。4列で並べ(詰将棋は1〜15手で2段、実戦詰将棋は1〜7手で1段)、ランダム出題はその下に横いっぱいに置く。 */
.shogi-game .shogi-problems__plies {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.5rem;
}
.shogi-game .shogi-problems .shogi-problems__plies button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.1rem;
  min-height: 3.2rem;
  min-width: 0;
  padding: 0.35rem 0.3rem;
  border: 1px solid rgba(255, 252, 244, 0.5);
  border-radius: 0.6rem;
  color: #fffcf4;
  background: rgba(255, 252, 244, 0.06);
  cursor: pointer;
}
.shogi-game .shogi-problems .shogi-problems__plies button:hover {
  background: rgba(255, 252, 244, 0.14);
}
.shogi-game .shogi-problems__plies strong {
  font-size: clamp(0.78rem, 3.6vw, 0.9rem);
  white-space: nowrap;
}
.shogi-game .shogi-problems__plies small {
  font-size: 0.72rem;
  opacity: 0.85;
}
.shogi-game .shogi-problems .shogi-problems__plies button.shogi-problems__ply--active {
  color: #172632;
  background: #f1a54c;
  border-color: #f1a54c;
}
.shogi-game .shogi-problems .shogi-problems__plies button.shogi-problems__random {
  grid-column: 1 / -1;
  flex-direction: row;
  gap: 0.6rem;
  border-color: #f1c68a;
  color: #f1c68a;
}
/* 「詰将棋図巧」のタブがスマホ幅で折り返さないようにする。 */
.shogi-game .shogi-problems .shogi-dex__modes button {
  white-space: nowrap;
  letter-spacing: 0;
}
/*
 * 背の低いスマホ縦では、正解・ヒント・答えで下の欄の高さを変えない(盤が小さくなったり戻ったりしていた。
 * docs/design/stable-board-layout-design.mdの12章)。判定は欄の上の縁に重ね、ボタンは1行に並べる。
 */
@media (max-width: 34rem) and (max-height: 700px) and (orientation: portrait) {
  .shogi-game .shogi-problems .shogi-tutorial__panel .shogi-dex__explanation {
    position: relative;
    overflow: visible;
  }
  .shogi-game .shogi-problems .shogi-dex__speech {
    min-height: 3.4em;
  }
  .shogi-game .shogi-problems .shogi-tutorial__feedback {
    position: absolute;
    z-index: 1;
    right: 0.5rem;
    bottom: calc(100% - 0.7rem);
    margin: 0;
    padding: 0.1rem 0.7rem;
    border-radius: 999px;
    box-shadow: 0 2px 0 rgba(15, 24, 40, 0.6);
    pointer-events: none;
  }
  .shogi-game .shogi-problems__free-note {
    display: none;
  }
  .shogi-game .shogi-problems .shogi-tutorial__actions {
    flex-wrap: nowrap;
  }
  .shogi-game .shogi-problems .shogi-tutorial__actions button {
    flex: 1 1 auto;
    min-width: 0;
    padding-inline: 0.3rem;
    white-space: nowrap;
  }
  .shogi-game .shogi-problems .shogi-problems__answer-controls {
    flex-direction: row;
  }
  .shogi-game .shogi-problems__answer-steps {
    flex: 2 1 0;
    gap: 0.3rem;
  }
}
</style>
