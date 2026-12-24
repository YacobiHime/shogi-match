<template>
  <!--
    今までの形のホーム(縦向き。docs/design/home-roadmap-design.mdの9-20)。相棒を太ももから上で大きく立たせ、
    四隅と左右の端に小さな札とボタン、下の中央に「つぎはこれ」の大きなボタンを置く。眺めるあいだは相棒と文の窓だけ。
    値と知らせはHomeLobby.vueと同じ形で、対局画面が用意する。横向きでは、前からのタイトル画面を使うのでここは出ない。
  -->
  <div class="shogi-stage" data-home-stage data-home-layout="classic">
    <h1 class="shogi-title__sr">shogi-match</h1>
    <button
      type="button"
      class="shogi-stage__partner"
      :class="[`shogi-stage__partner--${partner.kind}`, { 'shogi-stage__partner--hop': hop }]"
      :style="partnerStyle"
      :aria-label="`${partner.name}と話す`"
      :data-home-partner="partner.id"
      @click="emit('talk')"
    >
      <img :src="partner.src" alt="" aria-hidden="true">
    </button>
    <template v-if="!viewing">
      <!-- 左上の自分の札。押すとやこびノートのまとめ(名前がまだなら、名前を入れる)。 -->
      <button type="button" class="shogi-stage__me" :aria-label="me.name ? `${me.aria}。押すとやこびノート` : '名前を入れる'" data-home-me @click="me.name ? emit('me') : emit('name')">
        <b>{{ me.name || "名前を入れる" }}</b>
        <span v-if="me.badge" class="shogi-stage__me-badge">{{ me.badge }}</span>
        <small>{{ me.grade.join("") }} R{{ me.rating }}{{ streak >= 2 ? ` ・ 続けて${streak}日` : "" }}</small>
      </button>
      <!-- 右上のメニュー(9-8)。同期で選んでほしいときは琥珀の印。 -->
      <button type="button" class="shogi-stage__round shogi-stage__menu-button" aria-label="メニュー" data-home-menu-open @click="emit('menu')">
        <HomeIcon name="menu" />
        <span v-if="syncChoose" class="shogi-stage__mark" data-sync-mark="choose" aria-hidden="true"></span>
      </button>
      <p v-if="toast" class="shogi-stage__toast" role="status" data-sync-toast>{{ toast }}</p>
      <!-- おしらせのバナー(9-6)。 -->
      <button
        v-if="banner"
        type="button"
        class="shogi-stage__banner"
        :style="swipe.style.value"
        :data-home-banner="banner.id"
        v-on="swipe.handlers"
        @pointerenter="emit('bannerHold', true)"
        @pointerleave="emit('bannerHold', false)"
      >
        <span :key="banner.id" class="shogi-stage__banner-body" :style="{ '--from': bannerFrom }">
          <HomeIcon :name="banner.icon" />
          <span><b>{{ banner.title }}</b><small>{{ banner.text }}</small></span>
        </span>
        <i v-if="bannerCount > 1" aria-hidden="true"><span v-for="n in bannerCount" :key="n" :class="{ 'is-on': n - 1 === bannerIndex }"></span></i>
      </button>
      <!-- めざす先(10章)。いつも同じ場所に、竜王戦・竜王まであとどれだけかを見せる。押すと目標のシート。小さいスマホでは、左の列の「目標」にする。 -->
      <button type="button" class="shogi-stage__goal" :aria-label="`めざす先：${goal.label} ${goal.note}。押すと目標`" data-home-goal @click="emit('sheet', 'goals')">
        <HomeIcon name="tournament" />
        <span><b>{{ goal.label }} <em>{{ goal.note }}</em></b><i aria-hidden="true"><span v-for="n in goal.total" :key="n" :class="{ 'is-on': n <= goal.done, 'is-now': n === goal.done + 1 }"></span></i></span>
      </button>
      <!-- 左の列は大会の記録、右の列は相棒(9-6)。賞状帳とニュースは、中身ができてから出す(10章)。 -->
      <div class="shogi-stage__col shogi-stage__col--left">
        <button type="button" class="shogi-stage__rb shogi-stage__rb--goals" data-home-goals @click="emit('sheet', 'goals')"><HomeIcon name="goals" /><span>目標</span></button>
        <button v-if="awardsAny" type="button" class="shogi-stage__rb" data-home-awards @click="emit('sheet', 'book')"><HomeIcon name="award" /><span>賞状帳</span></button>
        <button v-if="newsAny" type="button" class="shogi-stage__rb" :class="{ 'shogi-stage__rb--new': newsFresh }" data-home-news @click="emit('sheet', 'news')"><HomeIcon name="news" /><span>ニュース</span></button>
      </div>
      <div class="shogi-stage__col shogi-stage__col--right">
        <button type="button" class="shogi-stage__rb" data-home-partner-pick @click="emit('partners')"><HomeIcon name="partner" /><span>相棒</span></button>
        <button v-if="!calm" type="button" class="shogi-stage__rb" data-home-view @click="emit('view', true)"><HomeIcon name="view" /><span>眺める</span></button>
      </div>
    </template>
    <!-- 下に積む: 相棒の話(9-5。押すと相棒を押したのと同じく次の話)と、つぎはこれのまとまり。 -->
    <div class="shogi-stage__bottom">
      <div class="shogi-stage__talk" aria-live="polite" data-home-bubble @click="emit('talk')">
        <span class="shogi-stage__talk-who" :data-home-bubble-speaker="bubble.speaker">{{ bubble.name }}</span>
        <p>{{ bubble.text }}</p>
      </div>
      <div v-if="!viewing" class="shogi-stage__cluster">
        <div class="shogi-stage__cluster-top">
          <p class="shogi-stage__callout">{{ next.description }}</p>
          <button v-if="next.sub" type="button" class="shogi-stage__sub" v-bind="next.subAttrs" @click="emit('sub')">{{ next.sub }}</button>
        </div>
        <div class="shogi-stage__row">
          <button type="button" class="shogi-stage__side" data-home-pillar="tournament" @click="emit('mode', 'tournament')"><HomeIcon name="tournament" /><span>大会</span></button>
          <button type="button" class="shogi-stage__next" :data-next="next.id" @click="emit('next')">
            <span class="shogi-stage__next-icon"><HomeIcon :name="next.icon" /></span>
            <span class="shogi-stage__next-text"><small>つぎはこれ</small><b :class="{ 'shogi-stage__next-long': next.label.length > 6 }">{{ next.label }}</b></span>
            <span class="shogi-stage__next-go" aria-hidden="true">▶</span>
          </button>
          <button type="button" class="shogi-stage__side shogi-stage__side--story" data-story-tile @click="emit('mode', 'story')"><HomeIcon name="story" /><span>物語</span></button>
        </div>
      </div>
    </div>
    <button v-if="viewing" type="button" class="shogi-stage__restore" data-home-view-end @click="emit('view', false)"><HomeIcon name="view" /><span>もどす</span></button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import HomeIcon from "./HomeIcon.vue";
import { homePortraitPlacement } from "../../core/home/portrait-height.mjs";
import { useBannerSwipe } from "../../composables/useBannerSwipe";

// 色・きせかえなど、この形で使わない値も一緒に渡される。
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  viewing: boolean;
  hop: boolean;
  partner: { id: string; name: string; kind: string; src: string };
  me: { name: string; grade: string[]; rating: number; badge: string; aria: string };
  streak: number;
  banner: { id: string; icon: string; title: string; text: string } | null;
  bannerCount: number;
  bannerIndex: number;
  /** お知らせが出てくる側(1は右から、-1は左から)。 */
  bannerFrom: number;
  /** めざす先(core/home/home-near.mjsのhomeGoal)。 */
  goal: { label: string; note: string; done: number; total: number };
  /** まだ1局も指していない人には、はじめる前に要らないボタンを出さない。 */
  calm: boolean;
  awardsAny: boolean;
  newsAny: boolean;
  newsFresh: boolean;
  syncChoose: boolean;
  toast: string;
  bubble: { speaker: string; name: string; text: string };
  next: { id: string; label: string; description: string; icon: string; sub: string; subAttrs: Record<string, string> };
}>();
const emit = defineEmits<{
  talk: []; me: []; name: []; menu: []; next: []; sub: []; partners: [];
  view: [on: boolean]; sheet: [id: string]; mode: [id: string]; banner: [id: string]; bannerHold: [hold: boolean]; bannerStep: [step: number];
}>();

/** 立ち絵の身長差(9-19)。ドット絵は対象外。 */
const partnerStyle = computed(() => {
  if (props.partner.kind !== "portrait") return undefined;
  const { height, top } = homePortraitPlacement(props.partner.id);
  return { "--ph": height.toFixed(4), "--py": top.toFixed(4) };
});
/** お知らせを指と矢印で送る(9-22の2)。 */
const swipe = useBannerSwipe({
  step: (step) => emit("bannerStep", step),
  press: () => { if (props.banner) emit("banner", props.banner.id); },
  many: () => props.bannerCount > 1,
});
</script>

<style src="./HomeClassic.css"></style>
