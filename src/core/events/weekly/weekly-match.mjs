// 今週のお祭りの対局と判子(docs/design/weekly-festival-design.md)。画面に依存しない。
// 週と決まりは日付から決まる(weekly-rules.mjs)。ここで持つのは、今週の3人・いまの1局・決まりごとの判子。

import { createRng, pick } from '../ryuo/ryuo-random.mjs';
import { pickGameStyle, styleEntry } from '../ryuo/ryuo-repertoire.mjs';
import { MAX_CPU_LEVEL } from '../ryuo/ryuo-strength.mjs';
import { seasonPlayerOf } from '../ryuo/ryuo.mjs';
import { WEEKLY_WORDS } from '../../../data/weekly-lines.mjs';
import { isDay } from '../today/today-schedule.mjs';
import { WEEKLY_RULES, WEEKLY_SLOTS, weekOf, weeklyLevel, weeklyRule, weeklySlot } from './weekly-rules.mjs';

export const WEEKLY_KEY = 'yacobihime:shogi-match:weekly:v1';
export const WEEKLY_VERSION = 1;
export const DEFAULT_WEEKLY_SETTINGS = Object.freeze({ coachLevel: 'detailed', hintLimit: 3, undoLimit: 3 });
/** 判子の色。0はまだ、1は朱、2は金(手ごわい相手に勝った)。 */
export const RED_STAMP = 1;
export const GOLD_STAMP = 2;

/** @typedef {import('./weekly-rules.mjs').WeeklySlot} WeeklySlot */
/** @typedef {{ games: number, wins: number, stamp: number }} WeeklyRecord */
/** 始まりの局面。labelは棋譜に書く手合い、introは始めの一言の材料。 @typedef {{ sfen: string, color: 'black' | 'white', label: string, intro: string }} WeeklyStart */

const clone = (value) => JSON.parse(JSON.stringify(value));
const flip = (color) => (color === 'black' ? 'white' : 'black');

/**
 * seenは、おしらせの札を出し終えた(シートを開いた)週の番号。
 * @returns {{ version: number, settings: { coachLevel: string, hintLimit: number, undoLimit: number }, week: any, run: any, records: Record<string, WeeklyRecord>, seen: number | null, lastColor: string }}
 */
export function emptyWeekly() {
  return { version: WEEKLY_VERSION, settings: { ...DEFAULT_WEEKLY_SETTINGS }, week: null, run: null, records: {}, seen: null, lastColor: '' };
}

/** 今週の3人。物語の人物は出さない。 @param {any} roster @param {import('./weekly-rules.mjs').WeeklyRule} rule @param {number} no */
function pickRivals(roster, rule, no) {
  const rng = createRng((no * 7919 + 20261221) >>> 0);
  /** @type {any[]} */
  const all = Object.values(roster.players).filter((member) => !member.story && member.kind === 'pro').sort((a, b) => (a.id < b.id ? -1 : 1));
  const used = new Set();
  return Object.fromEntries(WEEKLY_SLOTS.map((slot) => {
    const free = all.filter((member) => !used.has(member.id));
    const near = free.filter((member) => slot.groups.includes(member.group));
    const fit = near.filter((member) => !rule.party || member.repertoire?.party !== rule.party);
    const { id } = pick(rng, fit.length ? fit : near.length ? near : free);
    used.add(id);
    return [slot.id, id];
  }));
}

/**
 * 保存を、その日の週にそろえる。週が変わっていれば3人を選び直す。同じ週なら同じものを返す。指している対局(run)には触れない。
 * @param {any} state @param {{ today: string, roster: any }} options
 */
export function syncWeek(state, { today, roster }) {
  const base = state ?? emptyWeekly();
  const { no, rule, from } = weekOf(today);
  const known = base.week?.no === no && base.week.rule === rule.id && WEEKLY_SLOTS.every(({ id }) => roster.players[base.week.rivals?.[id]]);
  return known ? base : { ...base, week: { no, from, rule: rule.id, rivals: pickRivals(roster, rule, no), beaten: [] } };
}

/** 週の決まりの戦法。なければ、その棋士の得意戦法から選ぶ。 @param {import('./weekly-rules.mjs').WeeklyRule} rule @param {WeeklySlot} slot */
export function ruleStyle(rule, slot) {
  if (!rule.styles) return null;
  const style = rule.styles[slot];
  return typeof style === 'string' ? styleEntry(style) : { ...style };
}

/**
 * 1局を始める。syncWeekを通した保存を渡す。
 * @param {any} state
 * @param {{ slot: WeeklySlot, roster: any, base: number, seed?: number, start?: WeeklyStart | null }} options baseはおすすめの強さ。startは局面から始める週の局面
 */
export function beginWeekly(state, { slot, roster, base, seed = Date.now(), start = null }) {
  const next = clone(state);
  const rule = /** @type {import('./weekly-rules.mjs').WeeklyRule} */ (weeklyRule(next.week.rule));
  const rng = createRng(seed >>> 0);
  const { id: slotId, label } = weeklySlot(slot);
  const opponentId = next.week.rivals[slotId];
  const settings = { ...DEFAULT_WEEKLY_SETTINGS, ...next.settings, ...(rule.noHelp ? { hintLimit: 0, undoLimit: 0 } : {}), difficulty: base, byoyomi: 0 };
  const level = weeklyLevel(rule, slotId, base, MAX_CPU_LEVEL);
  const player = { ...seasonPlayerOf(roster, opponentId, settings, base), level };
  const handicap = rule.handicaps?.[slotId];
  const color = handicap ? 'black' : start ? start.color : next.lastColor ? flip(next.lastColor) : rng.next() < 0.5 ? 'black' : 'white';
  const style = handicap || start ? null : ruleStyle(rule, slotId) ?? (player.repertoire ? pickGameStyle(rng, player.repertoire, { color: flip(color) }) : player.style);
  next.lastColor = handicap || start ? next.lastColor : color;
  next.run = {
    id: seed, week: next.week.no, rule: rule.id, slot: slotId, settings, players: { [opponentId]: player }, phase: 'play', result: null,
    pending: {
      kind: 'game', opponentId, color, style, handicap, start, time: rule.time ?? '', sight: rule.sight === true,
      label: `${rule.name}　${label}`, eventText: '今週のお祭り', stakes: { goal: '', boss: false, final: false },
      // 始めの一言(局面から始める週は、どんな局面か。ほかの週は、その決まりのコツ)。
      coachLine: [start?.intro, WEEKLY_WORDS[rule.id]?.tip].filter(Boolean).join(' '),
    },
  };
  return next;
}

/** 決まりごとの記録。 @param {any} state @param {string} rule @returns {WeeklyRecord} */
export const weeklyRecord = (state, rule) => ({ games: 0, wins: 0, stamp: 0, ...state?.records?.[rule] });
/** 判子のある決まりの数と、そのうちの金の数。 @param {any} state */
export function weeklyStamps(state) {
  const stamps = WEEKLY_RULES.map(({ id }) => weeklyRecord(state, id).stamp);
  return { count: stamps.filter((stamp) => stamp >= RED_STAMP).length, gold: stamps.filter((stamp) => stamp >= GOLD_STAMP).length, all: WEEKLY_RULES.length };
}

/**
 * 1局の結果を記録する。判子は、始めた週の決まりに押す(週の途中で日付が変わっても)。もとの保存は書き換えない。
 * @param {any} state @param {'win' | 'loss'} outcome
 * @returns {{ state: any, step: '' | 'red' | 'gold' }} stepは新しくもらった判子
 */
export function recordWeekly(state, outcome) {
  const next = clone(state);
  const { run } = next;
  const win = outcome === 'win';
  const record = weeklyRecord(next, run.rule);
  const stamp = !win ? record.stamp : Math.max(record.stamp, run.slot === 'hard' ? GOLD_STAMP : RED_STAMP);
  const step = stamp === record.stamp ? '' : stamp === GOLD_STAMP ? 'gold' : 'red';
  next.records = { ...next.records, [run.rule]: { games: record.games + 1, wins: record.wins + (win ? 1 : 0), stamp } };
  if (win && next.week?.no === run.week && !next.week.beaten.includes(run.slot)) next.week.beaten.push(run.slot);
  run.phase = 'done';
  run.pending = null;
  run.result = { outcome, step };
  return { state: next, step };
}

/** 途中で強さを変える(大会の部品の決まり)。変えた段の分だけ、相手のLvを動かす。 @param {any} state @param {{ difficulty: number, world: any }} change */
export function retuneWeekly(state, { difficulty, world }) {
  if (!state?.run) return state;
  const run = clone(state.run);
  const shift = difficulty - run.settings.difficulty;
  run.settings = { ...run.settings, difficulty, world };
  for (const player of Object.values(run.players)) player.level = Math.min(MAX_CPU_LEVEL, Math.max(0, player.level + shift));
  return { ...state, run };
}

/** 保存を読む形にそろえる。読めなければ、はじめの形。 @param {any} data */
export function normalizeWeekly(data) {
  const base = emptyWeekly();
  if (!data || typeof data !== 'object' || data.version !== WEEKLY_VERSION) return base;
  const count = (value) => Math.max(0, Math.floor(Number(value) || 0));
  const records = Object.fromEntries(WEEKLY_RULES.flatMap(({ id }) => {
    const row = data.records?.[id];
    return row && typeof row === 'object' ? [[id, { games: count(row.games), wins: count(row.wins), stamp: Math.min(GOLD_STAMP, count(row.stamp)) }]] : [];
  }));
  const { week, run } = data;
  return {
    ...base, records,
    settings: { ...base.settings, ...(data.settings && typeof data.settings === 'object' ? data.settings : {}) },
    week: week && Number.isInteger(week.no) && isDay(week.from) && weeklyRule(week.rule) && week.rivals && Array.isArray(week.beaten) ? week : null,
    run: run && weeklyRule(run.rule) && run.players && (run.phase === 'done' || run.players[run.pending?.opponentId]) ? run : null,
    seen: Number.isInteger(data.seen) ? data.seen : null,
    lastColor: ['black', 'white'].includes(data.lastColor) ? data.lastColor : '',
  };
}

/** @param {Storage | null | undefined} storage */
export function loadWeekly(storage) {
  try {
    return normalizeWeekly(JSON.parse(storage?.getItem(WEEKLY_KEY) ?? 'null'));
  } catch {
    return emptyWeekly();
  }
}

/** @param {Storage | null | undefined} storage @param {any} state */
export function saveWeekly(storage, state) {
  try {
    storage?.setItem(WEEKLY_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
