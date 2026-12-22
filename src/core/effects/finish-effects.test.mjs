import { describe, expect, it } from 'vitest';
import {
  announceUnlocks,
  chooseEffect,
  emptyFinishEffects,
  FINISH_EFFECT_KEY,
  FINISH_EFFECT_MS,
  FINISH_EFFECTS,
  finishEffectCards,
  finishEffectSound,
  finishEffectTier,
  loadFinishEffects,
  recordMateWin,
  saveFinishEffects,
  selectedEffect,
  unlockedEffects,
} from './finish-effects.mjs';

const memoryStorage = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)) };
};

describe('解放', () => {
  it('はじめは「いつもの」だけ', () => {
    expect([...unlockedEffects(emptyFinishEffects())]).toEqual(['plain']);
  });

  it('詰ませた回数・寄せの手数・珍しい出来事・大会の判子で解放する', () => {
    let state = emptyFinishEffects();
    state = recordMateWin(state, 3);
    state = recordMateWin(state, 1);
    expect(unlockedEffects(state).has('sumi')).toBe(false);
    state = recordMateWin(state, 9);
    expect(state).toMatchObject({ mates: 3, bestMate: 9 });
    const ids = unlockedEffects(state, { feats: 1, goalMarks: ['meijin-C1', 'ryuo-title'] });
    expect([...ids].sort()).toEqual(['kaminari', 'kin', 'momiji', 'plain', 'sakura', 'sumi']);
    expect(unlockedEffects(emptyFinishEffects(), { goalMarks: ['ryuo-g5'] }).has('momiji')).toBe(true);
    expect(unlockedEffects(emptyFinishEffects(), { goalMarks: ['meijin-title'] }).has('kin')).toBe(true);
  });

  it('使えない演出は選べず、選んだ演出が使えなくなったら「いつもの」で流す', () => {
    const state = emptyFinishEffects();
    expect(chooseEffect(state, 'sakura')).toBe(state);
    const chosen = chooseEffect(state, 'sakura', { feats: 2 });
    expect(chosen.selected).toBe('sakura');
    expect(selectedEffect(chosen, { feats: 2 })).toBe('sakura');
    expect(selectedEffect(chosen, { feats: 0 })).toBe('plain');
  });

  it('解放の知らせは1回だけ', () => {
    const first = announceUnlocks(emptyFinishEffects(), { feats: 1, goalMarks: ['ryuo-title'] });
    expect(first.fresh).toEqual(['sakura', 'kin']);
    expect(announceUnlocks(first.state, { feats: 1, goalMarks: ['ryuo-title'] }).fresh).toEqual([]);
  });

  it('ノートの札は目録の順で、まだの墨の一筆には残りの回数', () => {
    const cards = finishEffectCards(recordMateWin(emptyFinishEffects(), 1));
    expect(cards.map(({ id }) => id)).toEqual(FINISH_EFFECTS.map(({ id }) => id));
    expect(cards[0]).toMatchObject({ id: 'plain', unlocked: true, selected: true });
    expect(cards[1]).toMatchObject({ id: 'sumi', unlocked: false, progress: 'あと2回' });
  });
});

describe('重さと音', () => {
  it('寄せの手数・神の一手・格上・大一番で重さを上げ、どの長さも1.5秒以内', () => {
    expect(finishEffectTier({ plies: 1 })).toBe('normal');
    expect(finishEffectTier({ plies: 5 })).toBe('big');
    expect(finishEffectTier({ plies: 1, bigStage: true })).toBe('big');
    expect(finishEffectTier({ plies: 9 })).toBe('grand');
    expect(finishEffectTier({ plies: 1, godMove: true })).toBe('grand');
    expect(finishEffectTier({ plies: 1, upset: true })).toBe('grand');
    for (const ms of Object.values(FINISH_EFFECT_MS)) expect(ms).toBeLessThanOrEqual(1500);
  });

  it('音は0.6秒以内に鳴り終わり、大きすぎない。「いつもの」は鳴らさない', () => {
    expect(finishEffectSound('plain')).toBeNull();
    for (const { id } of FINISH_EFFECTS.filter(({ id }) => id !== 'plain')) {
      for (const tier of ['normal', 'grand']) {
        const plan = finishEffectSound(id, tier);
        const parts = [...(plan?.tones ?? []), ...(plan?.noise ?? [])];
        expect(parts.length).toBeGreaterThan(0);
        for (const part of parts) {
          expect(part.at + part.ms).toBeLessThanOrEqual(600);
          expect(part.gain).toBeLessThanOrEqual(0.12);
        }
      }
    }
  });
});

describe('保存', () => {
  it('保存して読み直す。知らない演出と壊れた保存は捨てる', () => {
    const storage = memoryStorage();
    saveFinishEffects(storage, { selected: 'sumi', mates: 4, bestMate: 7, known: ['plain', 'sumi'] });
    expect(loadFinishEffects(storage)).toEqual({ selected: 'sumi', mates: 4, bestMate: 7, known: ['plain', 'sumi'] });
    storage.setItem(FINISH_EFFECT_KEY, JSON.stringify({ selected: 'nope', mates: -1, known: ['x'] }));
    expect(loadFinishEffects(storage)).toEqual({ selected: 'plain', mates: 0, bestMate: 0, known: ['plain'] });
    storage.setItem(FINISH_EFFECT_KEY, '[');
    expect(loadFinishEffects(storage)).toEqual(emptyFinishEffects());
  });
});

describe('詰将棋選手権の優勝で雷(docs/design/jantama-reference-design.mdの21-7)', () => {
  it('一般戦以上の優勝が1回あれば、寄せの手数が足りなくても雷が使える', () => {
    const state = emptyFinishEffects();
    expect(unlockedEffects(state, {}).has('kaminari')).toBe(false);
    expect(unlockedEffects(state, { tsumeWins: 1 }).has('kaminari')).toBe(true);
  });
});
