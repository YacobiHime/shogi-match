<template>
  <!--
    相棒が立つホーム(docs/design/home-roadmap-design.mdの9章。形は9-19、スマホの横は9-22の1)。
    紺と橙・あたたかい・青は同じ配置で塗りだけが違い、緑(ウマ娘風)は紋章・ゲージ・大きな文字のおしらせの配置。
    スマホの横では、緑も同じ配置にして色だけを緑にする(紋章とゲージは高さが要る)。
    値の用意と押したあとの処理は対局画面が持ち、ここは見せて知らせるだけ。
  -->
  <div
    class="lobby"
    :class="[`lobby--${skin}`, low ? 'lobby--low' : wide ? 'lobby--wide' : 'lobby--tall', green ? 'lobby--uma' : 'lobby--room', { 'is-viewing': viewing, 'is-dressing': dressing }]"
    data-home-stage
    :data-home-skin="skin"
  >
    <h1 class="shogi-title__sr">shogi-match</h1>
    <button
      type="button"
      class="lobby__partner"
      :class="[`lobby__partner--${partner.kind}`, `lobby__partner--${partner.id}`, { 'is-hop': hop }]"
      :style="partnerStyle"
      :aria-label="`${partner.name}と話す`"
      :data-home-partner="partner.id"
      @click="dressing ? emit('dress', false) : emit('talk')"
    >
      <img :src="partner.src" :style="partner.artStyle" alt="" draggable="false" decoding="sync">
    </button>

    <template v-if="!viewing">
      <!-- 自分の札。押すとやこびノートのまとめ(名前がまだなら、名前を入れる)。 -->
      <template v-if="green">
        <button type="button" class="u-rank" :aria-label="`${me.aria}。押すとやこびノート`" data-home-me @click="emit('me')">
          <svg class="u-rank__leaf" viewBox="0 0 76 78" aria-hidden="true" v-html="LAUREL"></svg>
          <span class="u-rank__shield"><span v-for="line in me.grade" :key="line">{{ line }}</span></span>
          <span class="u-rank__no">R{{ me.rating }}</span>
        </button>
        <div class="u-top">
          <div class="u-gauges">
            <div v-if="me.goal" class="u-gauge"><b>R</b><span>あと{{ me.goal.remaining }}で{{ me.goal.label }}</span><i class="l-bar"><i :style="{ width: `${me.goal.percent}%` }"></i></i></div>
            <div v-if="week !== null" class="u-gauge u-gauge--week"><b>稽古</b><span>今週{{ week }}日</span><i class="l-bar"><i :style="{ width: `${Math.round((week / 7) * 100)}%` }"></i></i></div>
          </div>
          <div class="u-chips">
            <button v-if="!me.name" type="button" class="u-chip u-chip--name" @click="emit('name')"><span>名前を入れる</span></button>
            <span v-else class="u-chip u-chip--name"><span>{{ me.name }}</span></span>
            <span v-if="me.badge" class="u-chip u-chip--badge"><span>{{ me.badge }}</span></span>
            <span v-if="awards" class="u-chip" :aria-label="`賞状${awards}枚`"><span><HomeIcon name="award" />{{ awards }}</span></span>
            <span v-if="streak >= 2" class="u-chip" :aria-label="`続けて${streak}日`"><span><HomeIcon name="day" />{{ streak }}日</span></span>
          </div>
        </div>
      </template>
      <button v-else type="button" class="l-me l-g" :aria-label="me.name ? `${me.aria}。押すとやこびノート` : `名前を入れる。${me.aria}`" data-home-me @click="me.name ? emit('me') : emit('name')">
        <span class="l-me__grade"><span v-for="line in me.grade" :key="line">{{ line }}</span></span>
        <span class="l-me__in">
          <span class="l-me__name"><b>{{ me.name || "名前を入れる" }}</b><span>R{{ me.rating }}</span></span>
          <i v-if="me.goal" class="l-bar"><i :style="{ width: `${me.goal.percent}%` }"></i></i>
          <span class="l-me__to"><span v-if="me.goal" class="l-me__goal"><span :class="{ 'l-me__long': me.goal.label.length > 3, 'l-me__xl': me.goal.label.length > 5 }">{{ me.goal.label }}まで</span><span>あと{{ me.goal.remaining }}</span></span><em v-if="me.badge">{{ me.badge }}</em></span>
        </span>
      </button>

      <!-- 右上: 続けた日・賞状・きせかえ・眺める・メニュー。同期で選んでほしいときは、メニューに印。 -->
      <div class="l-tools">
        <template v-if="!green">
          <span v-if="streak >= 2" class="l-stat l-g" :aria-label="`続けて${streak}日`"><LobbyIcon name="day" :line="line" /><span>{{ streak }}日<template v-if="wide && !low">つづけた</template></span></span>
          <span v-if="wide && !low && awards" class="l-stat l-g"><LobbyIcon name="award" :line="line" /><span>賞状 {{ awards }}</span></span>
          <template v-if="wide">
            <button type="button" class="l-sq l-g" aria-label="きせかえ" title="きせかえ" :aria-expanded="dressing" data-home-dress-open @click="emit('dress', !dressing)">
              <LobbyIcon name="dress" :line="line" /><span v-if="dressNew" class="l-dot" data-home-dress-new></span>
            </button>
            <button type="button" class="l-sq l-g" aria-label="眺める" title="眺める" data-home-view @click="emit('view', true)"><LobbyIcon name="view" :line="line" /></button>
          </template>
        </template>
        <button type="button" class="l-sq l-g l-sq--menu" aria-label="メニュー" data-home-menu-open @click="emit('menu')">
          <template v-if="green">メニュー</template><LobbyIcon v-else name="menu" :line="line" />
          <span v-if="syncChoose" class="l-dot" data-sync-mark="choose"></span>
        </button>
      </div>
      <p v-if="toast" class="l-toast" role="status" data-sync-toast>{{ toast }}</p>
      <button v-else-if="unlockNote" type="button" class="l-toast" data-home-unlock @click="emit('dress', true)"><span role="status">{{ unlockNote }}</span></button>

      <!-- 今日の対局が近い日の大きな札(docs/design/today-match-design.mdの4・6章)。緑は大きな字、ほかの色はドットの札。 -->
      <button
        v-if="today && !dressing && !low"
        type="button"
        :class="[green ? 'u-event' : 'l-today', `is-${today.kind}`]"
        :style="swipe.style.value"
        :aria-label="today.aria"
        :data-home-banner="banner?.id"
        :data-today-kind="today.kind"
        v-on="swipe.handlers"
        @pointerenter="emit('bannerHold', true)"
        @pointerleave="emit('bannerHold', false)"
      >
        <span v-if="green" :key="today.kind" class="u-event__body">
          <img v-if="today.kind === 'day'" class="u-event__koma" :src="`${assetBaseUrl}/piece/hitomoji/black_dragon.webp`" alt="" draggable="false">
          <b class="u-event__lead" :class="{ 'is-long': today.lead.length > 12 }">{{ today.lead }}</b>
          <b class="u-event__big">{{ today.big }}</b>
          <span class="u-event__note"><span v-if="today.marks.length" class="u-event__marks"><i v-for="(win, index) in today.marks" :key="index" :class="{ 'is-loss': !win }"></i></span>{{ today.foot }}</span>
        </span>
        <TodayBanner v-else :key="today.kind" :banner="today" />
        <i v-if="bannerCount > 1" class="l-pages" aria-hidden="true"><i v-for="n in bannerCount" :key="n" :class="{ 'is-on': n - 1 === bannerIndex }"></i></i>
      </button>

      <!-- おしらせ(物語の新しい話・今日の稽古・復習・緑では途中の大会)。6秒ごとにめくり、指を乗せると止まる。横に動かすか←→で送る(9-22の2)。 -->
      <button
        v-else-if="banner && !dressing && !low"
        type="button"
        :class="green ? 'u-event' : 'l-news l-g'"
        :style="swipe.style.value"
        :data-home-banner="banner.id"
        v-on="swipe.handlers"
        @pointerenter="emit('bannerHold', true)"
        @pointerleave="emit('bannerHold', false)"
      >
        <span :key="banner.id" :class="green ? 'u-event__body' : 'l-news__body'" :style="{ '--from': bannerFrom }">
          <template v-if="green">
            <b class="u-event__lead">{{ banner.lead }}</b>
            <b class="u-event__big" :class="{ 'is-long': banner.big.length > 6 }">{{ banner.big }}</b>
            <span v-if="banner.note" class="u-event__note">{{ banner.note }}</span>
          </template>
          <template v-else>
            <span class="l-news__pic"><LobbyIcon :name="banner.icon" :line="line" /></span>
            <span class="l-news__text"><b>{{ banner.title }}</b><small>{{ banner.text }}</small></span>
          </template>
        </span>
        <i v-if="bannerCount > 1" class="l-pages" aria-hidden="true"><i v-for="n in bannerCount" :key="n" :class="{ 'is-on': n - 1 === bannerIndex }"></i></i>
      </button>

      <!-- 左右の小さなボタン。 -->
      <div class="l-side l-side--left">
        <template v-if="green">
          <button type="button" class="l-side__b" :aria-expanded="dressing" data-home-dress-open @click="emit('dress', !dressing)">
            <span class="u-face"><img :class="{ 'is-sprite': partner.kind === 'sprite' }" :src="partner.face" alt="" draggable="false"></span><span class="l-side__t">きせかえ</span>
            <span v-if="dressNew" class="l-dot" data-home-dress-new></span>
          </button>
          <button type="button" class="l-side__b" data-home-view @click="emit('view', true)"><span class="l-side__i l-g"><LobbyIcon name="view" /></span><span class="l-side__t">眺める</span></button>
        </template>
        <template v-else>
          <button v-for="item in RECORDS" :key="item.id" type="button" class="l-side__b" v-bind="item.attrs" :disabled="item.id === 'news' && !newsAny" @click="emit('sheet', item.id)">
            <span class="l-side__i l-g"><LobbyIcon :name="item.icon" :line="line" /></span><span class="l-side__t">{{ item.label }}</span>
            <span v-if="item.id === 'news' && newsFresh" class="l-dot"></span>
          </button>
        </template>
      </div>
      <div v-if="green || !wide" class="l-side l-side--right">
        <template v-if="green">
          <button v-for="item in RECORDS_UMA" :key="item.id" type="button" class="l-side__b" v-bind="item.attrs" :disabled="item.id === 'news' && !newsAny" @click="emit('sheet', item.id)">
            <span class="l-side__i l-g"><LobbyIcon :name="item.icon" /></span><span class="l-side__t">{{ item.label }}</span>
            <span v-if="item.id === 'news' && newsFresh" class="l-dot"></span>
          </button>
        </template>
        <template v-else>
          <button type="button" class="l-side__b" :aria-expanded="dressing" data-home-dress-open @click="emit('dress', !dressing)">
            <span class="l-side__i l-g"><LobbyIcon name="dress" :line="line" /></span><span class="l-side__t">きせかえ</span>
            <span v-if="dressNew" class="l-dot" data-home-dress-new></span>
          </button>
          <button type="button" class="l-side__b" data-home-view @click="emit('view', true)"><span class="l-side__i l-g"><LobbyIcon name="view" :line="line" /></span><span class="l-side__t">眺める</span></button>
        </template>
      </div>
      <!-- 緑だけ: 相棒を替える矢印。選べる相棒が2人以上のとき。 -->
      <template v-if="green && canCycle">
        <button type="button" class="u-arrow u-arrow--prev" aria-label="前の相棒" data-home-partner-prev @click="emit('cycle', -1)"><span><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M11 0 0 7 11 14z" /></svg></span></button>
        <button type="button" class="u-arrow u-arrow--next" aria-label="次の相棒" data-home-partner-next @click="emit('cycle', 1)"><span><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1 0 12 7 1 14z" /></svg></span></button>
      </template>
    </template>

    <!-- 下に積む: 相棒の話、理由と2つ目の入口、つぎはこれ。 -->
    <div class="l-bottom">
      <div class="l-talk l-g" aria-live="polite" data-home-bubble @click="emit('talk')">
        <span class="l-talk__who" :data-home-bubble-speaker="bubble.speaker">{{ bubble.name }}</span>
        <p>{{ bubble.text }}</p>
      </div>
      <div v-if="!viewing" class="l-next">
        <div class="l-why l-g">
          <p>{{ next.description }}</p>
          <button v-if="next.sub" type="button" v-bind="next.subAttrs" @click="emit('sub')">{{ next.sub }}</button>
        </div>
        <div v-if="green" class="u-row">
          <div class="u-row__left">
            <button type="button" class="u-story" data-story-tile @click="emit('mode', 'story')"><HomeIcon name="story" /><b>物語</b></button>
            <div v-if="!wide" class="u-squares">
              <button v-for="item in SQUARES" :key="item.id" type="button" class="l-side__b" :data-lobby-mode="item.id" @click="emit('mode', item.id)">
                <span class="l-side__i l-g"><HomeIcon :name="item.icon" /></span><span class="l-side__t">{{ item.label }}</span>
              </button>
            </div>
          </div>
          <button type="button" class="u-go" :data-next="next.id" :aria-label="`つぎはこれ：${next.label}`" @click="emit('next')">
            <span v-if="road" class="u-go__rib">{{ road }}</span>
            <span class="u-go__b"><HomeIcon :name="next.icon" /><b>つぎはこれ</b></span>
            <span class="u-go__cap" data-next-label>{{ next.label }}</span>
          </button>
        </div>
        <div v-else class="l-row">
          <button v-if="!wide" type="button" class="l-big l-g" data-home-pillar="tournament" @click="emit('mode', 'tournament')"><LobbyIcon name="tournament" :line="line" /><span>大会</span><em v-if="tags.tournament" class="l-tag">{{ tags.tournament }}</em></button>
          <button type="button" class="l-cta" :class="{ 'is-mid': next.label.length > 6, 'is-long': next.label.length > 12 }" :data-next="next.id" @click="emit('next')">
            <span class="l-cta__i"><HomeIcon :name="next.icon" /></span>
            <span class="l-cta__t"><small>つぎはこれ<span v-if="road">{{ road }}</span></small><strong data-next-label>{{ next.label }}</strong></span>
          </button>
          <button v-if="!wide" type="button" class="l-big l-big--story l-g" data-story-tile @click="emit('mode', 'story')"><LobbyIcon name="story" :line="line" /><span>物語</span></button>
        </div>
      </div>
    </div>

    <!--
      横向きの下の帯: 11の入口を、縦向きのタブと同じ名前の3つの組に分ける(UD:3-2・UD:9)。大会と図鑑は、そのタブの画面を開く。
      スマホの横では、組の名前を出さずに線で分け、「つづき」「おすすめ」は印だけにする(名前は読み上げにある)。
    -->
    <nav v-if="wide && !viewing" class="l-dock" :class="{ 'l-g': !green }" aria-label="あそぶ・まなぶ・しらべる">
      <template v-for="(group, index) in DOCK" :key="group.label">
        <div class="l-dock__group" role="group" :aria-label="group.label">
          <h2 v-if="!low" aria-hidden="true">{{ group.label }}</h2>
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="l-dock__b"
            :data-lobby-mode="item.id"
            :aria-label="tags[item.id] ? `${item.label}（${tags[item.id]}）` : undefined"
            :data-home-pillar="item.id === 'tournament' ? 'tournament' : undefined"
            @click="emit('mode', item.id)"
          >
            <span class="l-dock__i"><LobbyIcon :name="item.icon" :line="line" /></span>{{ item.label }}<i v-if="low && tags[item.id]" class="l-dot"></i><em v-else-if="tags[item.id]" class="l-tag">{{ tags[item.id] }}</em>
          </button>
        </div>
        <button v-if="green && index === 0" type="button" class="l-dock__home" aria-current="page" @click="emit('dress', false)"><span><HomeIcon name="home" /></span>ホーム</button>
      </template>
    </nav>

    <button v-if="viewing" type="button" class="l-restore l-g" data-home-view-end @click="emit('view', false)">もどす</button>
    <HomeDressSheet
      v-if="dressing && !viewing"
      :asset-base-url="assetBaseUrl"
      :partners="dress.partners"
      :skins="dress.skins"
      :backgrounds="dress.backgrounds"
      @close="emit('dress', false)"
      @partners="emit('partners')"
      @pick="(kind, id) => emit('pick', kind, id)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from "vue";
import HomeDressSheet, { type DressCard } from "./HomeDressSheet.vue";
import HomeIcon from "./HomeIcon.vue";
import LobbyIcon from "./HomeLineIcon.vue";
import { homePortraitPlacement } from "../../core/home/portrait-height.mjs";
import { useBannerSwipe } from "../../composables/useBannerSwipe";
import type { TodayBanner as TodayBannerWords } from "../../core/events/today/today-words.mjs";

/** ドットの札(字の形のデータがあるので、出すときに読む)。 */
const TodayBanner = defineAsyncComponent(() => import("./TodayBanner.vue"));

const props = defineProps<{
  assetBaseUrl: string;
  skin: string;
  /** 横向きの配置か(下に11の入口の帯)。 */
  wide: boolean;
  /** 背の低い横向き(スマホの横)か。wideも真。 */
  low: boolean;
  viewing: boolean;
  dressing: boolean;
  hop: boolean;
  /** srcは、話題に合う表情のあいだだけ替わる(9-22の5)。artStyleは、その絵の体をいつもの絵に重ねる位置。 */
  partner: { id: string; name: string; kind: string; src: string; artStyle?: Record<string, string>; face: string };
  canCycle: boolean;
  me: { name: string; grade: string[]; rating: number; badge: string; goal: { label: string; remaining: number; percent: number } | null; aria: string };
  streak: number;
  awards: number;
  /** 今週、脳トレの判子がある日の数。まだ数えていなければnull。 */
  week: number | null;
  banner: { id: string; icon: string; title: string; text: string; lead: string; big: string; note: string; today?: TodayBannerWords } | null;
  bannerCount: number;
  bannerIndex: number;
  /** お知らせが出てくる側(1は右から、-1は左から)。 */
  bannerFrom: number;
  newsAny: boolean;
  newsFresh: boolean;
  syncChoose: boolean;
  toast: string;
  unlockNote: string;
  dressNew: boolean;
  bubble: { speaker: string; name: string; text: string };
  /** 強くなる道の段(「強くなる道 2/5」)。終えていれば空。 */
  road: string;
  next: { id: string; label: string; description: string; icon: string; sub: string; subAttrs: Record<string, string> };
  /** 入口に付ける「つづき」「おすすめ」。 */
  tags: Record<string, string>;
  dress: { partners: DressCard[]; skins: DressCard[]; backgrounds: DressCard[] };
}>();
const emit = defineEmits<{
  talk: []; me: []; name: []; menu: []; next: []; sub: []; partners: [];
  dress: [open: boolean]; view: [on: boolean]; sheet: [id: string]; mode: [id: string];
  banner: [id: string]; bannerHold: [hold: boolean]; bannerStep: [step: number]; cycle: [step: number]; pick: [kind: string, id: string];
}>();

/** 緑の紋章とゲージの配置か。スマホの横では色だけ緑にする。 */
const green = computed(() => props.skin === "green" && !props.low);
const line = computed(() => props.skin === "warm" || props.skin === "blue" || (props.skin === "green" && props.low));
/** 立ち絵の身長差(百花の絵の高さを1とした、絵の高さと上の位置)。ドット絵は対象外。 */
const partnerStyle = computed(() => {
  if (props.partner.kind !== "portrait") return undefined;
  const { height, top } = homePortraitPlacement(props.partner.id);
  return { "--ph": height.toFixed(4), "--py": top.toFixed(4) };
});

/** 今日の対局の大きな札(近い日だけ。遠い日とお休み中は、ふつうのお知らせの札で出す)。 */
const today = computed(() => props.banner?.today ?? null);

/** お知らせを指と矢印で送る(9-22の2)。 */
const swipe = useBannerSwipe({
  step: (step) => emit("bannerStep", step),
  press: () => { if (props.banner) emit("banner", props.banner.id); },
  many: () => props.bannerCount > 1,
});

const RECORDS = [
  { id: "goals", label: "目標", icon: "goals", attrs: { "data-home-goals": "" } },
  { id: "book", label: "賞状帳", icon: "award", attrs: { "data-home-awards": "" } },
  { id: "news", label: "ニュース", icon: "news", attrs: { "data-home-news": "" } },
];
const RECORDS_UMA = [RECORDS[2], RECORDS[0], RECORDS[1]];
const SQUARES = [
  { id: "road", label: "棋士の道", icon: "road" },
  { id: "match", label: "自由対局", icon: "match" },
  { id: "endgame", label: "終盤戦", icon: "endgame" },
];
const DOCK = [
  {
    label: "あそぶ",
    items: [
      { id: "tournament", label: "大会", icon: "tournament" },
      { id: "road", label: "棋士の道", icon: "road" },
      { id: "story", label: "物語", icon: "story" },
      { id: "match", label: "自由対局", icon: "match" },
    ],
  },
  {
    label: "まなぶ",
    items: [
      { id: "tutorial", label: "将棋教室", icon: "tutorial" },
      { id: "problems", label: "問題集", icon: "problems" },
      { id: "endgame", label: "終盤戦", icon: "endgame" },
      { id: "brain", label: "脳トレ", icon: "brain" },
    ],
  },
  {
    label: "しらべる",
    items: [
      { id: "dex", label: "図鑑", icon: "dex" },
      { id: "research", label: "研究", icon: "research" },
      { id: "note", label: "ノート", icon: "note" },
    ],
  },
];
/** 緑の紋章の月桂樹。 */
const LAUREL = (() => {
  let leaves = "";
  for (let i = 0; i < 9; i += 1) {
    for (const d of [-1, 1]) {
      const a = (168 - i * 18) * d;
      const t = (a * Math.PI) / 180;
      const x = (38 + 31 * Math.sin(t)).toFixed(1);
      const y = (39 - 31 * Math.cos(t)).toFixed(1);
      leaves += `<ellipse cx="${x}" cy="${y}" rx="5" ry="9.5" transform="rotate(${a + (d > 0 ? -38 : 38)} ${x} ${y})" fill="${i % 2 ? "#8fd05f" : "#4f9f38"}" stroke="#fff" stroke-width="1"/>`;
    }
  }
  return `<circle cx="38" cy="39" r="30" fill="#e9f7dc"/>${leaves}`;
})();
</script>

<style src="./HomeLobby.css"></style>
