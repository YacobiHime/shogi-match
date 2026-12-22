<template>
  <div class="opening-maker" role="dialog" aria-modal="true" aria-label="定跡を作る" data-opening-maker>
    <div class="opening-maker__panel">
      <header class="opening-maker__header">
        <button type="button" class="opening-maker__back" aria-label="戻る" data-maker-back @click="goBack() || emit('close')">‹</button>
        <h3>{{ heading }}</h3>
        <span class="opening-maker__step" aria-hidden="true">{{ stepMark }}</span>
      </header>

      <!-- 一覧: 作った定跡と、作り方の2枚の札。 -->
      <div v-if="view === 'list'" class="opening-maker__body opening-maker__list" data-maker-list>
        <div class="opening-maker__starts">
          <button type="button" class="opening-maker__start" data-maker-new :disabled="full" @click="startNew">
            <b>新しく作る</b><small>はじめの形から、自分の手を指していく</small>
          </button>
          <button type="button" class="opening-maker__start" data-maker-develop :disabled="full" @click="view = 'base'">
            <b>発展させる</b><small>今ある定跡の続きや、途中から変えた形を作る</small>
          </button>
        </div>
        <p v-if="full" class="opening-maker__note">作れるのは{{ MY_OPENINGS_LIMIT }}個までだよ。使わない定跡を消すと作れるよ。</p>
        <p v-if="flash" class="opening-maker__flash" aria-live="polite">{{ flash }}</p>
        <p v-if="!openings.length" class="opening-maker__empty">まだ自作の定跡はないよ。盤で自分の手を指すだけで作れるよ。</p>
        <ul class="opening-maker__items">
          <li v-for="opening in openings" :key="opening.id" class="opening-maker__item" :data-maker-item="opening.id">
            <div class="opening-maker__item-head">
              <b>{{ opening.label }}</b>
              <span class="opening-maker__chip">{{ opening.kind === "castle" ? "囲い" : "戦法" }}</span>
              <span class="opening-maker__chip">{{ ROOK_LABELS[opening.rookStyle] }}</span>
              <span v-if="opening.sent" class="opening-maker__chip opening-maker__chip--sent">送った</span>
            </div>
            <small>{{ opening.blackMoves.length }}手{{ opening.branches.length ? `・分かれ${opening.branches.length}` : "" }}{{ opening.note ? `・${opening.note}` : "" }}</small>
            <div class="opening-maker__item-actions">
              <button type="button" data-maker-play @click="emit('play', opening.id)">この定跡で指す</button>
              <button type="button" data-maker-edit @click="editOpening(opening)">直す</button>
              <button type="button" data-maker-send @click="openSend(opening)">送る</button>
              <button v-if="removing !== opening.id" type="button" data-maker-remove @click="removing = opening.id">消す</button>
              <button v-else type="button" class="opening-maker__danger" data-maker-remove-ok @click="removeOpening(opening.id)">本当に消す</button>
            </div>
          </li>
        </ul>
      </div>

      <!-- 発展させる: もとの定跡を選ぶ。 -->
      <div v-else-if="view === 'base'" class="opening-maker__body" data-maker-bases>
        <p class="opening-maker__note">もとの定跡の手順を指したところから始まるよ。途中の手を押すと、そこから変えられるよ。</p>
        <section v-for="group in baseGroups" :key="group.label" class="opening-maker__bases">
          <h4>{{ group.label }}</h4>
          <div>
            <button v-for="base in group.items" :key="`${base.kind}:${base.id}`" type="button" :data-maker-base="base.id" @click="startFrom(base)">
              {{ base.label }}<small>{{ base.moves.length }}手</small>
            </button>
          </div>
        </section>
      </div>

      <!-- 盤で指す(基本の手順・分かれの手直し)。 -->
      <div v-else-if="view === 'board' || view === 'branch-edit' || view === 'name'" class="opening-maker__body opening-maker__boardview">
        <div ref="stageEl" class="opening-maker__stage">
          <div class="opening-maker__board" :style="boardBoxStyle">
            <ShogiMatchBoard
              :sfen="boardSfen"
              :last-move="boardLastMove"
              :allow-move="view !== 'name'"
              :mark-squares="boardMarks"
              :mobile="true"
              layout="portrait"
              :asset-base-url="assetBaseUrl"
              black-player-name="あなた"
              :white-player-name="view === 'branch-edit' ? '相手' : '相手（動かない）'"
              @usi-move="onBoardMove"
              @square-click="onSquareClick"
              @resize="onBoardResize"
            />
          </div>
        </div>
        <div class="opening-maker__side">
          <p v-if="message" class="opening-maker__message" aria-live="polite" data-maker-message>{{ message }}</p>

          <template v-if="view === 'board'">
            <p class="opening-maker__hint">自分の駒だけを動かして、定跡の手順を指してね。相手の駒は動かないよ。</p>
            <ol class="opening-maker__moves" aria-label="手順" data-maker-moves>
              <li v-for="(label, index) in mainLabels" :key="index">
                <button
                  type="button"
                  :class="{ 'opening-maker__move--base': index < baseLength, 'opening-maker__move--now': index + 1 === cursor }"
                  :aria-current="index + 1 === cursor"
                  @click="cursor = index + 1"
                >{{ label }}</button>
              </li>
            </ol>
            <p v-if="draft.base && cursor < baseLength" class="opening-maker__hint">ここから指すと、{{ draft.base.label }}から枝分かれするよ。</p>
            <div class="opening-maker__tools">
              <button type="button" :disabled="!cursor" @click="cursor = 0">最初へ</button>
              <button type="button" :disabled="!cursor" data-maker-undo @click="undoMain">1手戻す</button>
              <button type="button" class="opening-maker__primary" :disabled="!draft.moves.length" data-maker-next @click="toBranches">次へ（分かれを作る）</button>
            </div>
          </template>

          <template v-else-if="view === 'branch-edit' && editing">
            <p class="opening-maker__hint">{{ branchTitle(editing) }}。自分の手を押すとそこへ戻り、盤で指し直せるよ。相手はよく指す手で応じるよ。</p>
            <ol class="opening-maker__moves" aria-label="分かれの手順" data-maker-branch-moves>
              <li v-for="(label, index) in editLabels" :key="index">
                <button type="button" :class="{ 'opening-maker__move--now': index + 1 === editCursor }" @click="rewindBranch(index + 1)">{{ label }}</button>
              </li>
            </ol>
            <div class="opening-maker__tools">
              <button type="button" :disabled="!editCursor" @click="rewindBranch(editCursor - 1)">1手戻す</button>
              <button type="button" class="opening-maker__primary" data-maker-branch-done @click="finishBranchEdit">できた</button>
            </div>
          </template>

          <template v-else-if="view === 'name'">
            <label class="opening-maker__field">名前<small>{{ MY_OPENING_LABEL_MAX }}字まで</small>
              <input v-model="draft.label" :maxlength="MY_OPENING_LABEL_MAX" data-maker-label placeholder="たとえば「ぼくの棒銀」">
            </label>
            <div class="opening-maker__radios" role="radiogroup" aria-label="種類">
              <button v-for="option in KIND_OPTIONS" :key="option.id" type="button" role="radio" :aria-checked="draft.kind === option.id" :class="{ 'opening-maker__radio--on': draft.kind === option.id }" @click="draft.kind = option.id">{{ option.label }}</button>
            </div>
            <div class="opening-maker__radios" role="radiogroup" aria-label="飛車">
              <button v-for="option in ROOK_OPTIONS" :key="option.id" type="button" role="radio" :aria-checked="draft.rookStyle === option.id" :class="{ 'opening-maker__radio--on': draft.rookStyle === option.id }" @click="draft.rookStyle = option.id">{{ option.label }}</button>
            </div>
            <label class="opening-maker__field">ひとこと<small>なくてもよい</small>
              <input v-model="draft.note" :maxlength="MY_OPENING_NOTE_MAX" data-maker-note placeholder="ねらい・コツなど">
            </label>
            <p class="opening-maker__hint">緑のマスが完成形だよ。マスを押すと、そこを完成形から外したり戻したりできるよ。</p>
            <p class="opening-maker__check" :class="{ 'opening-maker__check--bad': !check.ok }" data-maker-check>{{ check.ok ? "✓" : "!" }} {{ check.summary }}</p>
            <div class="opening-maker__tools">
              <button type="button" @click="view = 'branches'">分かれに戻る</button>
              <button type="button" class="opening-maker__primary" :disabled="!draft.label.trim() || !completion.length" data-maker-save @click="save">保存する</button>
            </div>
          </template>
        </div>
      </div>

      <!-- 分かれ: 相手のよく指す手ごとの手順。自動で作り、手直しする。 -->
      <div v-else-if="view === 'branches'" class="opening-maker__body" data-maker-branches>
        <p v-if="growing" class="opening-maker__note" aria-live="polite">相手がよく指す手を調べて、分かれを作っているよ…</p>
        <template v-else>
          <p class="opening-maker__note">
            相手がよく指す手（プロの対局でよく出た手）と交互に指してみて、基本の手順のままでは指せない・駒を損する分かれを作ったよ。
            気になる分かれは盤で直してね。
          </p>
          <p v-if="!draft.branches.length" class="opening-maker__empty">分かれはいらないみたい。よく指す相手の手には、基本の手順のまま組めるよ。</p>
          <ul class="opening-maker__items">
            <li v-for="(branch, index) in draft.branches" :key="`${branch.after}:${branch.reply}`" class="opening-maker__item" data-maker-branch>
              <div class="opening-maker__item-head">
                <b>{{ branchTitle(branch) }}</b>
                <span class="opening-maker__chip">{{ Math.round(branch.share * 100) }}%</span>
                <span v-if="branch.edited" class="opening-maker__chip opening-maker__chip--sent">直した</span>
              </div>
              <small>{{ branchLabels(branch).join(" ") || "ここから先は案内しない" }}</small>
              <div class="opening-maker__item-actions">
                <button type="button" data-maker-branch-edit @click="editBranch(index)">盤で直す</button>
                <button type="button" @click="draft.branches.splice(index, 1)">消す</button>
              </div>
            </li>
          </ul>
          <div class="opening-maker__tools">
            <button type="button" @click="view = 'board'">手順に戻る</button>
            <button type="button" :disabled="draft.branches.length >= BRANCH_MAX" @click="regrow">作り直す</button>
            <button type="button" class="opening-maker__primary" data-maker-to-name @click="toName">次へ（名前）</button>
          </div>
        </template>
      </div>
    </div>

    <!-- 送る: 1枚の確認(6-2)。 -->
    <div v-if="sending" class="opening-maker__sheet" role="dialog" aria-modal="true" :aria-label="OPENING_SUBMIT_TEXT.title" data-maker-send-sheet @click.self="sending = null">
      <div class="opening-maker__sheet-panel">
        <h4>{{ OPENING_SUBMIT_TEXT.title }}</h4>
        <p><b>{{ sending.label }}</b>（{{ sending.blackMoves.length }}手{{ sending.branches.length ? `・分かれ${sending.branches.length}` : "" }}）</p>
        <p>{{ OPENING_SUBMIT_TEXT.body }}</p>
        <label class="opening-maker__field">{{ OPENING_SUBMIT_TEXT.penName }}
          <input v-model="penName" :maxlength="PEN_NAME_MAX" data-maker-pen :placeholder="MY_OPENING_TEXT.noName">
        </label>
        <p v-if="sendBlocker" class="opening-maker__check opening-maker__check--bad">{{ sendBlocker }}</p>
        <div class="opening-maker__tools">
          <button type="button" @click="sending = null">{{ OPENING_SUBMIT_TEXT.cancel }}</button>
          <button type="button" class="opening-maker__primary" :disabled="Boolean(sendBlocker) || sendBusy" data-maker-send-ok @click="sendNow">{{ OPENING_SUBMIT_TEXT.send }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch, type PropType } from "vue";
import ShogiMatchBoard from "../parts/ShogiMatchBoard.vue";
import { appendUsiMove, createGameRecord, enumerateLegalMoves } from "../../board/game-state";
import { moveLabel } from "../../core/analysis/research-record.mjs";
import {
  BRANCH_MAX, MY_OPENINGS_LIMIT, MY_OPENING_LABEL_MAX, MY_OPENING_NOTE_MAX, MY_OPENING_TEXT,
  checkMyOpening, completionCandidates, developableBases, guessMyOpeningKind, guessMyRookStyle, makerMoveLabel, makerMoveProblem,
  makerSfen, myOpeningHash, newMyOpeningId, normalizeMyOpening, type MyOpening,
} from "../../core/opening/my-openings.mjs";
import { branchGameMoves, growBranches, sfenAfterMoves, topReply, type Branch } from "../../core/opening/my-opening-branches.mjs";
import { OPENING_SUBMIT_TEXT, PEN_NAME_MAX, noteSent, openingPayload, sendOpening, submitAnonId, submitBlocker } from "../../core/opening/opening-submit.mjs";

const props = defineProps({
  openings: { type: Array as PropType<MyOpening[]>, required: true },
  assetBaseUrl: { type: String, default: "." },
  exhibit: { type: Boolean, default: false },
  appVersion: { type: String, default: "" },
  /** 開いたときに、この定跡を発展させる(定跡図鑑の「この定跡を発展させる」)。 */
  initialBase: { type: Object as PropType<{ kind: "strategy" | "castle"; id: string } | null>, default: null },
});
const emit = defineEmits<{
  close: [];
  change: [openings: MyOpening[]];
  play: [id: string];
}>();

const ROOK_LABELS: Record<string, string> = { static: "居飛車", ranging: "振り飛車", both: "どちらでも" };
const KIND_OPTIONS = [{ id: "strategy", label: "戦法" }, { id: "castle", label: "囲い" }] as const;
const ROOK_OPTIONS = [{ id: "static", label: "居飛車" }, { id: "ranging", label: "振り飛車" }, { id: "both", label: "どちらでも" }] as const;
const storage = typeof localStorage === "undefined" ? null : localStorage;

type View = "list" | "base" | "board" | "branches" | "branch-edit" | "name";
const view = ref<View>("list");
const message = ref("");
const flash = ref("");
const removing = ref("");
const full = computed(() => props.openings.length >= MY_OPENINGS_LIMIT);

type Draft = {
  id: string; moves: string[]; base: { kind: "strategy" | "castle"; id: string; label: string; from: number } | null;
  branches: Branch[]; mainOpponent: string[]; label: string; note: string; kind: "strategy" | "castle";
  rookStyle: "static" | "ranging" | "both"; removed: string[]; createdAt: number; kindTouched: boolean;
};
const blankDraft = (): Draft => ({
  id: "", moves: [], base: null, branches: [], mainOpponent: [], label: "", note: "", kind: "strategy",
  rookStyle: "static", removed: [], createdAt: 0, kindTouched: false,
});
const draft = reactive<Draft>(blankDraft());
const cursor = ref(0);
const baseLength = ref(0);

const heading = computed(() => ({
  list: "自作の定跡", base: "もとの定跡をえらぶ", board: "手順を指す", branches: "相手の手の分かれ", "branch-edit": "分かれを直す", name: "名前と確かめ",
}[view.value]));
const stepMark = computed(() => ({ board: "1/3", branches: "2/3", "branch-edit": "2/3", name: "3/3" } as Record<string, string>)[view.value] ?? "");

const baseGroups = computed(() => {
  const bases = developableBases();
  return [
    { label: "戦法", items: bases.filter(({ kind }) => kind === "strategy") },
    { label: "囲い", items: bases.filter(({ kind }) => kind === "castle") },
  ].filter(({ items }) => items.length);
});

function resetDraft() {
  Object.assign(draft, blankDraft());
  cursor.value = 0;
  baseLength.value = 0;
  message.value = "";
}
function startNew() {
  resetDraft();
  view.value = "board";
}
function startFrom(base: { kind: "strategy" | "castle"; id: string; label: string; moves: string[] }) {
  resetDraft();
  draft.moves = [...base.moves];
  draft.base = { kind: base.kind, id: base.id, label: base.label, from: base.moves.length };
  draft.kind = base.kind;
  draft.label = `${base.label}改`.slice(0, MY_OPENING_LABEL_MAX);
  cursor.value = base.moves.length;
  baseLength.value = base.moves.length;
  view.value = "board";
  message.value = `${base.label}の形から始めるよ。続きを指してね`;
}
if (props.initialBase) {
  const base = developableBases().find(({ kind, id }) => kind === props.initialBase?.kind && id === props.initialBase?.id);
  if (base) startFrom(base);
}
function editOpening(opening: MyOpening) {
  resetDraft();
  draft.id = opening.id;
  draft.moves = [...opening.blackMoves];
  draft.base = opening.base ? { ...opening.base, kind: opening.base.kind as "strategy" | "castle" } : null;
  draft.branches = opening.branches.map((branch) => ({ ...branch, moves: [...branch.moves], opponent: [...branch.opponent] }));
  draft.label = opening.label;
  draft.note = opening.note;
  draft.kind = opening.kind as "strategy" | "castle";
  draft.kindTouched = true;
  draft.rookStyle = opening.rookStyle as Draft["rookStyle"];
  const auto = completionCandidates(opening.blackMoves).map(([square]) => square);
  const kept = new Set(opening.completionSquares.map(([square]) => square));
  draft.removed = auto.filter((square) => !kept.has(square));
  draft.createdAt = opening.createdAt;
  cursor.value = draft.moves.length;
  baseLength.value = opening.base?.from ?? 0;
  view.value = "board";
}

// ---- 基本の手順の盤 ----
const mainSfen = computed(() => makerSfen(draft.moves.slice(0, cursor.value)) ?? makerSfen([]) ?? "");
const mainLabels = computed(() => draft.moves.map((_, index) => makerMoveLabel(draft.moves, index)));
function undoMain() {
  if (!cursor.value) return;
  draft.moves = draft.moves.slice(0, cursor.value - 1);
  cursor.value = draft.moves.length;
  message.value = "";
}

// ---- 分かれ ----
const growing = ref(false);
function opponentLabels(moves: string[]) {
  let sfen = makerSfen([]) ?? "";
  let previous = "";
  return moves.map((usi) => {
    const label = moveLabel(sfen, usi, previous);
    sfen = sfenAfterMoves([usi], sfen) ?? sfen;
    previous = usi;
    return label;
  });
}
function branchTitle(branch: Branch) {
  const game = branchGameMoves(draft.moves, draft.mainOpponent, branch);
  const labels = opponentLabels(game.slice(0, branch.after * 2));
  return `${branch.after}手目の${labels[branch.after * 2 - 2] ?? ""}に、相手が${(labels[branch.after * 2 - 1] ?? "").replace(/^△/, "△")}なら`;
}
function branchLabels(branch: Branch) {
  const game = branchGameMoves(draft.moves, draft.mainOpponent, branch);
  return opponentLabels(game).slice(branch.after * 2).filter((label) => label.startsWith("▲")).slice(0, 8);
}
async function grow(keepEdited: boolean) {
  growing.value = true;
  await new Promise((resolve) => setTimeout(resolve, 30));
  const kept = keepEdited ? draft.branches.filter(({ edited }) => edited) : [];
  try {
    const result = growBranches(draft.moves, { keep: kept });
    draft.mainOpponent = result.main.opponent;
    draft.branches = [...kept, ...result.branches].sort((a, b) => a.after - b.after || b.share - a.share).slice(0, BRANCH_MAX);
  } catch {
    draft.branches = kept;
  }
  growing.value = false;
}
function toBranches() {
  view.value = "branches";
  const fresh = !draft.branches.length || draft.branches.some((branch) => branch.after > draft.moves.length);
  if (fresh || !draft.mainOpponent.length) void grow(true);
}
function regrow() {
  void grow(true);
}

// ---- 分かれの手直し ----
const editIndex = ref(-1);
const editing = computed(() => draft.branches[editIndex.value] ?? null);
const editCursor = ref(0);
function editBranch(index: number) {
  editIndex.value = index;
  editCursor.value = draft.branches[index]?.moves.length ?? 0;
  message.value = "";
  view.value = "branch-edit";
}
const editGame = computed(() => (editing.value ? branchGameMoves(draft.moves, draft.mainOpponent, {
  ...editing.value, moves: editing.value.moves.slice(0, editCursor.value), opponent: editing.value.opponent.slice(0, editCursor.value),
}) : []));
const editLabels = computed(() => {
  const branch = editing.value;
  if (!branch) return [];
  const game = branchGameMoves(draft.moves, draft.mainOpponent, branch);
  return opponentLabels(game).slice(branch.after * 2).filter((label) => label.startsWith("▲"));
});
function rewindBranch(count: number) {
  editCursor.value = Math.max(0, count);
}
function playBranchMove(usi: string) {
  const branch = editing.value;
  if (!branch) return;
  const before = sfenAfterMoves(editGame.value);
  const after = before ? sfenAfterMoves([usi], before) : null;
  if (!after) {
    message.value = "その手は指せないよ";
    return;
  }
  const moves = [...branch.moves.slice(0, editCursor.value), usi];
  const opponent = branch.opponent.slice(0, editCursor.value);
  const reply = topReply(after);
  if (reply) opponent.push(reply);
  draft.branches[editIndex.value] = { ...branch, moves, opponent, edited: true };
  editCursor.value = moves.length;
  message.value = reply ? "" : "相手の手が見つからないよ";
}
function finishBranchEdit() {
  const branch = editing.value;
  if (branch) draft.branches[editIndex.value] = { ...branch, moves: branch.moves.slice(0, editCursor.value), opponent: branch.opponent.slice(0, editCursor.value) };
  editIndex.value = -1;
  view.value = "branches";
}

// ---- 名前と確かめ ----
const autoCompletion = computed(() => completionCandidates(draft.moves));
const completion = computed(() => autoCompletion.value.filter(([square]) => !draft.removed.includes(square)));
function toName() {
  if (!draft.kindTouched) draft.kind = guessMyOpeningKind(draft.moves);
  draft.rookStyle = draft.kindTouched && draft.id ? draft.rookStyle : guessMyRookStyle(draft.moves, draft.kind);
  message.value = "";
  view.value = "name";
}
watch(() => draft.kind, (kind, previous) => {
  if (view.value === "name" && previous && kind !== previous) {
    draft.kindTouched = true;
    draft.rookStyle = guessMyRookStyle(draft.moves, kind);
  }
});
function newGame() {
  const record = createGameRecord();
  return {
    sfen: () => record.position.sfen,
    legalMoves: () => enumerateLegalMoves(record.position).map(({ usi }) => usi),
    play: (usi: string) => appendUsiMove(record, usi),
  };
}
function draftOpening(): MyOpening | null {
  const now = Date.now();
  return normalizeMyOpening({
    id: draft.id || newMyOpeningId(now),
    kind: draft.kind,
    label: draft.label.trim() || "名前のない定跡",
    note: draft.note,
    blackMoves: draft.moves,
    completionSquares: completion.value,
    rookStyle: draft.rookStyle,
    base: draft.base,
    branches: draft.branches,
    createdAt: draft.createdAt || now,
    updatedAt: now,
  });
}
// 名前と説明を打つたびに確かめ直さないよう、手順・種類・完成形・飛車だけで確かめる。
const checkKey = computed(() => (view.value === "name" ? JSON.stringify([draft.moves, draft.kind, draft.removed, draft.rookStyle]) : ""));
const check = computed(() => {
  if (!checkKey.value) return { ok: false, summary: "", problems: [] };
  const opening = normalizeMyOpening({
    id: draft.id || "my-check-0000", kind: draft.kind, label: "確かめ", blackMoves: draft.moves, completionSquares: completion.value, rookStyle: draft.rookStyle,
  });
  if (!opening) return { ok: false, summary: "手順がないよ", problems: [] };
  return checkMyOpening(opening, { newGame, registered: props.openings });
});
function save() {
  const opening = draftOpening();
  if (!opening) return;
  const previous = props.openings.find(({ id }) => id === opening.id);
  const kept = previous?.sent && previous.sent.hash === myOpeningHash(opening) ? previous.sent : null;
  const saved = { ...opening, sent: kept, author: previous?.author ?? "" };
  const list = previous ? props.openings.map((entry) => (entry.id === saved.id ? saved : entry)) : [saved, ...props.openings];
  emit("change", list.slice(0, MY_OPENINGS_LIMIT));
  flash.value = check.value.ok
    ? `「${saved.label}」を保存したよ。作戦カードの「自作の定跡」から選べるよ`
    : `「${saved.label}」を保存したよ（${check.value.summary}）`;
  resetDraft();
  view.value = "list";
}
function removeOpening(id: string) {
  emit("change", props.openings.filter((entry) => entry.id !== id));
  removing.value = "";
}

// ---- 盤の共通 ----
const boardSfen = computed(() => {
  if (view.value === "branch-edit") return sfenAfterMoves(editGame.value) ?? "";
  if (view.value === "name") return makerSfen(draft.moves) ?? "";
  return mainSfen.value;
});
const boardLastMove = computed(() => {
  if (view.value === "branch-edit") return editGame.value.at(-1) ?? "";
  if (view.value === "board") return draft.moves[cursor.value - 1] ?? "";
  return "";
});
const boardMarks = computed(() => (view.value === "name"
  ? autoCompletion.value.map(([square]) => ({
    file: Number(square[0]), rank: square.charCodeAt(1) - 96, tone: (draft.removed.includes(square) ? "reach" : "key") as "reach" | "key",
  }))
  : []));
function onBoardMove(usi: string) {
  if (view.value === "branch-edit") {
    playBranchMove(usi);
    return;
  }
  if (view.value !== "board") return;
  const before = draft.moves.slice(0, cursor.value);
  const problem = makerMoveProblem(before, usi);
  if (problem) {
    message.value = problem;
    return;
  }
  // 途中の手から指したら、その先を書き換える(定跡は1本の手順。分かれは次の段で作る)。
  draft.moves = [...before, usi];
  cursor.value = draft.moves.length;
  if (draft.base && before.length < baseLength.value) {
    draft.base = { ...draft.base, from: before.length };
    baseLength.value = before.length;
    message.value = `${draft.base.label}の${before.length + 1}手目から枝分かれしたよ`;
  } else {
    message.value = "";
  }
  // 手順を変えたら、前に作った自動の分かれは作り直す(直した分かれは残す)。
  draft.branches = draft.branches.filter(({ edited, after }) => edited && after <= before.length);
}
function onSquareClick(square: string) {
  if (view.value !== "name") return;
  if (!autoCompletion.value.some(([candidate]) => candidate === square)) return;
  draft.removed = draft.removed.includes(square) ? draft.removed.filter((entry) => entry !== square) : [...draft.removed, square];
}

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

// ---- 送る ----
const sending = ref<MyOpening | null>(null);
const penName = ref("");
const sendBusy = ref(false);
const sendCheck = computed(() => (sending.value ? checkMyOpening(sending.value, { newGame, registered: props.openings }) : { ok: false, summary: "" }));
const sendBlocker = computed(() => (sending.value ? submitBlocker(sending.value, {
  checkOk: sendCheck.value.ok,
  storage,
  hostname: typeof location === "undefined" ? "" : location.hostname,
  exhibit: props.exhibit,
}) : ""));
function openSend(opening: MyOpening) {
  sending.value = opening;
  penName.value = opening.author ?? "";
}
async function sendNow() {
  const opening = sending.value;
  if (!opening || sendBlocker.value) return;
  sendBusy.value = true;
  const ok = await sendOpening({
    payload: openingPayload({ opening, anon: submitAnonId(storage), author: penName.value, check: sendCheck.value, app: props.appVersion }),
  });
  sendBusy.value = false;
  if (ok) {
    noteSent(storage);
    const sent = { ...opening, author: penName.value.trim(), sent: { at: Date.now(), hash: myOpeningHash(opening) } };
    emit("change", props.openings.map((entry) => (entry.id === sent.id ? sent : entry)));
  }
  flash.value = ok ? OPENING_SUBMIT_TEXT.sent : OPENING_SUBMIT_TEXT.failed;
  sending.value = null;
}

/** 戻る操作。中の段を1つ戻したらtrue、一覧ならfalse(親が閉じる)。 */
function goBack() {
  if (sending.value) {
    sending.value = null;
    return true;
  }
  const previous: Partial<Record<View, View>> = { base: "list", board: draft.base && !draft.id ? "base" : "list", branches: "board", "branch-edit": "branches", name: "branches" };
  const to = previous[view.value];
  if (!to) return false;
  if (view.value === "branch-edit") finishBranchEdit();
  else view.value = to;
  if (to === "list") resetDraft();
  return true;
}
defineExpose({ goBack });
</script>

<style>
.shogi-game .opening-maker {
  position: fixed; inset: 0; z-index: 85; display: grid; place-items: center; padding: 0.5rem; box-sizing: border-box;
  background: rgba(10, 18, 26, 0.55);
}
.shogi-game .opening-maker__panel {
  display: grid; grid-template-rows: auto minmax(0, 1fr); width: min(100%, 980px); height: min(100%, 860px);
  background: #fbf7ee; color: #2b2116; border-radius: 14px; overflow: hidden; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}
.shogi-game .opening-maker__header {
  display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: center; gap: 0.5rem; padding: 0.4rem 0.75rem;
  border-bottom: 1px solid #e3d7c2;
}
.shogi-game .opening-maker__header h3 { margin: 0; font-size: 1.1rem; }
/* 全体のボタンの書式(.shogi-game button)に負けないよう、場面の中に限って書く。 */
.shogi-game .opening-maker button.opening-maker__back {
  display: grid; place-items: center; width: 44px; min-width: 44px; height: 44px; min-height: 44px; border-radius: 50%;
  border: 1px solid #cdbb9c; background: #fff; color: #3b2f22; font-size: 1.6rem; line-height: 1; padding: 0 0 0.15rem;
}
.shogi-game .opening-maker__step { font-size: 0.85rem; color: #7a6a52; }
.shogi-game .opening-maker__body { overflow: auto; padding: 0.75rem; display: grid; align-content: start; gap: 0.6rem; min-height: 0; }
.shogi-game .opening-maker__starts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.6rem; }
.shogi-game .opening-maker button.opening-maker__start {
  display: grid; gap: 0.2rem; text-align: left; padding: 0.9rem; border-radius: 12px; border: 2px solid #c9a86a; background: #fff; color: #3b2f22;
}
.shogi-game .opening-maker__start b { font-size: 1.1rem; color: #3b2f22; }
.shogi-game .opening-maker__start small, .shogi-game .opening-maker__item small { color: #6b5b44; }
.shogi-game .opening-maker__note, .shogi-game .opening-maker__hint { margin: 0; color: #5a4a33; font-size: 0.92rem; }
.shogi-game .opening-maker__flash { margin: 0; padding: 0.5rem 0.7rem; border-radius: 8px; background: #e6f3e2; color: #234a1c; }
.shogi-game .opening-maker__empty { margin: 0; color: #7a6a52; }
.shogi-game .opening-maker__items { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.shogi-game .opening-maker__item { display: grid; gap: 0.3rem; padding: 0.6rem 0.7rem; border-radius: 10px; background: #fff; border: 1px solid #e3d7c2; }
.shogi-game .opening-maker__item-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }
.shogi-game .opening-maker__chip { font-size: 0.75rem; padding: 0.05rem 0.45rem; border-radius: 999px; background: #efe5d3; color: #5a4a33; }
.shogi-game .opening-maker__chip--sent { background: #dcebd6; color: #2c5523; }
.shogi-game .opening-maker__item-actions, .shogi-game .opening-maker__tools { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.shogi-game .opening-maker__item-actions button, .shogi-game .opening-maker__tools button, .shogi-game .opening-maker__bases button,
.shogi-game .opening-maker__radios button {
  min-height: 40px; padding: 0.3rem 0.75rem; border-radius: 8px; border: 1px solid #cdbb9c; background: #fff; color: #2b2116;
}
.shogi-game .opening-maker__tools .opening-maker__primary, .shogi-game .opening-maker__primary {
  background: #8a5a1c; color: #fff; border-color: #8a5a1c; margin-left: auto;
}
.shogi-game .opening-maker__danger { background: #a3312a !important; color: #fff !important; border-color: #a3312a !important; }
.shogi-game .opening-maker button:disabled { opacity: 0.5; }
.shogi-game .opening-maker__bases h4 { margin: 0.3rem 0; font-size: 0.95rem; }
.shogi-game .opening-maker__bases > div { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.shogi-game .opening-maker__bases small { margin-left: 0.3rem; color: #7a6a52; }
.shogi-game .opening-maker__boardview { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(260px, 1fr) auto; overflow: hidden; }
.shogi-game .opening-maker__stage { min-height: 0; display: grid; place-items: center; overflow: hidden; }
.shogi-game .opening-maker__board { position: relative; }
.shogi-game .opening-maker__board .shogi-match-theme-controls { display: none; }
.shogi-game .opening-maker__side { display: grid; gap: 0.5rem; align-content: start; overflow: auto; max-height: 42vh; }
.shogi-game .opening-maker__moves { list-style: none; margin: 0; padding: 0; display: flex; gap: 0.3rem; overflow-x: auto; }
.shogi-game .opening-maker__moves button {
  white-space: nowrap; min-height: 36px; padding: 0.2rem 0.5rem; border-radius: 6px; border: 1px solid #d9cab0; background: #fff; color: #2b2116;
}
.shogi-game .opening-maker__moves .opening-maker__move--base { color: #8b7d68; background: #f3ede2; }
.shogi-game .opening-maker__moves .opening-maker__move--now { border-color: #2f7d32; box-shadow: inset 0 0 0 1px #2f7d32; }
.shogi-game .opening-maker__message { margin: 0; padding: 0.4rem 0.6rem; border-radius: 8px; background: #fff4dc; }
.shogi-game .opening-maker__field { display: grid; gap: 0.2rem; font-weight: 600; }
.shogi-game .opening-maker__field small { font-weight: 400; color: #7a6a52; margin-left: 0.4rem; }
.shogi-game .opening-maker__field input { font: inherit; padding: 0.45rem 0.6rem; border-radius: 8px; border: 1px solid #cdbb9c; }
.shogi-game .opening-maker__radios { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.shogi-game .opening-maker__radios .opening-maker__radio--on { background: #2f7d32; color: #fff; border-color: #2f7d32; }
.shogi-game .opening-maker__check { margin: 0; padding: 0.4rem 0.6rem; border-radius: 8px; background: #e6f3e2; color: #234a1c; }
.shogi-game .opening-maker__check--bad { background: #fbe4e1; color: #7a1f17; }
.shogi-game .opening-maker__sheet {
  position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 1rem; background: rgba(10, 18, 26, 0.5);
}
.shogi-game .opening-maker__sheet-panel {
  width: min(100%, 460px); display: grid; gap: 0.6rem; padding: 1rem; border-radius: 14px; background: #fbf7ee; color: #2b2116;
}
.shogi-game .opening-maker__sheet-panel h4, .shogi-game .opening-maker__sheet-panel p { margin: 0; }
@media (min-width: 760px) and (min-aspect-ratio: 1/1) {
  .shogi-game .opening-maker__boardview { grid-template-columns: minmax(0, 1.2fr) minmax(280px, 1fr); grid-template-rows: minmax(0, 1fr); }
  .shogi-game .opening-maker__side { max-height: none; }
  .shogi-game .opening-maker__moves { flex-wrap: wrap; }
}
</style>
