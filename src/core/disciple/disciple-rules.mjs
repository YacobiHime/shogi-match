// 心得帳(docs/design/disciple-mode-design.mdの52-3・52-5。K2)。
// 検討で弟子の手に「いい手」「よくない手」と言い、その手で盤に起きたこと(move-effects.mjs)の札を選ぶと、
// 弟子がそれを決まり(心得)にして作戦帳(planBook.rules)に残す。札を選ばなければ、札を全部合わせた狭い決まりにする。
// 残す前に、弟子が自分の言葉で言い直し、前の対局でその心得に当てはまる手を2つまで見せる(勘違いをその場で見つける)。
// K3(52-6): 同じ向きの前の心得と共通する起きたことだけを残して広げ(共通部分)、
// 心得に合うのに反対の向きで教わった手(ニアミス)が来たら、前の例にあってその手にない起きたことを条件に足して狭める。
// 画面と保存の仕組みには依存しない。

import { adviceKey } from './disciple-advice.mjs';
import { moverOfPly, STAT_MAX } from './disciple-strength.mjs';
import { appendUsiMove, createGameRecord, STANDARD_SFEN } from '../../board/game-state';
import { effectKeys, keysPhrase, moveEffectKeys, moveEffects, movesMatchKeys, narrowKey } from '../rules/move-effects.mjs';

/** 覚えておける心得の数のいちばん上(多すぎたら古い順に忘れる)。作戦の能力値が上がると、この数まで増える(52-9のK6)。 */
export const RULE_LIMIT = 20;
/** 作戦の能力値が0のときに覚えておける心得の数(52-9)。 */
export const RULE_LIMIT_MIN = 8;
/** 一門に残す・後輩が受け継ぐ心得の数(52-9)。 */
export const INHERIT_RULES = 3;
/** 1局で教えられる心得の数。 */
export const RULES_PER_GAME = 3;
/** 1度に選べる札の数。 */
export const RULE_PICK_MAX = 2;
/** 言い直しで見せる、前の対局の手の数。 */
export const RULE_EXAMPLES = 2;
/** 心得に残す例(広げる・狭めるときに使う)の数。 */
export const RULE_EX_LIMIT = 4;
/** 心得どおりの手の数の節目(52-8のK5)。越えたら弟子が一言言う。 */
export const RULE_MILESTONES = [5, 10, 30, 50, 100];
/** 見直しをすすめる裏目の数(52-8)。裏目がこれ以上で、心得で手を変えた数の半分以上なら。 */
export const RULE_REVIEW_BACKFIRE = 2;
/** 「場所」「駒」の印。これだけが残る共通部分では広げない(いちばん勘違いを生みやすい。G:4-3)。 */
const WEAK_KEYS = new Set(['edge', 'promote', 'enter', 'back', 'piece', 'drop']);
const baseKey = (key) => String(key).split(':')[0];
const sameKeys = (a, b) => a.length === b.length && a.every((key) => b.includes(key));

/**
 * @typedef {{ id: string, good: boolean, keys: string[], sfen: string, usi: string, n: number, c: number, g: string, t: number, picked: boolean, ex?: { sfen: string, usi: string }[], gs?: string[], wide?: number, narrow?: number, h?: number, k?: number, m?: number, b?: number, from?: string }} DiscipleRule
 * nは同じ向きの例の数、cは反対の例の数(狭められなかったニアミス)。pickedは札を選んで教えたか(選ばなかったら全部を合わせた狭い心得)。
 * exは同じ向きの例(はじめの手を含む)、gsは教わった対局、wide・narrowは広げた・狭めた回数。
 * hは本局で使った局の数、mは心得で手を変えた数、bは裏目に出た数(K4)。fromは受け継いだ一門の先輩の名前(52-9)。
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

/** 心得の例(前の版の心得ははじめの手だけ)。 */
export const ruleExamplesOf = (rule) => (rule.ex?.length ? rule.ex : rule.sfen ? [{ sfen: rule.sfen, usi: rule.usi }] : []);
const ruleGames = (rule) => rule.gs ?? (rule.g ? [rule.g] : []);

/** 1局で教えた心得の数(広げた・確かめた心得も、その局の分を数える)。 */
export const ruledCount = (book, game) => (game ? (book?.rules ?? []).reduce((sum, rule) => sum + ruleGames(rule).filter((g) => g === game).length, 0) : 0);

/**
 * 2つの印の組の共通部分。同じ印はそのまま、駒だけが違う印は駒を言わない広い印にする(block:L と block:R → block)。
 * @param {readonly string[]} a
 * @param {readonly string[]} b
 */
export function commonKeys(a, b) {
  const out = [];
  for (const key of a) {
    const hit = b.includes(key) ? key : b.some((other) => baseKey(other) === baseKey(key)) ? baseKey(key) : null;
    if (hit && !out.includes(hit)) out.push(hit);
  }
  // 広い印があれば、同じ系の狭い印は要らない。
  return out.filter((key) => !(key.includes(':') && out.includes(baseKey(key))));
}

/**
 * 同じ向きの前の心得と合わせて広げられるか(52-3の3)。合わせた印が前の心得と同じなら、前の心得の例が1つ増えるだけ。
 * 共通部分が空、または「場所」「駒」だけになるときは合わせない。いちばん広げ方の小さい心得を選ぶ。
 * @param {{ rules?: DiscipleRule[] } | null | undefined} book
 * @param {{ good: boolean, keys: string[] }} draft
 * @returns {{ rule: DiscipleRule, keys: string[], wider: boolean } | null}
 */
export function widenCandidate(book, draft) {
  let best = null;
  for (const rule of [...(book?.rules ?? [])].reverse()) {
    if (rule.good !== Boolean(draft.good) || sameKeys(rule.keys, draft.keys)) continue;
    const keys = commonKeys(rule.keys, draft.keys);
    if (!keys.length || keys.every((key) => WEAK_KEYS.has(baseKey(key)))) continue;
    const wider = !sameKeys(keys, rule.keys);
    // 前の心得のほうが狭いだけ(今の例がそれを含む)なら、そのまま確かめにする。いちばん多く残る組を選ぶ。
    if (!best || keys.length > best.keys.length || (keys.length === best.keys.length && !wider && best.wider)) best = { rule, keys, wider };
  }
  return best;
}

/**
 * 反対の向きで教わったのに当てはまってしまう心得(ニアミス。52-3の3)。
 * 前の例のすべてにあって、今の手にない起きたことを1つ選び、条件に足して狭める。見つからなければ狭められない(確かさが下がる)。
 * @param {{ rules?: DiscipleRule[] } | null | undefined} book
 * @param {{ good: boolean, sfen: string, usi: string }} draft
 * @returns {{ rule: DiscipleRule, add: string | null, keys: string[] }[]}
 */
export function nearMisses(book, draft) {
  const got = new Set(moveEffectKeys(draft.sfen, draft.usi));
  const out = [];
  for (const rule of book?.rules ?? []) {
    if (rule.good === Boolean(draft.good) || !rule.keys.every((key) => got.has(key))) continue;
    const examples = ruleExamplesOf(rule);
    const sets = examples.map((example) => new Set(moveEffectKeys(example.sfen, example.usi)));
    let add = null;
    for (const example of examples.slice(0, 1)) {
      for (const card of moveEffects(example.sfen, example.usi, { max: 99 })) {
        add = effectKeys(card).find((key) => !rule.keys.includes(key) && !got.has(key) && sets.every((set) => set.has(key))) ?? null;
        if (add) break;
      }
    }
    out.push({ rule, add, keys: add ? [...rule.keys, add] : rule.keys });
  }
  return out;
}

/** 広げたときの弟子の一言。 */
export function widenSay(candidate, good) {
  const verb = good ? 'いい' : 'よくない';
  if (!candidate.wider) return `前に教わった「${ruleText(candidate.rule.keys)}」と同じですね。${ruleText(candidate.keys)}のが${verb}んですね`;
  return `前に教わった「${ruleText(candidate.rule.keys)}」と合わせると、つまり、${ruleText(candidate.keys)}のが${verb}んですね`;
}

/** ニアミスで狭めたときの弟子の一言。 */
export function narrowSay(miss) {
  if (miss.add) return `前の心得「${ruleText(miss.rule.keys)}」は、${ruleText([miss.add])}ときだけにします`;
  return `前の心得「${ruleText(miss.rule.keys)}」と食いちがいます。前ほど自信がなくなりました`;
}

/**
 * 作戦の能力値で覚えておける心得の数(52-9のK6)。作戦が0で8つ、いちばん上(1200)で20。
 * @param {number | null | undefined} plan 作戦の能力値。分からなければいちばん上
 */
export function ruleLimit(plan) {
  if (plan == null || !Number.isFinite(Number(plan))) return RULE_LIMIT;
  const t = Math.max(0, Math.min(STAT_MAX, Number(plan))) / STAT_MAX;
  return RULE_LIMIT_MIN + Math.floor(t * (RULE_LIMIT - RULE_LIMIT_MIN));
}

/**
 * 次に覚えられる数が1つ増える作戦の能力値(いちばん上ならnull。52-9。G:5-2 目の前のごほうび)。
 * @param {number | null | undefined} plan
 */
export function nextRuleSlot(plan) {
  const now = ruleLimit(plan);
  if (now >= RULE_LIMIT) return null;
  return Math.ceil(((now + 1 - RULE_LIMIT_MIN) * STAT_MAX) / (RULE_LIMIT - RULE_LIMIT_MIN));
}

/**
 * 新しい心得を書くと忘れてしまう心得(心得帳がいっぱいのとき、いちばん古い心得。52-9)。
 * 同じ向き・同じ印の心得があれば(例が増えるだけなので)何も忘れない。
 * @param {{ rules?: DiscipleRule[] } | null | undefined} book
 * @param {{ good: boolean, keys: string[] }} draft
 * @param {number} [limit]
 * @returns {DiscipleRule | null}
 */
export function ruleOverflow(book, draft, limit = RULE_LIMIT) {
  const rules = book?.rules ?? [];
  if (rules.some((rule) => rule.good === Boolean(draft.good) && sameKeys(rule.keys, draft.keys))) return null;
  return rules.length >= limit ? rules[0] ?? null : null;
}

/**
 * 心得帳に心得を書く(書き換えてよい作戦帳を渡す)。同じ向き・同じ印の心得があれば、例を1つ足す。
 * limitを超えたら古い順に忘れる(作戦の能力値で決まる数。52-9)。
 * @returns {DiscipleRule | null}
 */
export function addRule(book, { good, keys, sfen, usi, picked = false, game = '', turn = 0, limit = RULE_LIMIT }) {
  if (!book || !keys?.length) return null;
  book.rules = book.rules ?? [];
  const same = book.rules.find((rule) => rule.good === Boolean(good) && sameKeys(rule.keys, keys));
  if (same) {
    noteExample(same, { sfen, usi, game });
    return same;
  }
  const seq = (book.ruleSeq ?? 0) + 1;
  book.ruleSeq = seq;
  /** @type {DiscipleRule} */
  const rule = { id: `r${seq}`, good: Boolean(good), keys: [...keys], sfen, usi, n: 1, c: 0, g: game, t: turn, picked: Boolean(picked), ex: [{ sfen, usi }], gs: game ? [game] : [] };
  book.rules.push(rule);
  while (book.rules.length > Math.max(1, limit)) book.rules.shift();
  return rule;
}

/**
 * 一門に残す心得(52-9のK6)。確かさが1つ以上あり、見直しをすすめていない心得を、
 * 本局で心得どおりに指した数・確かさ・札を選んで教えたかの順に3つまで。後輩が受け継ぐ。
 * @returns {{ good: boolean, keys: string[], sfen: string, usi: string, hits: number }[]}
 */
export function bestRules(book, limit = INHERIT_RULES) {
  return [...(book?.rules ?? [])]
    .filter((rule) => rule.keys?.length && rule.n - rule.c >= 1 && !ruleNeedsReview(rule))
    .sort((a, b) => ((b.k ?? b.m ?? 0) - (a.k ?? a.m ?? 0)) || ((b.n - b.c) - (a.n - a.c)) || (Number(b.picked) - Number(a.picked)))
    .slice(0, limit)
    .map((rule) => ({ good: rule.good, keys: [...rule.keys], sfen: rule.sfen, usi: rule.usi, hits: rule.k ?? rule.m ?? 0 }));
}

/**
 * 一門の先輩の心得を受け継ぐ(書き換えてよい作戦帳を渡す。52-9のK6)。
 * 弟子の心得帳にない心得は、出どころ(先輩の名前)を付けて確かさ1つ(例1つ)で書く。同じ心得がもうあれば例を1つ足す
 * (2人の先輩が同じ心得を残していれば、確かさが上がる。G:2-6 掛け算)。覚えておける数を超える分は受け継がない。
 * @param {any} book
 * @param {readonly { good: boolean, keys: string[], sfen?: string, usi?: string }[] | null | undefined} rules
 * @param {{ from?: string, limit?: number }} [options]
 * @returns {number} 受け継いだ(書いた・確かにした)心得の数
 */
export function inheritRules(book, rules, { from = '', limit = RULE_LIMIT } = {}) {
  if (!book || !rules?.length) return 0;
  book.rules = book.rules ?? [];
  let count = 0;
  for (const item of rules) {
    const keys = [...new Set(item?.keys ?? [])].filter(Boolean);
    if (!keys.length) continue;
    const same = book.rules.find((rule) => rule.good === Boolean(item.good) && sameKeys(rule.keys, keys));
    if (same) {
      noteExample(same, { sfen: item.sfen ?? '', usi: item.usi ?? '', game: '' });
      count += 1;
      continue;
    }
    if (book.rules.length >= limit) break;
    const seq = (book.ruleSeq ?? 0) + 1;
    book.ruleSeq = seq;
    const ex = item.sfen && item.usi ? [{ sfen: item.sfen, usi: item.usi }] : [];
    book.rules.push({ id: `r${seq}`, good: Boolean(item.good), keys, sfen: item.sfen ?? '', usi: item.usi ?? '', n: 1, c: 0, g: '', t: 0, picked: true, ex, gs: [], ...(from ? { from } : {}) });
    count += 1;
  }
  return count;
}

function noteExample(rule, { sfen, usi, game }) {
  rule.n += 1;
  rule.ex = [...ruleExamplesOf(rule), ...(sfen ? [{ sfen, usi }] : [])].slice(-RULE_EX_LIMIT);
  rule.gs = [...ruleGames(rule), ...(game ? [game] : [])];
}

/**
 * 前の心得を、今の例との共通部分まで広げる(書き換えてよい作戦帳を渡す)。
 * 広げた結果が同じ向きのほかの心得と同じになったら、1つにまとめる。
 * @returns {DiscipleRule | null}
 */
export function widenRule(book, id, keys, { sfen, usi, picked = false, game = '' }) {
  const rule = book?.rules?.find((item) => item.id === id);
  if (!rule || !keys?.length) return null;
  const wider = !sameKeys(rule.keys, keys);
  rule.keys = [...keys];
  rule.picked = rule.picked || Boolean(picked);
  if (wider) rule.wide = (rule.wide ?? 0) + 1;
  noteExample(rule, { sfen, usi, game });
  const twin = book.rules.find((item) => item !== rule && item.good === rule.good && sameKeys(item.keys, rule.keys));
  if (twin) {
    rule.n += twin.n;
    rule.c += twin.c;
    rule.ex = [...ruleExamplesOf(twin), ...ruleExamplesOf(rule)].slice(-RULE_EX_LIMIT);
    rule.gs = [...ruleGames(twin), ...ruleGames(rule)];
    book.rules = book.rules.filter((item) => item !== twin);
  }
  return rule;
}

/**
 * ニアミスで前の心得を狭める。足す印がなければ、反対の例を1つ数える(確かさが下がる)。
 * @returns {DiscipleRule | null}
 */
export function narrowRule(book, id, add) {
  const rule = book?.rules?.find((item) => item.id === id);
  if (!rule) return null;
  if (add && !rule.keys.includes(add)) {
    rule.keys = [...rule.keys, add];
    rule.narrow = (rule.narrow ?? 0) + 1;
  } else rule.c += 1;
  return rule;
}

/**
 * 観戦した本局で心得を使った回数を数える(52-3のK4。書き換えてよい作戦帳を渡す)。
 * 心得ごとに、使った局の数h・心得どおりの手の数k・心得で手を変えた数m・裏目に出た数bを足す。
 * 作戦帳の合計ruleLog(忘れさせた心得の分も残す。52-8のK5)にも足し、節目を越えたらmilestoneに返す。
 * @param {readonly { d?: { g?: string, b?: string, u?: number } }[]} entries
 * @returns {{ used: number, hits: number, changed: number, backfired: number, milestone: number | null }} usedは使った心得の数
 */
export function noteRuleGame(book, entries) {
  const ids = new Set();
  let hits = 0;
  let changed = 0;
  let backfired = 0;
  const per = new Map();
  for (const entry of entries ?? []) {
    const d = entry?.d;
    if (!d?.g) continue;
    ids.add(d.g);
    hits += 1;
    const tally = per.get(d.g) ?? { k: 0, m: 0, b: 0 };
    tally.k += 1;
    if (d.b) { tally.m += 1; changed += 1; }
    if (d.u) { tally.b += 1; backfired += 1; }
    per.set(d.g, tally);
  }
  // 合計は、心得ごとの数を足す前に読む(前の版の作戦帳は心得ごとの数から作るため)。
  const log = book ? ruleLogOf(book) : null;
  for (const rule of book?.rules ?? []) {
    const tally = per.get(rule.id);
    if (!tally) continue;
    rule.h = (rule.h ?? 0) + 1;
    rule.k = (rule.k ?? 0) + tally.k;
    rule.m = (rule.m ?? 0) + tally.m;
    rule.b = (rule.b ?? 0) + tally.b;
  }
  let milestone = null;
  if (log && hits) {
    const before = log.hits;
    book.ruleLog = { games: log.games + 1, hits: log.hits + hits, changed: log.changed + changed, backfired: log.backfired + backfired };
    milestone = [...RULE_MILESTONES].reverse().find((mark) => before < mark && book.ruleLog.hits >= mark) ?? null;
  }
  return { used: ids.size, hits, changed, backfired, milestone };
}

/** 作戦帳の心得の合計(前の版の保存には無いので、心得ごとの数から作る)。 */
function ruleLogOf(book) {
  if (book?.ruleLog) return { games: 0, hits: 0, changed: 0, backfired: 0, ...book.ruleLog };
  const rules = book?.rules ?? [];
  return {
    games: rules.reduce((max, rule) => Math.max(max, rule.h ?? 0), 0),
    hits: rules.reduce((sum, rule) => sum + (rule.k ?? rule.m ?? 0), 0),
    changed: rules.reduce((sum, rule) => sum + (rule.m ?? 0), 0),
    backfired: rules.reduce((sum, rule) => sum + (rule.b ?? 0), 0),
  };
}

/** 節目を越えたときの弟子の一言(52-8)。 */
export function ruleMilestoneLine(mark) {
  if (mark >= 50) return `心得どおりの手が${mark}手に。「教わったことは、もう考えなくても手が覚えています」`;
  if (mark >= 30) return `心得どおりの手が${mark}手に。「迷ったときは、心得帳を思い出すようにしています」`;
  if (mark >= 10) return `心得どおりの手が${mark}手に。「教わったことが、少しずつ指し手に出てきました」`;
  return `心得どおりの手が${mark}手に。「教わった心得、ちゃんと使えました」`;
}

/**
 * 心得帳の上に出す合計(52-8)。次の節目までの残りも返す(G:5-2 目の前のごほうび)。
 * @returns {{ games: number, hits: number, changed: number, backfired: number, next: number | null, left: number }}
 */
export function ruleSummary(book) {
  const log = ruleLogOf(book);
  const next = RULE_MILESTONES.find((mark) => mark > log.hits) ?? null;
  return { ...log, next, left: next == null ? 0 : next - log.hits };
}

/** 裏目が多く、見直しをすすめる心得か(52-8)。 */
export const ruleNeedsReview = (rule) => (rule.b ?? 0) >= RULE_REVIEW_BACKFIRE && (rule.b ?? 0) * 2 >= Math.max(1, rule.m ?? 0);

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
    sure: Math.max(0, rule.n - rule.c), n: rule.n, c: rule.c, picked: rule.picked, wide: rule.wide ?? 0, narrow: rule.narrow ?? 0,
    used: rule.h ?? 0, hits: rule.k ?? rule.m ?? 0, backfired: rule.b ?? 0, review: ruleNeedsReview(rule), from: rule.from ?? '',
  }));
}
