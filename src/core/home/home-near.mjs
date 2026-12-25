/**
 * 育つ景色(docs/design/home-roadmap-design.mdの10章)。はじめは3つの遊びだけを近くに見せ、遊ぶたびに次の遊びが1つずつ現れる。
 * 近くに出す遊びは、保存してある記録だけで決める(勝ち負けは問わない)。鍵はかけない(「ほかの遊びを全部見る」で、いつでも全部を開ける)。
 * 画面に依存しない。
 */

/** 近くに出す順。竜王戦は、いつもいちばん上(場所を覚えられるように)。roadは棋士の道の4つの駅。 */
export const NEAR_ORDER = Object.freeze(['ryuo', 'match', 'story', 'pair', 'weekly', 'gonin', 'today', 'team', 'meijin', 'tsume', 'road']);
/** はじめから近くにある遊び。 */
export const NEAR_START = Object.freeze(['ryuo', 'match', 'story']);
/** 対局の数で現れる遊び。 */
export const NEAR_GAMES = Object.freeze({ pair: 1, weekly: 3, gonin: 5, team: 6 });
/** 詰将棋選手権が現れる、解いた問題の数。 */
export const NEAR_TSUME_PROBLEMS = 10;
/** 近くの遊びがこの数になったら、たたまずに全部を見せる。 */
export const NEAR_OPEN_COUNT = 9;
/** 1つの札がまとめている遊びの数(棋士の道は4つの駅)。「ほかの遊び」の数に使う。 */
const entries = (id) => (id === 'road' ? 4 : 1);

/**
 * いま近くに見える遊び。
 * @param {{ games?: number, ryuoPlayed?: boolean, seasonDone?: boolean, problemsSolved?: number, touched?: readonly string[] }} records
 *   touchedは、一度でも遊んだか途中の遊び。seasonDoneは、竜王戦か名人戦の期を1つ終えたか
 * @returns {{ near: string[], open: boolean, ahead: { id: string, hint: string } | null }}
 *   openが真なら、たたまずに全部を見せる。aheadは、この次に現れる遊びと、そのきっかけ
 */
export function nearPlays({ games = 0, ryuoPlayed = false, seasonDone = false, problemsSolved = 0, touched = [] } = {}) {
  /** @type {(id: string) => boolean} */
  const reached = (id) => {
    if (NEAR_START.includes(id) || touched.includes(id)) return true;
    if (id in NEAR_GAMES) return games >= NEAR_GAMES[id];
    if (id === 'today') return ryuoPlayed;
    if (id === 'tsume') return problemsSolved >= NEAR_TSUME_PROBLEMS;
    return false;
  };
  const near = NEAR_ORDER.filter(reached);
  const open = seasonDone || near.length >= NEAR_OPEN_COUNT;
  if (open) return { near: [...NEAR_ORDER], open, ahead: null };
  const next = ['pair', 'weekly', 'gonin', 'today', 'team'].find((id) => !reached(id)) ?? 'meijin';
  const hint = next in NEAR_GAMES ? `あと${NEAR_GAMES[next] - games}局指すと、近くに見えるよ`
    : next === 'today' ? '竜王戦で1局指すと、近くに見えるよ'
    : '竜王戦の期を終えると、全部見えるよ';
  return { near, open, ahead: { id: next, hint } };
}

/** 近くにない遊びの数。onlyを渡すと、その中だけで数える(大会の選択には、自由対局と物語がない)。 */
export const farCount = (near, only = NEAR_ORDER) => only.reduce((sum, id) => sum + (near.includes(id) ? 0 : entries(id)), 0);

/**
 * 「つぎはこれ」の行き先の札。「つぎ」「おすすめ」の印は、この札だけに付ける(勧める先をいつも1つにする。10-4の1)。
 * @param {{ id: string, via?: string, discover?: string }} next
 *   viaは弱点の練習の行き先(tutorial・problemsなど)、discoverはまだ見ていない遊びのID
 * @returns {string} 札のID。印を付ける札がなければ空(中断した対局の再開など)
 */
export function nextTarget({ id, via = '', discover = '' }) {
  if (id === 'tournament' || id.startsWith('ryuo-')) return 'ryuo';
  if (id.startsWith('meijin-')) return 'meijin';
  if (id === 'practice') return via === 'tutorial' || via === 'problems' ? via : '';
  if (id === 'discover') return discover === 'endgame' ? 'endgame' : '';
  return ['tutorial', 'match', 'problems', 'today'].includes(id) ? id : '';
}

/**
 * めざす先(10-4の2)。竜王戦に出るまでは強くなる道の残りの段、出たあとは竜王までの組。
 * @param {{ current: number, ready?: boolean, ryuoPlayed?: boolean, group?: number, champion?: boolean }} input
 *   currentは強くなる道の段(1〜5)、readyは「つぎはこれ」がもう竜王戦を勧めているか
 * @returns {{ label: string, note: string, done: number, total: number }}
 */
export function homeGoal({ current, ready = false, ryuoPlayed = false, group = 6, champion = false }) {
  if (champion) return { label: '竜王', note: '座を守ろう', done: 6, total: 6 };
  if (ryuoPlayed || current >= 5) return { label: 'めざせ竜王', note: `いま${group}組`, done: 7 - group, total: 6 };
  if (ready || current === 4) return { label: '竜王戦', note: 'もう出られるよ', done: 3, total: 3 };
  return { label: '竜王戦まで', note: `あと${4 - current}歩`, done: current - 1, total: 3 };
}

/**
 * 対局の結果の窓に出す「新しい遊び」の1行(10-4の4)。増えたときだけ。
 * @param {readonly string[]} names 新しく近くに見えた遊びの名前
 * @param {boolean} open 全部が見えるようになったか
 * @returns {{ label: string, note: string } | null}
 */
export function nearNews(names, open = false) {
  if (!names.length) return null;
  return open && names.length > 1
    ? { label: '全部の遊び', note: 'ホームに戻ると、ぜんぶ見えるよ' }
    : { label: names.join('・'), note: 'ホームに戻ると遊べるよ' };
}

/** 寄り道に出す遊び。竜王戦は「つぎはこれ」とめざす先に、自由対局と物語はホームにいつもあるので入れない。 */
const SIDE_TRIPS = NEAR_ORDER.filter((id) => !NEAR_START.includes(id));

/**
 * 「つぎはこれ」の隣の小さな入口(10-4の5)。まだ遊んでいない近くの遊びから1つ。
 * 新しく見えたものを先に、なければ日ごとに1つずつ替える。駒の動きを覚える段の人には、もう指せる人のための対局を出す。
 * @param {{ near: readonly string[], fresh?: readonly string[], touched?: readonly string[], target?: string, day?: number }} input
 *   freshは新しく見えてまだ開いていない遊び、targetは「つぎはこれ」の行き先の札、dayは日の通し番号
 * @returns {{ id: string, fresh: boolean } | null}
 */
export function sideTrip({ near, fresh = [], touched = [], target = '', day = 0 }) {
  const choices = SIDE_TRIPS.filter((id) => near.includes(id) && id !== target && !touched.includes(id));
  const first = choices.find((id) => fresh.includes(id));
  if (first) return { id: first, fresh: true };
  if (choices.length) return { id: choices[day % choices.length], fresh: false };
  return target === 'tutorial' ? { id: 'match', fresh: false } : null;
}

/** ホームの遊びの見せ方の鍵。allは「ほかの遊びを全部見る」を選んだか、seenは近くで見たことのある遊び(NEWの印に使う)、toldは結果の窓で知らせた遊び。 */
export const HOME_NEAR_KEY = 'yacobihime:shogi-match:home-near:v1';

/** @typedef {{ all: boolean, seen: string[], told?: string[] }} HomeNearState */

/**
 * 保存を読む。まだなければnull(はじめて開いたときは、いま近くにあるものを全部見たことにする。続けている人にNEWを並べない)。
 * @returns {HomeNearState | null}
 */
export function loadHomeNear(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(HOME_NEAR_KEY) ?? 'null');
    if (!parsed || !Array.isArray(parsed.seen)) return null;
    const told = Array.isArray(parsed.told) ? NEAR_ORDER.filter((id) => parsed.told.includes(id)) : [];
    return { all: parsed.all === true, seen: NEAR_ORDER.filter((id) => parsed.seen.includes(id)), told };
  } catch {
    return null;
  }
}

/** @param {HomeNearState} state */
export function saveHomeNear(storage, state) {
  try {
    storage?.setItem(HOME_NEAR_KEY, JSON.stringify(state));
  } catch {
    // 保存できなくても、遊びは開ける。
  }
}

/** 近くの遊びを見たことにする。変わらなければ同じものを返す。 */
export const seeNear = (state, near) => (near.every((id) => state.seen.includes(id)) ? state : { ...state, seen: NEAR_ORDER.filter((id) => state.seen.includes(id) || near.includes(id)) });
