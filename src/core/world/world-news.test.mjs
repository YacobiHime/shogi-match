import { describe, expect, it } from 'vitest';
import { NEWS_LIMIT, loadWorldNews, markNewsSeen, meijinWorldNews, ryuoWorldNews, saveWorldNews, withNews } from './world-news.mjs';

const member = (id, extra = {}) => ({ id, name: `棋士${id}`, kind: 'pro', group: 3, junni: 'B2', since: 1, titleCounts: {}, ...extra });

function roster({ players, holder = 'y', titles = {}, junni = null, awards = [], lastYear = null, vsUser = {} }) {
  return { players: Object.fromEntries(players.map((p) => [p.id, p])), holder, titles, junni, awards, lastYear, vsUser };
}

const base = () => [
  member('h', { story: 'hanane', name: '天鷺羽音', group: 5, junni: 'C2' }),
  member('y', { story: 'yoshihiko', name: '天鷺善彦', group: 1, junni: 'A' }),
  member('a', { name: '青木', group: 1, junni: 'A' }),
  member('b', { name: '馬場', group: 2, junni: 'B1' }),
  member('o', { name: '小野', group: 4, junni: 'C1' }),
];
const allTitles = (id) => ({ meijin: id, oi: id, oza: id, kio: id, kisei: id, eio: id, osho: id });

describe('棋界ニュース(案A)', () => {
  it('竜王戦のあと: 羽音の組の動きとあなたとの上下、タイトルの奪取、善彦の冠、推し、将棋大賞', () => {
    const before = roster({ players: base(), holder: 'y', titles: allTitles('y') });
    const afterPlayers = base();
    afterPlayers[0] = { ...afterPlayers[0], group: 4 };
    afterPlayers[4] = { ...afterPlayers[4], group: 3 };
    const after = roster({
      players: [...afterPlayers, member('n', { name: '新田', group: 6, since: 2 })],
      holder: 'y', titles: { ...allTitles('y'), oi: 'a' },
      awards: [{ no: 2, id: 'mvp', holder: 'y', name: '天鷺善彦' }, { no: 2, id: 'rookie', holder: 'n', name: '新田' }],
      lastYear: { no: 2 }, vsUser: { h: { wins: 1, losses: 2 } },
    });
    const news = ryuoWorldNews({ before, after, season: { no: 2 }, userGroup: 5, oshiId: 'o' });
    expect(news.id).toBe('ryuo-2');
    expect(news.seen).toBe(false);
    const heads = news.items.map((item) => item.head);
    expect(heads[0]).toBe('天鷺羽音、4組へ昇級');
    expect(news.items[0].body).toContain('あなたより1つ上の組');
    expect(news.items[0].body).toContain('あなたの1勝2敗');
    // 善彦が関わる交代を先に。残った冠はタイトルの見出しで伝え、善彦の見出しは重ねない。
    expect(heads).toContain('青木、王位を奪取');
    expect(news.items.find((item) => item.kind === 'title').body).toContain('天鷺善彦から奪った。天鷺善彦は竜王を含む七冠に。');
    expect(news.items.some((item) => item.kind === 'yoshihiko')).toBe(false);
    expect(heads).toContain('推しの小野、3組へ昇級');
    expect(heads).toContain('最優秀棋士賞は天鷺善彦');
    expect(news.items.length).toBeLessThanOrEqual(NEWS_LIMIT);
    // 見出しに「！」を使わない(新聞の言葉)。
    expect(news.items.every((item) => !item.head.includes('！'))).toBe(true);
  });

  it('善彦が名人を防衛し、ほかの冠を失ったときは、善彦の見出しも出す(名人戦のあと)', () => {
    const before = roster({ players: base(), titles: allTitles('y'), junni: { holder: 'y' } });
    const after = roster({ players: base(), titles: { ...allTitles('y'), kisei: 'a' }, junni: { holder: 'y' } });
    const news = meijinWorldNews({ before, after, season: { no: 5 }, userClass: 'C2' });
    expect(news.items.map((item) => item.head)).toContain('天鷺善彦、七冠に');
  });

  it('あなたが関わるタイトルは除き、移動がなければ「タイトルの移動なし」', () => {
    const before = roster({ players: base(), holder: 'user', titles: allTitles('y') });
    const after = roster({ players: base(), holder: 'a', titles: allTitles('y') });
    const news = ryuoWorldNews({ before, after, season: { no: 3 }, userGroup: 1 });
    const title = news.items.find((item) => item.kind === 'title');
    expect(title.head).toBe('タイトルの移動なし');
    expect(title.body).not.toContain('竜王');
  });

  it('名人戦のあと: 羽音のクラス、名人の防衛、A級へ上がった棋士', () => {
    const before = roster({ players: base(), titles: allTitles('y'), junni: { holder: 'y' } });
    const afterPlayers = base();
    afterPlayers[0] = { ...afterPlayers[0], junni: 'C1' };
    afterPlayers[3] = { ...afterPlayers[3], junni: 'A' };
    afterPlayers[1] = { ...afterPlayers[1], titleCounts: { meijin: 4 } };
    const after = roster({ players: afterPlayers, titles: allTitles('y'), junni: { holder: 'y' } });
    const news = meijinWorldNews({ before, after, season: { no: 4 }, userClass: 'C2' });
    const heads = news.items.map((item) => item.head);
    expect(heads[0]).toBe('天鷺羽音、C級1組へ昇級');
    expect(news.items[0].body).toContain('あなたより上のクラス');
    expect(heads).toContain('天鷺善彦、名人を防衛');
    expect(heads).toContain('馬場、A級へ');
  });

  it('保存と読んだ印', () => {
    const store = new Map();
    const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    expect(loadWorldNews(storage)).toEqual({ ryuo: null, meijin: null });
    const news = { id: 'ryuo-1', event: 'ryuo', no: 1, title: 't', items: [], goals: null, seen: false };
    saveWorldNews(storage, withNews(loadWorldNews(storage), news));
    expect(loadWorldNews(storage).ryuo.id).toBe('ryuo-1');
    expect(markNewsSeen(loadWorldNews(storage), 'ryuo').ryuo.seen).toBe(true);
    // 壊れた保存でも遊べる。
    store.set('yacobihime:shogi-match:world-news:v1', '{');
    expect(loadWorldNews(storage)).toEqual({ ryuo: null, meijin: null });
  });
});
