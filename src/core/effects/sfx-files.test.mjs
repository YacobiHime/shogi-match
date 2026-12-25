import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SFX } from '../story/novel-sound.mjs';
import { wazaSample } from './move-waza.mjs';
import { SFX_FILES, SFX_WAITING, sfxNameOf, soundStart } from './sfx-files.mjs';
import { UI_SOUNDS } from './ui-sound.mjs';

const audio = (file) => fileURLToPath(new URL(`../../../public/audio/${file}`, import.meta.url));

describe('ファイルで鳴らす効果音(docs/design/sound-design.mdの9章)', () => {
  it('目録の音はすべてあり、使わない音を置いていない。全部で200KB以内', () => {
    const files = Object.values(SFX_FILES).map(({ file }) => file);
    for (const file of files) expect(existsSync(audio(file)), file).toBe(true);
    expect(readdirSync(audio('sfx')).map((name) => `sfx/${name}`).sort()).toEqual([...files].sort());
    expect(files.reduce((sum, file) => sum + statSync(audio(file)).size, 0)).toBeLessThan(200 * 1024);
  });
  it('作る道具で選ばれた案と、目録の名前が同じ', () => {
    const synth = readFileSync(fileURLToPath(new URL('../../../scripts/sfx-gen/synth.py', import.meta.url)), 'utf8');
    const picks = synth.slice(synth.indexOf('PICKS = {'), synth.indexOf('def main'));
    expect([...picks.matchAll(/"([\w-]+)": \(/g)].map(([, id]) => id).sort()).toEqual(Object.keys(SFX_FILES).sort());
  });
  it('音の表のsampleは目録にあり、読めないときの数字の音も残っている', () => {
    const plans = [...Object.values(UI_SOUNDS), ...Object.values(SFX)].filter((plan) => plan.sample);
    expect(plans.map((plan) => plan.sample).sort()).toEqual(['decide', 'miss', 'new-sensu', 'novel-chime', 'novel-impact']);
    for (const plan of plans) {
      expect(SFX_FILES[sfxNameOf(plan.sample)]).toBeTruthy();
      expect(plan.tones.length).toBeGreaterThan(0);
    }
  });
  it('まだ届いていない音は、代わりの音で鳴る。届いて目録へ移したら、待つ一覧から消す', () => {
    for (const [id, { file, until }] of Object.entries(SFX_WAITING)) {
      expect(SFX_FILES[id], id).toBeUndefined();
      expect(existsSync(audio(file)), file).toBe(false);
      expect(sfxNameOf(id)).toBe(until);
      expect(SFX_FILES[until]).toBeTruthy();
    }
    expect(sfxNameOf('decide')).toBe('decide');
    expect(sfxNameOf('nope')).toBe('nope');
    expect(sfxNameOf(undefined)).toBeUndefined();
  });
  it('技の音は段階ごと。相手の技は段階によらず同じで、自分の技より小さい', () => {
    for (const tier of ['normal', 'rare', 'legend']) {
      expect(SFX_FILES[wazaSample(tier, { mine: true })], tier).toBeTruthy();
      expect(wazaSample(tier, { mine: false })).toBe('waza-opp');
      expect(SFX_FILES['waza-opp'].gain).toBeLessThan(SFX_FILES[wazaSample(tier, { mine: true })].gain);
    }
  });
  it('頭の無音を飛ばして鳴らし始める', () => {
    const data = new Float32Array(4410);
    data.fill(0.5, 1000);
    expect(soundStart(data, 44100)).toBeCloseTo(1000 / 44100 - 0.001, 4);
    expect(soundStart(new Float32Array(4410), 44100)).toBe(0);
    expect(soundStart(new Float32Array(10).fill(1), 44100)).toBe(0);
  });
});
