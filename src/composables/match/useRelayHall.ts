// 大盤解説会(docs/design/board-commentary-event-design.md)の、中継の画面とのつなぎ。
// 当てもの(RelayViewer.vueのquiz)が主で、ここは解説者が選んだ次の一手に、会場の4人の答えと3問の区間・色紙の抽選を添える。
// 色紙は答え合わせのその場で色紙帳に入れ、見せるのは溜めのあと(途中で離れても、もらった色紙は失わない)。

import { computed, onBeforeUnmount, ref, shallowRef, type Ref } from "vue";
import {
  HALL_ROUNDS, YOU, addHallRound, drawText, endHall, hallAnswers, hallGuests, hallMarks, hallOf, hallOpens, hallQuote, hallRoundIndex,
  type hallDraw,
} from "../../core/relay/relay-hall.mjs";
import { giveShikishi, loadShikishi, mottoWord, saveShikishi, type Shikishi } from "../../core/relay/shikishi.mjs";
import { moveTextOf } from "../../core/relay/relay-commentary.mjs";

type Draw = ReturnType<typeof hallDraw>;
type Answer = { id: string; usi: string; own: boolean };
/** 1問の間。askは問いのあいだ、waitは指されるのを待つあいだ、shownは答え合わせのあと、drawingは色紙を選んでいるあいだ。 */
type Round = {
  index: number; ply: number; stage: "ask" | "wait" | "shown" | "drawing"; sfen: string; previous: string; choices: string[];
  answers: Answer[]; actual: string; quote: string; draw: Draw | null;
};
export type HallSeat = { id: string; name: string; you: boolean; tag: string; pick: string; result: "hit" | "miss" | null; marks: ("hit" | "miss" | null)[]; won: boolean };
export type HallGift = { item: Shikishi; how: "perfect" | "draw" | "only"; first: boolean; resume: boolean };

/** 1問目・2問目の答えと、抽選の結果を見せる長さ。押せばすぐ続きへ進める。 */
const SHOW_MS = 2600;
/** 色紙の行き先を開くまでの溜め(D:2-2)。 */
const DRAW_MS = 1200;

export function useRelayHall({ spec, cast, pool, job, quizStore, save, storage, speed, pause, resume }: {
  spec: any;
  cast: { id: string; name: string; dan: string; title?: string; story: string | null };
  pool: any[];
  job: any;
  quizStore: Ref<any>;
  /** 当てものの記録を残す(relay-quiz:v1)。 */
  save: (store: any) => void;
  storage: () => Storage | null;
  speed: Ref<number>;
  pause: () => void;
  /** 答えのあと、中継の続きを再生する。 */
  resume: () => void;
}) {
  const enabled = hallOpens(spec, { job });
  const key = String(spec?.key ?? "");
  const guests = enabled ? hallGuests(key) : [];
  const kishi = `${cast.name}${cast.dan || cast.title || ""}`;
  const round = shallowRef<Round | null>(null);
  /** 終局で開いた抽選(3問に届かなかった会)。 */
  const ending = shallowRef<{ draw: Draw; revealed: boolean } | null>(null);
  const gift = shallowRef<HallGift | null>(null);
  /** 当たって、まだ見せていない色紙。 */
  let waitingGift: HallGift | null = null;
  const motto = ref("");
  /** 座右の銘を読み直す(色紙帳で選び直したとき)。 */
  function refreshMotto() {
    if (enabled) motto.value = mottoWord(loadShikishi(storage()));
  }
  refreshMotto();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const after = (ms: number, run: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(run, ms / Math.sqrt(speed.value));
  };

  const heading = computed(() => {
    const now = round.value;
    return now ? `大盤解説会 ${now.index + 1}/${HALL_ROUNDS.length}「${HALL_ROUNDS[now.index].label}」` : "";
  });
  const note = computed(() => {
    const now = round.value;
    if (!now) return "";
    if (now.stage === "ask" || now.stage === "wait") return HALL_ROUNDS[now.index].rule.replace("{kishi}", kishi);
    if (now.draw) return drawText({ draw: now.draw, revealed: now.stage === "shown", guests, kishi });
    return now.quote;
  });
  const endingNote = computed(() => (ending.value ? drawText({ draw: ending.value.draw, revealed: ending.value.revealed, guests, kishi }) : ""));

  const seats = computed<HallSeat[]>(() => {
    const now = round.value;
    if (!now && !ending.value) return [];
    const hall = hallOf(quizStore.value, key);
    const settled = Boolean(now?.actual);
    const shown = ending.value ? ending.value.revealed : now?.stage === "shown";
    return [{ id: YOU, name: "自分", tag: motto.value || (now ? "考え中" : "") }, ...guests.map((guest) => ({ id: guest.id, name: guest.short, tag: guest.tag }))].map((person) => {
      const answer = now?.answers.find(({ id }) => id === person.id);
      return {
        ...person,
        you: person.id === YOU,
        pick: now && answer ? moveTextOf(now.sfen, answer.usi, now.previous) : "",
        result: settled && answer ? (answer.usi === now?.actual ? "hit" as const : "miss" as const) : null,
        marks: hallMarks(hall, person.id) as HallSeat["marks"],
        won: Boolean(shown && hall.done && hall.winners.includes(person.id)),
      };
    });
  });

  /** 次の一手の問いが出たとき。解説者が選んだ局面(spot)で、会が続いていれば、会の1問にする。 */
  function open({ spot, ply, sfen, previous, choices }: { spot: boolean; ply: number; sfen: string; previous: string; choices: string[] }) {
    clearTimeout(timer);
    round.value = null;
    if (!enabled || !spot) return;
    const index = hallRoundIndex(quizStore.value, key);
    if (index < 0) return;
    round.value = { index, ply, stage: "ask", sfen, previous, choices, answers: [], actual: "", quote: "", draw: null };
  }
  /** 自分が答えたとき、会場の4人の答えを開く。likelyは実際に指された手(まだ届いていなければ、AIの読み筋の手)。 */
  function answer(usi: string, likely: string) {
    const now = round.value;
    if (!now) return;
    const answers = hallAnswers({ key, ply: now.ply, sfen: now.sfen, choices: now.choices, actual: likely, guests });
    round.value = { ...now, stage: "wait", answers: [{ id: YOU, usi, own: false }, ...answers] };
  }

  function takeGift(draw: Draw, winners: string[], resumeAfter: boolean) {
    if (!winners.includes(YOU)) return;
    const player = pool.find((member) => member?.id === cast.id) ?? null;
    const given = giveShikishi(loadShikishi(storage()), { cast, player, label: `${spec.event === "meijin" ? "名人戦" : "竜王戦"} ${spec.label ?? ""}`.trim() });
    saveShikishi(storage(), given.book);
    const how = draw.perfect.includes(YOU) ? "perfect" : draw.entrants.length === 1 ? "only" : "draw";
    waitingGift = { item: given.item, how, first: given.first, resume: resumeAfter };
  }
  /** 当たっていれば色紙を見せる(押すまで待つ)。見せたら真。 */
  function showGift(resumeAfter = true) {
    if (!waitingGift) return false;
    clearTimeout(timer);
    pause();
    gift.value = { ...waitingGift, resume: waitingGift.resume && resumeAfter };
    waitingGift = null;
    return true;
  }

  /** 指された手が分かったとき。会の問いなら、再生を止めて答えを見せ、少しあとに続ける。会の問いでなければ偽。 */
  function settle(actual: string) {
    const now = round.value;
    if (!now || now.stage !== "wait") return false;
    const hits = now.answers.filter(({ usi }) => usi === actual).map(({ id }) => id);
    const { store, draw } = addHallRound(quizStore.value, key, { ply: now.ply, hits });
    quizStore.value = store;
    save(store);
    const quote = hallQuote({ key, ply: now.ply, guests, answers: now.answers.filter(({ id }) => id !== YOU), actual });
    if (draw) takeGift(draw, hallOf(store, key).winners, true);
    const drawing = Boolean(draw && (draw.perfect.length || draw.winner));
    round.value = { ...now, stage: drawing ? "drawing" : "shown", actual, quote: quote ? `${quote.name}「${quote.text}」` : "", draw };
    pause();
    if (drawing) after(DRAW_MS, reveal);
    else after(SHOW_MS, resume);
    return true;
  }
  /** 抽選の結果を開く。 */
  function reveal() {
    const now = round.value;
    if (!now || now.stage !== "drawing") return;
    round.value = { ...now, stage: "shown" };
    if (!showGift()) after(SHOW_MS, resume);
  }
  /** 「続きを見る」。抽選の途中なら結果を開くだけ(真を返す)。 */
  function skip() {
    if (round.value?.stage !== "drawing") return false;
    reveal();
    return true;
  }
  /** 当てものの札が閉じたとき。まだ見せていない色紙があれば、ここで見せる。 */
  function leave() {
    clearTimeout(timer);
    round.value = null;
    showGift(false);
  }

  /** 終局。3問に届かなかった会を終える(自分が1つでも当てていれば、その場で抽選)。 */
  function end() {
    if (!enabled || ending.value) return;
    const { store, draw } = endHall(quizStore.value, key);
    if (store === quizStore.value) return;
    quizStore.value = store;
    save(store);
    if (!draw) return;
    takeGift(draw, hallOf(store, key).winners, false);
    ending.value = { draw, revealed: false };
    after(DRAW_MS, revealEnding);
  }
  function revealEnding() {
    if (!ending.value || ending.value.revealed) return;
    ending.value = { ...ending.value, revealed: true };
    showGift(false);
  }
  /** 終局の抽選の札を閉じる(途中なら、先に結果を開く)。 */
  function closeEnding() {
    if (ending.value && !ending.value.revealed) {
      clearTimeout(timer);
      revealEnding();
      return;
    }
    ending.value = null;
  }

  function closeGift() {
    const next = gift.value?.resume;
    gift.value = null;
    if (next) resume();
  }

  onBeforeUnmount(() => clearTimeout(timer));

  return { round, heading, note, seats, ending, endingNote, gift, refreshMotto, open, answer, settle, skip, leave, end, closeEnding, closeGift };
}
