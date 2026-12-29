import { describe, expect, it } from 'vitest';
import { judgeGodMoveByHuman } from './god-move.mjs';
import { MAGIC_LOOSE, humanMoveNote, judgeHabuMagic, magicShape, rarityText } from './habu-magic.mjs';

/** 指した側から見た勝率を並べて、1手ごとの損を作る。ratesは[10手目を指す前, 10手目の後, 11手目の後, …]の、10手目を指した側の勝率。 */
function factsFrom(first, rates, loss = 500) {
  return (ply) => {
    const before = rates[ply - first];
    const after = rates[ply - first + 1];
    if (before === undefined || after === undefined) return null;
    const mine = (ply - first) % 2 === 0;
    const drop = mine ? before - after : after - before;
    return { loss: drop > 3 ? loss : 0, beforeRate: mine ? before : 100 - before, afterRate: mine ? after : 100 - after };
  };
}

describe('羽生マジック', () => {
  const chances = (table) => (ply) => table[ply];

  it('AIには損に見えて、強い人が自然に返した手で形勢が良くなったら、その手数で明かす', () => {
    // 久保利明戦の☖3六歩の形: 71→36と損をして、7手あとの自然な手で95になる。
    const facts = factsFrom(68, [71, 36, 64, 64, 65, 65, 66, 66, 95]);
    expect(judgeHabuMagic(68, facts, chances({ 68: 0.005, 69: 0.015, 75: 0.33 }))).toMatchObject({ revealPly: 75, probability: 0.005 });
  });

  it('人がふつうに指す手・相手のただのうっかり・損の大きすぎる手は、羽生マジックではない', () => {
    const facts = factsFrom(20, [50, 40, 80]);
    expect(judgeHabuMagic(20, facts, chances({ 20: 0.2, 21: 0.5 }))).toBeNull();
    expect(judgeHabuMagic(20, facts, chances({ 20: 0.01, 21: 0.03 }))).toBeNull();
    expect(judgeHabuMagic(20, factsFrom(20, [90, 30, 99]), chances({ 20: 0.01, 21: 0.5 }))).toBeNull();
    // 確率が分からない手では、名前を付けない。
    expect(judgeHabuMagic(20, facts, () => undefined)).toBeNull();
  });

  it('自分もまた大きく間違えていたら、お互いの悪手の返し合いとして数えない', () => {
    expect(magicShape(20, factsFrom(20, [50, 40, 60, 40, 80]))).toBeNull();
    expect(magicShape(20, factsFrom(20, [50, 40, 60, 60, 80]))).toMatchObject({ slips: [{ ply: 23 }] });
  });

  it('負けの局面で評価値だけが揺れても、自分の間違いとは数えない(中川大輔戦の☗9八角)', () => {
    const facts = (ply) => ({
      147: { loss: 800, beforeRate: 4, afterRate: 1 }, 149: { loss: 400, beforeRate: 1, afterRate: 0 },
      154: { loss: 5000, beforeRate: 98, afterRate: 0 },
    })[ply] ?? { loss: 0, beforeRate: 50, afterRate: 50 };
    expect(judgeHabuMagic(147, facts, chances({ 147: 0.047, 154: 0.73 }))).toMatchObject({ revealPly: 154 });
  });

  it('浅い読みが相手の間違いに気づくのが1手遅れても、読み直す候補には入れる', () => {
    // 24手目の相手の間違いが、25手目のあとで初めて見える。
    const facts = (ply) => ({ 21: { loss: 400, beforeRate: 20, afterRate: 5 }, 24: { loss: 0, beforeRate: 95, afterRate: 96 }, 25: { loss: 0, beforeRate: 4, afterRate: 99 } })[ply]
      ?? { loss: 0, beforeRate: 50, afterRate: 50 };
    expect(magicShape(21, facts)).toBeNull();
    expect(magicShape(21, facts, MAGIC_LOOSE)?.slips).toMatchObject([{ ply: 24 }]);
  });

  it('選ぶ人の少なさは、細かい数字にせず言う', () => {
    expect(rarityText(0.00004)).toBe('1万人に1人もいない');
    expect(rarityText(0.0005)).toBe('1000人に1人もいない');
    expect(rarityText(0.008)).toBe('100人に1人もいない');
    expect(rarityText(0.047)).toBe('100人に5人くらいの');
    expect(humanMoveNote({ kind: 'magic', probability: 0.047, revealPly: 154 })).toContain('154手目で形勢が良くなった');
    expect(humanMoveNote({ kind: 'good' })).toBe('');
    expect(humanMoveNote(null)).toBe('');
  });
});

describe('人の確率で決める神の一手', () => {
  const cp = (value) => ({ type: 'cp', value });
  const human = [{ usi: 'G*3h', probability: 0.3 }, { usi: 'L*3h', probability: 0.2 }];
  const candidates = [{ move: 'S*5b', score: cp(3000) }, { move: 'G*3h', score: cp(200) }, { move: 'L*3h', score: cp(0) }];

  it('強い人がまず選ばない、いちばん良い手だけを選ぶ', () => {
    const judge = (rest) => judgeGodMoveByHuman({ move: 'S*5b', probability: 0.005, ownRate: 99, human, candidates, ...rest });
    expect(judge({})).toMatchObject({ byHuman: true, probability: 0.005 });
    expect(judge({ probability: 0.02 })).toBeNull();
    // ほかにもっと良い手がある・指したあとが負け・人が指しそうな手を読めていない。
    expect(judge({ ownRate: 45 })).toBeNull();
    expect(judge({ ownRate: 30 })).toBeNull();
    expect(judge({ candidates: [] })).toBeNull();
  });

  it('勝っている局面では、1000人に1人未満の手だけを、得が10ポイントから認める(▲5二銀)', () => {
    const winning = [{ move: 'G*3h', score: cp(1100) }, { move: 'L*3h', score: cp(1000) }];
    const judge = (probability) => judgeGodMoveByHuman({ move: 'S*5b', probability, ownRate: 99, human, candidates: winning });
    expect(judge(0.00004)).not.toBeNull();
    expect(judge(0.005)).toBeNull();
  });

  it('エンジンが軽く読んで選んだ手より、ずっと良ければ、AIも見落とした手とする', () => {
    const firstLook = { move: 'G*3h', score: cp(200) };
    const engineBest = { move: 'S*5b', score: cp(3000) };
    const judge = (rest) => judgeGodMoveByHuman({ move: 'S*5b', probability: 0.0005, ownRate: 99, human, candidates, engineBest, ...rest });
    expect(judge({ firstLook }).unseen).toBe(true);
    expect(judge({}).unseen).toBe(false);
    expect(judge({ firstLook }).strength).toBeGreaterThan(judge({}).strength);
  });
});
