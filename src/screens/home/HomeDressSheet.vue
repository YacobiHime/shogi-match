<template>
  <!-- きせかえのシート(docs/design/home-roadmap-design.mdの9-19)。押すとその場で替わる。確認も決定ボタンもない(UD:5-2)。 -->
  <section ref="root" class="dress l-panel" role="dialog" aria-label="きせかえ" tabindex="-1" data-home-dress>
    <header class="dress__head">
      <h2>きせかえ</h2>
      <button type="button" class="dress__bond" data-home-partner-pick @click="$emit('partners')">相棒の絆 ›</button>
      <button type="button" class="dress__close" aria-label="きせかえを閉じる" data-home-dress-close @click="$emit('close')">×</button>
    </header>
    <div v-for="row in rows" :key="row.kind" class="dress__group" role="group" :aria-label="row.label">
      <h3>{{ row.label }}</h3>
      <div class="dress__row">
        <button
          v-for="card in row.cards"
          :key="card.id"
          type="button"
          class="dress__item"
          :class="{ 'is-locked': !card.unlocked, 'is-on': card.selected }"
          :aria-pressed="card.unlocked ? card.selected : undefined"
          :aria-label="card.unlocked ? `${card.label}${card.fresh ? '（新しい）' : ''}` : `${card.label}（まだ）。${card.hint}`"
          :data-dress="`${row.kind}:${card.id}`"
          :data-locked="card.unlocked ? undefined : ''"
          @click="pick(row.kind, card)"
        >
          <span class="dress__pic" :class="[`dress__pic--${row.kind}`, `dress__pic--${card.id}`]">
            <img v-if="row.kind === 'partner'" :class="{ 'is-sprite': card.sprite }" :src="card.face" alt="" draggable="false">
            <HomeBackdrop v-else-if="row.kind === 'bg'" :bg="card.id" :asset-base-url="assetBaseUrl" thumb />
            <HomeIcon v-if="!card.unlocked" class="dress__lock" name="lock" />
          </span>
          <span class="dress__name">{{ card.label }}</span>
          <small v-if="!card.unlocked">{{ card.short }}</small>
          <i v-if="card.selected" class="dress__check" aria-hidden="true">✓</i>
          <i v-else-if="card.fresh" class="dress__new" aria-hidden="true">新</i>
        </button>
      </div>
    </div>
    <p class="dress__hint" role="status" data-dress-hint>{{ hint }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import HomeBackdrop from "./HomeBackdrop.vue";
import HomeIcon from "./HomeIcon.vue";

export type DressCard = { id: string; label: string; unlocked: boolean; selected: boolean; fresh?: boolean; short: string; hint: string; face?: string; sprite?: boolean };
const props = defineProps<{ assetBaseUrl: string; partners: DressCard[]; skins: DressCard[]; backgrounds: DressCard[] }>();
const emit = defineEmits<{ close: []; partners: []; pick: [kind: string, id: string] }>();

const rows = computed(() => [
  { kind: "partner", label: "相棒", cards: props.partners },
  { kind: "skin", label: "色", cards: props.skins },
  { kind: "bg", label: "背景", cards: props.backgrounds },
]);
/** まだのものを押したときの一言(条件)。 */
const hint = ref("");
function pick(kind: string, card: DressCard) {
  hint.value = card.unlocked ? "" : card.hint;
  if (card.unlocked) emit("pick", kind, card.id);
}
const root = ref<HTMLElement | null>(null);
onMounted(() => root.value?.focus({ preventScroll: true }));
</script>
