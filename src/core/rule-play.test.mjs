import { describe, expect, it } from 'vitest';
import { RULE_BAD_MARGIN, pickByRules, ruleMatches, ruleSure, rulesSpec } from './rule-play.mjs';
import { chooseThinkingMove, thinkProfile } from './reason-think.mjs';
import { noteRuleGame, ruleRows, ruleText } from './disciple-rules.mjs';
import { ruleNote, reviewRows, thoughtLine } from './disciple-review.mjs';
import { createWatchWaza, watchRuleStep } from './watch-waza.mjs';
import { createRng } from './ryuo-random.mjs';

// 後手番の初手(先手は7六歩)。端歩は open:L・piece:P、銀は piece:S。
const S = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/2P6/PP1PPPPPP/1B5R1/LNSGKGSNL w - 2';
const profile = { ...thinkProfile({ reading: 30, plan: 30, steady: 49, mate: 30 }), noBook: true, skip: 0, skipOpen: 0 };
const think = (rules) => {
  const rng = createRng(7);
  return chooseThinkingMove({ sfen: S, profile, random: () => rng.next(), rules });
};

describe('心得を本局で使う(52-3のK4)', () => {
  it('確かさは同じ向きの例から反対の例を引き、2つで1。確かさ0の心得は渡さない', () => {
    expect(ruleSure({ n: 1, c: 0 })).toBe(0.5);
    expect(ruleSure({ n: 3, c: 0 })).toBe(1);
    expect(ruleSure({ n: 1, c: 1 })).toBe(0);
    const spec = rulesSpec({ rules: [
      { id: 'r1', good: true, keys: ['open:L'], n: 2, c: 0 },
      { id: 'r2', good: false, keys: ['piece:S'], n: 1, c: 1 },
    ] });
    expect(spec).toEqual([{ id: 'r1', good: true, keys: ['open:L'], w: 1 }]);
  });

  it('手ごとに当てはまる心得を、向きごとに確かさの大きいほうで見つける', () => {
    const rules = [
      { id: 'a', good: true, keys: ['open:L'], w: 0.5 },
      { id: 'b', good: true, keys: ['open:L', 'piece:P'], w: 1 },
      { id: 'c', good: false, keys: ['piece:S'], w: 1 },
    ];
    const hits = ruleMatches(rules, S, ['9c9d', '7a7b', '5a4b']);
    expect(hits.get('9c9d')?.good?.id).toBe('b');
    expect(hits.get('7a7b')?.bad?.id).toBe('c');
    expect(hits.has('5a4b')).toBe(false);
  });

  it('よくない手の心得は、最善との差が確かさ×120点以内の手だけで避ける', () => {
    const rules = [{ id: 'c', good: false, keys: ['piece:S'], w: 1 }];
    const near = pickByRules({ sfen: S, rules, best: '5a4b', base: '7a7b', legal: ['7a7b', '5a4b', '3c3d'], score: () => new Map([['5a4b', 0], ['3c3d', -50]]) });
    expect(near).toEqual({ move: '5a4b', rule: 'c', good: false, base: '7a7b' });
    const far = pickByRules({ sfen: S, rules, best: '7a7b', legal: ['7a7b', '3c3d'], score: () => new Map([['7a7b', 0], ['3c3d', -RULE_BAD_MARGIN - 1]]) });
    expect(far).toBeNull();
  });

  it('いい手の心得は、差が確かさ×60点以内なら合う手を選び、離れていれば選ばない', () => {
    const rules = [{ id: 'b', good: true, keys: ['open:L', 'piece:P'], w: 0.5 }];
    const pick = (gap) => pickByRules({ sfen: S, rules, best: '7a7b', legal: ['7a7b', '9c9d'], score: () => new Map([['7a7b', 0], ['9c9d', -gap]]) });
    expect(pick(29)?.move).toBe('9c9d');
    expect(pick(31)).toBeNull();
  });

  it('考え方に心得を渡すと、心得を使わずに考えた手を残して選び直す', () => {
    const plain = think(null);
    expect(plain?.stage).not.toBe('rule');
    const good = think([{ id: 'r1', good: true, keys: ['open:L', 'piece:P'], w: 1 }]);
    expect(good?.stage).toBe('rule');
    expect(['9c9d', '1c1d']).toContain(good?.move);
    expect(good?.base).toBe(plain?.move);
    const plainKeys = ruleMatches([{ id: 'x', good: false, keys: ['piece:S'], w: 1 }], S, [plain?.move ?? '']);
    if (plainKeys.size) {
      const avoid = think([{ id: 'r2', good: false, keys: ['piece:S'], w: 1 }]);
      expect(avoid?.reason).toBe('rule-avoid');
      expect(avoid?.move).not.toBe(plain?.move);
    }
  });

  it('観戦した局で使った心得と裏目を数え、検討の一覧と一言にする', () => {
    const book = { rules: [{ id: 'r1', good: true, keys: ['open:L', 'piece:P'], sfen: S, usi: '9c9d', n: 2, c: 0, g: '', t: 0, picked: true }] };
    const entries = [
      { move: '9c9d', eval: 0, d: { s: 'rule', r: 'rule', g: 'r1', v: 1, b: '7a7b', u: 1 } },
      { move: '2g2f', eval: 0 },
    ];
    const tally = noteRuleGame(book, entries);
    expect(tally).toEqual({ used: 1, changed: 1, backfired: 1 });
    expect(ruleRows(book)[0]).toMatchObject({ used: 1, backfired: 1 });
    expect(thoughtLine(entries[0])).toBe('心得どおりに指します');
    const note = ruleNote(entries, 1, book.rules, ruleText, { start: S });
    expect(note?.backfire).toBe(true);
    expect(note?.text).toContain('心得が裏目に');
    expect(note?.text).toContain('7二銀');
    const rows = reviewRows(entries, 'white', { sfen: S });
    expect(rows[0].rule).toBe('backfire');
    expect(rows[1].rule).toBe('');
  });

  it('観戦の「心得どおり！」の帯は1局の2手目から小さくなる', () => {
    const tracker = createWatchWaza();
    const first = watchRuleStep(tracker, { usi: '9c9d', name: 'ひかり' });
    const second = watchRuleStep(tracker, { usi: '1c1d', name: 'ひかり', good: false });
    expect(first.cutin.badge).toBe('心得どおり！');
    expect(first.cutin.kindLabel).toBe('ひかりの心得');
    expect(second.cutin.kindLabel).toBe('ひかりの心得で避けた');
    expect(first.cutin.size).toBe('big');
    expect(second.cutin.size).not.toBe('big');
  });
});
