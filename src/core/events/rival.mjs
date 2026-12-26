// 好敵手(docs/design/rival-design.md)。大会で何度も当たった棋士が、名前のある因縁の相手になる。画面に依存しない。
// 「ライバル」「因縁」は天鷺羽音の言葉(events/hanane-rivalry.mjs)なので、ここでは「好敵手」と呼び分ける。
// 記録するのは、ほかから導けないものだけ: 今日の対局の勝敗(名簿に入らない)・接戦と番勝負の印・連勝・好敵手の一覧・名鑑を離れた好敵手。
// 通算成績はhead-to-head.mjsが名簿と足し合わせる。強さ(Lv)と組み合わせのくじには、いっさい触らない。

import { FACT_BONDS, FACT_DAYS, FACT_MANNERS, FACT_ROOTS } from '../../data/rival-words.mjs';
import { PHASE_LIMITS } from '../world/player-character.mjs';
import { gamesOf, recordText } from './head-to-head.mjs';
import { seedOf } from './opponent-memory.mjs';

export const RIVALS_KEY = 'yacobihime:shogi-match:rivals:v1';
/** 好敵手の人数の上限。 */
export const RIVAL_LIMIT = 3;
/** 好敵手になる印の数。1局で1つ、接戦か番勝負ならもう1つずつ。勝ち負けは問わない(数えた結果はrival-design.mdの2章)。 */
export const RIVAL_MARKS = 3;
/** 3人そろったあと、いちばん印の少ない好敵手と入れ替わるのに要る差(総当たりのクラスで、毎局入れ替わらないように)。 */
export const RIVAL_SWAP_MARGIN = 2;
/** 接戦: 終盤に入ってから、勝率がこの幅にいた。勝率の記録がない対局(助言なし)は、手数の長さで見る。 */
export const CLOSE_RATE = Object.freeze([35, 65]);
export const CLOSE_LONG_PLIES = 150;
/** 残す人の数(好敵手は消さない)と、名鑑を離れた好敵手の数。 */
export const RIVAL_PEOPLE = 300;
export const RIVAL_PAST = 12;
/** この人のことが分かる、対局の数。 */
export const FACT_GAMES = Object.freeze([1, 2, 3, 5]);
const FACT_LISTS = [FACT_MANNERS, FACT_DAYS, FACT_ROOTS, FACT_BONDS];
const STYLE_EDGE = 0.25;

/**
 * @typedef {import('./head-to-head.mjs').Tally} Tally
 * @typedef {{ bonus: number, today: Tally, streak: number | null, at: number }} RivalPerson bonusは接戦と番勝負の印
 * @typedef {{ id: string, name: string, dan: string }} Rival
 * @typedef {Rival & Tally & { retired: boolean }} PastRival 名鑑を離れた好敵手(名簿から消えるので、名前と成績の写しを残す)
 * @typedef {{ id: string, title: string, text: string }} RivalNote 直前の対局の、結果の窓の1行
 * @typedef {{ seeded: boolean, people: { [id: string]: RivalPerson }, rivals: Rival[], past: PastRival[], note: RivalNote | null }} Rivals
 */

/** @returns {Rivals} */
export const emptyRivals = () => ({ seeded: false, people: {}, rivals: [], past: [], note: null });

// ---- 保存

const text = (/** @type {unknown} */ value, limit = 40) => (typeof value === 'string' ? value.slice(0, limit) : '');
const count = (/** @type {unknown} */ value) => (Number.isInteger(value) && Number(value) > 0 ? Number(value) : 0);
const isRecord = (/** @type {unknown} */ value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const tally = (/** @type {any} */ value) => ({ wins: count(value?.wins), losses: count(value?.losses) });

/** @param {any} value @returns {Rival | null} */
const repairRival = (value) => (text(value?.id) && text(value?.name) ? { id: text(value.id), name: text(value.name), dan: text(value.dan) } : null);

/** 壊れた値の行は捨てる。 @param {any} value @returns {Rivals} */
export function repairRivals(value) {
  if (!isRecord(value)) return emptyRivals();
  /** @type {Rivals['people']} */
  const people = {};
  for (const [id, person] of Object.entries(isRecord(value.people) ? value.people : {})) {
    if (!isRecord(person)) continue;
    people[id] = { bonus: count(person.bonus), today: tally(person.today), streak: Number.isInteger(person.streak) ? person.streak : null, at: Number(person.at) || 0 };
  }
  const list = (/** @type {any} */ rows) => (Array.isArray(rows) ? rows : []);
  const rivals = list(value.rivals).map(repairRival).filter((rival) => rival !== null);
  const note = value.note;
  return {
    seeded: value.seeded === true, people,
    rivals: rivals.filter(({ id }, index) => rivals.findIndex((other) => other.id === id) === index).slice(0, RIVAL_LIMIT),
    past: list(value.past).flatMap((row) => { const rival = repairRival(row); return rival ? [{ ...rival, ...tally(row), retired: row.retired === true }] : []; }).slice(-RIVAL_PAST),
    note: text(note?.id) && text(note?.title) && text(note?.text, 120) ? { id: text(note.id), title: text(note.title), text: text(note.text, 120) } : null,
  };
}

/** @param {Storage | null | undefined} storage @returns {Rivals} */
export function loadRivals(storage) {
  try {
    return repairRivals(JSON.parse(storage?.getItem(RIVALS_KEY) ?? 'null'));
  } catch {
    return emptyRivals();
  }
}
/** @param {Storage | null | undefined} storage @param {Rivals} state */
export function saveRivals(storage, state) {
  try {
    storage?.setItem(RIVALS_KEY, JSON.stringify(state));
  } catch {
    // 保存できなくても、対局はできる。
  }
}
/** 棋士の世界を最初に戻したとき(名簿のIDが別の人になる)。 @param {Storage | null | undefined} storage */
export function clearRivals(storage) {
  try {
    storage?.removeItem(RIVALS_KEY);
  } catch {
    // 消せなくても、遊べる。
  }
}

/** 人が多すぎれば、最後に指したのが古い人から消す。 @param {Rivals} state @returns {Rivals} */
function capPeople(state) {
  const people = Object.entries(state.people);
  if (people.length <= RIVAL_PEOPLE) return state;
  const keep = new Set(state.rivals.map(({ id }) => id));
  people.sort((a, b) => Number(keep.has(b[0])) - Number(keep.has(a[0])) || b[1].at - a[1].at);
  return { ...state, people: Object.fromEntries(people.slice(0, RIVAL_PEOPLE)) };
}

// ---- 決まり

/** 好敵手になれる棋士。羽音(ライバル)・善彦・弟子は、もう名前のある間柄なので入れない。 @param {any} member */
export const canBeRival = (member) => Boolean(member) && !member.story && !member.disciple && !member.rivalDisciple;

/** 因縁の印の数。 @param {Rivals} state @param {string} id @param {Tally | null | undefined} record 通算成績 */
export const marksOf = (state, id, record) => gamesOf(record) + (state.people[id]?.bonus ?? 0);

/** @param {Rivals} state @param {string} id */
export const isRival = (state, id) => state.rivals.some((rival) => rival.id === id);

/** 終盤まで競った対局か。 @param {[number, number][]} rates [手数, あなたの勝率%] @param {number} plies */
export function isCloseGame(rates, plies) {
  const late = rates.filter(([ply]) => ply > PHASE_LIMITS.middle);
  if (!late.length) return plies >= CLOSE_LONG_PLIES;
  return late.some(([, rate]) => rate >= CLOSE_RATE[0] && rate <= CLOSE_RATE[1]);
}

/** 番勝負かプレーオフの局か(1局だけの対局・総当たりの対局は違う)。 @param {any} pending */
export const isSeriesGame = (pending) => Boolean(pending?.kind) && pending.kind !== 'game' && pending.kind !== 'league';

/** 好敵手に加える。3人いれば、印のいちばん少ない人と差があるときだけ入れ替える。 @param {Rivals} state @param {Rival} rival @param {(id: string) => number} marks @returns {Rivals} */
function joinRivals(state, rival, marks) {
  if (isRival(state, rival.id) || marks(rival.id) < RIVAL_MARKS) return state;
  if (state.rivals.length < RIVAL_LIMIT) return { ...state, rivals: [...state.rivals, rival] };
  const weakest = state.rivals.reduce((low, other) => (marks(other.id) < marks(low.id) ? other : low));
  if (marks(rival.id) < marks(weakest.id) + RIVAL_SWAP_MARGIN) return state;
  return { ...state, rivals: [...state.rivals.filter(({ id }) => id !== weakest.id), rival] };
}

const rivalOf = (/** @type {any} */ member) => ({ id: String(member.id), name: String(member.name ?? ''), dan: String(member.dan ?? '') });

/**
 * 前から遊んでいる人の記録を引き継ぐ(1回だけ)。今日の対局は、覚えている棋士の5局か、いまの期の対局の多いほうから。
 * 接戦だったかは分からないので、指した数だけで決める。
 * @param {Rivals} state
 * @param {{ roster: any, memory?: any, todayRun?: any, record: (state: Rivals, id: string) => (Tally | null) }} input recordは通算成績(stateの今日の対局を足した数)
 * @returns {Rivals}
 */
export function seedRivals(state, { roster, memory = {}, todayRun = null, record }) {
  if (state.seeded || !roster) return state;
  /** @type {{ [id: string]: Tally }} */
  const today = {};
  const add = (/** @type {{ [id: string]: Tally }} */ into, /** @type {string} */ id, /** @type {boolean} */ win) => {
    into[id] ??= { wins: 0, losses: 0 };
    into[id][win ? 'wins' : 'losses'] += 1;
  };
  for (const [id, person] of Object.entries(memory ?? {})) for (const game of person?.games ?? []) if (game.event === 'today') add(today, id, game.win);
  /** @type {{ [id: string]: Tally }} */
  const run = {};
  for (const game of todayRun?.userGames ?? []) if (!game.proxy) add(run, game.opponentId, game.win);
  for (const [id, games] of Object.entries(run)) if (gamesOf(games) > gamesOf(today[id])) today[id] = games;
  const people = { ...state.people };
  for (const [id, games] of Object.entries(today)) people[id] ??= { bonus: 0, today: games, streak: null, at: 0 };
  let next = { ...state, seeded: true, people };
  const marks = (/** @type {string} */ id) => marksOf(next, id, record(next, id));
  const members = Object.values(roster.players ?? {}).filter((member) => canBeRival(member) && marks(member.id) >= RIVAL_MARKS)
    .sort((a, b) => marks(b.id) - marks(a.id) || (roster.vsUser?.[b.id]?.lastNo ?? 0) - (roster.vsUser?.[a.id]?.lastNo ?? 0));
  for (const member of members.slice(0, RIVAL_LIMIT)) next = joinRivals(next, rivalOf(member), marks);
  return next;
}

/**
 * 指し終えた1局を足す。大会へ記録する前に呼ぶ(recordは、この局を足す前の通算)。
 * @param {Rivals} state
 * @param {{ member: any, event: string, win: boolean, close: boolean, series: boolean, at?: number, record: (id: string) => (import('./head-to-head.mjs').HeadToHead | null) }} game
 * @returns {Rivals}
 */
export function noteRivalGame(state, { member, event, win, close, series, at = Date.now(), record }) {
  const { id } = member;
  const before = record(id);
  const person = state.people[id] ?? { bonus: 0, today: { wins: 0, losses: 0 }, streak: null, at: 0 };
  const streak = before?.streak ?? 0;
  const today = event === 'today' ? { wins: person.today.wins + Number(win), losses: person.today.losses + Number(!win) } : person.today;
  const people = { ...state.people, [id]: { bonus: person.bonus + Number(close) + Number(series), today, streak: win ? Math.max(0, streak) + 1 : Math.min(0, streak) - 1, at } };
  const now = { wins: (before?.wins ?? 0) + Number(win), losses: (before?.losses ?? 0) + Number(!win) };
  let next = capPeople({ ...state, people });
  if (canBeRival(member)) next = joinRivals(next, rivalOf(member), (other) => marksOf(next, other, other === id ? now : record(other)));
  return { ...next, note: noteOf({ member, now, streakBefore: streak, win, joined: isRival(next, id) && !isRival(state, id), rival: isRival(next, id) }) };
}

/** 名簿が進んだあと。名鑑を離れた好敵手を「かつての好敵手」に移し、残った好敵手の段位を直す。 @param {Rivals} state @param {any} before 進める前の名簿 @param {any} after @param {(id: string) => (Tally | null)} record @returns {Rivals} */
export function syncRivals(state, before, after, record) {
  if (!after) return state;
  const left = state.rivals.filter(({ id }) => !after.players?.[id]);
  const rows = left.map((rival) => ({ ...rival, ...tally(record(rival.id)), retired: before?.players?.[rival.id]?.kind === 'pro' }));
  const rivals = state.rivals.filter(({ id }) => after.players?.[id]).map((rival) => rivalOf(after.players[rival.id]));
  return { ...state, rivals, past: [...state.past, ...rows].slice(-RIVAL_PAST) };
}

// ---- この人のこと

/** 分かっていること(locked: まだなら、何局目で分かるか)。物語の人物と弟子は空。 @param {any} member @param {number} games 指した数 */
export function rivalFacts(member, games) {
  if (!canBeRival(member)) return [];
  const attack = member.character?.attack ?? 0;
  const style = attack >= STYLE_EDGE ? 'attack' : attack <= -STYLE_EDGE ? 'defense' : '';
  return FACT_LISTS.map((list, index) => {
    const pool = list.filter((word) => !word.style || word.style === style);
    return { at: FACT_GAMES[index], text: games >= FACT_GAMES[index] ? pool[seedOf(`fact:${index}:${member.id}`) % pool.length].text : '' };
  });
}

// ---- 言葉(どれも、やこび姫か語り手の短い案内。相手の台詞は作らない)

/** 札に出す呼び方「中村大輔八段」。 @param {{ name: string, dan?: string }} person */
const fullName = ({ name, dan }) => `${name}${dan ?? ''}`;

/** 結果の窓の1行。好敵手になった→成績の節目→この人のこと→好敵手の通算、の順に1つだけ。なければnull。
 * @param {{ member: any, now: Tally, streakBefore: number, win: boolean, joined: boolean, rival: boolean }} input @returns {RivalNote | null} */
function noteOf({ member, now, streakBefore, win, joined, rival }) {
  const { id } = member;
  if (!canBeRival(member)) return null;
  const games = gamesOf(now);
  const total = `通算${recordText(now)}`;
  if (joined) return { id, title: '好敵手', text: `${fullName(member)}が、あなたの好敵手に。${total}` };
  if (win && now.wins === 1 && now.losses >= 2) return { id, title: 'はじめての白星', text: `${fullName(member)}に、${games}局目で初勝利` };
  if (win && streakBefore <= -3) return { id, title: '連敗を止めた', text: `${fullName(member)}との${-streakBefore}連敗を止めた。${total}` };
  if (rival && games % 10 === 0) return { id, title: `${games}局目`, text: `${fullName(member)}と${games}局。${total}` };
  if (rival && win && now.wins === now.losses) return { id, title: '好敵手', text: `${fullName(member)}と五分に戻した。${total}` };
  if (rival && win && now.wins === now.losses + 1) return { id, title: '好敵手', text: `${fullName(member)}に勝ち越し。${total}` };
  // はじめての相手のことは、名鑑の「この人のこと」に静かに足す(毎局の結果に行を増やさない)。
  const fact = games > 1 ? rivalFacts(member, games).find(({ at }) => at === games) : null;
  if (fact) return { id, title: `${member.name}のこと`, text: fact.text };
  return rival ? { id, title: '好敵手', text: `${fullName(member)}と${total}` } : null;
}

/** 次の相手の札の言葉。 @param {{ name: string }} opponent @param {(Tally & { lastWin?: boolean | null, streak?: number }) | null} record @param {boolean} rival @param {boolean} [total] 札に通算の数字がない画面(今日の対局)では、名前の代わりに数字から始める */
export function rivalTip({ name }, record, rival, total = false) {
  const games = gamesOf(record);
  if (!record || !games) return '';
  const { wins, losses, streak = 0 } = record;
  if (!rival) return `${name}さんとは${games + 1}度目。通算${recordText(record)}だよ`;
  // 通算の数字は、すぐ上の「好敵手」の札に出ている。
  const aim = streak <= -2 ? `${-streak}連敗中、今度こそ！` : wins === losses ? '勝てば勝ち越し！' : wins + 1 === losses ? '勝てば五分だよ！' : wins < losses ? '今度こそ！' : streak < 0 ? '前は負けた、今度こそ！' : 'むこうも燃えているはずだよ';
  return total ? `通算${recordText(record)}。${aim}` : `好敵手の${name}さん。${aim}`;
}

/** 観戦記の1文。winはこの対局、recordはこの対局を足した通算。 @param {{ user: string, opponent: string, win: boolean, rival: boolean }} who @param {Tally | null} record */
export function rivalArticle({ user, opponent, win, rival }, record) {
  const games = gamesOf(record);
  if (!record || games < 2) return '';
  const total = `${user}から見て${recordText(record)}`;
  if (rival) return `好敵手の2人の対局は、これで${games}局目。通算は${total}${record.wins === record.losses ? 'の五分' : ''}となった。`;
  return win && record.wins === 1 ? `${user}は${opponent}に${games}局目で初めて勝った。通算は${total}。` : `2人の対局は${games}局目。通算は${total}となった。`;
}

/**
 * これから当たるかもしれない好敵手の1行(組み合わせは変えない。もう決まっている表を読むだけ)。いなければ空。
 * 名人戦は総当たりの相手が決まっているので「第7局」まで、竜王戦は勝ち残っていることだけを言う。
 * @param {'ryuo' | 'meijin'} event @param {any} season @param {Rivals} state
 */
export function rivalAhead(event, season, state) {
  if (!season?.pending || !state.rivals.length) return '';
  const { opponentId } = season.pending;
  const waiting = state.rivals.filter(({ id }) => id !== opponentId && season.players?.[id]);
  if (event === 'meijin') {
    if (season.pending.kind !== 'league') return '';
    for (let round = (season.round ?? 0) + 1; round < (season.schedule?.length ?? 0); round += 1) {
      const rival = waiting.find(({ id }) => id === season.schedule[round]?.opponent);
      if (rival) return `第${round + 1}局に、好敵手の${rival.name}さんが待っているよ`;
    }
    return '';
  }
  const bracket = season.phase === 'ranking' ? season.ranking : season.phase === 'main' ? season.main : null;
  const rival = waiting.find(({ id }) => aliveIn(bracket, id));
  return rival ? `好敵手の${rival.name}さんも勝ち残っているよ。勝ち進めば、当たるかも` : '';
}

/** 表にいて、まだ負けていないか。 @param {any} bracket @param {string} id */
function aliveIn(bracket, id) {
  const pidOf = (/** @type {any} */ side) => (side ? side.pid ?? bracket.nodes[side.from]?.winner ?? null : null);
  const games = Object.values(bracket?.nodes ?? {}).filter((/** @type {any} */ node) => pidOf(node.a) === id || pidOf(node.b) === id);
  return games.length > 0 && games.every((/** @type {any} */ node) => !node.winner || node.winner === id);
}
