import { describe, expect, it } from 'vitest';
import { uglyLine, uglyMove } from './ugly-move.mjs';
import { judgeGodMove } from './god-move.mjs';

const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';

describe('人の目に悪く見える手(docs/design/magic-move-design.mdの3章)', () => {
  it('ふつうの初手は悪く見えない', () => {
    expect(uglyMove(START, '7g7f').kinds).toEqual([]);
    expect(uglyMove(START, '2g2f').kinds).toEqual([]);
  });
  it('同じ駒を元の升へ戻す手は手損', () => {
    const sfen = 'lnsgkgsnl/1r5b1/pppppp1pp/6p2/9/9/PPPPPPPPP/1B3S1R1/LNSGKG1NL b - 3';
    expect(uglyMove(sfen, '4h3i', { history: ['3i4h', '3c3d'] }).kinds).toContain('tempo');
  });
  it('歩以外の駒をただで渡す手は捨て駒', () => {
    // 後手の玉の頭へ、守りのない金を打つ(玉で取れる)。
    expect(uglyMove('4k4/9/9/9/9/9/9/9/4K4 b G 1', 'G*5b').kinds).toContain('sacrifice');
  });
  it('一言は種類の初めの言葉', () => {
    expect(uglyLine(['tempo'])).toBe('せっかく動かした駒を戻すのに、これが最善！');
    expect(uglyLine([])).toBe('');
  });
});

describe('神の一手の判定と悪く見える手(4章)', () => {
  const cp = (value) => ({ type: 'cp', value });
  // 最善と次善の勝率の差が15〜20ポイントのあいだ・勝ちと不明の段に分かれる・浅い読みにも見えている手。
  const deep = [{ rank: 1, move: '5g5f', score: cp(800) }, { rank: 2, move: '2g2f', score: cp(300) }];
  const shallow = [{ rank: 1, move: '5g5f', score: cp(600) }];
  it('浅い読みに見えている手でも、悪く見える手なら神の一手にする', () => {
    const plain = judgeGodMove({ move: '5g5f', deepCandidates: deep, shallowCandidates: shallow });
    const ugly = judgeGodMove({ move: '5g5f', deepCandidates: deep, shallowCandidates: shallow, ugly: ['tempo'] });
    expect(plain).toBeNull();
    expect(ugly).toMatchObject({ ugly: ['tempo'], hidden: false });
    const two = judgeGodMove({ move: '5g5f', deepCandidates: deep, shallowCandidates: shallow, ugly: ['tempo', 'bad-shape'] });
    expect(two.strength - ugly.strength).toBe(5);
  });
});
