import { computed, shallowRef } from "vue";
import { gamesOf, headToHead, recordText, withHeadToHead } from "../../core/events/head-to-head.mjs";
import {
  clearRivals, emptyRivals, isCloseGame, isRival, isSeriesGame, loadRivals, noteRivalGame, rivalAhead, rivalArticle, rivalTip, saveRivals, seedRivals, syncRivals,
} from "../../core/events/rival.mjs";

type RivalState = ReturnType<typeof emptyRivals>;
type RivalEvent = "ryuo" | "meijin" | "today";
/** 次の相手との間柄(大会の画面・今日の対局のシートが読む)。idsは好敵手のid(表の印)、recordは「2勝3敗」(まだなら空)、tipは札の1行、aheadはこれから当たるかもしれない好敵手の1行。 */
export type RivalView = { ids: string[]; rival: boolean; record: string; tip: string; ahead: string; vsUser: ReturnType<typeof headToHead> };
type RivalInput = {
  storage: () => Storage | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roster: () => any;
  /** 大会の期(今日の対局は期のrun)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  season: (event: RivalEvent) => any;
  /** いまの大会の対局(記録する3つの大会の公式戦でなければnull)。 */
  game: () => { event: RivalEvent; opponentId: string; outcome?: "win" | "loss" } | null;
  plies: () => number;
  /** [手数, あなたの勝率%] */
  rates: () => [number, number][];
  /** 覚えている棋士の記録(前から遊んでいる人の、今日の対局の成績を引き継ぐ)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  memory: () => any;
};

/** 好敵手(docs/design/rival-design.md)。決まりと言葉は、すべてcore/events/rival.mjsとhead-to-head.mjs。 */
export function useRivals(input: RivalInput) {
  const state = shallowRef<RivalState>(loadRivals(input.storage()));
  const sources = (rivals: RivalState = state.value) => ({ roster: input.roster(), ryuo: input.season("ryuo"), meijin: input.season("meijin"), rivals });
  const record = (id: string) => headToHead(sources(), id);
  function store(next: RivalState) {
    if (next === state.value) return;
    state.value = next;
    saveRivals(input.storage(), next);
  }
  /** 前からの記録を1回だけ引き継ぐ(名簿ができてから)。 */
  function seed() {
    store(seedRivals(state.value, {
      roster: input.roster(), memory: input.memory(), todayRun: input.season("today"), record: (rivals, id) => headToHead(sources(rivals), id),
    }));
  }
  seed();

  /** 終局を大会に記録する前に、この対局を足す。名簿の棋士でない相手(名簿が作り直されたあとの途中の期など)は数えない。 */
  function noteFinish(win: boolean) {
    const game = input.game();
    const season = game ? input.season(game.event) : null;
    const member = game ? input.roster()?.players?.[game.opponentId] : null;
    if (!game || !season?.pending || !member || season.players?.[game.opponentId]?.name !== member.name) return;
    seed();
    store(noteRivalGame(state.value, {
      member, event: game.event, win, close: isCloseGame(input.rates(), input.plies()), series: isSeriesGame(season.pending), record,
    }));
  }

  const resultLines = computed(() => {
    const game = input.game();
    const note = state.value.note;
    return game?.outcome && note?.id === game.opponentId ? [{ key: "rival", title: note.title, text: note.text }] : [];
  });

  return {
    state, record, resultLines, noteFinish,
    /** 表示に使う名簿(通算成績に、途中の期と今日の対局を足した写し)。保存しない。 */
    roster: computed(() => withHeadToHead(sources())),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    withRecords: (roster: any) => withHeadToHead({ ...sources(), roster }),
    /** 大会の対局を始めるとき。前の対局の1行を消す。 */
    begin() {
      seed();
      if (state.value.note) store({ ...state.value, note: null });
    },
    /** 次の相手との間柄。 */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    view(pending: any, event: RivalEvent): RivalView {
      const id = pending?.opponentId ?? "";
      const vsUser = id ? record(id) : null;
      const rival = isRival(state.value, id);
      const member = pending?.opponent ?? null;
      // 羽音・善彦・弟子は、もう自分の紹介の言葉を持っている。
      const named = Boolean(member?.story || member?.disciple || input.roster()?.players?.[id]?.disciple || input.roster()?.players?.[id]?.rivalDisciple);
      return { ids: state.value.rivals.map((entry) => entry.id), rival, record: recordText(vsUser), tip: member && !named ? rivalTip(member, vsUser, rival, event === "today") : "", ahead: event === "today" ? "" : rivalAhead(event, input.season(event), state.value), vsUser };
    },
    /** 開幕の札の1行。いまの対局の相手が好敵手なら「好敵手との一局 2勝3敗」(終局後は出ない札なので、この局は入らない)。 */
    stageText: computed(() => {
      const id = input.game()?.opponentId ?? "";
      return id && isRival(state.value, id) ? `好敵手との一局　${recordText(record(id))}` : "";
    }),
    /** 観戦記の1文(大会に記録したあとに呼ぶ)。羽音と善彦の対局にも、通算は書く。 */
    article(win: boolean, names: { user: string; opponent: string }) {
      const id = input.game()?.opponentId ?? "";
      const total = id ? record(id) : null;
      return gamesOf(total) ? rivalArticle({ ...names, win, rival: isRival(state.value, id) }, total) : "";
    },
    /** 名簿が1期進んだあと。名鑑を離れた好敵手を控えに移す。返すのは、進む前の好敵手(棋界ニュースに使う)。 */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    settle(before: any, after: any) {
      const rivals = state.value.rivals.map((rival) => ({ ...rival, record: headToHead({ ...sources(), roster: after }, rival.id) }));
      store(syncRivals(state.value, before, after, (id) => rivals.find((rival) => rival.id === id)?.record ?? null));
      return rivals;
    },
    /** 棋士の世界を最初に戻したとき。 */
    forget() {
      state.value = emptyRivals();
      clearRivals(input.storage());
    },
  };
}
