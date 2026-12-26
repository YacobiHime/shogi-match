// 羽音との因縁を期をまたいで積む(docs/design/tournament-design.mdの「大会の強化：点検と案」の案C、実装は「案Cの決めたこと」)。
// 竜王戦の組・順位戦のクラス・タイトルを、どちらが先に上がったかを期の終わりに書きとめ、通算成績と一緒に札にする。
// 羽音の台詞は新しく書かない。いまある台詞(ryuo-story.mjsのHANANE_LINES)を、成績と立場で選ぶだけ(物語の筋はユーザーが考える)。
// 節目の場面は台本のファイル(src/story/scenes/ryuo-rival-<節目>.md)があるときだけ出す。台本はユーザーが書く。

import { HANANE, HANANE_LINES } from './ryuo/ryuo-story.mjs';
import { careerSummary, junniClassOf } from './ryuo/ryuo-league.mjs';

export const HANANE_RIVALRY_KEY = 'yacobihime:shogi-match:hanane-rivalry:v1';

/** 竜王戦の組の段(小さいほど上)。竜王は0。 */
const RYUO_STEPS = Object.freeze([6, 5, 4, 3, 2, 1, 0]);
/** 順位戦のクラス(下から)。 */
const JUNNI_STEPS = Object.freeze(['C2', 'C1', 'B2', 'B1', 'A', 'meijin']);
const JUNNI_NAMES = Object.freeze({ C2: 'C級2組', C1: 'C級1組', B2: 'B級2組', B1: 'B級1組', A: 'A級', meijin: '名人' });
const ryuoName = (step) => (step === 0 ? '竜王' : `${step}組`);

/**
 * 節目。sceneは台本のファイルの名前。台本がまだなければ場面は出ない(ユーザーが書いてから入れる)。
 * whenは、場面を出すところ(before: 羽音と当たる対局の前、result: 期の結果)。
 */
export const RIVALRY_MILESTONES = Object.freeze([
  Object.freeze({ id: 'first-meet', label: 'はじめて当たる', when: 'before', scene: 'ryuo-rival-first-meet' }),
  Object.freeze({ id: 'series', label: '番勝負で当たる', when: 'before', scene: 'ryuo-rival-series' }),
  Object.freeze({ id: 'hanane-ryuo', label: '羽音が先に竜王になる', when: 'result', scene: 'ryuo-rival-hanane-ryuo' }),
  Object.freeze({ id: 'user-ryuo', label: 'あなたが先に竜王になる', when: 'result', scene: 'ryuo-rival-user-ryuo' }),
]);

/** @returns {{ ryuo: { user: Record<string, number>, hanane: Record<string, number> }, junni: { user: Record<string, number>, hanane: Record<string, number> }, seen: string[] }} */
export const emptyRivalry = () => ({ ryuo: { user: {}, hanane: {} }, junni: { user: {}, hanane: {} }, seen: [] });

const numberMap = (value) => Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).filter(([, no]) => Number.isFinite(no)));

export function loadRivalry(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(HANANE_RIVALRY_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return emptyRivalry();
    return {
      ryuo: { user: numberMap(parsed.ryuo?.user), hanane: numberMap(parsed.ryuo?.hanane) },
      junni: { user: numberMap(parsed.junni?.user), hanane: numberMap(parsed.junni?.hanane) },
      seen: Array.isArray(parsed.seen) ? parsed.seen.filter((id) => typeof id === 'string') : [],
    };
  } catch {
    return emptyRivalry();
  }
}

export function saveRivalry(storage, rivalry) {
  try {
    storage?.setItem(HANANE_RIVALRY_KEY, JSON.stringify(rivalry));
  } catch {
    // 保存できない環境では、その場かぎり。
  }
}

/** 段を書きとめる。上がった段より下の段も、まだなければ同じ期に着いたことにする(飛び級も「先に上がった」に数える)。 */
function reach(map, steps, step, no) {
  const index = steps.indexOf(step);
  if (index < 0) return map;
  const next = { ...map };
  for (const key of steps.slice(0, index + 1)) if (!Number.isFinite(next[key])) next[key] = no;
  return next;
}

/**
 * 竜王戦の期の終わりに、あなたと羽音の組を書きとめる。名簿は期を進めたあとのもの。
 * @param {ReturnType<typeof emptyRivalry>} rivalry
 * @param {{ roster: any, no: number, userGroup: number, userChampion: boolean }} at
 */
export function noteRyuoRivalry(rivalry, { roster, no, userGroup, userChampion }) {
  const hanane = Object.values(roster?.players ?? {}).find((member) => member?.story === HANANE);
  const userStep = userChampion ? 0 : userGroup;
  const hananeStep = hanane ? (roster.holder === hanane.id ? 0 : hanane.group) : null;
  return {
    ...rivalry,
    ryuo: {
      user: reach(rivalry.ryuo.user, RYUO_STEPS, userStep, no),
      hanane: hananeStep === null ? rivalry.ryuo.hanane : reach(rivalry.ryuo.hanane, RYUO_STEPS, hananeStep, no),
    },
  };
}

/**
 * 名人戦の期の終わりに、あなたと羽音の順位戦のクラスを書きとめる。名簿は期を進めたあとのもの。
 * @param {ReturnType<typeof emptyRivalry>} rivalry
 * @param {{ roster: any, no: number, userClass: string | null }} at
 */
export function noteJunniRivalry(rivalry, { roster, no, userClass }) {
  const hanane = Object.values(roster?.players ?? {}).find((member) => member?.story === HANANE);
  const hananeClass = hanane ? junniClassOf(roster?.junni ?? null, hanane.id) : null;
  return {
    ...rivalry,
    junni: {
      user: userClass ? reach(rivalry.junni.user, JUNNI_STEPS, userClass, no) : rivalry.junni.user,
      hanane: hananeClass ? reach(rivalry.junni.hanane, JUNNI_STEPS, hananeClass, no) : rivalry.junni.hanane,
    },
  };
}

/**
 * どちらが先に上がったか。両方が着いた段のうち、いちばん上の段で比べる。片方しか着いていなければ、その人が先。
 * @returns {{ step: string, name: string, first: 'user' | 'hanane' | 'same', userNo: number | null, hananeNo: number | null } | null}
 */
function raceOf(record, steps, nameOf) {
  const keys = [...steps].reverse().map(String);
  const top = keys.find((key) => Number.isFinite(record.user[key]) || Number.isFinite(record.hanane[key]));
  if (!top || top === String(steps[0])) return null;
  const userNo = record.user[top] ?? null;
  const hananeNo = record.hanane[top] ?? null;
  const first = userNo === null ? 'hanane' : hananeNo === null ? 'user' : userNo < hananeNo ? 'user' : hananeNo < userNo ? 'hanane' : 'same';
  return { step: top, name: nameOf(top), first, userNo, hananeNo };
}

const raceText = (race, label) => {
  if (!race) return '';
  const who = race.first === 'user' ? 'あなた' : race.first === 'hanane' ? '羽音' : '同じ期';
  const no = race.first === 'hanane' ? race.hananeNo : race.userNo;
  return race.first === 'same' ? `${label}の${race.name}には同じ期に上がった（第${no}期）` : `${label}の${race.name}には${who}が先に上がった（第${no}期）`;
};

/**
 * 羽音との因縁の札。羽音が名簿にいなければnull。
 * @param {{ roster: any, rivalry: ReturnType<typeof emptyRivalry>, userGroup: number, userChampion: boolean, userRyuoTitles?: number, userClass?: string | null }} input
 */
export function rivalryView({ roster, rivalry, userGroup, userChampion, userRyuoTitles = 0, userClass = null }) {
  const hanane = Object.values(roster?.players ?? {}).find((member) => member?.story === HANANE);
  if (!hanane) return null;
  const vs = roster.vsUser?.[hanane.id] ?? null;
  const wins = vs?.wins ?? 0;
  const losses = vs?.losses ?? 0;
  const games = wins + losses;
  const byEvent = [['ryuo', '竜王戦'], ['meijin', '名人戦'], ['today', '今日の対局']]
    .map(([event, label]) => ({ label, ...(vs?.byEvent?.[event] ?? { wins: 0, losses: 0 }) }))
    .filter(({ wins: w, losses: l }) => w + l > 0);
  const streak = vs?.streak ?? 0;
  const career = careerSummary(roster, hanane);
  const hananeRyuo = roster.holder === hanane.id;
  const userStep = userChampion ? 0 : userGroup;
  const hananeStep = hananeRyuo ? 0 : hanane.group;
  const hananeClass = junniClassOf(roster.junni ?? null, hanane.id);
  // 立場: 竜王戦の組で比べる(竜王が上)。同じ組なら通算成績。
  const rank = userStep < hananeStep ? 'user' : hananeStep < userStep ? 'hanane' : 'same';
  const record = wins > losses ? 'user' : losses > wins ? 'hanane' : 'even';
  const ahead = rank === 'same' ? record : rank;
  const races = [
    raceText(raceOf(rivalry.ryuo, RYUO_STEPS, (key) => ryuoName(Number(key))), '竜王戦'),
    raceText(raceOf(rivalry.junni, JUNNI_STEPS, (key) => JUNNI_NAMES[key]), '順位戦'),
  ].filter(Boolean);
  return {
    id: hanane.id,
    name: hanane.name,
    games,
    record: games ? `${wins}勝${losses}敗` : 'まだ対戦していない',
    byEvent: byEvent.map(({ label, wins: w, losses: l }) => `${label} ${w}勝${l}敗`),
    streak: streak >= 2 ? `あなたが${streak}連勝中` : streak <= -2 ? `羽音が${-streak}連勝中` : '',
    ryuo: { user: ryuoName(userStep), hanane: ryuoName(hananeStep) },
    junni: { user: userClass ? JUNNI_NAMES[userClass] ?? '' : '', hanane: hananeClass ? JUNNI_NAMES[hananeClass] ?? '' : '' },
    titles: {
      hanane: career.held.length ? career.held.join('・') : career.totalTitles ? `通算${career.totalTitles}期` : 'なし',
      user: userChampion ? `竜王（通算${Math.max(1, userRyuoTitles)}期）` : userRyuoTitles ? `竜王通算${userRyuoTitles}期` : 'なし',
    },
    races,
    ahead,
    line: rivalryLine({ games, rank, record }),
  };
}

/**
 * 札に添える羽音の一言。いまある台詞から、立場と成績で選ぶ(新しく書かない)。
 * 組(竜王を含む)であなたが上なら「ここまで来たんだね」、羽音が上なら「今日も、勝つつもりで来たよ」。
 * 同じ組なら通算成績で、羽音が負け越していれば「今度は、私が勝つよ」。まだ当たっていなければ名乗り。
 * @param {{ games: number, rank: 'user' | 'hanane' | 'same', record: 'user' | 'hanane' | 'even' }} standing
 */
export function rivalryLine({ games, rank, record }) {
  if (!games) return HANANE_LINES.first[1];
  if (rank === 'user') return HANANE_LINES.champion[0];
  if (rank === 'hanane') return HANANE_LINES.againAhead[1];
  if (record === 'user') return HANANE_LINES.againGrudge[1];
  return HANANE_LINES.againAhead[0];
}

/**
 * まだ見ていない節目のうち、台本のファイルがあるもの(hasSceneで調べる)。
 * @param {ReturnType<typeof emptyRivalry>} rivalry
 * @param {{ when: 'before' | 'result', firstMeet?: boolean, series?: boolean, hananeRyuoFirst?: boolean, userRyuoFirst?: boolean }} moment
 * @param {(id: string) => boolean} hasScene
 */
export function dueRivalryScene(rivalry, moment, hasScene) {
  const hit = {
    'first-meet': Boolean(moment.firstMeet),
    series: Boolean(moment.series),
    'hanane-ryuo': Boolean(moment.hananeRyuoFirst),
    'user-ryuo': Boolean(moment.userRyuoFirst),
  };
  return RIVALRY_MILESTONES.find((milestone) => milestone.when === moment.when && hit[milestone.id]
    && !rivalry.seen.includes(milestone.id) && hasScene(milestone.scene)) ?? null;
}

/** 節目の場面を見た印。 */
export function markRivalrySeen(rivalry, id) {
  return rivalry.seen.includes(id) ? rivalry : { ...rivalry, seen: [...rivalry.seen, id] };
}

/**
 * 竜王の節目。どちらが先に竜王になったかを、書きとめた記録から決める(同じ期なら、どちらでもない)。
 * 見た印(seen)と組み合わせるので、場面は1回だけ出る。
 * @param {ReturnType<typeof emptyRivalry>} rivalry
 */
export function ryuoMilestones(rivalry) {
  const user = rivalry.ryuo.user['0'];
  const hanane = rivalry.ryuo.hanane['0'];
  return {
    hananeRyuoFirst: Number.isFinite(hanane) && !(Number.isFinite(user) && user <= hanane),
    userRyuoFirst: Number.isFinite(user) && !(Number.isFinite(hanane) && hanane <= user),
  };
}
