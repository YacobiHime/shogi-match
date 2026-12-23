import { describe, expect, it } from 'vitest';
import { kenshukaiCardNote, meijinCardNote, ryuoCardNote, shoreikaiCardNote, teamCardNote } from './tournament-cards.mjs';

describe('大会の札の一言', () => {
  it('竜王戦は組・参加期数・竜王の期数・進行中', () => {
    // 記録がなければ0を並べない(持ち味の1行だけを出す)。
    expect(ryuoCardNote({ group: 6, seasons: 0, titles: 0 }, false)).toBe('');
    expect(ryuoCardNote({ group: 6, seasons: 0, titles: 0 }, true)).toBe('6組・進行中');
    expect(ryuoCardNote({ group: 5, seasons: 2, titles: 0 }, false)).toBe('5組・参加2期');
    expect(ryuoCardNote({ champion: true, group: 1, seasons: 5, titles: 2 }, true)).toBe('竜王・参加5期・竜王2期・進行中');
  });
  it('名人戦はまだ出ていなければ何ができるか', () => {
    expect(meijinCardNote({ entryClass: 'C2', view: null, careerNo: 0 })).toBe('');
    expect(meijinCardNote({ entryClass: 'B1', view: {}, careerNo: 0 })).toBe('B級1組・進行中');
    expect(meijinCardNote({ entryClass: 'meijin', view: { result: {} }, careerNo: 3 })).toBe('名人');
  });
  it('奨励会・研修会・団体戦', () => {
    expect(shoreikaiCardNote(null, {})).toBe('入会試験から四段へ');
    expect(shoreikaiCardNote({ phase: 'league', rankLabel: '三段' }, {})).toBe('三段・挑戦中');
    expect(shoreikaiCardNote(null, { pro: { kishiNumber: 345 } })).toBe('棋士番号345号');
    expect(kenshukaiCardNote(null, { best: null })).toBe('F2からA2・Sクラスへ');
    expect(kenshukaiCardNote(null, { best: 4 })).toBe('最高 D2クラス');
    expect(kenshukaiCardNote({ phase: 'reikai', classLabel: 'C1' }, {})).toBe('C1クラス・挑戦中');
    expect(teamCardNote(null, { best: {} })).toBe('羽音と組んで出る');
    expect(teamCardNote(null, { best: { a: { place: 3, label: '県大会3位' }, b: { place: 1, label: '地区優勝' } } })).toBe('最高 地区優勝');
    expect(teamCardNote({ phase: 'run', short: '県大会' }, {})).toBe('県大会・出場中');
  });
});
