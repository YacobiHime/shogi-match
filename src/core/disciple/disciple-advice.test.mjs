import { describe, expect, it } from 'vitest';
import {
  ADVICE_LIMIT, addAdvice, adviceConditions, adviceRows, adviceSpec, advisedCount, condText, findAdvice, flipMove,
  forgetAdvice, judgeAdvice, noteAdviceGame,
} from './disciple-advice.mjs';

// 7六歩 3四歩 2六歩 8四歩 2五歩 8五歩 の局面(先手番。角どうしが向き合う)。
const OPEN = 'lnsgkgsnl/1r5b1/p1pppp1pp/6p2/1p5P1/2P6/PP1PPPP1P/1B5R1/LNSGKGSNL b - 7';
// 同じ形で、後手が4四歩と角道を止めた局面(角道が閉じている)。
const CLOSED = 'lnsgkgsnl/1r5b1/p1ppp2pp/5pp2/1p5P1/2P6/PP1PPPP1P/1B5R1/LNSGKGSNL b - 9';
// 同じ形で、8五に歩がない局面(8四歩まで)。
const NO85 = 'lnsgkgsnl/1r5b1/p1ppp2pp/1p3pp2/7P1/2P6/PP1PPPP1P/1B5R1/LNSGKGSNL b - 9';
/** 盤を180度回して手番を後手にする(同じ形を後手で持つ)。 */
function flipSfen(sfen) {
  const [board, turn, hands, ply] = sfen.split(' ');
  const swap = (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase());
  const rows = board.split('/').reverse().map((row) => {
    const tokens = row.match(/\+?[a-zA-Z]|\d/g) ?? [];
    return tokens.reverse().map((t) => (/\d/.test(t) ? t : t.replace(/[a-zA-Z]/, swap))).join('');
  });
  const handsOut = hands === '-' ? '-' : hands.replace(/[a-zA-Z]/g, swap);
  return [rows.join('/'), turn === 'b' ? 'w' : 'b', handsOut, ply].join(' ');
}

describe('師匠の教え(docs/design/disciple-mode-design.mdの51章)', () => {
  it('教えた手から条件の札を取り出す(行き先・まわりの相手の駒・角道)', () => {
    const made = adviceConditions(OPEN, '8h7g');
    expect(made?.pk).toBe('B');
    const texts = made?.conds.map((cond) => condText(cond)) ?? [];
    expect(texts).toContain('７七が空いている');
    expect(texts).toContain('８五に相手の歩');
    expect(texts).toContain('角どうしが向き合っている');
    expect(made?.conds.length).toBeLessThanOrEqual(6);
  });

  it('角どうしが向き合うだけでは「逃げる」にしない', () => {
    expect(adviceConditions(OPEN, '8h7g')?.conds.some((cond) => cond.k === 'escape')).toBe(false);
  });

  it('後手の局は盤を回して同じ札になり、言葉は後手から見たマスで書く', () => {
    const black = adviceConditions(OPEN, '8h7g');
    const white = adviceConditions(flipSfen(OPEN), flipMove('8h7g'));
    expect(white?.move).toBe(black?.move);
    expect(white?.conds).toEqual(black?.conds);
    expect(condText({ k: 'at', sq: '7g', who: 'empty' }, 'white')).toBe('３三が空いている');
  });

  it('同じ局面ならそのまま、似た局面は外していない札が全部合うときだけ使う', () => {
    const book = {};
    const made = adviceConditions(CLOSED, '8h7g');
    expect(made?.conds).toContainEqual({ k: 'bishops', open: false });
    addAdvice(book, { sfen: CLOSED, usi: '8h7g', game: 'g1' });
    expect(findAdvice(book.advice, CLOSED)).toMatchObject({ move: '8h7g', exact: true });
    // 角道が開いている局面では合わない。
    expect(findAdvice(book.advice, OPEN)).toBeNull();
    // 8五の歩の札を外せば、8五に歩がなくても使える。外さなければ使わない。
    expect(findAdvice(book.advice, NO85)).toBeNull();
    const advice = book.advice[0];
    advice.conds = advice.conds.map((cond) => (cond.sq === '8e' ? { ...cond, off: true } : cond));
    expect(findAdvice(book.advice, NO85)).toMatchObject({ move: '8h7g', exact: false });
  });

  it('後手の局でも、教えた形と同じなら回した手を返す', () => {
    const book = {};
    addAdvice(book, { sfen: CLOSED, usi: '8h7g' });
    const fit = findAdvice(book.advice, flipSfen(CLOSED));
    expect(fit).toMatchObject({ move: '2b3c', exact: false });
  });

  it('教えは1局3回を数え、30を超えたら古い順に忘れる', () => {
    const book = {};
    addAdvice(book, { sfen: OPEN, usi: '8h7g', game: 'g1' });
    addAdvice(book, { sfen: CLOSED, usi: '8h7g', game: 'g1' });
    expect(advisedCount(book, 'g1')).toBe(2);
    // 同じ局面は書き換える。
    addAdvice(book, { sfen: OPEN, usi: '7i6h', game: 'g1' });
    expect(book.advice).toHaveLength(2);
    // 持ち駒の数を変えて別の局面を作る。
    for (let i = 1; i <= ADVICE_LIMIT + 3; i += 1) addAdvice(book, { sfen: OPEN.replace(' b - ', ` b ${i}p `), usi: '7i6h' });
    expect(book.advice.length).toBeLessThanOrEqual(ADVICE_LIMIT);
  });

  it('本局で使った教えを局数と勝ちで数え、忘れさせられる', () => {
    const book = {};
    const entry = addAdvice(book, { sfen: OPEN, usi: '8h7g' });
    const result = noteAdviceGame(book, [{ d: { s: 'advice', a: entry?.id, x: true } }, { d: { s: 'advice', a: entry?.id, x: false } }, { d: { s: 'memo' } }], { win: true });
    expect(result).toEqual({ used: 1, similar: 1 });
    expect(book.advice[0]).toMatchObject({ n: 1, w: 1 });
    expect(adviceRows(book)[0]).toMatchObject({ games: 1, wins: 1, exactOnly: false });
    expect(adviceSpec(book)[0]).toMatchObject({ id: entry?.id, move: '8h7g' });
    expect(forgetAdvice(book, entry?.id)).toBe(true);
    expect(book.advice).toHaveLength(0);
  });

  it('見立ては将棋AI（論理）の浅い読みで、最善との差を返す', () => {
    const judged = judgeAdvice(OPEN, '8h7g', { depth: 2, maxTimeMs: 400 });
    expect(judged?.best).toMatch(/^[1-9][a-i]/);
    expect(judged?.loss).toBeGreaterThanOrEqual(0);
  });
});
