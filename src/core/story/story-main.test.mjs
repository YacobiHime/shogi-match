import { describe, expect, it } from 'vitest';
import { MAIN_EPISODES, STORY_PROGRESS_KEY, loadMainProgress, mainEpisodeLabel, newMainEpisode } from './story-main.mjs';
import { STORY_EPISODES, emptyStoryProgress, markStoryOpened, markStoryRead, saveStoryProgress, storyCards } from './story-mode.mjs';
import { hasLibraryScene } from './novel-library.mjs';

/** 台本が入ったあとの並び(いまのメインはすべて準備中なので、形だけ作る)。 @type {any[]} */
const episodes = [
  { id: 'main:1', tab: 'main', no: 1, title: 'プロローグ', cast: [], background: 'classroom', scene: 'a' },
  { id: 'main:2', tab: 'main', no: 2, title: '二つ目', cast: [], background: 'classroom', scene: 'b' },
  { id: 'main:3', tab: 'main', no: 3, title: '', cast: [], background: 'classroom', status: 'soon' },
];
const memory = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};

describe('物語のメインの話の並び(docs/design/home-roadmap-design.mdの9-22の3)', () => {
  it('物語の画面のメインのタブは、この並びをそのまま使う', () => {
    expect(STORY_EPISODES.filter((episode) => episode.tab === 'main')).toEqual([...MAIN_EPISODES]);
    expect(storyCards(emptyStoryProgress(), 'main').map((card) => card.label)).toEqual(MAIN_EPISODES.map(mainEpisodeLabel));
  });

  it('公開した話には、台本のファイルがある(ホームは台本を読まずにお知らせを出すため)', () => {
    for (const episode of MAIN_EPISODES) {
      if (episode.status === 'soon') continue;
      expect(episode.scene, episode.id).toBeTruthy();
      expect(hasLibraryScene(episode.scene), episode.id).toBe(true);
    }
  });

  it('新しい話は、読めるのにまだ開いていない話のいちばん前。開くと消え、前の話を読むと次の話が出る', () => {
    let progress = emptyStoryProgress();
    expect(newMainEpisode(progress, episodes)?.id).toBe('main:1');
    progress = markStoryOpened(progress, 'main:1', 1);
    expect(newMainEpisode(progress, episodes)).toBeNull();
    progress = markStoryRead(progress, 'main:1', 2);
    expect(newMainEpisode(progress, episodes)?.id).toBe('main:2');
    progress = markStoryRead(progress, 'main:2', 3);
    // 三つ目は準備中なので出さない。
    expect(newMainEpisode(progress, episodes)).toBeNull();
    expect(newMainEpisode(null, episodes)?.id).toBe('main:1');
  });

  it('保存から読んだ印と開いた印を読む。壊れた保存は空', () => {
    const storage = memory();
    expect(loadMainProgress(storage)).toEqual({ read: {}, opened: {} });
    saveStoryProgress(storage, markStoryRead(markStoryOpened(emptyStoryProgress(), 'main:1', 5), 'main:1', 6));
    expect(loadMainProgress(storage)).toEqual({ read: { 'main:1': 6 }, opened: { 'main:1': 5 } });
    storage.setItem(STORY_PROGRESS_KEY, '{broken');
    expect(loadMainProgress(storage)).toEqual({ read: {}, opened: {} });
    storage.setItem(STORY_PROGRESS_KEY, JSON.stringify({ version: 1, read: 3, opened: null }));
    expect(loadMainProgress(storage)).toEqual({ read: {}, opened: {} });
    expect(loadMainProgress(null)).toEqual({ read: {}, opened: {} });
  });
});
