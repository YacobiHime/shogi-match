/**
 * ホームのきせかえ(色と背景。docs/design/home-roadmap-design.mdの9-19)。
 *
 * はじめは紺と橙・星空の山だけ。ほかの色と背景は、ふつうに遊ぶと少しずつ開く(勝たないと開かない物・日替わり・期限は作らない)。
 * 条件は今ある記録だけで決める。一度開いたら閉じず、開いた印はこの保存に持つ。画面に依存しない。
 */

export const HOME_SKIN_KEY = 'yacobihime:shogi-match:home-skin:v1';

/** 条件の数。 */
export const UNLOCK_LESSONS = 3;
export const UNLOCK_DAYS = 7;
export const UNLOCK_WINS = 5;
export const UNLOCK_TOURNAMENT_GAMES = 20;

/**
 * 条件に使う記録(画面が今ある保存から数える)。
 * @typedef {{ games: number, lessons: number, days: number, tournamentGames: number, tournamentWins: number }} HomeUnlockFacts
 * @typedef {{ met: (facts: HomeUnlockFacts) => boolean, short: (facts: HomeUnlockFacts) => string, hint: (facts: HomeUnlockFacts) => string }} HomeUnlockRule
 */

const upTo = (value, max) => Math.min(max, Math.max(0, Math.floor(Number(value) || 0)));

/** @type {Readonly<Record<string, HomeUnlockRule>>} */
const RULES = Object.freeze({
  game: {
    met: (f) => f.games >= 1,
    short: () => '対局を1局',
    hint: () => '対局を1局指し終えると開く',
  },
  lessons: {
    met: (f) => f.lessons >= UNLOCK_LESSONS,
    short: (f) => `教室 ${upTo(f.lessons, UNLOCK_LESSONS)}/${UNLOCK_LESSONS}`,
    hint: (f) => `将棋教室のレッスンを${UNLOCK_LESSONS}つ終えると開く（いま${upTo(f.lessons, UNLOCK_LESSONS)}つ）`,
  },
  tournament: {
    met: (f) => f.tournamentGames >= 1,
    short: () => '大会で1局',
    hint: () => '大会で1局指すと開く（勝ち負けは問わない）',
  },
  days: {
    met: (f) => f.days >= UNLOCK_DAYS,
    short: (f) => `遊んだ日 ${upTo(f.days, UNLOCK_DAYS)}/${UNLOCK_DAYS}`,
    hint: (f) => `遊んだ日が合わせて${UNLOCK_DAYS}日になると開く（いま${upTo(f.days, UNLOCK_DAYS)}日。続けなくてもいい）`,
  },
  veteran: {
    met: (f) => f.tournamentWins >= UNLOCK_WINS || f.tournamentGames >= UNLOCK_TOURNAMENT_GAMES,
    short: (f) => `大会 ${upTo(f.tournamentWins, UNLOCK_WINS)}/${UNLOCK_WINS}勝`,
    hint: (f) => `大会で${UNLOCK_WINS}勝するか、${UNLOCK_TOURNAMENT_GAMES}局指すと開く（いま${upTo(f.tournamentWins, UNLOCK_WINS)}勝・${upTo(f.tournamentGames, UNLOCK_TOURNAMENT_GAMES)}局）`,
  },
});

/** 色。matchは、背景を自分で選んだことがないときに一緒に替える背景。 */
export const HOME_SKINS = Object.freeze([
  Object.freeze({ id: 'navy', label: '紺と橙', match: 'star', rule: '' }),
  Object.freeze({ id: 'green', label: '緑', match: 'hall', rule: 'tournament' }),
  Object.freeze({ id: 'warm', label: 'あたたかい', match: 'room', rule: 'lessons' }),
  Object.freeze({ id: 'blue', label: '青', match: 'room', rule: 'veteran' }),
]);
export const HOME_BACKGROUNDS = Object.freeze([
  Object.freeze({ id: 'star', label: '星空の山', rule: '' }),
  Object.freeze({ id: 'room', label: '部室', rule: 'game' }),
  Object.freeze({ id: 'hall', label: '窓の廊下', rule: 'tournament' }),
  Object.freeze({ id: 'sky', label: '青空の丘', rule: 'days' }),
]);
export const DEFAULT_SKIN = 'navy';
export const DEFAULT_BACKGROUND = 'star';

/**
 * ホームの形(9-20)。classicは2026-12-22より前のホームで、はじめの形(9-24)。どちらもはじめから選べる(きせかえのように開くものにしない)。
 */
export const HOME_LAYOUTS = Object.freeze([
  Object.freeze({ id: 'classic', label: '今までの形' }),
  Object.freeze({ id: 'lobby', label: '新しい形' }),
]);
export const DEFAULT_LAYOUT = 'classic';
/** 部屋の時刻(朝・昼・夕方・夜)。今までの形の部屋と、背景の時刻の色(9-21)で使う。 @param {number} hour */
export function dayPart(hour) {
  if (hour >= 5 && hour <= 10) return 'morning';
  if (hour >= 11 && hour <= 16) return 'day';
  return hour >= 17 && hour <= 19 ? 'evening' : 'night';
}

/**
 * 背景に重ねる時刻の色(9-21)。昼と、いつも夜の星空の山・自分で色を替える今までの形の部屋は、重ねない(空)。
 * @param {string} bg @param {number} hour @returns {'' | 'morning' | 'evening' | 'night'}
 */
export function backdropTime(bg, hour) {
  const part = dayPart(hour);
  return part === 'day' || !['room', 'hall', 'sky'].includes(bg) ? '' : part;
}

/** 開いた印の名前(「skin:green」「bg:hall」)。 @param {'skin' | 'bg'} kind @param {string} id */
export const unlockId = (kind, id) => `${kind}:${id}`;
const ITEMS = Object.freeze([
  ...HOME_BACKGROUNDS.map((item) => ({ key: unlockId('bg', item.id), ...item })),
  ...HOME_SKINS.map((item) => ({ key: unlockId('skin', item.id), ...item })),
]);
const LOCKABLE = new Set(ITEMS.filter(({ rule }) => rule).map(({ key }) => key));

/**
 * bgPicked: 背景を自分で選んだか。unlocked: 開いたもの。fresh: 開いてから、まだきせかえを見ていないもの(入口の印)。
 * layout: ホームの形。layoutPicked: 形を自分で選んだか(選んでいない保存は、はじめの形にする)。
 * @typedef {{ layout: string, layoutPicked: boolean, skin: string, bg: string, bgPicked: boolean, unlocked: string[], fresh: string[] }} HomeSkinState
 */

/** @returns {HomeSkinState} */
export function emptyHomeSkin() {
  return { layout: DEFAULT_LAYOUT, layoutPicked: false, skin: DEFAULT_SKIN, bg: DEFAULT_BACKGROUND, bgPicked: false, unlocked: [], fresh: [] };
}

/** 使えるか(はじめからあるものか、開いたもの)。 @param {HomeSkinState} state @param {'skin' | 'bg'} kind @param {string} id */
export function homeItemUnlocked(state, kind, id) {
  const item = ITEMS.find(({ key }) => key === unlockId(kind, id));
  return Boolean(item) && (!item.rule || state.unlocked.includes(item.key));
}

/** 記録から、条件の数を作る(形の崩れた値は0)。 @param {Partial<HomeUnlockFacts>} [facts] @returns {HomeUnlockFacts} */
export function unlockFacts(facts = {}) {
  const n = (value) => Math.max(0, Math.floor(Number(value) || 0));
  return { games: n(facts.games), lessons: n(facts.lessons), days: n(facts.days), tournamentGames: n(facts.tournamentGames), tournamentWins: n(facts.tournamentWins) };
}

/**
 * レーティングの棋戦ごとの成績(player-rating.mjsのevents)から、大会(自由対局のほか)の局数と勝ち数。
 * @param {Record<string, { wins?: number, losses?: number, draws?: number }> | null | undefined} events
 */
export function tournamentTally(events) {
  let games = 0;
  let wins = 0;
  for (const [id, tally] of Object.entries(events ?? {})) {
    if (id === 'free' || !tally) continue;
    wins += Number(tally.wins) || 0;
    games += (Number(tally.wins) || 0) + (Number(tally.losses) || 0) + (Number(tally.draws) || 0);
  }
  return { games, wins };
}

/**
 * 条件に届いたものを開く。すでに記録がある人は、届いているものをまとめて開く。freshは今回開いたもの(知らせは1回だけ)。
 * 開いても着せ替えない。
 * @param {HomeSkinState} state
 * @param {Partial<HomeUnlockFacts>} facts
 * @returns {{ state: HomeSkinState, fresh: string[] }}
 */
export function announceHomeUnlocks(state, facts) {
  const counted = unlockFacts(facts);
  const fresh = ITEMS.filter(({ key, rule }) => rule && !state.unlocked.includes(key) && RULES[rule].met(counted)).map(({ key }) => key);
  if (!fresh.length) return { state, fresh };
  return { state: { ...state, unlocked: [...state.unlocked, ...fresh], fresh: [...state.fresh, ...fresh] }, fresh };
}

/** 開いた知らせの文(画面の言葉。相棒の台詞にしない)。 @param {readonly string[]} fresh */
export function unlockNotice(fresh) {
  const items = ITEMS.filter(({ key }) => fresh.includes(key));
  if (!items.length) return '';
  if (items.length > 3) return `きせかえが${items.length}つ増えた`;
  return `きせかえが増えた：${items.map((item) => (item.key.startsWith('skin:') ? `${item.label}の色` : item.label)).join('・')}`;
}

/** きせかえのシートを開いた(入口の印を消す)。 @param {HomeSkinState} state @returns {HomeSkinState} */
export function seeHomeUnlocks(state) {
  return state.fresh.length ? { ...state, fresh: [] } : state;
}

/**
 * 色を選ぶ。背景を自分で選んだことがなければ、その色に合う背景に替える(まだ開いていない背景なら替えない)。
 * @param {HomeSkinState} state @param {string} id @returns {HomeSkinState}
 */
export function chooseHomeSkin(state, id) {
  if (!homeItemUnlocked(state, 'skin', id)) return state;
  const match = HOME_SKINS.find((skin) => skin.id === id)?.match ?? DEFAULT_BACKGROUND;
  const bg = !state.bgPicked && homeItemUnlocked(state, 'bg', match) ? match : state.bg;
  return { ...state, skin: id, bg };
}

/** 背景を選ぶ。 @param {HomeSkinState} state @param {string} id @returns {HomeSkinState} */
export function chooseHomeBackground(state, id) {
  return homeItemUnlocked(state, 'bg', id) ? { ...state, bg: id, bgPicked: true } : state;
}

/** ホームの形を替える。知らない名前なら替えない。 @param {HomeSkinState} state @param {string} id @returns {HomeSkinState} */
export function chooseHomeLayout(state, id) {
  return state.layout !== id && HOME_LAYOUTS.some((layout) => layout.id === id) ? { ...state, layout: id, layoutPicked: true } : state;
}
/** もう1つの形(切り替えのボタンの行き先)。 @param {string} id */
export const otherHomeLayout = (id) => HOME_LAYOUTS.find((layout) => layout.id !== id) ?? HOME_LAYOUTS[0];

/**
 * シートに並べる札。まだのものは条件と進み(short)と、押したときの一言(hint)を付ける。
 * @param {HomeSkinState} state @param {'skin' | 'bg'} kind @param {Partial<HomeUnlockFacts>} facts
 * @param {readonly string[]} [fresh] 「新」の印を付けるもの(シートを開いた時点のfresh)
 */
export function homeSkinCards(state, kind, facts, fresh = []) {
  const counted = unlockFacts(facts);
  return (kind === 'skin' ? HOME_SKINS : HOME_BACKGROUNDS).map(({ id, label, rule }) => {
    const unlocked = homeItemUnlocked(state, kind, id);
    return {
      id, label, unlocked, selected: state[kind] === id, fresh: fresh.includes(unlockId(kind, id)),
      short: unlocked ? '' : RULES[rule].short(counted),
      hint: unlocked ? '' : `「${label}」は、${RULES[rule].hint(counted)}`,
    };
  });
}

/**
 * 保存から読む。壊れた保存・知らない名前・まだ開いていない色と背景は、はじめのものに戻す。
 * @param {Storage | null | undefined} storage @returns {HomeSkinState}
 */
export function loadHomeSkin(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(HOME_SKIN_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return emptyHomeSkin();
    const known = (list) => [...new Set(Array.isArray(list) ? list.filter((key) => LOCKABLE.has(key)) : [])];
    const unlocked = known(parsed.unlocked);
    // 前の版(はじめが新しい形)は、選んでいなくても'lobby'を保存していた。自分で選んだ印のない保存は、はじめの形にする(9-24)。
    const picked = parsed.layoutPicked === true && HOME_LAYOUTS.some(({ id }) => id === parsed.layout);
    const state = { ...emptyHomeSkin(), ...(picked ? { layout: parsed.layout, layoutPicked: true } : {}), unlocked, fresh: known(parsed.fresh).filter((key) => unlocked.includes(key)) };
    if (homeItemUnlocked(state, 'skin', parsed.skin)) state.skin = parsed.skin;
    if (homeItemUnlocked(state, 'bg', parsed.bg)) {
      state.bg = parsed.bg;
      state.bgPicked = parsed.bgPicked === true;
    }
    return state;
  } catch {
    return emptyHomeSkin();
  }
}

/** @param {Storage | null | undefined} storage @param {HomeSkinState} state */
export function saveHomeSkin(storage, state) {
  try {
    storage?.setItem(HOME_SKIN_KEY, JSON.stringify(state));
  } catch {
    // 保存できなくても、この画面のあいだは着せ替えられる。
  }
}
