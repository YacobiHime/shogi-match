import { afterEach, describe, expect, it } from 'vitest';
import { normalizeMyOpening, registerMyOpenings } from '../opening/my-openings.mjs';
import { openingPlanMove } from '../relay/relay-game.mjs';
import { appendUsiMove, createGameRecord, enumerateLegalMoves } from '../../board/game-state';
import { mirrorUsiMove } from '../opening/opening-guide.mjs';
import { createFormationState } from '../opening/formation-tracker.mjs';
import { thoughtLine } from './disciple-review.mjs';
import { BRANCHES_MAX, LINE_MAX, LINE_MIN, branchLimit, bookRows, learnedBranches, chooseBookCard, lineLimit, masterCardId, planCard, planSpec } from './disciple-plans.mjs';
import { createDiscipleRun, discipleView, teachMasterOpening } from './disciple-run.mjs';

// docs/design/custom-opening-design.mdの12章。師匠の定跡を弟子に教え、たどれる手数は作戦の能力値と熟練度で決まる。
const OPENING = /** @type {any} */ (normalizeMyOpening({
  id: 'my-test-0002', kind: 'strategy', label: '師匠の棒銀', blackMoves: ['2g2f', '2f2e', '3i3h', '3h2g', '2g2f'], rookStyle: 'static',
}));

afterEach(() => registerMyOpenings([]));

describe('師匠の定跡を弟子に教える', () => {
  it('たどれる手数は、作戦の能力値と熟練度で増え、上限と下限がある', () => {
    expect(lineLimit(12, 10)).toBe(7);
    expect(lineLimit(30, 50)).toBe(13);
    expect(lineLimit(49, 100)).toBe(21);
    expect(lineLimit(30, 80)).toBeGreaterThan(lineLimit(30, 10));
    expect(lineLimit(40, 10)).toBeGreaterThan(lineLimit(20, 10));
    expect(lineLimit(0, 0)).toBe(LINE_MIN);
    expect(lineLimit(999, 999)).toBeLessThanOrEqual(LINE_MAX);
  });

  it('本局の作戦は、たどれる手数を定跡の窓にする(囲いの続きを組むときは広いまま)', () => {
    const card = planCard('shiken+mino');
    expect(planSpec(card, { limit: 9 })?.window).toEqual({ ply: 20, own: 9 });
    expect(planSpec(card)?.window).toBeNull();
    expect(planSpec(card, { steps: 1, limit: 9 })?.window?.own).toBeGreaterThan(9);
  });

  it('師匠の定跡は登録したときだけカードになり、作戦帳に入れて選ばれる', () => {
    expect(planCard(masterCardId(OPENING.id))).toBeNull();
    registerMyOpenings([OPENING]);
    const card = planCard(masterCardId(OPENING.id));
    expect(card).toMatchObject({ strategyId: OPENING.id, tier: 'master', vs: 'both', label: '師匠の棒銀', moves: 5 });

    const run = createDiscipleRun({ seed: 3, discipleId: 'minato' });
    const { state, text } = teachMasterOpening(run, OPENING.id);
    expect(text).toMatch(/師匠の棒銀/);
    expect(state.planBook.cards[masterCardId(OPENING.id)]).toBeTruthy();
    // 同じ定跡は2度教えない。
    expect(teachMasterOpening(state, OPENING.id).text).toBe('');
    const view = discipleView(state);
    expect(view?.book.taught).toContain(OPENING.id);
    const row = bookRows(state.planBook, 30).find(({ id }) => id === masterCardId(OPENING.id));
    expect(row).toMatchObject({ moves: 5, line: lineLimit(30, 10) });
    const picked = chooseBookCard(state.planBook, { cardId: masterCardId(OPENING.id) });
    expect(picked?.id).toBe(masterCardId(OPENING.id));
    expect(planSpec(picked, { limit: 3 })).toMatchObject({ strategyId: OPENING.id, window: { own: 3 } });

    // 師匠が定跡を消すと、カードは使えなくなる(作戦帳の記録は残る)。
    registerMyOpenings([]);
    expect(planCard(masterCardId(OPENING.id))).toBeNull();
    expect(bookRows(state.planBook, 30).some(({ id }) => id === masterCardId(OPENING.id))).toBe(false);
  });
});

// 14章。よく来る分かれから順に覚え、相手がその手を指したら分かれの手順へ移る。
const BRANCHED = /** @type {any} */ (normalizeMyOpening({
  id: 'my-test-0003', kind: 'strategy', label: '分かれの棒銀', blackMoves: ['2g2f', '2f2e', '3i3h', '3h2g', '2g2f'], rookStyle: 'static',
  branches: [
    { after: 1, reply: '3c3d', share: 0.2, moves: ['7g7f', '2f2e', '3i4h'], opponent: [] },
    { after: 1, reply: '4a3b', share: 0.5, moves: ['4i5h', '2f2e'], opponent: [] },
    { after: 2, reply: '8d8e', share: 0.3, moves: ['8h7g'], opponent: [] },
  ],
}));

/** 並べた手のあとの、作戦の手。 */
function planned(spec, side, moves, sideAt) {
  const record = createGameRecord();
  for (const usi of moves) if (!appendUsiMove(record, usi)) throw new Error(`指せない: ${usi}`);
  return openingPlanMove({
    plans: { [side]: spec }, side, ply: moves.length, record, moves,
    legal: enumerateLegalMoves(record.position).map(({ usi }) => usi), formations: createFormationState(), lastCapture: false, ...(sideAt ? { sideAt } : {}),
  });
}

describe('弟子が分かれまで覚える', () => {
  it('覚える数は作戦の能力値と熟練度で増え、よく来る分かれから使える', () => {
    expect([branchLimit(12, 10), branchLimit(20, 20), branchLimit(30, 50), branchLimit(49, 100)]).toEqual([0, 2, 4, BRANCHES_MAX]);
    registerMyOpenings([BRANCHED]);
    const card = planCard(masterCardId(BRANCHED.id));
    expect(planSpec(card, { limit: 12, branches: 0 })).not.toHaveProperty('line');
    const one = planSpec(card, { limit: 12, branches: 1 });
    expect(one.line.branches.map(({ reply }) => reply)).toEqual(['4a3b']);
    expect(planSpec(card, { limit: 12, branches: 9 }).line.branches).toHaveLength(3);
    // 公式の定跡には分かれがない。
    expect(planSpec(planCard('shiken+mino'), { limit: 12, branches: 8 })).not.toHaveProperty('line');
  });

  it('相手が分かれの手を指したら、その手順で指す。知らない分かれでは基本の手順のまま', () => {
    registerMyOpenings([BRANCHED]);
    const card = planCard(masterCardId(BRANCHED.id));
    const knows = planSpec(card, { limit: 12, branches: 3 });
    const none = planSpec(card, { limit: 12, branches: 0 });
    expect(planned(knows, 'black', ['2g2f', '4a3b'])).toBe('4i5h');
    expect(planned(none, 'black', ['2g2f', '4a3b'])).toBe('2f2e');
    expect(planned(knows, 'black', ['2g2f', '4a3b', '4i5h', '8c8d'])).toBe('2f2e');
    // 指し終えたら、基本の手順には戻らず、弟子が自分で考える。
    expect(planned(knows, 'black', ['2g2f', '4a3b', '4i5h', '8c8d', '2f2e', '8d8e'])).toBeNull();
    // 分かれにない手なら基本の手順。2手目のあとの分かれにも入れる。
    expect(planned(knows, 'black', ['2g2f', '8c8d'])).toBe('2f2e');
    expect(planned(knows, 'black', ['2g2f', '8c8d', '2f2e', '8d8e'])).toBe(null);
  });

  it('後手では手を反転して使い、駒落ちのように上手から指すときも手番を取り違えない', () => {
    registerMyOpenings([BRANCHED]);
    const knows = planSpec(planCard(masterCardId(BRANCHED.id)), { limit: 12, branches: 3 });
    // 後手番: 相手の初手のあと、自分の1手目、相手の分かれの手。
    expect(planned(knows, 'white', ['1g1f', mirrorUsiMove('2g2f'), mirrorUsiMove('4a3b')])).toBe(mirrorUsiMove('4i5h'));
    expect(planned(knows, 'white', ['1g1f', mirrorUsiMove('2g2f'), mirrorUsiMove('3c3d')])).toBe(mirrorUsiMove('7g7f'));
    // 上手(後手)から指す対局の下手(先手): 相手の初手のあとに自分の1手目。
    const uwateFirst = (index) => (index % 2 ? 'black' : 'white');
    const record = createGameRecord('lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1');
    const moves = ['8c8d', '2g2f', '4a3b'];
    for (const usi of moves) expect(appendUsiMove(record, usi)).toBeTruthy();
    expect(openingPlanMove({
      plans: { black: knows }, side: 'black', ply: 3, record, moves, legal: enumerateLegalMoves(record.position).map(({ usi }) => usi),
      formations: createFormationState(), lastCapture: false, sideAt: uwateFirst,
    })).toBe('4i5h');
  });

  it('作戦帳の行と、熟練度が上がって覚えた知らせ、教えたときの一言、分かれの手の一言', () => {
    registerMyOpenings([BRANCHED]);
    const id = masterCardId(BRANCHED.id);
    const { state, text } = teachMasterOpening(createDiscipleRun({ seed: 3, discipleId: 'minato' }), BRANCHED.id);
    expect(text).toMatch(/分かれ/);
    const book = structuredClone(state.planBook);
    book.cards[id].mastery = 20;
    expect(bookRows(book, 0).find((row) => row.id === id)).toMatchObject({ branches: 1, branchesAll: 3 });
    expect(bookRows(book, 0).find((row) => row.id !== id)).toMatchObject({ branches: 0, branchesAll: 0 });
    expect(learnedBranches(book, id, 0, 19)).toEqual(['相手が3二へ来る分かれを覚えた']);
    expect(learnedBranches(book, id, 0, 20)).toEqual([]);
    expect(thoughtLine({ d: { r: 'book', n: 1 } })).toMatch(/分かれ/);
    expect(thoughtLine({ d: { r: 'book' } })).toBe('定跡どおりに指します');
  });
});
