// 台本のファイルをまとめて読み、場面のidから引ける表にする(団体戦のteam-scenes.mjsと、棋士の1年のpro-year-scenes.mjsが使う)。
// 台本のフォルダは遊びごとに分ける(src/story/scenes/team/・pro-year/)。1つの画面を開いただけで、ほかの遊びの台本まで読まないため。
// まちがいのある台本はnovel-library.test.mjsとnpm run novel:checkが止める。

import { parseNovelScript } from './novel-script.mjs';

/** ファイルの道から、場面のid(拡張子なしの名前)を取り出す。 */
export const sceneIdOfPath = (path) => String(path).replace(/^.*\//, '').replace(/\.md$/, '');

/**
 * @param {Record<string, string>} files ファイルの道 → 中身(import.meta.globの結果)
 * @returns {Readonly<Record<string, any>>} 場面のid → 場面
 */
export function scenesFromFiles(files) {
  return Object.freeze(Object.fromEntries(Object.entries(files).map(([path, text]) => [sceneIdOfPath(path), Object.freeze(parseNovelScript(text).scene)])));
}
