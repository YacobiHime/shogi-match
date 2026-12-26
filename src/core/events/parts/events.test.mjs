import { describe, expect, it } from 'vitest';
import { TOURNAMENT_EVENTS, EVENT_PARTS, activeDifficulty, suspendedMovesOf } from './index.mjs';
import { teamResultLine } from './team.mjs';
import { createSeason, describeSeason } from '../ryuo/ryuo.mjs';
import { createLeague, createMeijinSeason, describeMeijinSeason } from '../meijin.mjs';
import { createRoster } from '../ryuo/ryuo-roster.mjs';
import { createShoreikaiRun, describeShoreikai } from '../shoreikai.mjs';
import { createKenshukaiRun, describeKenshukai } from '../kenshukai.mjs';
import { createTeamRun, emptyTeamCareer, teamRunView } from '../team/team-battle.mjs';
import { createTodayMatch, describeToday } from '../today/today-match.mjs';
import { beginPair, describePair, emptyPairState } from '../pair/pair-cup.mjs';
import { beginWeekly, emptyWeekly, syncWeek } from '../weekly/weekly-match.mjs';
import { beginGonin, emptyGonin, takeCards } from '../gonin/gonin-run.mjs';
import { beginFriendly, emptyFriendly } from '../friendly.mjs';
import { advanceToNextGame, createProYear, proYearView } from '../../pro-year/pro-year.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const settings = { difficulty: 9, scale: 'mini', world: 20 };
const base = { seed: 7, settings, userLevel: 20, userName: 'やこび', roster };
/** 大会ごとの、次の一局が決まっている保存の中身と、その大会の画面が読む形。 */
const STATES = {
  ryuo: () => createSeason({ ...base, no: 1, mode: 'challenge', group: 6, settings: { difficulty: 9, scale: 3, revival: true, world: 20 } }),
  meijin: () => createMeijinSeason({ ...base, no: 1, league: createLeague(roster) }),
  shoreikai: () => ({ run: createShoreikaiRun({ ...base, examRank: 6 }), history: [] }),
  kenshukai: () => ({ run: createKenshukaiRun({ ...base, entryClass: 4 }), history: [] }),
  team: () => ({ ...emptyTeamCareer(), current: createTeamRun({ ...base, format: 'school' }) }),
  'pro-year': () => advanceToNextGame(createProYear({ ...base, fiscalYear: 2026 })),
  today: () => createTodayMatch({ weekday: 6, today: '2026-12-26', roster, world: { difficulty: 9, world: 20 }, userLevel: 20, seed: 7 }),
  pair: () => beginPair(emptyPairState(), { kind: 'cup', partner: 'yakobihime', roster, world: { difficulty: 9, world: 20 }, userLevel: 20, seed: 7 }),
  weekly: () => beginWeekly(syncWeek(emptyWeekly(), { today: '2026-12-23', roster }), { slot: 'even', roster, base: 9, seed: 7 }),
  gonin: () => beginGonin(emptyGonin(), { base: 9, seed: 7 }),
  friendly: () => beginFriendly(emptyFriendly(), { roster, id: Object.values(roster.players).find((member) => !member.story && member.repertoire?.usage).id, settings: { difficulty: 9, world: 20, hintLimit: 3, undoLimit: 3, coachLevel: 'detailed' }, userLevel: 20, seed: 7 }),
};
const VIEWS = {
  ryuo: describeSeason, meijin: describeMeijinSeason, shoreikai: (state) => describeShoreikai(state.run), kenshukai: (state) => describeKenshukai(state.run),
  team: (state) => teamRunView(state.current), 'pro-year': proYearView, today: describeToday, pair: describePair, weekly: (state) => state, gonin: (state) => state.run, friendly: (state) => state.run,
};
const context = { playerName: 'やこび', userLevel: 20, ply: 80, today: '2026-12-26' };

describe('大会の部品(docs/design/tournament-parts-design.md)', () => {
  it('保存に書く大会の名前ごとに、同じ形の部品がある', () => {
    expect(Object.keys(EVENT_PARTS).sort()).toEqual([...TOURNAMENT_EVENTS].sort());
    for (const event of TOURNAMENT_EVENTS) {
      const part = EVENT_PARTS[event];
      expect(part.id).toBe(event);
      expect(part.back).toMatch(/へ戻る$/);
      // まだ何も始めていない(保存がない)ときも、落ちずに「なし」になる。
      for (const empty of [null, { run: null, current: null }]) {
        if (empty && ['ryuo', 'meijin', 'pro-year'].includes(event)) continue;
        expect(part.season(empty), event).toBeNull();
        expect(part.holder(empty), event).toBeNull();
      }
    }
  });

  it.each(TOURNAMENT_EVENTS)('%s: 1局の結果を記録すると、もとの保存を書き換えずに次へ進む', (event) => {
    const part = EVENT_PARTS[event];
    const state = STATES[event]();
    const text = JSON.stringify(state);
    const season = part.season(state);
    expect(season.pending.opponentId).toBeTruthy();
    expect(season.players[season.pending.opponentId]).toBeTruthy();
    for (const outcome of ['win', 'loss']) {
      const result = part.record(state, outcome, context);
      expect(result.replay ?? false, outcome).toBe(false);
      expect(JSON.stringify(result.state), outcome).not.toBe(text);
      if (outcome === 'loss') expect(result.milestone ?? null).toBeNull();
      if (result.milestone) expect(result.milestone).toMatchObject({ seal: expect.any(String), title: expect.any(String), sub: expect.any(String) });
      expect(part.ending(VIEWS[event](result.state), result.state)).toMatchObject({ done: expect.any(Boolean), doneText: expect.any(String), next: expect.any(String) });
    }
    expect(JSON.stringify(state)).toBe(text);
  });

  it.each(TOURNAMENT_EVENTS)('%s: 千日手は、同じ相手と先後を入れ替えて指し直す', (event) => {
    const part = EVENT_PARTS[event];
    const state = STATES[event]();
    const before = part.season(state).pending;
    const result = part.record(state, 'draw', context);
    expect(result.replay).toBe(true);
    const after = part.season(result.state).pending;
    expect(after.opponentId).toBe(before.opponentId);
    // 研修会の駒落ちと、途中の局面から始める五人抜きは、手合いが変わらないので先後もそのまま。
    if (before.handicap || event === 'gonin') expect(after.color).toBe(before.color);
    else expect(after.color).not.toBe(before.color);
  });

  it.each(TOURNAMENT_EVENTS)('%s: 途中で難易度を変えられ、札に出す番号もその保存から読む', (event) => {
    const part = EVENT_PARTS[event];
    const state = STATES[event]();
    expect(activeDifficulty(event, state)).toBe(9);
    const harder = part.retune(state, { difficulty: 11, world: 23, userLevel: 20 });
    expect(activeDifficulty(event, harder)).toBe(11);
    expect(part.season(harder).settings.world).toBe(23);
    expect(activeDifficulty(event, state)).toBe(9);
  });

  it.each(TOURNAMENT_EVENTS)('%s: やめると、次の一局も難易度の札もなくなる', (event) => {
    const part = EVENT_PARTS[event];
    const left = part.withdraw(STATES[event]());
    expect(part.season(left)?.pending ?? null).toBeNull();
    expect(activeDifficulty(event, left)).toBeNull();
  });

  it('画面の状態を包む入れ物(Proxy)に入った竜王戦の期も、そのまま渡せる', () => {
    const wrap = (value) => (value && typeof value === 'object' ? new Proxy(value, { get: (target, key) => wrap(Reflect.get(target, key)) }) : value);
    const { ryuo } = EVENT_PARTS;
    const state = wrap(STATES.ryuo());
    expect(() => structuredClone(state)).toThrow();
    expect(ryuo.record(state, 'win', context).state.userGames).toHaveLength(1);
    expect(ryuo.record(state, 'draw', context).replay).toBe(true);
    expect(ryuo.withdraw(state).phase).toBe('done');
  });

  it('中断した対局は、同じ大会の、いまの次の相手のときだけ再開にする', () => {
    const state = STATES.meijin();
    const { opponentId } = state.pending;
    expect(suspendedMovesOf({ moves: 32, ryuoOpponentId: opponentId, event: 'meijin' }, 'meijin', state)).toBe(32);
    expect(suspendedMovesOf({ moves: 32, ryuoOpponentId: 'other', event: 'meijin' }, 'meijin', state)).toBeNull();
    // 大会の名前がない中断は、前の版の竜王戦。
    expect(suspendedMovesOf({ moves: 32, ryuoOpponentId: opponentId }, 'meijin', state)).toBeNull();
    const ryuo = STATES.ryuo();
    expect(suspendedMovesOf({ moves: 8, ryuoOpponentId: ryuo.pending.opponentId }, 'ryuo', ryuo)).toBe(8);
    // 大会でない対局の中断・中断なし。
    expect(suspendedMovesOf({ moves: 8, ryuoOpponentId: null }, 'ryuo', ryuo)).toBeNull();
    expect(suspendedMovesOf(null, 'ryuo', ryuo)).toBeNull();
  });
});

describe('大会ごとの結果', () => {
  it('五人抜き: 勝てば札を選ぶ番、大将に勝つと判子、負けたら何人抜いたかだけを言う', () => {
    const { gonin } = EVENT_PARTS;
    const start = STATES.gonin();
    const won = gonin.record(start, 'win', context);
    expect(won).toMatchObject({ line: '1人抜き！', milestone: null });
    expect(gonin.ending(won.state.run, won.state)).toMatchObject({ back: '札を選ぶ', done: false });
    const lost = gonin.record(start, 'loss', context);
    expect(lost.line).toBe('1人目が手ごわかった');
    expect(gonin.ending(lost.state.run, lost.state)).toMatchObject({ back: '五人抜きへ戻る', done: true });
    // 千日手は、同じ局面・同じ札のまま。札は選び直せない。
    const again = gonin.record(start, 'draw', context).state.run.pending;
    expect(again).toEqual({ ...start.run.pending, locked: true });
    let state = start;
    let last = won;
    for (let no = 0; no < 5; no += 1) {
      last = gonin.record(state, 'win', context);
      state = last.state.run.phase === 'card' ? takeCards(last.state, last.state.run.offer.cards.filter((id) => id !== 'stake').slice(0, 1)) : last.state;
    }
    expect(last).toMatchObject({ line: '札を1枚も使わずに、五人抜き！', milestone: { weight: 'big', title: '五人抜き！' } });
    expect(gonin.season(state).pending).toBeNull();
  });

  /** 同じ結果で、次の一局がなくなるまで指す。 */
  const playOut = (event, outcome) => {
    const part = EVENT_PARTS[event];
    let state = STATES[event]();
    const results = [];
    for (let guard = 0; guard < 400 && part.season(state)?.pending; guard += 1) {
      const result = part.record(state, outcome, context);
      results.push(result);
      state = result.state;
    }
    return { state, results, ending: part.ending(VIEWS[event](state), state) };
  };

  it('奨励会: 四段になった一局で免状を足し、終局の窓はプロになったと言う', () => {
    const { results, ending } = playOut('shoreikai', 'win');
    expect(results.flatMap(({ awards }) => awards)).toHaveLength(1);
    expect(results.at(-1).awards[0]).toMatchObject({ tournament: 'shoreikai', prize: '四段' });
    expect(ending).toMatchObject({ done: true, doneText: '四段昇段！ プロ棋士になりました！' });
  });

  it('奨励会: 入会試験に落ちたら、受け直せると言う', () => {
    expect(playOut('shoreikai', 'loss').ending).toMatchObject({ done: true, doneText: '入会試験は不合格でした。すぐに受け直せます。' });
  });

  it('研修会: A2とSに上がった一局で、賞状を1枚ずつ足す', () => {
    const { results, ending } = playOut('kenshukai', 'win');
    expect(results.flatMap(({ awards }) => awards)).toHaveLength(2);
    expect(ending.done).toBe(true);
  });

  it('名人戦: 敗れて終わった期は、名人になったと言わない。最終局のあとは、ほかの盤の結果を見届けるまで結果を言わない', () => {
    const { results, ending } = playOut('meijin', 'loss');
    expect(results.some(({ crowned }) => crowned)).toBe(false);
    expect(ending).toEqual({ done: false, doneText: '', next: '', back: 'ほかの盤の結果へ' });
  });

  it('団体戦: 仲間の局が残っていれば、チームの結果も大会の成績も先に言わない', () => {
    const { team } = EVENT_PARTS;
    let state = STATES.team();
    const lines = [];
    for (let guard = 0; guard < 30 && team.season(state)?.pending; guard += 1) {
      const result = team.record(state, 'win', { ...context, ply: 1 });
      lines.push(result.line);
      const finale = result.state.current.finale;
      if (finale && !finale.seen) expect(team.ending(teamRunView(result.state.current), result.state)).toEqual({ done: false, doneText: '', next: '', back: 'チームの結果発表へ' });
      state = result.state;
    }
    expect(lines.length).toBeGreaterThan(0);
    // 自分の局が1手で終われば、仲間の局はまだ対局中。
    expect(lines.some((line) => /は、まだ対局中。チームの結果は、このあと発表します$/.test(line))).toBe(true);
    expect(lines.every((line) => /^チームは\d勝\d敗|まだ対局中/.test(line))).toBe(true);
    expect(teamResultLine({ run: state.current, match: null, decided: false, teamWon: false })).toBe('');
  });

  it('団体戦: 自分の局で試合を決めたら決勝点の判子、優勝を決めたら「優勝決定！」と賞状', () => {
    const { team } = EVENT_PARTS;
    let state = STATES.team();
    const milestones = [];
    const awards = [];
    for (let guard = 0; guard < 60 && team.season(state)?.pending; guard += 1) {
      const result = team.record(state, 'win', { ...context, ply: 9999 });
      if (result.milestone) milestones.push(result.milestone.title);
      awards.push(...result.awards);
      state = result.state;
    }
    expect(milestones.every((title) => ['決勝点！', '優勝決定！'].includes(title))).toBe(true);
    expect(awards.length).toBe(state.current.result?.place === 1 ? 1 : 0);
  });

  it('棋士の1年: 勝ち続けると、突破・優勝・獲得の判子が重さどおりに付く', () => {
    const part = EVENT_PARTS['pro-year'];
    let state = STATES['pro-year']();
    const milestones = [];
    let awards = 0;
    for (let guard = 0; guard < 200 && part.season(state)?.pending; guard += 1) {
      const result = part.record(state, 'win', context);
      if (result.milestone) milestones.push(result.milestone);
      awards += result.awards?.length ?? 0;
      state = advanceToNextGame(result.state);
    }
    const weights = { 防: 'max', 冠: 'max', 優: 'big', 突: 'mid' };
    expect(milestones.length).toBeGreaterThan(5);
    for (const { seal, weight, title } of milestones) {
      expect(weight).toBe(weights[seal]);
      expect(title).toMatch(seal === '防' ? /防衛！$/ : seal === '冠' ? /(獲得|奪還)！$/ : seal === '優' ? / 優勝！$/ : /^突破！$/);
    }
    expect(milestones.some(({ seal }) => seal === '冠')).toBe(true);
    expect(awards).toBe(milestones.filter(({ seal }) => seal !== '突').length);
  });

  it('棋士の1年: 練習対局は公式戦に数えず、公式戦は対局料を添える', () => {
    const part = EVENT_PARTS['pro-year'];
    const state = STATES['pro-year']();
    expect(part.practice(part.season(state).pending)).toBe(false);
    expect(part.practice({ kind: 'study', opponentId: 'a' })).toBe(true);
    expect(part.record(state, 'win', context).line).toContain('獲得 ');
    expect(part.ending(null, { results: [{}] }).back).toBe('結果を見る');
    expect(part.ending(null, { results: [] }).back).toBe('棋士の1年へ戻る');
  });
});
