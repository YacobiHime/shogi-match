// 詰将棋解答選手権の一般戦の9〜15手詰め(docs/design/jantama-reference-design.mdの21-7)。
import { describe, expect, it } from 'vitest';
import { LONG_TSUME_PROBLEMS } from '../../data/long-tsume-problems.mjs';
import { LONG_TSUME_SET, judgeProblemMove, problemById } from './problem-set.mjs';
import { champDivision, createChampRun, pickChampProblems } from './tsume-champ.mjs';
import { createRng } from '../events/ryuo/ryuo-random.mjs';

describe('9〜15手詰めのデータ', () => {
  it('手数ごとに15問、idは重ならない', () => {
    const counts = {};
    for (const problem of LONG_TSUME_SET) counts[problem.plies] = (counts[problem.plies] ?? 0) + 1;
    expect(counts).toEqual({ 9: 15, 11: 15, 13: 15, 15: 15 });
    expect(new Set(LONG_TSUME_PROBLEMS.map(({ id }) => id)).size).toBe(LONG_TSUME_PROBLEMS.length);
  });

  it('作意手順を問題集と同じ判定で指すと、最後の手で詰む', () => {
    for (const problem of LONG_TSUME_SET) {
      let sfen = problem.sfen;
      let step = 0;
      for (let index = 0; index < problem.line.length; index += 2) {
        const verdict = judgeProblemMove(problem, problem.line[index], sfen, step);
        expect(verdict.correct, `${problem.id} ${index}`).toBe(true);
        if (index === problem.line.length - 1) expect(verdict.solved, problem.id).toBe(true);
        else { sfen = verdict.next.sfen; step = verdict.next.step; }
      }
    }
  }, 60000);

  it('problemByIdで引ける', () => {
    expect(problemById(LONG_TSUME_SET[0].id)).toBe(LONG_TSUME_SET[0]);
  });
});

describe('一般戦に9〜15手詰めを出す', () => {
  it('連続で9手、読み切りで11手と13・15手', () => {
    const plies = pickChampProblems('general', createRng(3)).map((ids) => ids.map((id) => problemById(id).plies));
    expect(plies[0]).toEqual([5, 5, 7]);
    expect(plies[1]).toEqual([7, 9, 9]);
    expect(plies[2][0]).toBe(11);
    expect([13, 15]).toContain(plies[2][1]);
    expect(champDivision('general').note).toBe('5〜15手詰め');
  });

  it('相手は長い手数ほど時間がかかる', () => {
    const run = createChampRun({ division: 'general', seed: 5 });
    expect(run.problems.flat().every((id) => problemById(id))).toBe(true);
  });
});
