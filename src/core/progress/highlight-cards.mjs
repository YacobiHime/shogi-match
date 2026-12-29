/**
 * 名場面の札(docs/design/highlight-card-design.md)。神の一手・羽生マジック・逆転・長い詰み・大一番を決めた一手・珍しい出来事の局面を、
 * 終局のときに自動で残す。どの手を札にするかの決まり・保存・いっぱいのときの入れ替え・再生の範囲をまとめる。
 *
 * 判定は、対局中のほめ言葉・寄せの記録・珍しい出来事・大会の節目がしたものを受け取るだけ(新しい読みはしない)。
 * 棋譜は札が自分で持つ(中継用の30局・終盤戦用の10局は、新しい対局に押し出されて消えるため)。画面に依存しない。
 */

import { appendUsiMove, createGameRecord, STANDARD_SFEN } from '../../board/game-state';
import { formatHintPrincipalVariation } from '../coach/match-assists.mjs';
import { rareFeat } from '../effects/rare-feats.mjs';
import { pairSeat } from '../events/pair/pair-seats.mjs';
import { loadMateRecords, mateLabel, mateTier } from '../match/mate-finish.mjs';
import { READ_OUT_CARD_PLIES } from '../match/read-out.mjs';
import { gameNameById } from '../match/game-name.mjs';
import { loadMyGames } from '../relay/my-games.mjs';
import { HABU_MAGIC_NAME } from '../coach/habu-magic.mjs';
import { HIGHLIGHT_KIND_LABELS, HIGHLIGHT_TEXT } from '../../data/highlight-text.mjs';

export const HIGHLIGHTS_KEY = 'yacobihime:shogi-match:highlights:v1';
/** 残す札の数。 */
export const HIGHLIGHT_LIMIT = 40;
/** 留められる札の数。全部を留めて、新しい場面が入らなくならないように。 */
export const HIGHLIGHT_PIN_LIMIT = 20;
/** 空きがこれより少なくなったら、入れ替わることを先に知らせる。 */
export const HIGHLIGHT_WARN_LEFT = 5;

/**
 * 場面の理由。題と「何が良かったか」は、ここから作る(文を保存しない)。
 * @typedef {{ kind: 'god' | 'hard', how: 'sacrifice' | 'ugly' | 'deep' } | { kind: 'magic', reveal: number } | { kind: 'reversal' } | { kind: 'mate', plies: number, readOut?: boolean }
 *   | { kind: 'survive', checks: number } | { kind: 'feat', id: string } | { kind: 'crown', title: string, sub: string, max: boolean }} HighlightReason
 */
/**
 * 札の対局。sfenは、はじめの局面(平手なら空)。movesは空白で区切ったUSI。partnerは、ペア将棋の相棒のid。nameは1局の名前のid(match/game-name.mjs。前の版の札は空)。
 * @typedef {{
 *   id: string, at: number, opponent: string, event: string, eventText: string, level: number | null,
 *   color: 'black' | 'white', sfen: string, moves: string, partner: string, name: string,
 * }} HighlightGame
 */
/**
 * 札。plyは場面の手(1から)。fromは、詰ませて勝ったときの寄せの最初の手(なければ0)。
 * @typedef {{ id: string, game: string, at: number, ply: number, from: number, reasons: HighlightReason[], pinned: boolean }} HighlightCard
 */
/** @typedef {{ games: Record<string, HighlightGame>, cards: HighlightCard[], cover: string, seenAt: number }} HighlightState */
/** 対局中に控えた、途中の一手。 @typedef {{ kind: 'god' | 'hard' | 'magic' | 'reversal', ply: number, how?: string, reveal?: number }} HighlightNote */

/** @returns {HighlightState} */
export const emptyHighlights = () => ({ games: {}, cards: [], cover: '', seenAt: 0 });

/** はじめに指す側。 @param {string} sfen @returns {'black' | 'white'} */
const firstMover = (sfen) => (String(sfen || STANDARD_SFEN).split(/\s+/)[1] === 'w' ? 'white' : 'black');
const other = (color) => (color === 'black' ? 'white' : 'black');
/** ply手目を指す側。 @param {{ sfen: string }} game @param {number} ply */
const moverAt = (game, ply) => (ply % 2 === 1 ? firstMover(game.sfen) : other(firstMover(game.sfen)));
/** 札の対局の手順。 @param {{ moves: string }} game */
export const highlightMoves = (game) => String(game.moves).split(' ');

// ---- どの手を札にするか(設計の2章)

/** 理由の重さ。1枚の題と、いっぱいのときの入れ替えに使う。 @param {HighlightReason} reason */
export function reasonWeight(reason) {
  if (reason.kind === 'crown') return reason.max ? 5 : 4;
  if (reason.kind === 'feat') return { 3: 5, 2: 3 }[rareFeat(reason.id)?.stars ?? 1] ?? 1;
  // 読み切りの合図をしてからの詰みは、同じ長さの詰みより少し重い。
  if (reason.kind === 'mate') return (mateTier(reason.plies) === 'legend' ? 4 : 3) + (reason.readOut ? 1 : 0);
  if (reason.kind === 'survive' || reason.kind === 'hard') return 2;
  return reason.kind === 'god' || reason.kind === 'magic' ? 4 : 3;
}
/** 札の重さ。いちばん重い理由で決める。 @param {{ reasons: HighlightReason[] }} card */
export const cardWeight = (card) => Math.max(...card.reasons.map(reasonWeight));

/** 重い理由を先に(題は先頭の理由から作る)。 @param {HighlightReason[]} reasons */
const byWeight = (reasons) => [...reasons].sort((a, b) => reasonWeight(b) - reasonWeight(a));

/**
 * 終局した1局から、札を作る(多くて2枚。途中の一手から1枚と、決めた一手から1枚)。
 * - 神の一手・見つけにくい最善手・羽生マジックは、負けた対局でも残す。ほかは勝った対局だけ。
 * - ペア将棋(partnerあり)は、自分が指した手だけ。逆転・詰み・珍しい出来事は半分が相棒の手なので残さない。
 * @param {{
 *   game: HighlightGame, won: boolean, notes?: readonly HighlightNote[],
 *   mate?: { plies: number, from: number } | null, readOut?: { plies: number, from: number } | null,
 *   siege?: { answer: number, checks: number } | null,
 *   feats?: readonly { id: string, stars: number, fresh?: boolean }[],
 *   milestone?: { title: string, sub?: string, weight: string } | null, crowned?: boolean,
 * }} input
 * @returns {HighlightCard[]}
 */
export function highlightCardsOf({ game, won, notes = [], mate = null, readOut = null, siege = null, feats = [], milestone = null, crowned = false }) {
  const last = highlightMoves(game).length;
  const pair = Boolean(game.partner);
  const mine = (ply) => moverAt(game, ply) === game.color && (!pair || pairSeat(ply - 1, game.color) === 'user');
  const middle = new Map();
  for (const note of notes) {
    if (!Number.isInteger(note?.ply) || note.ply < 1 || note.ply > last || !mine(note.ply)) continue;
    if (note.kind === 'reversal' && (!won || pair)) continue;
    const reason = note.kind === 'reversal' ? { kind: note.kind }
      : note.kind === 'magic' ? { kind: note.kind, reveal: note.reveal ?? note.ply + 1 } : { kind: note.kind, how: howOf(note.how) };
    const reasons = middle.get(note.ply) ?? [];
    if (!reasons.some(({ kind }) => kind === reason.kind)) middle.set(note.ply, [...reasons, reason]);
  }
  // 続いた王手を受けきった手(match/game-climax.mjsのlongestSiege)。
  if (siege && won && !pair && mine(siege.answer)) middle.set(siege.answer, [...middle.get(siege.answer) ?? [], { kind: 'survive', checks: siege.checks }]);
  /** @type {HighlightReason[]} */
  const finish = [];
  if (won) {
    const decided = crowned || milestone?.weight === 'max' || milestone?.weight === 'big';
    if (decided && (!pair || mine(last))) {
      finish.push({ kind: 'crown', title: milestoneTitle(milestone?.title) || HIGHLIGHT_TEXT.crownTitle, sub: milestone?.sub ?? '', max: crowned || milestone?.weight === 'max' });
    }
    if (!pair) {
      const long = mate && ['long', 'legend'].includes(mateTier(mate.plies)) ? mate : null;
      const called = readOut && readOut.plies >= READ_OUT_CARD_PLIES ? readOut : null;
      if (long || called) finish.push({ kind: 'mate', plies: (long ?? called).plies, ...(called ? { readOut: true } : {}) });
      for (const feat of feats) {
        // 千日手は見返す一手がない。「長い寄せ」は、長い詰みと同じこと。★1は、よく起きるので初めてのときだけ。
        if (feat.id === 'sennichite' || (long && feat.id === 'long-mate') || !rareFeat(feat.id)) continue;
        if (feat.stars >= 2 || feat.fresh) finish.push({ kind: 'feat', id: feat.id });
      }
    }
  }
  const make = (ply, reasons) => ({
    id: `${game.id}-${ply}`, game: game.id, at: game.at, ply, from: won && mate && ply === last ? mate.from : 0, reasons: byWeight(reasons), pinned: false,
  });
  const cards = [];
  if (finish.length) {
    finish.push(...(middle.get(last) ?? []));
    middle.delete(last);
  }
  const best = [...middle].map(([ply, reasons]) => make(ply, reasons)).sort((a, b) => cardWeight(b) - cardWeight(a) || b.reasons.length - a.reasons.length || b.ply - a.ply)[0];
  if (best) cards.push(best);
  if (finish.length) cards.push(make(last, finish));
  return cards;
}

/** 神の一手と見つけにくい最善手の、見つけにくさの理由。 @param {unknown} how @returns {'sacrifice' | 'ugly' | 'deep'} */
const howOf = (how) => (how === 'sacrifice' || how === 'ugly' ? how : 'deep');

/** 節目の題を、札の題にする。「竜王になった！」→「竜王になった」。 */
const milestoneTitle = (title) => String(title ?? '').split(/[！!]/)[0].trim();

// ---- 札の束(設計の3章)

/** 札のない対局を外す。 @param {HighlightState} state @returns {HighlightState} */
function tidy(state) {
  const used = new Set(state.cards.map(({ game }) => game));
  const games = Object.fromEntries(Object.entries(state.games).filter(([id]) => used.has(id)));
  return { ...state, games, cover: state.cards.some(({ id }) => id === state.cover) ? state.cover : '' };
}

/**
 * 1局の札を足す。いっぱいなら、軽い札の古いものから外す。表紙・留めた札・いま足した札は外さない。
 * @param {HighlightState} state @param {HighlightGame} game @param {readonly HighlightCard[]} cards
 * @returns {HighlightState}
 */
export function addHighlights(state, game, cards) {
  if (!cards.length) return state;
  const fresh = new Set(cards.map(({ id }) => id));
  let list = [...cards, ...state.cards.filter(({ id }) => !fresh.has(id))].sort((a, b) => b.at - a.at || b.ply - a.ply);
  while (list.length > HIGHLIGHT_LIMIT) {
    const open = list.filter((card) => !card.pinned && card.id !== state.cover && !fresh.has(card.id));
    if (!open.length) break;
    const drop = open.reduce((a, b) => (cardWeight(b) < cardWeight(a) || (cardWeight(b) === cardWeight(a) && b.at < a.at) ? b : a));
    list = list.filter((card) => card !== drop);
  }
  return tidy({ ...state, games: { ...state.games, [game.id]: game }, cards: list });
}

/** 留める・外す。留められる数を越えるときは、変えずに返す。 @param {HighlightState} state @param {string} id @param {boolean} on @returns {HighlightState} */
export function pinHighlight(state, id, on) {
  if (on && state.cards.filter(({ pinned }) => pinned).length >= HIGHLIGHT_PIN_LIMIT) return state;
  return { ...state, cards: state.cards.map((card) => (card.id === id ? { ...card, pinned: on } : card)) };
}
/** 表紙にする(空なら外す)。 @param {HighlightState} state @param {string} id @returns {HighlightState} */
export const coverHighlight = (state, id) => tidy({ ...state, cover: id });
/** 消す。 @param {HighlightState} state @param {string} id @returns {HighlightState} */
export const removeHighlight = (state, id) => tidy({ ...state, cards: state.cards.filter((card) => card.id !== id) });
/** まだ見ていない札か。 @param {HighlightState} state @param {HighlightCard} card */
export const isFreshHighlight = (state, card) => card.at > state.seenAt;

// ---- 見せ方(設計の4章)

/** 理由の題と「何が良かったか」。shortは、ホームの一言に入れる短い名前。 @param {HighlightReason} reason */
export function reasonView(reason) {
  const label = HIGHLIGHT_KIND_LABELS[reason.kind];
  if (reason.kind === 'crown') return { kind: reason.kind, label, title: reason.title, good: reason.sub || HIGHLIGHT_TEXT.crownGood, short: '大一番' };
  if (reason.kind === 'feat') {
    const feat = rareFeat(reason.id);
    return { kind: reason.kind, label, title: feat?.label ?? '', good: feat?.note ?? '', short: feat?.label ?? '' };
  }
  if (reason.kind === 'mate' && reason.readOut) {
    return { kind: reason.kind, label: HIGHLIGHT_TEXT.readOutLabel, title: `${mateLabel(reason.plies)}を${HIGHLIGHT_TEXT.readOutLabel}`, good: HIGHLIGHT_TEXT.readOutGood, short: mateLabel(reason.plies) };
  }
  if (reason.kind === 'mate') return { kind: reason.kind, label, title: mateLabel(reason.plies), good: HIGHLIGHT_TEXT.mateGood(reason.plies), short: mateLabel(reason.plies) };
  if (reason.kind === 'survive') return { kind: reason.kind, label, title: HIGHLIGHT_TEXT.surviveTitle, good: HIGHLIGHT_TEXT.surviveGood(reason.checks), short: HIGHLIGHT_TEXT.surviveTitle };
  if (reason.kind === 'god' || reason.kind === 'hard') return { kind: reason.kind, label, title: label, good: HIGHLIGHT_TEXT.godGood[reason.how] ?? HIGHLIGHT_TEXT.godGood.deep, short: label };
  if (reason.kind === 'magic') return { kind: reason.kind, label, title: HABU_MAGIC_NAME, good: HIGHLIGHT_TEXT.magicGood(reason.reveal), short: HABU_MAGIC_NAME };
  return { kind: reason.kind, label, title: HIGHLIGHT_TEXT.reversalTitle, good: HIGHLIGHT_TEXT.reversalGood, short: HIGHLIGHT_TEXT.reversalTitle };
}

/** 「2026/12/23」。 */
function dateText(at) {
  const date = new Date(at);
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

/**
 * 札の表示の中身。matchは「第7期 竜王戦 七番勝負 第4局」(自由対局は空)、vsは「竹内誠」。
 * @param {HighlightState} state @param {HighlightCard} card
 */
export function highlightView(state, card) {
  const game = state.games[card.game];
  const reasons = card.reasons.map(reasonView);
  return {
    id: card.id, card, game, ply: card.ply, reasons, kind: reasons[0].kind, title: reasons[0].title, good: reasons[0].good, short: reasons[0].short,
    others: reasons.slice(1), name: gameNameById(game.name)?.name ?? '', vs: game.opponent, match: game.eventText, date: dateText(game.at), flip: game.color === 'white',
    pinned: card.pinned, cover: state.cover === card.id, fresh: isFreshHighlight(state, card),
  };
}
/** 並べる順。表紙が先頭、ほかは新しい順。 @param {HighlightState} state */
export const highlightViews = (state) => [...state.cards]
  .sort((a, b) => Number(b.id === state.cover) - Number(a.id === state.cover) || b.at - a.at || b.ply - a.ply)
  .map((card) => highlightView(state, card));
/** 表紙の札の表示。なければnull。 @param {HighlightState} state */
export function coverView(state) {
  const card = state.cards.find(({ id }) => id === state.cover);
  return card ? highlightView(state, card) : null;
}

/** 途中の一手の、再生の範囲(手前と、そのあと)。 */
const BEFORE_PLIES = 4;
const AFTER_PLIES = 6;
/**
 * 再生の範囲(startはその手まで指した局面)。途中の一手は少し前から少しあとまで、決めた一手は寄せの始め(短い寄せ・投了なら少し前)から終局まで。
 * @param {HighlightGame} game @param {HighlightCard} card
 */
export function replayRange(game, card) {
  const last = highlightMoves(game).length;
  // 羽生マジックは、形勢が良くなった手まで見せる。
  const reveal = Math.max(0, ...card.reasons.map((reason) => (reason.kind === 'magic' ? reason.reveal : 0)));
  if (card.ply < last) return { start: Math.max(0, card.ply - 1 - BEFORE_PLIES), end: Math.min(last, Math.max(card.ply + AFTER_PLIES, reveal + 1)) };
  return { start: Math.max(0, Math.min(card.from ? card.from - 1 : last, last - AFTER_PLIES)), end: last };
}

/** この手数より短い寄せからは始めない(すぐ終わってしまうので、少し前から)。 */
const PLAY_MATE_FROM = 5;
/**
 * 「○手目から指す」の局面(指し終えた手数)。かならず自分の番で、詰んだ局面からは始まらない。
 * 途中の一手はその手を指す直前、詰みは寄せの始め、短い寄せと投了は少し前から。
 * @param {HighlightGame} game @param {HighlightCard} card
 */
export function playFrom(game, card) {
  const last = highlightMoves(game).length;
  const mate = card.from && last - card.from + 1 >= PLAY_MATE_FROM;
  let ply = Math.max(0, card.ply < last ? card.ply - 1 : mate ? card.from - 1 : last - 1 - BEFORE_PLIES);
  while (ply > 0 && moverAt(game, ply + 1) !== game.color) ply -= 1;
  if (moverAt(game, ply + 1) !== game.color) ply += 1;
  return ply;
}

/**
 * 局面のコマ。startからendまで、その手まで指した局面(sfen)・最後の手(usi)・手の言葉(「▲7六歩」)。読めない手があれば、そこで止める。
 * @param {HighlightGame} game @param {number} start @param {number} end
 * @returns {{ ply: number, sfen: string, move: string, text: string }[]}
 */
export function highlightFrames(game, start, end) {
  const initial = game.sfen || STANDARD_SFEN;
  const moves = highlightMoves(game).slice(0, end);
  const texts = formatHintPrincipalVariation(moves, initial, Math.max(1, moves.length)).split(' → ');
  const record = createGameRecord(initial);
  const frames = start <= 0 ? [{ ply: 0, sfen: record.position.sfen, move: '', text: '' }] : [];
  for (const [index, usi] of moves.entries()) {
    if (!appendUsiMove(record, usi)) break;
    const ply = index + 1;
    if (ply >= start) frames.push({ ply, sfen: record.position.sfen, move: usi, text: `${moverAt(game, ply) === 'black' ? '▲' : '△'}${texts[index] ?? ''}` });
  }
  return frames;
}
/** その手まで指した局面。読めなければnull。 @param {HighlightGame} game @param {number} ply */
export const highlightFrame = (game, ply) => highlightFrames(game, ply, ply).at(-1) ?? null;

// ---- 保存

const text = (value, max = 80) => (typeof value === 'string' ? value.slice(0, max) : '');

/** @returns {HighlightGame | null} */
function readGame(id, raw) {
  if (!raw || typeof raw !== 'object' || !Number.isFinite(raw.at) || !['black', 'white'].includes(raw.color)) return null;
  if (typeof raw.moves !== 'string' || !/^\S{4,5}( \S{4,5})*$/.test(raw.moves)) return null;
  return {
    id, at: raw.at, opponent: text(raw.opponent), event: text(raw.event), eventText: text(raw.eventText), level: Number.isFinite(raw.level) ? raw.level : null,
    color: raw.color, sfen: text(raw.sfen, 200), moves: raw.moves, partner: text(raw.partner), name: gameNameById(raw.name)?.id ?? '',
  };
}
/** @returns {HighlightReason | null} */
function readReason(raw) {
  if (raw?.kind === 'god' || raw?.kind === 'hard') return { kind: raw.kind, how: howOf(raw.how) };
  if (raw?.kind === 'magic' && Number.isInteger(raw.reveal) && raw.reveal > 0) return { kind: 'magic', reveal: raw.reveal };
  if (raw?.kind === 'reversal') return { kind: 'reversal' };
  if (raw?.kind === 'survive' && Number.isInteger(raw.checks) && raw.checks > 0) return { kind: 'survive', checks: raw.checks };
  if (raw?.kind === 'mate' && Number.isInteger(raw.plies) && raw.plies > 0) return { kind: 'mate', plies: raw.plies, ...(raw.readOut === true ? { readOut: true } : {}) };
  if (raw?.kind === 'feat' && rareFeat(raw.id)) return { kind: 'feat', id: raw.id };
  if (raw?.kind === 'crown' && text(raw.title)) return { kind: 'crown', title: text(raw.title), sub: text(raw.sub), max: raw.max === true };
  return null;
}

/** 保存した札。読めなければ空。壊れた札と対局は捨てる。 @param {Pick<Storage, 'getItem'> | null | undefined} storage @returns {HighlightState} */
export function loadHighlights(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(HIGHLIGHTS_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cards)) return emptyHighlights();
    /** @type {Record<string, HighlightGame>} */
    const games = {};
    for (const [id, value] of Object.entries(raw.games ?? {})) {
      const game = readGame(id, value);
      if (game) games[id] = game;
    }
    const seen = new Set();
    const cards = raw.cards.flatMap((card) => {
      const game = games[card?.game];
      if (!game || typeof card.id !== 'string' || seen.has(card.id) || !Number.isInteger(card.ply)) return [];
      const last = highlightMoves(game).length;
      const reasons = Array.isArray(card.reasons) ? card.reasons.map(readReason).filter(Boolean) : [];
      if (card.ply < 1 || card.ply > last || !reasons.length) return [];
      seen.add(card.id);
      const from = Number.isInteger(card.from) && card.from >= 1 && card.from <= last ? card.from : 0;
      return [{ id: card.id, game: card.game, at: game.at, ply: card.ply, from, reasons: byWeight(reasons), pinned: card.pinned === true }];
    }).slice(0, HIGHLIGHT_LIMIT);
    return tidy({ games, cards, cover: text(raw.cover), seenAt: Number.isFinite(raw.seenAt) ? raw.seenAt : 0 });
  } catch {
    return emptyHighlights();
  }
}

/** 保存する。できなければ偽(遊びは止めない)。 @param {Pick<Storage, 'setItem'> | null | undefined} storage @param {HighlightState} state */
export function saveHighlights(storage, state) {
  try {
    storage?.setItem(HIGHLIGHTS_KEY, JSON.stringify(state));
    return Boolean(storage);
  } catch {
    return false;
  }
}

/** 寄せの記録と自分の対局の棋譜は、続けて保存する。同じ対局とみなす時刻の差。 */
const SAME_GAME_MS = 5000;
/**
 * まだ一度も札を残していない人に、いままでの対局の長い詰みを札にする(設計の3章「いままでの対局から」)。
 * 寄せの記録と自分の対局の棋譜の、両方に残っているものだけ。なければ空のまま(保存しない)。
 * exceptは、いま終局した対局の手順(寄せの記録と棋譜には先に入っているので、同じ札を2枚作らない)。
 * @param {Pick<Storage, 'getItem' | 'setItem'> | null | undefined} storage
 * @param {{ except?: readonly string[] }} [options]
 * @returns {HighlightState}
 */
export function openHighlights(storage, { except = [] } = {}) {
  const state = loadHighlights(storage);
  let started = true;
  try {
    started = !storage || storage.getItem(HIGHLIGHTS_KEY) !== null;
  } catch {
    // 読めない環境では、空のまま始める。
  }
  if (started) return state;
  const { best, recent } = loadMateRecords(storage);
  const mates = [best, ...recent].filter((item) => item && ['long', 'legend'].includes(mateTier(item.plies)));
  let next = state;
  for (const own of loadMyGames(storage).filter(({ winner, userColor }) => winner === userColor)) {
    const mate = own.mate && mates.some((item) => item.plies === own.mate.plies && Math.abs(item.at - own.at) < SAME_GAME_MS) ? own.mate : null;
    if (!mate || own.moves.join(' ') === except.join(' ')) continue;
    const game = highlightGame({
      at: own.at, opponent: own.opponent?.name, event: own.event, eventText: [own.eventText, own.label].filter(Boolean).join(' '), level: own.opponent?.level,
      color: own.userColor, moves: own.moves,
    });
    next = addHighlights(next, game, highlightCardsOf({ game, won: true, mate }));
  }
  if (next !== state) saveHighlights(storage, next);
  return next;
}

/**
 * 札の対局を作る。
 * @param {{
 *   at: number, opponent?: string, event?: string, eventText?: string, level?: number | null, color: 'black' | 'white',
 *   sfen?: string, moves: readonly string[], partner?: string, name?: string,
 * }} input
 * @returns {HighlightGame}
 */
export function highlightGame({ at, opponent = '', event = '', eventText = '', level = null, color, sfen = '', moves, partner = '', name = '' }) {
  return {
    id: String(at), at, opponent: opponent ?? '', event, eventText, level: level ?? null, color, sfen: sfen === STANDARD_SFEN ? '' : sfen, moves: moves.join(' '), partner, name,
  };
}
