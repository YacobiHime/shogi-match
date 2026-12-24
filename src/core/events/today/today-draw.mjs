// 今日の対局(docs/design/today-match-design.md)の、ほかの棋士の対局を作るときに棋戦どうしで使うもの。棋士を選ぶ・知らせに出す写し・期の種で決まる結果。

import { createRng, pick } from '../ryuo/ryuo-random.mjs';
import { SURNAME_WEIGHTS } from '../ryuo/ryuo-names.mjs';
import { winProbability } from '../ryuo/ryuo-strength.mjs';

/**
 * 棋士の差を、相手のLvの差に写す倍率。今の竜王戦(0.6)では竜王に約2割しか勝てず、週に1局では七番勝負が4連敗で終わりやすい。
 * 段が進むほど強くなる並びは残したまま差を縮め、棋力に合った世界で、1局の勝率をランキング戦は約65%、挑戦者決定戦は約54%、竜王には約35%にする(D:4-3。数えた結果はtoday-match-design.mdの9-2)。
 */
export const TODAY_WORLD_SPREAD = 0.35;

/** @typedef {{ name: string, dan: string, rating: number, story: string | null }} NewsPerson */

/**
 * 組の棋士から1人。usedの棋士は選ばない(同じ期で同じ人に2度当たらない)。いなければ、ほかの棋士から。
 * @param {any} roster @param {{ next(): number }} rng @param {number[]} groups @param {Set<string>} used
 */
export function pickMember(roster, rng, groups, used) {
  /** @type {any[]} */
  const all = Object.values(roster.players);
  const free = all.filter((member) => !used.has(member.id) && !member.story).sort((a, b) => (a.id < b.id ? -1 : 1));
  const pool = free.filter((member) => groups.includes(member.group) && member.kind === 'pro');
  const id = pick(rng, pool.length ? pool : free).id;
  used.add(id);
  return id;
}

/** 知らせに出す棋士の写し(名簿が変わっても、出た名前のまま)。 @param {any} member @returns {NewsPerson} */
export const personOf = (member) => ({ name: member.name, dan: member.dan, rating: member.rating, story: member.story ?? null });

/** 期の番号と名前から決まる乱数(何度開いても同じ)。 @param {any} run @param {string} tag */
export const seededRng = (run, tag) => createRng([...tag].reduce((value, letter) => Math.imul(value ^ letter.charCodeAt(0), 0x01000193), Number(run.id) ^ 0x811c9dc5) >>> 0);

/** 2人のうち勝つほう。同じ期の同じ局なら、いつも同じ。 @param {any} run @param {string} tag @param {Record<string, NewsPerson>} cast @param {string} a @param {string} b */
export const decide = (run, tag, cast, a, b) => (seededRng(run, tag).next() < winProbability(cast[a]?.rating ?? 0, cast[b]?.rating ?? 0) ? [a, b] : [b, a]);

/** 番勝負の星(勝った人から見た「2勝1敗」)。 @param {{ next(): number }} rng @param {number} need */
export function seriesLosses(rng, need) {
  const weights = need === 2 ? [45, 55] : [12, 28, 34, 26];
  let roll = rng.next() * weights.reduce((sum, weight) => sum + weight, 0);
  const at = weights.findIndex((weight) => (roll -= weight) < 0);
  return at < 0 ? 0 : at;
}

// ---- 名前

const SURNAMES = SURNAME_WEIGHTS.map(([surname]) => String(surname)).sort((a, b) => b.length - a.length);

/** 苗字。物語の人物(羽音と善彦は同じ苗字)と、苗字の分からない名前は、名前のまま。 @param {NewsPerson} person */
const surnameOf = ({ name, story }) => (story ? null : SURNAMES.find((surname) => name.startsWith(surname) && name.length > surname.length)) ?? name;
/** 「石田九段」。並べる相手と苗字が同じなら、名前まで書く。 @param {NewsPerson} person @param {NewsPerson[]} others */
export const newsName = (person, others = []) => `${others.some((other) => other !== person && other.name !== person.name && surnameOf(other) === surnameOf(person)) ? person.name : surnameOf(person)}${person.dan}`;
