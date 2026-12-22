import { afterEach, describe, expect, it } from 'vitest';
import { normalizeMyOpening, registerMyOpenings } from '../opening/my-openings.mjs';
import { LINE_MAX, LINE_MIN, bookRows, chooseBookCard, lineLimit, masterCardId, planCard, planSpec } from './disciple-plans.mjs';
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
