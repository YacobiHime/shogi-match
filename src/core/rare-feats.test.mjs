import { describe, expect, it } from 'vitest';
import {
  addRareFeats,
  detectRareFeats,
  loadRareFeats,
  RARE_FEATS,
  RARE_FEATS_KEY,
  rareFeatCards,
  rareFeatCount,
  rareFeatLines,
  saveRareFeats,
} from './rare-feats.mjs';

const memoryStorage = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)) };
};

const mateOf = (initialSfen, moves, extra = {}) => detectRareFeats({
  moves, initialSfen, playerColor: 'black', winner: 'player', reason: 'checkmate', ...extra,
});

describe('detectRareFeats', () => {
  it('盤の真ん中(5五)で詰ませたら都詰め', () => {
    expect(mateOf('9/2B6/4S3p/9/4k4/9/4P4/9/K8 b G 1', ['G*5f'])).toEqual(['miyako']);
  });

  it('入玉と大駒4枚は、終局の盤と持ち駒で決める', () => {
    expect(mateOf('K8/2B6/4S3p/9/4k4/9/4P4/9/9 b 2RBG 1', ['G*5f'])).toEqual(['miyako', 'entering-king', 'four-majors']);
  });

  it('両王手と、成らずの桂で詰ませた', () => {
    expect(mateOf('3lkl3/3p1p3/9/9/4N4/9/9/9/K3R4 b - 1', ['5e4c'])).toEqual(['double-check', 'funari', 'knight-mate']);
  });

  it('動かした駒が王手をかけていなければ空き王手', () => {
    expect(mateOf('3lkl3/3p1p3/9/9/4G4/9/9/9/K3R4 b - 1', ['5e4e'])).toEqual(['discovered']);
  });

  it('盤の上の歩を突いて詰ませたら突き歩詰め(成っても歩の手)', () => {
    expect(mateOf('3lkl3/3p1p3/4P4/9/9/9/9/9/K3L4 b - 1', ['5c5b+'])).toEqual(['pawn-mate']);
  });

  it('相手の駒を玉のほか全部取って勝ったら全駒', () => {
    expect(mateOf('4k4/4p4/4G4/9/9/9/9/9/K3L4 b - 1', ['5c5b'])).toEqual(['zengoma']);
  });

  it('完封と電光石火は、はじめの局面から指した対局だけ', () => {
    const sfen = '3lkl3/3p1p3/4P3p/8P/9/9/9/9/K3L4 w - 1';
    // 相手が歩を取ったので完封ではない。
    expect(mateOf(sfen, ['1c1d', '5c5b+'], { fromStart: true })).toEqual(['pawn-mate', 'lightning']);
    expect(mateOf(sfen, ['1c1d', '5c5b+'])).toEqual(['pawn-mate']);
    const quiet = '3lkl3/3p1p3/4P3p/9/9/9/9/9/K3L4 w - 1';
    expect(mateOf(quiet, ['1c1d', '5c5b+'], { fromStart: true })).toEqual(['pawn-mate', 'shutout', 'lightning']);
  });

  it('負けた対局と、投了の勝ちの詰みの札は数えない', () => {
    expect(mateOf('9/2B6/4S3p/9/4k4/9/4P4/9/K8 b G 1', ['G*5f'], { winner: 'opponent' })).toEqual([]);
    expect(mateOf('9/2B6/4S3p/9/4k4/9/4P4/9/K8 b G 1', ['5g5f'], { reason: 'resignation' })).toEqual([]);
  });

  it('千日手と、連続王手の千日手の勝ち', () => {
    expect(detectRareFeats({ moves: [], playerColor: 'black', winner: null, reason: 'repetition' })).toEqual(['sennichite']);
    expect(detectRareFeats({ moves: [], playerColor: 'white', winner: 'player', reason: 'perpetual-check' })).toEqual(['perpetual-win']);
    expect(detectRareFeats({ moves: [], playerColor: 'white', winner: 'opponent', reason: 'perpetual-check' })).toEqual([]);
  });

  it('読めない棋譜は空', () => {
    expect(mateOf('9/2B6/4S3p/9/4k4/9/4P4/9/K8 b G 1', ['9a9b'])).toEqual([]);
  });

  it('後手のプレイヤーも、自分の側から見る', () => {
    // 先手の局面を180度回した形。後手の金打ちで先手の玉を5五で詰ませる。
    expect(detectRareFeats({
      moves: ['G*5d'], initialSfen: '8k/9/4p4/9/4K4/9/P3s4/6b2/9 w g 1', playerColor: 'white', winner: 'player', reason: 'checkmate',
    })).toEqual(['miyako']);
  });
});

describe('記録', () => {
  it('初めての札だけfreshに入り、回数を数える', () => {
    const first = addRareFeats({ feats: {} }, ['miyako', 'knight-mate', 'unknown'], 100);
    expect(first.fresh).toEqual(['miyako', 'knight-mate']);
    const second = addRareFeats(first.state, ['miyako'], 200);
    expect(second.fresh).toEqual([]);
    expect(second.state.feats.miyako).toEqual({ count: 2, firstAt: 100 });
    expect(rareFeatCount(second.state)).toBe(2);
  });

  it('結果の窓の行とノートのカード', () => {
    expect(rareFeatLines(['miyako'], ['miyako'])).toEqual([
      { id: 'miyako', label: '都詰め', note: '盤の真ん中、5五で詰ませた', stars: 3, fresh: true },
    ]);
    const cards = rareFeatCards({ feats: { miyako: { count: 1, firstAt: 50 } } }, { seenAt: 10 });
    expect(cards).toHaveLength(RARE_FEATS.length);
    expect(cards[0]).toMatchObject({ id: 'miyako', got: true, isNew: true, text: '盤の真ん中、5五で詰ませた' });
    expect(cards[1]).toMatchObject({ id: 'zengoma', got: false, text: '相手の駒を玉のほか全部取って勝つ' });
  });

  it('保存して読み直す。壊れた保存と知らない札は捨てる', () => {
    const storage = memoryStorage();
    saveRareFeats(storage, { feats: { miyako: { count: 2, firstAt: 5 } } });
    expect(loadRareFeats(storage)).toEqual({ feats: { miyako: { count: 2, firstAt: 5 } } });
    storage.setItem(RARE_FEATS_KEY, JSON.stringify({ feats: { nope: { count: 1 }, miyako: { count: 0 } } }));
    expect(loadRareFeats(storage)).toEqual({ feats: {} });
    storage.setItem(RARE_FEATS_KEY, '{');
    expect(loadRareFeats(storage)).toEqual({ feats: {} });
  });
});
