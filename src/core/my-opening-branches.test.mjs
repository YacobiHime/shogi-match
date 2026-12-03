import { describe, expect, it } from 'vitest';
import { branchGameMoves, growBranches, likelyReplies, sfenAfterMoves } from './my-opening-branches.mjs';
import { MAKER_START_SFEN } from './my-openings.mjs';

describe('自作の定跡の分かれ', () => {
  it('相手の手は、プロの局の数の多い順', () => {
    const after76 = sfenAfterMoves(['7g7f']);
    const replies = likelyReplies(String(after76));
    expect(replies[0]).toMatchObject({ usi: '3c3d', source: 'book' });
    expect(replies.map(({ usi }) => usi)).toContain('8c8d');
  });

  it('基本の手順から、手順が指せなくなる相手の手の分かれを作り、分かれの局面を並べられる', () => {
    // 棒銀の基本の手順。相手が角道を開けたまま8筋を伸ばすと、2四歩の交換や銀の進み方が変わる。
    const main = ['7g7f', '2g2f', '2f2e', '3i3h', '3h2g', '2g2f', '2f1e'];
    const { branches, main: line } = growBranches(main);
    // 基本の手順は、いちばんよく指す相手の手で指せなくなるところまで進む(そこは分かれになる)。
    expect(line.reached).toBeGreaterThanOrEqual(3);
    expect(line.reached).toBeLessThanOrEqual(main.length);
    expect(line.opponent.length).toBe(line.reached - (line.reached === main.length ? 1 : 0));
    for (const branch of branches) {
      expect(branch.after).toBeGreaterThanOrEqual(1);
      expect(branch.after).toBeLessThan(main.length);
      const moves = branchGameMoves(main, line.opponent, branch);
      expect(sfenAfterMoves(moves, MAKER_START_SFEN)).not.toBeNull();
    }
    expect(branches.length).toBeLessThanOrEqual(6);
  }, 60_000);
});
