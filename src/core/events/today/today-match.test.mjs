import { describe, expect, it } from 'vitest';
import { createRoster } from '../ryuo/ryuo-roster.mjs';
import { recommendedDifficulty, recommendedWorldLevel } from '../ryuo/ryuo-strength.mjs';
import {
  TODAY_MATCH_KEY, beginTodaySeason, createTodayMatch, describeToday, isPlayable, loadTodayMatch, pauseToday, recordTodayGame, resumeToday, retuneToday, saveTodayMatch, seeTodayProxy,
  setTodaySettings, setTodayWeekday, seeTodayScene, syncToday, todaySceneId, todaySceneSeen, todayStatus,
} from './today-match.mjs';

const roster = createRoster({ seed: 11, userGroup: 6 });
const world = { difficulty: recommendedDifficulty(20), world: recommendedWorldLevel(20) };
const season = { roster, world, userLevel: 20 };
/** 土曜が対局の日。12月22日(火)に始める。 */
const start = (options = {}) => createTodayMatch({ weekday: 6, today: '2026-12-22', seed: 7, ...season, ...options });
/** 勝ち負けを、日程の上の対局の日に順に付ける。 */
const play = (state, outcomes) => outcomes.reduce((current, outcome) => {
  const next = recordTodayGame(current.state, outcome, { day: current.state.schedule.date });
  return { state: next.state, steps: [...current.steps, next.step] };
}, { state, steps: [] });
/** 竜王戦だけを続けて確かめる: 期が終わったら、名人戦をはさまずに次の竜王戦を始める(名人戦との行き来は、today-meijin.test.mjs)。 */
const ryuoNext = (state, seed) => (state.run?.phase === 'done' ? beginTodaySeason(state, { event: 'ryuo', seed, ...season }) : state);
const sync = (state, today, options = {}) => syncToday(ryuoNext(state, 3), { today, seed: 3, ...season, ...options });
const memory = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
};

describe('今日の対局の棋戦', () => {
  it('ランキング戦の1回戦から始まり、羽音とは2局目で当たる', () => {
    const state = start();
    expect(state.run.pending).toMatchObject({ phase: 'ranking', round: 1, label: 'ランキング戦 1回戦', opponentId: state.run.opponents.ranking[0] });
    expect(state.run.players[state.run.opponents.ranking[1]].story).toBe('hanane');
    expect(new Set([...state.run.opponents.ranking, state.run.opponents.main, state.run.opponents.playoff, state.run.opponents.finals]).size).toBe(6);
    expect(state.run.players[state.run.opponents.finals]).toMatchObject({ story: 'yoshihiko', dan: '竜王' });
  });

  it('2勝で通過、1敗すると敗者復活戦、2敗で今期は終わり', () => {
    expect(play(start(), ['win', 'win']).steps).toEqual(['', 'pass']);
    const one = play(start(), ['loss']);
    expect(one.state.run.pending).toMatchObject({ phase: 'revival', round: 1, label: '敗者復活戦 1回戦' });
    const back = play(start(), ['win', 'loss']);
    expect(back.state.run.pending).toMatchObject({ phase: 'revival', round: 2, label: '敗者復活戦 決勝', stakes: { lose: '次の期にやり直し' } });
    expect(play(start(), ['win', 'loss', 'win']).steps.at(-1)).toBe('pass');
    const out = play(start(), ['loss', 'loss']);
    expect(out.steps.at(-1)).toBe('out');
    expect(out.state).toMatchObject({ passed: false, run: { phase: 'done', result: { outcome: 'ranking-out', wins: 0, losses: 2 } } });
  });

  it('ランキング戦の通過は、次の期にも残る', () => {
    const lost = play(start(), ['win', 'win', 'loss']);
    expect(lost.state).toMatchObject({ passed: true, run: { phase: 'done', result: { outcome: 'main-out' } } });
    const next = sync(lost.state, '2027-01-10');
    expect(next.run).toMatchObject({ no: 2, phase: 'main', ranking: null });
    expect(next.run.pending.label).toBe('決勝トーナメント');
    expect(describeToday(next).road[0]).toMatchObject({ id: 'ranking', state: 'done', text: '通過済み' });
  });

  it('決勝トーナメント→挑戦者決定三番勝負→七番勝負と勝ち進み、竜王になる。次の竜王戦は防衛戦', () => {
    const { state, steps } = play(start(), ['win', 'win', 'win', 'loss', 'win', 'win', 'loss', 'win', 'win', 'win', 'win']);
    expect(steps).toEqual(['', 'pass', 'main', '', '', 'challenger', '', '', '', '', 'crown']);
    expect(state).toMatchObject({ champion: true, reigns: 1, run: { phase: 'done', result: { outcome: 'champion', wins: 9, losses: 2 } } });
    // 12月26日から数えて11局目は3月6日。次は名人戦の順位戦なので休まない。
    expect(state.last.day).toBe('2027-03-06');
    expect(state.schedule.date).toBe('2027-03-13');
    const defense = sync(state, '2027-03-07');
    expect(defense.run).toMatchObject({ mode: 'defense', phase: 'finals' });
    expect(defense.run.pending).toMatchObject({ label: '竜王戦七番勝負 第1局', need: 4 });
    const lost = play(defense, ['loss', 'loss', 'loss', 'loss']);
    expect(lost.steps.at(-1)).toBe('title-lost');
    expect(lost.state).toMatchObject({ champion: false, passed: true, holderId: defense.run.opponents.finals });
    const again = sync(lost.state, lost.state.schedule.lastSeen);
    expect(again.run).toMatchObject({ mode: 'challenge', phase: 'main' });
    expect(again.run.opponents.finals).toBe(defense.run.opponents.finals);
  });

  it('番勝負は先手と後手を交互に指す。賭けているものは、あと何勝かで言う', () => {
    let { state } = play(start(), ['win', 'win', 'win', 'win', 'win']);
    expect(state.run.pending).toMatchObject({ phase: 'finals', gameNo: 1 });
    expect(todaySceneId(state.run)).toBe('today-finals-open');
    const color = state.run.pending.color;
    ({ state } = play(state, ['win']));
    expect(state.run.pending.color).not.toBe(color);
    expect(todaySceneId(state.run)).toBe('');
    ({ state } = play(state, ['win', 'win']));
    expect(state.run.pending.stakes).toMatchObject({ goal: '竜王まであと1勝', win: '竜王', crown: true, final: false });
    expect(todaySceneId(state.run)).toBe('today-finals-reach');
    ({ state } = play(state, ['loss', 'loss', 'loss']));
    expect(state.run.pending.stakes).toMatchObject({ final: true, lose: '七番勝負はここまで' });
    expect(todaySceneId(state.run)).toBe('today-finals-last');
  });

  it('難易度を変えると、勝ち負けはそのまま相手のLvだけが変わる', () => {
    const { state } = play(start(), ['win']);
    const easy = retuneToday(state, { difficulty: 0, world: 5, userLevel: 20 });
    expect(easy.run.ranking).toEqual(state.run.ranking);
    expect(easy.run.players[easy.run.pending.opponentId].level).toBeLessThan(state.run.players[state.run.pending.opponentId].level);
    const back = retuneToday(easy, { ...world, userLevel: 20 });
    const levels = (value) => Object.values(value.run.players).map(({ level }) => level);
    levels(back).forEach((level, index) => expect(Math.abs(level - levels(state)[index])).toBeLessThanOrEqual(1));
  });

  it('節目の場面は、1つの期で1回だけ。次の期ではまた見られる', () => {
    const open = play(start(), Array(5).fill('win')).state;
    const id = todaySceneId(open.run);
    expect(id).toBe('today-finals-open');
    expect(todaySceneSeen(open, id)).toBe(false);
    const seen = seeTodayScene(open, id);
    expect(todaySceneSeen(seen, id)).toBe(true);
    expect(seeTodayScene(seen, id)).toBe(seen);
    expect(seeTodayScene(null, id)).toBeNull();
    const again = play(seen, Array(4).fill('loss')).state;
    const next = sync(again, again.schedule.date);
    expect(next.run.no).toBe(open.run.no + 1);
    expect(todaySceneSeen(next, id)).toBe(false);
  });

  it('助言・閃き・待ったの設定は、次の期にも残る', () => {
    const changed = setTodaySettings(start(), { hintLimit: 0 });
    expect(changed.run.settings.hintLimit).toBe(0);
    const { state } = play(changed, ['loss', 'loss']);
    expect(sync(state, '2027-01-03').run.settings.hintLimit).toBe(0);
  });
});

describe('今日の対局と日付', () => {
  it('対局の日・延期中・今日までは指せる。予告のあいだは指せない', () => {
    const state = start();
    const kinds = ['2026-12-22', '2026-12-23', '2026-12-26', '2026-12-28', '2027-01-01'].map((day) => todayStatus(state, day).kind);
    expect(kinds).toEqual(['far', 'soon', 'day', 'late', 'last']);
    expect(kinds.map(isPlayable)).toEqual([false, false, true, true, true]);
  });

  it('指した日の残りは「対局後」。次の日からは次の対局まで数える', () => {
    const { state } = play(start(), ['win']);
    expect(todayStatus(state, '2026-12-26').kind).toBe('done');
    expect(todayStatus(sync(state, '2026-12-27'), '2026-12-27')).toEqual({ kind: 'far', days: 6 });
  });

  it('延期の期限を過ぎたら、分身が1局だけ指す。何週間休んでも1局だけ', () => {
    const state = sync(start(), '2027-03-01');
    expect(state.run.userGames.length + (state.history.length ? 2 : 0)).toBeLessThanOrEqual(2);
    expect(state.last.proxy).toBe(true);
    expect(state.proxy).toMatchObject({ seen: false, label: 'ランキング戦 1回戦' });
    expect(state.proxy.win).toBe(state.last.win);
    expect(state.proxy.players.user.level).toBe(20);
    expect(todayStatus(state, '2027-03-01').kind).toBe('proxy');
    // 結果を見ないまま、また何週間か休んでも、もう1局は指さない。
    const later = sync(state, '2027-05-05');
    expect(later.run.userGames).toEqual(state.run.userGames);
    expect(later.schedule.date).toBe('2027-05-08');
    // 見たあとは、次の対局の予告に戻る。
    const seen = seeTodayProxy(later);
    expect(todayStatus(seen, '2027-05-05')).toEqual({ kind: 'soon', days: 3 });
    expect(sync(seen, '2027-05-05')).toBe(seen);
  });

  it('同じ日に2回開いても、分身はもう1局指さない', () => {
    const once = sync(start(), '2027-01-02');
    expect(sync(once, '2027-01-02')).toBe(once);
    expect(once.schedule.date).toBe('2027-01-02');
    expect(todayStatus(seeTodayProxy(once), '2027-01-02').kind).toBe('day');
  });

  it('しばらく休むあいだは、分身も指さない。再開すると今日から引き直す', () => {
    const paused = sync(pauseToday(start()), '2027-04-01');
    expect(paused.run.userGames).toEqual([]);
    expect(todayStatus(paused, '2027-04-01').kind).toBe('paused');
    const back = resumeToday(paused, '2027-04-01');
    expect(back.schedule).toMatchObject({ paused: false, date: '2027-04-03' });
  });

  it('指しかけの対局があるあいだは、期限を過ぎても分身は指さない', () => {
    const state = sync(start(), '2027-01-05', { suspended: true });
    expect(state.run.userGames).toEqual([]);
    expect(todayStatus(state, '2027-01-05').kind).toBe('last');
  });

  it('日付を戻しても、終わった対局は戻らない', () => {
    const { state } = play(sync(start(), '2026-12-26'), ['win']);
    const back = sync(state, '2026-12-20');
    expect(back.run.pending.label).toBe('ランキング戦 決勝');
    expect(back.schedule.lastSeen).toBe('2026-12-26');
    expect(isPlayable(todayStatus(back, '2026-12-20').kind)).toBe(false);
    // 時計を先に進めたまま戻したときも、休みを入れて再開すれば、今の日付から始められる。
    const ahead = sync(start(), '2030-01-01');
    expect(resumeToday(pauseToday(ahead), '2026-12-22').schedule).toMatchObject({ date: '2026-12-26', lastSeen: '2026-12-22' });
  });

  it('曜日の変更は、前の対局から4日空ける', () => {
    const { state } = play(start(), ['win']);
    expect(setTodayWeekday(state, { weekday: 1, today: '2026-12-26' }).schedule).toMatchObject({ weekday: 1, date: '2027-01-04' });
    expect(setTodayWeekday(state, { weekday: 3, today: '2026-12-26' }).schedule.date).toBe('2026-12-30');
  });
});

describe('今日の対局の保存', () => {
  it('保存して読み直す。壊れた保存は、まだ始めていないものとして扱う', () => {
    const storage = memory();
    const state = start();
    saveTodayMatch(storage, state);
    expect(loadTodayMatch(storage)).toEqual(state);
    storage.setItem(TODAY_MATCH_KEY, '{"version":1,"schedule":{"date":"いつか"}}');
    expect(loadTodayMatch(storage)).toBeNull();
    expect(describeToday(loadTodayMatch(storage))).toBeNull();
    saveTodayMatch(storage, null);
    expect(storage.getItem(TODAY_MATCH_KEY)).toBeNull();
  });
});
