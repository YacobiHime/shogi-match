import { describe, expect, it } from 'vitest';
import { CELEBRATION_GAIN_MAX, CELEBRATION_MAX_MS, CELEBRATION_SOUNDS, celebrationPlan, finishStampTier, resultPageTier } from './celebration-sound.mjs';
import { SFX } from '../story/novel-sound.mjs';

const endOf = (plan) => Math.max(...plan.tones.map((tone) => tone.at + tone.ms));

describe('お祝いの音(docs/design/pro-year-design.mdの40章)', () => {
  it('1局の勝ちの音は、師匠の1年の昇級の「きらり」そのもの', () => {
    expect(CELEBRATION_SOUNDS.win.tones).toEqual(SFX.chime.tones);
  });
  it('どの音もきらりの高い音を含み、立ち上がりは0ミリ秒から', () => {
    for (const tier of ['win', 'good', 'title', 'legend']) {
      const plan = celebrationPlan(tier);
      expect(plan.tones.some((tone) => tone.freq === 2640)).toBe(true);
      expect(Math.min(...plan.tones.map((tone) => tone.at))).toBe(0);
    }
  });
  it('重い出来事ほど長く、音の数も多い(G:3-1)。1.5秒以内に鳴り終える(G:3-2)', () => {
    const order = ['win', 'good', 'title', 'legend'].map((tier) => celebrationPlan(tier));
    for (let i = 1; i < order.length; i += 1) {
      expect(endOf(order[i])).toBeGreaterThanOrEqual(endOf(order[i - 1]));
      expect(order[i].tones.length).toBeGreaterThan(order[i - 1].tones.length);
    }
    for (const plan of Object.values(CELEBRATION_SOUNDS)) expect(endOf(plan)).toBeLessThanOrEqual(CELEBRATION_MAX_MS);
  });
  it('1つの音の大きさは上限を超えない', () => {
    for (const plan of Object.values(CELEBRATION_SOUNDS)) {
      for (const tone of plan.tones) expect(tone.gain).toBeLessThanOrEqual(CELEBRATION_GAIN_MAX);
    }
  });
  it('知らない名前は鳴らさない', () => {
    expect(celebrationPlan('fanfare')).toBeNull();
    expect(celebrationPlan('')).toBeNull();
  });
});

describe('棋士の1年の結果の札の音の段', () => {
  it('永世・全冠はいちばん重く、タイトルの獲得・防衛はその次', () => {
    expect(resultPageTier({ kind: 'eternal', tone: 'gold', stamp: 'title' })).toBe('legend');
    expect(resultPageTier({ kind: 'crowns', tone: 'gold', stamp: 'title' })).toBe('legend');
    expect(resultPageTier({ kind: 'title', tone: 'gold', stamp: 'title' })).toBe('title');
  });
  it('挑戦者・昇段・優勝・目標は節目、1局の勝ちは勝ち、防衛戦の相手が決まったはお知らせ', () => {
    for (const kind of ['challenge', 'dan', 'promote', 'cup', 'career']) expect(resultPageTier({ kind, tone: 'good', stamp: 'title' })).toBe('good');
    expect(resultPageTier({ kind: 'goal', tone: 'good', stamp: 'nameplate' })).toBe('good');
    expect(resultPageTier({ kind: 'game', tone: 'good', stamp: 'win' })).toBe('win');
    expect(resultPageTier({ kind: 'challenger', tone: 'plain', stamp: 'nameplate' })).toBe('notice');
  });
  it('負け・失冠・届かずは鳴らさない(D:7-1)', () => {
    expect(resultPageTier({ kind: 'game', tone: 'calm', stamp: 'loss' })).toBeNull();
    expect(resultPageTier({ kind: 'title', tone: 'calm', stamp: '' })).toBeNull();
    expect(resultPageTier(null)).toBeNull();
  });
});

describe('対局の終局の判子の音の段', () => {
  it('紙吹雪の節目はタイトル、大きな判子は節目、ほかの勝ちは勝ち', () => {
    expect(finishStampTier({ size: 'big', confetti: true })).toBe('title');
    expect(finishStampTier({ size: 'big', confetti: false })).toBe('good');
    expect(finishStampTier({ size: 'mid' })).toBe('win');
    expect(finishStampTier(null)).toBeNull();
  });
});
