import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAY_TRAITS } from './play-traits.mjs';

const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('大会と棋士の1年の持ち味(案E)', () => {
  it('札の1行に入る長さで、どれも違う言葉にする', () => {
    const traits = Object.values(PLAY_TRAITS);
    for (const trait of traits) {
      expect(trait.length, trait).toBeLessThanOrEqual(16);
      expect(trait, trait).not.toMatch(/[。！]$/);
    }
    expect(new Set(traits).size).toBe(traits.length);
  });

  it('入口の札と、選んだ先の題字で同じ言葉を使う', () => {
    const home = source('screens/match/ShogiMatchGame.vue');
    const select = source('screens/events/ShogiTournament.vue');
    for (const key of ['ryuo', 'meijin', 'today']) {
      expect(home, key).toContain(`<PlayNote :trait="PLAY_TRAITS.${key}"`);
      expect(select, key).toContain(`<PlayNote :trait="PLAY_TRAITS.${key}"`);
    }
    expect(select).toMatch(/shogi-tournament__logo-no">[^<]*\{\{ PLAY_TRAITS\.ryuo \}\}/);
    expect(source('screens/events/ShogiMeijin.vue')).toMatch(/shogi-tournament__logo-no">[^<]*\{\{ PLAY_TRAITS\.meijin \}\}/);
    expect(source('core/pro-year/pro-year.mjs')).toContain("entrySub: PLAY_TRAITS['pro-year']");
  });
});
