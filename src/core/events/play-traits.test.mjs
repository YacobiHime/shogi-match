import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAY_TRAITS } from './play-traits.mjs';

const root = new URL('../../', import.meta.url);
const source = (path) => readFileSync(new URL(path, root), 'utf8');

describe('遊びの札の持ち味の1行(docs/design/home-roadmap-design.mdの10-9)', () => {
  const traits = Object.entries(PLAY_TRAITS);

  it('13字までの1文で、どれも違う言葉にする(師匠の1年だけは2つ言う)', () => {
    for (const [key, trait] of traits) {
      if (key !== 'disciple') {
        expect(trait.length, trait).toBeLessThanOrEqual(13);
        expect(trait, trait).not.toContain('。');
      }
      expect(trait, trait).not.toMatch(/[。！]$/);
    }
    expect(new Set(traits.map(([, trait]) => trait)).size).toBe(traits.length);
  });

  it('仕組みの言葉と、約束できない・急かす言葉を使わない', () => {
    for (const [, trait] of traits) expect(trait, trait).not.toMatch(/リーグ|勝ち抜き|トーナメント|2対2|クラス|試験|強くな|必ず|今だけ/);
  });

  it('隣に並ぶ札は、同じ結びをくり返さない', () => {
    const rows = [['ryuo', 'meijin', 'today'], ['today', 'weekly', 'pair'], ['team', 'tsume'], ['team', 'pair', 'weekly', 'tsume'], ['kenshukai', 'shoreikai', 'pro-year', 'disciple'], ['story', 'match']];
    for (const row of rows) {
      row.slice(1).forEach((key, index) => expect(PLAY_TRAITS[key].slice(-3), `${row[index]}と${key}`).not.toBe(PLAY_TRAITS[row[index]].slice(-3)));
    }
  });

  it('入口の札は、どこでも同じ言葉を1か所から読む', () => {
    const home = source('screens/match/ShogiMatchGame.vue');
    const select = source('screens/events/ShogiTournament.vue');
    const near = source('composables/match/useNearPlays.ts');
    for (const key of ['ryuo', 'meijin', 'today', 'pair', 'weekly', 'team', 'tsume']) {
      expect(home, key).toContain(`<PlayNote :trait="PLAY_TRAITS.${key}"`);
      expect(select, key).toContain(`<PlayNote :trait="PLAY_TRAITS.${key}"`);
      expect(near, key).toContain(`trait: PLAY_TRAITS.${key} }`);
    }
    for (const key of ['story', 'match']) {
      expect(home, key).toContain(`<PlayNote :trait="PLAY_TRAITS.${key}"`);
      expect(near, key).toContain(`trait: PLAY_TRAITS.${key} }`);
    }
    const road = source('core/pro-year/pro-road.mjs');
    for (const key of ['.kenshukai', '.shoreikai', "['pro-year']", '.disciple']) expect(road, key).toContain(`lead: PLAY_TRAITS${key}`);
  });

  it('選んだ先の題字も同じ言葉にし、ほかの場所に同じ文を書かない', () => {
    for (const [key, file] of [['ryuo', 'ShogiTournament'], ['meijin', 'ShogiMeijin'], ['shoreikai', 'ShogiShoreikai'], ['kenshukai', 'ShogiKenshukai']]) {
      expect(source(`screens/events/${file}.vue`), key).toMatch(new RegExp(`shogi-tournament__logo-no">[^<]*\\{\\{ PLAY_TRAITS\\.${key} \\}\\}`));
    }
    expect(source('core/pro-year/pro-year.mjs')).toContain("entrySub: PLAY_TRAITS['pro-year']");
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((path) => /\.(vue|ts|mjs)$/.test(path) && !/play-traits/.test(path));
    for (const path of files) {
      const text = source(path);
      for (const [key, trait] of traits) expect(text.includes(trait), `${path}: ${key}`).toBe(false);
    }
  });
});
