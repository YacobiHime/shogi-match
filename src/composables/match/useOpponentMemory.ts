import { computed, ref, shallowRef, watch } from "vue";
import {
  MEMORY_EVENTS, clearOpponentMemory, judgeResearch, loadOpponentMemory, markLessonUsed, memoryGame, memoryTip, rememberGame, rememberLesson, repairResearch, repairStudy, researchArticle,
  researchOpening, researchResult, researchedCharacter, saveOpponentMemory, verdictAdvice, withResearch,
} from "../../core/events/opponent-memory.mjs";
import { parseSfenState } from "../../core/rules/piece-movement.mjs";
import { rookStyleOf } from "../../core/world/player-character.mjs";

type MemoryEvent = keyof typeof MEMORY_EVENTS;
type Advice = { key: string; text: string };
/** この対局の研究。saidは、もう伝えた判定(待ったで決め直しても、同じことを2回言わない)。lessonは、覚え書きを生かして勝ったか。 */
type Study = NonNullable<ReturnType<typeof repairStudy>>;
type MemoryInput = {
  storage: () => Storage | null;
  /** 大会の期。nextは次の一局を書き換えて保存する。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  seasons: { [event in MemoryEvent]: { season: () => any; save: (pending: any) => void } };
  /** いまの大会の対局(記録する大会の公式戦でなければnull)。 */
  game: () => { event: MemoryEvent; opponentId: string; outcome?: "win" | "loss" } | null;
  /** 好敵手に申し込んだ1局(記録はしないが、公式戦と同じように研究してくる。docs/design/rival-design.mdの9章)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  friendly: () => { pending: any; outcome?: "win" | "loss" } | null;
  color: () => "black" | "white";
  sfen: () => string;
  plies: () => number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  formation: () => any;
  /** 平手の初めの局面から指した対局か。 */
  standard: () => boolean;
  /** 名簿の棋士の名前(IDが名簿の人を指しているかを確かめる)。 */
  rosterName: (id: string) => string | undefined;
  /** 助言に出す(「なし」なら出さない)。 */
  say: (advice: Advice) => void;
};

/**
 * 覚えている棋士(docs/design/opponent-memory-design.mdの2〜6章)。相手ごとの記録と、次の一局の研究、対局中の当たり外れを持つ。
 * 決め方と言葉は、すべてcore/events/opponent-memory.mjs。
 */
export function useOpponentMemory(input: MemoryInput) {
  const memory = shallowRef(loadOpponentMemory(input.storage()));
  const study = ref<Study | null>(null);
  function store(next: typeof memory.value) {
    memory.value = next;
    saveOpponentMemory(input.storage(), next);
  }

  // 次の一局が決まったら、相手が研究してくるかを1回だけ決めて、期に残す(終局の処理が全部済んでから動くので、いまの対局も記録に入っている)。
  for (const event of Object.keys(MEMORY_EVENTS) as MemoryEvent[]) {
    const { season, save } = input.seasons[event];
    watch(() => season()?.pending, (pending) => {
      const now = season();
      if (!pending || now.spectator || pending.research !== undefined) return;
      save(withResearch(pending, { event, season: now, memory: memory.value }));
    }, { immediate: true });
  }

  /** 研究の当たり外れを見る対局。 */
  const studied = () => input.game() ?? input.friendly();
  /** 対局を始める前に、この対局の研究を用意する。 */
  function begin() {
    const game = input.game();
    const pending = game ? input.seasons[game.event].season()?.pending : input.friendly()?.pending;
    study.value = studied() ? { research: repairResearch(pending?.research), verdict: null, said: "", lesson: false } : null;
  }
  /** 相手の手番のたびに、当たり外れを確かめる(決まったら変えない)。 */
  function observe() {
    const now = study.value;
    if (!now?.research || now.verdict || !studied()) return;
    const color = input.color();
    const verdict = judgeResearch(now.research, {
      formation: input.formation(), color, ply: input.plies(), rookHome: rookStyleOf(parseSfenState(input.sfen()).board, color) === "static",
    });
    if (!verdict) return;
    study.value = { ...now, verdict, said: verdict.kind };
    if (now.said !== verdict.kind) input.say(verdictAdvice(now.research, verdict));
  }
  /** 待ったで、決まる前の手数へ戻した。 */
  function trim(plies: number) {
    if (study.value?.verdict && study.value.verdict.ply > plies) study.value = { ...study.value, verdict: null };
  }

  /** 終局を大会に記録する前に、この対局の形を残す。教わった相手に勝ったら、覚え書きに「生かした」の印。 */
  function noteFinish(win: boolean) {
    const game = input.game();
    const season = game ? input.seasons[game.event].season() : null;
    if (!game || !season?.pending || season.players?.[game.opponentId]?.name !== input.rosterName(game.opponentId)) return;
    const entry = memoryGame({
      event: game.event, season, pending: season.pending, formation: input.formation(), color: input.color(), plies: input.plies(), standard: input.standard(), win,
    });
    let next = entry ? rememberGame(memory.value, game.opponentId, entry) : memory.value;
    const used = win ? markLessonUsed(next, game.opponentId) : null;
    if (used) {
      next = used;
      study.value = { ...(study.value ?? { research: null, verdict: null, said: "" }), lesson: true };
    }
    if (next !== memory.value) store(next);
  }

  /** 結果の窓の行(研究の1行と、覚え書きを生かした1行)。 */
  const resultLines = computed(() => {
    const outcome = studied()?.outcome;
    const now = study.value;
    if (!outcome || !now) return [];
    const line = researchResult(now.research, now.verdict, outcome === "win");
    return [
      ...(line ? [{ key: "research", ...line }] : []),
      ...(now.lesson && outcome === "win" ? [{ key: "lesson", title: "覚え書き", text: "教わったことを、勝ちにつなげた" }] : []),
    ];
  });

  return {
    memory, resultLines, begin, observe, trim, noteFinish,
    /** この対局のあいだだけ、研究の当たり外れを相手の個性に足す。 */
    tune: <T>(character: T) => (studied() ? researchedCharacter(character, study.value?.verdict) : character),
    /** 次の相手の札の1行(なければ空)。 */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tip: (pending: any) => memoryTip(pending, memory.value),
    /** 対局の始めの一言の頭に、研究してきたことを足す。背の低いスマホの台詞の欄に収まるよう、もとの一言は最初の1文だけにする。 */
    opening: <T extends Advice>(advice: T | null): T | Advice | null => {
      const research = study.value?.research;
      if (!research) return advice;
      const text = researchOpening(research);
      return { key: "strategy-research-start", text: advice ? `${text}${advice.text.match(/^[^。]+。/)?.[0] ?? advice.text}` : text };
    },
    /** 観戦記の1文(なければ空)。 */
    article: (win: boolean, names: { user: string; opponent: string }) => researchArticle(study.value?.research ?? null, study.value?.verdict ?? null, { win, ...names }),
    /** 感想戦で教わったことを残す。 */
    teach: (id: string, lesson: Parameters<typeof rememberLesson>[2]) => store(rememberLesson(memory.value, id, lesson)),
    snapshot: () => study.value,
    restore: (saved: unknown, plies: number) => { study.value = studied() ? repairStudy(saved, plies) : null; },
    clear: () => { study.value = null; },
    /** 棋士の世界を最初に戻したとき。 */
    forget: () => {
      memory.value = {};
      clearOpponentMemory(input.storage());
    },
  };
}
