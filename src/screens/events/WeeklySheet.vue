<template>
  <!--
    今週のお祭りのシート(docs/design/weekly-festival-design.mdの7章)。あそぶのタブ・大会の選択・おしらせの札から開く。
    形は今日の対局・ペア将棋のシートと同じ(today-sheet.css)。1枚目は今週の決まりと3人の相手、2枚目は判子帳。
  -->
  <div class="today-veil" :class="[`today-veil--${shape}`, green ? 'today-veil--green' : 'today-veil--dot']" data-weekly-sheet :data-view="book ? 'book' : 'week'" @click.self="emit('close')">
    <section ref="panel" class="today-sheet" role="dialog" aria-modal="true" aria-labelledby="weekly-sheet-title">
      <div class="today-sheet__scroll">
        <header class="today-sheet__head">
          <small>{{ book ? `決まりは、${WEEKLY_RULES.length}週でひと回り` : `${dayText(week.from)}〜${dayText(week.to)}は、この決まりで` }}</small>
          <h2 id="weekly-sheet-title" :aria-label="title">
            <template v-if="green">{{ title }}</template>
            <img v-else :src="headingSrc" :style="{ '--w': heading.width }" alt="" draggable="false">
          </h2>
        </header>

        <div v-if="!book" class="today-sheet__body weekly-week">
          <div class="weekly-rule">
            <span class="weekly-seal" :class="sealClass(rule.id)" role="img" :aria-label="sealText(rule.id)" data-weekly-seal>{{ rule.seal }}</span>
            <p><b data-weekly-rule>{{ rule.name }}</b>{{ WEEKLY_WORDS[rule.id]?.what }}</p>
          </div>
          <div class="weekly-rivals" role="radiogroup" aria-label="相手">
            <button
              v-for="card in cards"
              :key="card.id"
              type="button"
              role="radio"
              class="weekly-rival"
              :aria-checked="slot === card.id"
              :data-weekly-slot="card.id"
              @click="slot = card.id"
            >
              <small class="weekly-rival__slot">{{ card.label }}<i v-if="card.beaten" data-weekly-beaten>勝ち</i></small>
              <b>{{ card.name }}</b>
              <span>{{ card.dan }}　Lv.{{ card.level }}</span>
              <small class="weekly-rival__way">{{ card.way }}</small>
            </button>
          </div>
          <!-- 前の週の対局が途中なら、判子の説明の代わりにそれを知らせる(背の低い画面でも行が増えない)。 -->
          <p v-if="suspendedMoves !== null && oldRule" class="today-sheet__till" data-weekly-old>「{{ oldRule }}」の対局が、途中のままだよ</p>
          <p v-else class="today-sheet__note" data-weekly-prize>{{ prizeText }}</p>
          <p class="today-sheet__set"><span>{{ assistLine }}</span><button type="button" data-weekly-assist-open @click="picker = true">変える</button></p>
          <div class="today-sheet__btns">
            <button v-if="suspendedMoves !== null" ref="mainButton" type="button" class="today-sheet__go" data-weekly-resume @click="emit('resume-game')">対局を再開（{{ suspendedMoves }}手目まで）</button>
            <button
              v-if="suspendedMoves === null"
              ref="mainButton"
              type="button"
              class="today-sheet__go"
              data-weekly-start
              :disabled="starting"
              @click="emit('start', slot)"
            >{{ picked?.name }}と指す</button>
            <button v-else type="button" class="today-sheet__wide" data-weekly-start :disabled="starting" @click="emit('start', slot)">{{ picked?.name }}と新しく指す</button>
            <button type="button" data-weekly-book @click="book = true">判子帳を見る</button>
            <button type="button" data-weekly-close @click="emit('close')">あとで</button>
          </div>
        </div>

        <!-- 判子帳。これから来る順に並べる。 -->
        <div v-else class="today-sheet__body weekly-book">
          <ol class="weekly-book__list" data-weekly-calendar>
            <li v-for="item in calendar" :key="item.rule.id" :class="{ 'is-now': item.no === week.no }">
              <span class="weekly-seal" :class="sealClass(item.rule.id)" role="img" :aria-label="sealText(item.rule.id)">{{ item.rule.seal }}</span>
              <span><b>{{ item.rule.name }}</b><small>{{ item.no === week.no ? "今週" : `${dayText(item.from)}の週` }}<template v-if="winsOf(item.rule.id)">　{{ winsOf(item.rule.id) }}勝</template></small></span>
            </li>
          </ol>
          <ol class="weekly-goals" aria-label="判子の種類の数で開くもの" data-weekly-goals>
            <li v-for="goal in goals" :key="goal.count" :class="{ 'is-done': stamps.count >= goal.count }"><b>{{ goal.count }}種類</b>{{ goal.label }}</li>
          </ol>
          <p class="today-sheet__note">{{ goalText }}</p>
          <div class="today-sheet__btns">
            <button ref="mainButton" type="button" class="today-sheet__go" data-weekly-back @click="book = false">今週の決まりへ戻る</button>
          </div>
        </div>
      </div>
    </section>
    <div v-if="picker" class="today-sheet__picker">
      <PregamePicker title="対局の助け" :sections="sections" :note="rule.noHelp ? 'この週は閃きと待ったを使わないよ。ほかの週から、この設定で指すよ。' : '次の対局からも、この設定で指すよ。'" @select="pick" @close="picker = false" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import PregamePicker, { type PickerSection, type PickerValue } from "../parts/PregamePicker.vue";
import { dotHeading } from "../../core/home/dot-banner.mjs";
import { dotImage } from "../home/dot-image";
import { finishEffect, WEEKLY_EFFECTS } from "../../core/effects/finish-effects.mjs";
import { HANDICAP_LABELS } from "../../core/events/kenshukai.mjs";
import { styleEntry } from "../../core/events/ryuo/ryuo-repertoire.mjs";
import { MAX_CPU_LEVEL } from "../../core/events/ryuo/ryuo-strength.mjs";
import { dayText } from "../../core/events/today/today-schedule.mjs";
import { GOLD_STAMP, RED_STAMP, ruleStyle, weeklyRecord, weeklyStamps } from "../../core/events/weekly/weekly-match.mjs";
import { WEEKLY_RULES, WEEKLY_SLOTS, weeklyCalendar, weeklyLevel, weeklyRule, weekOf, type WeeklySlot } from "../../core/events/weekly/weekly-rules.mjs";
import { ANAGUMA_SETUPS, holdsWinner } from "../../core/events/weekly/weekly-start.mjs";
import { LEARNING_ASSIST_LIMITS } from "../../core/match/learning-setup.mjs";
import { WEEKLY_TITLE, WEEKLY_WORDS } from "../../data/weekly-lines.mjs";

const props = defineProps<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  /** 棋士の名簿(3人の名前・段位・得意戦法)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roster: any;
  /** おすすめの強さ(Lv)。 */
  level: number;
  /** 緑のホームか(見出しの作りが変わる)。 */
  green: boolean;
  /** ホームの形(縦・横・背の低い横)。 */
  shape: "tall" | "wide" | "low";
  /** 中断しているお祭りの対局の手数(なければnull)。 */
  suspendedMoves: number | null;
  /** 1局を用意しているあいだ(終盤戦の週は、名局の棋譜を読む)。 */
  starting: boolean;
}>();
const emit = defineEmits<{
  close: [];
  start: [slot: WeeklySlot];
  "resume-game": [];
  settings: [change: { coachLevel?: string; hintLimit?: number; undoLimit?: number }];
}>();

/** 開いたときの今週(開いたまま日付が変わっても、選んでいる相手の週のまま)。 */
const rule = computed(() => weeklyRule(props.state.week.rule) ?? WEEKLY_RULES[0]);
const calendarDay = computed(() => props.state.week.from as string);
const week = computed(() => weekOf(calendarDay.value));
const calendar = computed(() => weeklyCalendar(calendarDay.value));
const stamps = computed(() => weeklyStamps(props.state));
/** 途中の対局が、今週とは別の決まりのとき、その名前。 */
const oldRule = computed(() => {
  const { run } = props.state;
  return run && run.week !== props.state.week.no ? weeklyRule(run.rule)?.name ?? "" : "";
});

const book = ref(false);
const title = computed(() => (book.value ? "判子帳" : "今週のお祭り"));
const heading = computed(() => dotHeading(title.value));
const headingSrc = computed(() => (props.green ? "" : dotImage(heading.value)));

// ---- 判子
const stampOf = (id: string) => weeklyRecord(props.state, id).stamp;
const winsOf = (id: string) => weeklyRecord(props.state, id).wins;
const sealClass = (id: string) => ({ "is-red": stampOf(id) === RED_STAMP, "is-gold": stampOf(id) === GOLD_STAMP });
const sealText = (id: string) => (stampOf(id) === GOLD_STAMP ? "金の判子" : stampOf(id) === RED_STAMP ? "判子あり" : "判子はまだ");
const prizeText = computed(() => {
  const stamp = stampOf(rule.value.id);
  if (stamp === GOLD_STAMP) return "もう金の判子持ちだよ！ 何局でも遊べるからね！";
  return stamp === RED_STAMP ? "手ごわい相手に勝つと、判子が金に輝くよ！" : "誰に勝っても判子ゲット！ 手ごわい相手なら金の判子だよ！";
});
const goals = [
  ...Object.entries(WEEKLY_EFFECTS).map(([id, count]) => ({ count, label: finishEffect(id)?.label ?? "" })),
  { count: WEEKLY_RULES.length, label: "称号" },
];
const goalText = computed(() => {
  const next = goals.find(({ count }) => count > stamps.value.count);
  if (!next) return `判子コンプリート！ 称号「${WEEKLY_TITLE}」だよ！`;
  const what = next.count === WEEKLY_RULES.length ? `称号「${WEEKLY_TITLE}」` : `決め手の演出「${next.label}」`;
  return `いま${stamps.value.count}種類だよ！ ${next.count}種類で${what}。逃した決まりもまた回ってくるよ！`;
});

// ---- 相手
/** この相手との1局が、ほかの2人とどう違うか。 */
function wayOf(id: WeeklySlot, player: { repertoire?: { styles?: string[] }; style?: { label?: string } } | undefined) {
  const style = ruleStyle(rule.value, id);
  if (style) return style.label;
  if (rule.value.handicaps) return `${HANDICAP_LABELS[rule.value.handicaps[id] as keyof typeof HANDICAP_LABELS]}で指す`;
  if (rule.value.start === "anaguma") return `${ANAGUMA_SETUPS[id].rival}。あなたは${ANAGUMA_SETUPS[id].you}`;
  if (rule.value.start === "endgame") return holdsWinner(id) ? "あなたは、実戦で勝った側" : "あなたは、実戦で負けた側";
  const main = player?.repertoire?.styles?.[0];
  return main ? `得意は${styleEntry(main).label}` : player?.style?.label ?? "";
}
const cards = computed(() => WEEKLY_SLOTS.map(({ id, label }) => {
  const player = props.roster.players[props.state.week.rivals[id]];
  return {
    id, label, name: player?.name ?? "", dan: player?.dan ?? "", level: weeklyLevel(rule.value, id, props.level, MAX_CPU_LEVEL),
    way: wayOf(id, player), beaten: props.state.week.beaten.includes(id),
  };
}));
/** はじめは「いつもの」。この週に指した相手がいれば、その相手。 */
const slot = ref<WeeklySlot>(props.state.run?.week === props.state.week.no ? props.state.run.slot : "even");
const picked = computed(() => cards.value.find(({ id }) => id === slot.value));

// ---- 助け(大会の入口と同じ選択シート)
const picker = ref(false);
const limitText = (value: number) => LEARNING_ASSIST_LIMITS.find((item) => item.value === value)?.label ?? `${value}回`;
const assistLine = computed(() => (rule.value.noHelp ? "この週は、閃きと待ったなし" : `閃き${limitText(props.state.settings.hintLimit)}・待った${limitText(props.state.settings.undoLimit)}`));
const sections = computed<PickerSection[]>(() => {
  const { settings } = props.state;
  const limits = LEARNING_ASSIST_LIMITS.map(({ value, label }) => ({ value, label }));
  return [
    { key: "hintLimit", label: "閃き", value: settings.hintLimit, groups: [{ options: limits }] },
    { key: "undoLimit", label: "待った", value: settings.undoLimit, groups: [{ options: limits }] },
    { key: "coachLevel", label: "助言", value: settings.coachLevel, groups: [{ options: [{ value: "off", label: "なし" }, { value: "encourage", label: "応援のみ" }, { value: "detailed", label: "詳しい助言" }] }] },
  ];
});
const pick = (key: string, value: PickerValue) => emit("settings", { [key]: key === "coachLevel" ? String(value) : Number(value) });

// 開いたとき・切り替えたときは、いちばん大きなボタンへ(Enterで進める)。
const panel = ref<HTMLElement | null>(null);
const mainButton = ref<HTMLButtonElement | null>(null);
watch(book, async () => {
  await nextTick();
  panel.value?.querySelector(".today-sheet__scroll")?.scrollTo({ top: 0 });
  mainButton.value?.focus({ preventScroll: true });
}, { immediate: true });

/** 戻る操作。重ねて開いたものから閉じる。なければfalse(シートを閉じるのは呼んだ側)。 */
function goBack() {
  if (picker.value) picker.value = false;
  else if (book.value) book.value = false;
  else return false;
  return true;
}
defineExpose({ goBack });
</script>

<style scoped src="./today-sheet.css"></style>
<style scoped>
.weekly-rule { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 14px; }
.weekly-rule p { word-break: auto-phrase; font-size: 14px; line-height: 1.45; text-wrap: pretty; }
.weekly-rule b { display: block; font-size: 22px; font-weight: 900; line-height: 1.3; }
/* 判子。まだなら点線の枠、勝てば朱、手ごわい相手に勝てば金。どれもベタ塗り。 */
.weekly-seal { display: grid; flex: none; place-items: center; width: 58px; height: 58px; border: 2px dashed #7d93a4; color: #9fb2c0; font-size: 32px; font-weight: 900; line-height: 1; }
.weekly-seal.is-red { border: 3px solid #fffcf5; color: #fffcf5; background: #c4402f; }
.weekly-seal.is-gold { border: 3px solid #fffcf5; color: #5b3306; background: #f2c14e; }

.weekly-week .today-sheet__note { word-break: auto-phrase; text-wrap: balance; }

.weekly-rivals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.today-sheet .weekly-rival { display: grid; align-content: start; justify-items: center; gap: 3px; min-width: 0; padding: 8px 5px 10px; line-height: 1.35; }
.today-sheet .weekly-rival[aria-checked="true"] { border-color: #fffcf5; color: #1d303f; background: #f1a54d; }
.weekly-rival__slot { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 2px 6px; font-size: 13px; }
.weekly-rival__slot i { padding: 0 4px; border: 1px solid #fffcf5; color: #fffcf5; background: #c4402f; font-size: 12px; font-style: normal; }
.weekly-rival b { overflow-wrap: anywhere; font-size: 17px; font-weight: 900; }
.weekly-rival span { font-size: 12.5px; }
.weekly-rival__way { word-break: auto-phrase; overflow-wrap: anywhere; font-size: 12.5px; text-wrap: balance; }

.weekly-book__list { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.weekly-book__list li { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 9px; padding: 6px 8px; background: #2b465b; }
.weekly-book__list .weekly-seal { width: 42px; height: 42px; border-width: 2px; font-size: 23px; }
.weekly-book__list b { display: block; word-break: auto-phrase; font-size: 14.5px; line-height: 1.3; }
.weekly-book__list small { color: #d8d0ff; font-size: 12.5px; }
.weekly-book__list .is-now { outline: 2px solid #f1a54d; outline-offset: -2px; }
.weekly-goals { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.weekly-goals li { padding: 5px 2px; color: #b9c7d2; font-size: 13px; font-weight: 700; line-height: 1.4; text-align: center; outline: 1px dashed #6d8496; outline-offset: -1px; }
.weekly-goals b { display: block; font-size: 12.5px; }
.weekly-goals .is-done { outline: 0; color: #1d303f; background: #f1a54d; }

/* 背の低い横(スマホの横)。決まりを左、助けと一言を右に置き、相手は横に並べる。 */
.today-veil--low .weekly-week { grid-template-columns: 1fr 1fr; align-items: center; gap: 7px 16px; }
.today-veil--low .weekly-week > :is(.weekly-rivals, .today-sheet__btns, .weekly-rule) { grid-column: 1 / -1; }
/* 途中の対局があると4つのボタンになる。1段に並べる。 */
.today-veil--low .weekly-week .today-sheet__btns:has(.today-sheet__wide) { grid-template-columns: auto auto 1fr 1.4fr; }
.today-veil--low .weekly-week .today-sheet__wide { grid-column: auto; order: 2; word-break: auto-phrase; }
.today-veil--low .weekly-week .today-sheet__btns:has(.today-sheet__wide) .today-sheet__go { font-size: 16px; }
.today-veil--low .weekly-seal { width: 46px; height: 46px; font-size: 26px; }
.today-veil--low .weekly-rule b { font-size: 18px; }
.today-veil--low .today-sheet .weekly-rival { gap: 0; padding: 5px 6px 6px; }
.today-veil--low .weekly-book__list { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.today-veil--low .weekly-book__list li { gap: 6px; padding: 4px 6px; }
.today-veil--low .weekly-book__list .weekly-seal { width: 34px; height: 34px; font-size: 19px; }
.today-veil--low .weekly-book__list b { font-size: 13px; }
.today-veil--low .today-sheet:has(.weekly-book) { max-width: 780px; }
.today-veil--low .weekly-book .today-sheet__btns .today-sheet__go { grid-column: 1 / -1; }
</style>
