import { describe, expect, it } from 'vitest';
import { A2, createKenshukaiCareer } from '../events/kenshukai.mjs';
import { createShoreikaiCareer } from '../events/shoreikai.mjs';
import { DISCIPLE_RUN_KEY } from '../disciple/disciple-run.mjs';
import { PLAY_TRAITS } from '../events/play-traits.mjs';
import { ROAD_DISCIPLE_KEY, ROAD_STATIONS, peekDisciple, proRoad } from './pro-road.mjs';

const states = (road) => Object.fromEntries(road.stations.map(({ id, state }) => [id, state]));

describe('棋士の道の地図(docs/design/pro-road-design.md)', () => {
  it('はじめての人には4つの駅を順に見せ、研修会だけを勧める', () => {
    const road = proRoad({ kenshukai: { career: createKenshukaiCareer() }, shoreikai: { career: createShoreikaiCareer() } });
    expect(road.stations.map(({ id }) => id)).toEqual(['kenshukai', 'shoreikai', 'pro-year', 'disciple']);
    expect(states(road)).toEqual({ kenshukai: 'next', shoreikai: 'open', 'pro-year': 'open', disciple: 'open' });
    // 記録がないときは0を並べず、何をするところかだけを言う。
    for (const [index, station] of road.stations.entries()) expect(station).toMatchObject({ lead: ROAD_STATIONS[index].lead, note: '' });
    expect(road.stations.some(({ linked }) => linked)).toBe(false);
    expect(proRoad().stations).toHaveLength(4);
    expect(road.here).toBe('kenshukai');
  });

  it('途中の駅があれば「つづき」を出し、ほかの駅を同時に勧めない', () => {
    const road = proRoad({ kenshukai: { view: { phase: 'reikai', classLabel: 'D2' }, career: { best: 4 } }, proYear: { head: '2026年度・四段・C級2組' } });
    expect(states(road)).toEqual({ kenshukai: 'going', shoreikai: 'open', 'pro-year': 'going', disciple: 'open' });
    expect(road.stations[0]).toMatchObject({ tag: 'つづき', note: 'D2クラス・挑戦中' });
    // 記録ができても、何をするところかは残す。
    expect(road.stations[2]).toMatchObject({ lead: PLAY_TRAITS['pro-year'], note: '2026年度・四段・C級2組' });
    expect(road.stations.filter(({ state }) => state === 'next')).toEqual([]);
    expect(road.here).toBe('kenshukai');
  });

  it('A2に上がったら奨励会、四段になったら棋士の1年へ道がつながる', () => {
    const a2 = proRoad({ kenshukai: { career: { best: A2 } }, shoreikai: { career: { transfer: { from: 'x', label: 'A2' } } } });
    expect(states(a2)).toMatchObject({ kenshukai: 'done', shoreikai: 'next' });
    expect(a2.stations[0]).toMatchObject({ linked: true, tag: '済' });
    // 研修会を通らずに四段になっても、棋士の1年が次になる(順番を強制しない)。
    const pro = proRoad({ shoreikai: { career: { pro: { kishiNumber: 350 } } } });
    expect(states(pro)).toEqual({ kenshukai: 'open', shoreikai: 'done', 'pro-year': 'next', disciple: 'open' });
    expect(pro.stations[1].note).toBe('棋士番号350号');
    expect(pro.says).toContain('デビュー');
  });

  it('育成の途中は弟子の名前、四段になった弟子がいれば棋士の1年とつながる', () => {
    const road = proRoad({ disciple: { name: 'つむぎ', going: true }, ichimon: { members: [{ kind: 'pro' }, { kind: 'retired' }] } });
    expect(road.stations[3]).toMatchObject({ state: 'going', note: 'つむぎを育てている' });
    expect(road.stations[2].linked).toBe(true);
    expect(proRoad({ ichimon: { members: [{ kind: 'pro' }] } }).stations[3]).toMatchObject({ state: 'done', note: '四段になった弟子 1人' });
  });

  it('師匠の1年の保存をのぞき、読めなければ何もないことにする', () => {
    expect(ROAD_DISCIPLE_KEY).toBe(DISCIPLE_RUN_KEY);
    const storage = (value) => ({ getItem: (key) => (key === DISCIPLE_RUN_KEY ? value : null) });
    expect(peekDisciple(storage(JSON.stringify({ stats: {}, name: 'みなと' })))).toEqual({ name: 'みなと', going: true });
    expect(peekDisciple(storage(JSON.stringify({ stats: {}, name: 'みなと', end: { kind: 'pro' } })))).toEqual({ name: 'みなと', going: false });
    expect(peekDisciple(storage('{'))).toBeNull();
    expect(peekDisciple(null)).toBeNull();
  });
});
