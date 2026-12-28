import { describe, expect, it } from 'vitest';
import { lossFlow } from './loss-flow.mjs';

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
