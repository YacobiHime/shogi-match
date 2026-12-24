import { describe, expect, it } from 'vitest';
import {
  HOME_BACKGROUNDS, HOME_SKIN_KEY, HOME_SKINS, announceHomeUnlocks, backdropTime, chooseHomeBackground, chooseHomeLayout, chooseHomeSkin, dayPart, emptyHomeSkin,
  homeSkinCards, loadHomeSkin, otherHomeLayout, saveHomeSkin, seeHomeUnlocks, tournamentTally, unlockNotice,
} from './home-skin.mjs';
import { resetData } from '../save/data-reset.mjs';
import { applySave, collectSave } from '../save/save-transfer.mjs';

const memory = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};
const opened = (facts) => announceHomeUnlocks(emptyHomeSkin(), facts).fresh.sort();

describe('ホームのきせかえ(docs/design/home-roadmap-design.mdの9-19)', () => {
  it('はじめは紺と橙・星空の山だけが使える', () => {
    const state = emptyHomeSkin();
    expect([state.skin, state.bg]).toEqual(['navy', 'star']);
    expect(homeSkinCards(state, 'skin', {}).filter((c) => c.unlocked).map((c) => c.id)).toEqual(['navy']);
    expect(homeSkinCards(state, 'bg', {}).filter((c) => c.unlocked).map((c) => c.id)).toEqual(['star']);
    expect(opened({})).toEqual([]);
  });

  it('ホームの形は、はじめから両方選べて、色と背景を変えずに行き来できる(9-20)', () => {
    const store = memory();
    const first = emptyHomeSkin();
    // はじめは今までの形(9-24)。
    expect(first.layout).toBe('classic');
    const opened = announceHomeUnlocks(first, { games: 1 }).state;
    const roomed = chooseHomeBackground(opened, 'room');
    const lobby = chooseHomeLayout(roomed, otherHomeLayout(roomed.layout).id);
    expect(lobby).toEqual({ ...roomed, layout: 'lobby', layoutPicked: true });
    saveHomeSkin(store, lobby);
    expect(loadHomeSkin(store)).toEqual(lobby);
    const back = chooseHomeLayout(lobby, otherHomeLayout(lobby.layout).id);
    expect(back).toEqual({ ...roomed, layoutPicked: true });
    saveHomeSkin(store, back);
    expect(loadHomeSkin(store)).toEqual(back);
    // 知らない名前なら替えない。
    expect(chooseHomeLayout(back, 'nazo')).toBe(back);
    expect([5, 10, 11, 16, 17, 19, 20, 4].map(dayPart)).toEqual(['morning', 'morning', 'day', 'day', 'evening', 'evening', 'night', 'night']);
  });

  it('自分で選んだ印のない前の保存は、新しい形でも今までの形に戻し、色と開いたものは残す(9-24)', () => {
    const old = { layout: 'lobby', skin: 'warm', bg: 'room', bgPicked: true, unlocked: ['skin:warm', 'bg:room'], fresh: [] };
    const store = memory({ [HOME_SKIN_KEY]: JSON.stringify(old) });
    expect(loadHomeSkin(store)).toEqual({ ...old, layout: 'classic', layoutPicked: false });
    store.setItem(HOME_SKIN_KEY, JSON.stringify({ skin: 'navy', bg: 'star' }));
    expect(loadHomeSkin(store).layout).toBe('classic');
    store.setItem(HOME_SKIN_KEY, JSON.stringify({ layout: 'nazo', layoutPicked: true }));
    expect(loadHomeSkin(store)).toMatchObject({ layout: 'classic', layoutPicked: false });
  });

  it('背景の時刻の色(9-21): 朝・夕方・夜だけ重ね、昼と星空の山・今までの形の部屋には重ねない', () => {
    expect([7, 13, 18, 22].map((hour) => backdropTime('room', hour))).toEqual(['morning', '', 'evening', 'night']);
    expect(['hall', 'sky'].map((bg) => backdropTime(bg, 2))).toEqual(['night', 'night']);
    expect(['star', 'clock', 'なし'].map((bg) => backdropTime(bg, 22))).toEqual(['', '', '']);
  });

  it('条件に届くと開く', () => {
    expect(opened({ games: 1 })).toEqual(['bg:room']);
    expect(opened({ lessons: 2 })).toEqual([]);
    expect(opened({ lessons: 3 })).toEqual(['skin:warm']);
    expect(opened({ tournamentGames: 1 })).toEqual(['bg:hall', 'skin:green']);
    expect(opened({ days: 6 })).toEqual([]);
    expect(opened({ days: 7 })).toEqual(['bg:sky']);
    // 5勝か20局。勝てない人も開ける。
    expect(opened({ tournamentGames: 5, tournamentWins: 5 })).toContain('skin:blue');
    expect(opened({ tournamentGames: 19, tournamentWins: 4 })).not.toContain('skin:blue');
    expect(opened({ tournamentGames: 20, tournamentWins: 0 })).toContain('skin:blue');
  });

  it('記録がある人はまとめて開き、知らせは1回だけ。勝手に着せ替えない', () => {
    const facts = { games: 40, lessons: 9, days: 30, tournamentGames: 30, tournamentWins: 12 };
    const first = announceHomeUnlocks(emptyHomeSkin(), facts);
    expect(first.fresh).toHaveLength(HOME_SKINS.length + HOME_BACKGROUNDS.length - 2);
    expect(unlockNotice(first.fresh)).toBe('きせかえが6つ増えた');
    expect([first.state.skin, first.state.bg]).toEqual(['navy', 'star']);
    const second = announceHomeUnlocks(first.state, facts);
    expect(second.fresh).toEqual([]);
    expect(second.state).toBe(first.state);
    expect(unlockNotice(['skin:green', 'bg:hall'])).toBe('きせかえが増えた：窓の廊下・緑の色');
    expect(unlockNotice([])).toBe('');
  });

  it('一度開いたら、記録が消えても閉じない。シートを開くと入口の印が消える', () => {
    const { state } = announceHomeUnlocks(emptyHomeSkin(), { tournamentGames: 1 });
    expect(state.fresh).toHaveLength(2);
    const after = announceHomeUnlocks(seeHomeUnlocks(state), {}).state;
    expect(after.fresh).toEqual([]);
    expect(chooseHomeSkin(after, 'green').skin).toBe('green');
  });

  it('色を選ぶと合う背景に替わり、自分で選んだ背景は替えない。まだのものは選べない', () => {
    const { state } = announceHomeUnlocks(emptyHomeSkin(), { games: 1, tournamentGames: 1 });
    expect(chooseHomeSkin(state, 'green').bg).toBe('hall');
    expect(chooseHomeSkin(chooseHomeSkin(state, 'green'), 'navy').bg).toBe('star');
    expect(chooseHomeSkin(chooseHomeBackground(state, 'room'), 'green').bg).toBe('room');
    expect(chooseHomeSkin(state, 'blue')).toBe(state);
    expect(chooseHomeBackground(state, 'sky')).toBe(state);
    // 合う背景がまだなら、背景はそのまま。
    const warm = announceHomeUnlocks(emptyHomeSkin(), { lessons: 3 }).state;
    expect(chooseHomeSkin(warm, 'warm')).toMatchObject({ skin: 'warm', bg: 'star' });
  });

  it('まだのものは条件と進みを出す', () => {
    const cards = homeSkinCards(emptyHomeSkin(), 'bg', { days: 3 });
    expect(cards.find((c) => c.id === 'sky')).toMatchObject({ unlocked: false, short: '遊んだ日 3/7' });
    expect(cards.find((c) => c.id === 'sky').hint).toContain('いま3日');
    expect(homeSkinCards(emptyHomeSkin(), 'skin', { tournamentWins: 2, tournamentGames: 6 }).find((c) => c.id === 'blue').hint).toContain('2勝・6局');
  });

  it('壊れた保存・知らない名前・まだ開いていない色は、はじめのものに戻す', () => {
    for (const raw of ['{', 'null', '3', '[]', '{"skin":"pink","bg":7,"unlocked":"x","fresh":{}}']) {
      expect(loadHomeSkin(memory({ [HOME_SKIN_KEY]: raw }))).toEqual(emptyHomeSkin());
    }
    const store = memory({ [HOME_SKIN_KEY]: JSON.stringify({ skin: 'green', bg: 'hall', bgPicked: true, unlocked: ['skin:blue', 'skin:zzz', 'skin:navy'], fresh: ['bg:sky', 'skin:blue'] }) });
    expect(loadHomeSkin(store)).toEqual({ layout: 'classic', layoutPicked: false, skin: 'navy', bg: 'star', bgPicked: false, unlocked: ['skin:blue'], fresh: ['skin:blue'] });
    expect(loadHomeSkin(null)).toEqual(emptyHomeSkin());
  });

  it('保存して読み直せ、引き継ぎで運ばれ、大会の世界を戻しても残り、コレクションを消すと消える', () => {
    const store = memory();
    const state = chooseHomeSkin(announceHomeUnlocks(emptyHomeSkin(), { tournamentGames: 1 }).state, 'green');
    saveHomeSkin(store, state);
    expect(loadHomeSkin(store)).toEqual(state);
    const other = memory();
    applySave(other, collectSave(store));
    expect(loadHomeSkin(other)).toEqual(state);
    resetData(store, 'tournament');
    expect(loadHomeSkin(store)).toEqual(state);
    resetData(store, 'collection');
    expect(loadHomeSkin(store)).toEqual(emptyHomeSkin());
  });

  it('大会の局数は、自由対局を除いた棋戦の合計', () => {
    expect(tournamentTally({ free: { wins: 9, losses: 9, draws: 0 }, ryuo: { wins: 1, losses: 2, draws: 1 }, team: { wins: 2, losses: 0, draws: 0 } })).toEqual({ games: 6, wins: 3 });
    expect(tournamentTally(undefined)).toEqual({ games: 0, wins: 0 });
  });
});
