/**
 * 将棋のコレクション(段階3のご褒美)。対局で「やったこと」を印として残し、印の数で着せ替えを解放する。
 *
 * 集めるもの(条件はすべて将棋の行為。Game_Nintendo_Implementation.mdの6-1):
 * - 定跡図鑑の戦法・囲いを、対局で組んだ(プレイヤーの側だけ。対CPUの対局すべてが対象)
 * - 手筋図鑑の手筋・詰みの形を、対局で指した(core/coach/move-tesuji.mjsが見分けたもの)
 * - CPUのLvに初めて勝った(レーティングの対象の対局だけ)
 * - 神の一手を指した(数だけ数える。印の数には入れない)
 * - 竜王戦の組優勝の予想が当たった(数だけ数える。印の数には入れない。core/events/ryuo/ryuo-oshi.mjs)
 *
 * まだ持っていないものも名前は見せる(存在だけ見せる)。保存は端末に置き、読めなくても遊びは止めない。
 */

import { LADDER_V2, LADDER_VERSION, ladderLevelIndexFromOld, ladderLevelIndexFromV2 } from '../ai/level-ladder.mjs';

export const COLLECTION_STORAGE_KEY = 'yacobihime:shogi-match:collection:v1';
/** 最後にコレクションを開いた時刻(それより後に初めて取った印に「NEW」を付ける)。 */
export const COLLECTION_SEEN_KEY = 'yacobihime:shogi-match:collection-seen:v1';

/** 印に数えない戦法(基本の居飛車は、意識しなくても組めてしまうため)。 */
const EXCLUDED_STRATEGY_IDS = new Set(['ibisha']);

/** 居飛車で組む囲いの場面(囲いの定義のcontextsの最初がこれなら、居飛車の囲い)。 */
const STATIC_CASTLE_CONTEXTS = new Set(['aibisha', 'anti-ranging-static']);

/**
 * 集める戦法・囲いの一覧。定跡図鑑と同じ定義から作る。
 * 囲いのrookは、居飛車の囲い('static')か振り飛車の囲い('ranging')か。定義のcontextsの最初で決める
 * (ミレニアムのように両方で組めるものも、最初の場面で1つに決める)。
 * @param {{ strategies: { id: string, label: string, family?: string }[], castles: { id: string, label: string, contexts?: readonly string[] }[] }} definitions
 * @returns {{ kind: 'strategy' | 'castle', id: string, label: string, family: string, rook?: 'static' | 'ranging' }[]}
 */
export function collectionCatalog({ strategies, castles }) {
  return [
    ...strategies.filter(({ id }) => !EXCLUDED_STRATEGY_IDS.has(id)).map(({ id, label, family = '' }) => ({ kind: /** @type {'strategy'} */ ('strategy'), id, label, family })),
    ...castles.map(({ id, label, contexts = [] }) => ({
      kind: /** @type {'castle'} */ ('castle'),
      id,
      label,
      family: 'castle',
      rook: /** @type {'static' | 'ranging'} */ (STATIC_CASTLE_CONTEXTS.has(contexts[0]) ? 'static' : 'ranging'),
    })),
  ];
}

// ---- アルバム(やこびノートのコレクション。docs/design/player-world-note-design.mdの4章)

/** 振り飛車の戦法の系統(定跡図鑑のfamily)。奇襲はspecial。ほかの戦法は居飛車のページ。 */
const RANGING_FAMILIES = new Set(['shiken', 'sangen', 'nakabisha', 'mukai', 'aifuri', 'furibisha']);

/**
 * アルバムのページ。groupはページの切り替えの小さな見出し(戦法・囲い・そのほか)。
 * labelは見出しの下に出す短い名前、nameは読み上げとページの見出しに使う全部の名前(「居飛車の囲い」)。
 * 囲いは居飛車の囲いと振り飛車の囲いに分ける(docs/design/player-world-note-design.mdの8-3)。
 */
export const ALBUM_PAGES = Object.freeze([
  { id: 'static', group: '戦法', label: '居飛車', name: '居飛車の戦法' },
  { id: 'ranging', group: '戦法', label: '振り飛車', name: '振り飛車の戦法' },
  { id: 'surprise', group: '戦法', label: '奇襲', name: '奇襲' },
  { id: 'castle-static', group: '囲い', label: '居飛車', name: '居飛車の囲い' },
  { id: 'castle-ranging', group: '囲い', label: '振り飛車', name: '振り飛車の囲い' },
  { id: 'tesuji', group: 'そのほか', label: '手筋', name: '手筋' },
  { id: 'tips', group: 'そのほか', label: 'コツ', name: '教室のコツ' },
  // 珍しい出来事(docs/design/jantama-reference-design.mdの9章。札はcore/effects/rare-feats.mjs)。
  { id: 'feats', group: 'そのほか', label: '珍しい', name: '珍しい出来事' },
  { id: 'levels', group: 'そのほか', label: 'Lvの壁', name: 'Lvの壁' },
  { id: 'memorial', group: 'そのほか', label: '記念', name: '記念' },
]);
/** ページの切り替えの見出しの順。 */
export const ALBUM_PAGE_GROUPS = Object.freeze(['戦法', '囲い', 'そのほか']);

/**
 * 保存したページのid(前の版の「囲い」は、居飛車の囲い)。知らないidは居飛車の戦法。
 * @param {string | null | undefined} id
 */
export function albumPageId(id) {
  if (id === 'castle') return 'castle-static';
  return ALBUM_PAGES.some((page) => page.id === id) ? /** @type {string} */ (id) : 'static';
}

/** 戦法・囲いのページ。 */
export function albumPageOf(entry) {
  if (entry.kind === 'castle') return entry.rook === 'ranging' ? 'castle-ranging' : 'castle-static';
  if (entry.family === 'special') return 'surprise';
  return RANGING_FAMILIES.has(entry.family) ? 'ranging' : 'static';
}

/**
 * 作戦カードで使えるのに、まだ組んでいない戦法・囲い(「挑戦できる」)。作戦カードの戦法(名前のないもの)は戦法で、
 * 囲いだけのカードと「矢倉」のように囲いが主役のカードは囲いで数える(opening-unlocks.mjsのplanCompletedCountと同じ)。
 * @param {readonly { id: string, strategyId: string, castles: readonly string[], name?: string }[]} plans
 * @param {Iterable<string>} unlockedIds
 * @returns {Map<string, string>} 「kind:id」→ 作戦カードのid
 */
export function planCardsByFormation(plans, unlockedIds) {
  const unlocked = new Set(unlockedIds);
  const result = new Map();
  for (const plan of plans) {
    if (!unlocked.has(plan.id)) continue;
    const key = !plan.strategyId || plan.name ? `castle:${plan.castles[0]}` : `strategy:${plan.strategyId}`;
    if (!result.has(key)) result.set(key, plan.id);
  }
  return result;
}

/**
 * アルバムの戦法・囲いのページのカード。挑戦できるカードを先に、あとは定跡図鑑の順。
 * @template {{ kind: string, id: string, label: string, family: string, catalogOnly?: boolean }} T
 * @param {ReturnType<typeof createCollection>} state
 * @param {T[]} catalog 作戦カードのない戦型(catalogOnly)も入る(formation-catalog.mjs)
 * @param {string} page
 * @param {{ playable?: Map<string, string>, seenAt?: number }} [options] playableはplanCardsByFormationの結果
 */
export function albumCards(state, catalog, page, { playable = new Map(), seenAt = 0 } = {}) {
  const cards = catalog.filter((entry) => albumPageOf(entry) === page).map((entry) => {
    const got = state.formations[entry.label];
    const key = `${entry.kind}:${entry.id}`;
    return {
      ...entry,
      key,
      count: got?.count ?? 0,
      firstAt: got?.firstAt ?? 0,
      got: Boolean(got),
      planId: playable.get(key) ?? '',
      ready: !got && playable.has(key),
      isNew: Boolean(got && seenAt && got.firstAt > seenAt),
    };
  });
  return [...cards.filter(({ ready }) => ready), ...cards.filter(({ ready }) => !ready)];
}

/**
 * Lvの壁。Lv1〜49を5本の階段にする(入門は24級〜16級の9段、ほかは10段ずつ)。nextは、勝つと印が増えるいちばん低いLv。
 * @param {ReturnType<typeof createCollection>} state
 * @param {{ recommended?: number | null }} [options] recommendedは、おすすめの強さのLv(その前後1つに印)
 */
export function levelWall(state, { recommended = null } = {}) {
  const next = COLLECTION_LEVELS.find((level) => !state.levels[level]) ?? null;
  const rows = [
    { id: 'starter', label: '入門', from: 1, to: 9 },
    { id: 'beginner', label: '初級', from: 10, to: 19 },
    { id: 'intermediate', label: '中級', from: 20, to: 29 },
    { id: 'advanced', label: '上級', from: 30, to: 39 },
    { id: 'master', label: '達人', from: 40, to: 49 },
  ];
  return {
    next,
    rows: rows.map((row) => {
      const levels = COLLECTION_LEVELS.slice(row.from - 1, row.to).map((level) => ({
        level,
        got: Boolean(state.levels[level]),
        next: level === next,
        recommended: recommended !== null && Math.abs(level - recommended) <= 1,
      }));
      return { ...row, levels, got: levels.filter(({ got }) => got).length };
    }),
  };
}

/** 最後にコレクションを開いた時刻。読めなければ0(NEWは付けない)。 */
export function loadCollectionSeen(storage) {
  try {
    return Number(storage?.getItem(COLLECTION_SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
}
export function saveCollectionSeen(storage, at = Date.now()) {
  try {
    storage?.setItem(COLLECTION_SEEN_KEY, String(at));
  } catch {
    // 保存できなくても、遊びは止めない。
  }
}

/** Lvの壁。Lv1〜49に初めて勝つと印が1つ。 */
export const COLLECTION_LEVELS = Object.freeze(Array.from({ length: 49 }, (_, index) => index + 1));

export function createCollection() {
  return { ladder: LADDER_VERSION, formations: {}, tesuji: {}, levels: {}, godMoves: 0, predictionsHit: 0, grantedThemes: [] };
}

/**
 * 1局の結果をコレクションに加える。
 * @param {ReturnType<typeof createCollection>} state
 * @param {{ formations?: string[], tesuji?: string[], wonLevel?: number | null, godMoves?: number, catalog: { kind: string, id: string, label: string }[], tesujiNames?: Record<string, string>, at?: number }} game
 *   formationsはこの対局でプレイヤーが組んだ戦型の名前。一覧にない名前は数えない。
 *   tesujiは指した手筋のID。tesujiNamesにないIDは数えない。
 * @returns {{ state: ReturnType<typeof createCollection>, gained: { kind: 'strategy' | 'castle' | 'tesuji' | 'level', label: string }[], repeated: string[] }}
 *   gainedは初めて手に入った印、repeatedは前にも組んだ戦法・囲いと、前にも指した手筋。
 */
export function recordMatchCollection(state, { formations = [], tesuji = [], wonLevel = null, godMoves = 0, catalog, tesujiNames = {}, at = Date.now() }) {
  const byLabel = new Map(catalog.map((entry) => [entry.label, entry]));
  const next = {
    ...state,
    formations: { ...state.formations },
    tesuji: { ...(state.tesuji ?? {}) },
    levels: { ...state.levels },
    godMoves: state.godMoves + Math.max(0, Math.trunc(godMoves) || 0),
  };
  const gained = [];
  const repeated = [];
  for (const label of new Set(formations)) {
    const entry = byLabel.get(label);
    if (!entry) continue;
    const current = next.formations[label];
    next.formations[label] = { count: (current?.count ?? 0) + 1, firstAt: current?.firstAt ?? at };
    if (current) repeated.push(label);
    else gained.push({ kind: /** @type {'strategy' | 'castle'} */ (entry.kind), label });
  }
  for (const id of new Set(tesuji)) {
    const label = tesujiNames[id];
    if (!label) continue;
    const current = next.tesuji[id];
    next.tesuji[id] = { count: (current?.count ?? 0) + 1, firstAt: current?.firstAt ?? at };
    if (current) repeated.push(label);
    else gained.push({ kind: 'tesuji', label });
  }
  if (Number.isInteger(wonLevel) && COLLECTION_LEVELS.includes(wonLevel) && !next.levels[wonLevel]) {
    next.levels[wonLevel] = at;
    gained.push({ kind: 'level', label: `Lv.${wonLevel}` });
  }
  return { state: next, gained, repeated };
}

/** 竜王戦の組優勝の予想が当たった。 */
export function recordPredictionHit(state) {
  return { ...state, predictionsHit: (state.predictionsHit ?? 0) + 1 };
}

/** 印の数(組んだ戦法・囲いの種類、指した手筋の種類、勝ったLvの数)。 */
export function collectionCount(state) {
  return Object.keys(state.formations).length + Object.keys(state.tesuji ?? {}).length + Object.keys(state.levels).length;
}

/**
 * 着せ替えを使えるようになる印の数。0は最初から使える。
 * 盤・駒とも、最初から2つずつ選べる。
 */
export const THEME_UNLOCKS = Object.freeze({
  board: Object.freeze({ wood_light2: 0, sunfish_light: 0, sunfish_warm: 3, sunfish_dark: 8, sunfish_resin: 15 }),
  piece: Object.freeze({ hitomoji_wood: 0, hitomoji: 0, hitomoji_gothic: 3, futamoji: 6, hitomoji_dark: 10, hitomoji_gothic_dark: 15 }),
});

/**
 * 着せ替えの解放の様子。remainingは解放まであと何個か(使えるなら0)。
 * 前から選んでいた着せ替え(grantedThemes)は、印の数にかかわらず使える。一覧にないものも使える扱いにする。
 * @param {ReturnType<typeof createCollection>} state
 * @param {'board' | 'piece'} kind
 * @param {string} id
 */
export function themeUnlock(state, kind, id) {
  const need = THEME_UNLOCKS[kind]?.[id];
  if (need === undefined || state.grantedThemes.includes(`${kind}:${id}`)) return { unlocked: true, need: need ?? 0, remaining: 0 };
  const remaining = Math.max(0, need - collectionCount(state));
  return { unlocked: remaining === 0, need, remaining };
}

/** 前から選んでいた着せ替えを、解放済みとして残す。 */
export function grantTheme(state, kind, id) {
  const key = `${kind}:${id}`;
  return state.grantedThemes.includes(key) ? state : { ...state, grantedThemes: [...state.grantedThemes, key] };
}

/**
 * この対局で新しく使えるようになった着せ替え。
 * @param {ReturnType<typeof createCollection>} before
 * @param {ReturnType<typeof createCollection>} after
 */
export function newlyUnlockedThemes(before, after) {
  const unlocked = [];
  for (const kind of /** @type {const} */ (['board', 'piece'])) {
    for (const id of Object.keys(THEME_UNLOCKS[kind])) {
      if (!themeUnlock(before, kind, id).unlocked && themeUnlock(after, kind, id).unlocked) unlocked.push({ kind, id });
    }
  }
  return unlocked;
}

/** 次に解放される着せ替えまでの残り。全部解放済みならnull。 */
export function nextThemeUnlock(state) {
  const count = collectionCount(state);
  const needs = Object.values(THEME_UNLOCKS).flatMap((table) => Object.values(table)).filter((need) => need > count);
  if (!needs.length) return null;
  const need = Math.min(...needs);
  return { need, remaining: need - count };
}

function count(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function loadCollection(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(COLLECTION_STORAGE_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return createCollection();
    const formations = {};
    for (const [label, entry] of Object.entries(parsed.formations ?? {})) {
      if (entry && count(entry.count)) formations[label] = { count: count(entry.count), firstAt: Number(entry.firstAt) || 0 };
    }
    const tesuji = {};
    for (const [id, entry] of Object.entries(parsed.tesuji ?? {})) {
      if (entry && count(entry.count)) tesuji[id] = { count: count(entry.count), firstAt: Number(entry.firstAt) || 0 };
    }
    // 今の表(2026-10-23の50段階)より前の保存は、勝ったLvを同じ強さの今のLvへ移す(重なったら早いほうの日付)。
    // 印がなければv1(2026-10-21まで)、ladder: 2ならv2(2026-10-22。15級から上は9つ上がる)。
    const migrate = parsed.ladder !== LADDER_VERSION;
    const moveLevel = parsed.ladder === LADDER_V2 ? ladderLevelIndexFromV2 : ladderLevelIndexFromOld;
    const levels = {};
    for (const [level, at] of Object.entries(parsed.levels ?? {})) {
      const to = migrate ? moveLevel(Number(level)) : Number(level);
      if (!COLLECTION_LEVELS.includes(to)) continue;
      const time = Number(at) || 0;
      levels[to] = levels[to] === undefined ? time : Math.min(levels[to], time);
    }
    const grantedThemes = Array.isArray(parsed.grantedThemes) ? parsed.grantedThemes.filter((key) => typeof key === 'string') : [];
    const state = {
      ladder: LADDER_VERSION,
      formations,
      tesuji,
      levels,
      godMoves: count(parsed.godMoves),
      predictionsHit: count(parsed.predictionsHit),
      grantedThemes,
    };
    if (migrate) {
      // Lvが重なって印が減っても、移す前に解放していた着せ替えは取り上げない。
      const before = Object.keys(formations).length + Object.keys(tesuji).length
        + Object.keys(parsed.levels ?? {}).filter((level) => COLLECTION_LEVELS.includes(Number(level))).length;
      for (const [kind, themes] of Object.entries(THEME_UNLOCKS)) {
        for (const [id, need] of Object.entries(themes)) {
          const key = `${kind}:${id}`;
          if (need > 0 && need <= before && !grantedThemes.includes(key)) grantedThemes.push(key);
        }
      }
    }
    return state;
  } catch {
    return createCollection();
  }
}

export function saveCollection(storage, state) {
  try {
    storage?.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
