// 団体戦のノベルの場面(docs/design/team-battle-design.mdの6章)。本文はsrc/story/scenes/team/<id>.md(書き方はdocs/guide/novel-authoring-guide.md)。
// どの場面をいつ見せるか・人物・立ち絵はteam-story.mjs。あちらは対局画面も使うので、台本はここに分けて、団体戦か物語を開いたときに読む。

import { NOVEL_PEOPLE, sceneText } from './team-story.mjs';
import { scenesFromFiles } from '../../story/scene-files.mjs';

/** 場面のid → 場面。{name}はプレイヤーの名前(地の文)、{you}は百花の呼び方。 */
export const TEAM_SCENES = scenesFromFiles(import.meta.glob('../../../story/scenes/team/*.md', { query: '?raw', import: 'default', eager: true }));

/**
 * 場面を、画面に出す形にする(名前を差し込み、話す人の名前の札を付ける)。
 * @param {string} id
 * @param {string} [playerName]
 */
export function teamScene(id, playerName = '', momokaCall = '') {
  const scene = TEAM_SCENES[id];
  if (!scene) return null;
  return {
    id: scene.id,
    title: scene.title,
    summary: scene.summary,
    background: scene.background,
    cast: [...scene.cast],
    // 演出の欄(act・emoteなど)もそのまま渡す。
    lines: scene.lines.map((entry) => ({
      ...entry,
      name: NOVEL_PEOPLE[/** @type {keyof typeof NOVEL_PEOPLE} */ (entry.who)]?.name ?? '',
      text: sceneText(entry.text, playerName, momokaCall),
    })),
  };
}
