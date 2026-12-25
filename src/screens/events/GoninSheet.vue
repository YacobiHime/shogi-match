<template>
  <!--
    五人抜きのシート(docs/design/gonin-nuki-design.mdの6章)。あそぶのタブ・大会の選択・近くの遊びから開く。形は今日の対局・お祭りと同じ(today-sheet.css)。
    はじめ → 次の相手(盤と手札) → 札を選ぶ → 終わり、の4つの場面。どの場面でも、大きなボタンは1つ。
  -->
  <div class="today-veil" :class="[`today-veil--${shape}`, green ? 'today-veil--green' : 'today-veil--dot']" data-gonin-sheet :data-view="view" @click.self="emit('close')">
    <section ref="panel" class="today-sheet gonin" :class="`gonin--${view}`" role="dialog" aria-modal="true" aria-labelledby="gonin-sheet-title">
      <div class="today-sheet__scroll">
        <header class="today-sheet__head gonin__head">
          <template v-if="view === 'top' || view === 'done'">
            <small>{{ view === "top" ? "終盤だけの5連戦" : result.best ? GONIN_TEXT.best : "おつかれさま" }}</small>
            <h2 id="gonin-sheet-title" :aria-label="title">
              <template v-if="green || !heading">{{ title }}</template>
              <img v-else :src="headingSrc" :style="{ '--w': heading.width }" alt="" draggable="false">
            </h2>
          </template>
          <template v-else>
            <small>{{ view === "card" ? `${GONIN_TEXT.count(run.wins)}！` : `${GONIN_TITLE}　${placeOf(run.wins)}` }}</small>
            <h2 id="gonin-sheet-title">{{ view === "card" ? (run.offer.pick === 2 ? "札を2枚もらおう" : "札を1枚もらおう") : words.name }}</h2>
            <p v-if="view === 'next'" class="gonin__habit" data-gonin-habit>{{ words.habit }}</p>
          </template>
          <ol v-if="view !== 'top'" class="gonin__steps" data-gonin-steps>
            <li v-for="(step, no) in steps" :key="no" :class="`is-${step.state}`" :aria-label="step.label">
              <img :src="pieceUrl(GONIN_PIECES[no])" alt="" draggable="false"><b v-if="step.mark" aria-hidden="true">{{ step.mark }}</b>
            </li>
          </ol>
        </header>

        <!-- はじめ -->
        <div v-if="view === 'top'" class="today-sheet__body gonin-top">
          <div class="gonin__rule"><p v-for="line in GONIN_TEXT.rule" :key="line">{{ line }}</p></div>
          <p class="gonin__record" data-gonin-record><span>最高 <b>{{ state.best ? GONIN_TEXT.count(state.best) : "まだなし" }}</b></span><span v-if="state.clears">{{ GONIN_TITLE }} <b>{{ state.clears }}回</b></span></p>
          <ul class="gonin__marks" aria-label="破った相手" data-gonin-marks>
            <li v-for="id in GONIN_RIVALS" :key="id" :class="{ 'is-done': state.beaten[id] }" :aria-label="`${GONIN_RIVAL_WORDS[id].name} ${state.beaten[id] ? '破った' : 'まだ'}`"><b aria-hidden="true">{{ state.beaten[id] ? "○" : "？" }}</b>{{ GONIN_RIVAL_WORDS[id].short }}</li>
          </ul>
          <div class="today-sheet__btns">
            <button ref="mainButton" type="button" class="today-sheet__go" data-gonin-start @click="emit('start')">1人目と指す</button>
            <button type="button" class="today-sheet__wide" data-gonin-close @click="emit('close')">あとで</button>
          </div>
        </div>

        <!-- 次の相手。盤の大きさは、札を使っても変わらない。 -->
        <div v-else-if="view === 'next'" class="today-sheet__body gonin-next">
          <div ref="stageEl" class="gonin__stage" data-gonin-stage>
            <div class="gonin__board" :style="boardBoxStyle">
              <ShogiMatchBoard
                :sfen="pending.start.sfen"
                :mark-squares="marks"
                :allow-move="false"
                :enable-drag-and-drop="false"
                :flip="pending.color === 'white'"
                :mobile="true"
                layout="portrait"
                :asset-base-url="assetBaseUrl"
                :black-player-name="pending.color === 'white' ? '相手' : 'あなた'"
                :white-player-name="pending.color === 'white' ? 'あなた' : '相手'"
                @resize="onBoardResize"
              />
            </div>
          </div>
          <div class="gonin__side">
            <div class="gonin__hand" role="group" aria-label="手持ちの札" data-gonin-hand>
              <p v-if="!run.hand.length" class="gonin__empty">札は、1人抜くともらえるよ</p>
              <button
                v-for="card in handCards"
                :key="card.index"
                type="button"
                class="gonin-card gonin-card--hand"
                :aria-pressed="card.used"
                :disabled="locked || Boolean(card.no)"
                :data-gonin-hand-card="card.id"
                @click="toggle(card.index)"
              >
                <img v-if="card.piece" :src="pieceUrl(card.piece)" alt="" draggable="false"><i v-else aria-hidden="true">{{ card.sign }}</i>
                <span><b>{{ card.name }}</b><small>{{ card.used ? "使う" : card.no || card.short }}</small></span>
              </button>
            </div>
            <p class="gonin__help" role="status" data-gonin-help>この局は、{{ pending.help.hints || pending.help.undos ? `閃き${pending.help.hints}回・待った${pending.help.undos}回` : "閃きと待ったなし" }}{{ pending.sight ? "・狙いが見える" : "" }}</p>
            <p class="gonin__from">{{ pending.start.from }}</p>
          </div>
          <div v-if="asking" class="today-sheet__btns gonin__ask" role="alertdialog" aria-label="はじめから" data-gonin-ask>
            <p>いまの{{ GONIN_TEXT.count(run.wins) }}と手札は消えるよ。1人目からにする？</p>
            <button ref="askButton" type="button" data-gonin-ask-no @click="asking = false">続ける</button>
            <button type="button" data-gonin-ask-yes @click="emit('start')">1人目から</button>
          </div>
          <div v-else class="today-sheet__btns">
            <button v-if="suspendedMoves !== null" ref="mainButton" type="button" class="today-sheet__go" data-gonin-resume @click="emit('resume-game')">対局を再開（{{ suspendedMoves }}手目まで）</button>
            <button v-else ref="mainButton" type="button" class="today-sheet__go" data-gonin-play @click="emit('play')">この人と指す</button>
            <button v-if="run.wins" type="button" data-gonin-restart @click="askRestart">はじめから</button>
            <button type="button" :class="{ 'today-sheet__wide': !run.wins }" data-gonin-close @click="emit('close')">あとで</button>
          </div>
        </div>

        <!-- 札を選ぶ。何のための札か考えられるよう、次の相手を見せる。 -->
        <div v-else-if="view === 'card'" class="today-sheet__body gonin-pick">
          <p class="gonin__next" data-gonin-next>つぎは{{ placeOf(run.wins) }} <b>{{ words.name }}</b><span>{{ words.habit }}</span></p>
          <div class="gonin__offer" role="group" aria-label="もらう札" data-gonin-offer>
            <button
              v-for="card in offerCards"
              :key="card.id"
              type="button"
              class="gonin-card"
              :aria-pressed="picked.includes(card.id)"
              :data-gonin-offer-card="card.id"
              @click="pick(card.id)"
            >
              <img v-if="card.piece" :src="pieceUrl(card.piece)" alt="" draggable="false"><i v-else aria-hidden="true">{{ card.sign }}</i>
              <span><b>{{ card.name }}</b><small>{{ card.effect }}</small><small v-if="card.cost" class="gonin-card__cost">※ {{ card.cost }}</small></span>
            </button>
          </div>
          <p v-if="run.hand.length" class="today-sheet__note">手持ち：{{ run.hand.map((id: string) => GONIN_CARD_WORDS[id].name).join("・") }}</p>
          <div class="today-sheet__btns">
            <button ref="mainButton" type="button" class="today-sheet__go" data-gonin-take :disabled="picked.length !== run.offer.pick" @click="emit('take', picked)">{{ takeText }}</button>
            <button type="button" class="today-sheet__wide" data-gonin-close @click="emit('close')">あとで</button>
          </div>
        </div>

        <!-- 終わり -->
        <div v-else class="today-sheet__body gonin-done">
          <p class="today-sheet__ask" data-gonin-result>{{ doneText }}</p>
          <p class="gonin__used" data-gonin-used><b>使った札</b><span>{{ usedText || "なし" }}</span></p>
          <p class="gonin__used"><b>残った札</b><span>{{ run.hand.map((id: string) => GONIN_CARD_WORDS[id].name).join("・") || "なし" }}</span></p>
          <div class="today-sheet__btns">
            <button ref="mainButton" type="button" class="today-sheet__go" data-gonin-start @click="emit('start')">もう一度、1人目から</button>
            <button type="button" data-gonin-tournaments @click="emit('tournaments')">大会へ</button>
            <button type="button" data-gonin-close @click="emit('close')">とじる</button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import { dotImage } from "../home/dot-image";
import { dotHeading } from "../../core/home/dot-banner.mjs";
import { applyCards, goninCard } from "../../core/events/gonin/gonin-cards.mjs";
import { GONIN_PIECES, GONIN_RIVALS } from "../../core/events/gonin/gonin-run.mjs";
import { GONIN_CARD_WORDS, GONIN_PIECE_NAMES, GONIN_RIVAL_WORDS, GONIN_TEXT, GONIN_TITLE } from "../../data/gonin-lines.mjs";

const props = defineProps<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  /** 緑のホームか(見出しの作りが変わる)。 */
  green: boolean;
  /** ホームの形(縦・横・背の低い横)。 */
  shape: "tall" | "wide" | "low";
  /** 中断している五人抜きの対局の手数(なければnull)。 */
  suspendedMoves: number | null;
  assetBaseUrl: string;
}>();
const emit = defineEmits<{
  close: [];
  /** 1人目から始める。 */
  start: [];
  play: [];
  "resume-game": [];
  choose: [indexes: number[]];
  take: [ids: string[]];
  tournaments: [];
}>();

const run = computed(() => props.state.run);
const pending = computed(() => run.value.pending);
const result = computed(() => run.value?.result ?? {});
const view = computed<"top" | "next" | "card" | "done">(() => (!run.value ? "top" : run.value.phase === "done" ? "done" : run.value.phase === "card" ? "card" : "next"));
/** 次の相手の言葉(いま向かい合っている人)。 */
const words = computed(() => GONIN_RIVAL_WORDS[run.value?.order[run.value.wins]] ?? GONIN_RIVAL_WORDS.boss);
const placeOf = (no: number) => (no === GONIN_PIECES.length - 1 ? GONIN_RIVAL_WORDS.boss.name : `${no + 1}人目`);
const pieceUrl = (piece: string) => `${props.assetBaseUrl}/piece/hitomoji_wood/black_${piece}.webp`;

const title = computed(() => (view.value === "done" && result.value.wins && !result.value.cleared ? GONIN_TEXT.count(result.value.wins) : GONIN_TITLE));
const heading = computed(() => (view.value === "top" || view.value === "done" ? dotHeading(title.value) : null));
const headingSrc = computed(() => (props.green || !heading.value ? "" : dotImage(heading.value)));

const steps = computed(() => GONIN_PIECES.map((_, no) => {
  const { wins, order } = run.value;
  const state = no < wins ? "won" : no > wins ? "later" : view.value === "done" ? "lost" : "now";
  const name = no <= wins ? `${placeOf(no)} ${GONIN_RIVAL_WORDS[order[no]].name}` : placeOf(no);
  return { state, mark: state === "won" ? "○" : state === "lost" ? "●" : "", label: `${name}${state === "won" ? " 勝ち" : state === "lost" ? " 負け" : state === "now" ? " いまここ" : ""}` };
}));

// ---- 札
/** 駒でない札の印(1字)。 */
const SIGNS: { [id: string]: string } = { hint: "閃", undo: "待", sight: "狙", stake: "背" };
const PIECE_FILES: { [piece: string]: string } = { P: "pawn", L: "lance", N: "knight", S: "silver", G: "gold" };
const cardView = (id: string) => {
  const piece = goninCard(id)?.piece ?? "";
  const { name, effect, cost } = GONIN_CARD_WORDS[id];
  return { id, name, effect, cost, piece: PIECE_FILES[piece] ?? "", sign: SIGNS[id] ?? "" };
};
/** 中断した対局があるときと千日手の指し直しは、使う札を変えられない。 */
const locked = computed(() => pending.value.locked || props.suspendedMoves !== null);
const handCards = computed(() => {
  const { hand } = run.value;
  const { cards, start } = pending.value;
  return hand.map((id: string, index: number) => {
    const used = cards.includes(index);
    const piece = goninCard(id)?.piece as keyof typeof GONIN_PIECE_NAMES | undefined;
    const missing = !used && piece && applyCards(start.base, [...cards.map((at: number) => hand[at]), id]).failed.length > 0;
    return { ...cardView(id), index, used, no: missing ? GONIN_TEXT.noPiece(GONIN_PIECE_NAMES[piece]) : "", short: goninCard(id)?.strong ? "閃き・待ったなし" : "押すと使う" };
  });
});
function toggle(index: number) {
  const { cards } = pending.value;
  emit("choose", cards.includes(index) ? cards.filter((at: number) => at !== index) : [...cards, index]);
}
/** 札で盤から消えた駒の升(緑)。 */
const marks = computed(() => {
  const { start, cards } = pending.value;
  return applyCards(start.base, cards.map((at: number) => run.value.hand[at])).taken.flatMap(({ from }) => (from ? [{ file: Number(from[0]), rank: from.charCodeAt(1) - 96, tone: "key" as const }] : []));
});

const picked = ref<string[]>([]);
const offerCards = computed(() => run.value.offer.cards.map(cardView));
function pick(id: string) {
  const { pick: need } = run.value.offer;
  if (picked.value.includes(id)) picked.value = picked.value.filter((item) => item !== id);
  else picked.value = need === 1 ? [id] : [...picked.value, id].slice(-need);
}
const takeText = computed(() => {
  const { pick: need } = run.value.offer;
  if (picked.value.length !== need) return need === 2 ? "2枚えらんでね" : "1枚えらんでね";
  if (picked.value[0] === "stake") return "札をもらわず、次へ";
  return need === 2 ? "2枚をもらう" : `「${GONIN_CARD_WORDS[picked.value[0]].name}」をもらう`;
});

// ---- 終わり
const doneText = computed(() => {
  const { wins, cleared, clean } = result.value;
  if (cleared) return clean ? GONIN_TEXT.clean : `${GONIN_TEXT.clearedSub}！`;
  return `${placeOf(wins)}の「${words.value.name}」に敗れた`;
});
const usedText = computed(() => run.value.used.flatMap(({ cards }: { cards: string[] }) => cards.map((id) => GONIN_CARD_WORDS[id].name)).join("・"));

// ---- 盤の枠(TeamPeekSheet.vueと同じ方法で、描かれる盤と同じ大きさにする)
const stageEl = ref<HTMLElement | null>(null);
const boardBoxStyle = ref<Record<string, string>>({});
const boardAspect = ref(878 / 1128);
function onBoardResize({ width, height }: { width: number; height: number }) {
  if (width > 0 && height > 0 && Math.abs(width / height - boardAspect.value) > 0.005) boardAspect.value = width / height;
}
function layoutBoardBox() {
  const stage = stageEl.value;
  if (!stage) return;
  const width = Math.max(1, Math.floor(Math.min(stage.clientWidth, stage.clientHeight * boardAspect.value)));
  boardBoxStyle.value = { width: `${width}px`, height: `${Math.max(1, Math.floor(width / boardAspect.value))}px` };
}
const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => layoutBoardBox()) : null;
watch(stageEl, (stage) => {
  observer?.disconnect();
  if (stage) observer?.observe(stage);
  layoutBoardBox();
});
watch(boardAspect, layoutBoardBox);
onBeforeUnmount(() => observer?.disconnect());

// ---- やり直しの確認・移り変わり
const asking = ref(false);
const askButton = ref<HTMLButtonElement | null>(null);
async function askRestart() {
  asking.value = true;
  await nextTick();
  askButton.value?.focus({ preventScroll: true });
}
const panel = ref<HTMLElement | null>(null);
const mainButton = ref<HTMLButtonElement | null>(null);
// 開いたとき・場面が替わったときは、上から見せて、大きなボタンへ(Enterで進める)。
watch([view, () => run.value?.id], async () => {
  picked.value = [];
  asking.value = false;
  await nextTick();
  panel.value?.querySelector(".today-sheet__scroll")?.scrollTo({ top: 0 });
  mainButton.value?.focus({ preventScroll: true });
}, { immediate: true });

/** 戻る操作。確認を開いていれば閉じる。なければfalse(シートを閉じるのは呼んだ側)。 */
function goBack() {
  if (!asking.value) return false;
  asking.value = false;
  return true;
}
defineExpose({ goBack });
</script>

<style scoped src="./today-sheet.css"></style>
<style scoped>
.gonin__head h2 { font-size: 22px; font-weight: 900; }
.gonin__head .gonin__habit { font-size: 14px; font-weight: 700; }
/* 5人の駒。まだの人は薄く、終わった人に○●、いまの人は橙の下線。 */
.gonin__steps { display: flex; justify-content: center; gap: 6px; }
.today-sheet .gonin__steps { margin-top: 8px; }
.gonin__steps li { position: relative; display: grid; place-items: center; width: 44px; height: 42px; border-bottom: 4px solid transparent; }
.gonin__steps img { width: 30px; height: 34px; object-fit: contain; }
.gonin__steps b { position: absolute; right: 0; bottom: 0; display: grid; place-items: center; width: 18px; height: 18px; color: #1d303f; background: #fffcf5; font-size: 14px; line-height: 1; }
.gonin__steps .is-later { opacity: 0.45; }
.gonin__steps .is-now { border-color: #f1a54d; }

.gonin__rule { display: grid; gap: 4px; font-size: 15px; }
.gonin__rule p { word-break: auto-phrase; }
.gonin__record { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 20px; font-size: 14px; }
.gonin__record b { color: #f1a54d; font-size: 20px; }
.gonin__marks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; margin: 0; padding: 0; list-style: none; }
.gonin__marks li { display: grid; justify-items: center; padding: 4px 0; outline: 1px dashed #6d8496; outline-offset: -1px; color: #b9c7d2; font-size: 13px; font-weight: 700; line-height: 1.35; }
.gonin__marks b { font-size: 17px; }
.gonin__marks .is-done { outline: 0; color: #1d303f; background: #f1a54d; }

/* 次の相手。盤を先に取り、札は1行で横に送る。ボタンはいつも下に見せる。 */
.gonin-next { gap: 8px; }
.gonin__stage { display: grid; place-items: center; min-width: 0; height: clamp(312px, 100dvh - 430px, 640px); }
.gonin__board { position: relative; }
.gonin__board :deep(.shogi-match-theme-controls) { display: none; }
.gonin__side { display: grid; min-width: 0; gap: 6px; }
.gonin__from { color: #d8d0ff; font-size: 12.5px; text-align: center; }
.gonin__help { font-size: 13px; font-weight: 700; text-align: center; }
.gonin__hand { display: flex; min-height: 52px; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; }
.gonin__empty { flex: 1; align-self: center; font-size: 14px; text-align: center; }
.gonin-next .today-sheet__btns { position: sticky; z-index: 2; bottom: 0; margin: 0 -16px calc(-16px - env(safe-area-inset-bottom, 0px)); padding: 8px 16px calc(12px + env(safe-area-inset-bottom, 0px)); background: #1d303f; }
.gonin__ask p { grid-column: 1 / -1; word-break: auto-phrase; font-size: 15px; font-weight: 700; }

/* 札。選ぶと橙の面と「使う」。 */
.today-sheet .gonin-card { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px; padding: 8px 12px; text-align: left; line-height: 1.4; }
.gonin-card img { width: 38px; height: 42px; object-fit: contain; }
.gonin-card i { display: grid; place-items: center; width: 38px; height: 38px; color: #1d303f; background: #fffcf5; font-size: 22px; font-style: normal; font-weight: 900; line-height: 1; }
.gonin-card b { display: block; font-size: 17px; font-weight: 900; }
.gonin-card small { display: block; word-break: auto-phrase; font-size: 13px; }
.gonin-card__cost { color: #fed4bb; }
.today-sheet .gonin-card[aria-pressed="true"] { border-color: #fffcf5; color: #1d303f; background: #f1a54d; }
.gonin-card[aria-pressed="true"] .gonin-card__cost { color: inherit; }
.today-sheet .gonin-card--hand { flex: none; gap: 8px; min-height: 52px; padding: 3px 10px 3px 6px; }
.gonin-card--hand img { width: 28px; height: 32px; }
.gonin-card--hand i { width: 28px; height: 28px; font-size: 17px; }
.gonin-card--hand b { font-size: 14px; white-space: nowrap; }
.gonin-card--hand small { font-size: 12px; white-space: nowrap; }
.today-sheet .gonin-card:disabled:not([aria-pressed="true"]) { border-style: dashed; color: #b9c7d2; }
.gonin__offer { display: grid; gap: 8px; }
.gonin__next { padding: 8px 12px; background: #2b465b; font-size: 14px; }
.today-sheet .gonin__next { padding: 8px 12px; }
.gonin__next b { font-size: 16px; }
.gonin__next span { display: block; color: #d8d0ff; font-size: 13px; }
.today-sheet .today-sheet__go:disabled { border-color: #6d8496; color: #d3dde4; background: #2b465b; cursor: default; }
.gonin__used { display: grid; grid-template-columns: 5em minmax(0, 1fr); gap: 8px; font-size: 14px; }

/* 次の相手の頭は、段を詰めて盤と札に高さを渡す。 */
.gonin--next .gonin__head { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; padding: 8px 16px; text-align: left; }
.gonin--next .gonin__head h2 { grid-column: 1 / -1; margin: 0; font-size: 20px; }
.gonin--next .gonin__head .gonin__habit { grid-column: 1 / -1; }
.gonin--next .gonin__head .gonin__steps { grid-column: 2; grid-row: 1; gap: 2px; margin: 0; }
.gonin--next .gonin__steps li { width: 30px; height: 30px; border-width: 3px; }
.gonin--next .gonin__steps img { width: 22px; height: 25px; }
.gonin--next .gonin__steps b { width: 13px; height: 13px; font-size: 11px; }
.gonin-next { padding-top: 10px; }
/* 背の低い縦の画面は、ボタンを1段に並べて、盤と札を1画面に収める。 */
@media (max-height: 640px) {
  .today-veil--tall .gonin__stage { height: 290px; }
  .today-veil--tall .gonin-next .today-sheet__btns:not(.gonin__ask) { grid-template-columns: repeat(2, auto) minmax(0, 1fr); }
  .today-veil--tall .gonin-next .today-sheet__btns > .today-sheet__go { grid-column: -2; grid-row: 1; min-height: 50px; padding: 0 6px; font-size: 17px; }
  .today-veil--tall .gonin-next .today-sheet__btns > .today-sheet__wide { grid-column: 1 / 3; }
  .today-veil--tall .gonin-next .today-sheet__btns > button { padding-inline: 10px; }
}

@media (max-width: 340px) and (max-height: 640px) {
  .today-veil--tall .gonin-next .today-sheet__btns > .today-sheet__go { font-size: 15px; white-space: nowrap; }
  .today-veil--tall .gonin-next .today-sheet__btns > button { padding-inline: 7px; }
}

/* 横と背の低い横は、盤を左いっぱい、相手・札・ボタンを右に置く。 */
:is(.today-veil--wide, .today-veil--low) .gonin--next { max-width: 860px; }
:is(.today-veil--wide, .today-veil--low) .gonin--next .today-sheet__scroll { --board-height: min(100dvh - 60px, 540px); display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; gap: 0 16px; padding: 12px 16px; }
:is(.today-veil--wide, .today-veil--low) .gonin-next { display: contents; }
:is(.today-veil--wide, .today-veil--low) .gonin--next .gonin__head { grid-column: 2; }
:is(.today-veil--wide, .today-veil--low) .gonin__stage { grid-column: 1; grid-row: 1 / 4; width: calc(var(--board-height) * 0.778); height: var(--board-height); }
:is(.today-veil--wide, .today-veil--low) .gonin__side { grid-column: 2; align-content: center; padding: 6px 0; }
:is(.today-veil--wide, .today-veil--low) .gonin__hand { flex-wrap: wrap; overflow: visible; }
:is(.today-veil--wide, .today-veil--low) .gonin-next .today-sheet__btns { position: static; grid-column: 2; margin: 0; padding: 0; }
.today-veil--low .gonin--next .today-sheet__scroll { --board-height: calc(100dvh - 52px); padding: 8px 14px; }
.today-veil--low .gonin--next .gonin__head { padding: 5px 12px; }
.today-veil--low .gonin--next .gonin__side { gap: 3px; padding: 3px 0; }
.today-veil--low .gonin--next .gonin__hand { flex-wrap: nowrap; min-height: 50px; overflow-x: auto; }
.today-veil--low .gonin--next .today-sheet__btns .today-sheet__go { padding: 0 8px; font-size: 17px; }
.today-veil--low :is(.gonin--card, .gonin--done) .gonin__head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0 14px; padding: 6px 16px; }
.today-veil--low .gonin--card .gonin__head h2 { margin: 0; font-size: 19px; text-align: left; }
.today-veil--low :is(.gonin--card, .gonin--done) .gonin__head .gonin__steps { margin: 0; }
.today-veil--low .gonin__marks { grid-template-columns: repeat(8, minmax(0, 1fr)); }
.today-veil--low .gonin__offer { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.today-veil--low .gonin--card { max-width: 820px; }
.today-veil--low .gonin-pick .gonin-card { gap: 8px; padding: 6px 8px; }
.today-veil--low .gonin-top { grid-template-columns: 1fr 1fr; gap: 8px 16px; }
.today-veil--low .gonin-top > :not(.gonin__rule, .gonin__record) { grid-column: 1 / -1; }
</style>
