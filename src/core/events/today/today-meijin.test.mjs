import { describe, expect, it } from 'vitest';
import { createRng } from '../ryuo/ryuo-random.mjs';
import { createRoster } from '../ryuo/ryuo-roster.mjs';
import { USER_ID } from '../ryuo/ryuo.mjs';
import { describeMatchStage, stageVenue } from '../../match/match-stage.mjs';
import { tournamentTimeControl } from '../../match/time-control.mjs';
import { todayProxyRelay } from '../../relay/relay-games.mjs';
import { todayPart } from '../parts/today.mjs';
import { todayAward } from '../season-award.mjs';
import { HANANE, YOSHIHIKO, storyMemberId } from '../ryuo/ryuo-story.mjs';
import { recommendedDifficulty, recommendedWorldLevel } from '../ryuo/ryuo-strength.mjs';
import { createJunni, gamesUntil, junniFirst, junniMarks, junniOutlook, junniTable, shownGames } from './today-junni.mjs';
import { describeJunni } from './today-junni-view.mjs';
import {
  TODAY_MATCH_KEY, canSwitchToday, createTodayMatch, describeToday, loadTodayMatch, nextTodaySeason, pauseToday, recordTodayGame, resumeToday, saveTodayMatch, seeTodayProxy, setTodayWeekday,
  switchTodayEvent, syncToday, todaySceneId,
} from './today-match.mjs';
import { publishedNews, seeTodayNews } from './today-news.mjs';
import { describeNews, newsText, newsTitle, todayNewsBanner } from './today-news-view.mjs';
import { addDays, daysBetween } from './today-schedule.mjs';
import { dateCells, gameCells, proxyText, todayBanner, todayMilestone } from './today-words.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const world = { difficulty: recommendedDifficulty(20), world: recommendedWorldLevel(20) };
const season = { roster, world, userLevel: 20 };
const start = (options = {}) => createTodayMatch({ weekday: 6, today: '2026-12-22', seed: 7, ...season, ...options });
const sync = (state, today, options = {}) => syncToday(state, { today, seed: 1000 + state.history.length * 17, ...season, ...options });
/** 対局の日に勝ち負けを付け、その日のうちにホームを開く。 */
const play = (state, outcomes, options = {}) => outcomes.reduce((current, outcome) => {
  const { date } = current.schedule;
  return sync(recordTodayGame(sync(current, date, options), outcome, { day: date }).state, date, options);
}, state);
const WINS = (count) => Array(count).fill('win');
const LOSSES = (count) => Array(count).fill('loss');
/** 竜王戦の1期目を2連敗して、名人戦の期の始め。 */
const meijin = (options = {}) => play(start(options), LOSSES(2), options);
const flat = (value) => JSON.parse(JSON.stringify(value));
const memory = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
};
const eveOf = (state) => addDays(state.schedule.date, -1);
/** 自分が1位になれる種を探す。 */
const challenger = () => {
  for (let seed = 1; seed < 200; seed += 1) {
    const state = play(meijin({ seed }), WINS(5));
    if (state.run.phase === 'finals') return state;
  }
  throw new Error('1位になれる種がない');
};

describe('竜王戦と名人戦の行き来', () => {
  it('はじめは竜王戦。期が終わるたびに、別の棋戦になる', () => {
    const state = start();
    expect(state.run.event).toBe('ryuo');
    const second = play(state, LOSSES(2));
    expect(second.run).toMatchObject({ event: 'meijin', no: 1, mode: 'challenge', phase: 'junni', pending: { label: '順位戦 1回戦', phase: 'junni' } });
    expect(second.no).toBe(1);
    const third = play(second, LOSSES(5));
    expect(third.run).toMatchObject({ event: 'ryuo', no: 2 });
    expect(third.history.map(({ event, no }) => `${event}${no}`)).toEqual(['ryuo1', 'meijin1']);
    expect(play(third, LOSSES(2)).run).toMatchObject({ event: 'meijin', no: 2 });
  });

  it('いろいろな種と勝ち負けで、どちらの棋戦も止まらず、同じ局をくり返さず、知らせと表が食い違わない', () => {
    const seen = new Set();
    for (let seed = 1; seed <= 24; seed += 1) {
      const rng = createRng(seed * 7919);
      const people = seed % 3 ? season : { ...season, roster: createRoster({ seed: seed * 5, userGroup: 6 }) };
      let state = start({ seed: seed * 31337, ...people });
      /** @type {string[]} */
      const labels = [];
      for (let game = 0; game < 40; game += 1) {
        const { date } = state.schedule;
        for (let day = state.schedule.lastSeen; day < date; day = addDays(day, 1)) {
          state = sync(state, day, people);
          checkJunni(state, day);
        }
        const eve = addDays(date, -1);
        const shown = publishedNews(state, eve);
        expect(new Set(shown.map(({ day }) => day)).size).toBe(shown.length);
        expect(new Set(shown.map(({ key }) => key)).size).toBe(shown.length);
        state = sync(state, date, people);
        checkJunni(state, date);
        const { run } = state;
        labels.push(`${run.event}${run.no} ${run.pending.phase} ${run.pending.label}`);
        seen.add(`${run.event}:${run.mode}:${run.phase}`);
        const before = state;
        const { state: next, step } = recordTodayGame(state, rng.next() < 0.7 ? 'win' : 'loss', { day: date });
        expect(before).toEqual(state);
        // 期が終わるのは結果が決まったときだけ。次の一局は、いつも前と違う。
        if (next.run.phase === 'done') expect(['out', 'crown', 'defend', 'finals-lost', 'title-lost']).toContain(step);
        else expect(next.run.pending).not.toEqual(run.pending);
        expect(next.schedule.date > date).toBe(true);
        state = sync(next, date, people);
      }
      expect(new Set(labels).size).toBe(labels.length);
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(['meijin:challenge:finals', 'meijin:challenge:junni', 'meijin:defense:finals', 'ryuo:challenge:ranking', 'ryuo:challenge:finals', 'ryuo:defense:finals']));
  }, 60000);

  it('順位・名人・通過・竜王は、もう片方の棋戦のあいだも残る', () => {
    const state = play(play(start(), WINS(9)), LOSSES(5));
    expect(state).toMatchObject({ champion: true, passed: true, reigns: 1, run: { event: 'ryuo', mode: 'defense' } });
    expect(state.meijin.rank).toBe(junniTable(state.meijin && play(start(), WINS(9)).run.league, Array(5).fill(false)).find(({ you }) => you).place);
  });

  it('防衛戦の前だけ、1週休む', () => {
    const crowned = play(start(), WINS(9));
    expect(crowned.run.event).toBe('meijin');
    expect(daysBetween(crowned.last.day, crowned.schedule.date)).toBe(7);
    const done = play(crowned, LOSSES(4));
    const defense = play(done, LOSSES(1));
    expect(defense.run).toMatchObject({ event: 'ryuo', mode: 'defense' });
    expect(daysBetween(defense.last.day, defense.schedule.date)).toBe(14);
    expect(nextTodaySeason(defense)).toEqual({ event: 'meijin', mode: 'challenge' });
  });
});

/** 順位戦の表と、出た知らせ・次の相手が食い違わないか。 */
function checkJunni(state, today) {
  const { run } = state;
  const entry = publishedNews(state, today).at(-1);
  const words = describeNews(state, today);
  expect(JSON.stringify([words, todayNewsBanner(state, today), todayBanner(state, today)])).not.toMatch(/undefined|[^"]\{\w+\}|NaN/);
  if (!run.league) return;
  const defense = run.mode === 'defense';
  const { league, players } = run;
  const hanane = Object.keys(players).find((id) => players[id].story === HANANE);
  const marks = junniMarks(run);
  const shown = shownGames(state, today);
  // 総当たり: 全員が5回戦で、違う5人と1回ずつ。
  const pairs = [...league.games.map(({ round, win, lose }) => [round, win, lose]), ...league.rivals.map((id, index) => [index + 1, USER_ID, id])];
  for (const id of league.order) {
    const mine = pairs.filter((pair) => pair.includes(id));
    expect(new Set(mine.map(([round]) => round)).size).toBe(5);
    expect(new Set(mine.map(([, a, b]) => (a === id ? b : a))).size).toBe(5);
  }
  // 出た知らせは全部表に入り、表に入った今の回戦の結果は、対局の日の前なら全部知らせに出ている。
  const news = publishedNews(state, today).filter(({ table, ahead }) => table === 'junni' && !ahead);
  for (const { id, win, lose } of news) {
    const game = league.games.find((item) => item.id === id);
    expect([game.win, game.lose]).toEqual([win, lose]);
    if (!defense) expect(shown.map((item) => item.id)).toContain(id);
  }
  if (!defense && !state.run.news.open && today < state.schedule.date && marks.length < 5) {
    for (const { id, round } of shown) if (round === marks.length) expect(news.map((item) => item.id)).toContain(id);
    // 最終局は、自分が指し終えるまで出さない。
    expect(shown.every(({ round }) => round <= marks.length)).toBe(true);
  }
  if (defense) {
    expect(junniFirst(league, [])).toBe(run.opponents.finals);
    expect(hanane).toBeUndefined();
    if (today >= state.schedule.date && !run.userGames.length) expect(news.at(-1)).toMatchObject({ decides: true, champ: run.opponents.finals });
  } else {
    expect(Object.values(players).filter(({ story }) => story === HANANE)).toHaveLength(1);
    if (players[run.opponents.finals].story !== HANANE) expect(players[league.rivals[3]].story).toBe(HANANE);
    expect(league.rivals.some((id) => players[id].story === YOSHIHIKO)).toBe(false);
    if (run.phase === 'junni') expect(run.pending.opponentId).toBe(league.rivals[marks.length]);
  }
  const table = describeJunni(state, today, entry);
  expect(table.rows.map(({ place }) => place)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(table.line).not.toMatch(/undefined|[{}]/);
}

describe('順位戦の表と見通し', () => {
  const order = ['a', 'b', 'c', 'd', 'e', USER_ID];
  const rivals = ['a', 'b', 'c', 'd', 'e'];
  const ratings = Object.fromEntries(order.map((id) => [id, 1700]));

  it('同じ勝ち数なら、期の始めの順位が上の人が上', () => {
    const league = createJunni({ order, rivals, ratings, rng: createRng(4) });
    for (let mask = 0; mask < 32; mask += 1) {
      const marks = rivals.map((_, index) => Boolean((mask >> index) & 1));
      const rows = junniTable(league, marks);
      expect(rows.reduce((sum, { wins }) => sum + wins, 0)).toBe(15);
      rows.slice(1).forEach((row, index) => expect(rows[index].wins > row.wins || (rows[index].wins === row.wins && rows[index].rank < row.rank)).toBe(true));
    }
  });

  it('見通しは、残りの全部の場合を数えた答えと合う', () => {
    const rng = createRng(90);
    for (let turn = 0; turn < 40; turn += 1) {
      const place = turn % 6;
      const seats = [...rivals];
      seats.splice(place, 0, USER_ID);
      const league = createJunni({ order: seats, rivals, ratings, rng });
      const played = 2 + (turn % 4);
      const marks = Array.from({ length: played }, () => rng.next() < 0.7);
      const games = gamesUntil(league, turn % 2 ? played : played - 1);
      const outlook = junniOutlook(league, marks, games);
      // 別のやり方で数え直す: 残りの対局の全部の組み合わせで、最後の表の1位を見る。
      const open = league.games.filter(({ id }) => !games.some((game) => game.id === id));
      const left = 5 - played;
      const firsts = (/** @type {number} */ wins) => {
        const all = [];
        for (let mask = 0; mask < 2 ** (open.length + left); mask += 1) {
          const own = Array.from({ length: left }, (_, index) => Boolean((mask >> (open.length + index)) & 1));
          if (own.slice(0, wins).includes(false)) continue;
          const extra = open.map((game, index) => ((mask >> index) & 1 ? { ...game, win: game.lose, lose: game.win } : game));
          all.push({ first: junniTable(league, [...marks, ...own], [...games, ...extra])[0].id === USER_ID, own, extra });
        }
        return all;
      };
      const every = firsts(0);
      const some = every.some(({ first }) => first);
      const expected = !some ? 'none' : every.every(({ first }) => first) ? 'sure' : left && firsts(1).every(({ first }) => first) ? 'next' : left && firsts(left).every(({ first }) => first) ? 'own' : 'wait';
      expect(outlook.kind).toBe(expected);
      if (!outlook.wait) continue;
      const { ids, how } = outlook.wait;
      for (const { first, extra } of firsts(left)) {
        const lost = ids.filter((id) => extra.some(({ lose }) => lose === id)).length;
        expect(first).toBe(how === 'all' ? lost === ids.length : lost > 0);
      }
    }
  });

  it('羽音は、あなたの勝ち負けがどうなっても1位にならない', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const league = createJunni({ order: ['d', 'a', 'b', 'c', 'e', USER_ID], rivals, ratings: { ...ratings, d: 1950 }, rng: createRng(seed), notFirst: 'd' });
      for (let mask = 0; mask < 32; mask += 1) expect(junniFirst(league, rivals.map((_, index) => Boolean((mask >> index) & 1)))).not.toBe('d');
    }
  });

  it('準備のシートの「勝てば／負ければ」は、実際に起きることと合う', () => {
    let checked = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const rng = createRng(seed * 13);
      let state = meijin({ seed });
      for (let game = 0; game < 4; game += 1) state = play(state, [rng.next() < 0.75 ? 'win' : 'loss']);
      const { stakes } = state.run.pending;
      expect(state.run.pending.label).toBe('順位戦 最終局');
      for (const [outcome, words] of /** @type {const} */ ([['win', stakes.win], ['loss', stakes.lose]])) {
        const { step } = recordTodayGame(state, outcome, { day: state.schedule.date });
        if (words === '名人への挑戦者') expect(step).toBe('challenger');
        else if (words === '挑戦はなし' || words.includes('位')) expect(step).toBe('out');
        else expect(words).toMatch(/の結果待ち$|^ほかの結果しだい$/);
        checked += Number(words === '名人への挑戦者');
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('名人戦の期', () => {
  it('1位なら名人に挑戦し、4勝で名人。次の名人戦は防衛戦で、勝った人が挑戦してくる', () => {
    const state = challenger();
    expect(state.last).toMatchObject({ step: 'challenger', closing: { rows: expect.any(Array) } });
    expect(state.last.closing.rows[0]).toMatchObject({ you: true, place: 1, wins: 5 });
    expect(state.last.closing.text).toMatch(/挑戦者に！$/);
    expect(state.run.pending).toMatchObject({ label: '名人戦七番勝負 第1局', need: 4, stakes: { goal: '名人まであと4勝' } });
    expect(state.run.players[state.run.opponents.finals]).toMatchObject({ story: YOSHIHIKO, dan: '名人' });
    expect(todaySceneId(state.run)).toBe('today-meijin-open');
    const crowned = play(state, WINS(4));
    expect(crowned).toMatchObject({ meijin: { champion: true, reigns: 1, rank: 1, no: 1 }, last: { step: 'crown' }, run: { event: 'ryuo' } });
    expect(describeToday(crowned)).toMatchObject({ titles: ['名人'] });
    const defense = play(crowned, LOSSES(2));
    expect(defense.run).toMatchObject({ event: 'meijin', no: 2, mode: 'defense', phase: 'finals' });
    expect(daysBetween(defense.last.day, defense.schedule.date)).toBe(14);
    expect(todaySceneId(defense.run)).toBe('today-meijin-defense-open');
    const eve = eveOf(defense);
    const shown = publishedNews(defense, eve).filter(({ table }) => table === 'junni');
    expect(shown).toHaveLength(3);
    const { finals } = defense.run.opponents;
    expect(shown.at(-1)).toMatchObject({ decides: true, champ: finals });
    expect(newsText(shown.at(-1))).toMatch(/が挑戦者に決定$/);
    expect(describeNews(defense, eve).lines[0]).toMatch(/^名人のあなたに挑戦するのは、/);
    // 名人を失うと、次の名人戦は1位から。挑戦してきた人が名人。
    const lost = play(defense, LOSSES(4));
    expect(lost.meijin).toMatchObject({ champion: false, rank: 1, holderId: finals });
    const again = play(lost, LOSSES(2));
    expect(again.run).toMatchObject({ event: 'meijin', mode: 'challenge', opponents: { finals } });
    expect(again.run.league.order[0]).toBe(USER_ID);
  });

  it('期の終わりの順番が、次の期の順位になる', () => {
    for (let seed = 1; seed < 12; seed += 1) {
      const state = play(meijin({ seed }), ['win', 'win', 'loss', 'loss', 'win']);
      if (state.run.event !== 'ryuo') continue;
      const { place } = state.last.closing.rows.find(({ you }) => you);
      expect(state.meijin.rank).toBe(place);
      const next = play(state, LOSSES(2));
      expect(next.run.league.order.indexOf(USER_ID)).toBe(place - 1);
    }
  });

  it('挑戦できなかった期は、次の週に挑戦者と結果が出て、次の期の名人と合う', () => {
    const before = play(meijin(), LOSSES(4));
    const state = play(before, LOSSES(1));
    const eve = eveOf(state);
    const past = publishedNews(state, eve).filter(({ table }) => table === 'last');
    expect(past.map(({ id }) => id)).toEqual(['last:challenge', 'last:finals']);
    expect(past.map(newsTitle)).toEqual(['名人戦七番勝負', '名人戦七番勝負']);
    expect(newsText(past[0])).toMatch(/が名人に挑戦$/);
    expect(past[0].win).toBe(junniFirst(before.run.league, Array(5).fill(false)));
    expect(past[1]).toMatchObject({ event: 'meijin', no: 1, win: before.run.opponents.finals, lose: past[0].win });
    expect(describeNews(state, past[1].day)).toMatchObject({ winner: { dan: '名人' } });
    expect(describeNews(state, past[1].day).lines[0]).toMatch(/^前の期の名人戦は、天鷺善彦名人の防衛で終わったよ。/);
    expect(todayNewsBanner(sync(state, past[0].day), past[0].day)).toMatchObject({ big: '名人に挑戦' });
    expect(play(state, LOSSES(2)).run.opponents.finals).toBe(before.run.opponents.finals);
  });

  it('竜王戦を通過していれば、名人戦の七番勝負のあいだに次の竜王戦のランキング戦が出て、その相手と当たる', () => {
    for (let seed = 1; seed < 60; seed += 1) {
      const state = play(play(start({ seed }), ['win', 'win', 'loss']), WINS(5));
      if (state.run.phase !== 'finals') continue;
      const { ahead } = state;
      expect(ahead.no).toBe(2);
      const shown = publishedNews(state, eveOf(state)).filter((entry) => entry.ahead);
      expect(shown.length).toBeGreaterThan(2);
      expect(newsTitle(shown[0])).toMatch(/^竜王戦 \d組/);
      const next = play(state, LOSSES(4));
      expect(next.run).toMatchObject({ event: 'ryuo', no: 2, phase: 'main' });
      expect(next.run.opponents).toMatchObject(ahead.opponents);
      return;
    }
    throw new Error('1位になれる種がない');
  });

  it('棋士の世界の名人がプレイヤーでも、羽音でも、いなくても、始められる', () => {
    const hanane = storyMemberId(roster, HANANE);
    for (const holder of [USER_ID, hanane, null, 'いない人']) {
      const list = { ...roster, titles: { ...roster.titles, meijin: holder } };
      const state = meijin({ roster: list });
      const { finals } = state.run.opponents;
      expect(state.run.players[finals].dan).toBe('名人');
      if (holder === hanane) expect(finals).toBe(hanane);
      else expect(state.run.players[finals].junni ?? list.players[finals].junni).toBe('A');
      expect(new Set([...state.run.league.rivals, finals]).size).toBe(6);
    }
  });
});

describe('日程を動かしたときの順位表', () => {
  it('分身が最終局を指しても、最後の表と結果が残り、次の期へ進む', () => {
    const state = play(meijin(), ['win', 'loss', 'win', 'win']);
    const later = sync(state, addDays(state.schedule.date, 40));
    expect(later.proxy).toMatchObject({ event: 'meijin', phase: 'junni', seen: false, closing: { rows: expect.any(Array) } });
    expect(later.last).toMatchObject({ proxy: true, closing: later.proxy.closing });
    expect(proxyText(later.proxy)).toMatch(/順位戦は\d勝\d敗。/);
    expect(later.run.event === 'ryuo' || later.run.phase === 'finals').toBe(true);
    expect(sync(seeTodayProxy(later), later.schedule.lastSeen).run).toEqual(later.run);
  });

  it('対局の日に出た表は、曜日を変えても、休んで再開しても、分身の結果を見ないまま延びても、引っこまない', () => {
    // 次の日に対局なので、ほかの2局は1つも知らせに出せない。
    const base = play(meijin({ weekday: 6 }), ['win']);
    const late = sync(base, addDays(base.schedule.date, 5));
    const next = sync(recordTodayGame(late, 'win', { day: late.schedule.lastSeen }).state, late.schedule.lastSeen);
    const today = next.schedule.date;
    const state = sync(next, today);
    expect(shownGames(state, today)).toHaveLength(4);
    const moved = sync(setTodayWeekday(state, { weekday: 1, today }), today);
    expect(shownGames(moved, today)).toHaveLength(4);
    const paused = pauseToday(state);
    expect(shownGames(paused, today)).toHaveLength(4);
    const back = sync(resumeToday(paused, addDays(today, 30)), addDays(today, 30));
    expect(shownGames(back, addDays(today, 30))).toHaveLength(4);
    // もう表に入れた回戦は、あとから知らせに出さない。
    expect(back.run.news.log.filter(({ id, day }) => day > today && id.startsWith('junni:'))).toEqual([]);
    const proxy = { ...state, proxy: { seen: false } };
    const later = sync(proxy, addDays(today, 40));
    expect(later.run.userGames).toHaveLength(state.run.userGames.length);
    expect(shownGames(later, later.schedule.lastSeen)).toHaveLength(4);
  });

  it('休みに入る前に出ていない結果は、休みのあいだは出ず、再開すると出る', () => {
    const state = play(meijin(), ['win']);
    const paused = pauseToday(state);
    expect(shownGames(paused, addDays(state.last.day, 60))).toHaveLength(0);
    const day = addDays(state.last.day, 60);
    const back = sync(resumeToday(paused, day), day);
    expect(shownGames(back, back.schedule.date)).toHaveLength(2);
    expect(play(back, LOSSES(4)).run.event).toBe('ryuo');
  });
});

describe('棋戦の選び直し', () => {
  const swap = (state, today = state.schedule.lastSeen) => switchTodayEvent(state, { today, seed: 5, ...season });

  it('1局目を指すまで選び直せる。替わるのはその期だけで、日程は動かない', () => {
    const state = meijin();
    expect(describeToday(state).other).toBe('竜王戦');
    const ryuo = swap(state);
    expect(ryuo.run).toMatchObject({ event: 'ryuo', no: 2 });
    expect(ryuo.schedule).toEqual(state.schedule);
    // 戻すと、同じ期の続き(相手も番号も同じ)。
    const back = swap(ryuo);
    expect(back.run).toMatchObject({ event: 'meijin', no: 1, id: state.run.id, league: state.run.league, pending: state.run.pending });
    expect(swap(back).run).toMatchObject({ id: ryuo.run.id, no: 2 });
    // 選び直した期が終わったら、しまっておいた名人戦の期から。
    const next = play(ryuo, LOSSES(2));
    expect(next.run).toMatchObject({ event: 'meijin', no: 1, id: state.run.id });
    expect(next.shelf).toBeUndefined();
    const played = play(state, ['win']);
    expect(canSwitchToday(played)).toBe(false);
    expect(describeToday(played).other).toBe('');
    expect(swap(played)).toBe(played);
  });

  it('選び直しても、前の期のその後の知らせは続き、同じ知らせも同じ日も2つにならない', () => {
    const state = meijin();
    for (let wait = 0; wait < 6; wait += 1) {
      const today = addDays(state.last.day, wait);
      let current = sync(state, today);
      const before = publishedNews(current, today).map(({ key, day }) => `${key} ${day}`);
      current = seeTodayNews(current, today);
      for (let turn = 0; turn < 3; turn += 1) {
        current = swap(current, today);
        expect(publishedNews(current, today).filter(({ table }) => table === 'last').map(({ key, day }) => `${key} ${day}`)).toEqual(expect.arrayContaining(before));
        const all = publishedNews(current, eveOf(current));
        expect(new Set(all.map(({ day }) => day)).size).toBe(all.length);
        expect(new Set(all.map(({ id, table }) => `${table}${id}`)).size).toBe(all.length);
        if (wait < 5) expect(all.some(({ id }) => id === 'last:finals')).toBe(true);
      }
    }
  });

  it('しまっておいた期を始めるときは、その前の期のその後に入れ替わり、設定も今に合う', () => {
    const ryuo = swap(meijin());
    const next = play({ ...ryuo, settings: { ...ryuo.settings, hintLimit: 0 } }, LOSSES(2));
    expect(next.run.settings.hintLimit).toBe(0);
    const past = publishedNews(next, eveOf(next)).filter(({ table }) => table === 'last');
    expect(past.length).toBeGreaterThan(1);
    expect(past.every(({ event, no }) => event === 'ryuo' && no === 2)).toBe(true);
    expect(play(next, LOSSES(5)).run).toMatchObject({ event: 'ryuo', no: 3 });
  });

  it('竜王の防衛戦を先に指すこともできる', () => {
    const state = play(start(), WINS(9));
    const defense = swap(state);
    expect(defense.run).toMatchObject({ event: 'ryuo', mode: 'defense', no: 2 });
    const eve = eveOf(defense);
    expect(publishedNews(defense, eve).at(-1)).toMatchObject({ decides: true, win: defense.run.opponents.finals });
    expect(play(defense, LOSSES(4)).run).toMatchObject({ event: 'meijin', no: 1 });
  });
});

describe('名人戦の保存', () => {
  /** 前の版の保存の形(棋戦の名前・名人戦の持ち越しがない)。 */
  const older = (state) => {
    const copy = flat(state);
    for (const item of [copy.run, copy.run?.pending, copy.last, copy.proxy, ...(copy.history ?? [])]) if (item) delete item.event;
    copy.run?.news?.games.forEach((game) => delete game.from);
    delete copy.meijin;
    return copy;
  };

  it('前の版の途中の竜王戦は、どの段でもそのまま続き、終わったら名人戦になる', () => {
    for (const outcomes of [[], ['win'], ['loss', 'win'], WINS(2), WINS(3), WINS(4), WINS(5), WINS(8)]) {
      const state = play(start(), outcomes);
      const old = older(state);
      const store = memory();
      store.setItem(TODAY_MATCH_KEY, JSON.stringify(old));
      const loaded = loadTodayMatch(store);
      expect(loaded).toEqual(old);
      const day = eveOf(state);
      const opened = sync(loaded, day);
      const same = sync(state, day);
      expect(opened.run.opponents).toEqual(same.run.opponents);
      expect(older(opened)).toEqual(older(same));
      expect(publishedNews(opened, day)).toEqual(publishedNews(same, day));
      expect(todayBanner(opened, day)).toEqual(todayBanner(same, day));
      let next = opened;
      while (next.run.no === opened.run.no && (next.run.event ?? 'ryuo') === 'ryuo') next = play(next, LOSSES(1));
      expect(next.run).toMatchObject({ event: 'meijin', no: 1 });
      expect(next).toMatchObject({ passed: old.passed, no: old.no });
    }
  });

  it('保存して読み直しても、名人戦の途中がそのまま続く', () => {
    const store = memory();
    for (const state of [meijin(), play(meijin(), ['win', 'loss']), challenger(), switchTodayEvent(meijin(), { today: '2027-01-03', seed: 5, ...season })]) {
      saveTodayMatch(store, state);
      expect(loadTodayMatch(store)).toEqual(state);
    }
  });

  it('壊れた名人戦の期は、その期だけを捨てて次の期を始める。通過や順位は残る', () => {
    const store = memory();
    const state = play(play(start(), ['win', 'win', 'loss']), ['win']);
    const { league } = state.run;
    for (const broken of [{ league: null }, { league: { ...league, games: [] } }, { league: { ...league, rivals: ['x'] } }, { userGames: null }, { opponents: {} }, { pending: null }, { phase: 'finals' }]) {
      store.setItem(TODAY_MATCH_KEY, JSON.stringify({ ...state, run: { ...state.run, ...broken } }));
      const loaded = loadTodayMatch(store);
      expect(loaded.run).toBeNull();
      const next = sync(loaded, loaded.schedule.lastSeen);
      expect(next).toMatchObject({ passed: true, history: state.history });
      expect(play(next, ['win']).last.win).toBe(true);
    }
    store.setItem(TODAY_MATCH_KEY, JSON.stringify({ ...state, meijin: { rank: 'x', no: -3, champion: 'はい' }, shelf: { event: 'なし' } }));
    const loaded = loadTodayMatch(store);
    expect(loaded.shelf).toBeUndefined();
    expect(play(loaded, LOSSES(4)).run.event).toBe('ryuo');
    // 知らせだけが壊れたら、表から作り直す。
    store.setItem(TODAY_MATCH_KEY, JSON.stringify({ ...state, run: { ...state.run, news: 'x' } }));
    const opened = sync(loadTodayMatch(store), state.schedule.lastSeen);
    expect(opened.run.league).toEqual(league);
    expect(publishedNews(opened, eveOf(opened)).filter(({ table }) => table === 'junni')).toHaveLength(2);
  });
});

describe('名人戦の言葉', () => {
  it('札・星取り・日程・判子', () => {
    const state = meijin();
    const { date } = state.schedule;
    expect(todayBanner(state, date)).toMatchObject({ top: '名人戦 順位戦', big: '1回戦!!', koma: 'king' });
    expect(todayBanner(start(), '2026-12-26')).toMatchObject({ koma: 'dragon' });
    expect(gameCells(describeToday(state)).map(({ label }) => label)).toEqual(['1回戦', '2回戦', '3回戦', '4回戦', '最終局']);
    expect(dateCells(describeToday(state)).map(({ label }) => label)).toEqual(['1回戦', '2回戦', '3回戦', '4回戦']);
    const last = play(state, ['win', 'win', 'win', 'win']);
    expect(todayBanner(last, last.schedule.date)).toMatchObject({ big: '最終局!!' });
    expect(todayMilestone('challenger', last.last)).toMatchObject({ weight: 'mid', title: '名人への挑戦権を獲得！' });
    expect(todayMilestone('crown', { event: 'meijin' })).toMatchObject({ weight: 'max', seal: '名人' });
    expect(todayMilestone('crown')).toMatchObject({ seal: '竜王' });
  });

  it('対局の舞台・時計・会場・賞状・終局の窓は、名人戦のもの', () => {
    const junni = meijin();
    const stage = describeMatchStage({ event: 'today', season: junni.run, stakes: junni.run.pending.stakes });
    expect(stage).toMatchObject({ eventText: '第1期 名人戦', scenery: 'sky', weight: 'plain' });
    expect(tournamentTimeControl({ event: 'today', season: junni.run })?.key).toBe('h6');
    const finals = challenger();
    expect(describeMatchStage({ event: 'today', season: finals.run })).toMatchObject({ weight: 'title', twoDay: true, opponentRole: '名人', userRole: '挑戦者', stakes: '名人まであと4勝', venue: stageVenue('today-meijin', 1, 1) });
    expect(tournamentTimeControl({ event: 'today', season: finals.run })?.key).toBe('h9');
    // 竜王戦の期は今までどおり。
    expect(describeMatchStage({ event: 'today', season: start().run })).toMatchObject({ eventText: '第1期 竜王戦', scenery: 'foot' });
    expect(tournamentTimeControl({ event: 'today', season: start().run })?.key).toBe('h5');
    let state = finals;
    let result = null;
    for (let game = 0; game < 4; game += 1) {
      result = todayPart.record(state, 'win', { playerName: 'やこび', today: state.schedule.date });
      state = result.state;
    }
    expect(result).toMatchObject({ milestone: { title: '名人になった！' }, crowned: true, line: '', awards: [{ id: 'today-meijin-1', name: '名人戦', seal: '名', grade: 'gold', prize: '名人獲得', wins: 9, losses: 0 }] });
    expect(todayPart.ending(null, state).doneText).toMatch(/^名人になりました！ 次は竜王戦。.+から始まります。$/);
  });

  it('最終局の終局の窓には、最後の表と結果が出る。千日手は同じ最終局を指し直す', () => {
    const state = play(meijin(), ['win', 'loss', 'win', 'win']);
    const draw = todayPart.record(state, 'draw');
    expect(draw).toMatchObject({ replay: true, state: { run: { pending: { label: '順位戦 最終局' } } } });
    expect(draw.state.run.pending.color).not.toBe(state.run.pending.color);
    const { state: next, line } = todayPart.record(draw.state, 'loss', { today: state.schedule.date });
    expect(line).toMatch(/^3勝2敗で\d位。挑戦者は.+。/);
    const { done, doneText, table } = todayPart.ending(null, next);
    expect([done, table.length]).toEqual([true, 6]);
    expect(doneText).toMatch(/^今期の名人戦はここまで。 次は竜王戦。/);
    expect(todayPart.ending(null, state).table).toBeNull();
  });

  it('分身の1局の棋譜は、名人戦として見られる', () => {
    const state = play(meijin(), ['win']);
    const { proxy } = sync(state, addDays(state.schedule.date, 40));
    expect(todayProxyRelay(proxy)).toMatchObject({ event: 'meijin', label: '順位戦 2回戦', kind: 'game' });
  });
});
