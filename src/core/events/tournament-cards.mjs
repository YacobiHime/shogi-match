/**
 * 大会の札の記録(いまどこまでか)。まだ記録がなければ空を返す(持ち味の1行だけを出す。play-traits.mjs)。大会の選択の画面(ShogiTournament.vue)と、
 * スマホのホームの「あそぶ」のタブ(docs/design/home-roadmap-design.mdの9章)で同じ言葉を出す。
 * 画面・保存に依存しない。渡す値は、どちらも対局画面が持っている大会の記録と画面の形。
 */
import { CLASSES as KENSHUKAI_CLASSES } from './kenshukai.mjs';

const MEIJIN_CLASS_LABELS = { C2: 'C級2組', C1: 'C級1組', B2: 'B級2組', B1: 'B級1組', A: 'A級' };

/**
 * 竜王戦の札。組か竜王、参加した期の数、竜王の期数、期の途中か。まだ出ていなければ空。
 * @param {{ champion?: boolean, group?: number, seasons?: number, titles?: number }} career
 * @param {boolean} inProgress
 */
export function ryuoCardNote(career, inProgress) {
  const status = career.champion ? '竜王' : `${career.group}組`;
  const seasons = career.seasons ?? 0;
  if (!seasons && !inProgress) return '';
  return `${status}${seasons ? `・参加${seasons}期` : ''}${career.titles ? `・竜王${career.titles}期` : ''}${inProgress ? '・進行中' : ''}`;
}

/**
 * 名人戦の札。順位戦のクラスか名人と、期の途中か。まだ出ていなければ空。
 * @param {{ entryClass: string, view?: { result?: unknown } | null, careerNo?: number }} input
 */
export function meijinCardNote({ entryClass, view = null, careerNo = 0 }) {
  const cls = entryClass === 'meijin' ? '名人' : MEIJIN_CLASS_LABELS[entryClass] ?? '';
  const progress = view && !view.result ? '・進行中' : '';
  return careerNo || progress ? `${cls}${progress}` : '';
}

/**
 * 奨励会の札。まだ挑んでいなければ空。
 * @param {{ phase?: string, rankLabel?: string } | null} view
 * @param {{ pro?: { kishiNumber: number } | null }} career
 */
export function shoreikaiCardNote(view, career) {
  if (view && (view.phase === 'exam' || view.phase === 'reikai' || view.phase === 'league')) return `${view.rankLabel}・挑戦中`;
  if (career?.pro) return `棋士番号${career.pro.kishiNumber}号`;
  return '';
}

/**
 * 研修会の札。まだ挑んでいなければ空。
 * @param {{ phase?: string, exam?: { label: string }, classLabel?: string } | null} view
 * @param {{ best?: number | null }} career
 */
export function kenshukaiCardNote(view, career) {
  if (view?.phase === 'exam') return `${view.exam?.label ?? ''}受験・挑戦中`;
  if (view?.phase === 'top') return 'Sクラス・研修会の頂点';
  if (view) return `${view.classLabel}クラス・挑戦中`;
  const best = career?.best;
  if (best !== null && best !== undefined) return `最高 ${KENSHUKAI_CLASSES[best]}クラス`;
  return '';
}

/**
 * 団体戦の札。まだ出ていなければ空。
 * @param {{ phase?: string, short?: string } | null} view
 * @param {{ best?: Record<string, { place: number, label: string }> }} career
 */
export function teamCardNote(view, career) {
  if (view && view.phase !== 'done') return `${view.short}・出場中`;
  const top = Object.values(career?.best ?? {}).sort((a, b) => a.place - b.place)[0];
  return top ? `最高 ${top.label}` : '';
}

/**
 * ペア将棋の札の記録(docs/design/pair-shogi-design.md)。ペア杯の途中ならどこまでか、終わっていれば、いちばん勝った相棒との成績。まだなら空。
 * @param {{ run?: any, records?: Record<string, { games: number, wins: number, cups: number }> } | null} state
 * @param {(partner: string) => string} nameOf 相棒の呼び名
 */
export function pairCardNote(state, nameOf) {
  const run = state?.run;
  if (run?.kind === 'cup' && run.phase !== 'done') return `ペア杯 ${run.round === 2 ? '決勝' : '準決勝'}へ`;
  const [partner, top] = Object.entries(state?.records ?? {}).filter(([, row]) => row.games).sort(([, a], [, b]) => b.cups - a.cups || b.wins - a.wins)[0] ?? [];
  if (!partner || !top) return '';
  return top.cups ? `${nameOf(partner)}と優勝${top.cups}回` : `${nameOf(partner)}と${top.wins}勝${top.games - top.wins}敗`;
}

/**
 * 今週のお祭りの札の記録(docs/design/weekly-festival-design.md)。今週の決まりと、集めた判子の数。
 * @param {string} name 今週の決まりの名前
 * @param {{ count: number, all: number }} stamps
 */
export const weeklyCardNote = (name, { count, all }) => (count ? `${name}・判子${count}/${all}` : name);

/**
 * 五人抜きの札の記録(docs/design/gonin-nuki-design.md)。途中なら何人抜いたか、終わっていれば最高の人数。まだなら空。
 * @param {{ best: number, clears: number, run?: any }} state
 */
export function goninCardNote({ best, clears, run = null }) {
  if (run && run.phase !== 'done' && (run.wins || best)) return `${run.wins}人抜き・挑戦中`;
  return clears ? `五人抜き${clears}回` : best ? `最高 ${best}人抜き` : '';
}
