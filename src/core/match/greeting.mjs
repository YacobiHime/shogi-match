/**
 * 礼とひとこと(docs/design/greeting-design.md)の決まり。画面に依存しない。
 * いつ何を言えるか、相手がどう返すか、待った・中断と再開でどう戻すか。言葉は src/data/greeting-lines.mjs。
 * 強さ・記録には関わらない。返事に形勢の値や読みの結果を使わない(ヒントになるため。設計の2-3)。
 */
import { CPU_CLOSING, DRAW_CLOSING, GREETING_REPLIES, MATE_REPLIES } from '../../data/greeting-lines.mjs';
import { opponentLine, opponentVoice } from './match-presence.mjs';

/** 始めの礼ができるのは、この手数になるまで(3手ずつ指すまで)。 */
export const OPEN_PLIES = 6;
/** 同じ言葉に言葉で返す回数。次からは、うなずくだけ。 */
export const SPOKEN_REPLIES = 2;
/** これより長い将棋なら、終わりの礼への返事で長さの話をする。 */
export const LONG_GAME_PLIES = 120;
/** あなたの言葉と、相手の返事を見せる長さ(ミリ秒)。 */
export const GREETING_MS = Object.freeze({ mine: 900, reply: 2600 });

/** 相手が1手指すごとに1回言える言葉。mateはペア将棋の相棒へ。 */
const TALK_WORDS = Object.freeze(['praise', 'hard', 'good', 'mate']);

/**
 * @typedef {'praise' | 'hard' | 'good' | 'mate'} TalkWord
 * @typedef {{ open: boolean, thanks: boolean, spoken: number, counts: Record<string, number> }} GreetingState
 *   spoken: 最後に話しかけたときの、相手の最後の手の手数。
 * @typedef {{ ply: number, fact: 'check' | 'capture' | 'promote' | 'plain' }} RivalMove
 * @typedef {{ character?: { attack?: number } | null, story?: string | null, disciple?: object | null }} GreetingWho
 */

/** @returns {GreetingState} */
export function newGreeting() {
  return { open: false, thanks: false, spoken: 0, counts: {} };
}

const count = (value) => (Number.isInteger(value) && value > 0 ? Math.min(value, 99) : 0);

/**
 * 保存した対局から戻す。控えのない古い保存は、まだ何も言っていない対局として扱う。
 * @param {unknown} value
 * @param {number} plies 戻した手数
 * @returns {GreetingState}
 */
export function restoreGreeting(value, plies) {
  const saved = value && typeof value === 'object' ? /** @type {Record<string, any>} */ (value) : {};
  /** @type {Record<string, number>} */
  const counts = {};
  for (const word of TALK_WORDS) if (count(saved.counts?.[word])) counts[word] = count(saved.counts[word]);
  return { open: saved.open === true, thanks: saved.thanks === true, spoken: Math.min(count(saved.spoken), plies), counts };
}

/**
 * 待ったで戻したとき。戻した局面より後に話した印を、戻した手数に合わせる(相手がもう一度指すまで話せない)。
 * @param {GreetingState} state
 * @param {number} plies
 * @returns {GreetingState}
 */
export function trimGreeting(state, plies) {
  return state.spoken > plies ? { ...state, spoken: plies } : state;
}

/**
 * 相手の最後の手と、だれが見ても分かる事実。相手がまだ指していなければnull。
 * @param {any} node 棋譜の、いまの局面の節(tsshogiのImmutableNode)
 * @param {string} rivalColor
 * @returns {RivalMove | null}
 */
export function lastRivalMove(node, rivalColor) {
  for (let at = node; at?.prev; at = at.prev) {
    if (at.move?.color !== rivalColor || !at.move.usi) continue;
    return { ply: at.ply, fact: at.isCheck ? 'check' : at.move.capturedPieceType ? 'capture' : at.move.promote ? 'promote' : 'plain' };
  }
  return null;
}

/**
 * 「礼」のボタンの形。bow: 押すとすぐ始めの礼 / talk: 押すと言葉の札が開く / rest: 相手が次に指すまで休み。
 * @param {GreetingState} state
 * @param {{ ply: number, rival: RivalMove | null }} now
 * @returns {'bow' | 'talk' | 'rest'}
 */
export function greetingMode(state, { ply, rival }) {
  if (!state.open && ply < OPEN_PLIES) return 'bow';
  return rival && rival.ply > state.spoken ? 'talk' : 'rest';
}

/**
 * 言葉の札に並べる言葉。いつも同じ並びで、手の良し悪しでは変えない。ペア将棋は、相棒が指していれば相棒への言葉を先頭に。
 * @param {{ pair?: boolean, mateMoved?: boolean }} [options]
 * @returns {TalkWord[]}
 */
export function greetingWords({ pair = false, mateMoved = false } = {}) {
  if (!pair) return ['praise', 'hard', 'good'];
  return mateMoved ? ['mate', 'praise', 'hard'] : ['praise', 'hard'];
}

/** 口調。物語の人物・弟子・棋風は、対局中の相手の一言と同じ分け方。whoがなければ名前のないCPU。 */
export function greetingVoice(/** @type {GreetingWho | null} */ who) {
  return who ? opponentVoice(who) : 'cpu';
}

/** 相手の返事の1行を、名前とその続きに分ける。うなずくだけの返事は、台詞でなく地の文にする。 */
export function replyParts(/** @type {string} */ name, /** @type {{ text: string, nod?: boolean }} */ { text, nod = false }) {
  return { name, text: nod ? `は、${text}` : `「${text}」`, speech: !nod };
}
export function replyText(/** @type {string} */ name, /** @type {{ text: string, nod?: boolean }} */ reply) {
  const parts = replyParts(name, reply);
  return `${parts.name}${parts.text}`;
}

/** 候補から1つ。seedは0以上の数。 */
const pick = (lines, seed) => lines[Math.abs(Math.trunc(seed)) % lines.length];

/**
 * 始めの礼をする。
 * @param {GreetingState} state
 * @param {{ who: GreetingWho | null, rival: RivalMove | null, seed?: number }} now
 */
export function bow(state, { who, rival, seed = 0 }) {
  return { state: { ...state, open: true, spoken: rival?.ply ?? 0 }, reply: { text: pick(GREETING_REPLIES[greetingVoice(who)].open, seed) } };
}

/**
 * 対局中に話しかける。同じ言葉は2回まで言葉で返し、あとはうなずくだけ。
 * @param {GreetingState} state
 * @param {TalkWord} word
 * @param {{ who: GreetingWho | null, rival: RivalMove, mate?: string, call?: string }} now mate: ペア将棋の相棒のid。call: 百花がプレイヤーを呼ぶ名前
 */
export function talk(state, word, { who, rival, mate = '', call = '' }) {
  const said = state.counts[word] ?? 0;
  const next = { ...state, spoken: rival.ply, counts: { ...state.counts, [word]: said + 1 } };
  const partner = MATE_REPLIES[mate] ?? MATE_REPLIES.yakobihime;
  const voice = GREETING_REPLIES[greetingVoice(who)];
  if (said >= SPOKEN_REPLIES) return { state: next, reply: { text: word === 'mate' ? partner.nod : voice.nod, nod: true } };
  const text = word === 'mate' ? partner.lines[said].replaceAll('{call}', call)
    : word === 'praise' ? (said ? voice.praise.again : voice.praise[rival.fact])
      : voice[word][said];
  return { state: next, reply: { text } };
}

/**
 * 終わりの「ありがとうございました」への返事。手数で選ぶので、終局のまま読み直しても同じ返事になる。
 * @param {{ who: GreetingWho | null, outcome: 'won' | 'lost' | 'draw', plies: number }} game outcomeはあなたから見た勝ち負け
 */
export function thankReply({ who, outcome, plies }) {
  const { thanks } = GREETING_REPLIES[greetingVoice(who)];
  return { text: pick(plies >= LONG_GAME_PLIES ? thanks.long : thanks[outcome], plies) };
}

/**
 * 結果の窓に出す、相手の終局の一言。大会の相手は、対局の札に出る一言と同じ言葉。
 * @param {GreetingWho | null} who
 * @param {'won' | 'lost' | 'draw'} outcome あなたから見た勝ち負け
 */
export function closingLine(who, outcome) {
  if (outcome === 'draw') return greetingVoice(who) === 'hanane' ? DRAW_CLOSING.hanane : DRAW_CLOSING.polite;
  const moment = outcome === 'won' ? 'loss' : 'win';
  return who ? opponentLine(moment, who) : CPU_CLOSING[moment];
}
