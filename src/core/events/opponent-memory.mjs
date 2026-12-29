// 相手ごとの記録と、研究(docs/design/opponent-memory-design.md)。竜王戦・名人戦・今日の対局で当たった棋士が、前の対局の形を覚えていて、研究してくる。
// 残すのは、1人につき新しい5局と、感想戦の覚え書き1つ。研究は1局に1回だけ決めて、次の一局(pending)に書く。Lvは変えない。画面に依存しない。

import { PHASE_LIMITS } from '../world/player-character.mjs';
import { preferSpecificFormationNames } from '../opening/formation-tracker.mjs';
import { RANGING_ROOK_NAMES } from '../progress/style-usage.mjs';
import { createRng } from './ryuo/ryuo-random.mjs';
import { pickGameStyle } from './ryuo/ryuo-repertoire.mjs';

export const OPPONENT_MEMORY_KEY = 'yacobihime:shogi-match:opponent-memory:v1';
/** 1人について残す対局の数と、残す人の数。 */
export const MEMORY_GAMES = 5;
export const MEMORY_PEOPLE = 60;
/** これより短い対局は、形が決まる前なので残さない。 */
export const MEMORY_MIN_PLIES = 20;
/** 居飛車だと分かる印(戦型・飛車先)が出なくても、この手数で飛車が動いていなければ居飛車とみなす。 */
const STATIC_SETTLED_PLY = 20;
/** 研究する割合。あなたが勝った次の対局は必ず、負けた次は半分。 */
export const RESEARCH_RATE_AFTER_LOSS = 0.5;

/** 記録する大会と、画面に出す名前。 */
export const MEMORY_EVENTS = Object.freeze({ ryuo: '竜王戦', meijin: '名人戦', today: '今日の対局' });
const STATIC_FORM = '居飛車';
const RANGING_FORM = '振り飛車';
/** 両方が飛車を振る戦型。 */
const DOUBLE_RANGING = ['相振り飛車', '相中飛車'];
/** 戦型の名前を、研究の表の名前にそろえる。 */
const BATTLE_NAMES = Object.freeze({ 一手損角換わり: '角換わり', 鬼殺し: '' });
/** 居飛車の戦法の名前(戦型が決まらないときの形の名前)。くわしい名前を、呼び慣れた名前にそろえる。 */
const TACTIC_NAMES = Object.freeze({ 原始棒銀: '棒銀', 矢倉棒銀: '棒銀', 相掛かり棒銀: '棒銀', 右四間飛車急戦: '右四間飛車', 右四間飛車左美濃: '右四間飛車' });
/** 飛車を振る戦法は、居飛車の形の名前にしない。 */
const RANGING_TACTIC = /四間飛車|三間飛車|向かい飛車|中飛車|振り飛車|石田|藤井システム|鬼殺し|やばボーズ|レグスペ|4→3戦法|7八飛戦法|3二飛戦法/;

/**
 * @typedef {{ rook: 'static' | 'ranging', rookName: string, battle: string, form: string }} GameForm
 * 1局の記録。rookは飛車の振り方、rookNameは振り飛車の筋の名前、battleは相居飛車の戦型、formは画面に出す名前。seriesは番勝負の札(なければ空)。
 * @typedef {GameForm & { at: number, event: string, label: string, series: string, gameNo: number, win: boolean }} MemoryGame
 * 覚え書き。usedは、教わった相手に勝って生かしたか。
 * @typedef {{ kind: string, text: string, ply: number, move: string, label: string, at: number, used: boolean }} MemoryLesson
 * @typedef {{ games: MemoryGame[], lesson: MemoryLesson | null }} MemoryPerson
 * @typedef {{ [opponentId: string]: MemoryPerson }} OpponentMemory
 * 相手の研究。sameSeriesは、同じ番勝負の前の局か。
 * @typedef {GameForm & { gameNo: number, sameSeries: boolean }} Research
 * 研究の当たり外れ。plyは決まった手数、formは当たったときに言う形の名前。
 * @typedef {{ kind: 'hit' | 'miss', ply: number, form: string }} Verdict
 */

const text = (value, limit = 60) => (typeof value === 'string' ? value.slice(0, limit) : '');

// ---- 形

/**
 * 戦型の判定(formation-tracker.mjsの状態)から、その側の形。
 * @param {any} state
 * @param {'black' | 'white'} color
 * @returns {GameForm}
 */
export function gameForm(state, color) {
  const side = state?.[color] ?? {};
  const names = [...(side.tactics ?? []), ...(side.formed ?? [])];
  const rookName = RANGING_ROOK_NAMES.includes(side.rook) ? side.rook : '';
  if (rookName || DOUBLE_RANGING.includes(state?.battle)) return { rook: 'ranging', rookName, battle: '', form: rookName || RANGING_FORM };
  const battle = BATTLE_NAMES[state?.battle] ?? state?.battle ?? '';
  const tactic = preferSpecificFormationNames(side.tactics ?? []).map((name) => TACTIC_NAMES[name] ?? name).find((name) => !RANGING_TACTIC.test(name)) ?? '';
  return { rook: 'static', rookName: '', battle, form: battle || (names.includes('雁木') ? '雁木' : '') || tactic || side.rook || STATIC_FORM };
}

// ---- 保存

const ROOKS = ['static', 'ranging'];

/** @param {any} game @returns {MemoryGame | null} */
function repairGame(game) {
  if (!game || !Object.hasOwn(MEMORY_EVENTS, game.event) || !ROOKS.includes(game.rook) || !text(game.form) || typeof game.win !== 'boolean') return null;
  return {
    at: Number(game.at) || 0, event: game.event, label: text(game.label), series: text(game.series, 80), gameNo: Number(game.gameNo) || 0,
    rook: game.rook, rookName: text(game.rookName), battle: text(game.battle), form: text(game.form), win: game.win,
  };
}

/** @param {any} lesson @returns {MemoryLesson | null} */
function repairLesson(lesson) {
  if (!lesson || !text(lesson.kind) || !text(lesson.text, 120)) return null;
  return {
    kind: text(lesson.kind), text: text(lesson.text, 120), ply: Number(lesson.ply) || 0, move: text(lesson.move), label: text(lesson.label),
    at: Number(lesson.at) || 0, used: lesson.used === true,
  };
}

/** 記録を読む。壊れた値と知らない値の行は捨てる。 @param {Storage | null | undefined} storage @returns {OpponentMemory} */
export function loadOpponentMemory(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(OPPONENT_MEMORY_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    /** @type {OpponentMemory} */
    const memory = {};
    for (const [id, person] of Object.entries(parsed)) {
      const games = (Array.isArray(person?.games) ? person.games : []).map(repairGame).filter(Boolean).slice(-MEMORY_GAMES);
      const lesson = repairLesson(person?.lesson);
      if (games.length || lesson) memory[id] = { games, lesson };
    }
    return memory;
  } catch {
    return {};
  }
}

/** @param {Storage | null | undefined} storage @param {OpponentMemory} memory */
export function saveOpponentMemory(storage, memory) {
  try {
    storage?.setItem(OPPONENT_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // 保存できなくても、対局はできる。
  }
}

/** 棋士の世界を最初に戻したとき(名簿が作り直され、IDが別の人になる)。 @param {Storage | null | undefined} storage */
export function clearOpponentMemory(storage) {
  try {
    storage?.removeItem(OPPONENT_MEMORY_KEY);
  } catch {
    // 消せなくても、遊べる。
  }
}

const lastAt = (/** @type {MemoryPerson} */ person) => Math.max(person.games.at(-1)?.at ?? 0, person.lesson?.at ?? 0);

/** 人が多すぎれば、最後に指したのが古い人から消す。 @param {OpponentMemory} memory @returns {OpponentMemory} */
function capPeople(memory) {
  const people = Object.entries(memory);
  if (people.length <= MEMORY_PEOPLE) return memory;
  return Object.fromEntries(people.sort((a, b) => lastAt(b[1]) - lastAt(a[1])).slice(0, MEMORY_PEOPLE));
}

/** 1局を足す。 @param {OpponentMemory} memory @param {string} id @param {MemoryGame} game @returns {OpponentMemory} */
export function rememberGame(memory, id, game) {
  const before = memory[id] ?? { games: [], lesson: null };
  return capPeople({ ...memory, [id]: { ...before, games: [...before.games, game].slice(-MEMORY_GAMES) } });
}

/** 感想戦の覚え書きを残す(前のものと入れ替える)。 @param {OpponentMemory} memory @param {string} id @param {Omit<MemoryLesson, 'used'>} lesson @returns {OpponentMemory} */
export function rememberLesson(memory, id, lesson) {
  return capPeople({ ...memory, [id]: { games: memory[id]?.games ?? [], lesson: { ...lesson, used: false } } });
}

/** 教わった相手に勝った。まだ生かしていない覚え書きがあれば、印を付けて返す(1つの覚え書きに1回だけ)。 @param {OpponentMemory} memory @param {string} id @returns {OpponentMemory | null} */
export function markLessonUsed(memory, id) {
  const lesson = memory[id]?.lesson;
  return lesson && !lesson.used ? { ...memory, [id]: { ...memory[id], lesson: { ...lesson, used: true } } } : null;
}

/** 番勝負の札(同じ番勝負の局を見分ける)。1局ごとに相手が替わる対局は空。 @param {string} event @param {any} season @param {any} pending */
export function seriesOf(event, season, pending) {
  const kind = pending?.kind;
  // 名人戦のプレーオフは、相手ごとに1局。
  if (!kind || kind === 'game' || kind === 'league' || (event === 'meijin' && kind === 'playoff')) return '';
  return `${event}:${season?.id ?? ''}:${pending.phase ?? kind}`;
}
/** 番勝負の第何局か(番勝負でなければ0)。 @param {any} pending */
const gameNoOf = (pending) => Number(pending?.gameNo ?? (pending?.kind === 'finals' ? (pending.round ?? 0) + 1 : 0)) || 0;

/**
 * 指し終えた1局の記録。残さない対局(短い・平手の初めの局面からでない)はnull。
 * @param {{ event: string, season: any, pending: any, formation: any, color: 'black' | 'white', plies: number, standard: boolean, win: boolean, at?: number }} input
 * @returns {MemoryGame | null}
 */
export function memoryGame({ event, season, pending, formation, color, plies, standard, win, at = Date.now() }) {
  if (!Object.hasOwn(MEMORY_EVENTS, event) || !pending || !standard || plies < MEMORY_MIN_PLIES) return null;
  const series = seriesOf(event, season, pending);
  return { at, event, label: String(pending.label ?? ''), series, gameNo: series ? gameNoOf(pending) : 0, ...gameForm(formation, color), win };
}

// ---- 研究してくるか

/** 覚えている形ごとの、優先する戦法(opening-usage.mjsのPRO_OPENINGSのID)。その棋士の使う戦法に入っているときだけ効く。 */
export const RESEARCH_COUNTERS = Object.freeze({
  矢倉: ['right-shiken', 'hayaguri'],
  角換わり: ['kakugawari-45', 'kakugawari-kg'],
  相掛かり: ['gangi', 'yagura'],
  横歩取り: ['gangi', 'yagura'],
  棒銀: ['gangi', 'kakugawari'],
  早繰り銀: ['gangi', 'kakugawari'],
});
/** 対抗形の居飛車で寄せる囲い。攻め将棋は急戦に向く囲い、受け将棋は穴熊と左美濃。 */
const RUSH_CASTLES = ['funagakoi'];
const SOLID_CASTLES = ['ibisha-anaguma', 'matsuo-anaguma', 'left-mino'];
const CASTLE_LEAN = 4;
const STYLE_EDGE = 0.25;

/** 文字から乱数の種を作る(期の乱数は進めない)。 @param {string} value */
export function seedOf(value) {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  return hash >>> 0;
}

/**
 * 研究した相手の作戦を選び直す。その棋士の使う戦法と囲いの中からだけ選ぶ。
 * @param {{ next(): number }} rng
 * @param {any} opponent
 * @param {'black' | 'white'} color 相手の手番
 * @param {GameForm} form 研究する形
 */
export function researchStyle(rng, opponent, color, form) {
  const repertoire = opponent?.repertoire;
  if (!repertoire) return null;
  const usage = repertoire.usage;
  if (!usage) return pickGameStyle(rng, repertoire, { color, opponentRook: form.rook });
  let prepared = usage;
  if (form.rook === 'static') {
    const table = usage[color] ?? {};
    const counters = Object.entries(table).filter(([id]) => RESEARCH_COUNTERS[form.battle || form.form]?.includes(id));
    if (counters.length) prepared = { ...usage, [color]: Object.fromEntries(counters) };
  } else if (usage.castles?.ibisha) {
    const attack = opponent.character?.attack ?? 0;
    const lean = attack >= STYLE_EDGE ? RUSH_CASTLES : attack <= -STYLE_EDGE ? SOLID_CASTLES : [];
    const castles = Object.entries(usage.castles.ibisha).map(([id, share]) => [id, share * (lean.includes(id) ? CASTLE_LEAN : 1)]);
    prepared = { ...usage, castles: { ...usage.castles, ibisha: Object.fromEntries(castles) } };
  }
  return pickGameStyle(rng, { ...repertoire, usage: prepared }, { color, opponentRook: form.rook });
}

/**
 * 次の一局で、相手が研究してくるかを決める。もう決めてあれば(研究していなければnull)、そのまま返す。
 * 1局に1回だけ呼んで保存する。同じ一局なら、いつ呼んでも同じ答えになる。
 * @template T
 * @param {T} pending
 * @param {{ event: string, season: any, memory: OpponentMemory }} options
 * @returns {T}
 */
export function withResearch(pending, { event, season, memory }) {
  const next = /** @type {any} */ (pending);
  if (!next || next.research !== undefined) return pending;
  const last = memory[next.opponentId]?.games.at(-1);
  if (!last) return { ...pending, research: null };
  const series = seriesOf(event, season, next);
  const rng = createRng(seedOf(`${event}:${season?.id ?? ''}:${next.label ?? ''}:${gameNoOf(next)}:${next.opponentId}:${last.at}`));
  if (!last.win && rng.next() >= RESEARCH_RATE_AFTER_LOSS) return { ...pending, research: null };
  const { rook, rookName, battle, form } = last;
  const style = researchStyle(rng, season?.players?.[next.opponentId], next.color === 'black' ? 'white' : 'black', last) ?? next.style ?? null;
  return { ...pending, style, research: { rook, rookName, battle, form, gameNo: last.gameNo, sameSeries: Boolean(series) && series === last.series } };
}

/** 保存から戻した研究(形が合わなければnull)。 @param {any} value @returns {Research | null} */
export function repairResearch(value) {
  if (!value || !ROOKS.includes(value.rook) || !text(value.form)) return null;
  return {
    rook: value.rook, rookName: text(value.rookName), battle: text(value.battle), form: text(value.form),
    gameNo: Number(value.gameNo) || 0, sameSeries: value.sameSeries === true,
  };
}

/**
 * 対局の控え(match-tally.mjs)から戻す研究。壊れた値はnull。判定は、残っている手数より後のものを捨てる。
 * @param {any} value
 * @param {number} plies
 * @returns {{ research: Research | null, verdict: Verdict | null, said: string, lesson: boolean } | null}
 */
export function repairStudy(value, plies) {
  if (!value || typeof value !== 'object') return null;
  const verdict = value.verdict;
  const good = ['hit', 'miss'].includes(verdict?.kind) && Number.isInteger(verdict.ply) && verdict.ply <= plies && text(verdict.form);
  return { research: repairResearch(value.research), verdict: good ? { kind: verdict.kind, ply: verdict.ply, form: text(verdict.form) } : null, said: text(value.said, 10), lesson: value.lesson === true };
}

// ---- 当たりと外れ

/** 序盤の終わり。これより後は、効き方も判定も変わらない。 */
export const RESEARCH_LIMIT_PLY = PHASE_LIMITS.opening;

/**
 * あなたの形が研究と同じか。まだ分からなければnull。
 * @param {Research} research
 * @param {{ formation: any, color: 'black' | 'white', ply: number, rookHome: boolean }} now
 *   formationは戦型の判定、rookHomeは飛車がまだ右(居飛車の位置)にいるか
 * @returns {Verdict | null}
 */
export function judgeResearch(research, { formation, color, ply, rookHome }) {
  const now = gameForm(formation, color);
  const late = ply >= RESEARCH_LIMIT_PLY;
  const hit = (/** @type {string} */ form) => /** @type {Verdict} */ ({ kind: 'hit', ply, form });
  const miss = /** @type {Verdict} */ ({ kind: 'miss', ply, form: research.form });
  if (now.rook === 'ranging') {
    if (research.rook === 'static') return miss;
    // 筋の名前がまだ分からないうちは、もう少し待つ。
    if (research.rookName && !now.rookName && !late) return null;
    return !research.rookName || !now.rookName || research.rookName === now.rookName ? hit(research.form) : miss;
  }
  // 飛車がまだ動いていないだけかもしれないので、居飛車と分かるまで待つ。
  if (research.rook === 'ranging') return now.battle || late || (rookHome && ply >= STATIC_SETTLED_PLY) ? miss : null;
  if (research.form === STATIC_FORM) return now.battle || late ? hit(STATIC_FORM) : null;
  if (now.form === research.form || (research.battle && now.battle === research.battle)) return hit(research.form);
  if (now.battle) return miss;
  return late ? hit(STATIC_FORM) : null;
}

/**
 * 当たり外れの効き方(序盤だけ。player-character.mjsのapplyCharacterが読む)。
 * 当たりは、特徴「序盤の研究が深い」の度合い1つ分。外れは、用意が使えず、手の選び方が少し鈍る。
 */
export const RESEARCH_EFFECT = Object.freeze({ hit: Object.freeze({ steady: 1, sharpen: 0.4 }), miss: Object.freeze({ steady: 0, sharpen: -0.4 }) });

/**
 * この対局のあいだだけ、相手の個性に研究の当たり外れを足す(もとの個性は変えない)。
 * @template T
 * @param {T} character
 * @param {Verdict | null | undefined} verdict
 * @returns {T | { attack: number, traits: { id: string, degree: number }[], study: { steady: number, sharpen: number } }}
 */
export function researchedCharacter(character, verdict) {
  if (!verdict) return character;
  // 「序盤の研究が深い」がもう上限の棋士は、当たっても変わらない。
  if (verdict.kind === 'hit' && /** @type {any} */ (character)?.traits?.some(({ id, degree }) => id === 'opening-study' && degree >= 2)) return character;
  return { attack: 0, traits: [], .../** @type {any} */ (character ?? {}), study: RESEARCH_EFFECT[verdict.kind] };
}

// ---- 言葉(どれも、やこび姫か語り手の短い案内)

/** 前の対局の呼び方。同じ番勝負なら「第2局の四間飛車」。 @param {Research} research */
const formText = (research) => `${research.sameSeries && research.gameNo ? `第${research.gameNo}局の` : '前の'}${research.form}`;

/** 札の1行。研究してくるなら研究、なければ前の感想戦の覚え書き。どちらもなければ空。 @param {any} pending @param {OpponentMemory} memory */
export function memoryTip(pending, memory) {
  const research = repairResearch(pending?.research);
  if (research) return `${formText(research)}を研究してきたみたい！`;
  const lesson = memory[pending?.opponentId]?.lesson;
  return lesson ? `前の感想戦: ${lesson.text}` : '';
}

/** やこび姫の1行をたたむ小さい画面で、得意戦法の札の代わりに出す札(研究がなければ空)。 @param {any} pending */
export const researchChip = (pending) => {
  const research = repairResearch(pending?.research);
  return research ? `${research.form}を研究` : '';
};

/** 対局の始めの一言の頭。 @param {Research} research */
export const researchOpening = (/** @type {Research} */ research) => `${formText(research)}を研究してきたみたいだよ！`;

/** 判定が決まったときの、対局中の一言。鍵は助言の順番待ちの「作戦の話」の重さ。 @param {Research} research @param {Verdict} verdict */
export const verdictAdvice = (research, verdict) => (verdict.kind === 'hit'
  ? { key: 'strategy-research-hit', text: `やっぱり${verdict.form}を研究してきたね！ 序盤は慌てずいこう！` }
  : { key: 'strategy-research-miss', text: `${research.form}の研究を外したよ！ 相手も考え直してるみたい！` });

/** 結果の窓の1行。出すことがなければnull。 @param {Research | null} research @param {Verdict | null} verdict @param {boolean} win */
export function researchResult(research, verdict, win) {
  if (!research || !verdict) return null;
  if (verdict.kind === 'hit') {
    return win
      ? { title: '研究を破った', text: `${verdict.form}で、用意ごと` }
      : { title: '相手の用意', text: `${verdict.form}を研究されてたね。次は形を変える手もあるよ！` };
  }
  return win ? { title: '研究を外した', text: `${research.form}の用意を空振りにした` } : null;
}

/** 観戦記の1文。 @param {Research | null} research @param {Verdict | null} verdict @param {{ win: boolean, user: string, opponent: string }} names */
export function researchArticle(research, verdict, { win, user, opponent }) {
  if (!research || !verdict) return '';
  if (verdict.kind === 'hit') {
    return win ? `${opponent}は${formText(research)}を研究してきたが、${user}は同じ形で押し切った。` : `${opponent}は${verdict.form}を研究してきた。用意は実った。`;
  }
  return win ? `${opponent}が用意してきたのは${research.form}への研究。${user}は形を変え、それを外した。` : '';
}

/** 大会の名前と対局の札(札が大会の名前から始まるときは、重ねない)。 @param {{ event: string, label: string }} game */
export function gameLabel({ event, label }) {
  const name = MEMORY_EVENTS[event] ?? '';
  return !label || label.startsWith(name) ? label || name : `${name} ${label}`;
}

/** 名鑑と「くわしく」の行。新しい順。 @param {OpponentMemory} memory @param {string} id */
export function memoryRows(memory, id) {
  const person = memory[id];
  return {
    games: [...(person?.games ?? [])].reverse().map((game) => ({ key: `${game.at}:${game.label}`, label: gameLabel(game), win: game.win, form: game.form })),
    lesson: person?.lesson ?? null,
  };
}
