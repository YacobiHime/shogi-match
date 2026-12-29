/**
 * 観戦の本局(engine-game.mjs)で棋士が指した、神の一手と羽生マジック(docs/design/magic-move-design.mdの13章)。
 * 条件は棋譜解析・対局中と同じ(god-move.mjs・habu-magic.mjs)。棋士が指すときの読みは、強さに合わせて深さがまちまちなので、
 * それで候補だけを選び、候補になった手だけを決まった深さで読み直して決める。画面には依存しない。
 */
import { GOD_HUMAN_MIN_RATE, GOD_HUMAN_PROBABILITY, STRONG_HUMAN_RATING, humanJudgeFrom, moveContext, winRate } from '../coach/god-move.mjs';
import { HABU_MAGIC_LIMIT, MAGIC_LOOSE, MAGIC_MAX_DROP, MAGIC_MIN_LOSS, MAGIC_PROBABILITY, MAGIC_SLIP_PROBABILITY, MAGIC_WINDOW, magicShape } from '../coach/habu-magic.mjs';
import { findGodMove } from '../coach/rare-move-watch.mjs';

/** 名前の付いた手。kは種類、pは強い人が選ぶ確率(自分の対局の中継では、ない)。神の一手のuはAIも見落とした手か、羽生マジックのfromは損に見えた手の手数。 @typedef {{ k: 'god', p?: number, u?: 1 } | { k: 'magic', p?: number, from: number }} RelayRare */
/** @typedef {{ usi: string, probability: number }} Prediction */

/** 決める前に、局面を読み直す量(対局中の悪手判定の、スマホの読みと同じ)。 */
export const RELAY_RARE_NODES = 100000;
/** 神の一手を、人が指しそうな手と並べて読む量(対局中の、スマホの読みと同じ)。 */
export const RELAY_GOD_NODES = 200000;
/** 神の一手の候補を、人が指しそうな手とまず軽く比べる量。得の小さい手(ほとんどの手)はここで外し、深い読み直しをしない。 */
export const RELAY_FIRST_NODES = 50000;
/** 軽く比べたときに残す、人が指しそうな手より良い勝率の下限(本当の条件の半分。読みのぶれの分)。 */
const FIRST_MIN_GAIN = 5;
const FIRST_HUMAN_MOVES = 5;
/** 名前を付けると決めた手を、もう一度確かめる量。解説は言い直せないので、ここでも条件に合った手だけに名前を付ける(数十局に1回)。 */
export const RELAY_SURE_NODES = 500000;
export const RELAY_GOD_SURE_NODES = 1000000;
/** 1局に神の一手と呼ぶ上限。解説が何度も言うと軽くなるので、棋譜解析(3手)より少ない。 */
export const RELAY_GOD_LIMIT = 2;
/** 棋士が自分の棋力の予測で選んだ手で、その確率がこれ以上なら、強い人もまず選ぶ手なので調べない。 */
const COMMON_PROBABILITY = 0.1;
/** ほかの手でも勝ちが決まっている局面では、神の一手を探さない。 */
const DECIDED_RATE = 99;
/** 候補を選ぶときの、いちばん良い手との勝率の差の上限(浅い読みのぶれの分)。 */
const NEAR_BEST = 10;
const LOOSE = Object.freeze({ ...MAGIC_LOOSE, late: false });

/**
 * 名前の付いた手を、中継の棋譜の1手にする。神の一手は、浅い読みで疑問手に見えていても、疑問手とは言わない(名前と食い違わせない)。
 * @template {{ mark: string, loss: number, best: string }} T
 * @param {T} entry @param {RelayRare | null | undefined} named @returns {T & { rare?: RelayRare }}
 */
export function withRare(entry, named) {
  if (!named) return entry;
  if (named.k !== 'god') return { ...entry, rare: named };
  return { ...entry, best: '', loss: 0, mark: ['slip', 'error', 'decisive'].includes(entry.mark) ? '' : entry.mark, rare: named };
}

const comparable = (score) => (score?.type === 'mate' ? (score.value > 0 ? 100000 - score.value : -100000 - score.value) : score?.value);

/**
 * 1局の見張り。1手ごとにnoteを呼ぶと、その手で名前が決まったときだけ返す(羽生マジックは、相手がつい間違えた手のところで返る)。
 * @param {{
 *   search: (request: { moves: string[], nodes: number, multiPv: number, searchMoves?: string[] }) => Promise<any>,
 *   predict: (request: { initialSfen?: string, moves: string[], rating: number, legalMoves: string[] }) => Promise<Prediction[] | null> | Prediction[] | null,
 *   initialSfen?: string, onWork?: (kind: 'predict' | 'read') => void,
 * }} options
 */
export function createRelayRare({ search, predict, initialSfen, onWork = () => {} }) {
  /** @type {Map<number, { loss: number, beforeRate: number, afterRate: number }>} 指した側から見た、その手の損と勝率 */
  const facts = new Map();
  const asks = new Map();
  /** 決まった深さで読み直した局面(「手数:読む量」 → 手番の側から見た最善)。同じ局面は1回だけ読む。 */
  const deep = new Map();
  /** 読み直して、羽生マジックの損の形でないと分かった自分の手。 */
  const rejected = new Set();
  let gods = 0;
  let magics = 0;

  /** ply手目を、強い人が選ぶ確率と、その局面で指しそうな手。 */
  function human(ply, moves, legalMoves) {
    if (!asks.has(ply)) {
      onWork('predict');
      asks.set(ply, Promise.resolve(predict({ ...(initialSfen ? { initialSfen } : {}), moves: moves.slice(0, ply - 1), rating: STRONG_HUMAN_RATING, legalMoves }))
        .then((top) => (top?.length ? { played: top.find(({ usi }) => usi === moves[ply - 1])?.probability ?? 0, top } : null), () => null));
    }
    return asks.get(ply);
  }
  async function read(request) {
    onWork('read');
    return ((await search(request))?.candidates ?? []).filter(({ score }) => score);
  }
  /** ply手目まで指した局面の最善を、決まった深さで読む(手番の側から見た値)。 */
  async function deepBest(ply, moves, nodes = RELAY_RARE_NODES) {
    const key = `${ply}:${nodes}`;
    if (!deep.has(key)) {
      const candidates = await read({ moves: moves.slice(0, ply), nodes, multiPv: 1 });
      deep.set(key, candidates.find(({ rank }) => rank === 1) ?? candidates[0] ?? null);
    }
    return deep.get(key);
  }

  /** その手の損と勝率を、前後の局面を同じ深さで読み直して出す。 */
  async function deepFacts(ply, moves, nodes) {
    const before = (await deepBest(ply - 1, moves, nodes))?.score;
    const after = (await deepBest(ply, moves, nodes))?.score;
    if (!before || !after) return null;
    return { loss: Math.max(0, comparable(before) + comparable(after)), beforeRate: winRate(before), afterRate: 100 - winRate(after) };
  }

  const holds = (own, ply, factsBy) => Boolean(magicShape(own, (at) => factsBy.get(at))?.slips.some((found) => found.ply === ply));

  /** ply手目で相手がつい間違えて、その前の手が羽生マジックになったか。 */
  async function findMagic(ply, moves, legalAt) {
    if (magics >= HABU_MAGIC_LIMIT) return null;
    for (let own = Math.max(ply - MAGIC_WINDOW, humanJudgeFrom(initialSfen)); own < ply; own += 1) {
      if ((ply - own) % 2 !== 1 || rejected.has(own) || !magicShape(own, (at) => facts.get(at), LOOSE)?.slips.some((slip) => slip.ply === ply)) continue;
      const mine = await human(own, moves, legalAt(own));
      if (!mine || mine.played >= MAGIC_PROBABILITY) {
        rejected.add(own);
        continue;
      }
      const slip = await human(ply, moves, legalAt(ply));
      if (!slip || slip.played < MAGIC_SLIP_PROBABILITY) return null;
      const ownFacts = await deepFacts(own, moves);
      if (!ownFacts || ownFacts.loss < MAGIC_MIN_LOSS || ownFacts.beforeRate - ownFacts.afterRate > MAGIC_MAX_DROP) {
        rejected.add(own);
        continue;
      }
      const slipFacts = await deepFacts(ply, moves);
      if (!slipFacts) return null;
      const exact = new Map(facts).set(own, ownFacts).set(ply, slipFacts);
      if (!holds(own, ply, exact)) continue;
      const sure = new Map(exact).set(own, await deepFacts(own, moves, RELAY_SURE_NODES)).set(ply, await deepFacts(ply, moves, RELAY_SURE_NODES));
      if (holds(own, ply, sure)) return { from: own, p: mine.played };
    }
    return null;
  }

  /** 人が指しそうな手とまず軽く比べて、はっきり良さそうか。 */
  async function promising(move, top, ply, moves) {
    const rivals = top.slice(0, FIRST_HUMAN_MOVES).filter(({ usi }) => usi !== move);
    const searchMoves = [move, ...rivals.map(({ usi }) => usi)];
    const rates = new Map((await read({ moves: moves.slice(0, ply - 1), nodes: RELAY_FIRST_NODES, multiPv: searchMoves.length, searchMoves })).map((found) => [found.move, winRate(found.score)]));
    const seen = rivals.filter(({ usi }) => rates.has(usi));
    const weight = seen.reduce((sum, { probability }) => sum + probability, 0);
    if (!rates.has(move) || !(weight > 0)) return false;
    return rates.get(move) - seen.reduce((sum, { usi, probability }) => sum + probability * rates.get(usi), 0) / weight >= FIRST_MIN_GAIN;
  }

  /** ply手目が、強い人がまず選ばない最善手か。 */
  async function findGod({ ply, moves, sfenBefore, legal, own, second, common }) {
    if (gods >= RELAY_GOD_LIMIT || common >= COMMON_PROBABILITY || ply < humanJudgeFrom(initialSfen)) return null;
    if (own.afterRate < GOD_HUMAN_MIN_RATE - NEAR_BEST || own.beforeRate - own.afterRate > NEAR_BEST || second >= DECIDED_RATE) return null;
    const move = moves[ply - 1];
    if (moveContext(sfenBefore, move, moves[ply - 2]).trivial) return null;
    const played = await human(ply, moves, legal);
    if (!played || played.played >= GOD_HUMAN_PROBABILITY) return null;
    if (!await promising(move, played.top, ply, moves)) return null;
    const judge = async (nodes, sideNodes) => {
      const before = await deepBest(ply - 1, moves, nodes);
      const after = (await deepBest(ply, moves, nodes))?.score;
      if (!before || !after) return null;
      return findGodMove({
        move, human: played, before: before.score, after: { type: after.type, value: -after.value }, best: before.move,
        readMoves: (searchMoves) => read({ moves: moves.slice(0, ply - 1), nodes: sideNodes, multiPv: searchMoves.length, searchMoves }),
      });
    };
    return await judge(RELAY_RARE_NODES, RELAY_GOD_NODES) ? judge(RELAY_SURE_NODES, RELAY_GOD_SURE_NODES) : null;
  }

  /**
   * ply手目(moves[ply - 1])を指した。bestとchosenは、指した棋士の読みの最善手と指した手の値(指した側から見た値)、secondは次善手の値。
   * commonは、その棋士の棋力の予測でその手を選ぶ確率(予測で指していなければ0)。plannedは定跡の手。
   * legalOfは、その手数の局面の合法手。
   * @param {{ ply: number, moves: string[], sfenBefore: string, best?: any, chosen?: any, second?: any, loss: number, common?: number, planned?: boolean, legalOf: (ply: number) => string[] }} input
   * @returns {Promise<RelayRare | null>}
   */
  async function note({ ply, moves, sfenBefore, best, chosen, second, loss, common = 0, planned = false, legalOf }) {
    if (!best || !chosen) return null;
    const own = { loss, beforeRate: winRate(best), afterRate: winRate(chosen) };
    facts.set(ply, own);
    const magic = await findMagic(ply, moves, legalOf);
    if (magic) {
      magics += 1;
      return { k: 'magic', from: magic.from, p: magic.p };
    }
    if (planned) return null;
    const god = await findGod({ ply, moves, sfenBefore, legal: legalOf(ply), own, second: second ? winRate(second) : 0, common });
    if (!god) return null;
    gods += 1;
    return { k: 'god', p: god.probability, ...(god.unseen ? { u: /** @type {1} */ (1) } : {}) };
  }

  /** 途中から指すとき、保存していた手の値と、もう付けた名前を控え直す。evalCpは指した側から見た、指したあとの値。 */
  function restore({ ply, loss, evalCp, rare = null }) {
    const score = (value) => ({ type: 'cp', value });
    facts.set(ply, { loss, beforeRate: winRate(score(evalCp + loss)), afterRate: winRate(score(evalCp)) });
    if (rare?.k === 'god') gods += 1;
    if (rare?.k === 'magic') magics += 1;
  }

  return { note, restore };
}
