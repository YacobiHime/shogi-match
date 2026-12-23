import { computed, ref, shallowRef } from "vue";
import { beginPair, describePair, loadPair, pairPartnerName, savePair } from "../../core/events/pair/pair-cup.mjs";
import { pairMateLevel } from "../../core/events/pair/pair-choice.mjs";
import { pairLink, pairLinkText } from "../../core/events/pair/pair-link.mjs";
import { isOurSeat, lastPlyOf, pairSeat, pairSeats, pairUndoPlies } from "../../core/events/pair/pair-seats.mjs";
import { DEFAULT_PARTNER } from "../../core/progress/partner.mjs";
import { pairLine } from "../../data/pair-lines.mjs";

type PairLinkId = keyof typeof import("../../core/events/pair/pair-link.mjs").PAIR_LINKS;
/** いま指しているペアの対局。中断した対局と一緒に保存する(手番は手数から決まるので持たない)。 */
export type PairGame = {
  partner: string;
  /** 相手の2人(先に指す人・あとに指す人)。 */
  opponents: string[];
  mateLevel: number;
  /** この対局で決まった連携。待ったで戻した手の分は消す。 */
  links: { ply: number; id: PairLinkId; by: "user" | "mate" }[];
  /** 相棒が、プレイヤーに指してほしいと思っている手。 */
  expected: string;
  /** 相棒が最後に話した手数。 */
  saidPly: number;
  /** 相棒の大きな悪手の数え(ふだんのCPUと同じ)。 */
  blunders: { b: number[]; h: { ply: number; kind: "A" | "B" }[] };
};
/** 手番の帯の1人。 */
export type PairTurn = { seat: string; name: string; ours: boolean; now: boolean; last: string; face: { src: string; kind: string } | null; token: string };

type PairMatchInput = {
  storage: () => Storage | null;
  /** 棋士の名簿(なければ作る)。読むだけ。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roster: () => any;
  /** はじめに選んでおく、いつもの世界の難易度。 */
  difficulty: () => number;
  world: (difficulty: number) => number | undefined;
  userLevel: () => number;
  userName: () => string;
  /** 相棒の絆の段と、百花がプレイヤーを呼ぶ名前。 */
  bond: (partner: string) => number;
  call: () => string;
  face: (partner: string) => { src: string; kind: string } | null;
  /** 対局画面が持つ、いまの対局。 */
  game: () => PairGame | null;
  update: (change: Partial<PairGame>) => void;
  /** 対局中か(検討中・終局後でない)。 */
  live: () => boolean;
  ply: () => number;
  color: () => "black" | "white";
  /** その手数の手の表記(☗７六歩)。帯では、先後の印を省く(どちらの組かは縁で分かる)。 */
  moveText: (ply: number) => string;
};

/** 相棒が話すあいだにあける手数(相棒の手番で2つ分)。毎回話すと聞かなくなる(設計の3-3)。 */
const TALK_GAP_PLIES = 12;
/** 特別な理由のない手の一言は、もっとまれに。 */
const PLAIN_TALK_GAP_PLIES = 32;

/**
 * ペア将棋(docs/design/pair-shogi-design.md)。相棒と1手ずつ交代で指す、2対2の対局。
 * 保存・シートの開け閉め・手番・連携・相棒の一言を持つ。相棒の手を読んで指すのは、エンジンを持つ対局画面。
 */
export function usePairMatch(input: PairMatchInput) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const state = shallowRef<any>(loadPair(input.storage()));
  const opened = ref(false);
  const described = computed(() => describePair(state.value));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function save(next: any) {
    state.value = next;
    savePair(input.storage(), next);
  }

  /** ペア杯の途中か(1局だけの対局は、終われば残さない)。 */
  const cup = computed(() => (state.value.run?.kind === "cup" ? described.value : null));
  const difficulty = computed(() => state.value.run?.phase === "play" && cup.value ? state.value.run.settings.difficulty : state.value.settings.difficulty ?? input.difficulty());
  const settings = computed(() => ({ ...state.value.settings, difficulty: difficulty.value }));

  function begin(kind: "single" | "cup", partner: string) {
    const level = difficulty.value;
    save(beginPair(state.value, { kind, partner, roster: input.roster(), world: { difficulty: level, world: input.world(level) }, userLevel: input.userLevel(), seed: Date.now() }));
  }
  /** 助けの回数と助言。いまのペア杯の次の対局と、次に始める対局の両方に効く。 */
  function setSettings(change: { coachLevel?: string; hintLimit?: number; undoLimit?: number; difficulty?: number }) {
    const { run } = state.value;
    save({ ...state.value, settings: { ...state.value.settings, ...change }, run: run ? { ...run, settings: { ...run.settings, ...change } } : run });
  }
  const setPartner = (partner: string) => save({ ...state.value, partner });
  /** 終わったペア杯の表を片づけて、相棒を選ぶところへ戻す。 */
  const clearRun = () => save({ ...state.value, run: null });

  // ---- 対局中
  const game = computed(() => input.game());
  const seat = computed(() => (game.value && input.live() ? pairSeat(input.ply(), input.color()) : null));
  /** 相棒の手番か。盤の手番の色はプレイヤーと同じなので、色だけでは見分けられない。 */
  const mateTurn = computed(() => seat.value === "mate");
  /** いま盤にある最後の手を指したのが相棒か。 */
  const byMate = () => Boolean(game.value) && pairSeat(input.ply() - 1, input.color()) === "mate";
  const player = (id: string) => state.value.run?.players?.[id] ?? null;
  const rivals = computed(() => (game.value ? game.value.opponents.map(player).filter(Boolean) : []));
  /** いま指す相手(強さ・棋風は人ごとに違う)。相手の番でなければnull。 */
  const rival = computed(() => (seat.value === "rival1" ? rivals.value[0] : seat.value === "rival2" ? rivals.value[1] : null) ?? null);
  /** 最後に指した相手(まだ指していなければnull)。 */
  const lastRival = () => {
    const [first, second] = [lastPlyOf(input.ply(), input.color(), "rival1"), lastPlyOf(input.ply(), input.color(), "rival2")];
    return first || second ? rivals.value[first > second ? 0 : 1] ?? null : null;
  };
  /** 相棒が、この対局でもう指したか。 */
  const mateMoved = () => lastPlyOf(input.ply(), input.color(), "mate") > 0;
  const mateName = computed(() => (game.value ? pairPartnerName(game.value.partner) : ""));
  /** いま指す人の名前。 */
  const seatName = computed(() => (seat.value === "mate" ? mateName.value : seat.value === "user" ? "あなた" : rival.value?.name ?? ""));
  const rivalNames = computed(() => rivals.value.map((item) => item.name).join("・"));
  const undoPlies = computed(() => (game.value ? pairUndoPlies(input.ply(), input.color()) : 0));

  const turns = computed<PairTurn[]>(() => {
    const current = game.value;
    if (!current) return [];
    return pairSeats(input.color()).map((id) => {
      const ply = lastPlyOf(input.ply(), input.color(), id);
      const who = id === "rival1" ? rivals.value[0] : id === "rival2" ? rivals.value[1] : null;
      const name = id === "user" ? input.userName() : id === "mate" ? mateName.value : who?.name ?? "相手";
      return { seat: id, name, ours: isOurSeat(id), now: seat.value === id, last: ply ? input.moveText(ply).replace(/^[☗☖]/, "").replace("　", "") : "", face: id === "mate" ? input.face(current.partner) : null, token: name.slice(0, 1) };
    });
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const newGame = (pending: any): PairGame => ({
    partner: state.value.run.partner,
    opponents: [...(pending.opponents ?? [pending.opponentId])],
    mateLevel: pairMateLevel(state.value.run.partner, input.userLevel()),
    links: [], expected: "", saidPly: 0, blunders: { b: [], h: [] },
  });
  /** 保存した対局から戻す。欠けていれば、いまの一局から作り直す。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function restoreGame(saved: any): PairGame | undefined {
    const { run } = state.value;
    if (!run) return undefined;
    const known = Array.isArray(saved?.opponents) && saved.opponents.length === 2 && saved.opponents.every((id: string) => run.players[id]);
    if (!known) return run.pending ? newGame(run.pending) : undefined;
    return {
      partner: run.partner,
      opponents: [...saved.opponents],
      mateLevel: Number(saved.mateLevel) || pairMateLevel(run.partner, input.userLevel()),
      links: Array.isArray(saved.links) ? saved.links : [],
      expected: typeof saved.expected === "string" ? saved.expected : "",
      saidPly: Number(saved.saidPly) || 0,
      blunders: { b: Array.isArray(saved.blunders?.b) ? saved.blunders.b : [], h: Array.isArray(saved.blunders?.h) ? saved.blunders.h : [] },
    };
  }

  /**
   * 自分のペアの1手を見て、仲間の直前の手とつながっていれば連携に数え、札の言葉を返す。historyは、この手までの全部の手。
   */
  function noteMove({ usi, by, sfenBefore, history, checkmate }: { usi: string; by: "user" | "mate"; sfenBefore: string; history: readonly string[]; checkmate: boolean }) {
    const current = game.value;
    if (!current) return null;
    const ply = history.length;
    const link = pairLink({
      sfenBefore, usi, partnerMove: history.at(-3) ?? "", rivalMove: history.at(-2) ?? "", expected: by === "user" ? current.expected : "", checkmate, ply,
    });
    if (by === "user") input.update({ expected: "" });
    if (!link) return null;
    input.update({ links: [...current.links.filter((item) => item.ply < ply), { ply, id: link.id, by }] });
    return pairLinkText(link.id, by, mateName.value);
  }
  /** 相棒が読んだことのうち、あとで使うもの(指してほしい手・悪手の数え)を覚える。 */
  const noteThought = (thought: { expected: string; blunders?: { b: number[]; h: PairGame["blunders"]["h"] } }) => input.update({
    expected: thought.expected, blunders: thought.blunders ?? game.value?.blunders,
  });
  /** 待ったで戻したら、戻した手の連携・悪手の数えを消す。 */
  function trim(ply: number) {
    const current = game.value;
    if (!current) return;
    input.update({
      links: current.links.filter((item) => item.ply <= ply), expected: "", saidPly: Math.min(current.saidPly, ply),
      blunders: { b: current.blunders.b.filter((at) => at < ply), h: current.blunders.h.filter((item) => item.ply < ply) },
    });
  }
  /** 相棒の手の理由の一言。話しすぎないよう、間をあける(詰みは必ず言う)。出さないときは空。 */
  function talk(reason: string, ply: number) {
    const current = game.value;
    if (!current) return "";
    const gap = reason === "best" || reason === "follow-step" ? PLAIN_TALK_GAP_PLIES : TALK_GAP_PLIES;
    if (reason !== "mate" && ply - current.saidPly < gap) return "";
    const text = say(reason, ply);
    if (text) input.update({ saidPly: ply });
    return text;
  }
  function say(event: string, seed = 0) {
    const current = game.value;
    return current ? pairLine(current.partner, event, { level: current.partner === DEFAULT_PARTNER ? 1 : input.bond(current.partner), seed: seed + (state.value.run?.id ?? 0), call: input.call(), minds: tally.value.minds }) : "";
  }
  /** この対局の連携の数(結果の窓と記録)。 */
  const tally = computed(() => {
    const links = game.value?.links ?? [];
    return { links: links.length, minds: links.filter(({ id }) => id === "mind").length };
  });

  return {
    state, opened, described, cup, settings, save, begin, setSettings, setPartner, clearRun,
    open: () => { opened.value = true; },
    close: () => { opened.value = false; },
    game, seat, mateTurn, byMate, mateMoved, lastRival, rival, rivals, mateName, seatName, rivalNames, undoPlies, turns, newGame, restoreGame, noteMove, noteThought, trim, talk, say, tally,
  };
}
