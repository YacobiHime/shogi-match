/**
 * 対局の山場での、相手と相棒の一言(docs/design/game-climax-design.mdの8章)。画面に依存しない。
 * 1つの山場で新しく話すのは1人だけ。やられた側の出来事(逆転・羽生マジック)は相手、耐えた出来事(しのいだ)は相棒が言う。
 */
import { CLIMAX_COACH_SIEGE, CLIMAX_OPPONENT_LINES } from '../../data/climax-voice-lines.mjs';
import { coachAdvicePriority, isStaleAdvice, URGENT_ADVICE_PRIORITY } from '../coach/coach-advice-scheduler.mjs';
import { opponentVoice } from './match-presence.mjs';

/** 相棒の「しのいだ」の助言の鍵。praise-なので、危険の知らせより後・ふだんの助言より先になる。 */
export const SIEGE_ADVICE_KEY = 'praise-siege';

/**
 * だれが話すか。相手のいない対局(大会のほか)と、相手が言う場面のない出来事ではnull。
 * 逆転は、相棒のほめ言葉がもうあるので、相手のいない対局では何も足さない。
 * @param {import('./game-climax.mjs').ClimaxKind} kind
 * @param {{ opponent: boolean, coach: boolean }} here opponent: 名前のある相手がいるか / coach: 助言が「なし」でないか
 * @returns {'opponent' | 'partner' | null}
 */
export function climaxSpeaker(kind, { opponent, coach }) {
  // 秒読みの最中は、助言の欄も目も空けておく。
  if (kind === 'clock') return null;
  if (kind === 'siege' && coach) return 'partner';
  return opponent ? 'opponent' : null;
}

/** 候補から1つ。同じ局面では同じ言葉になる。 @param {readonly string[]} lines @param {number} seed */
const pick = (lines, seed) => lines[Math.abs(Math.trunc(seed)) % lines.length];

/**
 * 相手の一言。言うことがなければ空。
 * @param {import('./game-climax.mjs').ClimaxKind} kind
 * @param {{ character?: { attack?: number } | null, story?: string | null, disciple?: object | null }} who
 * @param {number} seed
 */
export function climaxOpponentLine(kind, who, seed) {
  const lines = kind === 'clock' ? [] : CLIMAX_OPPONENT_LINES[opponentVoice(who)][kind];
  return lines.length ? pick(lines, seed) : '';
}

/** やこび姫の「しのいだ」の助言。相棒が羽音・百花なら、対局画面が相棒の言葉に替える。 @param {number} seed */
export const siegeAdvice = (seed) => ({ key: SIEGE_ADVICE_KEY, text: pick(CLIMAX_COACH_SIEGE, seed) });

/**
 * 相棒が、いま「しのいだ」と言ってよいか。いまの局面の危険の知らせは隠さず、同じ手へのほめ言葉には重ねない。
 * 帯を出してから盤が進んでいたら言わない(次の局面の助言にすぐ消され、読めないため)。
 * @param {{ key: string, sfen?: string, ply?: number } | null} displayed いま出ている助言
 * @param {{ sfen: string, ply: number }} now
 * @param {number} bandPly 帯を出したときの手数
 */
export function canPartnerSpeak(displayed, now, bandPly) {
  if (now.ply !== bandPly) return false;
  if (!displayed || isStaleAdvice(displayed, now)) return true;
  // ちょうど70の「評価の崖」は、指し手のヒント。危険ではないので譲らず、読み終えるのを順番待ち(scheduler)で待ってから言う。
  return coachAdvicePriority(displayed) <= URGENT_ADVICE_PRIORITY && !displayed.key.startsWith('praise-');
}
