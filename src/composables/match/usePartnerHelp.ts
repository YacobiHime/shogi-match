import { computed, ref, shallowRef, watch } from "vue";
import {
  emptyPartnerHelp, HANANE_SEARCH, hananeAnswer, helpAimLines, mateAnswer, MOMOKA_LINES, momokaAnswer, partnerHelpReady, restorePartnerHelp,
  type HelpAnswer, type PartnerHelp,
} from "../../core/progress/partner-help.mjs";
import { aimPosition } from "../../core/coach/aim-view.mjs";
import { partnerHelpLine } from "../../data/partner-lines.mjs";

type Candidate = { rank?: number; move?: string; score?: { type: string; value: number }; pv?: string[] };

/**
 * 相棒のここぞ(docs/design/partner-help-design.md)。閃きを押したときの札の開け閉め・相棒の読み・答えの表示。
 * 答えは、頼んだ局面のあいだだけ出す(自分が指すか待ったで消え、リロードしても残る)。
 */
export function usePartnerHelp(input: {
  /** この対局の相棒(やこび姫と、相手が本人のときはnull)。 */
  partner: () => string | null;
  /** ふつうのCPU対局か。 */
  allowed: () => boolean;
  /** いま閃きを使えるか(手番・エンジン・残り)。 */
  canUse: () => boolean;
  hints: () => number;
  checked: () => boolean;
  position: () => { sfen: string; ply: number };
  /** 盤を止めて、エンジンが空くのを待ってから読む。読み終えたら盤を戻す。偽が返ったら、読めなかったと知らせる。 */
  think: (id: string, task: () => Promise<boolean>) => Promise<void>;
  read: (sfen: string, settings: { nodes: number; maxTimeMs: number; multiPv: number }) => Promise<{ candidates: Candidate[]; interrupted: boolean }>;
  /** 相手の狙いを読み、その局面の矢印として覚える(useAimView)。 */
  readAim: (lines: number) => Promise<{ sfen: string; candidates: Candidate[] } | null>;
  /** いつもの閃き。 */
  hint: () => void;
  /** 閃きを1つ使う。 */
  spend: () => void;
  /** 相棒の声と「さっきの話」。 */
  say: (id: string, text: string) => void;
  changed: () => void;
}) {
  const state = shallowRef<PartnerHelp>(emptyPartnerHelp());
  const opened = ref(false);

  /** 札に出す相棒。 */
  const partner = computed(() => (partnerHelpReady(state.value, { partner: input.partner(), allowed: input.allowed(), hints: input.hints() }) ? input.partner() : null));
  /** 王手されているときは頼めない。 */
  const blocked = computed(() => opened.value && input.checked());
  /** いまの局面への答え。 */
  const reply = computed(() => {
    const { id, answer, sfen } = state.value;
    const text = sfen === input.position().sfen && input.allowed() ? partnerHelpLine(id, answer) : "";
    return text ? { id, text } : null;
  });
  const aimLines = computed(() => (state.value.used && input.allowed() ? helpAimLines(state.value, input.position()) : 0));

  // 札は、局面が変わるか、閃きが使えなくなったら消える。
  watch(() => (opened.value && partner.value && input.canUse() ? input.position().sfen : ""), (now, before) => {
    if (opened.value && (!now || (before && now !== before))) opened.value = false;
  });

  /** 閃きのボタン。相棒に頼めるなら札を出し、もう一度押すといつもの閃きになる。 */
  function press() {
    if (partner.value && !opened.value && input.canUse()) {
      opened.value = true;
      return;
    }
    opened.value = false;
    input.hint();
  }

  async function hanane(sfen: string): Promise<HelpAnswer> {
    const best = async (target: string, settings: { nodes: number; maxTimeMs: number }) => {
      const { candidates, interrupted } = await input.read(target, { ...settings, multiPv: 1 });
      return mateAnswer(target, interrupted ? null : candidates.find(({ rank }) => rank === 1));
    };
    const mate = await best(sfen, HANANE_SEARCH.mate);
    const passed = aimPosition(sfen);
    return hananeAnswer({ mate, threat: passed ? await best(passed, HANANE_SEARCH.threat) : "unknown" });
  }
  async function momoka(): Promise<HelpAnswer> {
    const aim = await input.readAim(MOMOKA_LINES);
    return aim?.candidates.length ? momokaAnswer(aim.sfen, aim.candidates) : "unknown";
  }

  /** 相棒に聞く。読み切れなかったときは、閃きを減らさない。 */
  async function ask() {
    const id = partner.value;
    if (!id || blocked.value || !input.canUse()) return;
    const { sfen, ply } = input.position();
    opened.value = false;
    await input.think(id, async () => {
      const answer = id === "hanane" ? await hanane(sfen) : await momoka();
      if (input.position().sfen !== sfen) return true;
      const used = answer !== "unknown";
      state.value = { used, id, ply, sfen, answer };
      if (used) input.spend();
      const text = partnerHelpLine(id, answer);
      if (text) input.say(id, text);
      input.changed();
      return Boolean(text);
    });
  }

  function reset() {
    state.value = emptyPartnerHelp();
    opened.value = false;
  }
  function restore(value: unknown) {
    state.value = restorePartnerHelp(value);
    opened.value = false;
  }

  return { opened, partner, blocked, reply, aimLines, press, ask, close: () => { opened.value = false; }, reset, restore, snapshot: () => (state.value.used ? state.value : undefined) };
}
