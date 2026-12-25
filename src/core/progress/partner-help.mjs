// 相棒のここぞ(docs/design/partner-help-design.md)。閃きの1回を相棒に渡すと、その人らしい助け方で助けてくれる。
// 使える条件・読んだ結果から答えの種類・あとの手番に出す狙いの数・控えの復元。画面と保存の仕組みに依存しない。

import { Position } from 'tsshogi';
import { enumerateLegalMoves } from '../../board/game-state.ts';
import { mateLineByChecks } from '../ai/engine-mate-check.mjs';

/** ここぞのある相棒。やこび姫は、今までどおり次の1手を見せる。 */
export const HELP_PARTNERS = Object.freeze(['hanane', 'momoka']);
/** 羽音が、相手の玉と自分の玉を読む量。2つ合わせて最長2秒。 */
export const HANANE_SEARCH = Object.freeze({
  mate: Object.freeze({ nodes: 900000, maxTimeMs: 1200 }),
  threat: Object.freeze({ nodes: 600000, maxTimeMs: 800 }),
});
/** 百花が見せる狙いの数。 */
export const MOMOKA_LINES = 3;
/** 百花の狙いを1本だけ見せる、そのあとの自分の手番の数。 */
export const MOMOKA_AFTER_TURNS = 2;
/** 詰みを読めていないのに形勢がここまで開いているときは、「ない」と言い切らない。 */
export const MATE_DOUBT_CP = 3000;
/** 狙いの1番と3番の差がこれ以下なら、のんびりした手。 */
export const QUIET_AIM_GAP_CP = 150;

/** @typedef {'mate' | 'none' | 'unknown'} MateAnswer */
/** @typedef {'mate' | 'both' | 'threat' | 'safe' | 'unknown' | 'aim' | 'quiet'} HelpAnswer */
/**
 * usedは閃きを渡し終えたか。sfenとplyは答えた局面(答えの言葉は、その局面のあいだだけ出す)。
 * @typedef {{ used: boolean, id: string, ply: number, sfen: string, answer: HelpAnswer | '' }} PartnerHelp
 */
const ANSWERS = Object.freeze({ hanane: ['mate', 'both', 'threat', 'safe', 'unknown'], momoka: ['aim', 'quiet'] });

/** @returns {PartnerHelp} */
export const emptyPartnerHelp = () => ({ used: false, id: '', ply: 0, sfen: '', answer: '' });

/**
 * この対局で、まだ頼めるか。partnerはその対局の相棒(やこび姫と、相手が本人のときはnull)。
 * @param {PartnerHelp} state
 * @param {{ partner: string | null, allowed: boolean, hints: number }} now allowedはふつうのCPU対局か、hintsは使える閃きの残り
 */
export function partnerHelpReady(state, { partner, allowed, hints }) {
  return Boolean(allowed && partner && HELP_PARTNERS.includes(partner) && !state.used && hints > 0);
}

/**
 * 読んだ結果から、手番の側が王手の連続で詰ませられるか。言い切れないときは'unknown'。
 * @param {string} sfen 読んだ局面
 * @param {{ score?: { type: string, value: number }, pv?: readonly string[] } | null | undefined} best いちばんの候補(手番の側から見た評価)。止められた読みはnull
 * @returns {MateAnswer}
 */
export function mateAnswer(sfen, best) {
  if (!canCheck(sfen)) return 'none';
  const score = best?.score;
  if (!score || !Number.isFinite(score.value)) return 'unknown';
  if (score.type === 'mate') {
    if (score.value <= 0) return 'none';
    // 王手でない手を含む勝ち(必至)は、詰みとは言わない。ほかに詰みがないとも言い切れない。
    return mateLineByChecks(sfen, best.pv ? [...best.pv] : [], score.value) === true ? 'mate' : 'unknown';
  }
  return score.value >= MATE_DOUBT_CP ? 'unknown' : 'none';
}

/** 王手が1つでもあるか。なければ、詰みはない。 @param {string} sfen */
function canCheck(sfen) {
  const position = Position.newBySFEN(sfen);
  if (!position) return true;
  return enumerateLegalMoves(position).some(({ usi }) => {
    const next = position.clone();
    const move = next.createMoveByUSI(usi);
    return Boolean(move && next.doMove(move) && next.checked);
  });
}

/**
 * 羽音の答え。mateは相手の玉の詰み、threatは自分の玉の詰めろ(手番を渡したら詰むか)。
 * @param {{ mate: MateAnswer, threat: MateAnswer }} read
 * @returns {HelpAnswer}
 */
export function hananeAnswer({ mate, threat }) {
  if (mate === 'mate') return threat === 'mate' ? 'both' : 'mate';
  if (mate === 'unknown' || threat === 'unknown') return 'unknown';
  return threat === 'mate' ? 'threat' : 'safe';
}

/**
 * 百花の答え。どの狙いも損の少ない手(駒を取らず、成らず、差が小さい)なら、のんびり。
 * @param {string} sfen 手番を入れ替えた局面
 * @param {readonly { rank?: number, move?: string, score?: { type: string, value: number } }[]} candidates
 * @returns {HelpAnswer}
 */
export function momokaAnswer(sfen, candidates) {
  const sorted = [...candidates].filter(({ rank }) => Number.isInteger(rank)).sort((a, b) => Number(a.rank) - Number(b.rank)).slice(0, MOMOKA_LINES);
  const [first] = sorted;
  const last = sorted.at(-1);
  if (sorted.length < 2 || first.score?.type !== 'cp' || last?.score?.type !== 'cp') return 'aim';
  const move = Position.newBySFEN(sfen)?.createMoveByUSI(String(first.move));
  if (!move || move.capturedPieceType || move.promote) return 'aim';
  return first.score.value - last.score.value <= QUIET_AIM_GAP_CP ? 'quiet' : 'aim';
}

/**
 * いまの自分の手番に出す、相手の狙いの数。頼んだ局面で3本、そのあとの自分の2手番は1本。
 * @param {PartnerHelp} state @param {{ ply: number, sfen: string }} now
 */
export function helpAimLines(state, { ply, sfen }) {
  if (!state.used || state.id !== 'momoka') return 0;
  if (sfen === state.sfen) return MOMOKA_LINES;
  return ply > state.ply && ply <= state.ply + MOMOKA_AFTER_TURNS * 2 ? 1 : 0;
}

/** 保存した対局から戻す。壊れた控えは、まだ頼んでいないものとして扱う。 @param {unknown} value @returns {PartnerHelp} */
export function restorePartnerHelp(value) {
  const saved = value && typeof value === 'object' ? /** @type {Record<string, any>} */ (value) : {};
  if (saved.used !== true || !HELP_PARTNERS.includes(saved.id) || !Number.isInteger(saved.ply) || saved.ply < 0) return emptyPartnerHelp();
  return {
    used: true, id: saved.id, ply: saved.ply, sfen: typeof saved.sfen === 'string' ? saved.sfen : '',
    answer: ANSWERS[saved.id].includes(saved.answer) ? saved.answer : '',
  };
}
