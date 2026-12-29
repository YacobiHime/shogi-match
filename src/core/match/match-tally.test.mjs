import { describe, expect, it } from 'vitest';
import { restoreTally, tallySnapshot } from './match-tally.mjs';

describe('1局のあいだに数えている物の控え', () => {
  it('保存して読み直しても、同じ数から続く', () => {
    const now = { formations: new Set(['美濃囲い', '四間飛車']), tesuji: new Set(['fork']), godMoves: 2, tips: [{ id: 'tip-fork', short: '両取り' }], partnerCheck: true, cpuMoves: [{ ply: 11, kind: 'plan', traits: ['attack'] }], study: { research: null } };
    expect(restoreTally(JSON.parse(JSON.stringify(tallySnapshot(now))), 60)).toEqual({
      formations: ['美濃囲い', '四間飛車'], tesuji: ['fork'], godMoves: 2, tips: [{ id: 'tip-fork', short: '両取り' }], partnerCheck: true, cpuMoves: [{ ply: 11, kind: 'plan', traits: ['attack'] }], study: { research: null },
    });
  });

  it('控えのない古い保存や壊れた値は、まだ数えていない対局になる', () => {
    const empty = { formations: [], tesuji: [], godMoves: 0, tips: [], partnerCheck: false, cpuMoves: [], study: null };
    expect(restoreTally(undefined, 10)).toEqual(empty);
    expect(restoreTally({ formations: 'x', tesuji: [1, null, ''], godMoves: -1, tips: [{}, null], partnerCheck: 1, cpuMoves: [{ ply: 40, kind: 'plan' }, null], study: 3 }, 10)).toEqual(empty);
    // 読み切りと相棒のここぞの状態は、そのまま渡す(形の確かめはread-out.mjsとpartner-help.mjs)。
    expect(restoreTally({ partnerHelp: { used: true } }, 10).partnerHelp).toEqual({ used: true });
    expect(restoreTally({ rare: { magic: null } }, 10).rare).toEqual({ magic: null });
    expect(restoreTally({ readOut: { phase: 'broken' } }, 10).readOut).toEqual({ phase: 'broken' });
    expect(restoreTally({ godMoves: 99, formations: ['矢倉', '矢倉'] }, 10)).toMatchObject({ godMoves: 10, formations: ['矢倉'] });
  });
});
