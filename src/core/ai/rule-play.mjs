// 心得を本局で使う(docs/design/disciple-mode-design.mdの52-3のK4)。
// 心得帳(disciple-rules.mjs)の心得は「この起きたことが起きる手はいい・よくない」。本局では、
// 読みの最善との差が小さい手のあいだだけで心得に合う手を選ぶ(詰み・駒の取り合いの局面では使わない)。
// 効き目の大きさは心得の確かさ(同じ向きの例の数から反対の例を引いたもの)で決め、よくない手の心得を強めに効かせる
// (勘違いの心得で強い手を捨てにくくする。G:4-3)。
// 理由で指す考え方(reason-think.mjs)からWorkerでも呼ぶので、画面と育成の保存には依存しない(起きたことの取り出しだけ使う)。

import { moveEffectKeys } from '../rules/move-effects.mjs';

/** よくない手の心得に当たる手を避けてよい、最善との差(論理の探索の点。歩1枚は90)。確かさ1のとき。 */
export const RULE_BAD_MARGIN = 120;
/** いい手の心得に当たる手を選んでよい、最善との差。確かさ1のとき。 */
export const RULE_GOOD_MARGIN = 60;
/** 心得で選び直すときに、点を確かめる手の数。 */
export const RULE_CANDIDATES = 6;
/** 心得で選び直した手が、心得を使わずに考えた手よりエンジンの読みでこれだけ以上悪ければ「心得が裏目に」(エンジンの点)。 */
export const RULE_BACKFIRE_LOSS = 60;
/** 駒の取り合いの局面(最善が駒得・成る・王手の手)で、よくない手の心得の差に掛ける割合(52-8のK5)。いい手の心得は使わない。 */
export const RULE_TACTICAL_SCALE = 0.5;
/** 確かさが1になる例の数(同じ向きの例から反対の例を引いた数)。 */
export const RULE_SURE_FULL = 2;

/**
 * 心得の確かさ(0〜1)。
 * @param {{ n?: number, c?: number }} rule
 */
export function ruleSure(rule) {
  const sure = (Number(rule?.n) || 0) - (Number(rule?.c) || 0);
  return Math.max(0, Math.min(1, sure / RULE_SURE_FULL));
}

/**
 * 本局に渡す心得(言葉は渡さない)。確かさが0の心得は渡さない。
 * @param {{ rules?: readonly { id: string, good: boolean, keys: string[], n?: number, c?: number }[] } | null | undefined} book
 * @returns {{ id: string, good: boolean, keys: string[], w: number }[]}
 */
export function rulesSpec(book) {
  return (book?.rules ?? [])
    .map((rule) => ({ id: rule.id, good: Boolean(rule.good), keys: [...(rule.keys ?? [])], w: ruleSure(rule) }))
    .filter((rule) => rule.w > 0 && rule.keys.length);
}

/**
 * 手ごとに当てはまる心得(向きごとに、確かさのいちばん大きい心得)。どれにも当てはまらない手は入れない。
 * @param {readonly { id: string, good: boolean, keys: readonly string[], w: number }[]} rules
 * @param {string} sfen
 * @param {readonly string[]} usiList
 * @returns {Map<string, { good: { id: string, w: number } | null, bad: { id: string, w: number } | null }>}
 */
export function ruleMatches(rules, sfen, usiList) {
  const out = new Map();
  if (!rules?.length) return out;
  for (const usi of usiList) {
    let got;
    try {
      got = new Set(moveEffectKeys(sfen, usi));
    } catch {
      continue;
    }
    let good = null;
    let bad = null;
    for (const rule of rules) {
      if (!rule.keys.every((key) => got.has(key))) continue;
      if (rule.good) { if (!good || rule.w > good.w) good = { id: rule.id, w: rule.w }; }
      else if (!bad || rule.w > bad.w) bad = { id: rule.id, w: rule.w };
    }
    if (good || bad) out.set(usi, { good, bad });
  }
  return out;
}

/**
 * 心得で手を選ぶ。baseは心得を使わずに考えた手、bestは読みの最善(差を測るもと)。
 * baseがよくない手の心得に当たれば、当たらない手のうち、最善との差がRULE_BAD_MARGIN×確かさ以内でいちばん点の高い手。
 * baseがいい手の心得に当たればそのまま。そうでなければ、いい手の心得に当たる手のうち、差がRULE_GOOD_MARGIN×確かさ以内の手。
 * scoreは手の一覧を同じ深さで読んだ点(Map)を返す。orderは避けるときの候補の並び(人が指しそうな順など)。
 * tacticalは駒の取り合いの局面(52-8)。よくない手の心得だけを、差をRULE_TACTICAL_SCALE倍に狭めて使う。
 * @param {{ sfen: string, rules: readonly { id: string, good: boolean, keys: readonly string[], w: number }[], best: string, base?: string, legal: readonly string[],
 *   score: (list: string[]) => Map<string, number>, order?: (list: string[]) => string[], tactical?: boolean }} input
 * @returns {{ move: string, rule: string, good: boolean, base: string } | null}
 */
export function pickByRules({ sfen, rules, best, base = best, legal, score, order = (list) => list, tactical = false }) {
  if (!rules?.length || !best || !base) return null;
  if (tactical) rules = rules.filter((rule) => !rule.good);
  if (!rules.length) return null;
  const scale = tactical ? RULE_TACTICAL_SCALE : 1;
  const matches = ruleMatches(rules, sfen, legal);
  const at = (usi) => matches.get(usi) ?? { good: null, bad: null };
  const hit = at(base);
  // 最善と候補を同じ深さで読み、最善の点からの差で決める。
  const within = (cands, margin) => {
    const scores = score([...new Set([best, ...cands])]);
    const reference = scores.get(best);
    if (reference == null) return [];
    return cands.filter((usi) => (scores.get(usi) ?? -Infinity) >= reference - margin(usi))
      .sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0));
  };
  if (hit.bad) {
    const clean = legal.filter((usi) => usi !== base && !at(usi).bad);
    // いい手の心得に当たる手と最善を先に確かめる。
    const first = clean.filter((usi) => usi === best || at(usi).good);
    const cands = [...new Set([...first, ...order(clean.filter((usi) => !first.includes(usi)))])].slice(0, RULE_CANDIDATES);
    if (!cands.length) return null;
    const ok = within(cands, () => RULE_BAD_MARGIN * scale * hit.bad.w);
    return ok.length ? { move: ok[0], rule: hit.bad.id, good: false, base } : null;
  }
  if (tactical) return null;
  if (hit.good) return { move: base, rule: hit.good.id, good: true, base };
  const goods = legal.filter((usi) => usi !== base && at(usi).good && !at(usi).bad)
    .sort((a, b) => (at(b).good?.w ?? 0) - (at(a).good?.w ?? 0)).slice(0, RULE_CANDIDATES);
  if (!goods.length) return null;
  const ok = within(goods, (usi) => RULE_GOOD_MARGIN * (at(usi).good?.w ?? 0));
  return ok.length ? { move: ok[0], rule: at(ok[0]).good?.id ?? '', good: true, base } : null;
}
