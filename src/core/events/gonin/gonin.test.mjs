import { describe, expect, it } from 'vitest';
import { Position } from 'tsshogi';
import { GONIN_CARD_WORDS, GONIN_RIVAL_WORDS } from '../../../data/gonin-lines.mjs';
import { GONIN_STARTS } from '../../../data/gonin-starts.mjs';
import { materialBalance } from '../../match/endgame-start.mjs';
import { pieceTotals, validateEditedPosition } from '../../rules/position-editor.mjs';
import { isKingAttacked, opponentOf, parseSfenState } from '../../rules/piece-movement.mjs';
import { GONIN_CARDS, applyCards, goninCard, helpOfCards, offerCards } from './gonin-cards.mjs';
import { GONIN_QUIRKS, QUIRK_LOSS, bendMove, quirkMoves } from './gonin-quirks.mjs';
import {
  GONIN_KEY, GONIN_OFFSETS, GONIN_RIVALS, activeGonin, beginGonin, chooseCards, emptyGonin, goninLevel, loadGonin, normalizeGonin, recordGonin, saveGonin, takeCards,
} from './gonin-run.mjs';

const memory = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return /** @type {any} */ ({ getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) });
};
/** 正しい局面か。反則なし・合わせて40枚・手番でない側の玉に王手がかかっていない。 */
function expectLegal(sfen, note) {
  expect(Position.newBySFEN(sfen), note).toBeTruthy();
  expect(pieceTotals(sfen).placed, note).toBe(40);
  const { board, turn } = parseSfenState(sfen);
  expect(isKingAttacked(board, opponentOf(turn)), note).toBe(false);
  expect(validateEditedPosition(sfen).problems, note).toEqual([]);
}

describe('五人抜きの始まりの局面', () => {
  it('正しい局面で、王手がかかっておらず、駒の損得が小さい', () => {
    expect(GONIN_STARTS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(GONIN_STARTS.map(({ id }) => id)).size).toBe(GONIN_STARTS.length);
    expect(new Set(GONIN_STARTS.map(({ game }) => game)).size).toBeGreaterThanOrEqual(15);
    for (const { id, sfen, ply } of GONIN_STARTS) {
      expectLegal(sfen, id);
      const { board, turn } = parseSfenState(sfen);
      expect(isKingAttacked(board, turn), id).toBe(false);
      expect(Math.abs(materialBalance(sfen)), id).toBeLessThanOrEqual(4);
      expect(ply, id).toBeGreaterThanOrEqual(44);
      expect(ply, id).toBeLessThanOrEqual(110);
    }
  });
});

describe('五人抜きの札', () => {
  it('どの局面でどの2枚を使っても、正しい局面のまま、相手の駒が自分の持ち駒に移る', () => {
    const pieces = GONIN_CARDS.filter(({ type }) => type === 'piece').map(({ id }) => id);
    const combos = pieces.flatMap((a) => [[a], ...pieces.map((b) => [a, b])]).concat([pieces, ['silver', 'silver', 'gold', 'gold']]);
    for (const { id, sfen } of GONIN_STARTS) {
      for (const cards of combos) {
        const note = `${id} ${cards}`;
        const { sfen: next, taken, failed } = applyCards(sfen, cards);
        if (!taken.length) { expect(next, note).toBe(sfen); continue; }
        expectLegal(next, note);
        expect(next.split(' ')[1], note).toBe(sfen.split(' ')[1]);
        expect(taken.length, note).toBeGreaterThanOrEqual(cards.length - failed.length);
        // 盤の上の自分の駒は動かない。
        const before = parseSfenState(sfen);
        const after = parseSfenState(next);
        for (const [square, piece] of before.board) if (piece.color === before.turn) expect(after.board.get(square), note).toEqual(piece);
        expect(before.board.size - after.board.size, note).toBe(taken.filter(({ from }) => from).length);
      }
    }
  });

  it('相手の持ち駒から先に取り、なければ玉から遠い駒、成った駒は元の駒にして渡す', () => {
    const hand = applyCards('4k4/9/9/9/9/9/s8/9/4K4 b s 1', ['silver']);
    expect(hand).toMatchObject({ sfen: '4k4/9/9/9/9/9/s8/9/4K4 b S 1', taken: [{ card: 'silver', from: '' }] });
    expect(applyCards('4k4/3s5/9/9/9/9/s8/9/4K4 b - 1', ['silver']).taken[0].from).toBe('9g');
    const promoted = applyCards('4k4/9/9/9/9/9/+s8/9/4K4 b - 1', ['silver']);
    expect(promoted.sfen).toBe('4k4/9/9/9/9/9/9/9/4K4 b S 1');
    // 成っていない駒があれば、近くてもそちらから。
    expect(applyCards('4k4/3s5/9/9/9/9/+s8/9/4K4 b - 1', ['silver']).taken[0].from).toBe('6b');
    // 後手番なら、先手の駒を取る。
    expect(applyCards('4k4/9/9/9/9/9/9/9/L3K4 w - 1', ['lance']).sfen).toBe('4k4/9/9/9/9/9/9/9/4K4 w l 1');
  });

  it('取ると相手の玉に王手がかかる駒は飛ばす。相手がその駒を持っていなければ、効かなかったと返す', () => {
    // 5筋の銀を取ると、飛車の王手になる。
    const sfen = '4k4/4s4/9/9/9/9/9/4R4/3K5 b - 1';
    expect(applyCards(sfen, ['silver'])).toEqual({ sfen, taken: [], failed: [0] });
    expect(applyCards('4k4/2s1s4/9/9/9/9/9/4R4/3K5 b - 1', ['silver']).taken[0].from).toBe('7b');
    expect(applyCards(sfen, ['hint', 'gold', 'silver']).failed).toEqual([1, 2]);
    expect(applyCards('4k4/pp7/9/9/9/9/9/9/4K4 b - 1', ['pawn'])).toMatchObject({ sfen: '4k4/9/9/9/9/9/9/9/4K4 b 2P 1', failed: [] });
  });

  it('3枚は、駒と助けが1枚以上、銀と金は合わせて1枚まで、同じ札なし。同じ回なら変わらない', () => {
    let stakes = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
      for (let wins = 1; wins <= 4; wins += 1) {
        const cards = offerCards({ seed, wins });
        expect(cards).toEqual(offerCards({ seed, wins }));
        expect(new Set(cards).size).toBe(3);
        const types = cards.map((id) => goninCard(id)?.type);
        expect(types).toContain('piece');
        expect(types).toContain('help');
        expect(cards.filter((id) => goninCard(id)?.strong).length).toBeLessThanOrEqual(1);
        if (cards.includes('stake')) { stakes += 1; expect(wins).toBeLessThanOrEqual(3); }
        expect(offerCards({ seed, wins, double: true })).not.toContain('stake');
      }
    }
    expect(stakes).toBeGreaterThan(200);
    expect(stakes).toBeLessThan(700);
  });

  it('助けの札は回数を足し、銀・金を使う局は閃きと待ったがない', () => {
    expect(helpOfCards([])).toEqual({ help: { hints: 1, undos: 1 }, sight: false });
    expect(helpOfCards(['hint', 'undo', 'pawn'])).toEqual({ help: { hints: 3, undos: 4 }, sight: false });
    expect(helpOfCards(['hint', 'hint']).help.hints).toBe(5);
    expect(helpOfCards(['gold', 'hint', 'sight'])).toEqual({ help: { hints: 0, undos: 0 }, sight: true });
  });

  it('札と相手の言葉がそろっている', () => {
    expect(Object.keys(GONIN_CARD_WORDS).sort()).toEqual(GONIN_CARDS.map(({ id }) => id).sort());
    expect(Object.keys(GONIN_RIVAL_WORDS).sort()).toEqual([...GONIN_RIVALS].sort());
  });
});

describe('五人抜きの相手のくせ', () => {
  // 後手(くせのある側)の手番。飛車が狙われ、王手・取る・打つ・下がる手がどれもある形。
  const sfen = '4k4/9/9/4r4/4P4/2n6/9/2P1K4/9 w g 1';
  const moves = ['5d5e', '5d5c', '5d4d', '5a4a', 'G*5i', 'G*4b', '7f6h+', '7f8h'];

  it('くせごとに、合う手だけを選ぶ', () => {
    const fit = (quirk, at = sfen, list = moves) => quirkMoves(quirk, at, list);
    expect(fit('check')).toEqual(['5d5e', 'G*5i', '7f6h+']);
    expect(fit('grab')).toEqual(['5d5e']);
    // 飛車は歩に狙われている。取るか、利きのない升へ逃げる手。
    expect(fit('major')).toEqual(['5d5e', '5d5c', '5d4d']);
    expect(fit('major', '4k4/9/9/4r4/9/4P4/9/9/4K4 w - 1', ['5d5c', '5a4a'])).toEqual([]);
    expect(fit('swing')).toEqual(['5d5e', '5d5c', '5d4d']);
    expect(fit('drop')).toEqual(['G*5i', 'G*4b']);
    expect(fit('guard')).toEqual(['5d5c', 'G*4b']);
    expect(fit('forward')).toEqual(['5d5e', '7f6h+', '7f8h']);
    expect(fit('boss')).toEqual([]);
  });

  const base = { sfen, moves, chosen: '5a4a', random: () => 0, research: async () => null };
  const cp = (move, value) => ({ move, score: { type: 'cp', value } });
  const mate = (move, value) => ({ move, score: { type: 'mate', value } });

  it('損が小さい中でいちばん良い合う手に替え、損が大きければ替えない', async () => {
    const candidates = [cp('5a4a', 100), cp('G*5i', -100), cp('5d5e', -40)];
    expect((await bendMove({ ...base, quirk: 'check', candidates }))?.move).toBe('5d5e');
    expect(await bendMove({ ...base, quirk: 'check', candidates: [cp('5a4a', 100), cp('5d5e', 99 - QUIRK_LOSS)] })).toBeNull();
    // 7割で出す。もう合う手を選んでいる・大将・くせのない対局では、そのまま。
    expect(await bendMove({ ...base, quirk: 'check', candidates, random: () => 0.7 })).toBeNull();
    expect(await bendMove({ ...base, quirk: 'check', candidates, chosen: 'G*5i' })).toBeNull();
    expect(await bendMove({ ...base, quirk: 'boss', candidates })).toBeNull();
    expect(await bendMove({ ...base, quirk: undefined, candidates })).toBeNull();
  });

  it('詰みが見えているとき・詰まされる手には替えない', async () => {
    expect(await bendMove({ ...base, quirk: 'check', candidates: [mate('5a4a', 3), cp('5d5e', 2000)] })).toBeNull();
    expect(await bendMove({ ...base, quirk: 'grab', candidates: [cp('5a4a', -300), mate('5d5e', -2)] })).toBeNull();
  });

  it('候補に合う手がなければ、選んだ手と合う手だけを短く読み直す', async () => {
    /** @type {any[]} */
    const asked = [];
    const research = async (list, options) => { asked.push({ list, options }); return { candidates: [cp('5a4a', 50), cp('G*4b', -20)] }; };
    expect((await bendMove({ ...base, quirk: 'drop', candidates: [cp('5a4a', 100)], research }))?.move).toBe('G*4b');
    expect(asked).toHaveLength(1);
    expect(asked[0].list).toEqual(['5a4a', 'G*5i', 'G*4b']);
    expect(asked[0].options.maxTimeMs).toBeLessThanOrEqual(200);
    // 合う手がない局面では、読み直さない。
    expect(await bendMove({ ...base, quirk: 'drop', candidates: [cp('5a4a', 100)], moves: ['5a4a', '5d5c'], research })).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it('最近の自分の手と同じ手は、くせでは選ばない(同じ王手のくり返し)', async () => {
    const candidates = [cp('5a4a', 100), cp('5d5e', 0)];
    expect(await bendMove({ ...base, quirk: 'check', candidates, history: ['7g7f', '5d5e', '5i4h', '5a5b', '4h5h'] })).toBeNull();
    expect((await bendMove({ ...base, quirk: 'check', candidates, history: ['5d5e', '5a5b'].slice(0, 1) }))?.move).toBe('5d5e');
  });
});

describe('五人抜きの5連戦', () => {
  const begin = (seed = 7, state = emptyGonin()) => beginGonin(state, { seed, base: 20 });
  const win = (state) => recordGonin(state, 'win');
  const takeFirst = (state) => takeCards(state, state.run.offer.cards.slice(0, state.run.offer.pick));

  it('1〜4人目は別々のくせ、5人目は大将。局面は5つとも別の対局で、最近の局面は避ける', () => {
    let state = emptyGonin();
    for (let seed = 1; seed <= 60; seed += 1) {
      const { recent } = state;
      state = begin(seed, state);
      const { run } = state;
      expect(new Set(run.order.slice(0, 4)).size).toBe(4);
      expect(run.order.slice(0, 4).every((id) => GONIN_QUIRKS.includes(id))).toBe(true);
      expect(run.order[4]).toBe('boss');
      const games = run.starts.map((id) => GONIN_STARTS.find((start) => start.id === id)?.game);
      expect(new Set(games).size).toBe(5);
      expect(run.starts.some((id) => recent.includes(id))).toBe(false);
      expect(state.recent.length).toBeLessThanOrEqual(10);
      expect(run.pending).toMatchObject({ no: 0, quirk: run.order[0], help: { hints: 1, undos: 1 }, sight: false, cards: [] });
      expect(run.pending.color).toBe(run.pending.start.sfen.split(' ')[1] === 'w' ? 'white' : 'black');
      expect(run.players[run.pending.opponentId].level).toBe(goninLevel(0, run.order[0], 20));
    }
    expect(goninLevel(0, 'check', 0)).toBeGreaterThanOrEqual(1);
    expect(goninLevel(4, 'boss', 48)).toBe(49);
    expect(GONIN_OFFSETS).toHaveLength(5);
  });

  it('勝つと3枚から1枚、大将に勝つと終わり。もとの保存は書き換えない', () => {
    let state = begin();
    const text = JSON.stringify(state);
    win(state);
    expect(JSON.stringify(state)).toBe(text);
    for (let no = 1; no <= 4; no += 1) {
      state = win(state);
      expect(state.run).toMatchObject({ phase: 'card', wins: no, pending: null, offer: { pick: 1 } });
      expect(state.best).toBe(no);
      expect(takeCards(state, [])).toBe(state);
      expect(takeCards(state, ['nazo'])).toBe(state);
      const card = state.run.offer.cards.find((id) => id !== 'stake');
      state = takeCards(state, [card]);
      expect(state.run).toMatchObject({ phase: 'play', offer: null });
      expect(state.run.hand).toHaveLength(no);
      expect(state.run.pending.no).toBe(no);
    }
    state = win(state);
    expect(state.run).toMatchObject({ phase: 'done', offer: null, result: { wins: 5, cleared: true, clean: true, best: true } });
    expect(state).toMatchObject({ best: 5, clears: 1, clean: 1, runs: 1, beaten: { boss: 1 } });
    expect(activeGonin(state)).toBeNull();
  });

  it('負けたら終わりで、すぐ1人目から始め直せる。人数と印は残る', () => {
    let state = takeFirst(win(begin()));
    state = recordGonin(state, 'loss');
    expect(state.run).toMatchObject({ phase: 'done', result: { wins: 1, cleared: false, best: true } });
    const again = begin(8, state);
    expect(again.run).toMatchObject({ wins: 0, hand: [], phase: 'play' });
    expect(again).toMatchObject({ best: 1, runs: 1 });
    expect(Object.values(again.beaten)).toEqual([1]);
    expect(recordGonin(again, 'loss').run.result.best).toBe(false);
  });

  it('札を使うと盤と助けが変わり、戻せる。指し終えると手札から消える', () => {
    let state = win(begin());
    state = { ...state, run: { ...state.run, offer: { cards: ['pawn', 'gold', 'hint'], pick: 1 } } };
    state = takeCards(state, ['gold']);
    state = { ...state, run: { ...state.run, hand: ['gold', 'hint', 'sight'] } };
    const { base } = state.run.pending.start;
    const used = chooseCards(state, [0, 2]);
    expect(used.run.pending).toMatchObject({ cards: [0, 2], help: { hints: 0, undos: 0 }, sight: true });
    expect(used.run.pending.start.sfen).not.toBe(base);
    expect(used.run.hand).toHaveLength(3);
    const back = chooseCards(used, []);
    expect(back.run.pending).toMatchObject({ cards: [], help: { hints: 1, undos: 1 }, sight: false });
    expect(back.run.pending.start.sfen).toBe(base);
    const done = win(used);
    expect(done.run.hand).toEqual(['hint']);
    expect(done.run.used).toEqual([{ no: 1, cards: ['gold', 'sight'] }]);
  });

  it('背水は札をもらわず、次に勝つと2枚もらえる(背水は並ばない)', () => {
    let state = win(begin());
    state = { ...state, run: { ...state.run, offer: { cards: ['pawn', 'hint', 'stake'], pick: 1 } } };
    state = win(takeCards(state, ['stake']));
    expect(state.run.hand).toEqual([]);
    expect(state.run.offer.pick).toBe(2);
    expect(state.run.offer.cards).not.toContain('stake');
    expect(takeCards(state, state.run.offer.cards.slice(0, 1))).toBe(state);
    expect(takeCards(state, [state.run.offer.cards[0], state.run.offer.cards[0]])).toBe(state);
    state = takeFirst(state);
    expect(state.run.hand).toHaveLength(2);
    expect(win(state).run.offer.pick).toBe(1);
  });

  it('保存して読み直しても同じ。狙いが見える札も戻る。壊れた値なら、記録だけを残すか、はじめの形にする', () => {
    let state = takeFirst(win(begin()));
    state = chooseCards({ ...state, run: { ...state.run, hand: ['sight'] } }, [0]);
    const store = memory();
    saveGonin(store, state);
    expect(loadGonin(store)).toEqual(state);
    expect(loadGonin(store).run.pending.sight).toBe(true);
    expect(loadGonin(memory({ [GONIN_KEY]: '{bad' }))).toEqual(emptyGonin());
    expect(normalizeGonin({ version: 9 })).toEqual(emptyGonin());
    const broken = (change) => normalizeGonin({ ...state, run: { ...state.run, ...change } });
    for (const change of [{ order: ['check'] }, { hand: ['nazo'] }, { wins: 9 }, { phase: 'card', offer: null }, { pending: null }, { starts: ['x', 'x', 'x', 'x', 'x'] }, { players: {} }]) {
      expect(broken(change), JSON.stringify(change)).toMatchObject({ run: null, best: 1 });
    }
    expect(normalizeGonin({ ...state, best: 99, beaten: { boss: 'x', nazo: 3 }, recent: 'x' })).toMatchObject({ best: 5, beaten: {}, recent: [] });
  });
});
