// ペア将棋の対局とペア杯(docs/design/pair-shogi-design.mdの2章)。画面に依存しない。
// 1局だけも、試合が1つのペア杯として同じ形で持つ(始める・中断・記録が、ほかの大会と同じ流れになる)。

import { USER_ID, seasonLevelFor, seasonPlayerOf } from '../ryuo/ryuo.mjs';
import { createRng, pick } from '../ryuo/ryuo-random.mjs';
import { pickGameStyle } from '../ryuo/ryuo-repertoire.mjs';
import { MAX_CPU_LEVEL, isRealWorld, winProbability } from '../ryuo/ryuo-strength.mjs';
import { HANANE, YOSHIHIKO, storyMemberId } from '../ryuo/ryuo-story.mjs';
import { DEFAULT_PARTNER, PARTNERS } from '../../progress/partner.mjs';

export const PAIR_KEY = 'yacobihime:shogi-match:pair:v1';
export const PAIR_VERSION = 1;
/** 棋士の差を写す倍率。今日の対局と同じで、ほかの大会(1)より小さい(2章の4)。 */
export const PAIR_WORLD_SPREAD = 0.35;
/**
 * 相手に足すLv。相棒は見て分かる悪手を指さないので、そのままの相手では楽に勝ちすぎる。悪手の多い弱い段ほど差が出るので、弱いほど多く足す
 * (3-4の「強さの確かめ」)。
 * @param {number} userLevel
 */
export const pairRivalExtra = (userLevel) => Math.round(5 - 4 * Math.min(1, Math.max(0, ((Number(userLevel) || 0) - 10) / 30)));
/** 天鷺親子(羽音と善彦)のペアが、ペア杯の反対側の山にいる割合。羽音と組んでいるときは出ない。 */
export const FAMILY_RATE = 0.35;
export const DEFAULT_PAIR_SETTINGS = Object.freeze({ coachLevel: 'detailed', hintLimit: 3, undoLimit: 3 });
/** 自分のペアのid。 */
export const OUR_TEAM = 'us';

/** @typedef {'single' | 'cup'} PairKind */
/** @typedef {{ games: number, wins: number, bestLinks: number, minds: number, cups: number }} PairRecord */

const clone = (value) => JSON.parse(JSON.stringify(value));
const flip = (color) => (color === 'black' ? 'white' : 'black');
const YOUNG = 25;
const VETERAN = 45;

/** @returns {{ version: number, partner: string, settings: { coachLevel: string, hintLimit: number, undoLimit: number }, run: any, records: Record<string, PairRecord> }} */
export function emptyPairState() {
  return { version: PAIR_VERSION, partner: '', settings: { ...DEFAULT_PAIR_SETTINGS }, run: null, records: {} };
}

/**
 * 2人の組み合わせの呼び名。得意戦法と年から付ける(名鑑の値だけ。作り話を足さない)。
 * @param {any} a @param {any} b
 */
export function pairLabel(a, b) {
  const stories = [a?.story, b?.story];
  if (stories.includes(HANANE) && stories.includes(YOSHIHIKO)) return '天鷺親子';
  const party = (player) => player?.repertoire?.party;
  const ages = [Number(a?.age) || 0, Number(b?.age) || 0].sort((x, y) => x - y);
  if (ages[0] && ages[0] <= YOUNG && ages[1] >= VETERAN) return '若手とベテランのペア';
  if (party(a) === 'ranging' && party(b) === 'ranging') return '振り飛車党のペア';
  if (ages[0] && ages[1] <= YOUNG) return '若手のペア';
  if (ages[0] >= VETERAN) return 'ベテランのペア';
  if (party(a) === 'static' && party(b) === 'static') return '居飛車党のペア';
  return 'なんでも指すペア';
}

/**
 * 組の棋士から2人。1人目に合う相手(同じ得意戦法・近い年・若手とベテラン)を選びやすくして、呼び名の付く組にする。
 * @param {any} roster @param {{ next(): number }} rng @param {readonly number[]} groups @param {Set<string>} used
 * @returns {string[]}
 */
function pickPair(roster, rng, groups, used) {
  /** @type {any[]} */
  const all = Object.values(roster.players);
  const free = all.filter((member) => !used.has(member.id) && !member.story).sort((a, b) => (a.id < b.id ? -1 : 1));
  const inGroup = free.filter((member) => groups.includes(member.group) && member.kind === 'pro');
  const pool = inGroup.length >= 2 ? inGroup : free;
  const first = pick(rng, pool);
  const others = pool.filter(({ id }) => id !== first.id);
  // 呼び名の付く組を先に。どれにするかは乱数で決め、同じ呼び名ばかりにしない。
  const labels = [...new Set(others.map((member) => pairLabel(first, member)))].filter((label) => label !== 'なんでも指すペア').sort();
  const label = labels.length ? pick(rng, labels) : '';
  const second = pick(rng, label ? others.filter((member) => pairLabel(first, member) === label) : others);
  const ids = [first.id, second.id];
  ids.forEach((id) => used.add(id));
  return ids;
}

const averageRating = (run, team) => {
  const ratings = team.members.map((id) => Number(run.players[id]?.rating) || 1500);
  return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
};
/** @param {any} run @param {string} id */
const teamOf = (run, id) => run.teams.find((team) => team.id === id);

/** 次の一局。 @param {any} run @param {{ next(): number }} rng */
function setPending(run, rng) {
  const cup = run.kind === 'cup';
  const final = cup && run.round === 2;
  const team = teamOf(run, final ? run.other.winner : 't1');
  const last = run.userGames.at(-1);
  const color = last ? flip(last.color) : rng.next() < 0.5 ? 'black' : 'white';
  const opponent = run.players[team.members[0]];
  run.pending = {
    kind: 'game', round: run.round, teamId: team.id,
    opponentId: team.members[0], opponents: [...team.members], color,
    style: opponent.repertoire ? pickGameStyle(rng, opponent.repertoire, { color: flip(color) }) : opponent.style,
    label: cup ? (final ? '決勝' : '準決勝') : `対 ${team.label}`,
    eventText: cup ? 'ペア杯' : 'ペア将棋',
    // 1局だけの札は、label(対 ○○のペア)がそのまま相手の紹介になる。
    stakes: { goal: cup ? (final ? '勝てば優勝' : '勝てば決勝へ') : '', boss: final, final },
  };
}

/**
 * ペア将棋を始める。1局だけ(single)か、4組の勝ち抜きのペア杯(cup)。
 * @param {any} state
 * @param {{ kind: PairKind, partner: string, roster: any, world: { difficulty: number, world: number | undefined }, userLevel: number, seed?: number }} options
 */
export function beginPair(state, { kind, partner, roster, world, userLevel, seed = Date.now() }) {
  const base = { ...emptyPairState(), ...(state ? clone(state) : {}) };
  const rng = createRng(seed);
  const settings = { ...DEFAULT_PAIR_SETTINGS, ...base.settings, difficulty: world.difficulty, world: world.world, worldSpread: PAIR_WORLD_SPREAD, byoyomi: 0 };
  /** @type {Set<string>} */
  const used = new Set();
  const pairs = [pickPair(roster, rng, [5, 6], used)];
  if (kind === 'cup') {
    const family = [storyMemberId(roster, HANANE), storyMemberId(roster, YOSHIHIKO)];
    pairs.push(partner !== HANANE && family.every(Boolean) && rng.next() < FAMILY_RATE ? /** @type {string[]} */ (family) : pickPair(roster, rng, [2, 3, 4], used));
    pairs.push(pickPair(roster, rng, [3, 4, 5], used));
  }
  const players = Object.fromEntries(pairs.flat().map((id) => {
    const player = seasonPlayerOf(roster, id, settings, userLevel);
    return [id, { ...player, level: Math.min(MAX_CPU_LEVEL, player.level + pairRivalExtra(userLevel)) }];
  }));
  const run = {
    id: seed, kind, partner, settings, players,
    teams: [
      { id: OUR_TEAM, members: [USER_ID, partner], label: '' },
      ...pairs.map((members, index) => ({ id: `t${index + 1}`, members, label: pairLabel(players[members[0]], players[members[1]]) })),
    ],
    // 反対側の山。自分の準決勝が終わったときに勝ったほうが決まる。
    other: kind === 'cup' ? { teams: ['t2', 't3'], winner: '' } : null,
    round: 1, phase: 'play', pending: null, userGames: [], result: null, rng: 0,
  };
  setPending(run, rng);
  run.rng = rng.state;
  return { ...base, partner, run };
}

/** 自動で決める、2組の勝ったほう。 @param {any} run @param {string} a @param {string} b @param {{ next(): number }} rng */
const autoWinner = (run, a, b, rng) => (rng.next() < winProbability(averageRating(run, teamOf(run, a)), averageRating(run, teamOf(run, b))) ? a : b);

/** @returns {PairRecord} */
const emptyRecord = () => ({ games: 0, wins: 0, bestLinks: 0, minds: 0, cups: 0 });

/**
 * 1局の結果を記録する。もとの保存は書き換えない。
 * @param {any} state @param {'win' | 'loss'} outcome
 * @param {{ links?: number, minds?: number }} [team] この対局の連携の数と、読みが合った数
 * @returns {{ state: any, step: '' | 'final' | 'champion' | 'out' }}
 */
export function recordPairGame(state, outcome, { links = 0, minds = 0 } = {}) {
  const next = clone(state);
  const { run } = next;
  const { pending } = run;
  const win = outcome === 'win';
  const rng = createRng(run.rng);
  run.userGames.push({ round: run.round, teamId: pending.teamId, color: pending.color, win, links });
  const record = { ...emptyRecord(), ...next.records?.[run.partner] };
  record.games += 1;
  record.wins += win ? 1 : 0;
  record.bestLinks = Math.max(record.bestLinks, links);
  record.minds += minds;
  /** @type {'' | 'final' | 'champion' | 'out'} */
  let step = '';
  if (run.other && !run.other.winner) run.other.winner = autoWinner(run, run.other.teams[0], run.other.teams[1], rng);
  if (run.kind === 'cup' && win && run.round === 1) {
    run.round = 2;
    step = 'final';
    setPending(run, rng);
  } else {
    const champion = run.kind !== 'cup' ? '' : win ? OUR_TEAM : run.round === 2 ? pending.teamId : autoWinner(run, pending.teamId, run.other.winner, rng);
    run.phase = 'done';
    run.pending = null;
    run.result = { outcome: run.kind !== 'cup' ? outcome : win ? 'champion' : run.round === 2 ? 'runner-up' : 'semi-out', champion };
    step = run.kind === 'cup' && win ? 'champion' : win ? '' : 'out';
    if (step === 'champion') record.cups += 1;
  }
  run.rng = rng.state;
  next.records = { ...next.records, [run.partner]: record };
  return { state: next, step };
}

/**
 * 途中で難易度を変える(大会の世界をそろえる)。相手のLvを付け直す。
 * @param {any} state @param {{ difficulty: number, world: any, userLevel?: number }} change
 */
export function retunePair(state, { difficulty, world, userLevel = 20 }) {
  if (!state?.run) return state;
  const run = clone(state.run);
  const before = run.settings;
  run.settings = { ...before, difficulty, world };
  for (const player of Object.values(run.players)) {
    const extra = isRealWorld(before.world) && player.story === YOSHIHIKO ? pairRivalExtra(userLevel) : player.level - seasonLevelFor(player.rating, before, userLevel);
    player.level = isRealWorld(world) && player.story === YOSHIHIKO ? MAX_CPU_LEVEL
      : Math.min(MAX_CPU_LEVEL, Math.max(0, seasonLevelFor(player.rating, run.settings, userLevel) + extra));
  }
  return { ...state, run };
}

/** 相棒の呼び名。 @param {string} partner */
export const pairPartnerName = (partner) => (PARTNERS.find(({ id }) => id === partner) ?? PARTNERS[0]).short;

/**
 * 画面が読む形。
 * @param {any} state
 */
export function describePair(state) {
  const run = state?.run;
  if (!run) return null;
  const names = (team) => team.members.map((id) => (id === USER_ID ? 'あなた' : run.players[id]?.name ?? pairPartnerName(id)));
  const semi = run.userGames.find((game) => game.round === 1);
  const last = run.userGames.find((game) => game.round === 2);
  /** 準決勝・決勝で負けた組。 */
  const lost = new Set();
  if (semi) lost.add(semi.win ? 't1' : OUR_TEAM);
  if (run.other?.winner) lost.add(run.other.teams.find((id) => id !== run.other.winner));
  const champion = run.result?.champion ?? '';
  if (champion) for (const team of run.teams) if (team.id !== champion) lost.add(team.id);
  const inFinal = (id) => run.kind === 'cup' && ((id === OUR_TEAM && Boolean(semi?.win)) || (id === 't1' && semi?.win === false) || run.other?.winner === id);
  return {
    kind: run.kind,
    partner: run.partner,
    settings: run.settings,
    round: run.round,
    done: run.phase === 'done',
    result: run.result,
    pending: run.pending,
    last: last ?? semi ?? null,
    teams: run.teams.map((team) => ({
      id: team.id, label: team.label, names: names(team), you: team.id === OUR_TEAM,
      members: team.members.map((id) => ({ id, name: id === USER_ID ? 'あなた' : run.players[id]?.name ?? pairPartnerName(id), player: run.players[id] ?? null })),
      inFinal: Boolean(inFinal(team.id)), out: lost.has(team.id), champion: team.id === champion,
    })),
  };
}

/** 相棒ごとの記録。 @param {any} state @param {string} partner @returns {PairRecord} */
export const pairRecord = (state, partner) => ({ ...emptyRecord(), ...state?.records?.[partner] });

/** 保存を読む形にそろえる。読めなければ、はじめの形。 @param {any} data */
export function normalizePair(data) {
  const base = emptyPairState();
  if (!data || typeof data !== 'object' || data.version !== PAIR_VERSION) return base;
  const records = {};
  for (const { id } of PARTNERS) {
    const row = data.records?.[id];
    if (row && typeof row === 'object') records[id] = Object.fromEntries(Object.keys(emptyRecord()).map((key) => [key, Math.max(0, Math.floor(Number(row[key]) || 0))]));
  }
  const run = data.run && data.run.players && Array.isArray(data.run.teams) && (data.run.phase === 'done' || data.run.players[data.run.pending?.opponentId]) ? data.run : null;
  return {
    ...base, ...data, run, records,
    partner: PARTNERS.some(({ id }) => id === data.partner) ? data.partner : '',
    settings: { ...base.settings, ...(data.settings && typeof data.settings === 'object' ? data.settings : {}) },
  };
}

/** @param {Storage | null | undefined} storage */
export function loadPair(storage) {
  try {
    return normalizePair(JSON.parse(storage?.getItem(PAIR_KEY) ?? 'null'));
  } catch {
    return emptyPairState();
  }
}

/** @param {Storage | null | undefined} storage @param {any} state */
export function savePair(storage, state) {
  try {
    storage?.setItem(PAIR_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export { DEFAULT_PARTNER };
