/**
 * 相棒（docs/design/jantama-reference-design.mdの11章）。
 *
 * 選んだ相棒が、対局の勝負どころと結果の窓で一言かける。
 * 相棒は、助けの中身を変える(ここぞ。docs/design/partner-help-design.md)。助けの回数は変えない。絆が深まっても、助けは強くならない。
 * はじめはやこび姫（今のまま。掛け声を足さない）。羽音・百花は出会うと選べる。
 * CPUとの対局を相棒と指し終えるたびに絆が深まり、絆の段（Lv1〜5）で掛け声が増える。
 */

export const PARTNER_KEY = 'yacobihime:shogi-match:partner:v1';

/** やこび姫は相棒の札にいるが、掛け声を足さない(今の助言のまま)。 */
export const DEFAULT_PARTNER = 'yakobihime';

export const PARTNERS = Object.freeze([
  Object.freeze({
    id: 'yakobihime',
    name: 'やこび姫',
    short: 'やこび姫',
    meet: 'はじめから一緒',
    sees: 'いつもの助言で、一緒に指す',
    help: '次の1手を見せる',
    voice: null,
  }),
  Object.freeze({
    id: 'hanane',
    name: '天鷺羽音',
    short: '羽音',
    meet: '高校の団体戦に出るか、大会で羽音と指すと出会える',
    sees: '読み筋を見ている',
    help: '詰みがあるかを答える',
    voice: 'hanane',
  }),
  Object.freeze({
    id: 'momoka',
    name: '桜乃百花',
    short: '百花',
    meet: '高校の団体戦に出ると出会える',
    sees: '気持ちを見ている',
    help: '相手の狙いを見せる',
    voice: 'momoka',
  }),
]);

/** 絆の段のしきい値(Lv1〜5)。 */
export const BOND_LEVELS = Object.freeze([0, 5, 15, 30, 50]);
/** 大会向けの一言が出る段。 */
export const TOURNAMENT_LINE_LEVEL = 4;
/** これより短く終わった対局は、絆に数えない(すぐ投了して稼がない)。 */
export const MIN_BOND_PLIES = 10;

/**
 * last: 最後のCPUとの対局(ホームの相棒が話題にする。docs/design/jantama-reference-design.mdの22-4)。
 * @typedef {{ at: number, outcome: 'win' | 'loss' | 'draw', mate: number, god: number, feat: string }} PartnerLastGame
 * @typedef {{ selected: string, met: Record<string, boolean>, bonds: Record<string, number>, last?: PartnerLastGame | null }} PartnerState
 */

/** @returns {PartnerState} */
export function emptyPartnerState() {
  return { selected: DEFAULT_PARTNER, met: {}, bonds: {}, last: null };
}

/** @param {string} id */
export function partnerEntry(id) {
  return PARTNERS.find((p) => p.id === id) ?? PARTNERS[0];
}

/** @param {PartnerState} state @param {string} id */
export function partnerUnlocked(state, id) {
  return id === DEFAULT_PARTNER || Boolean(state?.met?.[id]);
}

/** @param {number} points 絆の点 */
export function bondLevel(points) {
  const p = Math.max(0, Math.floor(Number(points) || 0));
  let level = 1;
  BOND_LEVELS.forEach((min, index) => { if (p >= min) level = index + 1; });
  return level;
}

/**
 * 絆の段と、次の段までの進み具合。
 * @param {number} points
 */
export function bondView(points) {
  const p = Math.max(0, Math.floor(Number(points) || 0));
  const level = bondLevel(p);
  const from = BOND_LEVELS[level - 1];
  const next = BOND_LEVELS[level] ?? null;
  return {
    level,
    points: p,
    next,
    rest: next === null ? 0 : next - p,
    progress: next === null ? 1 : (p - from) / (next - from),
  };
}

/**
 * 出会いを記録する。高校の団体戦に出ると羽音・百花、大会で羽音と指すと羽音。
 * @param {PartnerState} state
 * @param {{ teamSchool?: boolean, playedHanane?: boolean }} seen
 * @returns {{ state: PartnerState, fresh: string[] }}
 */
export function meetPartners(state, { teamSchool = false, playedHanane = false } = {}) {
  const ids = [];
  if (teamSchool || playedHanane) ids.push('hanane');
  if (teamSchool) ids.push('momoka');
  const fresh = ids.filter((id) => !state.met?.[id]);
  if (!fresh.length) return { state, fresh };
  const met = { ...state.met };
  for (const id of fresh) met[id] = true;
  return { state: { ...state, met }, fresh };
}

/**
 * 高校の団体戦に出たことがあるか(今の大会か、終えた大会)。
 * @param {any} career team-battle.mjsのloadTeamBattleの形
 */
export function enteredSchoolTeam(career) {
  if (career?.current?.format === 'school') return true;
  return Array.isArray(career?.history) && career.history.some((h) => h?.format === 'school');
}

/**
 * 相棒を選ぶ。まだ出会っていない相棒は選べない(そのまま返す)。
 * @param {PartnerState} state @param {string} id
 */
export function choosePartner(state, id) {
  if (!PARTNERS.some((p) => p.id === id) || !partnerUnlocked(state, id)) return state;
  return { ...state, selected: id };
}

/**
 * この対局で話す相棒。やこび姫のとき・相手がその相棒のときはnull(今の助言のまま。絆も増えない)。
 * @param {PartnerState} state
 * @param {{ opponentStory?: string }} [match] opponentStory: 相手の物語の人物のid(ryuo-story.mjsのHANANEなど)
 * @returns {string | null}
 */
export function activePartner(state, { opponentStory = '' } = {}) {
  const id = state?.selected;
  if (!id || id === DEFAULT_PARTNER || !partnerUnlocked(state, id)) return null;
  if (opponentStory && opponentStory === id) return null;
  return id;
}

/**
 * 相棒と指し終えた対局を絆に数える。指し終えると+1、勝てば+1、大会の1局ならさらに+1。ペア将棋で一緒に指した対局は、その2倍。
 * @param {PartnerState} state
 * @param {{ partner: string | null, plies: number, won: boolean, tournament?: boolean, pair?: boolean }} game
 */
export function recordPartnerGame(state, { partner, plies, won, tournament = false, pair = false }) {
  if (!partner || partner === DEFAULT_PARTNER || !(plies >= MIN_BOND_PLIES)) {
    return { state, gained: 0, before: null, after: null, levelUp: false };
  }
  const beforePoints = state.bonds?.[partner] ?? 0;
  const gained = (1 + (won ? 1 : 0) + (tournament ? 1 : 0)) * (pair ? 2 : 1);
  const afterPoints = beforePoints + gained;
  const before = bondView(beforePoints);
  const after = bondView(afterPoints);
  return {
    state: { ...state, bonds: { ...state.bonds, [partner]: afterPoints } },
    gained,
    before,
    after,
    levelUp: after.level > before.level,
  };
}

/**
 * 最後のCPUとの対局を1つだけ残す(ホームの相棒の「最近の対局」。22-4)。10手未満の対局は残さない。
 * @param {PartnerState} state
 * @param {{ at: number, outcome: string, plies: number, mate?: number, god?: number, feat?: string }} game
 * @returns {PartnerState}
 */
export function rememberLastGame(state, { at, outcome, plies, mate = 0, god = 0, feat = '' }) {
  if (!(plies >= MIN_BOND_PLIES) || !['win', 'loss', 'draw'].includes(outcome)) return state;
  return {
    ...state,
    last: {
      at: Math.floor(Number(at) || 0),
      outcome: /** @type {'win' | 'loss' | 'draw'} */ (outcome),
      mate: Math.max(0, Math.floor(Number(mate) || 0)),
      god: Math.max(0, Math.floor(Number(god) || 0)),
      feat: typeof feat === 'string' ? feat : '',
    },
  };
}

/** 保存から読んだ最後の対局を確かめる。 */
function readLastGame(value) {
  if (!value || typeof value !== 'object') return null;
  const at = Math.floor(Number(value.at));
  if (!Number.isFinite(at) || at <= 0 || !['win', 'loss', 'draw'].includes(value.outcome)) return null;
  return {
    at,
    outcome: value.outcome,
    mate: Math.max(0, Math.floor(Number(value.mate) || 0)),
    god: Math.max(0, Math.floor(Number(value.god) || 0)),
    feat: typeof value.feat === 'string' ? value.feat : '',
  };
}

/**
 * やこびノートの「相棒」の札。
 * @param {PartnerState} state
 */
export function partnerCards(state) {
  return PARTNERS.map((p) => {
    const unlocked = partnerUnlocked(state, p.id);
    const bond = p.id === DEFAULT_PARTNER ? null : bondView(state.bonds?.[p.id] ?? 0);
    return {
      id: p.id,
      name: p.name,
      short: p.short,
      sees: p.sees,
      help: p.help,
      meet: p.meet,
      unlocked,
      selected: state.selected === p.id || (!partnerUnlocked(state, state.selected) && p.id === DEFAULT_PARTNER),
      bond,
      // 絆の場面は、Lv5で場所だけ開く(中身はユーザーが書く。11章)。
      sceneOpen: Boolean(bond && bond.level >= 5),
    };
  });
}

/** @param {Storage | null | undefined} storage @returns {PartnerState} */
export function loadPartner(storage) {
  try {
    const raw = storage?.getItem(PARTNER_KEY);
    if (!raw) return emptyPartnerState();
    const parsed = JSON.parse(raw);
    const base = emptyPartnerState();
    const met = parsed?.met && typeof parsed.met === 'object' ? parsed.met : {};
    const bonds = {};
    if (parsed?.bonds && typeof parsed.bonds === 'object') {
      for (const [id, value] of Object.entries(parsed.bonds)) {
        const n = Math.floor(Number(value));
        if (Number.isFinite(n) && n > 0) bonds[id] = n;
      }
    }
    const state = { ...base, met: { ...met }, bonds, last: readLastGame(parsed?.last) };
    const selected = typeof parsed?.selected === 'string' ? parsed.selected : DEFAULT_PARTNER;
    return choosePartner(state, selected);
  } catch {
    return emptyPartnerState();
  }
}

/** @param {Storage | null | undefined} storage @param {PartnerState} state */
export function savePartner(storage, state) {
  try {
    storage?.setItem(PARTNER_KEY, JSON.stringify(state));
  } catch {
    // 保存できなくても遊べる。
  }
}
