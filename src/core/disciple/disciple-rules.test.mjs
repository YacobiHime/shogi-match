import { describe, expect, it } from 'vitest';
import { RULE_LIMIT, RULE_LIMIT_MIN, addRule, bestRules, inheritRules, nextRuleSlot, ruleLimit, ruleOverflow, commonKeys, draftRule, forgetRule, narrowRule, narrowSay, nearMisses, ruleExamples, ruleRestate, ruleRows, ruledCount, widenCandidate, widenRule, widenSay } from './disciple-rules.mjs';
import { keyPhrase, keysPhrase, movesMatchKeys } from '../rules/move-effects.mjs';
import { createDiscipleRun, forgetRuleOf, teachRule } from './disciple-run.mjs';
import { ichimonEntry, senpaiFriend } from './disciple-ichimon.mjs';

const EDGE = '4k4/9/9/9/9/P8/9/9/LN2K4 b - 1';

describe('心得帳(52-5 K2)', () => {
  it('札を選ぶと、その札の狭い印だけを覚え、言い直す', () => {
    const draft = draftRule({ sfen: EDGE, usi: '8i9g', good: false, picked: [0] });
    expect(draft?.keys).toEqual(['block:L']);
    expect(draft?.picked).toBe(true);
    expect(ruleRestate(/** @type {any} */ (draft))).toBe('つまり、香の通り道をふさぐのは避けたほうがいいんですね');
  });

  it('札を選ばなければ、全部を合わせたいちばん狭い心得にする', () => {
    const draft = draftRule({ sfen: EDGE, usi: '8i9g', good: false });
    expect(draft?.keys).toEqual(['block:L', 'edge', 'piece:N']);
    expect(draft?.picked).toBe(false);
    expect(draft?.text).toBe('香の通り道をふさぐ、端の筋へ動かす、しかも桂を動かす');
  });

  it('言葉は印ごとに決まり、広い印は駒を言わない', () => {
    expect(keyPhrase('block')).toBe('自分の香・飛車・角の通り道をふさぐ');
    expect(keyPhrase('aim:R')).toBe('相手の飛車に当てる');
    expect(keysPhrase(['check'])).toBe('王手をかける');
  });

  it('前の対局で心得に当てはまる弟子の手を見つける(教えた局面は除く・弟子の手だけ)', () => {
    // 先手が9六歩・9七桂と指す局。後手の手は数えない。
    const game = { id: 'g1', label: '例会', side: 'black', sfen: '4k4/9/9/9/9/9/P8/9/LN2K4 b - 1', entries: [{ move: '9g9f' }, { move: '5a5b' }, { move: '8i9g' }] };
    const found = ruleExamples({ keys: ['block:L'], sfen: '' }, [game]);
    expect(found.map((item) => item.ply)).toEqual([3]);
    expect(movesMatchKeys(found[0].sfen, found[0].usi, ['block:L'])).toBe(true);
    // 教えた局面そのものは見せない。
    expect(ruleExamples({ keys: ['block:L'], sfen: found[0].sfen }, [game])).toEqual([]);
    // 後手の対局は後手の手だけ見る。
    expect(ruleExamples({ keys: ['block:L'], sfen: '' }, [{ ...game, side: 'white' }])).toEqual([]);
  });

  it('同じ心得は例を足し、20を超えたら古い順に忘れる', () => {
    const book = {};
    addRule(book, { good: false, keys: ['block:L'], sfen: EDGE, usi: '8i9g', game: 'g' });
    const again = addRule(book, { good: false, keys: ['block:L'], sfen: EDGE, usi: '8i9g', game: 'h' });
    expect(again?.n).toBe(2);
    expect(addRule(book, { good: true, keys: ['block:L'], sfen: EDGE, usi: '8i9g' })?.id).toBe('r2');
    for (let i = 0; i < RULE_LIMIT + 3; i += 1) addRule(book, { good: false, keys: [`edge${i}`], sfen: EDGE, usi: '8i9g' });
    expect(/** @type {any} */ (book).rules.length).toBe(RULE_LIMIT);
    expect(ruleRows(book)[0].text).toBe('');
    expect(forgetRule(book, ruleRows(book)[0].id)).toBe(true);
  });

  it('育成の状態に書き、1局に3つまで、忘れさせられる', () => {
    let state = createDiscipleRun({ discipleId: 'd1', seed: 1 });
    for (const good of [false, true, false]) {
      const out = teachRule(state, { good, keys: good ? ['edge'] : ['block:L'], sfen: EDGE, usi: '8i9g', game: 'g1' });
      if (out.rule) state = out.state;
    }
    // 同じ心得は例を足すだけ(心得は2つ)だが、1局で教えた回数は3つと数える。
    expect(state.planBook.rules.length).toBe(2);
    expect(ruledCount(state.planBook, 'g1')).toBe(3);
    expect(state.planBook.rules.find((rule) => !rule.good).n).toBe(2);
    expect(teachRule(state, { good: true, keys: ['press'], sfen: EDGE, usi: '8i9g', game: 'g1' }).rule).toBe(null);
    const id = state.planBook.rules[0].id;
    expect(forgetRuleOf(state, id).planBook.rules.some((rule) => rule.id === id)).toBe(false);
  });
});

describe('心得を広げる・狭める(52-6 K3)', () => {
  const NOLANCE = '4k4/9/9/9/9/9/9/9/1N2K4 b - 1';
  const ROOK = '4k4/9/9/9/9/9/9/R8/2S1K4 b - 1';

  it('共通部分は同じ印を残し、駒だけ違う印は広い印にする', () => {
    expect(commonKeys(['block:L', 'edge', 'piece:N'], ['block:R', 'piece:S'])).toEqual(['block', 'piece']);
    expect(commonKeys(['block', 'edge'], ['block:R'])).toEqual(['block']);
    expect(commonKeys(['check'], ['aim:R'])).toEqual([]);
  });

  it('同じ向きの2つめの例で、前の心得を共通部分まで広げる', () => {
    const book = {};
    addRule(book, { good: false, keys: ['block:L', 'edge', 'piece:N'], sfen: EDGE, usi: '8i9g', game: 'g1' });
    const draft = /** @type {any} */ (draftRule({ sfen: ROOK, usi: '7i8h', good: false }));
    const wide = widenCandidate(book, draft);
    expect(wide?.keys).toEqual(['block', 'piece']);
    expect(wide?.wider).toBe(true);
    expect(widenSay(wide, false)).toContain('と合わせると、自分の香・飛車・角の通り道をふさぐ');
    const rule = widenRule(book, /** @type {any} */ (wide).rule.id, wide.keys, { sfen: ROOK, usi: '7i8h', game: 'g2' });
    expect(rule?.keys).toEqual(['block', 'piece']);
    expect(rule?.n).toBe(2);
    expect(rule?.ex?.length).toBe(2);
    expect(ruledCount(book, 'g2')).toBe(1);
  });

  it('「場所」「駒」だけが残るときは広げない。前の心得を含む例は確かめになる', () => {
    const book = {};
    addRule(book, { good: false, keys: ['edge', 'piece:N'], sfen: NOLANCE, usi: '8i9g' });
    expect(widenCandidate(book, { good: false, keys: ['edge', 'piece:S'] })).toBeNull();
    const narrow = {};
    addRule(narrow, { good: false, keys: ['block:L'], sfen: EDGE, usi: '8i9g' });
    const same = widenCandidate(narrow, { good: false, keys: ['block:L', 'edge', 'piece:N'] });
    expect(same?.wider).toBe(false);
    expect(same?.keys).toEqual(['block:L']);
  });

  it('ニアミスで、前の例にあって今の手にない起きたことを条件に足す', () => {
    const book = {};
    addRule(book, { good: false, keys: ['edge', 'piece:N'], sfen: EDGE, usi: '8i9g' });
    const misses = nearMisses(book, { good: true, sfen: NOLANCE, usi: '8i9g' });
    expect(misses.map((miss) => miss.add)).toEqual(['block']);
    expect(narrowSay(misses[0])).toBe('前の心得「端の筋へ動かす、しかも桂を動かす」は、自分の香・飛車・角の通り道をふさぐときに限るんですね');
    expect(narrowRule(book, misses[0].rule.id, misses[0].add)?.keys).toEqual(['edge', 'piece:N', 'block']);
    // 狭めたあとは、香のいない端の桂に当てはまらない。
    expect(nearMisses(book, { good: true, sfen: NOLANCE, usi: '8i9g' })).toEqual([]);
  });

  it('足す起きたことがなければ確かさを下げる', () => {
    const book = {};
    addRule(book, { good: false, keys: ['block:L'], sfen: EDGE, usi: '8i9g' });
    const [miss] = nearMisses(book, { good: true, sfen: EDGE, usi: '8i9g' });
    expect(miss.add).toBeNull();
    expect(narrowRule(book, miss.rule.id, null)?.c).toBe(1);
    expect(ruleRows(book)[0].sure).toBe(0);
  });

  it('育成の状態で、狭めてから広げる', () => {
    let state = createDiscipleRun({ discipleId: 'd1', seed: 1 });
    state = teachRule(state, { good: false, keys: ['block:L', 'edge', 'piece:N'], sfen: EDGE, usi: '8i9g', game: 'g1' }).state;
    const id = /** @type {any} */ (state.planBook).rules[0].id;
    const out = teachRule(state, { good: false, keys: ['block:R', 'piece:S'], sfen: ROOK, usi: '7i8h', game: 'g1', merge: { id, keys: ['block', 'piece'] } });
    expect(out.rule?.keys).toEqual(['block', 'piece']);
    expect(/** @type {any} */ (out.state.planBook).rules.length).toBe(1);
    expect(ruledCount(out.state.planBook, 'g1')).toBe(2);
  });
});

describe('心得を受け継ぐ・覚えておける数(52-9 K6)', () => {
  it('覚えておける数は作戦の能力値で8〜20、次に増える値はちょうど1つ増える', () => {
    expect(ruleLimit(0)).toBe(RULE_LIMIT_MIN);
    expect(ruleLimit(1200)).toBe(RULE_LIMIT);
    expect(ruleLimit(9999)).toBe(RULE_LIMIT);
    expect(ruleLimit(undefined)).toBe(RULE_LIMIT);
    expect(nextRuleSlot(1200)).toBe(null);
    for (const plan of [0, 99, 100, 350, 777, 1150]) {
      const next = /** @type {number} */ (nextRuleSlot(plan));
      expect(ruleLimit(next)).toBe(ruleLimit(plan) + 1);
      expect(ruleLimit(next - 1)).toBe(ruleLimit(plan));
    }
  });

  it('いっぱいのときは、いちばん古い心得を忘れると先に言える', () => {
    const book = {};
    for (let i = 0; i < 3; i += 1) addRule(book, { good: false, keys: [`edge${i}`], sfen: EDGE, usi: '8i9g', limit: 3 });
    expect(/** @type {any} */ (book).rules.length).toBe(3);
    expect(ruleOverflow(book, { good: false, keys: ['press'] }, 3)?.keys).toEqual(['edge0']);
    // 同じ心得なら例が増えるだけで、何も忘れない。
    expect(ruleOverflow(book, { good: false, keys: ['edge1'] }, 3)).toBe(null);
    expect(ruleOverflow(book, { good: false, keys: ['press'] }, 4)).toBe(null);
    addRule(book, { good: false, keys: ['press'], sfen: EDGE, usi: '8i9g', limit: 3 });
    expect(/** @type {any} */ (book).rules.map((rule) => rule.keys[0])).toEqual(['edge1', 'edge2', 'press']);
  });

  it('一門に残す心得は、確かで裏目の少ない心得を、心得どおりの数の多い順に3つまで', () => {
    const book = /** @type {any} */ ({});
    for (const [index, keys] of [['block:L'], ['edge'], ['press'], ['check'], ['aim:R']].entries()) addRule(book, { good: index % 2 === 0, keys, sfen: EDGE, usi: '8i9g' });
    book.rules[0].k = 3;
    book.rules[1].k = 9;
    book.rules[2].c = 1; // 確かさ0は残さない
    book.rules[3].k = 6; book.rules[3].m = 4; book.rules[3].b = 3; // 裏目が多い心得は残さない
    const best = bestRules(book);
    expect(best.map((rule) => rule.keys[0])).toEqual(['edge', 'block:L', 'aim:R']);
    expect(best[0]).toMatchObject({ good: false, hits: 9, sfen: EDGE, usi: '8i9g' });
  });

  it('先輩の心得を出どころ付きで受け継ぎ、同じ心得は確かになり、覚えておける数を超えない', () => {
    const book = /** @type {any} */ ({});
    addRule(book, { good: false, keys: ['block:L'], sfen: EDGE, usi: '8i9g' });
    const inherited = [{ good: false, keys: ['block:L'], sfen: EDGE, usi: '8i9g' }, { good: true, keys: ['press'], sfen: EDGE, usi: '8i9g' }, { good: false, keys: ['edge'] }];
    expect(inheritRules(book, inherited, { from: '湊', limit: 2 })).toBe(2);
    expect(book.rules.length).toBe(2);
    expect(book.rules[0].n).toBe(2);
    expect(book.rules[1]).toMatchObject({ good: true, keys: ['press'], n: 1, c: 0, picked: true, from: '湊' });
    expect(ruleRows(book)[0].from).toBe('湊');
    expect(inheritRules(book, null)).toBe(0);
  });

  it('育て終えた弟子の心得が一門に残り、連れていった次の弟子が受け継ぐ', () => {
    let state = createDiscipleRun({ discipleId: 'd1', seed: 3 });
    state = teachRule(state, { good: false, keys: ['block:L'], sfen: EDGE, usi: '8i9g', game: 'g1' }).state;
    const entry = ichimonEntry({ ...state, end: { kind: 'pro', turn: 10 } });
    expect(entry.rules.map((rule) => rule.keys)).toEqual([['block:L']]);
    const friend = senpaiFriend(entry);
    expect(friend.rules?.length).toBe(1);
    const next = createDiscipleRun({ discipleId: 'd2', seed: 4, team: [friend] });
    expect(next.planBook.rules).toEqual([expect.objectContaining({ keys: ['block:L'], good: false, from: entry.name })]);
    expect(next.log.some((line) => line.text === `${entry.name}の心得を受け継いだ（1つ）`)).toBe(true);
    // 心得のない先輩(前の版の一門)は何も受け継がない。
    expect(senpaiFriend({ ...entry, rules: undefined }).rules).toBe(null);
  });
});
