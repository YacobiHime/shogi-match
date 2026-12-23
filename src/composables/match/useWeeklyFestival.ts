import { computed, ref, shallowRef } from "vue";
import { beginWeekly, loadWeekly, saveWeekly, syncWeek, weeklyStamps } from "../../core/events/weekly/weekly-match.mjs";
import { weekOf, weeklyRule, type WeeklySlot } from "../../core/events/weekly/weekly-rules.mjs";
import { weeklyStart } from "../../core/events/weekly/weekly-start.mjs";
import { localDay } from "../../core/events/today/today-schedule.mjs";
import { weeklyCardNote } from "../../core/events/tournament-cards.mjs";

type WeeklyInput = {
  storage: () => Storage | null;
  /** 棋士の名簿(なければ作る)。読むだけ。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roster: () => any;
  /** おすすめの強さ(Lv)。 */
  level: () => number;
  /** おしらせの札で誘ってよいか(1局以上指した人)。 */
  invite: () => boolean;
};

/**
 * 今週のお祭り(docs/design/weekly-festival-design.md)。保存・今週の決まり・シートの開け閉め・1局の用意を持つ。
 * 対局を始めて記録するのは、ほかの大会と同じ流れ(対局画面のtournamentHosts)。
 */
export function useWeeklyFestival(input: WeeklyInput) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const state = shallowRef<any>(loadWeekly(input.storage()));
  const opened = ref(false);
  const today = ref(localDay());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function save(next: any) {
    state.value = next;
    saveWeekly(input.storage(), next);
  }
  const week = computed(() => weekOf(today.value));
  const stamps = computed(() => weeklyStamps(state.value));
  /** 札の記録の1行。 */
  const note = computed(() => weeklyCardNote(week.value.rule.name, stamps.value));

  /** 日付を読み直す(ホームに戻ったとき)。 */
  const sync = () => { today.value = localDay(); };
  function open() {
    sync();
    save({ ...syncWeek(state.value, { today: today.value, roster: input.roster() }), seen: week.value.no });
    opened.value = true;
  }

  const starting = ref(false);
  /** 1局を用意する(終盤戦の週は、名局の棋譜を読む)。今週の3人が決まっていること。用意できたら真。 */
  async function prepare(slot: WeeklySlot) {
    if (starting.value) return false;
    starting.value = true;
    try {
      const rule = weeklyRule(state.value.week?.rule);
      if (!rule) return false;
      const seed = Date.now();
      const start = await weeklyStart(rule, slot, seed);
      save(beginWeekly(state.value, { slot, roster: input.roster(), base: input.level(), seed, start }));
      return true;
    } finally {
      starting.value = false;
    }
  }
  /** 結果の窓の「もう一局」ができるか(指しているあいだに、別の週の3人に替わっていないか)。 */
  const canReplay = computed(() => Boolean(state.value.run) && state.value.run.week === state.value.week?.no);
  const setSettings = (change: { coachLevel?: string; hintLimit?: number; undoLimit?: number }) => save({ ...state.value, settings: { ...state.value.settings, ...change } });

  /** ホームのおしらせ。空きがあるときだけ最後に出す。その週に一度シートを開けば出さない。 */
  const banner = computed(() => {
    if (!input.invite() || state.value.seen === week.value.no) return null;
    const { name } = week.value.rule;
    return { id: "weekly", icon: "weekly", title: "今週のお祭り", text: `今週は、${name}`, lead: "今週のお祭り", big: name, note: "" };
  });

  return {
    state, opened, today, week, stamps, note, save, sync, open, close: () => { opened.value = false; },
    level: input.level, starting, prepare, canReplay, setSettings, banner,
  };
}
