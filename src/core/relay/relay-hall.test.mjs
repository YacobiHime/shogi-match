import { describe, expect, it } from 'vitest';
import {
  HALL_GUESTS, HALL_LIMIT, HALL_ROUNDS, YOU, addHallRound, drawText, endHall, hallAnswers, hallDraw, hallGameLabel, hallGuests, hallMarks, hallOf, hallOpens,
  hallQuote, hallRoundIndex, readHalls,
} from './relay-hall.mjs';
import { QUIZ_KEY, loadQuiz, quizChoices, quizSpots, saveQuiz, scoreQuiz } from './relay-fun.mjs';
import { SHOGI_FANS } from '../../data/shogi-fans.mjs';
import { HALL_GUEST_LINES } from '../../data/hall-lines.mjs';
import { KIFU_DEX_GAMES } from '../../data/kifu-dex-games.mjs';
import { appendUsiMove, createGameRecord } from '../../board/game-state';

const memory = (seed = {}) => {
  const data = new Map(Object.entries(seed));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};
const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';

/** 実戦の棋譜の、会の問い(次の一手)になる局面。 */
let realCache = null;
function realRounds() {
  if (realCache) return realCache;
  const list = [];
  for (const game of KIFU_DEX_GAMES) {
    const record = createGameRecord(game.sfen);
    const moves = game.usi.split(' ');
    const sfens = [record.position.sfen];
    for (const usi of moves) {
      appendUsiMove(record, usi);
      sfens.push(record.position.sfen);
    }
    const entries = moves.map((move) => ({ move, eval: 0, best: '', loss: 0 }));
    for (const spot of quizSpots({ entries, sfens })) {
      if (spot.kind !== 'move') continue;
      const actual = moves[spot.ply];
      list.push({ key: game.id, ply: spot.ply + 1, sfen: sfens[spot.ply], actual, choices: quizChoices({ sfen: sfens[spot.ply], actual, seed: `${game.id}:${spot.ply + 1}` }) });
    }
  }
  realCache = list;
  return list;
}

describe('会を開く中継', () => {
  it('竜王戦・名人戦・棋士の1年・高校の団体戦。自分の対局と解説の仕事では開かず、分身の対局では開く', () => {
    expect(hallOpens({ key: 'a', event: 'ryuo' })).toBe(true);
    expect(hallOpens({ key: 'a', event: 'meijin', tags: { self: true } })).toBe(true);
    expect(hallOpens({ key: 'a', event: 'ryuo', tags: { mine: true } })).toBe(false);
    expect(hallOpens({ key: 'a', event: 'ryuo' }, { job: { quizzes: 6 } })).toBe(false);
    expect(hallOpens({ key: 'a', event: 'team' })).toBe(true);
    expect(hallOpens({ key: 'a', event: 'team', tags: { mine: true } })).toBe(false);
    expect(hallOpens({ key: 'a', event: 'pro-year', kind: 'finals' })).toBe(true);
    // 大盤解説の仕事・勝負どころから指す局の下ごしらえ・自分の対局。
    expect(hallOpens({ key: 'a', event: 'pro-year' }, { job: { quizzes: 5 } })).toBe(false);
    expect(hallOpens({ key: 'a', event: 'pro-year', kind: 'cut' })).toBe(false);
    expect(hallOpens({ key: 'a', event: 'pro-year', tags: { mine: true } })).toBe(false);
    // 師匠の1年(弟子を見守る場)など、ほかの中継。
    for (const event of ['disciple', 'kenshukai', 'shoreikai', 'toString', '', undefined]) expect(hallOpens({ key: 'a', event }), event).toBe(false);
    expect(hallOpens({ key: '', event: 'ryuo' })).toBe(false);
    expect(hallOpens(null)).toBe(false);
  });
});

describe('色紙に書く対局の名前', () => {
  it('棋戦の名前を付け、もう入っていれば重ねない', () => {
    expect(hallGameLabel({ event: 'ryuo', label: '6組 決勝' })).toBe('竜王戦 6組 決勝');
    expect(hallGameLabel({ event: 'meijin', label: '名人戦七番勝負 第3局' })).toBe('名人戦七番勝負 第3局');
    expect(hallGameLabel({ event: 'pro-year', label: '名人戦第3局' })).toBe('棋士の1年 名人戦第3局');
    expect(hallGameLabel({ event: 'team', label: '県大会 決勝 主将戦' })).toBe('団体戦 県大会 決勝 主将戦');
    expect(hallGameLabel({ event: 'ryuo' })).toBe('竜王戦');
  });
});

describe('会場のお客さん', () => {
  it('対局ごとに4人が決まり、8人みなに出番がある', () => {
    const seen = new Set();
    for (let index = 0; index < 40; index += 1) {
      const guests = hallGuests(`ryuo:${index}`);
      expect(guests).toHaveLength(HALL_GUESTS);
      expect(new Set(guests.map(({ id }) => id)).size).toBe(HALL_GUESTS);
      expect(guests).toEqual(hallGuests(`ryuo:${index}`));
      for (const { id, tag } of guests) {
        seen.add(id);
        expect(tag, id).toBeTruthy();
      }
    }
    expect(seen.size).toBe(SHOGI_FANS.length);
  });

  it('癖に合う手があれば、たいていそれを選ぶ。答えはいつ開いても同じ', () => {
    const choices = ['2g2f', '6i7h', '3i4h'];
    const fan = (id) => [{ id }];
    let pawns = 0;
    let solid = 0;
    for (let ply = 1; ply <= 200; ply += 1) {
      const input = { key: 'k', ply, sfen: START, choices, actual: '3i4h' };
      const answer = hallAnswers({ ...input, guests: fan('a-noguchi') })[0];
      expect(hallAnswers({ ...input, guests: fan('a-noguchi') })[0]).toEqual(answer);
      if (answer.usi === '2g2f') pawns += 1;
      if (hallAnswers({ ...input, guests: fan('a-midori') })[0].usi !== '2g2f') solid += 1;
    }
    expect(pawns).toBeGreaterThan(160);
    expect(solid).toBeGreaterThan(160);
  });

  it('候補にない手は選ばない。手を読めない局面でも止まらない', () => {
    const guests = hallGuests('x');
    for (const answer of hallAnswers({ key: 'x', ply: 3, sfen: START, choices: ['2g2f', '7g7f'], actual: '5g5f', guests })) expect(['2g2f', '7g7f']).toContain(answer.usi);
    expect(() => hallAnswers({ key: 'x', ply: 3, sfen: 'こわれた局面', choices: ['2g2f'], actual: '', guests })).not.toThrow();
  });

  it('実戦の局面で、1人ずつの当たる割合が3〜6割におさまる(いつも外す人・当てすぎる人を作らない)', () => {
    const rounds = realRounds();
    expect(rounds.length).toBeGreaterThan(40);
    const tally = new Map(SHOGI_FANS.map(({ id }) => [id, 0]));
    let own = 0;
    for (const round of rounds) {
      for (const answer of hallAnswers({ ...round, guests: [...SHOGI_FANS] })) {
        if (answer.usi === round.actual) tally.set(answer.id, tally.get(answer.id) + 1);
        if (answer.own) own += 1;
      }
    }
    const rates = Object.fromEntries([...tally].map(([id, hits]) => [id, hits / rounds.length]));
    if (process.env.HALL_REPORT) console.log(rounds.length, rates, 'own', own / rounds.length / SHOGI_FANS.length);
    for (const [id, rate] of Object.entries(rates)) {
      expect(rate, id).toBeGreaterThan(0.28);
      expect(rate, id).toBeLessThan(0.65);
    }
  });

  it('一言は、答えた4人のだれか1人。言葉は8人みなにある', () => {
    for (const { id } of SHOGI_FANS) for (const kind of ['own', 'hit', 'miss']) expect(HALL_GUEST_LINES[id][kind].length, `${id}:${kind}`).toBeGreaterThan(0);
    const guests = hallGuests('q');
    const answers = guests.map(({ id }, index) => ({ id, usi: index === 2 ? '2g2f' : '7g7f', own: false }));
    const quote = hallQuote({ key: 'q', ply: 5, guests, answers, actual: '2g2f' });
    expect(quote).toMatchObject({ id: guests[2].id, name: guests[2].name });
    expect(HALL_GUEST_LINES[guests[2].id].hit).toContain(quote.text);
    expect(guests.map(({ id }) => id)).toContain(hallQuote({ key: 'q', ply: 5, guests, answers, actual: '9g9f' }).id);
  });
});

describe('会の進み方と抽選', () => {
  const play = (store, key, rounds) => rounds.reduce((state, hits, index) => addHallRound(state.store, key, { ply: 26 + index * 20, hits }), { store, draw: null });

  it('答えた問いだけ進み、3問目で色紙の行き先が決まる', () => {
    const store = loadQuiz(memory());
    expect(hallRoundIndex(store, 'g')).toBe(0);
    const first = addHallRound(store, 'g', { ply: 26, hits: [YOU] });
    expect(first.draw).toBeNull();
    expect(hallRoundIndex(first.store, 'g')).toBe(1);
    const last = play(store, 'g', [[YOU], ['a-sora'], [YOU, 'a-sora']]);
    expect(last.draw.perfect).toEqual([]);
    expect(last.draw.entrants.sort()).toEqual(['a-sora', YOU]);
    expect(last.draw.entrants).toContain(last.draw.winner);
    expect(hallOf(last.store, 'g')).toMatchObject({ done: true, winners: [last.draw.winner] });
    expect(hallRoundIndex(last.store, 'g')).toBe(-1);
    // 終わった会は、もう進まない(引き直せない)。
    expect(addHallRound(last.store, 'g', { ply: 90, hits: [YOU] })).toEqual({ store: last.store, draw: null });
    expect(hallMarks(hallOf(first.store, 'g'), YOU)).toEqual(['hit', null, null]);
    expect(hallMarks(hallOf(last.store, 'g'), YOU)).toEqual(['hit', 'miss', 'hit']);
  });

  it('3問とも当てた人は抽選なし。残りの当てた人で抽選し、外した人は入らない', () => {
    const { draw, store } = play(loadQuiz(memory()), 'g', [[YOU, 'a-riku'], [YOU], [YOU, 'a-riku', 'a-yui']]);
    expect(draw.perfect).toEqual([YOU]);
    expect(draw.entrants).toEqual(['a-riku', 'a-yui']);
    expect(['a-riku', 'a-yui']).toContain(draw.winner);
    expect(hallOf(store, 'g').winners).toEqual([YOU, draw.winner]);
    const none = play(loadQuiz(memory()), 'g', [[YOU], [YOU], []]);
    expect(none.draw).toEqual({ perfect: [], entrants: [], winner: null });
  });

  it('抽選は、当てた人の中で等しく当たる', () => {
    const rounds = [{ hits: [] }, { hits: [] }, { hits: [YOU, 'a-sora', 'a-midori'] }];
    const count = {};
    for (let index = 0; index < 3000; index += 1) {
      const { winner } = hallDraw({ key: `ryuo:3:final:${index}`, rounds });
      count[winner] = (count[winner] ?? 0) + 1;
    }
    for (const id of [YOU, 'a-sora', 'a-midori']) expect(count[id] / 3000, id).toBeCloseTo(1 / 3, 1);
  });

  it('終局が先に来たら、自分が1つでも当てているときだけ、当てた人で抽選する', () => {
    const one = addHallRound(loadQuiz(memory()), 'g', { ply: 26, hits: [YOU, 'a-sora'] }).store;
    const ended = endHall(one, 'g');
    expect(ended.draw.perfect).toEqual([]);
    expect(ended.draw.entrants.sort()).toEqual(['a-sora', YOU]);
    expect(hallOf(ended.store, 'g').done).toBe(true);
    expect(endHall(ended.store, 'g').draw).toBeNull();
    const missed = endHall(addHallRound(loadQuiz(memory()), 'g', { ply: 26, hits: ['a-sora'] }).store, 'g');
    expect(missed.draw).toBeNull();
    expect(hallOf(missed.store, 'g').done).toBe(true);
    const untouched = loadQuiz(memory());
    expect(endHall(untouched, 'g')).toEqual({ store: untouched, draw: null });
  });

  it('当てものの記録と同じ保存に入り、★と連続は今までどおり数える', () => {
    const storage = memory();
    const next = addHallRound(scoreQuiz(loadQuiz(storage), 'move', true, 2), 'g', { ply: 26, hits: [YOU] }).store;
    saveQuiz(storage, next);
    const back = loadQuiz(storage);
    expect(back.move).toMatchObject({ total: 1, hit: 1, stars: 2, streak: 1 });
    expect(hallRoundIndex(back, 'g')).toBe(1);
    // 前の版の保存(hallがない)でも読める。壊れた会は捨てる。
    expect(loadQuiz(memory({ [QUIZ_KEY]: JSON.stringify({ move: { total: 3, hit: 1, stars: 1, streak: 0, best: 1 } }) })).hall).toEqual({});
    expect(readHalls({ a: null, b: { rounds: [{ ply: 'x' }, { ply: 3, hits: [1, 'you'] }] } })).toEqual({ b: { rounds: [{ ply: 3, hits: ['you'] }], done: false, winners: [] } });
    let many = loadQuiz(memory());
    for (let index = 0; index < HALL_LIMIT + 5; index += 1) many = addHallRound(many, `g${index}`, { ply: 26, hits: [] }).store;
    expect(Object.keys(many.hall)).toHaveLength(HALL_LIMIT);
    expect(many.hall.g0).toBeUndefined();
  });

  it('抽選の1行は、煽らずに事実だけ言う', () => {
    const guests = hallGuests('g');
    const other = guests[0];
    const base = { guests, kishi: '山田太郎' };
    expect(drawText({ ...base, revealed: false, draw: { perfect: [], entrants: [YOU, other.id], winner: other.id } })).toBe('当てた2人の中から、山田太郎が1人を選びます…');
    expect(drawText({ ...base, revealed: true, draw: { perfect: [], entrants: [YOU, other.id], winner: other.id } })).toBe(`色紙は${other.name}さんへ`);
    expect(drawText({ ...base, revealed: true, draw: { perfect: [YOU], entrants: [other.id], winner: other.id } })).toBe(`色紙はあなたと${other.name}さんへ`);
    expect(drawText({ ...base, revealed: true, draw: { perfect: [YOU], entrants: [], winner: null } })).toBe('色紙はあなたへ');
    expect(drawText({ ...base, revealed: true, draw: { perfect: [], entrants: [], winner: null } })).toContain('当てた人がいなかった');
  });

  it('自分が5割当てるとき、色紙が当たるのは1局あたり2〜4割', () => {
    const rounds = realRounds();
    const byGame = new Map();
    for (const round of rounds) byGame.set(round.key, [...(byGame.get(round.key) ?? []), round]);
    let games = 0;
    let wins = 0;
    // 自分の当たり外れは2進数で全部の組を試す(5割)。会場の顔ぶれは鍵を変えて何通りも。
    for (const [key, list] of byGame) {
      if (list.length < HALL_ROUNDS.length) continue;
      for (let variant = 0; variant < 40; variant += 1) {
        const hall = `${key}:${variant}`;
        const guests = hallGuests(hall);
        for (let bits = 0; bits < 8; bits += 1) {
          const answered = list.slice(0, 3).map((round, index) => ({
            hits: [...(bits & (1 << index) ? [YOU] : []), ...hallAnswers({ ...round, key: hall, guests }).filter(({ usi }) => usi === round.actual).map(({ id }) => id)],
          }));
          const draw = hallDraw({ key: `${hall}:${bits}`, rounds: answered });
          games += 1;
          if (draw.perfect.includes(YOU) || draw.winner === YOU) wins += 1;
        }
      }
    }
    if (process.env.HALL_REPORT) console.log('色紙', games, wins / games);
    expect(wins / games).toBeGreaterThan(0.2);
    expect(wins / games).toBeLessThan(0.4);
  });
});
