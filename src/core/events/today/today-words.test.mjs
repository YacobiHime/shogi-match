import { describe, expect, it } from 'vitest';
import { createRoster } from '../ryuo/ryuo-roster.mjs';
import { todayAward } from '../season-award.mjs';
import { createTodayMatch, describeToday, pauseToday, recordTodayGame, syncToday } from './today-match.mjs';
import { dateCells, gameCells, isCalmBanner, proxyNext, proxyText, scheduleLine, sheetTitle, todayBanner, todayCardNote, todayMilestone, todayNext } from './today-words.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const season = { roster, world: { difficulty: 9, world: 20 }, userLevel: 20 };
const start = () => createTodayMatch({ weekday: 6, today: '2026-12-22', seed: 7, ...season });
const play = (state, outcomes) => outcomes.reduce((current, outcome) => {
  const next = recordTodayGame(current.state, outcome, { day: current.state.schedule.date });
  return next;
}, { state, step: '' });

describe('今日の対局の札の言葉', () => {
  it('始める前とふだんは小さな札、3日前から大きな札', () => {
    expect(todayBanner(null, '2026-12-22')).toMatchObject({ kind: 'start', text: '週に1局の竜王戦' });
    const state = start();
    const at = (day) => todayBanner(state, day);
    expect(at('2026-12-22')).toMatchObject({ kind: 'far', title: 'ランキング戦 1回戦', text: 'あと4日（土曜日）' });
    expect(at('2026-12-23')).toMatchObject({ kind: 'soon', top: 'ランキング戦 1回戦まで', big: 'あと3日', foot: '土曜日に対局', days: 3 });
    expect(at('2026-12-25')).toMatchObject({ top: 'ランキング戦 1回戦まで', big: 'あした', days: 1 });
    expect(at('2026-12-26')).toMatchObject({ kind: 'day', top: '竜王戦 ランキング戦', big: '1回戦!!', foot: '今日が対局日' });
    expect(at('2026-12-31')).toMatchObject({ kind: 'late', top: 'ランキング戦 1回戦 延期中', big: 'あと1日', foot: '1月1日まで指せる', days: 1 });
    expect(at('2027-01-01')).toMatchObject({ kind: 'last', big: '今日まで', foot: '指せるのは今日が最後' });
    expect(['start', 'far', 'paused'].every(isCalmBanner)).toBe(true);
    expect(['soon', 'day', 'late', 'last', 'done', 'proxy'].some(isCalmBanner)).toBe(false);
    expect(todayBanner(pauseToday(state), '2026-12-26').kind).toBe('paused');
  });

  it('対局後は勝ち負けと次の日。通過・挑戦者・竜王は、その言葉を大きく', () => {
    expect(todayBanner(play(start(), ['win']).state, '2026-12-26')).toMatchObject({ kind: 'done', big: '勝ち', foot: '次は1月2日', marks: [true], win: true });
    expect(todayBanner(play(start(), ['loss']).state, '2026-12-26')).toMatchObject({ big: '負け', win: false });
    expect(todayBanner(play(start(), ['win', 'win']).state, '2027-01-02').big).toBe('通過!!');
    expect(todayBanner(play(start(), ['loss', 'loss']).state, '2027-01-02')).toMatchObject({ big: '負け', foot: '次の期は1月9日' });
    const won = play(start(), Array(9).fill('win'));
    expect(won.step).toBe('crown');
    expect(todayBanner(won.state, won.state.last.day)).toMatchObject({ big: '竜王!!', marks: [true, true, true, true] });
  });

  it('分身が指した札は、勝ち負けを言わない', () => {
    const banner = todayBanner(syncToday(start(), { today: '2027-01-02', seed: 3, ...season }), '2027-01-02');
    expect(banner).toMatchObject({ kind: 'proxy', big: '分身が指した', foot: '結果を見る', win: null, marks: [] });
    expect(JSON.stringify(banner)).not.toMatch(/勝ち|負け/);
  });

  it('「つぎはこれ」に出すのは、対局の日と「今日まで」の日だけ', () => {
    const state = start();
    expect(todayNext(state, '2026-12-25')).toBeNull();
    expect(todayNext(state, '2026-12-26')).toMatchObject({ title: 'ランキング戦 1回戦', text: expect.stringMatching(/^今日は対局の日。相手は/) });
    expect(todayNext(state, '2026-12-29')).toBeNull();
    expect(todayNext(state, '2027-01-01').text).toMatch(/^指せるのは今日が最後/);
    const finals = play(state, ['win', 'win', 'win', 'win', 'win', 'win', 'win']).state;
    expect(todayNext(finals, finals.schedule.date).title).toBe('竜王戦 第3局');
  });

  it('準備のシートの星取りと、日程のこれからの日', () => {
    const first = describeToday(start());
    expect(gameCells(first).map(({ label, state }) => `${label}:${state}`)).toEqual(['1局目:now', '2局目:later', '3局目:later']);
    expect(dateCells(first)).toEqual([{ label: '次の対局', day: '2026-12-26' }, { label: 'その次', day: '2027-01-02' }]);
    // 決勝トーナメントは1局なので、星取りを出さない。
    const main = play(start(), ['win', 'win']).state;
    expect(gameCells(describeToday(main))).toEqual([]);
    expect(sheetTitle('prep', main)).toBe('決勝トーナメント');
    const finals = play(start(), [...Array(6).fill('win'), 'loss']).state;
    expect(gameCells(describeToday(finals)).map(({ state }) => state)).toEqual(['win', 'loss', 'now', 'later', 'later', 'later', 'later']);
    expect(dateCells(describeToday(finals)).map(({ label }) => label)).toEqual(['第3局', '第4局', '第5局', '第6局']);
    expect(sheetTitle('prep', finals)).toBe('七番勝負 第3局');
    // 第7局より先は出さない。
    const last = play(finals, ['win', 'loss', 'win', 'loss']).state;
    expect(dateCells(describeToday(last)).map(({ label }) => label)).toEqual(['第7局']);
    expect(gameCells(null)).toEqual([]);
    expect(dateCells(null)).toEqual([]);
  });

  it('大会の選択の札の一言', () => {
    const state = start();
    expect(todayCardNote(null, '2026-12-22')).toBe('現実の日付で、週に1局');
    expect(todayCardNote(state, '2026-12-22')).toBe('次は12月26日');
    expect(todayCardNote(state, '2026-12-26')).toBe('今日が対局日・ランキング戦 1回戦');
    expect(todayCardNote(state, '2026-12-29')).toBe('延期中・あと3日');
    expect(todayCardNote(state, '2027-01-01')).toBe('延期中・今日まで');
    expect(todayCardNote(pauseToday(state), '2026-12-26')).toBe('お休み中');
    expect(todayCardNote(syncToday(state, { today: '2027-01-03', seed: 3, ...season }), '2027-01-03')).toBe('分身の結果を見る');
  });

  it('分身の結果は責めずに伝え、次の対局の日ならそのまま準備へ', () => {
    const on = (day) => syncToday(start(), { today: day, seed: 3, ...season });
    expect(proxyNext(on('2027-01-02'), '2027-01-02')).toMatchObject({ view: 'prep', label: expect.stringMatching(/^今日は.+。準備する$/) });
    expect(proxyNext(on('2027-01-03'), '2027-01-03')).toEqual({ view: 'detail', label: '次は1月9日（土）。日程を見る' });
    expect(proxyText({ phase: 'finals', marks: [true, false, false], step: '', win: false })).toBe('来られなかったあいだに、分身があなたの強さで指したよ。七番勝負は1勝2敗。まだ取り返せるよ！');
    expect(proxyText({ phase: 'main', marks: [], step: 'main', win: true })).toBe('来られなかったあいだに、分身があなたの強さで指したよ。決勝トーナメントを勝ち抜いたよ。次は挑戦者決定三番勝負！');
    for (const step of ['pass', 'main', 'challenger', 'crown', 'defend', 'out', 'finals-lost', 'title-lost', '']) expect(proxyText({ phase: 'finals', marks: [false], step, win: false })).not.toMatch(/サボ|残念|ダメ|休んだから/);
  });

  it('日程の1行', () => {
    const state = start();
    expect(scheduleLine(state, '2026-12-22')).toBe('次の対局は12月26日（土）');
    expect(scheduleLine(state, '2026-12-25')).toBe('あした、12月26日（土）に対局');
    expect(scheduleLine(state, '2026-12-30')).toBe('延期中。1月1日（金）まで指せます');
    expect(scheduleLine(play(state, ['win']).state, '2026-12-26')).toBe('次の対局は1月2日（土）');
  });

  it('判子は勝って次の段へ進んだときだけ、賞状は七番勝負だけ', () => {
    expect(todayMilestone('')).toBeNull();
    expect(todayMilestone('out')).toBeNull();
    expect(todayMilestone('crown')).toMatchObject({ weight: 'max', seal: '竜王' });
    const won = play(start(), Array(9).fill('win'));
    expect(todayAward(won.state, won.step, { playerName: 'やこび', at: 0 })).toMatchObject({ id: 'today-1', grade: 'gold', prize: '竜王獲得', wins: 9, losses: 0 });
    const out = play(start(), ['win', 'win', 'loss']);
    expect(todayAward(out.state, out.step)).toBeNull();
  });
});
