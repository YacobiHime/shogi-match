import { describe, expect, it } from 'vitest';
import { RULE_LIMIT, addRule, draftRule, forgetRule, ruleExamples, ruleRestate, ruleRows, ruledCount } from './disciple-rules.mjs';
import { keyPhrase, keysPhrase, movesMatchKeys } from './move-effects.mjs';
import { createDiscipleRun, forgetRuleOf, teachRule } from './disciple-run.mjs';

const EDGE = '4k4/9/9/9/9/P8/9/9/LN2K4 b - 1';

describe('心得帳(52-5 K2)', () => {
  it('札を選ぶと、その札の狭い印だけを覚え、言い直す', () => {
    const draft = draftRule({ sfen: EDGE, usi: '8i9g', good: false, picked: [0] });
    expect(draft?.keys).toEqual(['block:L']);
    expect(draft?.picked).toBe(true);
    expect(ruleRestate(/** @type {any} */ (draft))).toBe('つまり、香の通り道をふさぐのがよくないんですね');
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
    // 同じ心得は例を足すだけなので、2つ目の「よくない」は数が増える。
    expect(ruledCount(state.planBook, 'g1')).toBe(2);
    expect(state.planBook.rules.find((rule) => !rule.good).n).toBe(2);
    state = teachRule(state, { good: true, keys: ['check'], sfen: EDGE, usi: '8i9g', game: 'g1' }).state;
    expect(teachRule(state, { good: true, keys: ['press'], sfen: EDGE, usi: '8i9g', game: 'g1' }).rule).toBe(null);
    const id = state.planBook.rules[0].id;
    expect(forgetRuleOf(state, id).planBook.rules.some((rule) => rule.id === id)).toBe(false);
  });
});
