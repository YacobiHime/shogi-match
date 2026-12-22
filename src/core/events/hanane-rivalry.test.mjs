// 羽音との因縁を期をまたいで積む(docs/design/tournament-design.mdの案C)。
import { describe, expect, it } from 'vitest';
import {
  HANANE_RIVALRY_KEY, RIVALRY_MILESTONES, dueRivalryScene, emptyRivalry, loadRivalry, markRivalrySeen,
  noteJunniRivalry, noteRyuoRivalry, rivalryLine, rivalryView, ryuoMilestones, saveRivalry,
} from './hanane-rivalry.mjs';
import { HANANE_LINES, hananeBeforeLine } from './ryuo/ryuo-story.mjs';

const roster = ({ hananeGroup = 4, holder = 'p1', vs = null, junni = null } = {}) => ({
  holder,
  players: {
    h1: { id: 'h1', name: '天鷺羽音', story: 'hanane', group: hananeGroup, dan: '四段' },
    p1: { id: 'p1', name: '竜王の人', group: 1, dan: '九段' },
  },
  vsUser: vs ? { h1: vs } : {},
  junni,
});

const memoryStorage = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
};

describe('記録と保存', () => {
  it('組を書きとめると、飛び級の下の段も同じ期に着いたことにする', () => {
    const one = noteRyuoRivalry(emptyRivalry(), { roster: roster({ hananeGroup: 4 }), no: 2, userGroup: 5, userChampion: false });
    expect(one.ryuo.user).toEqual({ 6: 2, 5: 2 });
    expect(one.ryuo.hanane).toEqual({ 6: 2, 5: 2, 4: 2 });
    // 先に着いた期は書き換えない。
    const two = noteRyuoRivalry(one, { roster: roster({ hananeGroup: 4 }), no: 3, userGroup: 4, userChampion: false });
    expect(two.ryuo.user['4']).toBe(3);
    expect(two.ryuo.hanane['4']).toBe(2);
  });

  it('竜王は段0。順位戦のクラスも書きとめる', () => {
    const r = noteRyuoRivalry(emptyRivalry(), { roster: roster({ holder: 'h1' }), no: 7, userGroup: 1, userChampion: false });
    expect(r.ryuo.hanane['0']).toBe(7);
    const junni = { holder: 'p1', classes: { A: [], B1: ['h1'], B2: [], C1: [], C2: [] }, free: [] };
    const j = noteJunniRivalry(r, { roster: roster({ junni }), no: 3, userClass: 'C1' });
    expect(j.junni.hanane).toEqual({ C2: 3, C1: 3, B2: 3, B1: 3 });
    expect(j.junni.user).toEqual({ C2: 3, C1: 3 });
  });

  it('保存して読み直せる。壊れた保存は空', () => {
    const storage = memoryStorage();
    const r = markRivalrySeen(noteRyuoRivalry(emptyRivalry(), { roster: roster(), no: 1, userGroup: 6, userChampion: false }), 'first-meet');
    saveRivalry(storage, r);
    expect(loadRivalry(storage)).toEqual(r);
    storage.setItem(HANANE_RIVALRY_KEY, '{bad');
    expect(loadRivalry(storage)).toEqual(emptyRivalry());
  });
});

describe('札', () => {
  it('通算・連勝・組・先に上がった段', () => {
    let r = noteRyuoRivalry(emptyRivalry(), { roster: roster({ hananeGroup: 4 }), no: 2, userGroup: 5, userChampion: false });
    r = noteRyuoRivalry(r, { roster: roster({ hananeGroup: 3 }), no: 3, userGroup: 3, userChampion: false });
    const vs = { wins: 3, losses: 2, streak: 2, byEvent: { ryuo: { wins: 3, losses: 1 }, meijin: { wins: 0, losses: 1 } } };
    const view = rivalryView({ roster: roster({ hananeGroup: 3, vs }), rivalry: r, userGroup: 3, userChampion: false });
    expect(view.record).toBe('3勝2敗');
    expect(view.byEvent).toEqual(['竜王戦 3勝1敗', '名人戦 0勝1敗']);
    expect(view.streak).toBe('あなたが2連勝中');
    expect(view.ryuo).toEqual({ user: '3組', hanane: '3組' });
    expect(view.races).toEqual(['竜王戦の3組には同じ期に上がった（第3期）']);
    expect(view.ahead).toBe('user');
  });

  it('羽音が上の組なら羽音が先、羽音の一言はいまある台詞から', () => {
    const r = noteRyuoRivalry(emptyRivalry(), { roster: roster({ hananeGroup: 2 }), no: 4, userGroup: 5, userChampion: false });
    const view = rivalryView({ roster: roster({ hananeGroup: 2, vs: { wins: 0, losses: 1, streak: -1 } }), rivalry: r, userGroup: 5, userChampion: false });
    expect(view.ahead).toBe('hanane');
    expect(view.races[0]).toBe('竜王戦の2組には羽音が先に上がった（第4期）');
    const all = Object.values(HANANE_LINES).flat();
    for (const rank of ['user', 'hanane', 'same']) {
      for (const record of ['user', 'hanane', 'even']) expect(all).toContain(rivalryLine({ games: 1, rank, record }));
    }
    expect(rivalryLine({ games: 1, rank: 'user', record: 'hanane' })).toBe(HANANE_LINES.champion[0]);
    expect(rivalryLine({ games: 1, rank: 'same', record: 'user' })).toBe(HANANE_LINES.againGrudge[1]);
    expect(rivalryLine({ games: 0, rank: 'same', record: 'even' })).toBe(HANANE_LINES.first[1]);
  });

  it('羽音のいない名簿ではnull', () => {
    expect(rivalryView({ roster: { players: {} }, rivalry: emptyRivalry(), userGroup: 6, userChampion: false })).toBeNull();
  });
});

describe('台詞を成績で選ぶ', () => {
  it('直前に羽音が負けていれば雪辱、勝っていれば落ち着いた一言', () => {
    expect(HANANE_LINES.againGrudge).toContain(hananeBeforeLine({ wins: 1, losses: 5, lastWin: true }));
    expect(HANANE_LINES.againAhead).toContain(hananeBeforeLine({ wins: 3, losses: 1, lastWin: false }));
    // 直前の勝ち負けがない前の記録は前の版と同じ。
    expect(HANANE_LINES.againGrudge).toContain(hananeBeforeLine({ wins: 1, losses: 1 }));
  });
});

describe('節目の場面', () => {
  it('台本があり、まだ見ていない節目だけ', () => {
    const has = (id) => id === 'ryuo-rival-first-meet';
    expect(dueRivalryScene(emptyRivalry(), { when: 'before', firstMeet: true }, has)?.id).toBe('first-meet');
    expect(dueRivalryScene(emptyRivalry(), { when: 'before', series: true }, has)).toBeNull();
    expect(dueRivalryScene(markRivalrySeen(emptyRivalry(), 'first-meet'), { when: 'before', firstMeet: true }, has)).toBeNull();
    expect(RIVALRY_MILESTONES.every((milestone) => milestone.scene.startsWith('ryuo-rival-'))).toBe(true);
  });

  it('どちらが先に竜王になったか', () => {
    const hanane = noteRyuoRivalry(emptyRivalry(), { roster: roster({ holder: 'h1' }), no: 5, userGroup: 2, userChampion: false });
    expect(ryuoMilestones(hanane)).toEqual({ hananeRyuoFirst: true, userRyuoFirst: false });
    const both = noteRyuoRivalry(hanane, { roster: roster({ holder: 'h1' }), no: 6, userGroup: 1, userChampion: true });
    expect(ryuoMilestones(both)).toEqual({ hananeRyuoFirst: true, userRyuoFirst: false });
  });
});
