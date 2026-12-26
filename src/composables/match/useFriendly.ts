import { computed, ref, shallowRef } from "vue";
import { recordText } from "../../core/events/head-to-head.mjs";
import { beginFriendly, clearFriendly, emptyFriendly, loadFriendly, saveFriendly } from "../../core/events/friendly.mjs";

type FriendlyState = ReturnType<typeof emptyFriendly>;
type FriendlyInput = {
  storage: () => Storage | null;
  /** 棋士の名簿。読むだけ。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roster: () => any;
  /** 公式戦の通算(core/events/head-to-head.mjs)。 */
  official: (id: string) => { wins: number; losses: number } | null;
  /** いま好敵手か(申し込めるのは好敵手だけ)。 */
  isRival: (id: string) => boolean;
  /** 相手のLvの決め方(公式戦と同じ)・助けの数(学習対局と同じ)。 */
  settings: () => { difficulty: number; world?: number; hintLimit: number; undoLimit: number; coachLevel: string };
  userLevel: () => number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  memory: () => any;
};

/**
 * 好敵手に申し込む1局(docs/design/rival-design.mdの9章)。保存と1局の用意だけを持つ。対局を始めて記録するのは、大会と同じ流れ(対局画面のtournamentHosts)。
 * 決まりと言葉は、すべてcore/events/friendly.mjs。
 */
export function useFriendly(input: FriendlyInput) {
  const state = shallowRef<FriendlyState>(loadFriendly(input.storage()));
  /** 名鑑を開いたとき、くわしい情報を出しておく棋士(対局・結果の窓から来たとき)。 */
  const bookMember = ref("");
  function save(next: FriendlyState) {
    state.value = next;
    saveFriendly(input.storage(), next);
  }
  const canInvite = (id: string) => Boolean(id && input.roster()?.players?.[id] && input.isRival(id));
  return {
    state, save, bookMember,
    /** 1局を用意する。申し込めない相手なら偽。 */
    prepare(id: string, form = "") {
      if (!canInvite(id)) return false;
      save(beginFriendly(state.value, {
        roster: input.roster(), id, form, settings: input.settings(), userLevel: input.userLevel(), memory: input.memory(), official: recordText(input.official(id)),
      }));
      return true;
    },
    /** 結果の窓の「もう一局」ができるか。 */
    canReplay: computed(() => canInvite(state.value.run?.opponentId ?? "")),
    /** 棋士の世界を最初に戻したとき。 */
    forget() {
      state.value = emptyFriendly();
      clearFriendly(input.storage());
    },
  };
}
