import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHIKISHI_KEY, WORDS_PER_KISHI, giveShikishi, loadShikishi, mottoWord, saveShikishi, setMotto, shikishiNote, shikishiOf, shikishiWords } from './shikishi.mjs';
import { SHIKISHI_WORDS, STORY_SHIKISHI_WORDS } from '../../data/shikishi-words.mjs';
import { TRAITS } from '../world/player-character.mjs';
import { createRoster } from '../events/ryuo/ryuo-roster.mjs';

const memory = (seed = {}) => {
  const data = new Map(Object.entries(seed));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};
const kishi = { name: '山田太郎', dan: '八段', title: '', story: null };
const forOf = (word) => SHIKISHI_WORDS.find((item) => item.word === word)?.for ?? [];

describe('色紙の言葉', () => {
  it('言葉は重ならず、4字まで、意味は1〜2文。合う棋士の札は、ある特徴か党・棋風だけ', () => {
    const all = [...SHIKISHI_WORDS, ...Object.values(STORY_SHIKISHI_WORDS).flat()];
    expect(new Set(all.map(({ word }) => word)).size).toBe(all.length);
    const tags = new Set([...TRAITS.map(({ id }) => id), 'static', 'ranging', 'both', 'attack', 'defense', 'balance', 'any']);
    for (const { word, note } of all) {
      expect([...word].length, word).toBeLessThanOrEqual(4);
      expect(note.endsWith('。'), word).toBe(true);
      expect(note.length, word).toBeLessThanOrEqual(40);
      expect(shikishiNote(word)).toBe(note);
    }
    for (const item of SHIKISHI_WORDS) for (const tag of item.for) expect(tags.has(tag), `${item.word}:${tag}`).toBe(true);
    // どの特徴の棋士にも、合う言葉が1つはある。
    for (const { id } of TRAITS) expect(SHIKISHI_WORDS.some((item) => item.for.includes(id)), id).toBe(true);
  });

  it('特徴・党・棋風に合う言葉を、名前から3つ決める', () => {
    const player = { character: { attack: 0.7, traits: [{ id: 'careless', degree: 1 }, { id: 'myoshu', degree: 1 }] }, repertoire: { usage: { black: { shiken: 100 }, white: { sangen: 100 } } } };
    const words = shikishiWords(kishi, player);
    expect(words).toHaveLength(WORDS_PER_KISHI);
    expect(shikishiWords(kishi, player)).toEqual(words);
    // 金の特殊能力を先に見る。
    expect(forOf(words[0].word)).toContain('myoshu');
    expect(forOf(words[1].word)).toContain('ranging');
    expect(forOf(words[2].word)).toContain('attack');
  });

  it('名簿にいない棋士は、だれにでも合う言葉。羽音と善彦は自分の言葉', () => {
    const words = shikishiWords(kishi);
    expect(new Set(words.map(({ word }) => word)).size).toBe(WORDS_PER_KISHI);
    for (const { word } of words) expect(forOf(word)).toContain('any');
    expect(shikishiWords({ name: '羽音', story: 'hanane' }).map(({ word }) => word)).toEqual(STORY_SHIKISHI_WORDS.hanane.map(({ word }) => word));
  });

  it('名簿の棋士は、みな3つの言葉を持ち、同じ言葉ばかりにならない', () => {
    const roster = createRoster({ seed: 11, userGroup: 6 });
    const members = Object.values(roster.members ?? roster.players ?? roster);
    const list = (Array.isArray(members[0]) ? members.flat() : members).filter((member) => member?.name && !member.story);
    expect(list.length).toBeGreaterThan(20);
    const count = new Map();
    for (const member of list) {
      const words = shikishiWords({ name: member.name, story: null }, member);
      expect(words, member.name).toHaveLength(WORDS_PER_KISHI);
      for (const { word } of words) count.set(word, (count.get(word) ?? 0) + 1);
    }
    expect(count.size).toBeGreaterThan(20);
    expect(Math.max(...count.values())).toBeLessThan(list.length * 0.4);
  });
});

describe('名鑑の欄の色紙(9-4)', () => {
  it('その棋士の色紙だけを新しい順に返す。持っていなければ空', () => {
    let book = loadShikishi(memory());
    expect(shikishiOf(book, { name: '山田太郎' })).toEqual([]);
    const casts = [kishi, { name: '佐藤花子', dan: '六段', story: null }, { name: '天鷺羽音', dan: '四段', story: 'hanane' }, kishi];
    casts.forEach((cast, at) => { book = giveShikishi(book, { cast, label: `第${at}局`, at }).book; });
    expect(shikishiOf(book, { name: '山田太郎', story: null }).map(({ label }) => label)).toEqual(['第3局', '第0局']);
    // 物語の人物は、名簿での名前の書き方が違っても、その人として合わせる。
    expect(shikishiOf(book, { name: '羽音', story: 'hanane' })).toHaveLength(1);
    expect(shikishiOf(book, { name: '天鷺羽音', story: null })).toEqual([]);
    expect(shikishiOf(book, { name: '鈴木一郎' })).toEqual([]);
  });

  it('名鑑では、持っているときだけ出し、足りない数は書かない', () => {
    const detail = readFileSync(new URL('../../screens/events/RosterMemberDetail.vue', import.meta.url), 'utf8');
    const start = detail.indexOf('<section v-if="shikishi.length"');
    const section = detail.slice(start, detail.indexOf('</section>', start));
    expect(section).toContain('<ShikishiCard');
    expect(section).not.toMatch(/<button|あと|まだ|\/ ?3/);
  });
});

describe('色紙帳', () => {
  it('まだ持っていない言葉から渡し、そろったら回数が増える', () => {
    let book = loadShikishi(memory());
    expect(book).toEqual({ items: [], motto: null });
    const words = shikishiWords(kishi).map(({ word }) => word);
    for (let index = 0; index < WORDS_PER_KISHI; index += 1) {
      const given = giveShikishi(book, { cast: kishi, label: `第${index + 1}局`, at: index });
      expect(given.first).toBe(true);
      expect(given.item).toMatchObject({ word: words[index], count: 1, name: '山田太郎', dan: '八段' });
      book = given.book;
    }
    const again = giveShikishi(book, { cast: kishi, label: '第4局', at: 9 });
    expect(again.first).toBe(false);
    expect(again.item).toMatchObject({ count: 2, label: '第4局' });
    expect(again.book.items).toHaveLength(WORDS_PER_KISHI);
    expect(again.book.items[0]).toEqual(again.item);
  });

  it('保存して読み戻せる。壊れた保存は、読めるものだけ使う', () => {
    const storage = memory();
    const { book, item } = giveShikishi(loadShikishi(storage), { cast: kishi, at: 5 });
    const chosen = setMotto(book, item.id);
    expect(mottoWord(chosen)).toBe(item.word);
    saveShikishi(storage, chosen);
    expect(loadShikishi(storage)).toEqual(chosen);
    expect(setMotto(chosen, 'ない色紙').motto).toBeNull();
    expect(loadShikishi(memory({ [SHIKISHI_KEY]: '{' }))).toEqual({ items: [], motto: null });
    expect(loadShikishi(memory({ [SHIKISHI_KEY]: JSON.stringify({ items: [null, { id: 'a' }, item], motto: 'x' }) }))).toEqual({ items: [item], motto: null });
    expect(() => saveShikishi({ setItem() { throw new Error('full'); } }, book)).not.toThrow();
  });
});
