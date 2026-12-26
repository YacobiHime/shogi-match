// 好敵手に申し込む1局(docs/design/rival-design.mdの9章)。非公式戦。画面に依存しない。
// 大会の成績・名簿・通算・印・レーティングには何も書かない。ここで持つのは、非公式の勝ち負けと、受けて立った相手の得意な形(手の内)だけ。

import { FACT_TALKS } from '../../data/rival-words.mjs';
import { openingEntry, pickOpening, proOpening, usageRows } from '../opening/opening-usage.mjs';
import { createRng } from './ryuo/ryuo-random.mjs';
import { pickGameStyle } from './ryuo/ryuo-repertoire.mjs';
import { seasonPlayerOf } from './ryuo/ryuo.mjs';
import { seedOf, withResearch } from './opponent-memory.mjs';

export const FRIENDLY_KEY = 'yacobihime:shogi-match:friendly:v1';
export const FRIENDLY_EVENT_TEXT = '非公式戦';
/** 手の内に数える得意な形の数(使用率の多い順)。 */
export const FRIENDLY_FORMS = 3;
/** 負けても「受けて立った」と数える手数。すぐ投了してくり返しても埋まらないように。勝てば手数を問わない。 */
export const FRIENDLY_PLIES = 40;

/**
 * @typedef {{ wins: number, losses: number, forms: { [opening: string]: 'met' | 'won' }, known: boolean, color: '' | 'black' | 'white' }} FriendlyPerson
 *   formsは相手の戦法ごとの、受けて立った(met)・勝った(won)。knownは手の内を全部受けた印(得意な形が年ごとに入れ替わっても、分かったことは消えない)。colorは前の手番
 * @typedef {{ people: { [id: string]: FriendlyPerson }, run: any }} Friendly
 */

/** @returns {Friendly} */
export const emptyFriendly = () => ({ people: {}, run: null });

const isRecord = (/** @type {unknown} */ value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const count = (/** @type {unknown} */ value) => (Number.isInteger(value) && Number(value) > 0 ? Number(value) : 0);
const flip = (/** @type {string} */ color) => (color === 'black' ? 'white' : 'black');
const clone = (/** @type {any} */ value) => JSON.parse(JSON.stringify(value));

/** 壊れた値の行は捨てる。 @param {any} value @returns {Friendly} */
export function repairFriendly(value) {
  if (!isRecord(value)) return emptyFriendly();
  /** @type {Friendly['people']} */
  const people = {};
  for (const [id, person] of Object.entries(isRecord(value.people) ? value.people : {})) {
    if (!isRecord(person)) continue;
    const forms = Object.fromEntries(Object.entries(isRecord(person.forms) ? person.forms : {}).filter(([form, mark]) => proOpening(form) && (mark === 'met' || mark === 'won')));
    people[id] = { wins: count(person.wins), losses: count(person.losses), forms, known: person.known === true, color: person.color === 'black' || person.color === 'white' ? person.color : '' };
  }
  const { run } = value;
  const ok = isRecord(run) && isRecord(run.players) && isRecord(run.settings) && typeof run.opponentId === 'string' && isRecord(run.players[run.opponentId])
    && (run.phase === 'done' || (run.pending?.opponentId === run.opponentId && ['black', 'white'].includes(run.pending.color)));
  return { people, run: ok ? run : null };
}

/** @param {Storage | null | undefined} storage @returns {Friendly} */
export function loadFriendly(storage) {
  try {
    return repairFriendly(JSON.parse(storage?.getItem(FRIENDLY_KEY) ?? 'null'));
  } catch {
    return emptyFriendly();
  }
}
/** @param {Storage | null | undefined} storage @param {Friendly} state */
export function saveFriendly(storage, state) {
  try {
    storage?.setItem(FRIENDLY_KEY, JSON.stringify(state));
  } catch {
    // 保存できなくても、対局はできる。
  }
}
/** 棋士の世界を最初に戻したとき(名簿のIDが別の人になる)。 @param {Storage | null | undefined} storage */
export function clearFriendly(storage) {
  try {
    storage?.removeItem(FRIENDLY_KEY);
  } catch {
    // 消せなくても、遊べる。
  }
}

/** その棋士との非公式の記録。 @param {Friendly} state @param {string} id @returns {FriendlyPerson} */
export const friendlyPerson = (state, id) => state.people[id] ?? { wins: 0, losses: 0, forms: {}, known: false, color: '' };

/**
 * 手の内: その棋士の得意な形(多い順に3つ)と、受けて立ったか。対抗形の居飛車は、あなたが飛車を振ったときにしか出ないので入れない。
 * 使用率のない古い名簿の棋士は空(「おまかせ」だけになる)。
 * @param {any} member @param {FriendlyPerson} person
 * @returns {{ id: string, label: string, mark: '' | 'met' | 'won' }[]}
 */
export const friendlyForms = (member, person) => usageRows(member?.repertoire?.usage).filter(({ id }) => !proOpening(id)?.vsRanging).slice(0, FRIENDLY_FORMS)
  .map(({ id, label }) => ({ id, label, mark: person.forms[id] ?? '' }));

/** 手の内を全部受けると分かること。まだなら空。 @param {any} member @param {FriendlyPerson} person */
export const friendlyFact = (member, person) => (person.known ? FACT_TALKS[seedOf(`talk:${member.id}`) % FACT_TALKS.length].text : '');

/** 頼まれた形を、その棋士の囲いの使い分けのまま指す。 @param {{ next(): number }} rng @param {any} usage @param {string} form */
const askedStyle = (rng, usage, form) => pickOpening(rng, { ...usage, black: { [form]: 1 }, white: { [form]: 1 } }) ?? openingEntry(form, proOpening(form)?.castles[0][0] ?? '');

/**
 * 1局を申し込む。相手のLv・棋風は公式戦と同じ換算。形を頼まなければ、作戦も公式戦と同じ選び方(使用率と、前の公式戦の研究)。
 * 手番は1局ごとに入れ替える。もとの保存は書き換えない。
 * @param {Friendly} state
 * @param {{ roster: any, id: string, form?: string, settings: { difficulty: number, world?: number, hintLimit: number, undoLimit: number, coachLevel: string }, userLevel: number,
 *   memory?: any, official?: string, seed?: number }} options formは頼む形(空ならおまかせ)、memoryは覚えている棋士の記録、officialは公式戦の通算「2勝3敗」
 * @returns {Friendly}
 */
export function beginFriendly(state, { roster, id, form = '', settings, userLevel, memory = {}, official = '', seed = Date.now() }) {
  const player = clone(seasonPlayerOf(roster, id, settings, userLevel));
  const person = friendlyPerson(state, id);
  const asked = friendlyForms(player, person).some((row) => row.id === form) ? form : '';
  const rng = createRng(seed >>> 0);
  const color = person.color ? flip(person.color) : rng.next() < 0.5 ? 'black' : 'white';
  const style = asked ? askedStyle(rng, player.repertoire.usage, asked)
    : player.repertoire ? pickGameStyle(rng, player.repertoire, { color: flip(color) }) : player.style;
  const run = { id: String(seed), opponentId: id, form: asked, settings: { ...settings, byoyomi: 0 }, players: { [id]: player }, phase: 'play', result: null };
  const pending = {
    kind: 'game', opponentId: id, color, style, label: '好敵手との1局', eventText: FRIENDLY_EVENT_TEXT,
    stakes: { goal: [official && `公式${official}`, person.wins + person.losses ? `非公式${person.wins}勝${person.losses}敗` : '非公式は初めて'].filter(Boolean).join('・'), boss: false, final: false },
  };
  // 名簿にいない人の記録は、もう使わない。
  const people = Object.fromEntries(Object.entries(state.people).filter(([key]) => roster.players?.[key]));
  return { people, run: { ...run, pending: asked ? { ...pending, research: null } : withResearch(pending, { event: 'friendly', season: run, memory }) } };
}

/** 途中の1局。終わっていればnull。 @param {Friendly | null | undefined} state */
export const activeFriendly = (state) => (state?.run && state.run.phase !== 'done' ? state.run : null);

/** 千日手の指し直し。先後を入れ替える。 @param {Friendly} state @returns {Friendly} */
export function replayFriendly(state) {
  const run = clone(state.run);
  run.pending.color = flip(run.pending.color);
  return { ...state, run };
}

/**
 * 1局の結果を、非公式の記録にだけ足す。もとの保存は書き換えない。
 * @param {Friendly} state @param {'win' | 'loss'} outcome @param {number} plies 指した手数
 * @returns {{ state: Friendly, line: string }} lineは結果の窓の1行(手の内が進んだときだけ)
 */
export function recordFriendly(state, outcome, plies) {
  const run = clone(state.run);
  const { opponentId: id, pending } = run;
  const member = run.players[id];
  const win = outcome === 'win';
  const before = friendlyPerson(state, id);
  const opening = pending.style?.opening ?? '';
  const met = Boolean(proOpening(opening)) && (win || plies >= FRIENDLY_PLIES);
  const mark = win || before.forms[opening] === 'won' ? 'won' : 'met';
  /** @type {FriendlyPerson} */
  const person = {
    ...before, wins: before.wins + Number(win), losses: before.losses + Number(!win), color: pending.color,
    forms: met ? { ...before.forms, [opening]: mark } : before.forms,
  };
  const forms = friendlyForms(member, person);
  person.known = before.known || (forms.length > 0 && forms.every((form) => form.mark));
  run.phase = 'done';
  run.pending = null;
  run.result = { outcome };
  const form = forms.find((row) => row.id === opening);
  const fresh = met && form && before.forms[opening] !== mark;
  const line = person.known && !before.known ? `手の内を全部受けて立った。${friendlyFact(member, person)}`
    : fresh ? `${form.label}${win ? 'に勝った' : 'を受けて立った'}。手の内 ${forms.filter((row) => row.mark).length}/${forms.length}` : '';
  return { state: { people: { ...state.people, [id]: person }, run }, line };
}

/** 結果の窓の、非公式の成績。 @param {Friendly} state */
export function friendlyTally(state) {
  if (!state.run) return '';
  const { wins, losses } = friendlyPerson(state, state.run.opponentId);
  return `非公式 ${wins}勝${losses}敗（公式の通算には入れません）`;
}
