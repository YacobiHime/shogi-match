import { describe, expect, it } from 'vitest';
import { CELEBRATION_SOUNDS } from './celebration-sound.mjs';
import { UI_GAIN_MAX, UI_MAX_MS, UI_SOUNDS, discipleResultSound, growTier, uiSoundPlan } from './ui-sound.mjs';

const endOf = (plan) => Math.max(...plan.tones.map((tone) => tone.at + tone.ms));

describe('操作と育成の音(docs/design/sound-design.mdの3章)', () => {
  it('どの音も短く(0.6秒以内)、小さい(お祝いの音より短い)', () => {
    const shortestCelebration = Math.min(...['win', 'good', 'title', 'legend'].map((tier) => endOf(CELEBRATION_SOUNDS[tier])));
    for (const plan of Object.values(UI_SOUNDS)) {
      expect(endOf(plan)).toBeLessThanOrEqual(UI_MAX_MS);
      for (const tone of plan.tones) expect(tone.gain).toBeLessThanOrEqual(UI_GAIN_MAX);
    }
    for (const name of ['select', 'unselect', 'open', 'close', 'decide']) expect(endOf(UI_SOUNDS[name])).toBeLessThan(shortestCelebration);
  });
  it('立ち上がりは0ミリ秒から', () => {
    for (const plan of Object.values(UI_SOUNDS)) expect(Math.min(...plan.tones.map((tone) => tone.at))).toBe(0);
  });
  it('開くは上がり、閉じるは下がって小さい', () => {
    const [o1, o2] = UI_SOUNDS.open.tones;
    const [c1, c2] = UI_SOUNDS.close.tones;
    expect(o2.freq).toBeGreaterThan(o1.freq);
    expect(c2.freq).toBeLessThan(c1.freq);
    expect(c1.gain).toBeLessThan(o1.gain);
  });
  it('伸びが大きいほど音が多い', () => {
    expect(UI_SOUNDS.grow2.tones.length).toBeGreaterThan(UI_SOUNDS.grow1.tones.length);
    expect(UI_SOUNDS.grow3.tones.length).toBeGreaterThan(UI_SOUNDS.grow2.tones.length);
    expect(growTier({ reading: 6 })).toBe('grow1');
    expect(growTier({ reading: 8, plan: 6 })).toBe('grow2');
    expect(growTier({ reading: 20, steady: 4 })).toBe('grow3');
    expect(growTier({})).toBeNull();
    expect(growTier(null)).toBeNull();
  });
  it('知らない名前は鳴らさない', () => {
    expect(uiSoundPlan('fanfare')).toBeNull();
  });
});

describe('師匠の1年の行動の結果の音', () => {
  it('スキルと壁を越えたは節目のお祝い、カード・お守りはお知らせ', () => {
    expect(discipleResultSound({ kind: 'train', gains: { reading: 10 }, newSkills: ['x'] })).toEqual({ kind: 'celebration', name: 'good' });
    expect(discipleResultSound({ kind: 'reikai', wins: 2, losses: 0, overcome: true })).toEqual({ kind: 'celebration', name: 'good' });
    expect(discipleResultSound({ kind: 'train', gains: { reading: 10 }, newCards: ['y'] })).toEqual({ kind: 'celebration', name: 'notice' });
  });
  it('例会の全勝はきらり、勝ち越しでなくても1勝は小さな伸び、全敗は鳴らさない(D:7-1)', () => {
    expect(discipleResultSound({ kind: 'reikai', wins: 3, losses: 0 })).toEqual({ kind: 'celebration', name: 'win' });
    expect(discipleResultSound({ kind: 'reikai', wins: 1, losses: 2 })).toEqual({ kind: 'ui', name: 'grow1' });
    expect(discipleResultSound({ kind: 'exam', wins: 0, losses: 3 })).toBeNull();
  });
  it('稽古は伸びた分、休むは休む音、身が入らないは小さな音', () => {
    expect(discipleResultSound({ kind: 'train', gains: { reading: 25 } })).toEqual({ kind: 'ui', name: 'grow3' });
    expect(discipleResultSound({ kind: 'rest', text: '' })).toEqual({ kind: 'ui', name: 'rest' });
    expect(discipleResultSound({ kind: 'train', failed: true, gains: {} })).toEqual({ kind: 'ui', name: 'miss' });
    expect(discipleResultSound({ kind: 'none' })).toBeNull();
    expect(discipleResultSound(null)).toBeNull();
  });
});
