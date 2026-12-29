import { computed, ref, shallowRef, watch } from "vue";
import {
  addHighlights, coverView, highlightCardsOf, highlightGame, loadHighlights, openHighlights, reasonView, saveHighlights,
} from "../../core/progress/highlight-cards.mjs";
import { finishingMate } from "../../core/match/mate-finish.mjs";

type Note = { kind: "god" | "hard" | "magic" | "reversal"; ply: number; how?: string; reveal?: number };
const NOTE_KINDS: readonly unknown[] = ["god", "hard", "magic", "reversal"];
type FinishedGame = {
  /** 自分の1局として残す対局か(測る・習う・調べる対局と、途中の局面から指した対局は残さない)。 */
  own: boolean;
  won: boolean;
  checkmate: boolean;
  /** 読み切って勝ったときの、合図からの手数(docs/design/read-out-design.md)。 */
  readOut?: { plies: number; from: number } | null;
  /** 受けきった王手と、1局の名前(docs/design/game-climax-design.md)。 */
  siege?: { answer: number; checks: number } | null;
  name?: string;
  opponent: string;
  event: string;
  eventText: string;
  level: number | null;
  color: "black" | "white";
  sfen: string;
  moves: string[];
  /** ペア将棋の相棒(ふつうの対局は空)。 */
  partner: string;
  feats: readonly { id: string; stars: number; fresh?: boolean }[];
  milestone: { title: string; sub?: string; weight: string } | null;
  crowned: boolean;
};

/**
 * 名場面の札(docs/design/highlight-card-design.md)の、対局中の控えと終局の記録。
 * 神の一手・見つけにくい最善手・羽生マジック・逆転は、やこび姫がほめたときに手数を控えておき、終局のときに残す札を決める(新しい読みはしない)。
 */
export function useHighlightCards(input: { storage: () => Storage | null; homeShown: () => boolean }) {
  const state = shallowRef(loadHighlights(input.storage()));
  /** この対局で残した札の題(結果の窓の1行)。 */
  const saved = ref<string[]>([]);
  let notes: Note[] = [];

  /** revealは、羽生マジックで形勢が良くなった手数。 */
  function note(kind: Note["kind"], ply: number, look?: { sacrifice?: boolean; ugly?: readonly unknown[] } | null, reveal?: number) {
    notes = [...notes.filter((item) => item.ply !== ply || item.kind !== kind), {
      kind, ply, how: look?.sacrifice ? "sacrifice" : look?.ugly?.length ? "ugly" : "deep", ...(reveal ? { reveal } : {}),
    }];
  }
  /** 待ったで消えた手の控えを消す。 */
  function trim(ply: number) {
    notes = notes.filter((item) => (item.reveal ?? item.ply) <= ply);
  }
  function reset() {
    notes = [];
    saved.value = [];
  }
  /** 中断した対局の保存に入れる控え。 */
  const snapshot = () => [...notes];
  function restore(value: unknown, plies: number) {
    saved.value = [];
    notes = (Array.isArray(value) ? value : []).filter((item) => (
      NOTE_KINDS.includes(item?.kind) && (item.kind !== "magic" || (Number.isInteger(item.reveal) && item.reveal <= plies)) && Number.isInteger(item.ply) && item.ply >= 1 && item.ply <= plies
    ));
  }

  /** 自分の対局の中継に引き継ぐ、神の一手と羽生マジック(羽生マジックは、形勢が良くなった手のところ)。 */
  const named = (): { ply: number; k: "god" | "magic"; from?: number }[] => notes.flatMap<{ ply: number; k: "god" | "magic"; from?: number }>(({ kind, ply, reveal }) => (
    kind === "god" ? [{ ply, k: kind }] : kind === "magic" && reveal ? [{ ply: reveal, k: kind, from: ply }] : []
  ));

  /** 終局したら札を残す。大会の節目が決まってから呼ぶ。 */
  function finish(match: FinishedGame) {
    saved.value = [];
    if (!match.own || !match.moves.length) return;
    const game = highlightGame({ ...match, at: Date.now() });
    const cards = highlightCardsOf({
      game, won: match.won, notes, feats: match.feats, milestone: match.milestone, crowned: match.crowned,
      readOut: match.readOut ?? null, siege: match.siege ?? null,
      mate: match.won && match.checkmate ? finishingMate(match.moves, { initialSfen: match.sfen }) : null,
    });
    if (!cards.length) return;
    const next = addHighlights(openHighlights(input.storage(), { except: match.moves }), game, cards);
    // 保存できない環境では、残したと言わない。
    if (!saveHighlights(input.storage(), next)) return;
    state.value = next;
    saved.value = [...new Set(cards.map(({ reasons }) => reasonView(reasons[0]).title))];
  }

  /** ホームの相棒が話題にする、表紙の場面の短い名前。表紙がなければnull。 */
  const coverTopic = computed(() => {
    const view = coverView(state.value);
    return view ? { scene: view.short } : null;
  });
  // ノートで表紙を替えたあと・ほかの端末と同期したあとに、読み直す。
  watch(input.homeShown, (shown) => {
    if (shown) state.value = loadHighlights(input.storage());
  });

  return { state, note, trim, reset, snapshot, restore, named, finish, saved, coverTopic };
}
