<template>
  <!--
    棋士のくわしい情報の中身(docs/design/player-world-note-design.mdの3-5)。棋士名鑑のくわしい情報と、大会の次の相手の「くわしく」で共通。
    紹介・竜王戦と順位戦の場所・あなたとの対戦・もらった色紙・能力の図・棋風から「あなたも組んだ形」まで。見出しと閉じるボタンは使う側が持つ。
  -->
  <div class="roster-member-detail" :data-member-detail="member.id">
    <!-- 物語の人物の紹介。 -->
    <p v-if="member.intro" class="shogi-note__book-intro" data-book-intro><span><small>{{ member.reading }}</small>{{ member.intro }}</span></p>
    <dl class="shogi-note__book-places">
      <div><dt>竜王戦</dt><dd>{{ member.ryuoHolder ? "竜王" : `${member.group}組` }}</dd></div>
      <div><dt>順位戦</dt><dd>{{ member.junniText || "—" }}</dd></div>
      <div data-book-vs><dt>あなたと</dt><dd>{{ member.record ? `${member.record.wins}勝${member.record.losses}敗` : "まだ対戦していない" }}</dd></div>
    </dl>
    <p v-if="member.vsEvents.length" class="shogi-note__book-vs-events" data-book-vs-events>
      <span v-for="entry in member.vsEvents" :key="entry.event">{{ entry.label }} {{ entry.wins }}勝{{ entry.losses }}敗</span>
    </p>
    <!--
      好敵手に1局申し込む(docs/design/rival-design.mdの9章)。名鑑のくわしい情報にだけ出す。形を選ばなければおまかせ(公式戦と同じ選び方)。
      ○は勝った形、●は負けたが受けて立った形。
    -->
    <section v-if="inviting && bond.rival" class="roster-member-detail__games roster-member-detail__invite" aria-label="1局申し込む" data-book-invite-box>
      <button v-if="resumeMoves !== null" type="button" class="roster-member-detail__invite-go" data-book-resume @click="emit('resume-game')">対局を再開（{{ resumeMoves }}手目まで）</button>
      <button v-else type="button" class="roster-member-detail__invite-go" data-book-invite @click="emit('invite', { id: member.id, form })">1局申し込む</button>
      <p data-book-friendly>非公式戦{{ friendly.wins + friendly.losses ? ` ${friendly.wins}勝${friendly.losses}敗` : "" }}<small>成績やレーティングには数えない</small></p>
      <template v-if="resumeMoves === null && forms.length">
        <h3 :id="`invite-forms-${member.id}`">手の内 {{ forms.filter(({ mark }) => mark).length }}/{{ forms.length }}<small>指してほしい形を選べる</small></h3>
        <div class="roster-member-detail__forms" role="radiogroup" :aria-labelledby="`invite-forms-${member.id}`">
          <button type="button" role="radio" :aria-checked="!form" data-invite-form="" @click="form = ''">おまかせ</button>
          <button v-for="row in forms" :key="row.id" type="button" role="radio" :aria-checked="form === row.id" :data-invite-form="row.id" @click="form = row.id">
            {{ row.label }}<b v-if="row.mark" :aria-label="row.mark === 'won' ? '勝った' : '受けて立った'">{{ row.mark === "won" ? "○" : "●" }}</b>
          </button>
        </div>
      </template>
    </section>
    <!--
      好敵手とこの人のこと(docs/design/rival-design.mdの4・5章)。好敵手なら札、まだなら「あと何局か」。
      人となりは、指した数に合わせて1つずつ分かる。まだの行は「あと1局」とだけ書く(1局も指していない棋士には出さない)。
    -->
    <section v-if="facts.some(({ text }) => text)" class="roster-member-detail__games roster-member-detail__facts" aria-label="この人のこと" data-book-facts>
      <h3>この人のこと<em v-if="bond.rival" data-book-bond>好敵手</em></h3>
      <p v-if="!bond.rival && bond.left > 0" data-book-bond-left>あと{{ bond.left }}局で好敵手（接戦や番勝負なら、もっと早い）</p>
      <ul>
        <li v-for="fact in facts" :key="fact.at" :class="{ 'is-later': !fact.text }">{{ fact.text || `公式戦であと${fact.at - played}局指すと分かる` }}</li>
        <li v-if="talk || bond.rival" :class="{ 'is-later': !talk }" data-book-talk>{{ talk || "手の内を全部受けると分かる" }}</li>
      </ul>
    </section>
    <!-- 覚えている棋士(docs/design/opponent-memory-design.mdの5章): あなたとの新しい5局と、感想戦の覚え書き。 -->
    <section v-if="games.length || lesson" class="roster-member-detail__games" aria-label="あなたとの対局" data-book-games>
      <h3>あなたとの対局</h3>
      <p v-if="lesson" data-book-lesson><b>覚え書き</b>{{ lesson.label ? `${lesson.label}: ` : "" }}{{ lesson.text }}<em v-if="lesson.used">生かした</em></p>
      <ul v-if="games.length">
        <li v-for="game in games" :key="game.key"><span>{{ game.label }}</span><b :aria-label="game.win ? 'あなたの勝ち' : 'あなたの負け'">{{ game.win ? "○" : "●" }}</b><span>{{ game.form }}</span></li>
      </ul>
    </section>
    <!-- 大盤解説会でもらった色紙(docs/design/board-commentary-event-design.mdの9-4)。持っているときだけ出し、足りない数は書かない。 -->
    <section v-if="shikishi.length" class="roster-member-detail__shikishi" aria-label="もらった色紙" data-book-shikishi>
      <h3>もらった色紙</h3>
      <ul>
        <li v-for="item in shikishi" :key="item.id">
          <ShikishiCard :word="item.word" :name="item.name" :dan="item.dan" />
          <small>{{ item.label }}</small>
        </li>
      </ul>
    </section>
    <!-- 能力値(レーダーチャートとランク)・特殊能力・戦法の使用率。 -->
    <PlayerAbilityPanel v-if="abilityView" class="shogi-note__book-ability" :view="abilityView" />
    <dl class="shogi-note__book-profile">
      <div><dt>立場</dt><dd>{{ member.kind }}・{{ member.age }}歳</dd></div>
      <div><dt>得意戦法</dt><dd>{{ member.repertoire }}</dd></div>
      <div><dt>棋風</dt><dd>{{ member.style }}</dd></div>
      <div data-book-resign><dt>投了</dt><dd>{{ member.resign }}</dd></div>
      <div v-if="member.strengths.length"><dt>得意</dt><dd>{{ member.strengths.join("・") }}</dd></div>
      <div v-if="member.weaknesses.length"><dt>苦手</dt><dd>{{ member.weaknesses.join("・") }}</dd></div>
      <div v-if="member.titleCounts.length"><dt>タイトル</dt><dd>{{ member.titleCounts.join("・") }}（通算{{ member.totalTitles }}期）</dd></div>
      <div v-if="member.lastSeason"><dt>昨年度</dt><dd>{{ member.lastSeason }}</dd></div>
      <div v-if="member.total"><dt>通算</dt><dd>{{ member.total }}</dd></div>
      <div v-if="member.stats.blackTotal || member.stats.whiteTotal" data-book-colors>
        <dt>先手・後手</dt><dd>先手 {{ member.stats.blackTotal || "—" }}・後手 {{ member.stats.whiteTotal || "—" }}</dd>
      </div>
      <div v-if="member.stats.howsTotal.length" data-book-hows><dt>勝ち方</dt><dd>{{ member.stats.howsTotal.join("・") }}</dd></div>
      <div v-if="member.stats.bestOpening"><dt>勝率の高い戦法</dt><dd>{{ member.stats.bestOpening }}</dd></div>
      <div v-if="member.awards.length"><dt>将棋大賞</dt><dd>{{ member.awards.join("・") }}</dd></div>
      <div v-if="shared.length" data-book-shared><dt>あなたも組んだ形</dt><dd>{{ shared.join("・") }}</dd></div>
    </dl>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, type PropType } from "vue";
import PlayerAbilityPanel from "../parts/PlayerAbilityPanel.vue";
import ShikishiCard from "../relay/ShikishiCard.vue";
import { loadShikishi, shikishiOf } from "../../core/relay/shikishi.mjs";
import { loadOpponentMemory, memoryRows } from "../../core/events/opponent-memory.mjs";
import { RIVAL_LIMIT, RIVAL_MARKS, isRival, loadRivals, marksOf, rivalFacts } from "../../core/events/rival.mjs";
import { friendlyFact, friendlyForms, friendlyPerson, loadFriendly } from "../../core/events/friendly.mjs";
import { loadCollection } from "../../core/progress/collection.mjs";
import { OPENING_CASTLES, OPENING_STRATEGIES } from "../../core/opening/opening-guide.mjs";

type Member = {
  id: string; name: string; story: string | null; kind: string; age: number; group: number; ryuoHolder: boolean; junniText: string;
  titleCounts: string[]; totalTitles: number; repertoire: string; style: string; resign: string;
  formations: { kind: "strategy" | "castle"; id: string }[];
  strengths: string[]; weaknesses: string[]; lastSeason: string; total: string; awards: string[];
  reading: string; intro: string;
  record: { wins: number; losses: number } | null; vsEvents: { event: string; label: string; wins: number; losses: number }[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ability: any;
  /** 戦法の使用率(core/opening/opening-usage.mjs)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  usage?: any;
  stats: { blackTotal: string; whiteTotal: string; howsTotal: string[]; bestOpening: string };
};

const props = defineProps({
  /** core/events/ryuo/ryuo-book.mjsのmemberProfileの形。 */
  member: { type: Object as PropType<Member>, required: true },
  /** 能力の図を差し替える(大会では、その期の相手の能力)。なければ名簿の能力。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ability: { type: Object as PropType<any>, default: null },
  /** 1局申し込むボタンを出すか(名鑑のくわしい情報だけ。大会の「くわしく」では、その相手とこれから指すので出さない)。 */
  inviting: { type: Boolean, default: false },
  /** この人に申し込んだ1局を中断していれば、その手数。 */
  resumeMoves: { type: Number as PropType<number | null>, default: null },
});
const emit = defineEmits<{ invite: [request: { id: string; form: string }]; "resume-game": [] }>();

const abilityView = computed(() => props.ability ?? props.member.ability ?? null);

const storage = (() => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
})();
/** その棋士からもらった色紙(新しい順)。 */
const shikishi = computed(() => shikishiOf(loadShikishi(storage), props.member));
/** あなたとの対局(新しい順に5局まで)と、感想戦の覚え書き。 */
const memory = loadOpponentMemory(storage);
const games = computed(() => memoryRows(memory, props.member.id).games);
const lesson = computed(() => memoryRows(memory, props.member.id).lesson);
/** 好敵手の記録と、この人のこと。 */
const rivals = loadRivals(storage);
const played = computed(() => (props.member.record ? props.member.record.wins + props.member.record.losses : 0));
const facts = computed(() => rivalFacts(props.member, played.value));
/** leftは、好敵手まであと何局か(3人そろっているあいだは、入れ替わりの条件が複雑になるので言わない)。 */
const bond = computed(() => ({
  rival: isRival(rivals, props.member.id),
  left: rivals.rivals.length < RIVAL_LIMIT ? RIVAL_MARKS - marksOf(rivals, props.member.id, props.member.record) : 0,
}));
/** 申し込んだ1局の記録と、手の内(その人の得意な形)。 */
const friendlyState = loadFriendly(storage);
const friendly = computed(() => friendlyPerson(friendlyState, props.member.id));
const forms = computed(() => friendlyForms({ repertoire: { usage: props.member.usage } }, friendly.value));
const talk = computed(() => friendlyFact(props.member, friendly.value));
const form = ref("");
watch(() => props.member.id, () => { form.value = ""; });
/** 棋士の得意な形のうち、プレイヤーも対局で組んだことのあるもの(コレクションとのつながり)。 */
const collectedLabels = new Set(Object.keys(loadCollection(storage).formations));
const shared = computed(() => props.member.formations
  .map(({ kind, id }) => (kind === "strategy" ? OPENING_STRATEGIES : OPENING_CASTLES).find((entry: { id: string }) => entry.id === id)?.label ?? "")
  .filter((label: string) => label && collectedLabels.has(label)));
</script>

<style>
/* 名鑑(やこびノート)の色が無い大会の画面でも読めるよう、色は大会の金と暗い面へ落とす。 */
.shogi-game .roster-member-detail { display: grid; gap: 0.8rem; min-width: 0; }
.shogi-game .shogi-note__book-places { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; margin: 0; }
.shogi-game .shogi-note__book-places > div { display: grid; gap: 0.1rem; padding: 0.35rem 0.5rem; border-radius: 0.3rem; background: var(--note-deep, rgba(0, 0, 0, 0.28)); }
.shogi-game .shogi-note__book-places dt { color: var(--note-gold, var(--tr-gold, #f1a54c)); font-size: 0.75em; font-weight: 800; }
.shogi-game .shogi-note__book-places dd { margin: 0; font-weight: 800; font-size: 0.92em; overflow-wrap: anywhere; }
.shogi-game .shogi-note__book-vs-events { display: flex; flex-wrap: wrap; gap: 0.3rem 0.8rem; margin: 0; color: rgba(255, 252, 244, 0.8); font-size: 0.82em; font-weight: 700; }
.shogi-game .shogi-note__book-intro { display: flex; gap: 0.7rem; align-items: flex-start; margin: 0; line-height: 1.6; }
.shogi-game .shogi-note__book-intro small { display: block; opacity: 0.75; }
.shogi-game .roster-member-detail__shikishi { display: grid; gap: 0.35rem; }
.shogi-game .roster-member-detail__shikishi h3 { margin: 0; color: var(--note-gold, var(--tr-gold, #f1a54c)); font-size: 0.82em; font-weight: 800; }
.shogi-game .roster-member-detail__shikishi ul { display: grid; grid-template-columns: repeat(3, minmax(0, 8rem)); gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
.shogi-game .roster-member-detail__shikishi li { display: grid; align-content: start; gap: 0.2rem; min-width: 0; }
.shogi-game .roster-member-detail__shikishi small { color: rgba(255, 252, 244, 0.8); font-size: max(12px, 0.75em); font-weight: 700; line-height: 1.35; word-break: auto-phrase; overflow-wrap: anywhere; }
.shogi-game .roster-member-detail__games { display: grid; gap: 0.35rem; }
.shogi-game .roster-member-detail__games h3 { margin: 0; color: var(--note-gold, var(--tr-gold, #f1a54c)); font-size: 0.82em; font-weight: 800; }
.shogi-game .roster-member-detail__games p { margin: 0; font-size: 0.9em; line-height: 1.5; overflow-wrap: anywhere; }
.shogi-game .roster-member-detail__games p b { margin-right: 0.5em; font-size: 0.9em; }
.shogi-game .roster-member-detail__games em { margin-left: 0.5em; padding: 0 0.4em; border: 1px solid currentcolor; border-radius: 0.2rem; font-style: normal; font-weight: 800; font-size: max(12px, 0.85em); white-space: nowrap; }
.shogi-game .roster-member-detail__facts h3 em { border: 0; color: #fffcf4; background: #a8452f; }
.shogi-game .roster-member-detail__facts ul li { display: block; padding-left: 1em; text-indent: -1em; line-height: 1.5; }
.shogi-game .roster-member-detail__facts li::before { content: "・"; }
.shogi-game .roster-member-detail__facts li.is-later { opacity: 0.65; }
.shogi-game .roster-member-detail__games ul { display: grid; gap: 0.2rem; margin: 0; padding: 0; list-style: none; }
.shogi-game .roster-member-detail__games li { display: grid; grid-template-columns: minmax(0, 1fr) 1.4em minmax(0, 7.5em); gap: 0.4rem; font-size: max(12px, 0.9em); overflow-wrap: anywhere; }
.shogi-game .shogi-note__book-ability { padding: 0.6rem; border-radius: 0.3rem; background: rgba(255, 252, 244, 0.05); }
.shogi-game .shogi-note__book-profile { display: grid; gap: 0.3rem; margin: 0; }
.shogi-game .shogi-note__book-profile > div { display: grid; grid-template-columns: 6.5em minmax(0, 1fr); gap: 0.5rem; }
.shogi-game .shogi-note__book-profile dt { color: rgba(255, 252, 244, 0.65); font-size: 0.82em; font-weight: 700; }
.shogi-game .shogi-note__book-profile dd { margin: 0; font-size: 0.9em; overflow-wrap: anywhere; }
.shogi-game .roster-member-detail__invite { gap: 0.45rem; }
.shogi-game .roster-member-detail__invite-go { min-height: 52px; padding: 0.4rem 1rem; border: 0; border-radius: 0.4rem; color: #172632; background: var(--note-gold, var(--tr-gold, #f1a54c)); box-shadow: none; font: inherit; font-size: 1.1em; font-weight: 900; cursor: pointer; }
.shogi-game .roster-member-detail__invite small { margin-left: 0.7em; color: rgba(255, 252, 244, 0.75); font-size: max(12px, 0.8em); font-weight: 700; }
.shogi-game .roster-member-detail__forms { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.shogi-game .roster-member-detail__forms button { min-height: 44px; padding: 0.2rem 0.7rem; border: 2px solid rgba(255, 252, 244, 0.35); border-radius: 0.3rem; color: inherit; background: transparent; box-shadow: none; font: inherit; font-size: 0.88em; font-weight: 800; cursor: pointer; }
.shogi-game .roster-member-detail__forms button[aria-checked="true"] { border-color: var(--note-gold, var(--tr-gold, #f1a54c)); color: var(--note-gold, var(--tr-gold, #f1a54c)); }
.shogi-game .roster-member-detail__forms b { margin-left: 0.35em; }
</style>
