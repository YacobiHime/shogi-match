/**
 * 相棒が立つホーム(HomeLobby.vue。docs/design/home-roadmap-design.mdの9-19)の言葉の組み立て。元の記録がないものは出さない。画面に依存しない。
 */
import { gradeName } from '../skill/player-rating.mjs';
import { mainEpisodeLabel } from '../story/story-main.mjs';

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
 * todayは、今日の対局が近い日の大きな札(ほかのお知らせにはない)。
 * @typedef {{ id: string, icon: string, title: string, text: string, lead: string, big: string, note: string, today?: import('../events/today/today-words.mjs').TodayBanner }} HomeBanner
 */

/** お知らせを送る指の動き(px)。これより短ければ送らない。 */
export const SWIPE_MIN = 30;
/**
 * お知らせの上で指を動かした量から、送る向きを決める(9-22の2)。左へ動かすと次(1)、右へ動かすと前(-1)。
 * 短い動きと、縦の動きのほうが大きいときは送らない(0)。
 * @param {number} dx
 * @param {number} dy
 * @returns {-1 | 0 | 1}
 */
export function swipeStep(dx, dy) {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/**
 * 物語のメインの新しい話のおしらせ(9-22の3)。新しい話がなければ出さない。
 * @param {{ no?: number, title: string } | null | undefined} episode story-main.mjsのnewMainEpisode
 * @returns {HomeBanner[]}
 */
export function storyBanners(episode) {
  if (!episode) return [];
  const label = mainEpisodeLabel(episode);
  const title = episode.title ? `「${episode.title}」` : '';
  return [{ id: 'story', icon: 'story', title: '物語の新しい話', text: `${label}${title}`, lead: '物語の新しい話', big: label, note: title }];
}

/**
 * 今日の対局のおしらせ(docs/design/today-match-design.mdの4章)。
 * 近い日(3日前から、指し終えた日と分身の結果まで)は大きな札をいつも先頭に出し、対局の日・今日まで・分身の結果は、ほかのお知らせに替わらない。
 * 遠い日とお休み中・始める前は、ふつうの札でほかのお知らせのあとに並べる。
 * ほかの棋士の結果(同じ文書の10-4)は、遠い日は「あと4日」の札と入れ替えて物語の次に、近い日は大きな札の次に出す。
 * @param {import('../events/today/today-words.mjs').TodayBanner | null} banner
 * @param {HomeBanner[]} others 物語・稽古などのお知らせ(並べたい順)
 * @param {HomeBanner | null} [news] まだ見ていない、ほかの棋士の結果
 * @returns {HomeBanner[]}
 */
export function withTodayBanner(banner, others, news = null) {
  if (!banner) return others;
  const { kind, title, text, lead, big, foot } = banner;
  /** @type {HomeBanner} */
  const item = { id: 'today', icon: 'tournament', title, text, lead, big, note: foot };
  if (news && kind === 'far') return [...others.filter(({ id }) => id === 'story'), news, ...others.filter(({ id }) => id !== 'story')];
  if (CALM_TODAY.has(kind)) return [...others.slice(0, 2), item];
  const large = { ...item, today: banner };
  return ALONE_TODAY.has(kind) ? [large] : [large, ...(news && kind === 'soon' ? [news] : []), ...others];
}
/** ふつうの札で出す状態と、1枚だけで出す状態(today-words.mjsのkind)。 */
const CALM_TODAY = new Set(['start', 'far', 'paused']);
const ALONE_TODAY = new Set(['day', 'last', 'proxy']);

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
