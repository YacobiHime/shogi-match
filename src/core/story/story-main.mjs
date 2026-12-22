// 物語のメイン(本編)の話の並びと、読める話の決め方。画面に依存しない。メインの話を足す・公開するときは、MAIN_EPISODESを直す
// (docs/design/story-mode-design.mdの5章、台本はdocs/guide/novel-authoring-guide.md)。
// ホームのお知らせ(docs/design/home-roadmap-design.mdの9-22の3)が最初に読むJSから使うので、台本(novel-library.mjs)と
// サブの一覧(story-mode.mjs)は読み込まない。

export const STORY_PROGRESS_KEY = 'yacobihime:shogi-match:story:v1';

/** @typedef {{ id: string, tab: 'main', no: number, title: string, cast: readonly string[], background: string, scene?: string, status?: 'soon' }} MainEpisode */

/**
 * メインの話(並びは画面の並び)。noは第○話。まだ書いていない話はstatus: 'soon'。
 * 台本(src/story/scenes/<scene>.md)ができたら、scene: '<台本のid>'を書き、status: 'soon'を消すと読める
 * (第一話はいつでも、第二話からは前の話を読むと開く。docs/design/novel-scene-design.mdの12-6)。
 * @type {readonly MainEpisode[]}
 */
export const MAIN_EPISODES = Object.freeze([
  Object.freeze({ id: 'main:1', tab: 'main', no: 1, title: 'プロローグ', cast: Object.freeze(['momoka']), background: 'classroom', status: 'soon' }),
  Object.freeze({ id: 'main:2', tab: 'main', no: 2, title: '', cast: Object.freeze(['momoka']), background: 'classroom', status: 'soon' }),
]);

const KANJI_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 1〜99を漢数字に(第一話・第十二話)。 */
export function kanjiNumber(value) {
  const n = Math.max(1, Math.min(99, Math.round(Number(value) || 1)));
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${tens ? `${tens > 1 ? KANJI_DIGITS[tens] : ''}十` : ''}${KANJI_DIGITS[ones]}`;
}
/** メインの話の帯の言葉(「第一話」)。 @param {{ no?: number }} episode */
export const mainEpisodeLabel = (episode) => `第${kanjiNumber(episode.no ?? 1)}話`;

/**
 * メインの話が開いているか(第一話はいつでも、第二話からは前の話を読んだら)。
 * @param {any} episode
 * @param {{ read?: Record<string, number> } | null | undefined} progress
 * @param {readonly any[]} [episodes]
 */
export function mainEpisodeOpen(episode, progress, episodes = MAIN_EPISODES) {
  const mains = episodes.filter((entry) => entry.tab === 'main');
  const at = mains.indexOf(episode);
  if (at <= 0) return at === 0;
  return Boolean(progress?.read?.[mains[at - 1].id]);
}

/**
 * ホームのお知らせに出す新しい話。読めるのにまだ開いていないメインの話のいちばん前で、物語の画面のNEWと同じ決め方。なければnull。
 * @param {{ read?: Record<string, number>, opened?: Record<string, number> } | null | undefined} progress
 * @param {readonly MainEpisode[]} [episodes]
 * @returns {MainEpisode | null}
 */
export function newMainEpisode(progress, episodes = MAIN_EPISODES) {
  return episodes.find((episode) => episode.scene && episode.status !== 'soon' && mainEpisodeOpen(episode, progress, episodes)
    && !progress?.read?.[episode.id] && !progress?.opened?.[episode.id]) ?? null;
}

/**
 * 保存した進み具合から、メインの話の読んだ印と開いた印だけを読む(壊れていたら空)。
 * @param {Pick<Storage, 'getItem'> | null | undefined} storage
 * @returns {{ read: Record<string, number>, opened: Record<string, number> }}
 */
export function loadMainProgress(storage) {
  try {
    const value = JSON.parse(storage?.getItem(STORY_PROGRESS_KEY) ?? 'null');
    const stamps = (entry) => (value?.version === 1 && entry && typeof entry === 'object' ? entry : {});
    return { read: stamps(value?.read), opened: stamps(value?.opened) };
  } catch {
    return { read: {}, opened: {} };
  }
}
