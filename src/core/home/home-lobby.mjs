/**
 * 相棒が立つホーム(HomeLobby.vue。docs/design/home-roadmap-design.mdの9-19)の言葉の組み立て。元の記録がないものは出さない。画面に依存しない。
 */
import { gradeName } from '../skill/player-rating.mjs';

/**
 * 段級の札に入れる1〜2行(「3級」「アマ/三段」「タイトル/保持者」)。小さな札で切れないよう、長い名前は2行に分ける。
 * @param {string} label strength-settings.mjsの表示名
 * @returns {string[]}
 */
export function gradeLines(label) {
  const name = gradeName(label);
  for (const head of ['アマ', '奨励会', '若手', 'トップ', 'タイトル', '藤井聡太']) {
    if (name.startsWith(head) && name.length > head.length) return [head, name.slice(head.length)];
  }
  return [name];
}

/**
 * おしらせの1枚。leadとbigは緑のホームの大きな文字、titleとtextはほかの色の札で使う。
 * @typedef {{ id: string, icon: string, title: string, text: string, lead: string, big: string, note: string }} HomeBanner
 */

/**
 * 今日の稽古・復習の1問のおしらせ。
 * @param {{ brainPick?: string | null, reviewDue?: boolean }} source
 * @returns {HomeBanner[]}
 */
export function practiceBanners({ brainPick = null, reviewDue = false } = {}) {
  const list = [];
  if (brainPick) {
    const room = brainPick === 'memory' ? '記憶力の部屋' : '計算力の部屋';
    list.push({ id: 'brain', icon: 'brain', title: '今日の稽古', text: `${room}で10分`, lead: '今日の稽古', big: room, note: '10分' });
  }
  if (reviewDue) list.push({ id: 'review', icon: 'problems', title: '復習の1問', text: '前に間違えた問題をもう一度', lead: '前に間違えた問題', big: '復習の1問', note: 'もう一度' });
  return list;
}

/**
 * 途中の大会のおしらせ(緑のホームの大きな文字)。続きの題名(「竜王戦 2回戦」「七番勝負 第3局」)を2行に分ける。
 * @param {{ ryuo?: { title: string, opponent?: string } | null, meijin?: { note: string } | null }} source
 * @returns {HomeBanner[]}
 */
export function tournamentBanners({ ryuo = null, meijin = null } = {}) {
  const list = [];
  if (ryuo) {
    const [first, ...rest] = String(ryuo.title).split(/[ 　]+/);
    const note = ryuo.opponent ? `次は${ryuo.opponent}` : '';
    list.push({ id: 'ryuo', icon: 'tournament', title: ryuo.title, text: note, lead: rest.length ? first : '竜王戦', big: rest.length ? rest.join(' ') : first, note });
  }
  if (meijin) list.push({ id: 'meijin', icon: 'meijin', title: '名人戦', text: meijin.note, lead: '途中の大会', big: '名人戦', note: meijin.note });
  return list;
}
