// 五人抜きの5連戦(docs/design/gonin-nuki-design.mdの2・4・5・8章)。相手の順・始まりの局面・手札・もらう札・終わり・記録の読み書き。画面に依存しない。

import { GONIN_STARTS } from '../../../data/gonin-starts.mjs';
import { GONIN_RIVAL_WORDS, GONIN_TEXT, GONIN_TITLE } from '../../../data/gonin-lines.mjs';
import { createRng } from '../ryuo/ryuo-random.mjs';
import { MAX_CPU_LEVEL } from '../ryuo/ryuo-strength.mjs';
import { GONIN_BASE_HELP, applyCards, goninCard, helpOfCards, offerCards } from './gonin-cards.mjs';
import { GONIN_BOSS, GONIN_QUIRKS } from './gonin-quirks.mjs';

export const GONIN_KEY = 'yacobihime:shogi-match:gonin:v1';
export const GONIN_VERSION = 1;
/** 1回の相手の数。最後はいつも大将。 */
export const GONIN_SIZE = 5;
/** 1人目から大将までの、おすすめの強さとのLvの差(7章の自己対局で決めた)。 */
export const GONIN_OFFSETS = Object.freeze([-5, -3, -2, -1, 1]);
/** くせで弱くなる分・見えにくい分の足し引き(7章)。 @type {Readonly<Record<string, number>>} */
export const QUIRK_OFFSETS = Object.freeze({ check: 1, guard: 2, forward: 1 });
/** 続けて同じ局面を出さない数。 */
export const RECENT_STARTS = 10;
/** 破った相手の印の並び(くせの7人と大将)。 */
export const GONIN_RIVALS = Object.freeze([...GONIN_QUIRKS, GONIN_BOSS]);
/** 1人目から大将までの駒の絵(棋士の道の駅と同じ見せ方)。 */
export const GONIN_PIECES = Object.freeze(['pawn', 'knight', 'silver', 'gold', 'king']);

/** @typedef {{ wins: number, cleared: boolean, clean: boolean, best: boolean }} GoninResult bestは自己最多を更新したか */

const clone = (value) => JSON.parse(JSON.stringify(value));
const startById = (id) => GONIN_STARTS.find((start) => start.id === id) ?? null;
/** @param {string} quirk */
export const goninOpponentId = (quirk) => `gonin-${quirk}`;

/**
 * @returns {{ version: number, best: number, clears: number, runs: number, clean: number, beaten: Record<string, number>, recent: string[], run: any }}
 *   bestは最高の人数、clearsは全員を抜いた回数、runsは終わりまで指した回数、cleanは札を使わずに抜いた回数、beatenは破った相手と回数
 */
export function emptyGonin() {
  return { version: GONIN_VERSION, best: 0, clears: 0, runs: 0, clean: 0, beaten: {}, recent: [], run: null };
}

/** 相手のLv。くせが出るよう、0にはしない(Lv0は読まずに指すため)。 @param {number} no 何人目か(0から) @param {string} quirk @param {number} base おすすめの強さ */
export const goninLevel = (no, quirk, base) => Math.min(MAX_CPU_LEVEL, Math.max(1, Math.round(base + GONIN_OFFSETS[no] + (QUIRK_OFFSETS[quirk] ?? 0))));

/** @template T @param {{ next: () => number }} rng @param {readonly T[]} list @returns {T[]} */
function shuffled(rng, list) {
  const rest = [...list];
  return list.map(() => rest.splice(Math.min(rest.length - 1, Math.floor(rng.next() * rest.length)), 1)[0]);
}

/** 5つの始まりの局面。同じ対局から2つ取らず、最近の局面は避ける。 @param {{ next: () => number }} rng @param {readonly string[]} recent */
function pickStarts(rng, recent) {
  const games = new Set();
  const order = shuffled(rng, GONIN_STARTS);
  return [...order.filter(({ id }) => !recent.includes(id)), ...order.filter(({ id }) => recent.includes(id))]
    .filter(({ game }) => !games.has(game) && games.add(game)).slice(0, GONIN_SIZE).map(({ id }) => id);
}

/** いまの相手との1局。札はまだ使っていない形。 @param {any} run */
function pendingOf(run) {
  const no = run.wins;
  const quirk = run.order[no];
  const start = /** @type {{ sfen: string, game: string, ply: number }} */ (startById(run.starts[no]));
  const words = GONIN_RIVAL_WORDS[quirk];
  return {
    kind: 'game', no, opponentId: goninOpponentId(quirk), quirk, color: start.sfen.split(' ')[1] === 'w' ? 'white' : 'black', style: null, time: '',
    start: { sfen: start.sfen, base: start.sfen, color: start.sfen.split(' ')[1] === 'w' ? 'white' : 'black', label: GONIN_TITLE, from: GONIN_TEXT.from(start) },
    cards: [], locked: false, help: { ...GONIN_BASE_HELP }, sight: false,
    label: `${GONIN_TITLE}　${quirk === GONIN_BOSS ? GONIN_RIVAL_WORDS.boss.name : `${no + 1}人目`}`, eventText: GONIN_TITLE,
    stakes: { goal: words.habit, boss: quirk === GONIN_BOSS, final: false }, coachLine: words.tip,
  };
}

/** 次の相手へ。使った局面を、最近の局面に入れる。 @param {any} state 写し(書き換える) */
function advance(state) {
  const { run } = state;
  run.phase = 'play';
  run.offer = null;
  run.pending = pendingOf(run);
  const id = run.starts[run.wins];
  state.recent = [...state.recent.filter((item) => item !== id), id].slice(-RECENT_STARTS);
  return state;
}

/**
 * はじめる(1人目から)。途中の5連戦は消える。もとの保存は書き換えない。
 * @param {any} state
 * @param {{ seed?: number, base: number, coachLevel?: string }} options baseはおすすめの強さ(Lv)
 */
export function beginGonin(state, { seed = Date.now(), base, coachLevel = 'detailed' }) {
  const next = clone(state ?? emptyGonin());
  const rng = createRng(seed >>> 0);
  const order = [...shuffled(rng, GONIN_QUIRKS).slice(0, GONIN_SIZE - 1), GONIN_BOSS];
  const players = Object.fromEntries(order.map((quirk, no) => {
    const id = goninOpponentId(quirk);
    return [id, { id, name: GONIN_RIVAL_WORDS[quirk].name, dan: '', level: goninLevel(no, quirk, base), habit: GONIN_RIVAL_WORDS[quirk].habit, style: null, character: null }];
  }));
  next.run = {
    id: seed, order, starts: pickStarts(rng, next.recent), players, wins: 0, hand: [], used: [], double: false, offer: null, phase: 'play', pending: null, result: null,
    settings: { difficulty: base, coachLevel, hintLimit: GONIN_BASE_HELP.hints, undoLimit: GONIN_BASE_HELP.undos, byoyomi: 0 },
  };
  return advance(next);
}

/**
 * 手札から使う札を決める(手札の番号)。盤・閃き・待った・狙いが見えるかが、その場で変わる。札は、勝つか負けるまで手札に残る。
 * 相手がその駒を持っていない札は外す。千日手の指し直しでは変えられない(使った札はそのまま)。
 * @param {any} state @param {readonly number[]} indexes
 */
export function chooseCards(state, indexes) {
  if (state?.run?.phase !== 'play' || state.run.pending.locked) return state;
  const next = clone(state);
  const { pending, hand } = next.run;
  const wanted = [...new Set(indexes)].filter((index) => goninCard(hand[index]));
  const { failed } = applyCards(pending.start.base, wanted.map((index) => hand[index]));
  const cards = wanted.filter((_, at) => !failed.includes(at));
  const ids = cards.map((index) => hand[index]);
  Object.assign(pending, { cards, ...helpOfCards(ids) });
  pending.start.sfen = applyCards(pending.start.base, ids).sfen;
  return next;
}

/**
 * 1局の結果。勝てば札を選ぶ番、大将に勝つか負ければ終わり。もとの保存は書き換えない。
 * @param {any} state @param {'win' | 'loss'} outcome
 */
export function recordGonin(state, outcome) {
  const next = clone(state);
  const { run } = next;
  const { pending } = run;
  const cards = pending.cards.map((index) => run.hand[index]);
  if (cards.length) run.used.push({ no: pending.no, cards });
  run.hand = run.hand.filter((_, index) => !pending.cards.includes(index));
  run.pending = null;
  const before = next.best;
  if (outcome === 'win') {
    run.wins += 1;
    next.beaten[pending.quirk] = (next.beaten[pending.quirk] ?? 0) + 1;
    next.best = Math.max(next.best, run.wins);
    if (run.wins < GONIN_SIZE) {
      run.phase = 'card';
      run.offer = { cards: offerCards({ seed: run.id, wins: run.wins, double: run.double }), pick: run.double ? 2 : 1 };
      run.double = false;
      run.best ||= next.best > before;
      return next;
    }
  }
  const cleared = run.wins === GONIN_SIZE;
  const clean = cleared && !run.used.length;
  run.phase = 'done';
  run.result = { wins: run.wins, cleared, clean, best: Boolean(run.best || next.best > before) };
  next.runs += 1;
  if (cleared) next.clears += 1;
  if (clean) next.clean += 1;
  return next;
}

/** 札をもらって、次の相手へ。背水は、札をもらわずに次の勝ちを2枚にする。数が合わなければ変えない。 @param {any} state @param {readonly string[]} ids */
export function takeCards(state, ids) {
  const offer = state?.run?.phase === 'card' ? state.run.offer : null;
  if (!offer || new Set(ids).size !== offer.pick || !ids.every((id) => offer.cards.includes(id))) return state;
  const next = clone(state);
  next.run.double = ids.includes('stake');
  next.run.hand.push(...ids.filter((id) => id !== 'stake'));
  return advance(next);
}

/** 途中で強さを変える(大会の部品の決まり)。変えた段の分だけ、相手のLvを動かす。 @param {any} state @param {{ difficulty: number, world: any }} change */
export function retuneGonin(state, { difficulty, world }) {
  if (!state?.run) return state;
  const run = clone(state.run);
  const shift = difficulty - run.settings.difficulty;
  run.settings = { ...run.settings, difficulty, world };
  for (const player of Object.values(run.players)) player.level = Math.min(MAX_CPU_LEVEL, Math.max(1, player.level + shift));
  return { ...state, run };
}

/** 途中の5連戦(終わったもの・始めていないものはnull)。 @param {any} state */
export const activeGonin = (state) => (state?.run && state.run.phase !== 'done' ? state.run : null);

const cardList = (value) => Array.isArray(value) && value.every((id) => goninCard(id));
/** 読める5連戦か。壊れていれば捨てて、記録だけを残す。 @param {any} run */
function validRun(run) {
  if (!run || typeof run !== 'object' || !Array.isArray(run.order) || run.order.length !== GONIN_SIZE || !run.order.every((id) => GONIN_RIVALS.includes(id))) return false;
  if (!Array.isArray(run.starts) || run.starts.length !== GONIN_SIZE || !Number.isInteger(run.wins) || run.wins < 0 || run.wins > GONIN_SIZE) return false;
  if (!cardList(run.hand) || !Array.isArray(run.used) || !run.used.every((item) => item && Number.isInteger(item.no) && cardList(item.cards)) || !run.settings || !run.order.every((id) => run.players?.[goninOpponentId(id)])) return false;
  if (run.phase === 'done') return Number.isInteger(run.result?.wins);
  if (run.wins >= GONIN_SIZE) return false;
  // 局面の一覧を作り直して、途中の局面がなくなったときは、始め直してもらう。
  if (!run.starts.slice(run.wins).every(startById)) return false;
  if (run.phase === 'card') return cardList(run.offer?.cards) && run.offer.cards.length === 3 && [1, 2].includes(run.offer.pick);
  const { pending } = run;
  return run.phase === 'play' && pending?.no === run.wins && pending.opponentId === goninOpponentId(run.order[run.wins]) && typeof pending.start?.sfen === 'string'
    && typeof pending.start.base === 'string' && Array.isArray(pending.cards) && pending.cards.every((index) => run.hand[index]) && Number.isFinite(pending.help?.hints) && Number.isFinite(pending.help?.undos);
}

/** 保存を読む形にそろえる。読めなければ、はじめの形。 @param {any} data */
export function normalizeGonin(data) {
  const base = emptyGonin();
  if (!data || typeof data !== 'object' || data.version !== GONIN_VERSION) return base;
  const count = (value) => Math.max(0, Math.floor(Number(value) || 0));
  return {
    ...base, best: Math.min(GONIN_SIZE, count(data.best)), clears: count(data.clears), runs: count(data.runs), clean: count(data.clean),
    beaten: Object.fromEntries(GONIN_RIVALS.flatMap((id) => (count(data.beaten?.[id]) ? [[id, count(data.beaten[id])]] : []))),
    recent: Array.isArray(data.recent) ? data.recent.filter(startById).slice(-RECENT_STARTS) : [],
    run: validRun(data.run) ? data.run : null,
  };
}

/** @param {Storage | null | undefined} storage */
export function loadGonin(storage) {
  try {
    return normalizeGonin(JSON.parse(storage?.getItem(GONIN_KEY) ?? 'null'));
  } catch {
    return emptyGonin();
  }
}

/** @param {Storage | null | undefined} storage @param {any} state */
export function saveGonin(storage, state) {
  try {
    storage?.setItem(GONIN_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
