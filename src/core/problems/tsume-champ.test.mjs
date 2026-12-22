import { describe, expect, it } from 'vitest';
import { problemById } from './problem-set.mjs';
import { awardLine, awardTalk, awardText, tsumeAward } from '../events/season-award.mjs';
import {
  CHAMP_DIVISIONS,
  CHAMP_SECTIONS,
  TSUME_CHAMP_KEY,
  champAwardInput,
  champFinal,
  champPraise,
  champStandings,
  champTimeline,
  createChampRun,
  loadChampRecord,
  noteChampResult,
  pickChampProblems,
  recordChampAnswer,
  saveChampRecord,
  sectionPoints,
  sectionResult,
  unsolvedProblems,
} from './tsume-champ.mjs';
import { createRng } from '../events/ryuo/ryuo-random.mjs';
import { CHAMP_DIVISION_IDS, champCardNote } from './tsume-champ-record.mjs';

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** 相手の結果を決めて書き換える(点の計算を確かめるため)。 */
function withCpu(run, sectionIndex, table) {
  const cpu = { ...run.cpu };
  for (const [id, events] of Object.entries(table)) {
    cpu[id] = cpu[id].map((list, index) => (index === sectionIndex ? events : list));
  }
  return { ...run, cpu };
}

describe('部門と問題', () => {
  it('どの部門も3区間で、枠どおりの手数の問題を重ねずに選ぶ', () => {
    for (const division of CHAMP_DIVISIONS) {
      for (let seed = 1; seed <= 30; seed += 1) {
        const problems = pickChampProblems(division.id, createRng(seed));
        expect(problems).toHaveLength(CHAMP_SECTIONS.length);
        const ids = problems.flat();
        expect(new Set(ids).size).toBe(ids.length);
        problems.forEach((list, sectionIndex) => {
          expect(list).toHaveLength(division.slots[sectionIndex].length);
          const plies = list.map((id) => problemById(id).plies);
          expect([...plies].sort((a, b) => a - b)).toEqual(plies);
          const allowed = division.slots[sectionIndex].flatMap(([, list]) => list);
          for (const value of plies) expect(allowed).toContain(value);
        });
      }
    }
  });

  it('初級戦の1問目は1手詰め', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const run = createChampRun({ division: 'beginner', seed });
      expect(problemById(run.problems[0][0]).plies).toBe(1);
    }
  });

  it('チャンピオン戦は図巧を使い、善彦と羽音と棋士2人が出る', () => {
    const run = createChampRun({ division: 'champion', seed: 5 });
    expect(run.problems.flat().some((id) => id.startsWith('zukou-'))).toBe(true);
    const ids = run.players.map((player) => player.id);
    expect(ids).toEqual(expect.arrayContaining(['you', 'yoshihiko', 'hanane']));
    expect(ids).toHaveLength(5);
  });

  it('名簿があれば、レーティングの高い棋士を選ぶ(善彦と羽音を除く)', () => {
    const roster = { players: {
      yoshihiko: { id: 'yoshihiko', name: '天鷺善彦', rating: 2200 },
      a: { id: 'a', name: '甲', rating: 1900, dan: '九段' },
      b: { id: 'b', name: '乙', rating: 1800, dan: '八段' },
      c: { id: 'c', name: '丙', rating: 1500 },
    } };
    const run = createChampRun({ division: 'champion', seed: 5, roster });
    expect(run.players.map((player) => player.name)).toEqual(expect.arrayContaining(['甲', '乙']));
    expect(run.players.map((player) => player.name)).not.toContain('丙');
  });

  it('同じ種なら同じ大会になる', () => {
    expect(createChampRun({ division: 'general', seed: 9 })).toEqual(createChampRun({ division: 'general', seed: 9 }));
  });

  it('相手の解く時刻は区間の中で増えていき、強い相手ほど速い', () => {
    let fast = 0;
    let slow = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const run = createChampRun({ division: 'champion', seed });
      for (const lists of Object.values(run.cpu)) {
        for (const list of lists) list.reduce((before, event) => (expect(event.ms).toBeGreaterThan(before), event.ms), 0);
      }
      fast += run.cpu.yoshihiko[2].at(-1).ms;
      slow += run.cpu[run.players[3].id][2].at(-1).ms;
    }
    expect(fast).toBeLessThan(slow);
  });
});

describe('区間の点', () => {
  const base = createChampRun({ division: 'beginner', seed: 3 });
  const [p1, p2, p3, p4] = base.players.slice(1).map((player) => player.id);

  it('早解きは解けた順の点が入る', () => {
    let run = withCpu(base, 0, {
      [p1]: [{ ms: 5000, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }],
      [p2]: [{ ms: 7000, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }],
      [p3]: [{ ms: 999999, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }],
      [p4]: [{ ms: 999999, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }, { ms: 999999, wrong: false, result: 'solved' }],
    });
    run = recordChampAnswer(run, 0, 0, { result: 'solved', ms: 3000 });
    const rows = Object.fromEntries(sectionPoints(run, 0).map((row) => [row.id, row.points]));
    expect(rows.you).toBe(15);
    expect(rows[p1]).toBe(13);
    expect(rows[p2]).toBe(12);
    expect(rows[p3]).toBe(0);
    // 途中の時刻では、まだ解いていない人の点は入らない。
    const early = Object.fromEntries(sectionPoints(run, 0, 6000).map((row) => [row.id, row.points]));
    expect(early[p2]).toBe(0);
    expect(early[p1]).toBe(13);
  });

  it('連続は続けた数を掛け、間違えると元に戻る。ヒントは半分', () => {
    let run = base;
    run = recordChampAnswer(run, 1, 0, { result: 'solved', ms: 10000 });
    run = recordChampAnswer(run, 1, 1, { result: 'solved', ms: 20000 });
    run = recordChampAnswer(run, 1, 2, { result: 'solved', ms: 30000 });
    expect(sectionPoints(run, 1).find((row) => row.id === 'you').points).toBe(10 + 20 + 30);
    run = recordChampAnswer(run, 1, 2, { result: 'solved', ms: 30000, wrongs: 1 });
    expect(sectionPoints(run, 1).find((row) => row.id === 'you').points).toBe(10 + 20 + 10);
    run = recordChampAnswer(run, 1, 1, { result: 'skipped', ms: 20000 });
    run = recordChampAnswer(run, 1, 2, { result: 'solved', ms: 30000, hint: true });
    expect(sectionPoints(run, 1).find((row) => row.id === 'you').points).toBe(10 + 0 + 5);
  });

  it('読み切りは1問30点、間違えたら0点', () => {
    let run = recordChampAnswer(base, 2, 0, { result: 'solved', ms: 10000 });
    run = recordChampAnswer(run, 2, 1, { result: 'failed', ms: 20000 });
    const row = sectionPoints(run, 2).find((item) => item.id === 'you');
    expect(row.points).toBe(30);
    expect(row.marks).toEqual(['solved', 'miss']);
  });

  it('時間を過ぎた相手の解答は数えない', () => {
    const limit = CHAMP_DIVISIONS[0].limitMs;
    const run = withCpu(base, 2, { [p1]: [{ ms: limit - 1, wrong: false, result: 'solved' }, { ms: limit + 1, wrong: false, result: 'solved' }] });
    expect(sectionPoints(run, 2).find((row) => row.id === p1).points).toBe(30);
  });

  it('区間の順位でボーナスが入り、同じ点は同じ順位', () => {
    const rows = sectionResult(createChampRun({ division: 'general', seed: 2 }), 0);
    for (const row of rows) {
      expect(row.rank).toBe(1 + rows.filter((other) => other.points > row.points).length);
      expect(row.bonus).toBe([10, 6, 3, 1][row.rank - 1] ?? 0);
    }
  });
});

describe('結果', () => {
  it('合計は区間の点とボーナスの和で、順位の順に並ぶ', () => {
    let run = createChampRun({ division: 'beginner', seed: 11 });
    run.problems.forEach((list, sectionIndex) => list.forEach((_, index) => {
      run = recordChampAnswer(run, sectionIndex, index, { result: 'solved', ms: 1000 * (index + 1) });
    }));
    const final = champFinal(run);
    for (const row of final.rows) {
      expect(row.total).toBe(row.sections.reduce((sum, item) => sum + item.points + item.bonus, 0));
    }
    expect(final.rows.map((row) => row.total)).toEqual([...final.rows.map((row) => row.total)].sort((a, b) => b - a));
    expect(final.solved).toBe(final.count);
    expect(final.rank).toBe(1);
    expect(unsolvedProblems(run)).toEqual([]);
  });

  it('いまの合計は、終わった区間のボーナスといまの区間の途中の点', () => {
    const run = createChampRun({ division: 'general', seed: 4 });
    const after = champStandings(run, 1, 0);
    const first = sectionResult(run, 0);
    for (const row of after) {
      const item = first.find((other) => other.id === row.id);
      expect(row.total).toBe(item.points + item.bonus);
    }
  });

  it('記録の帯は区間ごとに5人の線を持ち、解けなかった問題を解き直せる', () => {
    let run = createChampRun({ division: 'beginner', seed: 6 });
    run = recordChampAnswer(run, 0, 0, { result: 'solved', ms: 4000 });
    run = recordChampAnswer(run, 0, 1, { result: 'skipped', ms: 9000 });
    const timeline = champTimeline(run);
    expect(timeline).toHaveLength(3);
    expect(timeline[0].lanes).toHaveLength(5);
    expect(timeline[0].lanes.find((lane) => lane.you).events).toEqual([
      { index: 0, ms: 4000, result: 'solved' },
      { index: 1, ms: 9000, result: 'skipped' },
    ]);
    const unsolved = unsolvedProblems(run);
    expect(unsolved[0]).toEqual({ id: run.problems[0][1], sectionIndex: 0, problemIndex: 1 });
    expect(unsolved).toHaveLength(run.problems.flat().length - 1);
  });

  it('ほめる一言は手数と時間を言う', () => {
    let run = createChampRun({ division: 'beginner', seed: 1 });
    run = recordChampAnswer(run, 0, 0, { result: 'solved', ms: 1000 });
    expect(champPraise(run, 0, 0, 1000)).toMatch(/^1手詰めを1\.0秒。いちばんに解けたよ！$/);
    run = recordChampAnswer(run, 1, 0, { result: 'solved', ms: 1000 });
    run = recordChampAnswer(run, 1, 1, { result: 'solved', ms: 2000 });
    expect(champPraise(run, 1, 1, 1000)).toContain('2問続けて正解、1問20点');
  });
});

describe('記録と賞状', () => {
  it('自己ベストと優勝の回数を残す', () => {
    const storage = memoryStorage();
    let record = loadChampRecord(storage);
    let noted = noteChampResult(record, { division: 'beginner', total: 120, rank: 2 });
    expect(noted.newBest).toBe(true);
    record = noted.record;
    noted = noteChampResult(record, { division: 'beginner', total: 100, rank: 1 });
    expect(noted.newBest).toBe(false);
    saveChampRecord(storage, noted.record);
    expect(loadChampRecord(storage)).toEqual({ runs: 2, divisions: { beginner: { best: 120, wins: 1, played: 2 } } });
    expect(champCardNote(noted.record)).toBe('初級戦 優勝1回');
    expect(champCardNote({ runs: 0, divisions: {} })).toBe('5人で同時に解く');
    expect(CHAMP_DIVISION_IDS).toEqual(CHAMP_DIVISIONS.map(({ id }) => id));
    storage.setItem(TSUME_CHAMP_KEY, '{oops');
    expect(loadChampRecord(storage)).toEqual({ runs: 0, divisions: {} });
  });

  it('3位までに賞状。チャンピオン戦の優勝は金', () => {
    const run = createChampRun({ division: 'champion', seed: 1 });
    const final = { ...champFinal(run), rank: 1, total: 150, solved: 6, count: 8 };
    const input = champAwardInput(run, final, 4);
    expect(input.grade).toBe('gold');
    const award = tsumeAward(input, { playerName: '歩夢', at: Date.UTC(2026, 11, 12) });
    expect(award.id).toBe('tsume-4');
    expect(awardLine(award)).toBe('詰将棋解答選手権 チャンピオン戦 優勝（150点）');
    expect(awardText(award).body).toContain('八問中六問を解き、百五十点を挙げて優勝');
    expect(awardTalk(award)).toContain('優勝');
    expect(champAwardInput(run, { ...final, rank: 4 }, 5)).toBeNull();
    expect(champAwardInput(createChampRun({ division: 'general', seed: 1 }), { ...final, rank: 3 }, 6).grade).toBe('fight');
  });
});

describe('優勝の称号とノートの記録(21-7)', () => {
  it('優勝した部門だけ称号。所属を上書きしない重さ', async () => {
    const { champTitle, champTitles, champNoteRows, longMateWins } = await import('./tsume-champ-record.mjs');
    expect(champTitle('general', 0)).toBeNull();
    expect(champTitle('champion', 2)).toMatchObject({ id: 'tsume-champ-champion', label: '詰将棋選手権チャンピオン戦優勝', detail: '詰将棋解答選手権のチャンピオン戦で優勝（通算2回）' });
    expect(champTitle('champion', 1).rank).toBeLessThan(8);
    const record = { runs: 4, divisions: { beginner: { best: 120, wins: 2, played: 3 }, general: { best: 90, wins: 0, played: 1 } } };
    expect(champTitles(record).map(({ id }) => id)).toEqual(['tsume-champ-beginner']);
    expect(champNoteRows(record).map(({ id }) => id)).toEqual(['general', 'beginner']);
    expect(longMateWins(record)).toBe(0);
    expect(longMateWins({ runs: 1, divisions: { general: { best: 1, wins: 1, played: 1 } } })).toBe(1);
  });
});
