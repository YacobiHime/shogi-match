import { describe, expect, it } from 'vitest';
import { KIFU_DEX_GAMES } from '../../data/kifu-dex-games.mjs';
import { SHARE_TEXT } from '../../data/share-card-lines.mjs';
import { emptyHighlights, highlightGame, highlightView } from './highlight-cards.mjs';
import { shareFileName, shareFromHighlight, shareFromMatch, sharePlates } from './share-card.mjs';

const moves = KIFU_DEX_GAMES[0].usi.split(' ').slice(0, 61);
const at = new Date(2026, 11, 26, 9).getTime();
const game = (extra = {}) => highlightGame({ at, opponent: '竹内誠', eventText: '第7期 竜王戦', color: 'black', moves, ...extra });
const name = { name: '逆転の一局', line: '一言' };
const flat = Array.from({ length: 20 }, (_, index) => [20 + index * 2, 50]);
const kept = (g, ply) => ({
  games: { [g.id]: g }, cover: '', seenAt: 0,
  cards: [
    { id: 'a', game: g.id, at, ply: 41, from: 0, pinned: false, reasons: [{ kind: 'survive', checks: 4 }] },
    { id: 'b', game: g.id, at, ply, from: 0, pinned: false, reasons: [{ kind: 'reversal' }] },
  ],
});

describe('人に見せる画像の中身', () => {
  it('名場面の札があれば、いちばん重い札の手を見せる。別の日に読み直しても同じ', () => {
    const g = game();
    const card = shareFromMatch({ game: { ...g, id: 'later' }, name, win: true, highlights: kept(g, 33), rates: flat });
    expect(card).toMatchObject({ title: '逆転の一局', line: '一言', ply: 33, move: moves[32], tag: '逆転の一手', vs: '竹内誠' });
    expect(card.moveText).toMatch(/^33手目 ▲/);
    expect(card.sub).toBe('第7期 竜王戦・2026/12/26');
  });
  it('札がなければ、自分がいちばん形勢をよくした手', () => {
    const rates = [...flat.slice(0, 8), [36, 90], ...flat.slice(9)];
    expect(shareFromMatch({ game: game(), name, win: true, highlights: emptyHighlights(), rates })).toMatchObject({ ply: 35, tag: SHARE_TEXT.turning });
  });
  it('何もなければ終局。負けた1局は、自分の最後の手で、詰まされた形は見せない', () => {
    const base = { name, highlights: emptyHighlights(), rates: flat };
    expect(shareFromMatch({ ...base, game: game(), win: true })).toMatchObject({ ply: 61, tag: SHARE_TEXT.finish });
    expect(shareFromMatch({ ...base, game: game({ color: 'white' }), win: false })).toMatchObject({ ply: 60, tag: SHARE_TEXT.lastOwn, color: 'white' });
    expect(shareFromMatch({ ...base, game: game(), win: null })).toMatchObject({ ply: 61, tag: '' });
  });
  it('ペア将棋は、相棒の手かもしれないので手をほめない', () => {
    const card = shareFromMatch({ name, highlights: emptyHighlights(), rates: [...flat.slice(0, 8), [36, 90]], game: game({ partner: 'hanane' }), win: true });
    expect(card).toMatchObject({ ply: 61, tag: '' });
    expect(card.sub).toContain('と二人で');
  });
  it('名場面の札からは、場面の題と「何が良かったか」', () => {
    const g = game({ name: 'comeback' });
    const state = kept(g, 33);
    const card = shareFromHighlight(highlightView(state, state.cards[1]));
    expect(card).toMatchObject({ title: '逆転の一手', ply: 33, tag: '' });
    expect(card.line).toBeTruthy();
    expect(card.sub).toBe('逆転の一局・第7期 竜王戦・2026/12/26');
  });
  it('自分の名前は、渡したときだけ入る。ファイルの名前には入れない', () => {
    const card = shareFromMatch({ game: game(), name, win: true, highlights: emptyHighlights(), rates: flat });
    expect(sharePlates(card)).toEqual({ top: '☖竹内誠', bottom: '☗先手' });
    expect(sharePlates(card, 'さくら').bottom).toBe('☗さくら');
    expect(shareFileName(card)).toBe('shogi-hibi-20261226-61.png');
  });
});
