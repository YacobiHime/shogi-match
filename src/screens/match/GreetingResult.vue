<template>
  <!-- 結果の窓の相手の行(docs/design/greeting-design.mdの4-2)。相手の終局の一言と「お礼を言う」。言ったら、返事に替わる。 -->
  <div ref="root" class="greeting-result" :style="lock ? { minHeight: `${lock}px` } : undefined" data-result-greeting>
    <p aria-live="polite"><small v-if="ending.mine">{{ ending.mine }}</small>{{ ending.text }}</p>
    <button v-if="!ending.done" type="button" data-greeting-thank @click="thank">{{ GREETING_TEXT.thank }}</button>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { GREETING_TEXT } from "../../data/greeting-lines.mjs";

defineProps<{ ending: { mine: string; text: string; done: boolean } }>();
const emit = defineEmits<{ thank: [] }>();
const root = ref<HTMLElement>();
/** 返事に替わっても、下のボタンが動かないように、押したときの高さを保つ。 */
const lock = ref(0);
function thank() {
  lock.value = root.value?.getBoundingClientRect().height ?? 0;
  emit("thank");
}
</script>

<style scoped>
.greeting-result { box-sizing: border-box; display: flex; gap: 10px; align-items: center; min-height: 58px; margin: 6px 0; padding: 6px 10px; border: 1px solid rgba(255, 252, 244, 0.22); border-radius: 4px; background: rgba(23, 38, 50, 0.55); text-align: left; }
.greeting-result p { flex: 1 1 auto; min-width: 0; margin: 0; color: var(--ivory); font-weight: 700; line-height: 1.4; overflow-wrap: anywhere; word-break: auto-phrase; }
.greeting-result small { display: block; color: var(--amber); font-size: 0.82em; font-weight: 700; }
.shogi-game .greeting-result button { flex: none; min-height: 44px; padding: 0 12px; font-size: 0.95em; }
</style>
