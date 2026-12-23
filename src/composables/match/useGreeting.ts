import { computed, ref, shallowRef, watch } from "vue";
import {
  GREETING_MS, bow, closingLine, greetingMode, greetingWords, newGreeting, replyParts, replyText, restoreGreeting, talk, thankReply, trimGreeting,
} from "../../core/match/greeting.mjs";
import { GREETING_TEXT, GREETING_WORDS } from "../../data/greeting-lines.mjs";

type RivalMove = { ply: number; fact: "check" | "capture" | "promote" | "plain" };
type TalkWord = "praise" | "hard" | "good" | "mate";
type Outcome = "won" | "lost" | "draw";
/** 返す人。whoがnullなら名前のないCPU。 */
type Rival = { name: string; who: { character?: { attack?: number } | null; story?: string | null; disciple?: object | null } | null };

type GreetingInput = {
  /** 礼をする対局か(教室・棋力測定・研究などでは出さない。設計の2-4)。 */
  enabled: () => boolean;
  /** 対局中か(検討中・終局後でない)。 */
  live: () => boolean;
  ply: () => number;
  /** 相手の最後の手。まだ指していなければnull。 */
  rivalMove: () => RivalMove | null;
  /** 返す相手。whole: 始めと終わりの礼(ペア将棋は、2人が並んで返す)。 */
  rival: (whole: boolean) => Rival;
  /** ペア将棋の相棒(ふつうの対局はnull)。movedは、相棒がもう指したか。 */
  mate: () => { id: string; name: string; call: string; moved: boolean } | null;
  /** 終局の結果。終局前と、指し直しの前はnull。 */
  ending: () => { outcome: Outcome; resigned: boolean } | null;
  /** 出ている相手の一言・速報などの行を引き取る。返事のあとに出し直すものだけ、出し直す関数を返す。 */
  takeLine: () => (() => void) | null;
  sound: () => void;
  /** 控えが変わった(対局の保存に入れる)。 */
  changed: () => void;
};

/**
 * 礼とひとこと(docs/design/greeting-design.md)。相手に話しかけると、相手がその人の口調で返す。
 * 控え・返事の行の時間・結果の窓の相手の行を持つ。強さ・記録・助言には関わらない。
 */
export function useGreeting(input: GreetingInput) {
  const state = shallowRef(newGreeting());
  const opened = ref(false);
  /** 返事の行(あなたの言葉 → 相手の返事)。 */
  const line = ref<{ id: number; from: "you" | "reply"; name: string; text: string; speech: boolean } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: (() => void)[] = [];
  let lineId = 0;

  const you = (word: keyof typeof GREETING_WORDS) => `${GREETING_TEXT.you}「${GREETING_WORDS[word]}」`;

  const shown = computed(() => input.enabled() && input.live());
  const mode = computed(() => (shown.value ? greetingMode(state.value, { ply: input.ply(), rival: input.rivalMove() }) : "rest"));
  const words = computed(() => {
    const mate = input.mate();
    return greetingWords({ pair: Boolean(mate), mateMoved: mate?.moved }).map((id) => ({
      id, text: GREETING_WORDS[id], note: id === "mate" ? GREETING_TEXT.mateNote : mate ? GREETING_TEXT.rivalNote : "",
    }));
  });

  /** 返事を消し、待たせていた速報などを出す。 */
  function endLine() {
    clearTimeout(timer);
    line.value = null;
    const queue = waiting;
    waiting = [];
    queue.forEach((show) => show());
  }
  function exchange(word: keyof typeof GREETING_WORDS, reply: { name: string; text: string; speech: boolean }) {
    const again = input.takeLine();
    if (again) waiting.push(again);
    clearTimeout(timer);
    line.value = { id: (lineId += 1), from: "you", ...replyParts(GREETING_TEXT.you, { text: GREETING_WORDS[word] }) };
    timer = setTimeout(() => {
      line.value = { id: (lineId += 1), from: "reply", ...reply };
      timer = setTimeout(endLine, GREETING_MS.reply);
    }, GREETING_MS.mine);
    input.sound();
  }
  /** 返事が出ているあいだに来た一言・速報は、あとに回す。回したら真。 */
  function hold(show: () => void) {
    if (!line.value || !shown.value) return false;
    waiting.push(show);
    return true;
  }

  /** 「礼」のボタン。始めの礼は、押すとすぐ。そのあとは言葉の札を開け閉めする。 */
  function press() {
    if (mode.value === "talk") {
      opened.value = !opened.value;
      return;
    }
    if (mode.value !== "bow") return;
    const { name, who } = input.rival(true);
    const done = bow(state.value, { who, rival: input.rivalMove(), seed: Math.floor(Math.random() * 1000) });
    state.value = done.state;
    exchange("open", replyParts(name, done.reply));
    input.changed();
  }
  function say(word: TalkWord) {
    opened.value = false;
    const rival = input.rivalMove();
    if (mode.value !== "talk" || !rival) return;
    const { name, who } = input.rival(false);
    const mate = input.mate();
    const done = talk(state.value, word, { who, rival, mate: mate?.id, call: mate?.call });
    state.value = done.state;
    exchange(word, replyParts(word === "mate" && mate ? mate.name : name, done.reply));
    input.changed();
  }
  const close = () => { opened.value = false; };

  /** 結果の窓の相手の行。終わりの礼をしたら、返事に替わる。 */
  const ending = computed(() => {
    const end = input.enabled() ? input.ending() : null;
    if (!end) return null;
    const { name, who } = input.rival(true);
    if (state.value.thanks) return { mine: you("thanks"), text: replyText(name, thankReply({ who, outcome: end.outcome, plies: input.ply() })), done: true };
    return { mine: end.resigned ? you("resign") : "", text: replyText(name, { text: closingLine(who, end.outcome) }), done: false };
  });
  function giveThanks() {
    if (!input.ending() || state.value.thanks) return;
    state.value = { ...state.value, thanks: true };
    input.sound();
    input.changed();
  }

  // 終局・検討・対局準備では、開いた札と返事をしまう。待たせていた速報は、終局の相手の一言を上書きしないように、もう出さない。
  watch(shown, (now) => {
    if (now) return;
    close();
    waiting = [];
    if (line.value) endLine();
  });
  watch(mode, (now) => {
    if (now !== "talk") close();
  });

  function clear() {
    clearTimeout(timer);
    waiting = [];
    line.value = null;
    close();
  }
  function reset() {
    clear();
    state.value = newGreeting();
  }
  function restore(value: unknown, plies: number) {
    clear();
    state.value = restoreGreeting(value, plies);
  }
  function trim(plies: number) {
    state.value = trimGreeting(state.value, plies);
  }
  const snapshot = () => ({ ...state.value });

  return { shown, mode, words, line, endLine, hold, press, say, opened, close, ending, giveThanks, reset, restore, trim, snapshot };
}
