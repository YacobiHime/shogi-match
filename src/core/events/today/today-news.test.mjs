import { describe, expect, it } from 'vitest';
import { createRng } from '../ryuo/ryuo-random.mjs';
import { createRoster } from '../ryuo/ryuo-roster.mjs';
import { HANANE, YOSHIHIKO } from '../ryuo/ryuo-story.mjs';
import { recommendedDifficulty, recommendedWorldLevel } from '../ryuo/ryuo-strength.mjs';
import { beginTodaySeason, createTodayMatch, loadTodayMatch, pauseToday, recordTodayGame, resumeToday, saveTodayMatch, seeTodayProxy, setTodayWeekday, syncToday, todayStatus, TODAY_MATCH_KEY } from './today-match.mjs';
import { freshNews, publishedNews, seeTodayNews, tableWinner, yourTable } from './today-news.mjs';
import { describeNews, newsLineKey, newsName, newsText, todayNewsBanner } from './today-news-view.mjs';
import { addDays, daysBetween } from './today-schedule.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const world = { difficulty: recommendedDifficulty(20), world: recommendedWorldLevel(20) };
const season = { roster, world, userLevel: 20 };
const start = (options = {}) => createTodayMatch({ weekday: 6, today: '2026-12-22', seed: 7, ...season, ...options });
const seedOf = (state) => 1000 + (state.no ?? 0) * 17;
/** 竜王戦だけを続けて確かめる: 期が終わったら、名人戦をはさまずに次の竜王戦を始める(名人戦との行き来は、today-meijin.test.mjs)。 */
const ryuoNext = (state, options = {}) => (state.run?.phase === 'done' ? beginTodaySeason(state, { event: 'ryuo', seed: seedOf(state), ...season, ...options }) : state);
const sync = (state, today, options = {}) => syncToday(ryuoNext(state, options), { today, seed: seedOf(state), ...season, ...options });
/** 竜王になり、間の名人戦の順位戦で5敗して、竜王の防衛戦の前まで。 */
const defending = (state = start()) => {
  let current = state;
  for (const outcome of [...Array(9).fill('win'), ...Array(5).fill('loss')]) {
    const { date } = current.schedule;
    current = syncToday(recordTodayGame(syncToday(current, { today: date, seed: seedOf(current), ...season }), outcome, { day: date }).state, { today: date, seed: seedOf(current), ...season });
  }
  return current;
};
/** 対局の日に勝ち負けを付け、その日のうちにホームを開く。 */
const play = (state, outcomes) => outcomes.reduce((current, outcome) => {
  const { date } = current.schedule;
  return sync(recordTodayGame(sync(current, date), outcome, { day: date }).state, date);
}, state);
const names = (entries) => entries.map(({ table, winner, loser }) => `${table}:${winner.name}-${loser.name}`);
const storage = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
};
const WINS = (count) => Array(count).fill('win');
/** 前からの保存(知らせがない)。 */
const oldSave = (state) => {
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.run.news;
  delete copy.ahead;
  delete copy.newsSeen;
  return copy;
};

/** 出た知らせどうしと、自分の対局の相手が食い違わないか。 */
function checkSeason(state, today) {
  const { run } = state;
  const entries = publishedNews(state, today).filter(({ ahead, table }) => !ahead && table !== 'last');
  const { main, playoff, finals } = run.opponents;
  // 同じ人が、負けたあとの対局に出てこない(あなたの組は2敗で終わり・三番勝負は除く)。
  const out = new Map();
  for (const entry of run.news.games.filter(({ table }) => table !== 'last' && table !== 'playoff')) {
    for (const id of [entry.win, entry.lose]) expect(out.get(id) ?? 0, `${entry.id} ${run.news.cast[id].name}`).toBeLessThan(entry.table === 'own' || run.opponents.ranking.includes(id) ? 3 : 1);
    out.set(entry.lose, (out.get(entry.lose) ?? 0) + 1);
  }
  expect(run.news.games.every(({ win, lose }) => run.news.cast[win] && run.news.cast[lose] && win !== lose)).toBe(true);
  if (run.mode === 'defense') {
    const last = run.news.games.filter(({ table }) => table === 'playoff');
    expect(last.at(-1)).toMatchObject({ win: finals, decides: true });
    expect(last.filter(({ win }) => win === finals)).toHaveLength(2);
  } else {
    // 反対の山の表と、あなたの山の表を勝ち抜くのは、実際に当たる相手。
    expect(tableWinner(run.news, yourTable(run, run.news))).toBe(main);
    expect(tableWinner(run.news, 'p')).toBe(playoff);
    if (run.news.games.some(({ table }) => table === 'side')) expect(run.news.games.find(({ table }) => table === 'side').win).toBe(playoff);
    for (const { win, lose } of run.news.games.filter(({ table }) => table !== 'last')) expect([win, lose]).not.toContain(finals);
  }
  return entries;
}

describe('ほかの棋士の結果の、出る日', () => {
  it('対局のない日に、1日1つまで出る。対局の日までには出しきる', () => {
    const state = start({ weekday: 0, today: '2026-12-21' });
    expect(publishedNews(state, '2026-12-21')).toEqual([]);
    expect(publishedNews(state, '2026-12-22')).toHaveLength(1);
    const days = state.run.news.log.map(({ day }) => day);
    expect(new Set(days).size).toBe(days.length);
    expect(days.length).toBeGreaterThanOrEqual(4);
    expect(days.every((day) => day > '2026-12-21' && day < state.schedule.date)).toBe(true);
  });

  it('開き直しても、間の日に開かなくても、同じ日に同じ知らせが出る', () => {
    const state = play(start(), ['win']);
    const { date } = state.schedule;
    const daily = Array.from({ length: 6 }, (_, index) => addDays(date, index - 6)).reduce((current, day) => sync(current, day), state);
    const once = sync(state, addDays(date, -1));
    expect(publishedNews(daily, addDays(date, -1))).toEqual(publishedNews(once, addDays(date, -1)));
    expect(sync(once, addDays(date, -1))).toBe(once);
    // 保存して読み直しても同じ。
    const store = storage();
    saveTodayMatch(store, once);
    expect(loadTodayMatch(store)).toEqual(JSON.parse(JSON.stringify(once)));
  });

  it('札は、いちばん新しい1つだけ。見たら消え、古いものへ戻らない', () => {
    const state = play(start(), ['win']);
    const day = addDays(state.last.day, 3);
    const opened = sync(state, day);
    expect(publishedNews(opened, day).filter((entry) => entry.day > state.last.day).length).toBeGreaterThan(1);
    expect(freshNews(opened, day)).toEqual(publishedNews(opened, day).at(-1));
    const seen = seeTodayNews(opened, day);
    expect(freshNews(seen, day)).toBeNull();
    expect(todayNewsBanner(seen, day)).toBeNull();
    expect(seeTodayNews(seen, day)).toBe(seen);
    expect(freshNews(seen, addDays(day, 1))).not.toBeNull();
  });

  it('1週間より前の知らせは、札に出さない', () => {
    const state = sync(start({ weekday: 5 }), '2026-12-24');
    expect(freshNews({ ...state, schedule: { ...state.schedule, date: '2027-02-01' } }, '2027-01-20')).toBeNull();
  });

  it('しばらく休むと止まり、再開した日から出し直す。同じ日に2つは出ない', () => {
    const state = sync(play(start(), ['win']), '2026-12-28');
    const paused = pauseToday(state);
    expect(publishedNews(paused, '2027-04-01')).toEqual(publishedNews(state, '2026-12-28'));
    expect(sync(paused, '2027-04-01').run.news).toEqual(paused.run.news);
    const back = sync(resumeToday(paused, '2027-04-05'), '2027-04-05');
    const days = back.run.news.log.map(({ day }) => day);
    expect(new Set(days).size).toBe(days.length);
    expect(days.filter((day) => day >= '2027-04-05').length).toBeGreaterThan(2);
    expect(days.every((day) => day < back.schedule.date)).toBe(true);
    expect(new Set(back.run.news.log.map(({ id }) => id)).size).toBe(days.length);
  });

  it('曜日を変えても、出た知らせは残り、同じ日に2つは出ない', () => {
    const state = sync(play(start(), ['win']), '2026-12-28');
    const before = publishedNews(state, '2026-12-28');
    const moved = sync(setTodayWeekday(state, { weekday: 4, today: '2026-12-28' }), '2026-12-28');
    expect(publishedNews(moved, '2026-12-28')).toEqual(before);
    const days = moved.run.news.log.map(({ day }) => day);
    expect(new Set(days).size).toBe(days.length);
    expect(days.every((day) => day < moved.schedule.date)).toBe(true);
  });

  it('時計を先に進めて戻しても、再開すれば今の日付から出る', () => {
    const ahead = sync(start(), '2030-01-01');
    const back = sync(resumeToday(pauseToday(seeTodayProxy(ahead)), '2026-12-22'), '2026-12-22');
    expect(back.run.news.log.every(({ day }) => day < back.schedule.date)).toBe(true);
    expect(publishedNews(back, addDays(back.schedule.date, -1)).length).toBeGreaterThan(0);
  });
});

describe('ほかの棋士の結果と、自分の相手', () => {
  it('羽音の1局目は、あなたの結果と合う。次の日に出て、次の相手が決まる', () => {
    for (const [outcome, key] of /** @type {const} */ ([['win', 'own-next-win'], ['loss', 'own-next-lose']])) {
      const state = play(start(), [outcome]);
      const day = addDays(state.last.day, 1);
      const [entry] = publishedNews(state, day).slice(-1);
      expect(entry).toMatchObject({ table: 'own', day });
      expect((outcome === 'win' ? entry.winner : entry.loser).story).toBe(HANANE);
      expect(outcome === 'win' ? entry.win : entry.lose).toBe(state.run.pending.opponentId);
      expect(newsLineKey(state.run, entry)).toBe(key);
    }
  });

  it('3局目の相手も、知らせのとおり', () => {
    const won = play(start(), ['win', 'loss']);
    expect(publishedNews(won, addDays(won.last.day, 1)).at(-1)).toMatchObject({ table: 'own', win: won.run.pending.opponentId, label: '敗者復活戦 1回戦' });
    const lost = play(start(), ['loss', 'win']);
    expect(publishedNews(lost, addDays(lost.last.day, 1)).at(-1)).toMatchObject({ table: 'own', lose: lost.run.pending.opponentId, label: 'ランキング戦 決勝' });
  });

  it('いろいろな種と勝ち負けで何期続けても、知らせと相手が食い違わない', () => {
    for (let seed = 1; seed <= 24; seed += 1) {
      const rng = createRng(seed * 7919);
      let state = start({ seed: seed * 31337 });
      for (let game = 0; game < 40; game += 1) {
        const { date } = state.schedule;
        const eve = addDays(date, -1);
        const opened = sync(state, eve);
        checkSeason(opened, eve);
        const shown = publishedNews(opened, eve);
        const days = shown.map(({ day }) => day);
        expect(new Set(days).size).toBe(days.length);
        expect(describeNews(opened, eve)?.lines[0] ?? 'なし').not.toMatch(/[{}]|undefined/);
        const { run } = opened;
        // 決勝トーナメントと三番勝負の前には、相手が決まる知らせが出ている。
        if (run.phase === 'main') expect(shown.some(({ ahead, table, round, win }) => !ahead && table === yourTable(run, run.news) && round === 3 && win === run.opponents.main)).toBe(true);
        if (run.phase === 'playoff' && !run.playoff.games.length) expect(shown.filter(({ ahead }) => !ahead).at(-1)).toMatchObject({ table: 'side', win: run.opponents.playoff });
        if (run.mode === 'defense' && !run.userGames.length) expect(shown.at(-1)).toMatchObject({ decides: true, win: run.opponents.finals });
        state = sync(recordTodayGame(sync(opened, date), rng.next() < 0.62 ? 'win' : 'loss', { day: date }).state, date);
      }
    }
  });

  it('羽音は、ほかの棋士として挑戦者にならない', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      for (const outcomes of [['loss', 'loss'], ['win', 'win', 'loss'], [...WINS(5), ...WINS(4)]]) {
        const state = play(start({ seed: seed * 101 }), outcomes);
        for (const game of state.run.news.games.filter(({ table, id }) => table === 'playoff' || id === 'last:playoff' || id === 'last:finals')) {
          for (const id of [game.win, game.lose]) expect(state.run.news.cast[id].story).not.toBe(HANANE);
        }
      }
    }
  });
});

describe('来期と、前の期のその後', () => {
  it('敗退した次の週に、だれが挑戦して竜王が守ったかが出て、次の期の竜王と合う', () => {
    const state = play(start(), ['loss', 'loss']);
    expect(state.run.no).toBe(2);
    const eve = addDays(state.schedule.date, -1);
    const last = publishedNews(state, eve).filter(({ table }) => table === 'last');
    expect(last.map(({ id }) => id)).toEqual(['last:own', 'last:playoff', 'last:finals']);
    expect(last.at(-1)).toMatchObject({ no: 1, win: state.run.opponents.finals });
    expect(last.at(-1).lose).toBe(last.at(-2).win);
    expect(newsText(last.at(-1))).toBe('天鷺善彦竜王が防衛');
    // 知らせは次の期の対局の前に終わり、今期の1局目のあとには「前の期」を出さない。
    expect(publishedNews(play(state, ['win']), '2027-03-01').filter(({ table, day }) => table === 'last' && day > eve)).toEqual([]);
  });

  it('七番勝負のあいだは来期のランキング戦が出て、来期はその相手と当たる', () => {
    const state = play(start(), [...WINS(5), 'loss', 'loss', 'win']);
    expect(state.run.phase).toBe('finals');
    const { ahead } = state;
    expect(publishedNews(state, addDays(state.schedule.date, -1)).filter((entry) => entry.ahead).length).toBeGreaterThan(6);
    const next = play(state, ['loss', 'loss']);
    expect(next.run).toMatchObject({ no: 2, phase: 'main' });
    expect(next.run.opponents).toMatchObject(ahead.opponents);
    expect(next.ahead).toBeNull();
    // 来期として出た知らせは、今期の知らせとして残る。
    const before = publishedNews(state, addDays(state.schedule.date, -1)).filter((entry) => entry.ahead);
    const after = names(publishedNews(next, next.last.day));
    for (const name of names(before)) expect(after).toContain(name);
  });

  it('竜王の防衛戦の前は、休みの2週間で挑戦者が決まる。前の竜王の善彦も出る', () => {
    const state = defending();
    expect(state).toMatchObject({ champion: true, run: { mode: 'defense' } });
    const { date } = state.schedule;
    expect(daysBetween(state.last.day, date)).toBe(14);
    const shown = publishedNews(state, addDays(date, -1)).filter(({ day }) => day > state.last.day);
    expect(shown.length).toBeGreaterThanOrEqual(7);
    expect(shown.filter(({ table }) => table === 'playoff').at(-1)).toMatchObject({ decides: true, win: state.run.opponents.finals });
    expect(Object.values(state.run.news.cast).some(({ story }) => story === YOSHIHIKO)).toBe(true);
    expect(describeNews(state, addDays(date, -1))).toMatchObject({ field: { count: '挑戦者が決定' } });
  });

  it('来期の相手は、名簿から引退しても、世界を戻しても、知らせに出た名前で出てくる', () => {
    const state = play(start(), [...WINS(5), 'loss', 'loss', 'loss']);
    const { main, playoff } = state.ahead.opponents;
    const other = createRoster({ seed: 99, userGroup: 6 });
    delete other.players[main];
    const { date } = state.schedule;
    const next = sync(recordTodayGame(sync(state, date), 'loss', { day: date }).state, date, { roster: other });
    expect(next.run.opponents).toMatchObject({ main, playoff });
    expect(next.run.players[main].name).toBe(state.ahead.cast[main].name);
    expect(next.run.players[playoff].name).toBe(state.ahead.cast[playoff].name);
  });
});

describe('前からの保存と、壊れた保存', () => {
  it('知らせのない途中の保存でも、いま決まっている相手に合う知らせが、これからの日に出る', () => {
    for (const outcomes of [[], ['win'], ['loss', 'win'], WINS(2), WINS(3), WINS(4), WINS(6), WINS(9), [...WINS(9), 'win', 'loss']]) {
      const state = play(start(), outcomes);
      const old = oldSave(state);
      const today = addDays(old.schedule.date, -4);
      const opened = sync(old, today);
      expect(opened.run.opponents).toEqual(old.run.opponents);
      expect(opened.run.userGames).toEqual(old.run.userGames);
      expect(opened.run.pending).toEqual(old.run.pending);
      checkSeason(opened, today);
      expect(opened.run.news.log.every(({ day }) => day >= today)).toBe(true);
      expect(publishedNews(opened, addDays(old.schedule.date, -1)).length, String(outcomes)).toBeGreaterThan(0);
      // 対局も、そのまま続けられる。
      expect(play(opened, ['win']).last.win).toBe(true);
    }
  });

  it('終わった期のまま残っていた保存は、その期のその後から出す', () => {
    const { date } = start().schedule;
    const first = recordTodayGame(start(), 'loss', { day: date }).state;
    const done = oldSave(recordTodayGame(first, 'loss', { day: first.schedule.date }).state);
    const opened = sync(done, done.last.day);
    expect(publishedNews(opened, addDays(opened.schedule.date, -1)).some(({ id }) => id === 'last:finals')).toBe(true);
  });

  it('知らせだけが壊れていたら、対局の記録を残して作り直す', () => {
    const store = storage();
    const state = play(start(), ['win']);
    store.setItem(TODAY_MATCH_KEY, JSON.stringify({ ...state, ahead: { no: 2 }, run: { ...state.run, news: { log: 'x' } } }));
    const loaded = loadTodayMatch(store);
    expect(loaded.run.userGames).toEqual(state.run.userGames);
    expect(loaded.run.news).toBeUndefined();
    expect(loaded.ahead).toBeNull();
    const opened = sync(loaded, '2026-12-28');
    expect(publishedNews(opened, '2027-01-01').length).toBeGreaterThan(0);
    // 名簿がなくても、対局は続けられる。
    expect(todayStatus(loaded, '2026-12-28').kind).toBe('far');
  });
});

describe('知らせの言葉', () => {
  it('苗字と段位で書き、同じ苗字どうしのときだけ名前まで書く。物語の人物は名前まで', () => {
    const person = (name, dan = '八段', story = null) => ({ name, dan, rating: 1, story });
    expect(newsName(person('佐々木大輔'))).toBe('佐々木八段');
    expect(newsName(person('中村剛'), [person('中村誠')])).toBe('中村剛八段');
    expect(newsName(person('天鷺羽音', '四段', HANANE))).toBe('天鷺羽音四段');
    expect(newsName(person('木', '六段'))).toBe('木六段');
  });

  it('緑のホームの札にも、同じ結果を出す', () => {
    const state = sync(play(start(), ['win']), '2026-12-27');
    const banner = todayNewsBanner(state, '2026-12-27');
    expect(banner).toMatchObject({ id: 'today-news', title: 'ランキング戦 1回戦', lead: 'ランキング戦 1回戦' });
    expect(banner.text).toMatch(/^天鷺羽音四段が.+に勝ち$/);
    expect(banner.big).toBe('天鷺羽音四段が勝ち');
    expect(banner.note).toMatch(/^相手は/);
    // 番勝負が決まったら、何が決まったかを大きく出す。
    const crowned = defending();
    const eve = addDays(crowned.schedule.date, -1);
    expect(todayNewsBanner(sync(crowned, eve), eve)).toMatchObject({ big: '挑戦者が決定', note: expect.stringMatching(/段$/) });
  });

  it('推しの棋士と、この期に指した棋士は、もう1文で伝える', () => {
    const state = sync(play(start(), ['win', 'loss']), '2027-01-03');
    const entry = publishedNews(state, '2027-01-03').at(-1);
    expect(describeNews(state, '2027-01-03').lines[1]).toMatch(/とは、ランキング戦 1回戦で当たったね。$/);
    expect(describeNews(state, '2027-01-03', { oshiId: entry.lose }).lines[1]).toMatch(/推しの棋士/);
    const { field } = describeNews(state, '2027-01-03');
    expect(field.people.map(({ note, state: at }) => `${note}:${at}`).sort()).toEqual(['0勝2敗:out', '1勝1敗:in', '2勝0敗:decided']);
  });

  it('残っている棋士は、知らせのたびに減っていく', () => {
    let state = play(start(), WINS(2));
    /** @type {number[]} */
    const counts = [];
    for (let day = addDays(state.last.day, 1); day < state.schedule.date; day = addDays(day, 1)) {
      state = sync(state, day);
      const entry = publishedNews(state, day).at(-1);
      if (entry?.table !== 'm' || entry.day !== day) continue;
      counts.push(describeNews(state, day).field.people.filter(({ state: at }) => at !== 'out').length);
    }
    expect(counts.at(-1)).toBe(1);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });
});
