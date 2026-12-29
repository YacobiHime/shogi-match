/**
 * 対局中の神の一手と羽生マジック(docs/design/magic-move-design.mdの11章)。棋譜解析と同じ判定(god-move.mjs・habu-magic.mjs)を、
 * 対局中にもう読んである値だけで進める。画面とエンジンには依存しない。
 *
 * 控えるのは、悪手判定が読んだ局面の形勢の線(どの局面も同じ深さ)と、自分の手を強い人が選ぶ確率だけ。
 * 局面の値はどれもあなたから見た評価値で、手数plyは「ply手目を指したあとの局面」。
 */
import { Position } from 'tsshogi';
import { enumerateLegalMoves, STANDARD_SFEN } from '../../board/game-state';
import {
  GOD_HUMAN_MIN_RATE, GOD_HUMAN_PROBABILITY, STRONG_HUMAN_RATING, humanJudgeFrom, judgeGodMoveByHuman, winRate,
} from './god-move.mjs';
import { HABU_MAGIC_NAME, MAGIC_PROBABILITY, MAGIC_SLIP_PROBABILITY, MAGIC_WINDOW, magicShape } from './habu-magic.mjs';

/** @typedef {{ type: string, value: number }} RareScore */
/** @typedef {{ usi: string, probability: number }} Prediction */
/** 明かした羽生マジック。plyは自分の手、revealPlyは相手がつい間違えた手。 @typedef {{ ply: number, revealPly: number, probability: number }} Magic */
/** findsは、気づきにくい好手とほめた自分の手(found-move.mjs)。 @typedef {{ reads: Array<[number, RareScore]>, chances: Array<[number, number]>, magic: Magic | null, finds: number[] }} RareWatch */

/** 並べて読む、人が指しそうな手の数。 */
const HUMAN_MOVES = 5;
/** 指す前の最善との勝率の差がこれ以内なら、並べて読む値打ちがある(読みのぶれの分)。 */
const READ_MARGIN = 10;
/** 残す手数。羽生マジックが相手の間違いを待つ手数より、少し長く取る。 */
const KEEP_PLIES = MAGIC_WINDOW + 3;

/** @returns {RareWatch} */
export const emptyRareWatch = () => ({ reads: [], chances: [], magic: null, finds: [] });

const comparable = (score) => {
  if (score?.type === 'cp' && Number.isFinite(score.value)) return score.value;
  if (score?.type === 'mate' && Number.isFinite(score.value) && score.value) return score.value > 0 ? 100000 - score.value : -100000 - score.value;
  return undefined;
};

const put = (line, ply, value) => [...line.filter(([at]) => at < ply && at >= ply - KEEP_PLIES), [ply, value]];

/** 局面を読んだ値を控える。 @param {RareWatch} watch @param {number} ply @param {RareScore | null | undefined} score @returns {RareWatch} */
export const noteRareRead = (watch, ply, score) => (comparable(score) === undefined ? watch : { ...watch, reads: put(watch.reads, ply, score) });
/** 自分のply手目を、強い人が選ぶ確率を控える。 @param {RareWatch} watch @param {number} ply @param {number} chance @returns {RareWatch} */
export const noteRareChance = (watch, ply, chance) => ({ ...watch, chances: put(watch.chances, ply, chance) });

/**
 * ply手目の手の損と、指した側から見た勝率。前後の局面のどちらかを読んでいなければnull。
 * @param {RareWatch} watch @param {number} ply @param {boolean} mine 自分の手か
 */
function factsOf(watch, ply, mine) {
  const read = (at) => watch.reads.find(([ply]) => ply === at)?.[1];
  const before = read(ply - 1);
  const after = read(ply);
  if (!before || !after) return null;
  const sign = mine ? 1 : -1;
  const rate = (score) => (mine ? winRate(score) : 100 - winRate(score));
  return { loss: Math.max(0, sign * (comparable(before) - comparable(after))), beforeRate: rate(before), afterRate: rate(after) };
}

/**
 * 相手のrevealPly手目で形勢が良くなり、羽生マジックの形になった自分の手(早い順)。相手の間違いの自然さは、まだ見ていない。
 * @param {RareWatch} watch @param {number} revealPly @returns {{ ply: number, probability: number }[]}
 */
export function magicCandidates(watch, revealPly) {
  if (watch.magic) return [];
  return watch.chances
    .filter(([ply, chance]) => chance < MAGIC_PROBABILITY && ply < revealPly && (revealPly - ply) % 2 === 1)
    .filter(([ply]) => magicShape(ply, (at) => (at <= revealPly ? factsOf(watch, at, (at - ply) % 2 === 0) : null))?.slips.some((slip) => slip.ply === revealPly))
    .map(([ply, probability]) => ({ ply, probability }));
}

/** 相手がその間違いを自然に選ぶ手だったら、羽生マジックと決める。 @param {RareWatch} watch @param {number} revealPly @param {number | undefined} slipChance @returns {RareWatch} */
export function settleMagic(watch, revealPly, slipChance) {
  const [found] = slipChance >= MAGIC_SLIP_PROBABILITY ? magicCandidates(watch, revealPly) : [];
  return found ? { ...watch, magic: { ...found, revealPly } } : watch;
}

/** 待ったで戻した。戻した先より後に明かした羽生マジックは、なかったことにする。 @param {RareWatch} watch @param {number} plies @returns {RareWatch} */
export const trimRareWatch = (watch, plies) => ({
  reads: watch.reads.filter(([ply]) => ply <= plies),
  chances: watch.chances.filter(([ply]) => ply <= plies),
  magic: watch.magic && watch.magic.revealPly <= plies ? watch.magic : null,
  finds: watch.finds.filter((ply) => ply <= plies),
});

/** 保存した控えを戻す。控えのない前の版の対局・壊れた値は、まだ何もない対局として扱う。 @param {unknown} value @param {number} plies @returns {RareWatch} */
export function restoreRareWatch(value, plies) {
  const saved = value && typeof value === 'object' ? /** @type {Record<string, any>} */ (value) : {};
  const at = (ply) => Number.isInteger(ply) && ply >= 0 && ply <= plies;
  const lines = (line, valid) => (Array.isArray(line) ? line : []).filter((item) => Array.isArray(item) && at(item[0]) && valid(item[1])).slice(-KEEP_PLIES - 1);
  const { magic } = saved;
  return {
    reads: lines(saved.reads, (score) => comparable(score) !== undefined).map(([ply, { type, value: amount }]) => [ply, { type, value: amount }]),
    chances: lines(saved.chances, (chance) => chance >= 0 && chance <= 1).map(([ply, chance]) => [ply, chance]),
    magic: at(magic?.ply) && at(magic.revealPly) && magic.ply < magic.revealPly && magic.probability >= 0 && magic.probability <= 1
      ? { ply: magic.ply, revealPly: magic.revealPly, probability: magic.probability } : null,
    finds: (Array.isArray(saved.finds) ? saved.finds : []).filter(at),
  };
}

/**
 * 並べて読む値打ちがあるか(読む前のふるい)。ほとんどの手はここで終わるので、CPUの応手を待たせない。
 * decidedは、次善手でも勝ちが決まっている局面か。
 * @param {{ probability: number, before: RareScore, after: RareScore, decided?: boolean }} input
 */
export function worthGodRead({ probability, before, after, decided = false }) {
  return probability < GOD_HUMAN_PROBABILITY && !decided
    && winRate(after) >= GOD_HUMAN_MIN_RATE && winRate(before) - winRate(after) <= READ_MARGIN;
}

/**
 * 強い人がまず選ばない最善手か。必要なときだけ、人が指しそうな手と並べて読む(readMoves)。
 * @param {{
 *   move: string, human: { played: number, top: Prediction[] }, before: RareScore, after: RareScore, best?: string,
 *   shallow?: readonly { rank?: number, move: string, score?: RareScore }[], decided?: boolean,
 *   readMoves: (moves: string[]) => Promise<readonly { move: string, score?: RareScore }[]>,
 * }} input before・afterはあなたから見た、指す前と指したあとの値。bestは、指す前にエンジンが選んだ手
 */
export async function findGodMove({ move, human, before, after, best = '', shallow = [], decided = false, readMoves }) {
  if (!worthGodRead({ probability: human.played, before, after, decided })) return null;
  const top = human.top.slice(0, HUMAN_MOVES);
  const candidates = await readMoves([...new Set([move, ...top.map(({ usi }) => usi), best])].filter(Boolean));
  return judgeGodMoveByHuman({
    move, probability: human.played, ownRate: winRate(after), human: top, candidates,
    engineBest: best ? { move: best, score: before } : undefined,
    firstLook: shallow.find(({ rank }) => rank === 1),
  });
}

/**
 * ply手目(指し終わった手)を、強い人(ratingを渡せばその棋力の人)が選ぶ確率と、その局面で指しそうな手。定跡の手数・予測できないときはnull。
 * @param {{
 *   ply: number, moves: readonly string[], initialSfen?: string, rating?: number,
 *   predict: (request: { initialSfen?: string, moves: string[], rating: number, legalMoves: string[] }) => Promise<Prediction[] | null>,
 * }} input
 */
export async function strongHumanChance({ ply, moves, initialSfen = STANDARD_SFEN, rating = STRONG_HUMAN_RATING, predict }) {
  const played = moves[ply - 1];
  if (!played || ply < humanJudgeFrom(initialSfen)) return null;
  const position = Position.newBySFEN(initialSfen);
  const earlier = moves.slice(0, ply - 1);
  for (const usi of earlier) {
    const move = position?.createMoveByUSI(usi);
    if (!position || !move || !position.doMove(move)) return null;
  }
  if (!position) return null;
  const predictions = await predict({ initialSfen, moves: earlier, rating, legalMoves: enumerateLegalMoves(position).map(({ usi }) => usi) });
  if (!predictions?.length) return null;
  return { played: predictions.find(({ usi }) => usi === played)?.probability ?? 0, top: predictions };
}

/** 羽生マジックを明かす一言。labelは「☗9八角」。 @param {string} label */
export const magicReveal = (label) => ({
  key: 'praise-magic',
  // 小さいスマホの吹き出しは2行(約32字)しか見えないので、名前と起きたことだけを言う。珍しさは棋譜解析で言う。
  text: `${label}は${HABU_MAGIC_NAME}！ 損な手なのに、形勢が良くなったよ！`,
});
