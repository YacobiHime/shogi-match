// 詰将棋解答選手権(docs/design/jantama-reference-design.mdの21章)。
// あなたと4人で同じ詰将棋を同時に解き、3つの区間(早解き・連続・読み切り)の点を競う。
// 画面に依存しない処理: 部門と問題の選び方・相手の解く時間・区間の点と順位・記録の帯・自己ベストの保存。
// 相手の時間と間違いは大会のはじめに種から決め、区間の途中で変えない(D:4-9)。数字はどれも初期値(D:4-10)。

import { JISSEN_SET, LONG_TSUME_SET, TSUME_SET, ZUKOU_SET, problemById } from './problem-set.mjs';
import { createRng, gauss, pick } from '../events/ryuo/ryuo-random.mjs';
import { solveTimeText } from './problem-progress.mjs';

/** 区間の決まり。名前は撃奏ライブの区間を写さず、この大会の言葉(18章)。 */
export const CHAMP_SECTIONS = Object.freeze([
  Object.freeze({ id: 'speed', label: '早解き', rule: '解けた順に点が多い。間違えても指し直せる' }),
  Object.freeze({ id: 'streak', label: '連続', rule: '続けて正解するほど1問の点が上がる。間違えると0に戻る' }),
  Object.freeze({ id: 'exact', label: '読み切り', rule: '1問30点。1手でも間違えたら、その問題は0点' }),
]);

/**
 * 部門。slotsは区間ごとの問題の枠(pool: tsume・jissen・mix(詰将棋か実戦詰将棋)・long(9〜15手詰め)・zukou、plies: 手数の候補)。
 * 1区間の時間はlimitMs。hintは、やこび姫のヒントを使えるか(初級戦だけ)。
 */
export const CHAMP_DIVISIONS = Object.freeze([
  Object.freeze({
    id: 'beginner', label: '初級戦', note: '1〜5手詰め', limitMs: 180000, hint: true, seal: '初',
    slots: [
      [['tsume', [1]], ['tsume', [1]], ['tsume', [3]]],
      [['tsume', [3]], ['tsume', [3]], ['tsume', [3]]],
      [['tsume', [3]], ['tsume', [5]]],
    ],
  }),
  Object.freeze({
    id: 'general', label: '一般戦', note: '5〜15手詰め', limitMs: 480000, hint: false, seal: '般',
    // 早解きは短く、連続で9手へ、読み切りで長い手数(21-7)。
    slots: [
      [['mix', [5]], ['mix', [5]], ['mix', [7]]],
      [['mix', [7]], ['long', [9]], ['long', [9]]],
      [['long', [11]], ['long', [13, 15]]],
    ],
  }),
  Object.freeze({
    id: 'champion', label: 'チャンピオン戦', note: '実戦7手詰めと図巧', limitMs: 360000, hint: false, seal: '王',
    slots: [
      [['jissen', [7]], ['jissen', [7]], ['zukou', [9, 11]]],
      [['jissen', [7]], ['zukou', [13]], ['zukou', [13]]],
      [['zukou', [13, 15]], ['zukou', [15]]],
    ],
  }),
]);

export const champDivision = (id) => CHAMP_DIVISIONS.find((division) => division.id === id) ?? CHAMP_DIVISIONS[0];

/** 早解きの、解けた順の点(1番から)。 */
export const SPEED_ORDER_BONUS = Object.freeze([5, 3, 2, 1]);
/** 区間の順位のボーナス(1位から)。 */
export const SECTION_RANK_BONUS = Object.freeze([10, 6, 3, 1]);
/** 早解き・連続の1問の点のもと。連続は、これに続けて正解した数を掛ける。 */
export const BASE_POINTS = 10;
/** 読み切りの1問の点。 */
export const EXACT_POINTS = 30;
/** 相手が間違えたとき、その問題の時間をのばす割合(早解き・連続)。 */
export const CPU_WRONG_DELAY = 1.4;
/** 区間の始めの札を見せる長さ(押せば飛ばせる。G:4)。 */
export const SECTION_CARD_MS = 1200;

/** 問題の重さ(手数のほかの見つけにくさ)。 */
const SOURCE_WEIGHT = Object.freeze({ tsume: 1, jissen: 1.2, zukou: 2 });

/** 初級戦・一般戦の相手(架空の人)。speedは時間の倍率の幅、missは1問で間違える見込み。 */
export const AMATEURS = Object.freeze([
  Object.freeze({ id: 'a-sora', name: '森川そら', label: '研修会 C2', speed: [1.3, 1.5], miss: 0.12 }),
  Object.freeze({ id: 'a-riku', name: '新田りく', label: '研修会 D1', speed: [1.4, 1.6], miss: 0.12 }),
  Object.freeze({ id: 'a-yui', name: '浅野ゆい', label: '研修会 C1', speed: [1.3, 1.45], miss: 0.12 }),
  Object.freeze({ id: 'a-takumi', name: '早瀬たくみ', label: '研修会 D2', speed: [1.45, 1.6], miss: 0.12 }),
  Object.freeze({ id: 'a-okajima', name: '岡島正', label: '将棋道場の常連', speed: [1.7, 2], miss: 0.2 }),
  Object.freeze({ id: 'a-midori', name: '河原みどり', label: '将棋サークル', speed: [1.8, 2.2], miss: 0.2 }),
  Object.freeze({ id: 'a-sugimoto', name: '杉本健一', label: '詰将棋の愛好家', speed: [1.7, 1.9], miss: 0.2 }),
  Object.freeze({ id: 'a-noguchi', name: '野口春子', label: '町の将棋教室', speed: [1.8, 2.1], miss: 0.2 }),
]);

/** チャンピオン戦の相手。名簿がないときの棋士2人も架空の人。 */
export const CHAMPION_GUESTS = Object.freeze([
  Object.freeze({ id: 'yoshihiko', name: '天鷺善彦', label: '前回の優勝者', speed: [0.35, 0.35], miss: 0.01 }),
  Object.freeze({ id: 'hanane', name: '天鷺羽音', label: '四段', speed: [0.5, 0.5], miss: 0.04 }),
]);
const FALLBACK_PROS = Object.freeze([
  Object.freeze({ id: 'p-takeuchi', name: '竹内誠', label: '七段' }),
  Object.freeze({ id: 'p-fujisaki', name: '藤崎亮', label: '八段' }),
]);
const PRO_SPEED = Object.freeze([0.6, 0.8]);
const PRO_MISS = 0.05;

const between = (rng, [low, high]) => low + (high - low) * rng.next();

/** 枠に合う問題の候補。 */
function slotPool(pool, plies) {
  const sets = pool === 'tsume' ? [TSUME_SET] : pool === 'jissen' ? [JISSEN_SET] : pool === 'zukou' ? [ZUKOU_SET]
    : pool === 'long' ? [LONG_TSUME_SET] : [TSUME_SET, JISSEN_SET];
  return sets.flat().filter((problem) => plies.includes(problem.plies));
}

/**
 * 部門の問題を区間ごとに選ぶ。同じ大会で同じ問題は出さない。区間の中は手数の短い順。
 * @param {string} divisionId
 * @param {{ next: () => number }} rng
 * @returns {string[][]}
 */
export function pickChampProblems(divisionId, rng) {
  const used = new Set();
  return champDivision(divisionId).slots.map((slots) => slots
    .map(([pool, plies]) => {
      const source = pool === 'mix' ? (rng.next() < 0.5 ? 'tsume' : 'jissen') : pool;
      const candidates = slotPool(source, plies).filter((problem) => !used.has(problem.id));
      const chosen = pick(rng, candidates.length ? candidates : slotPool(pool === 'mix' ? 'mix' : source, plies));
      used.add(chosen.id);
      return chosen;
    })
    .sort((a, b) => a.plies - b.plies)
    .map((problem) => problem.id));
}

/**
 * チャンピオン戦の棋士2人。名簿があれば、善彦・羽音・あなたを除いてレーティングの高い2人。
 * @param {{ players?: Record<string, { id: string, name: string, rating?: number, dan?: string, retired?: boolean }> } | null | undefined} roster
 */
function championPros(roster) {
  const members = Object.values(roster?.players ?? {})
    .filter((member) => member && typeof member.name === 'string' && !member.retired
      && !['hanane', 'yoshihiko', 'user'].includes(member.id))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 2)
    .map((member) => ({ id: `r-${member.id}`, name: member.name, label: member.dan || '棋士' }));
  return members.length === 2 ? members : FALLBACK_PROS;
}

/** 相手の1問の時間(ミリ秒。間違いの分は含めない)。 */
export function cpuSolveMs(problem, speed, rng) {
  const weight = SOURCE_WEIGHT[problem.source] ?? 1;
  const noise = Math.exp(gauss(rng) * 0.35);
  return Math.round((8000 + problem.plies * 9000) * weight * speed * noise);
}

/**
 * 大会を作る。相手と、相手が各問題を解き終える時刻(区間の始めから)をここで決める。
 * @param {{ division: string, seed?: number, playerName?: string, roster?: any }} options
 */
export function createChampRun({ division, seed = Date.now(), playerName = 'あなた', roster = null }) {
  const def = champDivision(division);
  const rng = createRng(seed);
  const problems = pickChampProblems(def.id, rng);
  const guests = def.id === 'champion'
    ? [...CHAMPION_GUESTS, ...championPros(roster).map((pro) => ({ ...pro, speed: PRO_SPEED, miss: PRO_MISS }))]
    : [...AMATEURS].map((person) => ({ person, key: rng.next() })).sort((a, b) => a.key - b.key).slice(0, 4).map(({ person }) => person);
  const opponents = guests.map((guest) => ({ id: guest.id, name: guest.name, label: guest.label, speed: between(rng, guest.speed), miss: guest.miss }));
  const cpu = Object.fromEntries(opponents.map((opponent) => [opponent.id, problems.map((ids, sectionIndex) => {
    const section = CHAMP_SECTIONS[sectionIndex].id;
    let clock = 0;
    return ids.map((id) => {
      const problem = problemById(id);
      const wrong = rng.next() < opponent.miss;
      const base = cpuSolveMs(problem, opponent.speed, rng);
      const ms = section === 'exact' && wrong ? Math.round(base * 0.8) : Math.round(base * (wrong ? CPU_WRONG_DELAY : 1));
      clock += ms;
      return { ms: clock, wrong, result: section === 'exact' && wrong ? 'failed' : 'solved' };
    });
  })]));
  return {
    version: 1,
    division: def.id,
    seed,
    playerName: playerName || 'あなた',
    problems,
    players: [{ id: 'you', name: playerName || 'あなた', label: 'あなた', you: true }, ...opponents.map(({ id, name, label }) => ({ id, name, label, you: false }))],
    cpu,
    user: problems.map((ids) => ids.map(() => null)),
  };
}

/**
 * あなたの1問の結果を残す(新しい大会を返す)。
 * @param {ReturnType<typeof createChampRun>} run
 * @param {number} sectionIndex
 * @param {number} problemIndex
 * @param {{ result: 'solved' | 'failed' | 'skipped', ms: number, wrongs?: number, hint?: boolean }} entry
 */
export function recordChampAnswer(run, sectionIndex, problemIndex, entry) {
  const user = run.user.map((list) => [...list]);
  const limit = champDivision(run.division).limitMs;
  user[sectionIndex][problemIndex] = { result: entry.result, ms: Math.min(limit, Math.max(0, Math.round(entry.ms))), wrong: (entry.wrongs ?? 0) > 0, hint: Boolean(entry.hint) };
  return { ...run, user };
}

/** 1人の区間の問題ごとの結果(elapsedMsまでに起きたものだけ。nullはまだ)。 */
function playerEvents(run, playerId, sectionIndex, elapsedMs) {
  const limit = champDivision(run.division).limitMs;
  const until = Math.min(elapsedMs, limit);
  const list = playerId === 'you' ? run.user[sectionIndex] : run.cpu[playerId]?.[sectionIndex] ?? [];
  return list.map((event) => (event && event.ms <= until ? event : null));
}

/**
 * 区間の1人ごとの点。elapsedMsは区間の始めからの時間(区間が終わったあとはInfinityでよい)。
 * @returns {{ id: string, points: number, marks: (string | null)[], cells: { points: number, order: number | null, streak: number }[] }[]}
 */
export function sectionPoints(run, sectionIndex, elapsedMs = Infinity) {
  const section = CHAMP_SECTIONS[sectionIndex].id;
  const events = Object.fromEntries(run.players.map((player) => [player.id, playerEvents(run, player.id, sectionIndex, elapsedMs)]));
  const count = run.problems[sectionIndex].length;
  // 早解きの解けた順(同じ時刻は同じ順)。
  const orders = Array.from({ length: count }, (_, index) => run.players
    .map((player) => events[player.id][index])
    .filter((event) => event?.result === 'solved')
    .map((event) => event.ms)
    .sort((a, b) => a - b));
  return run.players.map((player) => {
    let streak = 0;
    let points = 0;
    const marks = [];
    const cells = events[player.id].map((event, index) => {
      if (!event) {
        marks.push(null);
        return { points: 0, order: null, streak: 0 };
      }
      if (event.result !== 'solved') {
        streak = 0;
        marks.push(event.result === 'skipped' ? 'skip' : 'miss');
        return { points: 0, order: null, streak: 0 };
      }
      let value;
      let order = null;
      if (section === 'speed') {
        order = orders[index].indexOf(event.ms) + 1;
        value = BASE_POINTS + (SPEED_ORDER_BONUS[order - 1] ?? 0);
      } else if (section === 'streak') {
        streak = event.wrong ? 1 : streak + 1;
        value = BASE_POINTS * streak;
      } else {
        value = EXACT_POINTS;
      }
      if (event.hint) value = Math.floor(value / 2);
      points += value;
      marks.push('solved');
      return { points: value, order, streak };
    });
    return { id: player.id, points, marks, cells };
  });
}

/** 点の順位(同じ点は同じ順位)。 */
const rankOf = (points, list) => 1 + list.filter((other) => other > points).length;

/** 区間の順位のボーナスを足した区間の結果(区間が終わってから)。 */
export function sectionResult(run, sectionIndex) {
  const rows = sectionPoints(run, sectionIndex);
  const all = rows.map((row) => row.points);
  return rows.map((row) => {
    const rank = rankOf(row.points, all);
    return { ...row, rank, bonus: SECTION_RANK_BONUS[rank - 1] ?? 0 };
  });
}

/**
 * いまの合計(終わった区間はボーナスも入れる。いまの区間はelapsedMsまで)。点の多い順。
 * @param {ReturnType<typeof createChampRun>} run
 * @param {number} sectionIndex いまの区間(3なら全部終わった)
 * @param {number} [elapsedMs]
 */
export function champStandings(run, sectionIndex, elapsedMs = 0) {
  const totals = Object.fromEntries(run.players.map((player) => [player.id, 0]));
  for (let index = 0; index < Math.min(sectionIndex, CHAMP_SECTIONS.length); index += 1) {
    for (const row of sectionResult(run, index)) totals[row.id] += row.points + row.bonus;
  }
  const current = sectionIndex < CHAMP_SECTIONS.length ? sectionPoints(run, sectionIndex, elapsedMs) : [];
  for (const row of current) totals[row.id] += row.points;
  const all = Object.values(totals);
  return run.players
    .map((player) => {
      const now = current.find((row) => row.id === player.id);
      return { ...player, total: totals[player.id], rank: rankOf(totals[player.id], all), marks: now?.marks ?? [] };
    })
    .sort((a, b) => b.total - a.total || (a.you ? -1 : b.you ? 1 : 0));
}

/**
 * 終わったあとの結果。順位・合計・区間ごとの点とボーナス。
 * @param {ReturnType<typeof createChampRun>} run
 */
export function champFinal(run) {
  const sections = CHAMP_SECTIONS.map((_, index) => sectionResult(run, index));
  const standings = champStandings(run, CHAMP_SECTIONS.length);
  const rows = standings.map((player) => ({
    ...player,
    sections: sections.map((rows) => {
      const row = rows.find((item) => item.id === player.id);
      return { points: row.points, bonus: row.bonus, rank: row.rank };
    }),
  }));
  const you = rows.find((row) => row.you);
  const solved = run.user.flat().filter((event) => event?.result === 'solved').length;
  return { rows, you, rank: you.rank, total: you.total, solved, count: run.user.flat().length };
}

/**
 * 記録の帯: 区間ごとに、だれがいつ解いたか(または間違えたか・飛ばしたか)。
 * @returns {{ section: string, label: string, limitMs: number, lanes: { id: string, name: string, you: boolean, events: { index: number, ms: number, result: string }[] }[] }[]}
 */
export function champTimeline(run) {
  const limitMs = champDivision(run.division).limitMs;
  return CHAMP_SECTIONS.map((section, sectionIndex) => ({
    section: section.id,
    label: section.label,
    limitMs,
    lanes: run.players.map((player) => ({
      id: player.id,
      name: player.name,
      you: Boolean(player.you),
      events: playerEvents(run, player.id, sectionIndex, Infinity)
        .map((event, index) => (event ? { index, ms: event.ms, result: event.result } : null))
        .filter((event) => event !== null),
    })),
  }));
}

/** 解けなかった問題(記録の帯から解き直す)。 */
export function unsolvedProblems(run) {
  return run.problems.flatMap((ids, sectionIndex) => ids
    .map((id, problemIndex) => ({ id, sectionIndex, problemIndex, event: run.user[sectionIndex][problemIndex] }))
    .filter(({ event }) => event?.result !== 'solved'))
    .map(({ id, sectionIndex, problemIndex }) => ({ id, sectionIndex, problemIndex }));
}

/**
 * 解けたときのほめる一言(何が良かったかを言う。D:5-4)。
 * @param {ReturnType<typeof createChampRun>} run
 * @param {number} sectionIndex
 * @param {number} problemIndex
 * @param {number} solveMs その問題だけにかかった時間
 */
export function champPraise(run, sectionIndex, problemIndex, solveMs) {
  const problem = problemById(run.problems[sectionIndex][problemIndex]);
  const time = `${problem?.plies ?? ''}手詰めを${solveTimeText(solveMs)}`;
  const event = run.user[sectionIndex][problemIndex];
  const cell = sectionPoints(run, sectionIndex, event?.ms ?? Infinity).find((row) => row.id === 'you')?.cells[problemIndex];
  const section = CHAMP_SECTIONS[sectionIndex].id;
  if (section === 'speed' && cell?.order === 1) return `${time}。いちばんに解けたよ！`;
  if (section === 'streak' && (cell?.streak ?? 0) >= 2) return `${time}。${cell.streak}問続けて正解、1問${cell.points}点だよ！`;
  if (section === 'exact') return `${time}。1手も間違えずに読み切ったね！`;
  return `${time}。解けたね！`;
}

/** 相手が解いた・間違えた知らせ(小さく出す)。 */
export function cpuNotice(name, result) {
  return result === 'solved' ? `${name}が解けた` : `${name}が間違えた`;
}

// 部門ごとの自己ベストと優勝の回数は、大会の選択の札でも読むので軽いモジュールに分けた。
export { TSUME_CHAMP_KEY, loadChampRecord, noteChampResult, saveChampRecord } from './tsume-champ-record.mjs';

/**
 * 賞状を渡すか(3位まで)と、賞状に書くこと。賞状そのものはseason-award.mjsのtsumeAward。
 * @param {ReturnType<typeof createChampRun>} run
 * @param {ReturnType<typeof champFinal>} final
 * @param {number} runNo 何回目の大会か(賞状のid)
 */
export function champAwardInput(run, final, runNo) {
  if (final.rank > 3) return null;
  const def = champDivision(run.division);
  const prize = final.rank === 1 ? '優勝' : final.rank === 2 ? '準優勝' : '第3位';
  const grade = final.rank === 1 ? (def.id === 'champion' ? 'gold' : 'red') : def.id === 'champion' ? 'silver' : 'fight';
  return { runNo, division: def.id, divisionLabel: def.label, seal: def.seal, prize, grade, total: final.total, solved: final.solved, count: final.count };
}
