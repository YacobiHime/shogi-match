import { describe, expect, it } from 'vitest';
import { AIM_MAX_MS, aimArrows, aimPosition, aimSearchSettings } from './aim-view.mjs';
import { getMateCheckSearchSettings } from './match-assists.mjs';

const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';

describe('相手の狙い(docs/design/weekly-festival-design.mdの10-3)', () => {
  it('読む局面は、手番だけを入れ替える。王手されているときと、読めない局面では読まない', () => {
    expect(aimPosition(START)).toBe(START.replace(' b ', ' w '));
    expect(aimPosition('4k4/9/9/9/4r4/9/9/9/4K4 b - 1')).toBeNull();
    expect(aimPosition('こわれた局面')).toBeNull();
  });

  it('読む量は、詰めろの確かめの2倍まで、最長0.3秒', () => {
    for (const mobile of [true, false]) {
      const settings = aimSearchSettings(mobile);
      expect(settings.nodes).toBe(getMateCheckSearchSettings(mobile).nodes * 2);
      expect(settings.maxTimeMs).toBeLessThanOrEqual(AIM_MAX_MS);
      expect(settings.multiPv).toBe(1);
    }
    expect(aimSearchSettings(false, 3).multiPv).toBe(3);
  });

  it('いちばんの手だけを、相手の色の矢印にする。3本なら順位が付く', () => {
    const candidates = [{ rank: 2, move: '2h2d' }, { rank: 1, move: '8h2b+' }, { rank: 3, move: 'P*5e' }, { rank: 4, move: '7g7f' }];
    expect(aimArrows(candidates, 'white')).toEqual([{ usi: '8h2b+', color: 'black' }]);
    expect(aimArrows(candidates, 'black', 3)).toEqual([
      { usi: '8h2b+', color: 'white', rank: 1 }, { usi: '2h2d', color: 'white', rank: 2 }, { usi: 'P*5e', color: 'white', rank: 3 },
    ]);
  });

  it('投了・勝ち宣言や、順位のない候補は出さない', () => {
    expect(aimArrows([{ rank: 1, move: 'resign' }, { rank: 2, move: 'win' }, { move: '7g7f' }], 'black')).toEqual([]);
    expect(aimArrows([], 'black')).toEqual([]);
    // 同じ手が2度出ても、矢印は1本。1本だけなら順位は付けない。
    expect(aimArrows([{ rank: 1, move: '7g7f' }, { rank: 2, move: '7g7f' }], 'white', 3)).toEqual([{ usi: '7g7f', color: 'black' }]);
  });
});
