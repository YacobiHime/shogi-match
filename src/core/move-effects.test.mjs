import { describe, expect, it } from 'vitest';
import { collectMoveEffects, effectKeys, moveEffectKeys, moveEffects, EFFECT_MAX_CARDS } from './move-effects.mjs';

const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
const kinds = (list) => list.map((effect) => effect.k);

describe('1手で起きたこと(52-3 K1)', () => {
  it('9七桂は香の通り道をふさぎ、3七桂はふさがない', () => {
    const edge = moveEffects('4k4/9/9/9/9/P8/9/9/LN2K4 b - 1', '8i9g');
    const block = edge.find((effect) => effect.k === 'block');
    expect(block?.text).toBe('香の通り道をふさいだ');
    expect(block?.squares).toEqual(['9i', '9g']);
    expect(kinds(edge)).toContain('edge');
    const center = moveEffects('4k4/9/9/9/9/6P2/9/9/4K2NL b - 1', '2i3g');
    expect(kinds(center)).not.toContain('block');
    expect(kinds(center)).not.toContain('edge');
    expect(center.at(-1)?.text).toBe('桂を動かした');
  });

  it('後手の手は盤を回して同じに見て、印のマスはその局面の向きで持つ', () => {
    const effects = moveEffects('4k2nl/9/9/8p/9/9/9/9/4K4 w - 1', '2a1c');
    const block = effects.find((effect) => effect.k === 'block');
    expect(block?.text).toBe('香の通り道をふさいだ');
    expect(block?.squares).toEqual(['1a', '1c']);
    expect(moveEffectKeys('4k2nl/9/9/8p/9/9/9/9/4K4 w - 1', '2a1c')).toEqual(moveEffectKeys('4k4/9/9/9/9/P8/9/9/LN2K4 b - 1', '8i9g'));
  });

  it('角道を開ける・相手の駒に当てる・取られる', () => {
    expect(kinds(moveEffects(START, '7g7f'))).toContain('open');
    expect(moveEffects(START, '7g7f').find((effect) => effect.k === 'open')?.p).toBe('B');
    // 5五の銀は相手の歩に当たり、紐がない。
    const hang = moveEffects('4k4/9/9/4p4/9/4S4/9/9/4K4 b - 1', '5f5e');
    expect(hang.find((effect) => effect.k === 'exposed')?.text).toBe('動かした銀がただで取られる');
    // 桂の両取り。
    const fork = collectMoveEffects('4k4/9/2r1g4/9/9/9/9/9/3NK4 b N 1', 'N*6e');
    expect(kinds(fork ?? [])).toContain('fork');
    expect(kinds(fork ?? [])).toContain('drop');
  });

  it('玉のまわりの金銀が減ると守りの札、歩をぶつけると歩の札', () => {
    const guard = moveEffects('4k4/9/9/9/9/9/9/4G4/4K4 b - 1', '5h4g');
    expect(kinds(guard)).toContain('guardDown');
    const clash = moveEffects('4k4/9/9/9/4p4/4P4/9/9/4K4 b - 1', '5f5e');
    expect(kinds(clash)).toContain('capture');
    const push = moveEffects('4k4/9/9/4p4/9/4P4/9/9/4K4 b - 1', '5f5e');
    expect(kinds(push)).toContain('clash');
    // 飛車先の2五歩は位取りと呼ばず、5五歩は位取り。
    expect(kinds(moveEffects('4k4/9/9/9/9/7P1/9/9/4K4 b - 1', '2f2e'))).not.toContain('kurai');
    expect(kinds(moveEffects('4k4/9/9/9/9/4P4/9/9/4K4 b - 1', '5f5e'))).toContain('kurai');
  });

  it('「場所」と「駒」の札はいつも最後に並び、札は6枚まで', () => {
    for (const [sfen, usi] of [[START, '2g2f'], ['4k4/9/9/9/9/P8/9/9/LN2K4 b - 1', '8i9g'], [START, '8h2b+']]) {
      const list = moveEffects(sfen, usi);
      expect(list.length).toBeLessThanOrEqual(EFFECT_MAX_CARDS);
      const firstLast = list.findIndex((effect) => effect.fam === 'place' || effect.fam === 'piece');
      if (firstLast >= 0) expect(list.slice(firstLast).every((effect) => effect.fam === 'place' || effect.fam === 'piece')).toBe(true);
    }
  });

  it('印は広いものから狭いものへ', () => {
    expect(effectKeys({ k: 'block', fam: 'line', p: 'L', text: '', squares: [] })).toEqual(['block', 'block:L']);
    expect(effectKeys({ k: 'check', fam: 'hit', text: '', squares: [] })).toEqual(['check']);
  });

  it('自分の駒でない手や読めない手は空', () => {
    expect(moveEffects(START, '5c5d')).toEqual([]);
    expect(moveEffects(START, 'xx')).toEqual([]);
  });
});
