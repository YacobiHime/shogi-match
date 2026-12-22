<template>
  <!--
    開発者に意見を送る(docs/design/feedback-design.md)。やこびノートの設定と、対局中の右上のメニューから開く。
    種類を選び、文を書き、対局中なら今の局面もつけられる。送ったら「届けたよ」を見せて閉じる。
    最初のフォーカスは種類の1つ目(スマホでいきなりキーボードを出さない。UD:5-2、U:3-1)。戻る・Escは閉じる。
  -->
  <div
    class="shogi-game__confirm shogi-game__confirm--over-home"
    role="dialog"
    aria-modal="true"
    aria-labelledby="feedback-title"
    data-feedback
    :data-step="sent ? 'sent' : 'write'"
    @click.self="close"
  >
    <div ref="panel" class="shogi-game__confirm-panel shogi-welcome feedback">
      <template v-if="!sent">
        <h2 id="feedback-title">{{ T.title }}</h2>
        <p class="feedback__lead">{{ T.lead }}</p>
        <fieldset class="feedback__kinds">
          <legend>{{ T.kind }}</legend>
          <label v-for="entry in FEEDBACK_KINDS" :key="entry.id" class="feedback__kind" :data-feedback-kind="entry.id">
            <input
              v-model="kind"
              type="radio"
              name="feedback-kind"
              :value="entry.id"
            >
            <span>{{ entry.label }}</span>
          </label>
        </fieldset>
        <p v-if="kindHint" class="feedback__hint">{{ kindHint }}</p>
        <textarea
          v-model="text"
          class="feedback__text"
          :maxlength="FEEDBACK_TEXT_MAX"
          :placeholder="T.placeholder"
          :aria-label="T.placeholder"
          rows="5"
          data-feedback-text
        />
        <p class="feedback__count" aria-live="polite">{{ text.length }} / {{ FEEDBACK_TEXT_MAX }}</p>
        <label v-if="sfen" class="feedback__attach" data-feedback-attach>
          <input v-model="attach" type="checkbox">
          <span>{{ T.attach }}</span>
        </label>
        <p class="feedback__note">{{ T.privacy }}</p>
        <p v-if="error" class="feedback__error" role="alert" data-feedback-error>{{ error }}</p>
        <div class="feedback__row">
          <button type="button" class="shogi-welcome__skip" data-feedback-cancel @click="close">{{ T.cancel }}</button>
          <button
            type="button"
            class="shogi-game__confirm-primary"
            data-feedback-send
            :disabled="busy || !text.trim()"
            @click="send"
          >{{ busy ? T.sending : T.send }}</button>
        </div>
      </template>
      <template v-else>
        <h2 id="feedback-title">{{ T.title }}</h2>
        <p class="feedback__sent" role="status" data-feedback-sent>{{ T.sent }}</p>
        <button ref="closeButton" type="button" class="shogi-game__confirm-primary" data-feedback-close @click="close">{{ T.close }}</button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, type PropType } from "vue";
import {
  FEEDBACK_KINDS,
  FEEDBACK_TEXT,
  FEEDBACK_TEXT_MAX,
  feedbackBlocker,
  feedbackPayload,
  noteFeedbackSent,
  sendFeedback,
} from "../../core/save/feedback.mjs";

const props = defineProps({
  /** 開いた場所(note・match)。 */
  place: { type: String as PropType<"note" | "match">, default: "note" },
  /** 対局中に開いたときの今の局面(なければ空)。 */
  sfen: { type: String, default: "" },
  ply: { type: Number, default: 0 },
});
const emit = defineEmits<{ close: [] }>();

const T = FEEDBACK_TEXT;
const kind = ref("bug");
const text = ref("");
const attach = ref(true);
const busy = ref(false);
const error = ref("");
const sent = ref(false);
const panel = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);

const kindHint = computed(() => FEEDBACK_KINDS.find((entry) => entry.id === kind.value)?.hint ?? "");

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function send() {
  if (busy.value) return;
  const blocker = feedbackBlocker({ text: text.value, storage: storage(), hostname: window.location.hostname });
  if (blocker) {
    error.value = blocker;
    return;
  }
  error.value = "";
  busy.value = true;
  const payload = feedbackPayload({
    kind: kind.value,
    text: text.value,
    place: props.place,
    width: window.innerWidth,
    height: window.innerHeight,
    sfen: attach.value ? props.sfen : "",
    ply: props.ply,
  });
  const ok = await sendFeedback({ payload });
  busy.value = false;
  if (!ok) {
    error.value = T.failed;
    return;
  }
  noteFeedbackSent(storage());
  sent.value = true;
  await nextTick();
  closeButton.value?.focus();
}

function close() {
  if (busy.value) return;
  emit("close");
}

/** 戻る操作。段はないので、いつも閉じる(呼んだ側が閉じる)。 */
function goBack() {
  return false;
}
defineExpose({ goBack });

onMounted(() => {
  panel.value?.querySelector<HTMLInputElement>("input[type=radio]:checked")?.focus();
});
</script>

<style scoped>
.feedback { max-width: min(32em, 100%); text-align: left; }
.feedback h2 { margin: 0 0 0.3em; }
.feedback__lead { margin: 0 0 0.6em; }
.feedback__kinds { display: flex; flex-wrap: wrap; gap: 0.4em; margin: 0 0 0.3em; padding: 0; border: 0; }
.feedback__kinds legend { margin-bottom: 0.3em; padding: 0; font-size: 0.9em; opacity: 0.85; }
.feedback__kind { position: relative; display: inline-flex; }
.feedback__kind input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
.feedback__kind span {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 0.9em;
  border: 1px solid var(--line, rgba(255, 255, 255, 0.35));
  border-radius: 999px;
  font-weight: 700;
}
.feedback__kind input:checked + span { border-color: var(--amber); color: var(--night-deep); background: var(--amber); }
.feedback__kind input:focus-visible + span { outline: 2px solid var(--ivory, #fff); outline-offset: 2px; }
.feedback__hint, .feedback__note, .feedback__count { margin: 0.2em 0; font-size: 0.85em; opacity: 0.85; }
.feedback__count { text-align: right; }
.feedback__text {
  box-sizing: border-box;
  width: 100%;
  min-height: 7em;
  margin-top: 0.3em;
  padding: 0.6em;
  border-radius: 8px;
  font: inherit;
  font-size: max(16px, 1em);
  resize: vertical;
}
.feedback__attach { display: flex; align-items: center; gap: 0.5em; min-height: 44px; }
.feedback__attach input { width: 1.2em; height: 1.2em; }
.feedback__error { color: #f6b2ae; font-weight: 700; }
.feedback__row { display: flex; justify-content: flex-end; gap: 0.6em; margin-top: 0.4em; }
.feedback__sent { font-weight: 700; font-size: 1.1em; }
</style>
