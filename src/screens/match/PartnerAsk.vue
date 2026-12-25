<template>
  <!--
    だれに聞く？(docs/design/partner-help-design.mdの4章)。羽音か百花が相棒の対局で、閃きを押すと補助の欄に出る。
    いちばん左は、いつもの閃き(閃きのボタンのすぐ上。続けて2回押せば、いつもどおり)。
  -->
  <div class="shogi-game__rook-choice partner-ask" data-partner-ask role="group" :aria-label="PARTNER_HELP_TEXT.title">
    <span class="partner-ask__title"><img v-if="face" class="shogi-game__partner-face" :class="`shogi-game__partner-face--${face.faceKind}`" :src="face.face" alt="" draggable="false">{{ PARTNER_HELP_TEXT.title }}<em v-if="blocked" data-partner-ask-blocked>{{ PARTNER_HELP_TEXT.checked }}</em></span>
    <div>
      <button type="button" data-partner-ask-hint @click="emit('hint')">閃き<small>{{ PARTNER_HELP_TEXT.hint }}</small></button>
      <button type="button" data-partner-ask-go :disabled="blocked" @click="emit('ask')">{{ name }}に聞く<small>{{ PARTNER_HELP_TEXT.ask[partner] }}</small></button>
      <button type="button" data-partner-ask-close @click="emit('close')">やめる</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from "vue";
import { partnerEntry } from "../../core/progress/partner.mjs";
import { PARTNER_HELP_TEXT } from "../../data/partner-lines.mjs";

const props = defineProps({
  partner: { type: String, required: true },
  face: { type: Object as PropType<{ face: string; faceKind: string } | null>, default: null },
  /** 王手されている(先に受ける)。 */
  blocked: { type: Boolean, default: false },
});
const emit = defineEmits<{ hint: []; ask: []; close: [] }>();
const name = computed(() => partnerEntry(props.partner).short);
</script>
