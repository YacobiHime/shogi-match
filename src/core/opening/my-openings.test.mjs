import { afterEach, describe, expect, it } from 'vitest';
import { appendUsiMove, createGameRecord, enumerateLegalMoves } from '../../board/game-state';
import {
  MY_OPENINGS_KEY, checkMyOpening, completionCandidates, developableBases, guessMyOpeningKind, guessMyRookStyle,
  loadMyOpenings, makerMoveProblem, makerSfen, myOpeningLine, normalizeMyOpening, registerMyOpenings, saveMyOpenings,
} from './my-openings.mjs';
import { OPENING_STRATEGIES, openingPlanCandidates } from './opening-guide.mjs';
import { openingPlanById, openingPlanFor } from './opening-catalog.mjs';

function newGame() {
  const record = createGameRecord();
  return {
    sfen: () => record.position.sfen,
    legalMoves: () => enumerateLegalMoves(record.position).map(({ usi }) => usi),
    play: (/** @type {string} */ usi) => appendUsiMove(record, usi),
  };
}

const memory = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
};

// 棒銀を2六銀まで(原始棒銀の手順を自分で指したもの)。
const BOUGIN = ['2g2f', '2f2e', '3i3h', '3h2g', '2g2f'];

const make = (extra = {}) => /** @type {any} */ (normalizeMyOpening({
  id: 'my-test-0001', kind: 'strategy', label: 'わたしの棒銀', blackMoves: BOUGIN, rookStyle: 'static', ...extra,
}));

afterEach(() => registerMyOpenings([]));

describe('自作の定跡', () => {
  it('作る盤は自分の駒だけを動かし、相手の陣地・打つ・成るは断る', () => {
    expect(makerMoveProblem([], '7g7f')).toBe('');
    expect(makerSfen(['7g7f'])).toMatch(/ b - 1$/);
    expect(makerMoveProblem(['2g2f', '2f2e', '2e2d'], '2d2c')).toMatch(/陣地/);
    expect(makerMoveProblem([], 'P*5e')).toMatch(/打/);
    expect(makerMoveProblem([], '7g7e')).toMatch(/指せない/);
  });

  it('種類・飛車の向き・完成形を手順から見立てる', () => {
    expect(guessMyOpeningKind(BOUGIN)).toBe('strategy');
    expect(guessMyOpeningKind(['5i4h', '4h3h', '3h2h', '3i3h'])).toBe('castle');
    expect(guessMyRookStyle(['2h6h'])).toBe('ranging');
    expect(guessMyRookStyle(['5i4h', '4h3h', '3h2h'], 'castle')).toBe('ranging');
    expect(completionCandidates(BOUGIN)).toEqual([['2e', 'P'], ['2f', 'S'], ['5i', 'K']]);
  });

  it('保存して読み直せ、壊れた1件は外す', () => {
    const storage = memory();
    saveMyOpenings(storage, [make()]);
    expect(loadMyOpenings(storage).map(({ id }) => id)).toEqual(['my-test-0001']);
    storage.setItem(MY_OPENINGS_KEY, JSON.stringify({ openings: [{ id: 'bad' }, make()] }));
    expect(loadMyOpenings(storage)).toHaveLength(1);
  });

  it('入れると、定跡補助と作戦カードで使える', () => {
    registerMyOpenings([make()]);
    expect(OPENING_STRATEGIES.some(({ id }) => id === 'my-test-0001')).toBe(true);
    const plan = openingPlanById('my:my-test-0001');
    expect(plan?.group).toBe('custom');
    expect(openingPlanFor('my-test-0001', '')?.id).toBe('my:my-test-0001');
    const game = newGame();
    const candidates = openingPlanCandidates({
      strategyId: 'my-test-0001', castleId: '', color: 'black', playedMoves: [], moveHistory: [], legalMoves: game.legalMoves(), currentSfen: game.sfen(),
    });
    expect(candidates[0]?.usi).toBe('2g2f');
    registerMyOpenings([]);
    expect(OPENING_STRATEGIES.some(({ id }) => id === 'my-test-0001')).toBe(false);
    expect(openingPlanById('my:my-test-0001')).toBeNull();
  });

  it('確かめは、組める定跡を通し、手順と合わない完成形を咎める', () => {
    expect(checkMyOpening(make(), { newGame }).ok).toBe(true);
    const wrong = make({ completionSquares: [['3e', 'S']] });
    const result = checkMyOpening(wrong, { newGame });
    expect(result.ok).toBe(false);
    expect(result.summary).toMatch(/完成形/);
  });

  it('相手の手が分かれと合えば、分かれの手順に替える', () => {
    const opening = make({ branches: [{ after: 2, reply: '3c3d', moves: ['3i4h'], opponent: [] }] });
    expect(myOpeningLine(opening, { ownMoves: ['2g2f', '2f2e'], opponentMoves: ['8c8d', '3c3d'] }).branch).toBe(0);
    expect(myOpeningLine(opening, { ownMoves: ['2g2f', '2f2e'], opponentMoves: ['8c8d', '4a3b'] }).branch).toBe(-1);
    // 後手番は、相手の初手の分だけずれる。
    expect(myOpeningLine(opening, { ownMoves: ['2g2f', '2f2e'], opponentMoves: ['7g7f', '8c8d', '3c3d'], playerFirst: false }).moves).toEqual(['2g2f', '2f2e', '3i4h']);
  });

  it('発展させるもとは、自分の駒だけで最後まで指せる定跡', () => {
    const bases = developableBases();
    expect(bases.some(({ id }) => id === 'shiken')).toBe(true);
    expect(bases.some(({ id }) => id === 'mino')).toBe(true);
    expect(bases.every(({ moves }) => makerSfen(moves))).toBe(true);
  });
});
