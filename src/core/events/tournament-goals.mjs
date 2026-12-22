// 大会の「棋士人生の目標」(docs/design/tournament-design.mdの「決めたこと（2026-12-11）」の案D)。
// 竜王戦・名人戦・二冠の3つの道に段を並べ、越えた段に判子を押す。値は竜王戦と名人戦のキャリアから決める(新しく数えるものはない)。
// 画面と暦に依存しない。判子の記録(越えた段のid)だけを保存する。

export const TOURNAMENT_GOALS_KEY = 'yacobihime:shogi-match:tournament-goals:v1';

const MEIJIN_ORDER = Object.freeze(['C2', 'C1', 'B2', 'B1', 'A', 'meijin']);
const meijinRank = (cls) => Math.max(0, MEIJIN_ORDER.indexOf(cls));

/**
 * 段の目録。goalは「次の段」として出す言葉。
 * @type {readonly { id: string, label: string, short: string, tiers: readonly { id: string, label: string, goal: string }[] }[]}
 */
export const GOAL_TRACKS = Object.freeze([
  Object.freeze({
    id: 'ryuo', label: '竜王戦', short: '竜王戦の道',
    tiers: Object.freeze([
      ...[5, 4, 3, 2, 1].map((group) => Object.freeze({ id: `ryuo-g${group}`, label: `${group}組`, goal: `${group}組へ昇級` })),
      Object.freeze({ id: 'ryuo-challenger', label: '挑戦者', goal: '竜王に挑戦' }),
      Object.freeze({ id: 'ryuo-title', label: '竜王', goal: '竜王になる' }),
      Object.freeze({ id: 'ryuo-eternal', label: '永世竜王', goal: '永世竜王（連続5期か通算7期）' }),
    ]),
  }),
  Object.freeze({
    id: 'meijin', label: '名人戦', short: '名人戦の道',
    tiers: Object.freeze([
      Object.freeze({ id: 'meijin-C1', label: 'C級1組', goal: 'C級1組へ昇級' }),
      Object.freeze({ id: 'meijin-B2', label: 'B級2組', goal: 'B級2組へ昇級' }),
      Object.freeze({ id: 'meijin-B1', label: 'B級1組', goal: 'B級1組へ昇級' }),
      Object.freeze({ id: 'meijin-A', label: 'A級', goal: 'A級へ昇級' }),
      Object.freeze({ id: 'meijin-challenger', label: '挑戦者', goal: '名人に挑戦' }),
      Object.freeze({ id: 'meijin-title', label: '名人', goal: '名人になる' }),
      Object.freeze({ id: 'meijin-eternal', label: '永世名人', goal: '永世名人（通算5期）' }),
    ]),
  }),
  Object.freeze({
    id: 'double', label: '二冠', short: '二冠の道',
    tiers: Object.freeze([
      Object.freeze({ id: 'double', label: '竜王・名人', goal: '竜王と名人を同時に持つ' }),
      Object.freeze({ id: 'double-eternal', label: '永世二冠', goal: '永世竜王と永世名人' }),
    ]),
  }),
]);

const ALL_TIERS = GOAL_TRACKS.flatMap((track) => track.tiers.map((tier) => ({ ...tier, track: track.id })));
/** 段のidから段(と道)。 */
export const goalTier = (id) => ALL_TIERS.find((tier) => tier.id === id) ?? null;

/**
 * いまのキャリアで越えている段のid。記録(marks)にある段は、組が下がっても越えたままにする。
 * @param {{ ryuo?: any, meijin?: any }} careers 竜王戦のキャリア(ryuo-career.mjs)と名人戦のキャリア(meijin.mjsのcreateMeijinCareerの形)
 * @returns {Set<string>}
 */
export function reachedGoals({ ryuo = null, meijin = null } = {}) {
  const done = new Set();
  if (ryuo) {
    const best = Number(ryuo.bestGroup) || 6;
    for (const group of [5, 4, 3, 2, 1]) if (best <= group) done.add(`ryuo-g${group}`);
    if ((ryuo.challenges ?? 0) > 0 || (ryuo.titles ?? 0) > 0) done.add('ryuo-challenger');
    if ((ryuo.titles ?? 0) > 0) done.add('ryuo-title');
    if (ryuo.eternal) done.add('ryuo-eternal');
  }
  if (meijin) {
    const best = meijinRank(meijin.best);
    ['C1', 'B2', 'B1', 'A'].forEach((cls) => { if (best >= meijinRank(cls)) done.add(`meijin-${cls}`); });
    const challenged = (meijin.history ?? []).some((entry) => entry?.outcome === 'challenger' || entry?.outcome === 'meijin');
    if (challenged || (meijin.titles ?? 0) > 0) done.add('meijin-challenger');
    if ((meijin.titles ?? 0) > 0) done.add('meijin-title');
    if (meijin.eternal) done.add('meijin-eternal');
  }
  // 二冠は、竜王と名人を同時に持っていること(竜王戦は防衛の期、名人戦は前の期の結果が名人)。
  const meijinHolder = meijin?.history?.at(-1)?.next === 'meijin';
  if (ryuo?.champion && meijinHolder) done.add('double');
  if (ryuo?.eternal && meijin?.eternal) done.add('double-eternal');
  return done;
}

/**
 * 3つの道の進み具合。越えた段・次の段・まだの段(名前だけ見せる。D:5-1)。
 * @param {{ ryuo?: any, meijin?: any, marks?: string[] }} input
 */
export function tournamentGoals({ ryuo = null, meijin = null, marks = [] } = {}) {
  const reached = reachedGoals({ ryuo, meijin });
  for (const id of marks ?? []) if (goalTier(id)) reached.add(id);
  const tracks = GOAL_TRACKS.map((track) => {
    const nextIndex = track.tiers.findIndex((tier) => !reached.has(tier.id));
    const tiers = track.tiers.map((tier, index) => ({
      id: tier.id, label: tier.label, goal: tier.goal,
      state: reached.has(tier.id) ? 'done' : index === nextIndex ? 'next' : 'todo',
    }));
    const cleared = tiers.filter((tier) => tier.state === 'done').length;
    const next = nextIndex >= 0 ? tiers[nextIndex] : null;
    return { id: track.id, label: track.label, short: track.short, tiers, cleared, total: tiers.length, next, done: next === null };
  });
  return { tracks, reached: [...reached] };
}

/**
 * 入口の「この期の目標」の下に出す1行。例: 「次は4組へ昇級（竜王戦の道 1/8）」。道を全部越えていれば、その道の言葉。
 * @param {ReturnType<typeof tournamentGoals>} goals
 * @param {'ryuo' | 'meijin'} trackId
 */
export function nextGoalLine(goals, trackId) {
  const track = goals?.tracks?.find((item) => item.id === trackId);
  if (!track) return '';
  if (!track.next) return `${track.short}をすべて越えた（${track.cleared}/${track.total}）`;
  return `次は${track.next.goal}（${track.short} ${track.cleared}/${track.total}）`;
}

/**
 * 新しく越えた段(記録にない段)と、それを足した記録。棋界ニュースを作るときに呼び、記録を保存する。
 * @param {{ ryuo?: any, meijin?: any, marks?: string[] }} input
 * @returns {{ crossed: { id: string, label: string, goal: string, track: string }[], marks: string[] }}
 */
export function crossGoals({ ryuo = null, meijin = null, marks = [] } = {}) {
  const known = new Set(marks ?? []);
  const reached = reachedGoals({ ryuo, meijin });
  const crossed = ALL_TIERS.filter((tier) => reached.has(tier.id) && !known.has(tier.id));
  return {
    crossed: crossed.map(({ id, label, goal, track }) => ({ id, label, goal, track })),
    marks: [...known, ...crossed.map((tier) => tier.id)],
  };
}

/** 判子の記録を読む。なければnull。 */
export function loadGoalMarks(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(TOURNAMENT_GOALS_KEY) ?? 'null');
    return Array.isArray(parsed?.marks) ? parsed.marks.filter((id) => typeof id === 'string' && goalTier(id)) : null;
  } catch {
    return null;
  }
}

export function saveGoalMarks(storage, marks) {
  try {
    storage?.setItem(TOURNAMENT_GOALS_KEY, JSON.stringify({ marks: [...new Set(marks)] }));
  } catch {
    // 保存できなくても遊べる。
  }
}

/**
 * 判子の記録を読む。はじめて(記録がない)なら、いままでに越えた段を判子なしで記録する
 * (前からの記録で、判子がまとめて押されないように)。
 * @param {Storage | null | undefined} storage
 * @param {{ ryuo?: any, meijin?: any }} careers
 */
export function ensureGoalMarks(storage, careers) {
  const marks = loadGoalMarks(storage);
  if (marks) return marks;
  const initial = [...reachedGoals(careers)];
  saveGoalMarks(storage, initial);
  return initial;
}
