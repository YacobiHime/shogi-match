import { describe, expect, it } from 'vitest';
import { MEIJIN_CLASSES, createLeague, createMeijinSeason, describeMeijinSeason, promotionOutlook, recordMeijinGame, standings } from './meijin.mjs';
import { climbText, meijinClimb } from './meijin-climb.mjs';
import { FINAL_DAY_LIMIT, meijinFinalDay } from './meijin-final-day.mjs';
import { meijinMilestone } from './meijin-milestone.mjs';
import { meijinNextPlan, meijinNextSeasonPlan, pickEventPlan } from './meijin-next.mjs';
import { USER_ID } from './ryuo/ryuo.mjs';
import { createRoster } from './ryuo/ryuo-roster.mjs';
import { HANANE } from './ryuo/ryuo-story.mjs';
import { finishStamp } from '../match/match-presence.mjs';

const roster = createRoster({ seed: 31 });
const settings = { difficulty: 9, scale: 'full', coachLevel: 'detailed', hintLimit: 3, undoLimit: 3 };
function start(cls, seed = 7) {
  const league = createLeague(roster);
  for (const name of MEIJIN_CLASSES) league.classes[name] = league.classes[name].filter((id) => id !== USER_ID);
  if (cls === 'meijin') league.holder = USER_ID;
  else league.classes[cls].push(USER_ID);
  return createMeijinSeason({ no: 3, league, roster, settings, userLevel: 12, seed });
}
/** w・lの並びのとおりに指した期。 */
const play = (season, path) => [...path].reduce((now, mark) => (now.pending ? recordMeijinGame(now, mark === 'w' ? 'win' : 'loss') : now), season);
/** okを満たす期を、種を変えて探す。 */
function find(cls, path, ok) {
  for (let seed = 1; seed < 200; seed += 1) {
    const season = play(start(cls, seed), path);
    if (ok(season)) return season;
  }
  throw new Error(`見つからない: ${cls} ${path}`);
}

describe('今期の足場(docs/design/meijin-design.mdの17-2)', () => {
  it('勝つと1段登り、負けると同じ高さ。まだの回戦は印がない', () => {
    const climb = meijinClimb(play(start('C2'), 'wlw'));
    expect(climb).toMatchObject({ rounds: 10, played: 3, wins: 2, top: 'C級1組', cls: 'C級2組' });
    expect(climb.steps.slice(0, 4)).toEqual([{ mark: 'win', wins: 1 }, { mark: 'loss', wins: 1 }, { mark: 'win', wins: 2 }, { mark: null, wins: 2 }]);
  });
  it('昇級ラインは、自分を除いた昇級圏のいちばん下の勝ち数。1回戦の前は出さない', () => {
    expect(meijinClimb(start('C2')).line).toBeNull();
    const season = play(start('C2'), 'wwlww');
    const others = standings(season).filter(({ id }) => id !== USER_ID);
    expect(meijinClimb(season).line).toBe(others[2].wins);
    expect(climbText(meijinClimb(season))).toContain(`昇級ラインはいま${others[2].wins}勝`);
  });
  it('A級の登った先は名人戦。名人の防衛の期は出さない', () => {
    expect(meijinClimb(play(start('A'), 'w'))).toMatchObject({ top: '名人戦', rounds: 9 });
    expect(meijinClimb(start('meijin'))).toBeNull();
    expect(meijinClimb(null)).toBeNull();
  });
});

describe('勝って戻ったときの判子(17-3)', () => {
  it('負けた局と、ふつうの勝ちは出さない', () => {
    expect(meijinMilestone(start('C2'))).toBeNull();
    expect(meijinMilestone(play(start('C2'), 'wl'))).toBeNull();
    const plain = find('C2', 'w', (season) => promotionOutlook(season).status === 'others' && season.players[season.userGames[0].opponentId].story !== HANANE);
    expect(meijinMilestone(plain)).toBeNull();
  });
  it('最終局より前に昇級が決まったら大、他力から自力に戻ったら中', () => {
    const clinched = find('C2', 'wwwwwwwww', (season) => promotionOutlook(season).status === 'clinched'
      && promotionOutlook({ ...season, results: season.results.slice(0, -1) }).status !== 'clinched');
    expect(meijinMilestone(clinched)).toMatchObject({ kind: 'promote', weight: 'big', seal: '昇級', title: 'C級1組へ昇級！' });
    const self = find('B1', 'wwlww', (season) => promotionOutlook(season).status === 'self'
      && promotionOutlook({ ...season, results: season.results.slice(0, -1) }).status === 'others');
    expect(meijinMilestone(self)).toMatchObject({ kind: 'self', weight: 'mid', seal: '自力' });
  });
  it('最終局の勝ちでは、昇級を先に言わない(一斉対局で見せる)', () => {
    const season = find('C2', 'wwwwwwwwlw', (item) => item.result?.outcome === 'promote');
    expect(meijinMilestone(season)?.kind).not.toBe('promote');
    expect(finishStamp({ win: true, milestone: meijinMilestone(season), event: 'meijin' }).seal).toBe('勝ち');
  });
  it('羽音に勝ったら「ライバルに勝った」', () => {
    const season = start('C2');
    const round = season.schedule.findIndex(({ opponent }) => season.players[opponent].story === HANANE);
    const won = play(season, `${'l'.repeat(round)}w`);
    expect(meijinMilestone(won)).toMatchObject({ kind: 'rival', weight: 'mid' });
  });
  it('七番勝負を制したら名人・防衛。終局の判子も同じ言葉で、紙吹雪つき', () => {
    const defended = play(start('meijin'), 'wwww');
    expect(meijinMilestone(defended)).toMatchObject({ kind: 'crown', seal: '防衛', weight: 'max' });
    expect(finishStamp({ win: true, milestone: meijinMilestone(defended), event: 'meijin', crowned: true })).toMatchObject({ seal: '防衛', size: 'big', confetti: true });
    const crowned = find('A', 'wwwwwwwwwwwww', (season) => season.result?.outcome === 'meijin');
    expect(meijinMilestone(crowned)).toMatchObject({ kind: 'crown', seal: '名人', title: '名人になった！' });
  });
});

describe('最終局の一斉対局(17-4)', () => {
  it('自分の最終局を指した直後だけ。途中・分身の期・棄権した期・防衛の期には出さない', () => {
    const season = play(start('C2'), 'wwwwwwwwlw');
    expect(meijinFinalDay(season)).not.toBeNull();
    expect(meijinFinalDay(play(start('C2'), 'www'))).toBeNull();
    expect(meijinFinalDay({ ...season, spectator: true })).toBeNull();
    expect(meijinFinalDay({ ...season, withdrawn: true })).toBeNull();
    expect(meijinFinalDay(play(start('meijin'), 'wwww'))).toBeNull();
    // A級で七番勝負まで指し終えたら、直前の局は順位戦ではないので出さない。
    expect(meijinFinalDay(find('A', 'wwwwwwwwwwwww', (item) => item.userGames.at(-1).kind === 'finals'))).toBeNull();
  });
  it('盤は7局まで。結果は期の記録と同じで、全部届くと見通しも結果と合う', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const [cls, path] of [['C2', 'wwlwwwwlww'], ['B2', 'wwwlwwwwlw'], ['B1', 'wwlwwwwlwwww'], ['A', 'wwwlwwlww'], ['C1', 'llllllllll']]) {
        const season = play(start(cls, seed), path);
        const day = meijinFinalDay(season);
        expect(day.steps.length).toBeLessThanOrEqual(FINAL_DAY_LIMIT);
        const last = season.results.at(-1);
        for (const step of day.steps) {
          if (!step.b) continue;
          const game = last.games.find(({ a, b }) => a === step.a.id && b === step.b.id);
          expect(game.winner).toBe(step.a.win ? step.a.id : step.b.id);
        }
        const place = standings(season).find(({ id }) => id === USER_ID).place;
        const slots = { C2: 3, C1: 2, B2: 2, B1: 2 }[cls];
        const top = cls === 'A' ? (season.playoff?.ladder.includes(USER_ID) ?? place === 1) || (!season.playoff && place === 1) : place <= slots;
        expect(Boolean(day.stamp)).toBe(top);
        expect((day.steps.at(-1)?.status ?? day.start) === 'clinched').toBe(top);
        expect(day.steps.filter(({ decided }) => decided).length).toBeLessThanOrEqual(1);
      }
    }
  });
  it('ほかの盤の結果で昇級が決まる期は、決まる盤ができるだけあとになる', () => {
    const season = find('C2', 'wwlwwwwlww', (item) => {
      const day = meijinFinalDay(item);
      return day.start === 'others' && day.stamp && day.steps.length >= 3;
    });
    const day = meijinFinalDay(season);
    const at = day.steps.findIndex(({ decided }) => decided);
    expect(at).toBeGreaterThanOrEqual(1);
    expect(day.lines[0]).toMatchObject({ label: 'C級1組へ昇級' });
    expect(day.lines[0].names).toContain('あなた');
    expect(day.lines[0].names).toHaveLength(3);
  });
  it('届かなかった期は責めない。判子はなく、来期の1行だけ。B級1組は降級も出す', () => {
    const season = play(start('B1', 4), 'llllllllllll');
    const day = meijinFinalDay(season);
    expect(day.stamp).toBeNull();
    expect(day.line).toContain('また登ればいい');
    expect(day.lines.at(-1)).toMatchObject({ label: '降級' });
    expect(day.lines.at(-1).names).toContain('あなた');
  });
});

describe('「つぎはこれ」の名人戦(17-6)', () => {
  const plan = (season, extra = {}) => meijinNextPlan({ view: describeMeijinSeason(season), seasonId: String(season.id), lastGame: season.userGames.at(-1) ?? null, ...extra });
  it('期の途中でなければ出さない。ふだんは続きが主役で、小さく対策', () => {
    expect(meijinNextPlan({ view: null, seasonId: '1' })).toBeNull();
    expect(plan(play(start('C2'), 'wwwwwwwwww'))).toBeNull();
    const season = play(start('C2'), 'w');
    const next = plan(season);
    expect(next.main).toBe('continue');
    expect(next.continue.title).toBe('順位戦 2回戦');
    expect(next.counter.title).toBe(`${season.players[season.pending.opponentId].name}対策`);
    expect(next.key).toBe(`${season.id}:${season.pending.opponentId}:C級2組 2回戦`);
  });
  it('最終局は対策が主役で、見通しに合わせた1行。対策のあとは続きが主役', () => {
    const self = find('C2', 'wwwwwwwlw', (item) => promotionOutlook(item).status === 'self');
    expect(plan(self)).toMatchObject({ main: 'counter', continue: { title: '順位戦 最終局', reason: 'いよいよ最終局！ 勝てば昇級だよ！' } });
    const done = plan(self, { counterDone: true });
    expect(done.main).toBe('continue');
    expect(done.continue.reason).toContain('対策バッチリ');
  });
  it('七番勝負で前の局を落としたら、対策が主役', () => {
    const lost = play(start('meijin'), 'wl');
    expect(plan(lost)).toMatchObject({ main: 'counter', continue: { title: '名人戦七番勝負 第3局', sub: '続きを指す（第3局）' } });
    expect(plan(lost).continue.reason).toContain('あと3勝でいけるよ');
  });
  it('期のあとの「次の期へ」は、直前に名人戦を指していたときだけ', () => {
    expect(meijinNextSeasonPlan({ inSeason: false, lastRatedEvent: 'meijin', seasons: 1, no: 4, cls: 'C1' })).toEqual({ title: '第4期 名人戦へ', reason: 'C級1組から名人を目指そう！' });
    expect(meijinNextSeasonPlan({ inSeason: false, lastRatedEvent: 'ryuo', seasons: 1, no: 4, cls: 'C1' })).toBeNull();
    expect(meijinNextSeasonPlan({ inSeason: true, lastRatedEvent: 'meijin', seasons: 1, no: 4, cls: 'C1' })).toBeNull();
  });
  it('両方が途中なら、直前に指した大会。分からなければ竜王戦', () => {
    expect(pickEventPlan({ ryuo: 1, meijin: 2, lastRatedEvent: 'meijin' })).toEqual({ event: 'meijin', plan: 2 });
    expect(pickEventPlan({ ryuo: 1, meijin: 2 })).toEqual({ event: 'ryuo', plan: 1 });
    expect(pickEventPlan({ ryuo: null, meijin: 2, lastRatedEvent: 'ryuo' })).toEqual({ event: 'meijin', plan: 2 });
    expect(pickEventPlan({ ryuo: null, meijin: null })).toBeNull();
  });
});
