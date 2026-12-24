import { describe, expect, it } from 'vitest';
import { createRoster } from '../events/ryuo/ryuo-roster.mjs';
import { createTodayMatch, pauseToday, recordTodayGame, syncToday } from '../events/today/today-match.mjs';
import { addDays } from '../events/today/today-schedule.mjs';
import { isCalmBanner, sheetTitle, todayBanner } from '../events/today/today-words.mjs';
import { DOT_COLORS, HEADING_SIZE, SMALL, bigLetterSize, dotBanner, dotHeading, missingLetters } from './dot-banner.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const season = { roster, world: { difficulty: 9, world: 20 }, userLevel: 20 };

/** 勝ち負けの組み合わせと、対局の前後の日を総当たりして、出る札とシートの見出しを集める。 */
function everyBanner() {
  const banners = [];
  const titles = new Set();
  let states = [createTodayMatch({ weekday: 6, today: '2026-12-22', seed: 7, ...season })];
  const seen = new Set();
  for (let turn = 0; turn < 60 && states.length; turn += 1) {
    const next = [];
    for (const state of states) {
      const key = `${state.run.event}:${state.run.phase}:${state.run.pending?.label}:${state.run.mode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (let offset = -7; offset <= 6; offset += 1) banners.push(todayBanner({ ...state, last: null, schedule: { ...state.schedule, lastSeen: '2000-01-01' } }, addDays(state.schedule.date, offset)));
      titles.add(sheetTitle('prep', state));
      for (const outcome of ['win', 'loss']) {
        const { state: after } = recordTodayGame(state, outcome, { day: state.schedule.date });
        banners.push(todayBanner(after, state.schedule.date));
        const proxied = syncToday({ ...state, last: null }, { today: addDays(state.schedule.following, 1), seed: turn, ...season });
        banners.push(todayBanner(proxied, addDays(state.schedule.following, 1)));
        titles.add(sheetTitle('proxy', { proxy: { win: outcome === 'win' } }));
        next.push(after.run.phase === 'done' ? syncToday(after, { today: state.schedule.date, seed: turn, ...season }) : after);
      }
    }
    states = next;
  }
  return { banners: banners.filter(({ kind }) => !isCalmBanner(kind)), titles: [...titles, sheetTitle('start', null), sheetTitle('detail', null)] };
}

describe('紺と橙の札のドット絵', () => {
  const { banners, titles } = everyBanner();

  it('どの状態の札とシートの見出しにも、足りない字がない', () => {
    expect(new Set(banners.map(({ kind }) => kind))).toEqual(new Set(['soon', 'day', 'late', 'last', 'done', 'proxy']));
    const missing = new Set(banners.flatMap(({ top, big, foot }) => [
      ...missingLetters(top, SMALL).map((letter) => `上${letter}`), ...missingLetters(big, bigLetterSize(big)).map((letter) => `大${letter}`), ...missingLetters(foot, SMALL).map((letter) => `帯${letter}`),
    ]));
    for (const title of titles) for (const letter of missingLetters(title, HEADING_SIZE)) missing.add(`見出し${letter}`);
    expect([...missing]).toEqual([]);
  });

  it('スマホの幅で、相棒の顔に重ならない大きさに収まる(幅256まで)。使う色は決めた6色だけ', () => {
    const colors = new Set(Object.values(DOT_COLORS));
    for (const banner of banners) {
      const picture = dotBanner(banner);
      expect(picture.width, `${banner.top} ${banner.big}`).toBeLessThanOrEqual(256);
      expect(picture.height).toBe(94);
      for (const color of new Set(picture.grid.flat())) if (color) expect(colors.has(color)).toBe(true);
    }
  });

  it('対局の日の札は、竜王戦なら橙に竜の駒、名人戦なら藤色に王の駒', () => {
    const days = banners.filter(({ kind }) => kind === 'day');
    expect(new Set(days.map(({ koma }) => koma))).toEqual(new Set(['dragon', 'king']));
    for (const banner of days) {
      const colors = new Set(dotBanner(banner).grid.flat());
      expect(colors.has(DOT_COLORS.orange)).toBe(banner.koma === 'dragon');
      expect(colors.has(DOT_COLORS.wisteria)).toBe(banner.koma === 'king');
      expect(colors.has(DOT_COLORS.wood)).toBe(true);
    }
    expect(banners.filter(({ kind }) => kind !== 'day').every(({ koma }) => !koma)).toBe(true);
  });

  it('シートの見出しは、橙の字に紺の縁', () => {
    const picture = dotHeading('日程と道のり');
    expect(new Set(picture.grid.flat().filter(Boolean))).toEqual(new Set([DOT_COLORS.orange, DOT_COLORS.navy]));
  });

  it('お休み中・始める前は、ドットの札でなく小さな札', () => {
    const state = createTodayMatch({ weekday: 6, today: '2026-12-22', seed: 7, ...season });
    expect(isCalmBanner(todayBanner(pauseToday(state), '2026-12-26').kind)).toBe(true);
    expect(isCalmBanner(todayBanner(null, '2026-12-26').kind)).toBe(true);
  });
});
