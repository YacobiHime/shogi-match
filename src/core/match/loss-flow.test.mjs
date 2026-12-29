import { describe, expect, it } from 'vitest';
import { keyMovePiece, lossFlow, winFlow } from './loss-flow.mjs';

/** 10手ごとの勝率の線(10手目から)。 @param {number[]} rates @returns {[number, number][]} */
const curve = (...rates) => rates.map((rate, index) => [(index + 1) * 10, rate]);

describe('負けた1局の流れ(docs/design/pro-year-design.mdの42章)', () => {
  it('終盤まで互角・優勢からの逆転負け・中盤からずっと苦しい、を分ける', () => {
    expect(lossFlow(curve(50, 52, 48, 55, 50, 45, 52, 50, 48, 20))).toBe('close');
    expect(lossFlow(curve(50, 55, 65, 78, 85, 80, 60, 30, 10))).toBe('slipped');
    expect(lossFlow(curve(50, 48, 42, 35, 30, 25, 15, 8))).toBe('behind');
  });

  it('言い切れない局は空(読みが少ない・一瞬だけ優勢・終盤の前に崩れた・途中で差がついた)', () => {
    expect(lossFlow([])).toBe('');
    expect(lossFlow(curve(50, 50, 50, 50))).toBe('');
    expect(lossFlow(curve(50, 50, 55, 76, 30, 20, 10, 5))).toBe('');
    expect(lossFlow(curve(50, 50, 50, 52, 48, 50, 15))).toBe('');
    expect(lossFlow(curve(50, 60, 62, 30, 25, 20, 15, 10, 5))).toBe('');
  });

  it('序盤の値は数えない', () => {
    expect(lossFlow(curve(80, 80, 44, 35, 30, 25, 10))).toBe('behind');
  });
});

describe('勝った1局の流れと、心に残る自分の手(43章)', () => {
  it('終盤まで互角・逆転勝ち・中盤からずっと良い、を分け、迷う局は空', () => {
    expect(winFlow(curve(50, 52, 48, 55, 50, 45, 52, 50, 48, 85))).toBe('close');
    expect(winFlow(curve(50, 45, 35, 22, 15, 20, 45, 70, 95))).toBe('turned');
    expect(winFlow(curve(50, 52, 58, 65, 70, 75, 85, 95))).toBe('ahead');
    expect(winFlow(curve(50, 50, 50, 52, 48, 50, 90))).toBe('');
    expect(winFlow([])).toBe('');
  });

  it('神の一手を逆転より先に、同じならあとの手を選ぶ。相手の手・控えのない局は空', () => {
    const moves = ['pawn', 'pawn', 'bishop', 'gold', 'horse', 'king', 'silver'].map((piece, index) => ({ ply: index + 1, side: index % 2 ? 'opp' : 'user', piece }));
    expect(keyMovePiece(moves, [{ kind: 'reversal', ply: 7 }, { kind: 'god', ply: 3 }])).toBe('角');
    expect(keyMovePiece(moves, [{ kind: 'reversal', ply: 7 }, { kind: 'reversal', ply: 5 }])).toBe('銀');
    expect(keyMovePiece(moves, [{ kind: 'god', ply: 5 }])).toBe('馬');
    expect(keyMovePiece(moves, [{ kind: 'magic', ply: 3, reveal: 6 }, { kind: 'reversal', ply: 7 }])).toBe('角');
    expect(keyMovePiece(moves, [{ kind: 'reversal', ply: 5 }, { kind: 'hard', ply: 7 }])).toBe('馬');
    expect(keyMovePiece(moves, [{ kind: 'god', ply: 4 }])).toBe('');
    expect(keyMovePiece(moves, [{ kind: 'god', ply: 9 }])).toBe('');
    expect(keyMovePiece(moves, [])).toBe('');
  });
});
