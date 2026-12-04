// 心得帳(docs/disciple-mode-design.mdの52-3・52-5。K2)。
// 検討で弟子の手に「いい手」「よくない手」と言い、その手で盤に起きたこと(move-effects.mjs)の札を選ぶと、
// 弟子がそれを決まり(心得)にして作戦帳(planBook.rules)に残す。札を選ばなければ、札を全部合わせた狭い決まりにする。
// 残す前に、弟子が自分の言葉で言い直し、前の対局でその心得に当てはまる手を2つまで見せる(勘違いをその場で見つける)。
// 画面と保存の仕組みには依存しない。

import { adviceKey } from './disciple-advice.mjs';
import { moverOfPly } from './disciple-strength.mjs';
import { appendUsiMove, createGameRecord, STANDARD_SFEN } from '../game-state';
import { keysPhrase, moveEffects, movesMatchKeys, narrowKey } from './move-effects.mjs';

/** 覚えておける心得の数(多すぎたら古い順に忘れる)。 */
export const RULE_LIMIT = 20;
/** 1局で教えられる心得の数。 */
export const RULES_PER_GAME = 3;
/** 1度に選べる札の数。 */
export const RULE_PICK_MAX = 2;
/** 言い直しで見せる、前の対局の手の数。 */
export const RULE_EXAMPLES = 2;

/**
 * @typedef {{ id: string, good: boolean, keys: string[], sfen: string, usi: string, n: number, c: number, g: string, t: number, picked: boolean }} DiscipleRule
 * nは同じ向きの例の数、cは反対の例の数(K3で使う)。pickedは札を選んで教えたか(選ばなかったら全部を合わせた狭い心得)。
 */

/**
 * 教える手から心得の下書きを作る。選んだ札がなければ、札を全部合わせる(いちばん狭く覚える)。
 * @param {{ sfen: string, usi: string, good: boolean, picked?: number[] }} input pickedは moveEffects の札の番号
 */
export function draftRule({ sfen, usi, good, picked = [] }) {
  const cards = moveEffects(sfen, usi);
  if (!cards.length) return null;
  const chosen = picked.filter((index) => cards[index]).slice(0, RULE_PICK_MAX);
  const use = chosen.length ? chosen.map((index) => cards[index]) : cards;
  const keys = [...new Set(use.map(narrowKey))];
  return { good: Boolean(good), keys, sfen, usi, picked: chosen.length > 0, text: ruleText(keys) };
}

/** 心得の言葉(「香の通り道をふさぐ」)。 */
export const ruleText = (keys) => keysPhrase(keys);

/** 弟子の言い直し(52-3の4。G:6-2)。 */
export function ruleRestate(rule) {
  const text = ruleText(rule.keys);
  return rule.good ? `つまり、${text}のがいいんですね` : `つまり、${text}のがよくないんですね`;
}

/**
 * 前の対局で、その心得に当てはまる弟子の手(言い直しで見せる)。教えた局面そのものは除く。
 * @param {Pick<DiscipleRule, 'keys' | 'sfen'>} rule
 * @param {readonly { id?: string, label?: string, side: string, sfen?: string, entries: readonly { move: string }[] }[]} games 新しい順
 * @param {{ limit?: number }} [options]
 * @returns {{ game: string, label: string, ply: number, sfen: string, usi: string }[]}
 */
export function ruleExamples(rule, games, { limit = RULE_EXAMPLES } = {}) {
  const skip = rule.sfen ? adviceKey(rule.sfen) : '';
  const found = [];
  for (const game of games ?? []) {
    const start = game.sfen || STANDARD_SFEN;
    const record = createGameRecord(start);
    for (let ply = 1; ply <= game.entries.length && found.length < limit; ply += 1) {
      const before = record.position.sfen;
      const usi = game.entries[ply - 1].move;
      if (moverOfPly(ply, start) === game.side && adviceKey(before) !== skip && movesMatchKeys(before, usi, rule.keys)) {
        found.push({ game: game.id ?? '', label: game.label ?? '', ply, sfen: before, usi });
      }
      if (!appendUsiMove(record, usi)) break;
    }
    if (found.length >= limit) break;
  }
  return found;
}

/** 1局で教えた心得の数。 */
export const ruledCount = (book, game) => (game ? (book?.rules ?? []).filter((rule) => rule.g === game).length : 0);

/**
 * 心得帳に心得を書く(書き換えてよい作戦帳を渡す)。同じ向き・同じ印の心得があれば、例を1つ足す。
 * @returns {DiscipleRule | null}
 */
export function addRule(book, { good, keys, sfen, usi, picked = false, game = '', turn = 0 }) {
  if (!book || !keys?.length) return null;
  book.rules = book.rules ?? [];
  const same = book.rules.find((rule) => rule.good === Boolean(good) && rule.keys.length === keys.length && keys.every((key) => rule.keys.includes(key)));
  if (same) {
    same.n += 1;
    return same;
  }
  const seq = (book.ruleSeq ?? 0) + 1;
  book.ruleSeq = seq;
  /** @type {DiscipleRule} */
  const rule = { id: `r${seq}`, good: Boolean(good), keys: [...keys], sfen, usi, n: 1, c: 0, g: game, t: turn, picked: Boolean(picked) };
  book.rules.push(rule);
  while (book.rules.length > RULE_LIMIT) book.rules.shift();
  return rule;
}

/** 心得を忘れさせる。 */
export function forgetRule(book, id) {
  const before = book?.rules?.length ?? 0;
  if (!before) return false;
  book.rules = book.rules.filter((rule) => rule.id !== id);
  return book.rules.length < before;
}

/** 心得帳の一覧(新しい順。言葉と確かさ)。 */
export function ruleRows(book) {
  return [...(book?.rules ?? [])].reverse().map((rule) => ({
    id: rule.id, good: rule.good, text: ruleText(rule.keys), sfen: rule.sfen, usi: rule.usi,
    sure: Math.max(0, rule.n - rule.c), n: rule.n, c: rule.c, picked: rule.picked,
  }));
}
