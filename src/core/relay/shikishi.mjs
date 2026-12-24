// 解説の棋士の色紙と色紙帳(docs/design/board-commentary-event-design.mdの6章)。
// 棋士ごとに、特徴・党・攻め受けに合う言葉を3つまで決め、大盤解説会で当たるたびに、まだ持っていない言葉から渡す。
// 色紙帳は、もらった色紙だけを持つ(全部で何枚あるかは数えない)。言葉と意味はdata/shikishi-words.mjs。画面に依存しない。

import { partyOfUsage } from '../opening/opening-usage.mjs';
import { isGoldTrait } from '../world/player-character.mjs';
import { relaySeed } from './relay-game.mjs';
import { SHIKISHI_WORDS, STORY_SHIKISHI_WORDS } from '../../data/shikishi-words.mjs';

export const SHIKISHI_KEY = 'yacobihime:shogi-match:relay-shikishi:v1';
/** 1人の棋士が書く言葉の数。 */
export const WORDS_PER_KISHI = 3;
/** 棋風を攻め・受けとみなす境目(character.attackは-1〜1)。 */
const STYLE_LINE = 0.25;

/** 棋士の、党と棋風の札(言葉のforと合わせる)。分からないものは入れない。 */
function tagsOf(player) {
  const traits = [...(player?.character?.traits ?? [])]
    .sort((a, b) => Number(isGoldTrait(b.id)) - Number(isGoldTrait(a.id)) || (b.degree ?? 0) - (a.degree ?? 0))
    .map(({ id }) => id);
  const usage = player?.repertoire?.usage;
  const attack = player?.character?.attack;
  return {
    traits,
    party: usage ? partyOfUsage(usage) : null,
    style: typeof attack !== 'number' ? null : attack >= STYLE_LINE ? 'attack' : attack <= -STYLE_LINE ? 'defense' : 'balance',
  };
}

/**
 * その棋士が色紙に書く言葉(3つまで)。特徴に合う言葉・党に合う言葉・棋風に合う言葉を1つずつ、名前から決め、足りなければ、だれにでも合う言葉で埋める。
 * @param {{ story?: string | null, name: string }} cast 解説の棋士
 * @param {any} [player] 名簿か期の棋士(character・repertoire)。なくてもよい
 * @returns {{ word: string, note: string }[]}
 */
export function shikishiWords(cast, player = null) {
  const own = cast.story ? STORY_SHIKISHI_WORDS[cast.story] : null;
  if (own) return own.map(({ word, note }) => ({ word, note }));
  const { traits, party, style } = tagsOf(player);
  /** @type {{ word: string, note: string }[]} */
  const words = [];
  const add = (tag) => {
    const list = tag ? SHIKISHI_WORDS.filter((item) => item.for.includes(tag) && !words.some(({ word }) => word === item.word)) : [];
    if (!list.length) return;
    const { word, note } = list[relaySeed(`${cast.name}:shikishi:${tag}`) % list.length];
    words.push({ word, note });
  };
  add(traits[0]);
  add(party);
  add(style);
  for (let index = 0; words.length < WORDS_PER_KISHI && index < WORDS_PER_KISHI; index += 1) add('any');
  return words.slice(0, WORDS_PER_KISHI);
}

/** 言葉の意味(言葉を直したら、もらった色紙の意味も新しくなる)。 */
export function shikishiNote(word) {
  const all = [...SHIKISHI_WORDS, ...Object.values(STORY_SHIKISHI_WORDS).flat()];
  return all.find((item) => item.word === word)?.note ?? '';
}

/**
 * もらった色紙。kishiは棋士の鍵(物語の人物はその名、ほかは名前)、countはもらった回数、labelは最後にもらった対局。
 * @typedef {{ id: string, kishi: string, name: string, dan: string, word: string, count: number, label: string, at: number }} Shikishi
 * @typedef {{ items: Shikishi[], motto: string | null }} ShikishiBook mottoは座右の銘に選んだ色紙のid
 */

/** 色紙帳を読む(形の合わないものは捨てる。読めなければ空)。 */
export function loadShikishi(storage) {
  /** @type {any} */
  let parsed = null;
  try {
    parsed = JSON.parse(storage?.getItem(SHIKISHI_KEY) ?? 'null');
  } catch {
    parsed = null;
  }
  const text = (value) => (typeof value === 'string' ? value : '');
  /** @type {Shikishi[]} */
  const items = (Array.isArray(parsed?.items) ? parsed.items : [])
    .filter((item) => item && text(item.id) && text(item.name) && text(item.word))
    .map((item) => ({
      id: item.id, kishi: text(item.kishi) || item.name, name: item.name, dan: text(item.dan), word: item.word,
      count: Math.max(1, Math.round(Number(item.count)) || 1), label: text(item.label), at: Number(item.at) || 0,
    }));
  const motto = items.some((item) => item.id === parsed?.motto) ? parsed.motto : null;
  return /** @type {ShikishiBook} */ ({ items, motto });
}

export function saveShikishi(storage, book) {
  try {
    storage?.setItem(SHIKISHI_KEY, JSON.stringify(book));
  } catch {
    // 保存できなくても、その場では見られる。
  }
}

/** 棋士の鍵(物語の人物はその名、ほかは名前)。色紙帳と名鑑で、同じ棋士かどうかをこれで見る。 */
const kishiKey = (person) => person?.story || person?.name || '';

/**
 * その棋士からもらった色紙(新しい順。1人3枚まで)。持っていなければ空。
 * @param {ShikishiBook} book
 * @param {{ name: string, story?: string | null }} member 名簿の棋士
 */
export const shikishiOf = (book, member) => book.items.filter((item) => item.kishi === kishiKey(member));

/**
 * 色紙を1枚もらう。まだ持っていない言葉から渡し、全部持っていれば、もらった回数がいちばん少ない色紙の回数を増やす。
 * @param {ShikishiBook} book
 * @param {{ cast: { name: string, dan?: string, title?: string, story?: string | null }, player?: any, label?: string, at?: number }} input
 * @returns {{ book: ShikishiBook, item: Shikishi, first: boolean }}
 */
export function giveShikishi(book, { cast, player = null, label = '', at = Date.now() }) {
  const kishi = kishiKey(cast);
  const words = shikishiWords(cast, player);
  const idOf = (word) => `${kishi}:${word}`;
  const held = (word) => book.items.find((item) => item.id === idOf(word));
  const word = (words.find((item) => !held(item.word))
    ?? [...words].sort((a, b) => (held(a.word)?.count ?? 0) - (held(b.word)?.count ?? 0))[0]).word;
  const before = held(word);
  const item = { id: idOf(word), kishi, name: cast.name, dan: cast.dan || cast.title || '', word, count: (before?.count ?? 0) + 1, label, at };
  // 新しくもらったものを先頭に。
  return { book: { ...book, items: [item, ...book.items.filter((other) => other.id !== item.id)] }, item, first: !before };
}

/** 座右の銘を選ぶ(nullで外す)。持っていない色紙は選べない。 */
export function setMotto(book, id) {
  return { ...book, motto: book.items.some((item) => item.id === id) ? id : null };
}

/** 座右の銘の言葉(選んでいなければ空)。 */
export const mottoWord = (book) => book.items.find((item) => item.id === book.motto)?.word ?? '';
