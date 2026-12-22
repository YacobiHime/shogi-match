/**
 * 大会の札の一言(いまどこまでか)。大会の選択の画面(ShogiTournament.vue)と、
 * スマホのホームの「あそぶ」のタブ(docs/design/home-roadmap-design.mdの9章)で同じ言葉を出す。
 * 画面・保存に依存しない。渡す値は、どちらも対局画面が持っている大会の記録と画面の形。
 */
import { CLASSES as KENSHUKAI_CLASSES } from './kenshukai.mjs';

const MEIJIN_CLASS_LABELS = { C2: 'C級2組', C1: 'C級1組', B2: 'B級2組', B1: 'B級1組', A: 'A級' };

/**
 * 竜王戦の札。組か竜王、参加した期の数、竜王の期数、期の途中か。
 * @param {{ champion?: boolean, group?: number, seasons?: number, titles?: number }} career
 * @param {boolean} inProgress
 */
export function ryuoCardNote(career, inProgress) {
  const status = career.champion ? '竜王' : `${career.group}組`;
  const progress = inProgress ? '・進行中' : '';
  return `${status}・参加${career.seasons ?? 0}期${career.titles ? `・竜王${career.titles}期` : ''}${progress}`;
}

/**
 * 名人戦の札。順位戦のクラスか名人と、期の途中か。まだ出ていなければ何ができるか。
 * @param {{ entryClass: string, view?: { result?: unknown } | null, careerNo?: number }} input
 */
export function meijinCardNote({ entryClass, view = null, careerNo = 0 }) {
  const cls = entryClass === 'meijin' ? '名人' : MEIJIN_CLASS_LABELS[entryClass] ?? '';
  const progress = view && !view.result ? '・進行中' : '';
  return careerNo || progress ? `${cls}${progress}` : '順位戦から名人へ';
}

/**
 * 奨励会の札。
 * @param {{ phase?: string, rankLabel?: string } | null} view
 * @param {{ pro?: { kishiNumber: number } | null }} career
 */
export function shoreikaiCardNote(view, career) {
  if (view && (view.phase === 'exam' || view.phase === 'reikai' || view.phase === 'league')) return `${view.rankLabel}・挑戦中`;
  if (career?.pro) return `棋士番号${career.pro.kishiNumber}号`;
  return '入会試験から四段へ';
}

/**
 * 研修会の札。
 * @param {{ phase?: string, exam?: { label: string }, classLabel?: string } | null} view
 * @param {{ best?: number | null }} career
 */
export function kenshukaiCardNote(view, career) {
  if (view?.phase === 'exam') return `${view.exam?.label ?? ''}受験・挑戦中`;
  if (view?.phase === 'top') return 'Sクラス・研修会の頂点';
  if (view) return `${view.classLabel}クラス・挑戦中`;
  const best = career?.best;
  if (best !== null && best !== undefined) return `最高 ${KENSHUKAI_CLASSES[best]}クラス`;
  return 'F2からA2・Sクラスへ';
}

/**
 * 団体戦の札。
 * @param {{ phase?: string, short?: string } | null} view
 * @param {{ best?: Record<string, { place: number, label: string }> }} career
 */
export function teamCardNote(view, career) {
  if (view && view.phase !== 'done') return `${view.short}・出場中`;
  const top = Object.values(career?.best ?? {}).sort((a, b) => a.place - b.place)[0];
  return top ? `最高 ${top.label}` : '羽音と組んで出る';
}
