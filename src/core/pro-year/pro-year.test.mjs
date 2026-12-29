import { describe, expect, it } from 'vitest';
import { hallGameLabel, hallOpens } from '../relay/relay-hall.mjs';
import {
  PRO_EVENTS, PRO_USER_ID, PRO_YEAR_KEY, TITLE_EVENTS, addDays, advanceToNextGame, buyGear, createProYear, dateLabel, dayView, earningsRanking, eventView, joinStudy, leaveStudy, recordStudyGame, studyOffer,
  festivalOffer, joinFestival, startShidou, recordShidou, cancelShidou, recordFestivalEvent, finishFestival,
  fiscalYearOf, gameLabel, loadProYear, monthView, packProYear, previewNextGame, proYearRelayGame, proYearSeason, proYearTalk, proYearView, recordProGame, saveProYear,
  startNextYear, unpackProYear, weekdayOf, yearEnd, yearStart,
} from './pro-year.mjs';
import { createRoster } from '../events/ryuo/ryuo-roster.mjs';
import { HANANE } from '../events/ryuo/ryuo-story.mjs';
import { FESTIVALS, KIGOU_WORDS, REACTIONS, festivalDays, festivalFee, kigouWords, simulGuests, talkFans, talkScene } from './pro-festival.mjs';
import { GEAR, STUDY_TEXT, gameFee, gearPrep, nextGear, prizeOf, studyDaysBetween, studyDaysOfMonth, studyHananeLine } from './pro-life.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const memory = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), data };
};
const start = (seed = 7, overrides = {}) => createProYear({
  seed, fiscalYear: 2026, roster, settings: { world: 30 }, userLevel: 30, userName: 'やこび', ...overrides,
});

/** 1年度を同じ結果で最後まで指す。 */
function playYear(state, outcome = 'auto') {
  let current = state;
  const played = [];
  for (let step = 0; step < 200; step += 1) {
    current = advanceToNextGame(current);
    if (current.yearDone) break;
    played.push(current.games[current.pending.gameId]);
    current = recordProGame(current, typeof outcome === 'function' ? outcome(current) : outcome).state;
  }
  return { state: current, played };
}

describe('暦', () => {
  it('年度は4月はじまりで、曜日は本物の暦', () => {
    expect(PRO_YEAR_KEY).toBe('yacobihime:shogi-match:pro-year:v1');
    expect(yearStart(2026)).toBe('2026-04-01');
    expect(yearEnd(2026)).toBe('2027-03-31');
    expect(fiscalYearOf('2027-03-31')).toBe(2026);
    expect(fiscalYearOf('2027-04-01')).toBe(2027);
    expect(dateLabel('2026-06-12')).toBe('6月12日(金)');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('棋戦の段階は時期の順で、タイトル戦は番勝負で終わる', () => {
    expect(PRO_EVENTS).toHaveLength(12);
    expect(TITLE_EVENTS).toEqual(['eio', 'meijin', 'kisei', 'oi', 'oza', 'ryuo', 'osho', 'kio']);
    for (const event of PRO_EVENTS) {
      event.stages.forEach((stage, index) => {
        expect(stage.from, `${event.id} ${stage.id}`).toBeLessThanOrEqual(stage.to);
        if (index > 0) expect(stage.from, `${event.id} ${stage.id}`).toBeGreaterThanOrEqual(event.stages[index - 1].from);
      });
      if (event.kind === 'title') expect(event.stages.at(-1)).toMatchObject({ type: 'series', title: true });
    }
  });
});

describe('デビュー', () => {
  const state = start();

  it('4月1日の新四段として始まり、デビュー前の期は名簿の棋士だけで進んでいる', () => {
    expect(state.date).toBe('2026-04-01');
    expect(state.pending).toBeNull();
    expect(state.players[PRO_USER_ID]).toMatchObject({ dan: '四段', name: 'やこび', you: true });
    expect(Object.keys(state.year.records)).toEqual([]);
    const before = Object.values(state.cycles).filter((cycle) => cycle.base === 2025);
    expect(before.length).toBe(PRO_EVENTS.length);
    expect(before.every((cycle) => !cycle.withUser)).toBe(true);
    // 前の年度に始まった棋王戦は、今年度の番勝負を待っている。
    expect(state.cycles['kio-2025'].done).toBe(true);
  });

  it('タイトル保持者は名簿の棋士で、プレイヤーと羽音ではない', () => {
    const hanane = Object.values(state.players).find((member) => member.story === HANANE);
    for (const event of TITLE_EVENTS) {
      expect(state.titles[event], event).toBeTruthy();
      expect([PRO_USER_ID, hanane.id]).not.toContain(state.titles[event]);
    }
  });

  it('羽音は同じ年度の新四段で、順位戦はプレイヤーと同じクラス', () => {
    const hanane = Object.values(state.players).find((member) => member.story === HANANE);
    expect(hanane.dan).toBe('四段');
    expect(state.junni[state.user.cls]).toContain(hanane.id);
    for (const [cls, ids] of Object.entries(state.junni)) if (cls !== state.user.cls) expect(ids).not.toContain(hanane.id);
  });

  it('JT杯は招待なので出られず、新人王戦には出られる', () => {
    expect(state.cycles['jt-2026'].withUser).toBe(false);
    expect(state.cycles['shinjin-2026'].withUser).toBe(true);
    expect(state.cycles['kio-2026'].withUser).toBe(true);
  });

  it('羽音はデビュー前に始まった期には出ない', () => {
    const hanane = Object.values(state.players).find((member) => member.story === HANANE);
    const before = Object.values(state.games).filter((game) => state.cycles[game.cycle]?.base === 2025);
    expect(before.length).toBeGreaterThan(0);
    expect(before.some((game) => [game.a, game.b].includes(hanane.id))).toBe(false);
  });

  it('同じ種なら同じ1年になる', () => {
    const a = advanceToNextGame(start(3));
    const b = advanceToNextGame(start(3));
    expect(a.pending).toEqual(b.pending);
    expect(start(3)).toEqual(start(3));
  });
});

describe('対局', () => {
  it('次の対局日まで進むと、プレイヤーの対局で止まる', () => {
    const state = advanceToNextGame(start());
    const game = state.games[state.pending.gameId];
    expect(game.user).toBe(true);
    expect([game.a, game.b]).toContain(PRO_USER_ID);
    expect(state.date).toBe(game.date);
    expect(game.date >= '2026-04-01').toBe(true);
    expect(state.pending.label).toBe(gameLabel(state, game));
    expect(state.pending.label).toMatch(/戦|杯/);
    expect(state.pending.level).toBeGreaterThanOrEqual(0);
    expect(state.pending.level).toBeLessThanOrEqual(49);
    expect(['black', 'white']).toContain(state.pending.color);
    // 止まっているあいだは先へ進まない。
    expect(advanceToNextGame(state)).toEqual(state);
  });

  it('対局画面の期の形は、相手に保存しないLvを付ける', () => {
    const state = advanceToNextGame(start());
    const season = proYearSeason(state);
    expect(season.players[state.pending.opponentId].level).toBe(state.pending.level);
    expect(state.players[state.pending.opponentId].level).toBeUndefined();
  });

  it('勝ちと負けを記録し、千日手は先後を入れ替えて指し直す', () => {
    const state = advanceToNextGame(start());
    const draw = recordProGame(state, 'draw');
    expect(draw.replay).toBe(true);
    expect(draw.state.pending.gameId).toBe(state.pending.gameId);
    expect(draw.state.pending.color).not.toBe(state.pending.color);
    const won = recordProGame(state, 'win');
    expect(won.won).toBe(true);
    expect(won.state.pending).toBeNull();
    expect(won.state.year.records[PRO_USER_ID]).toMatchObject({ w: 1, l: 0 });
    const lost = recordProGame(state, 'loss');
    expect(lost.won).toBe(false);
    expect(lost.state.year.records[PRO_USER_ID]).toMatchObject({ w: 0, l: 1 });
    const auto = recordProGame(state, 'auto');
    expect(auto.state.games[state.pending.gameId].auto).toBe(true);
  });

  it('負けたらその日に「敗退」を残し、やこび姫が結果と次の対局日を言う', () => {
    let state = start(8);
    let lost = null;
    for (let step = 0; step < 40 && !lost; step += 1) {
      state = advanceToNextGame(state);
      const def = state.games[state.pending.gameId];
      const result = recordProGame(state, 'loss');
      if (def.event !== 'meijin') lost = result;
      state = result.state;
    }
    expect(lost.milestones.some((item) => item.kind === 'out' && /で敗退$/.test(item.text))).toBe(true);
    const view = proYearView(lost.state);
    // 棋戦の一覧も、段階の終わりを待たずに「敗退」。
    const out = view.events.find((event) => event.id === lost.game.event);
    expect(out.status).toMatchObject({ alive: false, text: expect.stringMatching(/で敗退$/) });
    expect(view.lastGame).toMatchObject({ won: false, auto: false });
    expect(proYearTalk(view, previewNextGame(lost.state))).toMatch(/敗退。次は\d+月\d+日の/);
    // 分身に任せたら、分身の勝ち負けを言う。
    const next = advanceToNextGame(lost.state);
    const auto = recordProGame(next, 'auto');
    const autoView = proYearView(auto.state);
    expect(autoView.lastGame.auto).toBe(true);
    if (!auto.milestones.length) expect(proYearTalk(autoView, null)).toMatch(/^分身が(勝った|負けちゃった)よ。/);
  });

  it('次の対局日の見込みは、進めた結果と同じ', () => {
    const state = start(6);
    const preview = previewNextGame(state);
    const next = advanceToNextGame(state);
    expect(preview).toMatchObject({ date: next.pending.date, label: next.pending.label });
    expect(previewNextGame(next)).toBeNull();
  });

  it('節目と優勝を返し、羽音との通算を数える', () => {
    let state = start(9);
    const milestones = [];
    const champions = [];
    for (let step = 0; step < 200; step += 1) {
      state = advanceToNextGame(state);
      if (state.yearDone) break;
      const hanane = state.players[state.pending.opponentId].story === HANANE;
      const before = state.user.vsHanane?.wins ?? 0;
      const result = recordProGame(state, 'win');
      if (hanane) expect(result.state.user.vsHanane.wins).toBe(before + 1);
      milestones.push(...result.milestones);
      champions.push(...result.champions);
      state = result.state;
    }
    expect(milestones.some((item) => item.kind === 'advance' && /突破/.test(item.text))).toBe(true);
    expect(champions.map((item) => item.short)).toEqual(expect.arrayContaining(['棋王', '新人王']));
    expect(champions.find((item) => item.short === '棋王')).toMatchObject({ title: true, fy: 2026 });
    expect(state.user.vsHanane.wins).toBeGreaterThan(0);
  });

  it('1年の対局は年度の中の平日(NHK杯の本戦は日曜)で、同じ日に2局は指さない', () => {
    const { state, played } = playYear(start(5));
    expect(state.yearDone).toBe(true);
    expect(played.length).toBeGreaterThan(15);
    const days = new Set();
    for (const game of played) {
      expect(game.date >= yearStart(2026) && game.date <= yearEnd(2026), game.date).toBe(true);
      const day = weekdayOf(game.date);
      if (game.event === 'nhk' && game.stage === 1) expect(day).toBe(0);
      else expect([0, 6], `${game.date} ${game.label}`).not.toContain(day);
      expect(days.has(game.date), game.date).toBe(false);
      days.add(game.date);
      if (game.twoDay) days.add(addDays(game.date, -1));
    }
    const summary = state.summary;
    expect(summary.wins + summary.losses).toBe(played.length);
    // 順位戦はC級2組の10局。
    expect(played.filter((game) => game.event === 'meijin' && game.stage === 0)).toHaveLength(10);
    expect(summary.junni).toMatchObject({ cls: 'C2' });
    expect(summary.rival).toMatchObject({ name: expect.any(String) });
  });
});

describe('年度', () => {
  const allWins = playYear(start(9), 'win').state;

  it('全部勝つと、新人王戦と棋王を取り、順位戦は昇級する', () => {
    const summary = allWins.summary;
    expect(summary.losses).toBe(0);
    expect(summary.titles).toContain('棋王');
    // 同じ10勝の棋士がいれば、前の期の順位で並ぶ(昇級の枠の中)。
    expect(summary.junni).toMatchObject({ cls: 'C2', promoted: true, wins: 10, losses: 0 });
    expect(summary.awards).toEqual(expect.arrayContaining(['連勝賞']));
    const view = proYearView(allWins);
    expect(view.events.find((event) => event.id === 'shinjin').status).toMatchObject({ won: true });
    expect(view.titles).toContain('棋王');
  });

  it('次の年度へ: 昇級・シード・成績の持ち越し', () => {
    const next = startNextYear(allWins);
    expect(next.fy).toBe(2027);
    expect(next.date).toBe('2027-04-01');
    expect(next.yearDone).toBe(false);
    expect(next.user.cls).toBe('C1');
    expect(next.history.at(-1).fy).toBe(2026);
    expect(Object.keys(next.year.records)).toEqual([]);
    // 本戦に入った棋戦は、次の期は1つ上の段階から。
    expect(Object.values(next.user.seeds).some((index) => index > 0)).toBe(true);
    const seeded = Object.entries(next.user.seeds).find(([, index]) => index > 0)[0];
    expect(next.cycles[`${seeded}-2027`].entry).toBeGreaterThan(0);
    // タイトル保持者はJT杯に招かれる。
    expect(next.cycles['jt-2027'].withUser).toBe(true);
    // 終わった期の古い対局は消える(残すのは、棋戦ごとのいちばん新しい終わった期の番勝負の局だけ。24章)。
    expect(Object.values(next.games).every((game) => game.date >= yearStart(2027) || !next.cycles[game.cycle]?.done
      || next.cycles[game.cycle].stages[game.stage]?.type === 'series')).toBe(true);
    const later = advanceToNextGame(next);
    expect(later.pending).toBeTruthy();
    expect(later.date >= '2027-04-01').toBe(true);
  });

  it('年度が終わる前は次の年度へ進めない', () => {
    const state = start();
    expect(startNextYear(state)).toEqual(state);
  });
});

describe('画面の形', () => {
  const state = advanceToNextGame(start());
  const game = state.games[state.pending.gameId];

  it('1年の画面: 次の対局・棋戦の一覧・成績', () => {
    const view = proYearView(state);
    expect(view.fy).toBe(2026);
    expect(view.pending).toMatchObject({ gameId: game.id, dateText: dateLabel(game.date) });
    expect(view.pending.opponent.name).toBeTruthy();
    expect(view.events).toHaveLength(PRO_EVENTS.length);
    const kio = view.events.find((event) => event.id === 'kio');
    expect(kio.holder.name).toBeTruthy();
    expect(kio.status).toBeTruthy();
    expect(view.events.find((event) => event.id === 'jt').status).toBeNull();
  });

  it('月のカレンダー: 7列で、自分の対局の日に印', () => {
    const [year, month] = game.date.split('-').map(Number);
    const view = monthView(state, year, month);
    expect(view.title).toBe(`${year}年${month}月`);
    expect(view.weeks.every((week) => week.length === 7)).toBe(true);
    const cell = view.weeks.flat().find((entry) => entry.date === game.date);
    expect(cell.today).toBe(true);
    expect(cell.items.some((item) => item.kind === 'user' && item.game === game.id)).toBe(true);
    expect(view.weeks[0][0].date <= `${year}-${String(month).padStart(2, '0')}-01`).toBe(true);
  });

  it('デビューの日から、自分の予定とタイトル戦の予定がカレンダーに出る', () => {
    const fresh = start();
    const april = monthView(fresh, 2026, 4).weeks.flat().flatMap((cell) => cell.items);
    expect(april.some((item) => item.kind === 'plan' && item.event === 'kio')).toBe(true);
    expect(april.some((item) => item.kind === 'title' && item.plan)).toBe(true);
    const june = monthView(fresh, 2026, 6).weeks.flat().flatMap((cell) => cell.items);
    expect(june.some((item) => item.kind === 'plan' && item.short === '順位')).toBe(true);
    // 見込みの日は、進めて組まれた日と同じ(棋王戦の予選の1回戦)。
    const planned = monthView(fresh, 2026, 4).weeks.flat().find((cell) => cell.items.some((item) => item.kind === 'plan' && item.event === 'kio'));
    const next = advanceToNextGame(fresh);
    expect(next.pending.date).toBe(planned.date);
  });

  it('その日: 自分の対局が先頭', () => {
    const view = dayView(state, game.date);
    expect(view.games[0]).toMatchObject({ id: game.id, user: true });
    expect(view.games[0].a.name && view.games[0].b.name).toBeTruthy();
  });

  it('棋戦の表: 段階ごとの時期と、始まった段階の中身', () => {
    const view = eventView(state, game.event);
    expect(view.name).toBeTruthy();
    const cycle = view.cycles.find((entry) => entry.withUser);
    expect(cycle.stages[0].period).toMatch(/月.*日〜/);
    const started = cycle.stages.find((stage) => stage.started);
    expect(started).toBeTruthy();
    // 前の年度に始まった名人戦の七番勝負は、今年度の4〜6月(観戦)。
    const meijin = eventView(state, 'meijin').cycles.find((entry) => entry.id === 'meijin-2025');
    expect(meijin.withUser).toBe(false);
    expect(meijin.stages.at(-1)).toMatchObject({ label: '名人戦七番勝負', period: '4月1日〜6月30日' });
    // 今年度に始まった期の番勝負は来年度。
    const next = eventView(state, 'meijin').cycles.find((entry) => entry.id === 'meijin-2026');
    expect(next.stages.at(-1).period).toBe('来年度 4月1日〜6月30日');
  });
});

describe('棋戦の表と観戦(10章)', () => {
  // 何局か進めて、自分の予選のブロックと、タイトル戦の番勝負が動いた状態。
  let state = start(12);
  for (let step = 0; step < 6; step += 1) {
    state = advanceToNextGame(state);
    state = recordProGame(state, 'win').state;
  }

  it('自分のいるブロックは、竜王戦と同じトーナメント表になる', () => {
    const kio = eventView(state, 'kio').cycles.find((cycle) => cycle.withUser && cycle.id.endsWith('2026'));
    const stage = kio.stages.find((entry) => entry.started && entry.brackets?.length);
    expect(stage).toBeTruthy();
    const mine = stage.brackets[0];
    expect(mine.you).toBe(true);
    expect(mine.view.matches.length).toBeGreaterThan(0);
    expect(mine.view.rounds.at(-1).label).toBe('ブロック決勝');
    // 自分の勝った試合は、自分が勝者の札。
    const userMatch = mine.view.matches.find((match) => match.userIn && match.winner);
    expect(userMatch.userWon).toBe(true);
    // 記録を作らないブロックも、トーナメント表で見せる(24章)。
    expect(stage.brackets.length).toBe(stage.blockCount);
    expect(stage.others).toEqual([]);
  });

  it('決着した棋士どうしの対局は、中継の項目になる(自分の対局はならない)', () => {
    const games = Object.values(state.games);
    const watchable = games.find((game) => !game.user && game.winner && game.rec);
    expect(watchable).toBeTruthy();
    const entry = proYearRelayGame(state, watchable.id);
    expect(entry).toMatchObject({ event: 'pro-year', label: gameLabel(state, watchable) });
    expect(entry.black.name && entry.white.name).toBeTruthy();
    expect(['black', 'white']).toContain(entry.winner);
    expect(entry.story).toHaveLength(3);
    // 観戦でも大盤解説会が開く。鍵は対局ごとに別で、色紙には棋戦の名前が書かれる(docs/design/board-commentary-event-design.mdの9-2)。
    expect(hallOpens(entry)).toBe(true);
    expect(hallOpens(entry, { job: { quizzes: 5 } })).toBe(false);
    expect(hallGameLabel(entry)).toBe(`棋士の1年 ${entry.label}`);
    const keys = games.map((game) => proYearRelayGame(state, game.id)?.key).filter(Boolean);
    expect(new Set(keys).size).toBe(keys.length);
    const own = games.find((game) => game.user && game.winner);
    expect(proYearRelayGame(state, own.id)).toBeNull();
    // 保存しても、観戦の記録は残る。
    const restored = unpackProYear(JSON.parse(JSON.stringify(packProYear(state))), roster);
    expect(proYearRelayGame(restored, watchable.id)).toEqual(entry);
  });

  it('番勝負は、局ごとの星と先後', () => {
    const meijin = eventView(state, 'meijin').cycles.find((cycle) => cycle.id === 'meijin-2025');
    const series = meijin.stages.at(-1).series;
    expect(series.maxGames).toBe(7);
    expect(series.games.length).toBeGreaterThan(0);
    for (const game of series.games) {
      expect(['black', 'white']).toContain(game.aColor);
      expect(['a', 'b', null]).toContain(game.winner);
    }
    const tally = series.games.filter((game) => game.winner === 'a').length;
    expect(series.wins[0]).toBe(tally);
  });
});

describe('対局料と賞金・研究の道具(10-2の3・4)', () => {
  it('対局料は段階で決まり、賞金はタイトルと優勝', () => {
    expect(gameFee({ type: 'blocks' })).toBe(5);
    expect(gameFee({ type: 'knockout' })).toBe(10);
    expect(gameFee({ type: 'league' })).toBe(20);
    expect(gameFee({ type: 'series', need: 1 })).toBe(20);
    expect(gameFee({ type: 'series', title: true, need: 3 })).toBe(60);
    expect(gameFee({ type: 'series', title: true, need: 4 })).toBe(100);
    expect(gameFee({ type: 'junni', cls: 'C2' })).toBe(8);
    expect(gameFee({ type: 'junni', cls: 'A' })).toBe(40);
    expect(gameFee({ type: 'groups', group: 1 })).toBeGreaterThan(gameFee({ type: 'groups', group: 6 }));
    expect(prizeOf('ryuo')).toBe(3000);
    expect(prizeOf('meijin')).toBe(2000);
    expect(prizeOf('shinjin')).toBe(150);
  });

  it('デビューの日は0円で、1局指すと対局料が財布に入る(分身に任せた局も)', () => {
    const fresh = start(5);
    expect(fresh.user).toMatchObject({ money: 0, gear: 0, fans: 0 });
    expect(fresh.year.mine).toEqual({ fee: 0, prize: 0, gig: 0 });
    const result = recordProGame(advanceToNextGame(fresh), 'auto');
    expect(result.fee).toBeGreaterThan(0);
    expect(result.state.user.money).toBe(result.earned);
    expect(result.state.year.mine.fee).toBeGreaterThanOrEqual(result.fee);
    expect(result.state.year.earn[PRO_USER_ID]).toBe(result.state.user.money);
  });

  it('1年の獲得の順位: タイトル保持者が上位で、自分の近くも見える', () => {
    const { state } = playYear(start(4));
    const ranking = earningsRanking(state);
    expect(ranking.top).toHaveLength(10);
    expect(ranking.top[0].amount).toBeGreaterThanOrEqual(ranking.top[9].amount);
    const holders = new Set(Object.values(state.titles));
    expect(ranking.top.slice(0, 3).some((row) => holders.has(row.id))).toBe(true);
    expect(ranking.rank).toBeGreaterThan(0);
    if (ranking.rank > 10) expect(ranking.near.some((row) => row.you)).toBe(true);
    expect(state.summary.money).toMatchObject({ rank: ranking.rank, earned: ranking.amount });
    expect(state.summary.money.earned).toBe(state.summary.money.fee + state.summary.money.prize + state.summary.money.gig);
  });

  it('タイトルを取ると賞金が入る', () => {
    const allWins = playYear(start(9), 'win').state;
    expect(allWins.year.mine.prize).toBeGreaterThanOrEqual(prizeOf('kio') + prizeOf('shinjin'));
    expect(allWins.summary.money.rank).toBeLessThanOrEqual(10);
    expect(allWins.summary.awards).toContain('獲得賞金ランキング10位以内');
  });

  it('研究の道具: 足りなければ買えず、買うと次の対局の札に事前研究が出る', () => {
    let state = advanceToNextGame(start(5));
    expect(buyGear(state).bought).toBeNull();
    expect(proYearView(state).pending.prep).toBeNull();
    expect(proYearView(state).wallet.next).toMatchObject({ level: 1, price: 30, need: 30, affordable: false });
    state = { ...state, user: { ...state.user, money: 400 } };
    let bought = buyGear(state);
    expect(bought.bought).toMatchObject({ level: 1 });
    expect(bought.state.user).toMatchObject({ money: 370, gear: 1 });
    const one = proYearView(bought.state).pending.prep;
    expect(one.repertoire).toBeTruthy();
    expect(one.plan).toBe('');
    bought = buyGear(buyGear(bought.state).state);
    expect(bought.state.user).toMatchObject({ gear: 3, money: 400 - GEAR.reduce((sum, item) => sum + item.price, 0) });
    const three = proYearView(bought.state).pending.prep;
    expect(three.plan).toBe(state.pending.style?.label ?? '');
    expect(three.attack).toBeTruthy();
    expect(nextGear(3, 9999)).toBeNull();
    expect(gearPrep(0, state.players[state.pending.opponentId], null)).toBeNull();
  });

  it('前の保存(暮らしの記録なし)は0で埋める', () => {
    const packed = JSON.parse(JSON.stringify(packProYear(start(5))));
    delete packed.user.money;
    delete packed.user.gear;
    delete packed.year.earn;
    delete packed.year.mine;
    const restored = unpackProYear(packed, roster);
    expect(restored.user).toMatchObject({ money: 0, gear: 0 });
    expect(restored.year.mine).toEqual({ fee: 0, prize: 0, gig: 0 });
    expect(proYearView(restored).wallet.money).toBe(0);
  });
});

describe('研究会(10-2の5)', () => {
  it('第1・第3水曜。自分の公式戦の日は翌日の木曜', () => {
    expect(studyDaysOfMonth(2026, 4)).toEqual(['2026-04-01', '2026-04-15']);
    expect(studyDaysOfMonth(2026, 5)).toEqual(['2026-05-06', '2026-05-20']);
    expect(studyDaysOfMonth(2026, 4, new Set(['2026-04-15']))).toEqual(['2026-04-01', '2026-04-16']);
    expect(studyDaysBetween('2026-04-01', '2026-05-07')).toEqual(['2026-04-15', '2026-05-06']);
    expect(studyDaysBetween('2026-12-20', '2027-01-08')).toEqual(['2027-01-06']);
  });

  it('デビューの日に羽音が誘い、顔ぶれは羽音と同期の若手2人', () => {
    const fresh = start(5);
    const view = proYearView(fresh);
    expect(view.study.members).toHaveLength(3);
    expect(view.study.members[0].story).toBe(HANANE);
    expect(view.study.talk).toContain('研究会に入らない？');
    expect(view.study.talk).not.toMatch(/[！!]|です|ます/);
    // カレンダーに「研」の印(デビューの日より後)。
    const april = monthView(fresh, 2026, 4).weeks.flat();
    expect(april.find((cell) => cell.date === '2026-04-15').items.some((item) => item.kind === 'study')).toBe(true);
    expect(april.find((cell) => cell.date === '2026-04-01').items.some((item) => item.kind === 'study')).toBe(false);
  });

  it('次の公式戦の前の研究会は寄り道になり、参加すると羽音と練習対局', () => {
    // 公式戦を指しながら、最初の研究会が寄り道に出るまで進める(研究会の日は、次の公式戦より前)。
    let fresh = start(5);
    let preview = previewNextGame(fresh);
    let offer = studyOffer(fresh, preview);
    for (let step = 0; step < 10 && !offer; step += 1) {
      fresh = recordProGame(advanceToNextGame(fresh), 'auto').state;
      preview = previewNextGame(fresh);
      offer = studyOffer(fresh, preview);
    }
    expect(offer).toMatchObject({ kind: 'study' });
    expect(offer.date > fresh.date && offer.date < preview.date).toBe(true);
    expect(offer.opponent.story).toBe(HANANE);
    const joined = joinStudy(fresh, offer.date);
    expect(joined.date).toBe(offer.date);
    expect(joined.pending).toMatchObject({ kind: 'study', gameId: null, label: STUDY_TEXT.label, opponentId: offer.opponent.id });
    expect(joined.pending.level).toBeGreaterThan(0);
    // 公式戦でないので、事前研究も羽音の対局前の一言も出さない。
    const view = proYearView(joined);
    expect(view.pending.prep).toBeNull();
    expect(view.pending.hananeLine).toBe('');
    // 公式の記録は変わらない。
    expect(recordProGame(joined, 'win').state.pending).toEqual(joined.pending);
    const result = recordStudyGame(joined, 'win');
    expect(result.won).toBe(true);
    expect(result.line).not.toMatch(/[！!]|です|ます/);
    expect(result.state.pending).toBeNull();
    expect(result.state.user.money).toBe(joined.user.money);
    expect(result.state.year.records[PRO_USER_ID]).toEqual(joined.year.records[PRO_USER_ID]);
    expect(result.state.study.records[offer.opponent.id]).toEqual({ w: 1, l: 0, d: 0 });
    expect(proYearView(result.state).study.talk).toBe(result.line);
    // 次の研究会は次の人。行った日はカレンダーに結果。
    expect(studyOffer(result.state, previewNextGame(result.state))?.opponent.id ?? result.state.study.members[1]).toBe(result.state.study.members[1]);
    const [year, month] = offer.date.split('-').map(Number);
    const cell = monthView(result.state, year, month).weeks.flat().find((entry) => entry.date === offer.date);
    expect(cell.items.find((item) => item.kind === 'study').result).toBe('win');
    expect(dayView(result.state, offer.date).study.result).toMatchObject({ r: 'win' });
    // 帰ると、その日の研究会は終わり。
    const left = leaveStudy(joined);
    expect(left.pending).toBeNull();
    expect(studyOffer(left, previewNextGame(left))?.date ?? '9999').not.toBe(offer.date);
  });

  it('研究仲間と公式戦で当たると、研究会の成績と得意戦法が札に出る', () => {
    let state = advanceToNextGame(start(5));
    const opponentId = state.pending.opponentId;
    expect(proYearView(state).pending.studyMate).toBeNull();
    state = { ...state, study: { ...state.study, records: { [opponentId]: { w: 2, l: 1, d: 0 } } } };
    expect(proYearView(state).pending.studyMate).toMatchObject({ wins: 2, losses: 1 });
    expect(proYearView(state).pending.studyMate.repertoire).toBeTruthy();
  });

  it('羽音の一言は、勝ち負けと相手で変わる', () => {
    expect(studyHananeLine({ won: true, vsHanane: true })).not.toBe(studyHananeLine({ won: false, vsHanane: true }));
    expect(studyHananeLine({ won: false, draw: true })).toContain('引き分け');
  });
});

describe('将棋まつり(10-2の6)', () => {
  /** まつりが寄り道に出るまで、公式戦を分身で進める。 */
  function toFestival(seed = 5) {
    let state = start(seed);
    let offer = festivalOffer(state, previewNextGame(state));
    for (let step = 0; step < 30 && !offer; step += 1) {
      state = recordProGame(advanceToNextGame(state), 'auto').state;
      offer = festivalOffer(state, previewNextGame(state));
    }
    return { state, offer };
  }

  it('年3回(5月3日・8月の第1土曜・11月3日)。公式戦の日は翌日', () => {
    expect(festivalDays(2026).map((item) => item.date)).toEqual(['2026-05-03', '2026-08-01', '2026-11-03']);
    expect(festivalDays(2027).map((item) => item.date)).toEqual(['2027-05-03', '2027-08-07', '2027-11-03']);
    expect(festivalDays(2026, new Set(['2026-11-03']))[2].date).toBe('2026-11-04');
    expect(FESTIVALS).toHaveLength(3);
    expect(festivalFee(0, 0)).toBe(20);
    expect(festivalFee(0, 4)).toBe(40);
    expect(festivalFee(1000, 4)).toBe(60);
  });

  it('寄り道で行き、4つの催しをして、謝礼とファンをもらう', () => {
    const { state, offer } = toFestival();
    expect(offer).toMatchObject({ kind: 'festival' });
    const [year, month] = offer.date.split('-').map(Number);
    expect(monthView(state, year, month).weeks.flat().find((cell) => cell.date === offer.date).items.some((item) => item.kind === 'festival')).toBe(true);
    let current = joinFestival(state, offer.date);
    expect(current.date).toBe(offer.date);
    expect(current.festival).toMatchObject({ name: offer.name, fans: 0 });
    // まつりの途中は、次の対局日へ進めない。
    expect(advanceToNextGame(current)).toEqual(current);
    const view = proYearView(current).festival;
    expect(view.events.map((item) => item.id)).toEqual(['shidou', 'simul', 'talk', 'kigou']);
    expect(view.fee).toBe(20);
    expect(view.simul).toHaveLength(3);

    // 駒落ち指導対局: あなたが上手(後手)。相手は1年の棋士でない参加者。
    current = startShidou(current);
    expect(current.pending).toMatchObject({ kind: 'shidou', gameId: null, handicapGiver: 'player', color: 'white', opponentId: 'guest' });
    expect(proYearSeason(current).players.guest).toMatchObject({ kind: 'amateur', level: current.pending.level });
    expect(cancelShidou(current).pending).toBeNull();
    const money = current.user.money;
    const shidou = recordShidou(current, 'loss');
    expect(shidou.fans).toBeGreaterThan(0);
    current = shidou.state;
    expect(current.pending).toBeNull();
    expect(current.user.money).toBe(money);
    expect(current.year.records[PRO_USER_ID]).toEqual(state.year.records[PRO_USER_ID]);

    current = recordFestivalEvent(current, 'simul', { wins: 3, losses: 0, draws: 0 }).state;
    const reactions = ['laugh', 'applause', 'stir'];
    current = recordFestivalEvent(current, 'talk', { reactions }).state;
    expect(current.festival.done.talk.fans).toBe(talkFans(reactions));
    // 開いていない言葉は書けない。
    expect(recordFestivalEvent(current, 'kigou', { word: '玲瓏' }).fans).toBe(0);
    current = recordFestivalEvent(current, 'kigou', { word: '平常心' }).state;
    expect(current.kigou.at(-1)).toMatchObject({ word: '平常心', place: offer.name });
    // 同じ催しは2回しない。
    expect(recordFestivalEvent(current, 'simul', { wins: 3 }).fans).toBe(0);

    const finished = finishFestival(current);
    expect(finished.fee).toBe(festivalFee(0, 4));
    expect(finished.state.festival).toBeNull();
    expect(finished.state.user.money).toBe(money + finished.fee);
    expect(finished.state.year.mine.gig).toBe(finished.fee);
    expect(finished.state.user.fans).toBe(finished.fans);
    expect(finished.state.festivals.at(-1)).toMatchObject({ date: offer.date, fee: finished.fee });
    // 同じまつりはもう寄り道に出ない。日のシートには謝礼。
    expect(festivalOffer(finished.state, previewNextGame(finished.state))?.date ?? '').not.toBe(offer.date);
    expect(dayView(finished.state, offer.date).festival).toMatchObject({ name: offer.name, fee: finished.fee });
    // 揮毫帳は画面の形にも出る。
    expect(proYearView(finished.state).kigou[0].word).toBe('平常心');
  });

  it('トークショーは3問で、答えを選ぶと会場の反応と羽音の返しが続く(羽音は敬語と「！」なし)', () => {
    const scene = talkScene({ seed: 9, name: 'みなと町 将棋まつり' }, 'やこび');
    const questions = scene.lines.filter((line) => line.choices);
    expect(questions).toHaveLength(3);
    for (const question of questions) {
      expect(question.choices).toHaveLength(3);
      for (const choice of question.choices) {
        expect(REACTIONS[choice.value]).toBeTruthy();
        expect(choice.reply.at(-1).who).toBe('hanane');
      }
    }
    for (const line of scene.lines.flatMap((entry) => [entry, ...(entry.choices ?? []).flatMap((choice) => choice.reply)])) {
      if (line.who === 'hanane') expect(line.text).not.toMatch(/[！!]|です|ます|ございます/);
    }
  });

  it('揮毫の言葉は、タイトル・優勝の回数で増える', () => {
    expect(kigouWords(0).filter((entry) => entry.open)).toHaveLength(3);
    expect(kigouWords(KIGOU_WORDS.at(-1).need).every((entry) => entry.open)).toBe(true);
    expect(kigouWords(1).find((entry) => !entry.open).left).toBeGreaterThan(0);
  });

  it('ぐるぐる指導の3人は、まつりごとに同じ顔ぶれ', () => {
    expect(simulGuests({ seed: 3 })).toEqual(simulGuests({ seed: 3 }));
    expect(simulGuests({ seed: 3 }).map((guest) => guest.handicap)).toEqual(['6pieces', '4pieces', 'even']);
  });
});

describe('保存', () => {
  it('保存して戻すと同じ1年(棋風は名簿から付け直す)', () => {
    const { state } = playYear(start(4));
    const next = advanceToNextGame(startNextYear(state));
    const restored = unpackProYear(JSON.parse(JSON.stringify(packProYear(next))), roster);
    expect(restored).toEqual(next);
    const storage = memory();
    saveProYear(storage, next);
    expect(loadProYear(storage, roster)).toEqual(next);
    // 1年たっても小さい。
    expect(storage.data.get(PRO_YEAR_KEY).length).toBeLessThan(150000);
    saveProYear(storage, null);
    expect(loadProYear(storage, roster)).toBeNull();
  });

  it('壊れた保存は読まない', () => {
    const storage = memory();
    storage.setItem(PRO_YEAR_KEY, '{');
    expect(loadProYear(storage, roster)).toBeNull();
    storage.setItem(PRO_YEAR_KEY, JSON.stringify({ version: 99 }));
    expect(loadProYear(storage, roster)).toBeNull();
  });
});

describe('ぐるぐる指導で一緒に回る棋士(11章)', () => {
  it('2人を選び、振り飛車党がいれば1人は入れる。振り先は得意戦法から', async () => {
    const { simulPartners, simulStyleOf } = await import('./pro-festival.mjs');
    const members = [
      { id: 'a', name: '居飛車一郎', dan: '八段', repertoire: { party: 'static', styles: ['yagura'] } },
      { id: 'b', name: '振飛車次郎', dan: '七段', repertoire: { party: 'ranging', styles: ['sangen', 'shiken-mino'] } },
      { id: 'c', name: '角換三郎', dan: '六段', repertoire: { party: 'static', styles: ['kakugawari'] } },
    ];
    const partners = simulPartners({ seed: 9 }, members);
    expect(partners).toHaveLength(2);
    expect(partners.some((partner) => partner.id === 'b' && partner.rangeSquare === '3b' && partner.rangeLabel === '三間飛車')).toBe(true);
    expect(simulStyleOf(members[0])).toMatchObject({ party: 'static', rangeSquare: '' });
    expect(simulPartners({ seed: 9 }, members)).toEqual(partners);
  });
});
