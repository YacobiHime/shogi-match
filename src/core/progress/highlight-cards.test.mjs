import { describe, expect, it } from 'vitest';
import {
  addHighlights, cardWeight, coverHighlight, coverView, emptyHighlights, HIGHLIGHT_LIMIT, HIGHLIGHT_PIN_LIMIT, highlightCardsOf, highlightFrames, highlightGame,
  HIGHLIGHTS_KEY, highlightView, highlightViews, loadHighlights, openHighlights, pinHighlight, playFrom, reasonView, removeHighlight, replayRange, saveHighlights,
} from './highlight-cards.mjs';
import { RARE_FEATS } from '../effects/rare-feats.mjs';
import { addMateRecord, emptyMateRecords, MATE_FINISH_KEY, saveMateRecords } from '../match/mate-finish.mjs';
import { myGameRecord, saveMyGame } from '../relay/my-games.mjs';

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), keys: () => [...map.keys()] };
}
/** 手の中身を見ない決まりを確かめるための、長さだけの手順。 */
const dummy = (length) => Array.from({ length }, (_, index) => (index % 2 ? '3c3d' : '7g7f'));
/** @param {Partial<Parameters<typeof highlightGame>[0]>} [over] */
const gameOf = (over = {}) => highlightGame({ at: 1000, opponent: '竹内誠', eventText: '第7期 竜王戦 七番勝負 第4局', level: 30, color: 'black', moves: dummy(101), ...over });
const kinds = (cards) => cards.map(({ ply, reasons }) => [ply, reasons.map(({ kind }) => kind)]);

describe('どの手を札にするか(docs/design/highlight-card-design.mdの2章)', () => {
  it('途中の一手から1枚、決めた一手から1枚。1局に2枚まで', () => {
    const cards = highlightCardsOf({
      game: gameOf(), won: true, mate: { plies: 11, from: 91 },
      notes: [{ kind: 'reversal', ply: 61 }, { kind: 'god', ply: 71 }, { kind: 'god', ply: 81, how: 'sacrifice' }],
      milestone: { title: '竜王になった！', sub: '七番勝負を制した', weight: 'max' },
    });
    expect(kinds(cards)).toEqual([[81, ['god']], [101, ['crown', 'mate']]]);
    expect(cards[1].from).toBe(91);
    expect(reasonView(cards[1].reasons[0])).toMatchObject({ title: '竜王になった', good: '七番勝負を制した' });
  });

  it('同じ手の理由は1枚にまとめる。神の一手がそのまま決めた一手なら、それも1枚', () => {
    expect(kinds(highlightCardsOf({ game: gameOf(), won: true, notes: [{ kind: 'reversal', ply: 61 }, { kind: 'god', ply: 61 }, { kind: 'god', ply: 71 }] }))).toEqual([[61, ['god', 'reversal']]]);
    expect(kinds(highlightCardsOf({ game: gameOf(), won: true, mate: { plies: 9, from: 93 }, notes: [{ kind: 'god', ply: 101 }] }))).toEqual([[101, ['god', 'mate']]]);
  });

  it('羽生マジックは負けた対局でも残し、形勢が良くなった手まで再生する。見つけにくい最善手は、逆転より軽い', () => {
    const [card] = highlightCardsOf({ game: gameOf({ moves: dummy(100) }), won: false, notes: [{ kind: 'magic', ply: 61, reveal: 70 }] });
    expect(card).toMatchObject({ ply: 61, reasons: [{ kind: 'magic', reveal: 70 }] });
    expect(replayRange(gameOf({ moves: dummy(100) }), card)).toMatchObject({ end: 71 });
    expect(reasonView(card.reasons[0])).toMatchObject({ title: '羽生マジック', good: 'AIの読みでは損だったのに、70手目で形勢が良くなった' });
    expect(reasonView({ kind: 'hard', how: 'sacrifice' })).toMatchObject({ title: '見つけにくい最善手', good: '駒を捨てるこの手が最善だった' });
    expect(kinds(highlightCardsOf({ game: gameOf(), won: true, notes: [{ kind: 'reversal', ply: 61 }, { kind: 'hard', ply: 71, how: 'deep' }] }))).toEqual([[61, ['reversal']]]);
  });
  it('負けた対局で残すのは神の一手だけ', () => {
    const cards = highlightCardsOf({
      game: gameOf({ moves: dummy(100) }), won: false, notes: [{ kind: 'reversal', ply: 61 }, { kind: 'god', ply: 71 }],
      mate: { plies: 11, from: 90 }, feats: [{ id: 'miyako', stars: 3, fresh: true }],
    });
    expect(kinds(cards)).toEqual([[71, ['god']]]);
    expect(cards[0].from).toBe(0);
  });

  it('詰みは9手以上だけ。★1の珍しい出来事は初めてのときだけ。千日手と、詰みと同じ「長い寄せ」は足さない', () => {
    const only = (extra) => kinds(highlightCardsOf({ game: gameOf(), won: true, ...extra }));
    expect(only({ mate: { plies: 7, from: 95 } })).toEqual([]);
    expect(only({ mate: { plies: 9, from: 93 } })).toEqual([[101, ['mate']]]);
    expect(only({ feats: [{ id: 'knight-mate', stars: 1, fresh: false }] })).toEqual([]);
    expect(only({ feats: [{ id: 'knight-mate', stars: 1, fresh: true }] })).toEqual([[101, ['feat']]]);
    expect(only({ feats: [{ id: 'sennichite', stars: 1, fresh: true }] })).toEqual([]);
    expect(only({ mate: { plies: 17, from: 85 }, feats: [{ id: 'long-mate', stars: 2, fresh: true }] })).toEqual([[101, ['mate']]]);
  });

  it('読み切りの合図をした詰みは、5手から札にし、印が付いて少し重い(docs/design/read-out-design.mdの4章)', () => {
    const only = (extra) => highlightCardsOf({ game: gameOf(), won: true, ...extra });
    expect(only({ mate: { plies: 3, from: 99 }, readOut: { plies: 3, from: 99 } })).toEqual([]);
    const [card] = only({ mate: { plies: 7, from: 95 }, readOut: { plies: 5, from: 97 } });
    expect(card.reasons).toEqual([{ kind: 'mate', plies: 5, readOut: true }]);
    expect(reasonView(card.reasons[0])).toMatchObject({ label: '読み切り', title: '5手詰めを読み切り' });
    expect(cardWeight(card)).toBeGreaterThan(cardWeight(only({ mate: { plies: 9, from: 93 } })[0]));
    // 長い寄せの途中で合図したときは、寄せの長さのまま印だけ付ける。
    expect(only({ mate: { plies: 15, from: 87 }, readOut: { plies: 7, from: 95 } })[0].reasons).toEqual([{ kind: 'mate', plies: 15, readOut: true }]);
    const storage = memoryStorage();
    saveHighlights(storage, addHighlights(emptyHighlights(), gameOf(), [card]));
    expect(loadHighlights(storage).cards[0].reasons).toEqual(card.reasons);
  });

  it('大会の節目は、大きいもの(昇級・優勝・挑戦・タイトル)だけ', () => {
    const of = (extra) => highlightCardsOf({ game: gameOf(), won: true, ...extra });
    expect(of({ milestone: { title: '決勝トーナメントを勝ち抜いた！', weight: 'mid' } })).toEqual([]);
    expect(of({ milestone: { title: '3組優勝！', sub: '2組へ昇級', weight: 'big' } })[0].reasons).toEqual([{ kind: 'crown', title: '3組優勝', sub: '2組へ昇級', max: false }]);
    expect(reasonView(of({ crowned: true })[0].reasons[0]).title).toBe('タイトルを決めた');
  });

  it('自分の手番でない手数の控えは捨てる', () => {
    expect(highlightCardsOf({ game: gameOf(), won: true, notes: [{ kind: 'god', ply: 72 }, { kind: 'god', ply: 201 }] })).toEqual([]);
    expect(kinds(highlightCardsOf({ game: gameOf({ color: 'white' }), won: true, notes: [{ kind: 'god', ply: 72 }] }))).toEqual([[72, ['god']]]);
    // 駒落ちは上手(後手)が先に指す。
    const handicap = 'lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1';
    expect(kinds(highlightCardsOf({ game: gameOf({ sfen: handicap }), won: true, notes: [{ kind: 'god', ply: 72 }] }))).toEqual([[72, ['god']]]);
  });

  it('ペア将棋は、自分が指した手だけ。相棒の手・逆転・詰み・珍しい出来事は残さない', () => {
    // 先手: 1・5・9…手目が自分、3・7・11…手目が相棒。
    const pair = (moves, extra) => kinds(highlightCardsOf({ game: gameOf({ partner: 'momoka', moves: dummy(moves) }), won: true, ...extra }));
    expect(pair(101, { notes: [{ kind: 'god', ply: 71 }] })).toEqual([]);
    expect(pair(101, { notes: [{ kind: 'god', ply: 73 }, { kind: 'reversal', ply: 77 }], mate: { plies: 11, from: 91 }, feats: [{ id: 'miyako', stars: 3 }] })).toEqual([[73, ['god']]]);
    const cup = { milestone: { title: 'ペア杯 優勝！', sub: '百花と二人で', weight: 'big' } };
    expect(pair(101, cup)).toEqual([[101, ['crown']]]);
    expect(pair(99, cup)).toEqual([]);
  });

  it('珍しい出来事の札には、どれも題と何が良かったかがある', () => {
    for (const { id } of RARE_FEATS) {
      const view = reasonView({ kind: 'feat', id });
      expect(view.title && view.good, id).toBeTruthy();
    }
    for (const how of /** @type {const} */ (['sacrifice', 'ugly', 'deep'])) expect(reasonView({ kind: 'god', how }).good).toBeTruthy();
  });
});

/** 決まった重さの札を1枚足す。 */
function put(state, at, extra = { notes: [{ kind: 'god', ply: 71 }] }) {
  const game = gameOf({ at });
  return addHighlights(state, game, highlightCardsOf({ game, won: true, ...extra }));
}
const REVERSAL = { notes: [{ kind: 'reversal', ply: 61 }] };

describe('いっぱいのときの入れ替え(3章)', () => {
  it('軽い札の古いものから外す。新しい札は、軽くても残る', () => {
    let state = emptyHighlights();
    for (let at = 1; at <= HIGHLIGHT_LIMIT; at += 1) state = put(state, at, at === 5 || at === 9 ? REVERSAL : undefined);
    state = put(state, 100, REVERSAL);
    expect(state.cards).toHaveLength(HIGHLIGHT_LIMIT);
    expect(state.cards.some(({ at }) => at === 5)).toBe(false);
    expect(state.cards.some(({ at }) => at === 9)).toBe(true);
    expect(state.cards[0].at).toBe(100);
    // 札のなくなった対局の棋譜は残さない。
    expect(Object.keys(state.games)).toHaveLength(HIGHLIGHT_LIMIT);
    expect(state.games['5']).toBeUndefined();
  });

  it('表紙と留めた札は外さない。留められるのは決まった数まで', () => {
    let state = emptyHighlights();
    for (let at = 1; at <= HIGHLIGHT_LIMIT; at += 1) state = put(state, at, REVERSAL);
    state = coverHighlight(state, '1-61');
    for (let at = 2; at <= HIGHLIGHT_LIMIT; at += 1) state = pinHighlight(state, `${at}-61`, true);
    expect(state.cards.filter(({ pinned }) => pinned)).toHaveLength(HIGHLIGHT_PIN_LIMIT);
    for (let at = 101; at <= 101 + HIGHLIGHT_LIMIT; at += 1) state = put(state, at);
    expect(state.cards).toHaveLength(HIGHLIGHT_LIMIT);
    expect(state.cards.some(({ id }) => id === '1-61')).toBe(true);
    expect(state.cards.filter(({ pinned }) => pinned)).toHaveLength(HIGHLIGHT_PIN_LIMIT);
    state = pinHighlight(state, '2-61', false);
    expect(state.cards.find(({ id }) => id === '2-61')?.pinned).toBe(false);
  });

  it('同じ対局の2枚は、棋譜を1つだけ持つ。表紙の札を消すと、表紙も外れる', () => {
    let state = put(emptyHighlights(), 7, { notes: [{ kind: 'god', ply: 71 }], mate: { plies: 11, from: 91 } });
    expect(state.cards).toHaveLength(2);
    expect(Object.keys(state.games)).toEqual(['7']);
    state = coverHighlight(state, '7-71');
    expect(coverView(state)).toMatchObject({ title: '神の一手', vs: '竹内誠', cover: true, short: '神の一手' });
    state = removeHighlight(state, '7-71');
    expect(state.cover).toBe('');
    expect(state.cards).toHaveLength(1);
    expect(Object.keys(removeHighlight(state, '7-101').games)).toEqual([]);
  });

  it('並べる順は、表紙が先頭、ほかは新しい順', () => {
    let state = emptyHighlights();
    for (const at of [1, 2, 3]) state = put(state, at);
    state = coverHighlight(state, '1-71');
    expect(highlightViews(state).map(({ id }) => id)).toEqual(['1-71', '3-71', '2-71']);
    expect(highlightViews({ ...state, seenAt: 2 }).filter(({ fresh }) => fresh).map(({ id }) => id)).toEqual(['3-71']);
  });
});

// 相掛かりの出だし(どの手も指せる)。
const REAL = ['2g2f', '8c8d', '2f2e', '8d8e', '6i7h', '4a3b', '2e2d', '2c2d', '2h2d', 'P*2c', '2d2h', '8e8f', '8g8f', '8b8f', 'P*8g', '8f8b'];

describe('再生の範囲と、指し始める局面(4章の3)', () => {
  const cardOf = (extra, game = gameOf()) => highlightCardsOf({ game, won: true, ...extra })[0];

  it('途中の一手は、4手前から6手あとまで。その手を指す直前から指せる', () => {
    const game = gameOf();
    const card = cardOf({ notes: [{ kind: 'god', ply: 71 }] });
    expect(replayRange(game, card)).toEqual({ start: 66, end: 77 });
    expect(playFrom(game, card)).toBe(70);
    const early = cardOf({ notes: [{ kind: 'god', ply: 3 }] });
    expect(replayRange(game, early)).toEqual({ start: 0, end: 9 });
  });

  it('長い詰みは寄せの始めから、短い寄せと投了は少し前の自分の番から', () => {
    const game = gameOf();
    const mate = cardOf({ mate: { plies: 11, from: 91 } });
    expect(replayRange(game, mate)).toEqual({ start: 90, end: 101 });
    expect(playFrom(game, mate)).toBe(90);
    const short = cardOf({ mate: { plies: 1, from: 101 }, crowned: true });
    expect(replayRange(game, short)).toEqual({ start: 95, end: 101 });
    expect(playFrom(game, short)).toBe(96);
    const resigned = cardOf({ crowned: true });
    expect(playFrom(game, resigned)).toBe(96);
  });

  it('いつも自分の番から始まる(後手・短い対局でも)', () => {
    for (const color of /** @type {const} */ (['black', 'white'])) {
      for (let length = 2; length < 14; length += 1) {
        const game = gameOf({ color, moves: dummy(length) });
        const ply = playFrom(game, { id: '', game: '', at: 0, ply: length, from: 0, reasons: [], pinned: false });
        expect(ply % 2 === 0 ? 'black' : 'white', `${color} ${length}`).toBe(color);
        expect(ply).toBeLessThan(length);
      }
    }
  });

  it('局面のコマは、範囲の分だけ。手の言葉に先後の印が付く。読めない手があれば、そこで止める', () => {
    const game = gameOf({ moves: REAL });
    const frames = highlightFrames(game, 8, 11);
    expect(frames.map(({ ply, move, text }) => [ply, move, text])).toEqual([[8, '2c2d', '△2四歩'], [9, '2h2d', '▲2四飛'], [10, 'P*2c', '△2三歩打'], [11, '2d2h', '▲2八飛']]);
    expect(frames[1].sfen.split(' ')[1]).toBe('w');
    expect(highlightFrames(game, 0, 2)[0]).toMatchObject({ ply: 0, move: '', text: '' });
    expect(highlightFrames(gameOf({ moves: ['7g7f', '7g7f', '3c3d'] }), 0, 3)).toHaveLength(2);
  });
});

describe('保存', () => {
  it('保存して読み直せる。壊れた保存は空、壊れた札だけなら捨てる', () => {
    const storage = memoryStorage();
    expect(loadHighlights(storage)).toEqual(emptyHighlights());
    let state = put(put(emptyHighlights(), 1), 2, { mate: { plies: 11, from: 91 }, feats: [{ id: 'miyako', stars: 3 }], crowned: true });
    state = pinHighlight(coverHighlight(state, '2-101'), '1-71', true);
    saveHighlights(storage, state);
    expect(loadHighlights(storage)).toEqual(state);
    const raw = JSON.parse(storage.getItem(HIGHLIGHTS_KEY));
    raw.cards.push({ id: 'x', game: 'なし', ply: 3, reasons: [{ kind: 'god' }] }, { id: 'y', game: '1', ply: 999, reasons: [{ kind: 'god' }] }, { id: 'z', game: '1', ply: 3, reasons: [{ kind: '知らない' }] }, null);
    raw.games.bad = { at: 1, color: 'black', moves: '' };
    storage.setItem(HIGHLIGHTS_KEY, JSON.stringify(raw));
    expect(loadHighlights(storage)).toEqual(state);
    for (const broken of ['{broken', 'null', '[]', '{"cards":3}', '7']) {
      storage.setItem(HIGHLIGHTS_KEY, broken);
      expect(loadHighlights(storage)).toEqual(emptyHighlights());
    }
    expect(loadHighlights({ getItem: () => { throw new Error('読めない'); } })).toEqual(emptyHighlights());
    expect(saveHighlights({ setItem: () => { throw new Error('いっぱい'); } }, state)).toBe(false);
  });

  it('40枚(どれも別の200手の対局)でも、70KBに収まる', () => {
    let state = emptyHighlights();
    for (let at = 1; at <= HIGHLIGHT_LIMIT; at += 1) {
      const game = gameOf({ at: 1700000000000 + at, moves: dummy(200) });
      state = addHighlights(state, game, highlightCardsOf({ game, won: true, notes: [{ kind: 'god', ply: 71 }] }));
    }
    expect(JSON.stringify(state).length).toBeLessThan(70000);
  });

  it('平手の対局は、はじめの局面を持たない', () => {
    expect(gameOf({ sfen: 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1' }).sfen).toBe('');
  });
});

describe('いままでの対局から(3章)', () => {
  /** 大会の対局を1局、寄せの記録と棋譜に残す。 */
  function played(storage, { at, plies, record = true, moves = dummy(101) }) {
    if (record) {
      const { records } = addMateRecord(storage.mates ?? emptyMateRecords(), { plies, at, event: 'ryuo', opponent: '竹内誠' });
      storage.mates = records;
      saveMateRecords(storage, records);
    }
    saveMyGame(storage, myGameRecord({
      at: at + 3, event: 'ryuo', eventText: '第3期 竜王戦', label: '決勝', userColor: 'black', user: { name: 'やこび' }, opponent: { id: 'p1', name: '竹内誠', level: 20 },
      winner: 'black', reason: 'mate', moves, mate: { plies, from: moves.length - plies + 1 },
    }));
  }

  it('初めて開いたとき、両方の記録に残っている長い詰みを札にする。2回目は作り直さない', () => {
    const storage = memoryStorage();
    played(storage, { at: 100000, plies: 11 });
    played(storage, { at: 200000, plies: 5 });
    played(storage, { at: 300000, plies: 13, record: false });
    const state = openHighlights(storage);
    expect(state.cards.map(({ reasons }) => reasons)).toEqual([[{ kind: 'mate', plies: 11 }]]);
    expect(highlightView(state, state.cards[0])).toMatchObject({ title: '11手詰め', vs: '竹内誠', match: '第3期 竜王戦 決勝', ply: 101 });
    saveHighlights(storage, removeHighlight(state, state.cards[0].id));
    expect(openHighlights(storage).cards).toEqual([]);
  });

  it('残すものがなければ、何も書かない。「コレクションと思い出」を消したあとに、札は戻らない', () => {
    const storage = memoryStorage();
    expect(openHighlights(storage)).toEqual(emptyHighlights());
    expect(storage.keys()).toEqual([]);
    played(storage, { at: 100000, plies: 11 });
    storage.removeItem(MATE_FINISH_KEY);
    expect(openHighlights(storage).cards).toEqual([]);
    expect(openHighlights(null)).toEqual(emptyHighlights());
  });

  it('いま終局した対局は、記録に先に入っていても2枚にならない', () => {
    const storage = memoryStorage();
    const moves = dummy(101);
    played(storage, { at: 100000, plies: 11, moves });
    expect(openHighlights(storage, { except: moves }).cards).toEqual([]);
  });
});

describe('札の重さ', () => {
  it('いちばん重い理由で決まる', () => {
    const { cards } = put(emptyHighlights(), 1, { mate: { plies: 9, from: 93 }, crowned: true });
    expect(cardWeight(cards[0])).toBe(5);
  });
});
