import { computed, ref, shallowRef } from "vue";
import { activeGonin, beginGonin, chooseCards, loadGonin, saveGonin, takeCards } from "../../core/events/gonin/gonin-run.mjs";
import { goninCardNote } from "../../core/events/tournament-cards.mjs";

/**
 * 五人抜き(docs/design/gonin-nuki-design.md)。保存・シートの開け閉め・札のやりとりを持つ。
 * 対局を始めて記録するのは、ほかの大会と同じ流れ(対局画面のtournamentHosts)。
 */
export function useGonin(input: {
  storage: () => Storage | null;
  /** おすすめの強さ(Lv)。 */
  level: () => number;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const state = shallowRef<any>(loadGonin(input.storage()));
  const opened = ref(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function save(next: any) {
    if (next === state.value) return;
    state.value = next;
    saveGonin(input.storage(), next);
  }
  return {
    state, opened, save,
    open: () => { opened.value = true; },
    close: () => { opened.value = false; },
    /** 札の記録の1行。 */
    note: computed(() => goninCardNote(state.value)),
    /** 途中の5連戦があるか。 */
    going: computed(() => Boolean(activeGonin(state.value))),
    /** 1人目から始める。助言の詳しさは、前の回のまま。 */
    begin: () => save(beginGonin(state.value, { base: input.level(), coachLevel: state.value.run?.settings?.coachLevel })),
    choose: (indexes: number[]) => save(chooseCards(state.value, indexes)),
    take: (ids: string[]) => save(takeCards(state.value, ids)),
  };
}
