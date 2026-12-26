import { describe, expect, it } from 'vitest';
import { headToHead, recordText, withHeadToHead } from './head-to-head.mjs';
import { addVsUser } from './ryuo/ryuo-roster.mjs';

const roster = { season: 3, junni: { no: 2 }, players: { p1: {}, p2: {} }, vsUser: { p1: { wins: 1, losses: 2, streak: -1, lastNo: 3, byEvent: { ryuo: { wins: 1, losses: 1 }, meijin: { wins: 0, losses: 1 } } } } };
const season = (no, games) => ({ no, userGames: games.map(([opponentId, win, forfeit]) => ({ opponentId, win, ...(forfeit ? { forfeit } : {}) })) });

describe('あなたとの通算成績', () => {
  it('名簿の成績に、まだ名簿に入っていない期の対局だけを足す', () => {
    const ryuo = season(4, [['p1', true], ['p2', false]]);
    const meijin = season(2, [['p1', true]]);
    expect(headToHead({ roster, ryuo, meijin }, 'p1')).toMatchObject({ wins: 2, losses: 2, streak: 1, lastWin: true, byEvent: { ryuo: { wins: 2, losses: 1 }, meijin: { wins: 0, losses: 1 } } });
    expect(headToHead({ roster, ryuo, meijin }, 'p2')).toMatchObject({ wins: 0, losses: 1 });
    expect(headToHead({ roster, ryuo, meijin }, 'p3')).toBeNull();
  });

  it('期が名簿に入る前と後で、数は変わらない', () => {
    const ryuo = season(4, [['p1', true], ['p1', false], ['p1', false, true]]);
    const before = headToHead({ roster, ryuo }, 'p1');
    const after = structuredClone(roster);
    addVsUser(after, ryuo.userGames, { no: 4, event: 'ryuo' });
    after.season = 4;
    expect(headToHead({ roster: after, ryuo }, 'p1')).toMatchObject({ wins: before.wins, losses: before.losses, streak: before.streak, byEvent: before.byEvent });
  });

  it('今日の対局は好敵手の記録から足し、名簿は書き換えない', () => {
    const rivals = { people: { p1: { today: { wins: 1, losses: 0 }, streak: 2 }, p2: { today: { wins: 0, losses: 0 }, streak: null } } };
    const copy = structuredClone(roster);
    const shown = withHeadToHead({ roster, rivals });
    expect(shown.vsUser.p1).toMatchObject({ wins: 2, losses: 2, streak: 2, byEvent: { today: { wins: 1, losses: 0 } } });
    expect(shown.vsUser.p2).toBeUndefined();
    expect(roster).toEqual(copy);
  });

  it('内訳のない古い記録は竜王戦として数える', () => {
    expect(headToHead({ roster: { season: 1, vsUser: { p1: { wins: 2, losses: 0, streak: 2 } } } }, 'p1')).toMatchObject({ wins: 2, losses: 0, byEvent: { ryuo: { wins: 2, losses: 0 } } });
    expect(recordText({ wins: 2, losses: 3 })).toBe('2勝3敗');
    expect(withHeadToHead({ roster: null })).toBeNull();
  });
});
