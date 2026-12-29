import { computed, shallowRef } from "vue";
import type { HumanPolicyRequest, HumanPrediction } from "./useHumanPolicy";
import {
  emptyRareWatch, findGodMove, magicCandidates, noteRareChance, noteRareRead, restoreRareWatch, settleMagic, strongHumanChance, trimRareWatch,
  type Magic, type RareScore, type RareWatch,
} from "../../core/coach/rare-move-watch.mjs";
import { FIND_LIMIT } from "../../core/coach/found-move.mjs";

type Score = RareScore | null | undefined;
type Human = { played: number; top: HumanPrediction[] };
type ReadMoves = (ply: number, moves: string[]) => Promise<readonly { move: string; score?: RareScore }[]>;

/** 悪手判定の読みが終わっても予測が届いていないときに、待つ上限。CPUの応手を待たせない。 */
const LATE_MS = 600;

/**
 * 対局中の神の一手と羽生マジック(docs/design/magic-move-design.mdの11章)。対局画面とのつなぎ。
 * 自分が指したら、悪手判定の読みと同時に、強い人がその手を選ぶ確率を予測する。悪手判定が読んだ局面の値を控えておき、
 * 相手がつい間違えて形勢が良くなった手で、羽生マジックを明かす。判定は core/coach/rare-move-watch.mjs。
 */
export function useRareMoves(input: {
  predict: (request: HumanPolicyRequest) => Promise<HumanPrediction[] | null>;
  /** 見る対局か(CPUとの対局で、詳しい助言のとき)。 */
  enabled: () => boolean;
  /** 羽生マジックも見るか。ペア将棋は相棒の手が混じるので見ない。 */
  magic: () => boolean;
  game: () => { moves: readonly string[]; initialSfen: string };
  readMoves: ReadMoves;
  /** 予測のモデルに渡す、あなたの棋力(found-move.mjsのpeerPolicyRating)。 */
  peerRating: () => number;
  /** 羽生マジックを明かす。 */
  reveal: (magic: Magic) => void;
}) {
  const watch = shallowRef<RareWatch>(emptyRareWatch());
  let asked: { ply: number; move: string; human: Promise<Human | null> } | null = null;

  const chanceOf = (ply: number, rating?: number) => {
    const { moves, initialSfen } = input.game();
    return strongHumanChance({ ply, moves: [...moves], initialSfen, rating, predict: input.predict }).catch(() => null);
  };
  /** 指した手が、まだ盤の手順に残っているか(待った・終局・次の対局のあとに届いた答えを捨てる)。 */
  const still = (ply: number, move: string) => input.enabled() && input.game().moves[ply - 1] === move;

  /** 予測を、CPUの応手を待たせない時間だけ待つ。間に合わなければ"late"。 */
  async function inTime(human: Promise<Human | null>) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<"late">((resolve) => { timer = setTimeout(() => resolve("late"), LATE_MS); });
    const found = await Promise.race([human, late]);
    clearTimeout(timer);
    return found;
  }

  /** 自分がply手目を指した。 */
  function played(ply: number) {
    asked = null;
    const move = input.game().moves[ply - 1];
    if (!input.enabled() || !move) return;
    const human = chanceOf(ply);
    asked = { ply, move, human };
    void human.then((found) => {
      if (found && still(ply, move)) watch.value = noteRareChance(watch.value, ply, found.played);
    });
  }

  /** ply手目まで指した局面の値(あなたから見た値)が届いた。相手の手のあとなら、羽生マジックになったかを見る。 */
  async function read(ply: number, score: Score) {
    if (!input.enabled()) return;
    watch.value = noteRareRead(watch.value, ply, score);
    const move = input.game().moves[ply - 1];
    if (!input.magic() || !move || !magicCandidates(watch.value, ply).length) return;
    const slip = await chanceOf(ply);
    if (!slip || !still(ply, move)) return;
    const next = settleMagic(watch.value, ply, slip.played);
    if (next === watch.value) return;
    watch.value = next;
    if (next.magic) input.reveal(next.magic);
  }

  /**
   * 自分のply手目が神の一手か。前後の値は悪手判定の読みを使い、強い人がまず選ばない手だけを、人が指しそうな手と並べて読む。
   * 予測を使えない端末ではnull(前の判定で決める)。
   */
  async function judge(ply: number, facts: { before: RareScore; after: RareScore; best?: string; shallow?: readonly any[]; decided?: boolean }): Promise<{ god: Awaited<ReturnType<typeof findGodMove>>; chance?: number } | null> {
    // 指す前の局面を読み終える前に指したときも、ここで値がそろう。
    await read(ply - 1, facts.before);
    void read(ply, facts.after);
    if (asked?.ply !== ply) return null;
    const { move, human } = asked;
    const found = await inTime(human);
    // 間に合わなかった手は、神の一手とは言わない(名前を甘くしない)。
    if (found === "late") return { god: null };
    if (!found) return null;
    if (!still(ply, move)) return { god: null };
    const god = await findGodMove({ ...facts, move, human: found, readMoves: (moves) => input.readMoves(ply - 1, moves) });
    return { god, chance: found.played };
  }

  /**
   * あなたと同じくらいの棋力の人が、自分のply手目を選ぶ確率(docs/design/magic-move-design.mdの12章)。好手と決まった手だけで呼ぶ。
   * 予測できない・間に合わない・もう十分にほめた対局ではnull。
   */
  async function peerChance(ply: number): Promise<number | null> {
    const move = input.game().moves[ply - 1];
    if (!input.enabled() || !move || watch.value.finds.length >= FIND_LIMIT) return null;
    const found = await inTime(chanceOf(ply, input.peerRating()));
    return found && found !== "late" && still(ply, move) ? found.played : null;
  }

  return {
    played, read, judge, peerChance,
    /** この対局で、気づきにくい好手とほめた回数。 */
    foundCount: () => watch.value.finds.length,
    noteFound: (ply: number) => { watch.value = { ...watch.value, finds: [...watch.value.finds, ply] }; },
    magic: computed(() => watch.value.magic),
    trim: (plies: number) => { asked = null; watch.value = trimRareWatch(watch.value, plies); },
    reset: () => { asked = null; watch.value = emptyRareWatch(); },
    snapshot: () => watch.value,
    restore: (value: unknown, plies: number) => { asked = null; watch.value = restoreRareWatch(value, plies); },
  };
}
