// 棋士の1年(docs/design/pro-year-design.md)。新四段として4月1日から1年度を過ごし、カレンダーの対局日に、
// 八大タイトルと一般棋戦の対局を指す。棋戦の1回り(期)は年度をまたぐので、期ごとに段階(予選・本戦・リーグ・番勝負)と
// 時期を持ち、日付の順に進める。プレイヤーの対局の日が来たら止まり、記録を待つ。画面・保存の仕組みに依存しない。
// 名簿(棋士の世界)は読むだけで書き戻さない(竜王戦・名人戦の期とは別の暦。docs/design/meijin-design.mdの13章の案B)。

import { LADDER_VERSION, evenLevelFromV3, evenWorldSettings, seasonLevelMoverFromV3 } from '../ai/level-ladder.mjs';
import { PLAY_TRAITS } from '../events/play-traits.mjs';
import { createRng, pick } from '../events/ryuo/ryuo-random.mjs';
import { simulateMemberGame } from '../events/ryuo/ryuo-simulation.mjs';
import { proAutoChance, simulateProAutoGame } from './pro-auto-game.mjs';
import { matchBracket } from '../events/ryuo/ryuo-stages.mjs';
import { stageVenue } from '../match/match-stage.mjs';
import { pickGameStyle } from '../events/ryuo/ryuo-repertoire.mjs';
import { HANANE, YOSHIHIKO, hananeBeforeLine } from '../events/ryuo/ryuo-story.mjs';
import { MAX_CPU_LEVEL, isRealWorld, recommendedWorldLevel, worldCpuLevel, worldRating } from '../events/ryuo/ryuo-strength.mjs';
import { CLASS_RULES } from '../events/meijin.mjs';
import { GEAR, STUDY_SIZE, STUDY_TEXT, gameFee, gearPrep, nextGear, prizeOf, studyDaysBetween, studyDaysOfMonth, studyHananeLine } from './pro-life.mjs';
import { repertoireText } from '../events/ryuo/ryuo-repertoire.mjs';
import {
  CONDITION_DEFAULT, CONDITION_LABELS, WEEK_ACTIONS, autoActions, clampCondition, conditionAfterGame, conditionHintBonus,
  GOAL_DEFS, GOAL_PICK, WEIGHTS, goalStamp, prepCap, researched, starsFor, weekNumber, weekRange, weekSlots,
} from './pro-week.mjs';
import {
  FESTIVAL_EVENTS, KIGOU_BOOK_MAX, KIGOU_FANS, SHIDOU_FANS, SIMUL_FANS, festivalDays, festivalFee, kigouWords, shidouGuest, simulGuests, simulPartners, talkFans,
} from './pro-festival.mjs';
import { AVATAR_GAINS, avatarView, emptyAvatar, gainAvatar, gainsText, mergeGains } from './pro-avatar.mjs';
import { KAISETSU_FANS, WORKS, workDef, workOffers, workReward, workScoreText } from './pro-work.mjs';
import {
  INTERVIEW_FANS, NEWS_WEIGHT, RECORD_KINDS, buildNews, fanLettersBetween, interviewFor, isStreakMark, isWinsMark, nextLetter, recordRanking, recordValueText, yearHeadlines,
} from './pro-news.mjs';
import { careerRoad, danFor, nextDanHint, ryuoGroupAfter } from './pro-career.mjs';
import { careerCoachLine, careerGoalsFrom, crossedTiers } from './pro-milestones.mjs';
import { originText } from './pro-year-origin.mjs';
import {
  ETERNAL_RULES, applyTitleResult, crownsLabel, emptyTitleRecord, eternalProgress, eternalRuleText, isTitleWin, seriesStatusText,
  titleCoachLine, titleKind, titleResultText,
} from './pro-title.mjs';
import { hananeBeatId, hananeLostId, keyMoveId, rivalFullsetId, isStreakSceneMark, yoshihikoBeatId, yoshihikoLostId, proYearRival, queueProYearScene, rivalRecordText, rivalResultText, careerYears, rotateScene, seriesNightId, seriesShape } from './pro-year-story.mjs';
import {
  BOND_DEFS, BOND_MEET, BOND_ROLES, BOND_SMALL, addBond, bondLevel, bondNext, emptyBonds, hasPerk, markBondScene, peerPerk, pickPeople, roleOf,
} from './pro-bonds.mjs';

export const PRO_YEAR_KEY = 'yacobihime:shogi-match:pro-year:v1';
/** プレイヤーのid(名簿の'user'と同じ)。 */
export const PRO_USER_ID = 'user';

/**
 * 棋戦の定義(3章の4)。月は、期の始まりの年度の4月を0として数える(12は翌年度の4月)。
 * 段階の形: blocks(予選のブロック。size人のトーナメントがblocks個、各ブロックの優勝者が次へ)、knockout(トーナメント)、
 * league(総当たり。groups組)、series(番勝負。needで勝ち)、junni(順位戦。プレイヤーのクラス)、groups(竜王戦の組)。
 */
export const PRO_EVENTS = Object.freeze([
  {
    id: 'eio', name: '叡王戦', short: '叡王', color: '#a9c1d9', kind: 'title',
    stages: [
      { id: 'q', label: '段位別予選', type: 'blocks', size: 8, blocks: 12, from: 2, to: 8 },
      { id: 'main', label: '本戦トーナメント', type: 'knockout', size: 16, from: 9, to: 11 },
      { id: 'title', label: '叡王戦五番勝負', type: 'series', need: 3, from: 12, to: 14, title: true },
    ],
  },
  {
    id: 'meijin', name: '名人戦', short: '名人', color: '#c39bd3', kind: 'title',
    stages: [
      { id: 'junni', label: '順位戦', type: 'junni', from: 2, to: 11 },
      { id: 'title', label: '名人戦七番勝負', type: 'series', need: 4, from: 12, to: 14, title: true, twoDay: true },
    ],
  },
  {
    id: 'kisei', name: '棋聖戦', short: '棋聖', color: '#82e0aa', kind: 'title',
    stages: [
      { id: 'q1', label: '一次予選', type: 'blocks', size: 8, blocks: 8, from: 1, to: 5 },
      { id: 'q2', label: '二次予選', type: 'blocks', size: 4, blocks: 8, from: 6, to: 9 },
      { id: 'main', label: '決勝トーナメント', type: 'knockout', size: 16, from: 10, to: 13 },
      { id: 'title', label: '棋聖戦五番勝負', type: 'series', need: 3, from: 14, to: 15, title: true },
    ],
  },
  {
    id: 'oi', name: '王位戦', short: '王位', color: '#85c1e9', kind: 'title',
    stages: [
      { id: 'q', label: '予選', type: 'blocks', size: 8, blocks: 8, from: 3, to: 9 },
      { id: 'league', label: '挑戦者決定リーグ', type: 'league', size: 6, groups: 2, groupNames: ['紅組', '白組'], from: 10, to: 13 },
      { id: 'playoff', label: '挑戦者決定戦', type: 'series', need: 1, from: 14, to: 14 },
      { id: 'title', label: '王位戦七番勝負', type: 'series', need: 4, from: 15, to: 17, title: true, twoDay: true },
    ],
  },
  {
    id: 'oza', name: '王座戦', short: '王座', color: '#f7dc6f', kind: 'title',
    stages: [
      { id: 'q1', label: '一次予選', type: 'blocks', size: 8, blocks: 8, from: 4, to: 8 },
      { id: 'q2', label: '二次予選', type: 'blocks', size: 4, blocks: 4, from: 9, to: 11 },
      { id: 'main', label: '挑戦者決定トーナメント', type: 'knockout', size: 16, from: 12, to: 16 },
      { id: 'title', label: '王座戦五番勝負', type: 'series', need: 3, from: 17, to: 18, title: true },
    ],
  },
  {
    id: 'ryuo', name: '竜王戦', short: '竜王', color: '#f1948a', kind: 'title',
    stages: [
      { id: 'ranking', label: 'ランキング戦', type: 'groups', size: 16, from: 8, to: 14 },
      { id: 'main', label: '決勝トーナメント', type: 'knockout', size: 8, from: 14, to: 16 },
      { id: 'title', label: '竜王戦七番勝負', type: 'series', need: 4, from: 18, to: 20, title: true, twoDay: true },
    ],
  },
  {
    id: 'osho', name: '王将戦', short: '王将', color: '#f0b27a', kind: 'title',
    stages: [
      { id: 'q1', label: '一次予選', type: 'blocks', size: 8, blocks: 6, from: 9, to: 12 },
      { id: 'q2', label: '二次予選', type: 'blocks', size: 4, blocks: 3, from: 12, to: 16 },
      { id: 'league', label: '挑戦者決定リーグ', type: 'league', size: 7, groups: 1, groupNames: ['王将リーグ'], from: 16, to: 19 },
      { id: 'title', label: '王将戦七番勝負', type: 'series', need: 4, from: 21, to: 23, title: true, twoDay: true },
    ],
  },
  {
    id: 'kio', name: '棋王戦', short: '棋王', color: '#76d7c4', kind: 'title',
    stages: [
      { id: 'q', label: '予選', type: 'blocks', size: 8, blocks: 8, from: 0, to: 1 },
      { id: 'main', label: '挑戦者決定トーナメント', type: 'knockout', size: 16, from: 2, to: 8 },
      { id: 'title', label: '棋王戦五番勝負', type: 'series', need: 3, from: 10, to: 11, title: true },
    ],
  },
  {
    id: 'nhk', name: 'NHK杯', short: 'NHK杯', color: '#e6b0aa', kind: 'open', broadcast: true,
    stages: [
      { id: 'q', label: '予選', type: 'blocks', size: 8, blocks: 8, from: 5, to: 9 },
      { id: 'main', label: '本戦トーナメント', type: 'knockout', size: 32, from: 12, to: 23, broadcast: true },
    ],
  },
  {
    id: 'asahi', name: '朝日杯', short: '朝日杯', color: '#f5cba7', kind: 'open',
    stages: [
      { id: 'q1', label: '一次予選', type: 'blocks', size: 8, blocks: 8, from: 2, to: 5 },
      { id: 'q2', label: '二次予選', type: 'blocks', size: 4, blocks: 4, from: 6, to: 8 },
      { id: 'main', label: '本戦トーナメント', type: 'knockout', size: 16, from: 9, to: 10 },
    ],
  },
  {
    id: 'shinjin', name: '新人王戦', short: '新人王', color: '#abebc6', kind: 'open', young: true,
    stages: [
      { id: 'main', label: 'トーナメント', type: 'knockout', size: 16, from: 0, to: 5, young: true },
      { id: 'final', label: '決勝三番勝負', type: 'series', need: 2, from: 6, to: 6 },
    ],
  },
  {
    id: 'jt', name: 'JT杯', short: 'JT杯', color: '#aed6f1', kind: 'open', invitational: true,
    stages: [
      { id: 'main', label: 'トーナメント', type: 'knockout', size: 8, from: 2, to: 7, invitational: true },
    ],
  },
]);
export const proEvent = (id) => PRO_EVENTS.find((event) => event.id === id) ?? null;

/** 画面の言葉(U:4。羽音は敬語と「！」なし)。 */
export const PRO_YEAR_TEXT = Object.freeze({
  entrySub: PLAY_TRAITS['pro-year'],
  lead: '新四段として4月1日から1年間を戦うよ！ カレンダーの対局日に、12の棋戦へ挑もうね。',
  goal: '予選を勝ち抜き、タイトル戦の舞台へ',
  hananeEntry: '私も今年から四段だよ。同じ予選からのスタートだね。上で待ってるから。',
  // 奨励会から四段になってデビューする入口(18章)。羽音は奨励会で先に四段になっている。
  entrySubShoreikai: (date) => `奨励会から、${date}にデビュー`,
  leadShoreikai: '三段リーグを抜けた新四段として歩み出すよ！ カレンダーの対局日に、12の棋戦を指していこうね。',
  hananeEntryShoreikai: '三段リーグ、抜けてきたんだ。ちょっと待ってたよ。ここからは同じ四段だね。',
  autoNote: '分身があなたの棋力で代わりに指してくれるよ。早く進むけど、この局は自分で指せないし、レーティングにも入らないからね。',
  game: '目の前の1局に集中だよ！ いってらっしゃい！',
  bigGame: 'ここを勝てば次の舞台が見えてくる大一番！ 落ち着いていこうね！',
  titleGame: 'いよいよタイトル戦の舞台だね！ ここまで登ってきたんだよ！',
  // 防衛戦(19-3の9)。
  titleDefense: '防衛戦だね！ 挑戦者の勢いはすごいけど、いつもの将棋でどっしり受け止めよう！',
  yearDone: '1年間おつかれさま！ 次の年度も、いっしょに勝ち上がろうね！',
  yearDoneTitle: 'タイトルをつかんだ1年だね！ 来年度は防衛戦と、さらなる上を目指そう！',
  noMore: '今年度の対局はぜんぶ終わったよ。年度の終わりまで進めようね！',
});
/** タイトル(番勝負のある棋戦)。 */
export const TITLE_EVENTS = Object.freeze(PRO_EVENTS.filter((event) => event.kind === 'title').map((event) => event.id));

// ---- 日付(UTC。曜日も本物の暦)

const pad = (value) => String(value).padStart(2, '0');
const toDate = (text) => new Date(`${text}T00:00:00Z`);
const fromDate = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
export const addDays = (text, days) => {
  const date = toDate(text);
  date.setUTCDate(date.getUTCDate() + days);
  return fromDate(date);
};
export const weekdayOf = (text) => toDate(text).getUTCDay();
const WEEKDAYS = Object.freeze(['日', '月', '火', '水', '木', '金', '土']);
/** 「6月12日(木)」。 */
export const dateLabel = (text) => {
  const date = toDate(text);
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日(${WEEKDAYS[date.getUTCDay()]})`;
};
/** その日を含む年度(4月はじまり)。 */
export const fiscalYearOf = (text) => {
  const date = toDate(text);
  return date.getUTCMonth() >= 3 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
};
/** 期の始まりの年度baseから数えたk番目の月の1日。 */
function monthStart(base, offset) {
  const total = 3 + offset;
  return `${base + Math.floor(total / 12)}-${pad((total % 12) + 1)}-01`;
}
function monthEnd(base, offset) {
  return addDays(monthStart(base, offset + 1), -1);
}
/** 平日に寄せる(土曜は金曜、日曜は月曜)。 */
function weekday(text) {
  const day = weekdayOf(text);
  if (day === 6) return addDays(text, -1);
  if (day === 0) return addDays(text, 1);
  return text;
}
/** 次の平日(翌日から)。 */
function nextWeekday(text) {
  let day = addDays(text, 1);
  while (weekdayOf(day) === 0 || weekdayOf(day) === 6) day = addDays(day, 1);
  return day;
}
/** 日曜に寄せる(NHK杯の放送)。 */
function sunday(text) {
  const day = weekdayOf(text);
  return addDays(text, day === 0 ? 0 : 7 - day);
}
/** 年度の最後の日。 */
export const yearEnd = (fy) => `${fy + 1}-03-31`;
export const yearStart = (fy) => `${fy}-04-01`;

// ---- 棋士

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** 名簿の棋士を、この1年の写しにする(小さく)。 */
function copyMember(member) {
  return {
    id: member.id,
    name: member.name,
    kind: member.kind,
    dan: member.dan,
    group: member.group ?? 6,
    rating: member.rating,
    age: member.age,
    story: member.story ?? null,
    style: member.style ?? null,
    repertoire: member.repertoire ?? null,
    character: member.character ?? null,
    career: careerFromRoster(member),
  };
}

/**
 * 棋士の1年を始める前の、その棋士の通算(名簿の通算の勝ち負け・タイトルの期数。25章)。
 * 年度が替わるたびに、その年度の勝ち負けを足す(startNextYear)。タイトル・棋戦優勝は期が終わったときに足す(closeCycle)。
 */
function careerFromRoster(member) {
  const titles = Object.fromEntries(Object.entries(member?.titleCounts ?? {}).filter(([, count]) => Number(count) > 0).map(([id, count]) => [id, Number(count)]));
  if (Number(member?.ryuo) > 0) titles.ryuo = Number(member.ryuo);
  return { w: Number(member?.record?.total?.wins) || 0, l: Number(member?.record?.total?.losses) || 0, titles, cups: {} };
}

const pros = (state) => Object.values(state.players).filter((member) => member.kind === 'pro' && member.id !== PRO_USER_ID);
const byRating = (list) => [...list].sort((a, b) => b.rating - a.rating || String(a.id).localeCompare(String(b.id)));
const isRookie = (member) => member.dan === '四段';

// ---- 期と段階

/** 期の段階の時期(その期の始まりの年度baseから)。 */
function stageWindow(cycle, stageDef) {
  return { start: monthStart(cycle.base, stageDef.from), end: monthEnd(cycle.base, stageDef.to) };
}

/** プレイヤーが出られる棋戦か(JT杯は招待なのでタイトル保持者だけ。新人王戦は六段まで)。 */
function eligible(state, event) {
  if (event.invitational) return Object.values(state.titles).includes(PRO_USER_ID);
  if (event.young) return ['四段', '五段', '六段'].includes(state.players[PRO_USER_ID]?.dan ?? '四段');
  return true;
}

/** 期のid。 */
const cycleId = (event, base) => `${event}-${base}`;

/** 期を作る(まだ段階は始めない)。プレイヤーが出るのは、デビューの日より後に始まった期だけ(3章の3)。 */
function makeCycle(state, event, base) {
  const first = stageWindow({ base }, event.stages[0]);
  return {
    id: cycleId(event.id, base),
    event: event.id,
    base,
    stage: -1,
    stages: [],
    holder: null,
    champion: null,
    done: false,
    withUser: first.start >= state.debut && eligible(state, event),
    entry: first.start >= state.debut ? Math.min(state.user.seeds?.[event.id] ?? 0, event.stages.length - 1) : null,
  };
}

/** 段階に出す棋士の数(予選のブロックは人数×ブロック数)。 */
const stageSize = (def) => (def.type === 'blocks' ? def.size * def.blocks : def.type === 'league' ? def.size * (def.groups ?? 1) : def.size ?? 0);

/** 期のこれまでの段階に出た棋士。 */
const cycleUsed = (cycle) => new Set(cycle.stages.flatMap((stage) => stage.entrants ?? []));

/**
 * 段階の出場者。最初の段階は、上の段階のシードに回す強い棋士を除いた、下のほうの棋士(新四段はシードにしない)。
 * あとの段階は、前の段階の勝ち上がりと、まだ出ていない強い棋士(タイトル保持者は番勝負で待つので除く)。
 */
function stageEntrants(state, cycle, index, previous, rng) {
  const event = proEvent(cycle.event);
  const def = event.stages[index];
  const holder = event.kind === 'title' ? cycle.holder : null;
  // 段階を始めるときのタイトル保持者は、挑戦者決定の段階に出ない(番勝負で待つ。19-3の1)。
  const holderNow = event.kind === 'title' ? state.titles[event.id] ?? null : null;
  const userIn = cycle.withUser && cycle.entry === index && holderNow !== PRO_USER_ID;
  // 羽音はプレイヤーと同じ日にデビューするので、デビュー前に始まった期には出ない。
  // 奨励会から秋にデビューするときは、先に四段になった羽音はその年度の4月1日から出る(18章。rivalDebut)。
  const beforeDebut = stageWindow(cycle, event.stages[0]).start < (state.rivalDebut ?? state.debut);
  const all = pros(state).filter((member) => member.id !== holder && member.id !== holderNow && !(beforeDebut && member.story === HANANE));
  if (def.young) {
    const young = all.filter((member) => member.age <= 26 && ['四段', '五段', '六段'].includes(member.dan));
    const pickList = byRating(young).slice(0, def.size - (userIn ? 1 : 0)).map((member) => member.id);
    return userIn ? [PRO_USER_ID, ...pickList] : pickList;
  }
  if (def.invitational) {
    const holders = new Set(Object.values(state.titles).filter(Boolean));
    const invited = byRating(all.filter((member) => holders.has(member.id))).map((member) => member.id);
    for (const member of byRating(all)) {
      if (invited.length >= def.size) break;
      if (!invited.includes(member.id)) invited.push(member.id);
    }
    const userInvited = holders.has(PRO_USER_ID) && cycle.withUser;
    return userInvited ? [PRO_USER_ID, ...invited.slice(0, def.size - 1)] : invited.slice(0, def.size);
  }
  if (def.type === 'groups') {
    // 竜王戦の組: 組ごとに16人(多い組は強い順から。プレイヤーの組にはプレイヤー)。
    const groups = {};
    for (let group = 1; group <= 6; group += 1) {
      const members = byRating(all.filter((member) => (member.group ?? 6) === group));
      const userGroup = userIn && state.user.group === group;
      const ids = members.slice(0, def.size - (userGroup ? 1 : 0)).map((member) => member.id);
      groups[group] = userGroup ? [...ids, PRO_USER_ID] : ids;
    }
    return groups;
  }
  if (def.type === 'junni') return null;
  const size = stageSize(def);
  if (index === 0) {
    // 上の段階のシードに回す数だけ、強い棋士を残す(新四段は残さない)。
    const reserve = event.stages.slice(1).reduce((sum, later) => sum + (later.type === 'series' ? 0 : Math.max(0, stageSize(later) - qualifierCount(event.stages[event.stages.indexOf(later) - 1]))), 0);
    const strong = new Set(byRating(all.filter((member) => !isRookie(member))).slice(0, reserve).map((member) => member.id));
    const pool = byRating(all.filter((member) => !strong.has(member.id))).reverse();
    const chosen = pool.slice(0, size - (userIn ? 1 : 0)).map((member) => member.id);
    // 羽音(新四段)は、プレイヤーと同じ年のデビューなので、いつも予選から出る。
    const hanane = all.find((member) => member.story === HANANE);
    if (hanane && !chosen.includes(hanane.id) && !strong.has(hanane.id)) chosen[chosen.length - 1] = hanane.id;
    return shuffle(rng, userIn ? [PRO_USER_ID, ...chosen] : chosen);
  }
  const used = cycleUsed(cycle);
  const seeds = byRating(all.filter((member) => !used.has(member.id))).slice(0, Math.max(0, size - previous.length - (userIn ? 1 : 0))).map((member) => member.id);
  return [...previous, ...(userIn ? [PRO_USER_ID] : []), ...seeds];
}

/** 段階の勝ち上がりの数。 */
function qualifierCount(def) {
  if (!def) return 0;
  if (def.type === 'blocks') return def.blocks;
  if (def.type === 'league') return def.groups ?? 1;
  if (def.type === 'groups') return 8;
  return 1;
}

function shuffle(rng, list) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng.next() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/** 段階の回戦の日(時期の中に均等に。平日。NHK杯の本戦は日曜の放送)。 */
function roundDates(window, rounds, { broadcast = false, spacing = 0 } = {}) {
  const span = Math.max(1, (toDate(window.end) - toDate(window.start)) / 86400000);
  return Array.from({ length: rounds }, (_, index) => {
    const offset = spacing ? Math.min(span, index * spacing) : Math.floor(((index + 0.5) * span) / rounds);
    const date = addDays(window.start, offset);
    return broadcast ? sunday(date) : weekday(date);
  });
}

/**
 * タイトル戦の挑戦者(前の段階の勝ち上がり)。保持者と同じなら、前の段階でその人と最後に指した相手(決勝の相手。
 * リーグなら2位)を繰り上げる(19-3の2)。
 */
function challengerOf(state, previousStage, holder) {
  const first = previousStage?.winners?.[0] ?? null;
  if (!first || first !== holder) return first;
  if (previousStage.type === 'league') {
    const rows = previousStage.groups.flatMap((group) => leagueRows(state, group)).filter((row) => row.id !== holder);
    return rows[0]?.id ?? null;
  }
  const games = (previousStage.rounds ?? []).flat().map((id) => state.games[id]).filter((game) => game?.winner && [game.a, game.b].includes(holder));
  const last = games.at(-1);
  if (last) return last.a === holder ? last.b : last.a;
  const history = (previousStage.blocks ?? []).flatMap((block) => block.history ?? []).filter((row) => row.slice(0, 2).includes(holder));
  const row = history.at(-1);
  return row ? (row[0] === holder ? row[1] : row[0]) : null;
}

/**
 * 年度の替わりに、終わった期を片づける(24章)。棋戦ごとに、いちばん新しい終わった期は残す
 * (防衛戦・決勝のあとも、その期の表と番勝負の星を見返せるように)。残す期の対局は番勝負の局だけ
 * (星と観戦のため。トーナメントの勝ち負けはブロックの歩みに残る)。それより前の終わった期は、前の年度の期のほかは消す。
 * @param {any} state
 */
function pruneFinishedCycles(state) {
  const latestDone = {};
  for (const cycle of Object.values(state.cycles)) {
    if (!cycle.done) continue;
    const kept = latestDone[cycle.event];
    if (!kept || cycle.base > kept.base) latestDone[cycle.event] = cycle;
  }
  const keep = new Set(Object.values(latestDone).map((cycle) => cycle.id));
  for (const [id, cycle] of Object.entries(state.cycles)) {
    if (cycle.done && cycle.base < state.fy - 1 && !keep.has(id)) delete state.cycles[id];
  }
  for (const [id, game] of Object.entries(state.games)) {
    const cycle = state.cycles[game.cycle];
    if (!cycle) {
      delete state.games[id];
      continue;
    }
    if (!cycle.done || game.date >= yearStart(state.fy)) continue;
    const series = cycle.stages?.[game.stage]?.type === 'series';
    if (!(keep.has(cycle.id) && series)) delete state.games[id];
  }
}

/** 段階を始める(出場者と回戦の日を決め、最初の回戦の対局を作る)。 */
function startStage(state, cycle, index, rng) {
  const event = proEvent(cycle.event);
  const def = event.stages[index];
  const previousStage = index > 0 ? cycle.stages[index - 1] ?? null : null;
  // 挑戦者決定の途中で自分が保持者になったら、前の段階を勝ち上がっていても次の段階には出ない(19-3の1)。
  const userHolds = event.kind === 'title' && state.titles[event.id] === PRO_USER_ID;
  const previous = (previousStage?.winners ?? []).filter((id) => def.title || !(userHolds && id === PRO_USER_ID));
  const window = stageWindow(cycle, def);
  // 前の段階が長引いて、時期の始めを過ぎてから始まるときは、翌日からにする(過ぎた日に対局を置かない)。
  if (window.start <= state.date) {
    window.start = addDays(state.date, 1);
    if (window.end <= window.start) window.end = addDays(window.start, 14);
  }
  const stage = { index, id: def.id, type: def.type, label: def.label, start: window.start, end: window.end, rounds: [], winners: [], done: false };
  cycle.stage = index;
  cycle.stages[index] = stage;
  if (def.type === 'blocks' || def.type === 'knockout' || def.type === 'groups') {
    const entrants = stageEntrants(state, cycle, index, previous, rng);
    if (def.type === 'groups') {
      stage.blocks = Object.entries(entrants).map(([group, ids]) => ({ name: `${group}組`, alive: shuffle(rng, ids), group: Number(group) }));
    } else if (def.type === 'blocks') {
      const ids = entrants;
      stage.blocks = Array.from({ length: def.blocks }, (_, block) => ({ name: `${String.fromCharCode(65 + block)}ブロック`, alive: ids.slice(block * def.size, (block + 1) * def.size) }));
    } else {
      stage.blocks = [{ name: '', alive: padBracket(shuffle(rng, entrants), def.size) }];
    }
    stage.entrants = stage.blocks.flatMap((block) => block.alive).filter(Boolean);
    stage.user = stage.entrants.includes(PRO_USER_ID);
    // 次が挑戦者決定・決勝の番勝負(タイトル戦でない)なら、2人が残ったところで止める(新人王戦の決勝三番勝負)。
    const nextDef = event.stages[index + 1];
    if (nextDef?.type === 'series' && !nextDef.title && stage.blocks.length === 1) stage.finalists = true;
    const size = Math.max(...stage.blocks.map((block) => block.alive.length));
    const count = Math.max(1, Math.ceil(Math.log2(Math.max(2, size))) - (stage.finalists ? 1 : 0));
    stage.dates = roundDates(window, count, { broadcast: Boolean(def.broadcast) });
    // 対局の歩み([先, 後, 勝った人])。すべてのブロック(24章)。
    stage.blocks.forEach((block) => { block.history = []; });
    openKnockoutRound(state, cycle, stage, rng);
  } else if (def.type === 'league') {
    const entrants = stageEntrants(state, cycle, index, previous, rng);
    const groups = def.groups ?? 1;
    stage.groups = Array.from({ length: groups }, (_, group) => {
      const members = entrants.filter((_, i) => i % groups === group);
      return { name: def.groupNames?.[group] ?? '', members, wins: Object.fromEntries(members.map((id) => [id, 0])), losses: Object.fromEntries(members.map((id) => [id, 0])), schedule: roundRobin(members) };
    });
    stage.entrants = entrants;
    stage.user = entrants.includes(PRO_USER_ID);
    const count = Math.max(...stage.groups.map((group) => group.schedule.length));
    stage.dates = roundDates(window, count);
    openLeagueRound(state, cycle, stage);
  } else if (def.type === 'series') {
    // タイトル戦は保持者(a)と挑戦者(b)。挑戦者が保持者と同じなら、前の段階の決勝の相手を繰り上げる(19-3の2)。
    // 王位戦の挑戦者決定戦など、番勝負からの直接シードも出場者へ加える（28章）。
    const directSeed = !def.title && cycle.withUser && cycle.entry === index && !userHolds;
    const finalists = directSeed ? [PRO_USER_ID, ...previous.filter((id) => id !== PRO_USER_ID)] : previous;
    const [a, b] = def.title ? [cycle.holder, challengerOf(state, previousStage, cycle.holder)] : finalists.slice(0, 2);
    stage.series = { a, b, need: def.need, wins: { [a]: 0, [b]: 0 }, twoDay: Boolean(def.twoDay) };
    stage.entrants = [a, b].filter(Boolean);
    stage.user = stage.entrants.includes(PRO_USER_ID);
    const maxGames = def.need * 2 - 1;
    stage.dates = roundDates(window, maxGames, { spacing: maxGames > 1 ? Math.max(3, Math.floor(((toDate(window.end) - toDate(window.start)) / 86400000) / maxGames)) : 0 });
    // 防衛戦の相手が決まった日と、挑戦者になった日の札(19-3の9)。
    if (def.title && a && b && a !== b && (a === PRO_USER_ID || b === PRO_USER_ID)) pushResult(state, seriesOpenItem(state, event, def, a, b));
    if (!a || !b || a === b) {
      // 相手がいない(挑戦者が決まらなかった)ときは、保持者の防衛。
      stage.winners = [a ?? b];
      finishStage(state, cycle, stage, rng);
      return;
    }
    openSeriesGame(state, cycle, stage);
  } else if (def.type === 'junni') {
    startJunni(state, cycle, stage, rng);
  }
}

/**
 * 直接シードが出場者から抜けた前の保存を直す（28章）。実施済みの結果には触らない。
 * 未実施の1局目だけを修復し、ほかの対局と重ならない日へ移す。
 */
function restoreDirectSeriesSeeds(state) {
  for (const cycle of Object.values(state.cycles ?? {})) {
    if (cycle.done || !cycle.withUser) continue;
    const event = proEvent(cycle.event);
    const index = cycle.entry;
    const def = event?.stages[index];
    let stage = cycle.stages[index];
    if (def?.type !== 'series' || def.title || !stage || stage.done || stage.user
      || state.titles[event.id] === PRO_USER_ID) continue;
    const games = stage.rounds.flat().map((id) => state.games[id]);
    if (games.length !== 1 || !games[0] || games[0].round !== 0 || games[0].winner || games[0].user) continue;
    const previous = cycle.stages[index - 1]?.winners ?? [];
    const opponent = previous.find((id) => id && id !== PRO_USER_ID);
    if (!opponent) continue;
    // packProYearの戻り値を直接読む場合も、元の保存や年の状態へ変更を漏らさない。
    stage = structuredClone(stage);
    state.cycles = { ...state.cycles, [cycle.id]: { ...cycle, stages: cycle.stages.map((entry, i) => i === index ? stage : entry) } };
    stage.series = { ...stage.series, a: PRO_USER_ID, b: opponent, wins: { [PRO_USER_ID]: 0, [opponent]: 0 } };
    stage.entrants = [PRO_USER_ID, opponent];
    stage.user = true;
    const game = games[0];
    game.a = PRO_USER_ID;
    game.b = opponent;
    // game.userを付ける前に日を決める（自分自身を予定の衝突と数えない）。
    game.date = roundDate(state, stage, 0, { withUser: true, twoDay: Boolean(game.twoDay) });
    game.user = true;
    game.label = gameLabel(state, game);
  }
}

/**
 * タイトル戦の番勝負が決まった日の札。プレイヤーが保持者なら「防衛戦の相手が決まった」(挑戦者の段・レーティング・
 * 今年度の成績・最近の対戦・永世称号までの残り)、挑戦者なら「挑戦者に」(保持者の名前)。
 */
function seriesOpenItem(state, event, def, holder, challenger) {
  const defense = holder === PRO_USER_ID;
  const otherId = defense ? challenger : holder;
  const other = state.players[otherId] ?? {};
  const record = state.year.records[otherId] ?? { w: 0, l: 0 };
  const met = Object.values(state.games).filter((game) => game.user && game.winner && [game.a, game.b].includes(otherId));
  const won = met.filter((game) => (game.winner === 'a') === (game.a === PRO_USER_ID)).length;
  const titleRecord = state.user.titleRecord?.[event.id] ?? legacyTitleRecord(state, event.id);
  return {
    type: defense ? 'challenger' : 'challenge', event: event.id, name: event.name, short: event.short, series: def.label, need: def.need,
    opponent: { id: otherId, name: other.name ?? '', dan: other.dan ?? '', rating: Math.round(other.rating ?? 0), wins: record.w ?? 0, losses: record.l ?? 0, hanane: other.story === HANANE },
    met: met.length ? [won, met.length - won] : null,
    streak: defense ? titleRecord.streak : 0,
    // 永世称号までの残り(left が1なら、この防衛で届く)。
    eternal: defense ? eternalProgress(event.id, titleRecord) : null,
    line: defense
      ? `防衛戦の相手は${other.name ?? ''}${other.dan ?? ''}だよ！ 挑戦者の勢いにのまれず、いつもの将棋で迎え撃とう！`
      : `${event.short}の挑戦者だよ！ ${other.name ?? ''}${event.short}との${def.label}だね！`,
  };
}

/** トーナメントの表を2の累乗にそろえる(足りない分は不戦勝)。 */
function padBracket(ids, size) {
  const slots = Array.from({ length: size }, (_, index) => ids[index] ?? null);
  return slots;
}

/** 総当たりの組み合わせ(円の回し方)。 */
function roundRobin(members) {
  const list = members.length % 2 ? [...members, null] : [...members];
  const rounds = [];
  for (let round = 0; round < list.length - 1; round += 1) {
    const pairs = [];
    for (let index = 0; index < list.length / 2; index += 1) {
      const a = list[index];
      const b = list[list.length - 1 - index];
      if (a && b) pairs.push([a, b]);
    }
    rounds.push(pairs);
    list.splice(1, 0, list.pop());
  }
  return rounds;
}

// ---- 対局

function addGame(state, { cycle, stage, round, a, b, date, block = 0, twoDay = false }) {
  const id = `g${state.nextGame}`;
  state.nextGame += 1;
  const game = { id, cycle: cycle.id, event: cycle.event, stage: stage.index, round, a, b, date, winner: null };
  if (block) game.k = block;
  if (twoDay) game.twoDay = true;
  // 名前の札(「棋聖戦 一次予選 Bブロック 1回戦」)は、プレイヤーの対局にだけ持たせる(ほかは`gameLabel`で作る。保存を小さく)。
  if (a === PRO_USER_ID || b === PRO_USER_ID) {
    game.user = true;
    game.label = gameLabel(state, game);
  }
  state.games[id] = game;
  stage.rounds[round] ??= [];
  stage.rounds[round].push(id);
  return game;
}

/**
 * 対局の名前の札(「棋聖戦 一次予選 Bブロック 1回戦」)。
 * @param {any} state
 * @param {any} game
 */
export function gameLabel(state, game) {
  if (game.label) return game.label;
  const event = proEvent(game.event);
  const def = event?.stages[game.stage];
  if (!def) return event?.name ?? '';
  const stage = state.cycles[game.cycle]?.stages[game.stage];
  if (def.type === 'series') return `${def.label} 第${game.round + 1}局`;
  if (def.type === 'junni') return `名人戦 順位戦 ${CLASS_NAMES[stage?.cls] ?? ''} ${game.round + 1}回戦`;
  if (def.type === 'league') {
    const group = stage?.groups?.length > 1 ? stage.groups[game.k ?? 0]?.name : '';
    return `${event.name} ${def.label}${group ? ` ${group}` : ''} ${game.round + 1}回戦`;
  }
  const block = def.type === 'knockout' ? '' : stage?.blocks?.[game.k ?? 0]?.name ?? '';
  return `${event.name} ${def.label}${block ? ` ${block}` : ''} ${roundName({ type: def.type, finalists: stage?.finalists }, game.round, stage?.dates?.length ?? game.round + 1)}`;
}

/**
 * 回戦の日を決める。前の回戦が長引いて日が過ぎていたら次の平日へ。プレイヤーが指す回戦は、
 * プレイヤーのほかの対局(2日制は前の日も)と重ならない日へずらす(3章の5)。
 */
function roundDate(state, stage, round, { withUser = false, twoDay = false } = {}) {
  let date = stage.dates[round];
  if (date <= state.date) date = nextWeekday(state.date);
  if (withUser) {
    const busy = new Set();
    for (const game of Object.values(state.games)) {
      if (!game.user) continue;
      busy.add(game.date);
      if (game.twoDay) busy.add(addDays(game.date, -1));
    }
    const clash = (day) => busy.has(day) || (twoDay && busy.has(addDays(day, -1)));
    for (let guard = 0; guard < 30 && clash(date); guard += 1) date = nextWeekday(twoDay ? addDays(date, 1) : date);
  }
  stage.dates[round] = date;
  return date;
}

/** 回戦の名前(2人が残ったところで止めるトーナメントは、最後の回戦が準決勝)。 */
function roundName(stage, round, total) {
  const left = total - round + (stage.finalists ? 1 : 0);
  if (stage.type === 'series') return `第${round + 1}局`;
  if (stage.type === 'league' || stage.type === 'junni') return `${round + 1}回戦`;
  if (left === 1) return stage.type === 'blocks' ? 'ブロック決勝' : '決勝';
  if (left === 2 && stage.type !== 'blocks') return '準決勝';
  return `${round + 1}回戦`;
}

function openKnockoutRound(state, cycle, stage, rng) {
  const round = stage.rounds.length;
  const total = stage.dates.length;
  const withUser = stage.blocks.some((block) => block.alive.includes(PRO_USER_ID));
  const date = roundDate(state, stage, round, { withUser });
  stage.blocks.forEach((block, blockIndex) => {
    // 対局の記録を作るのは、プレイヤーと羽音のいるブロックと、本戦(1つの表)だけ。ほかのブロックは、回戦を閉じるときに勝ち負けだけ決める。
    block.track ??= stage.type === 'knockout' || block.alive.some((id) => id === PRO_USER_ID || state.players[id]?.story === HANANE);
    // トーナメント表(10-2の1)のために、最初の並びを残す。記録を作らないブロックも表は見せる(24章)。
    if (round === 0 && !block.slots) block.slots = [...block.alive];
    if (!block.track) return;
    for (let index = 0; index < block.alive.length; index += 2) {
      const [a, b] = [block.alive[index], block.alive[index + 1]];
      if (a && b) addGame(state, { cycle, stage, round, a, b, date, block: blockIndex });
    }
  });
  stage.rounds[round] ??= [];
  void total;
}

function closeKnockoutRound(state, cycle, stage, rng) {
  const round = stage.rounds.length - 1;
  const games = (stage.rounds[round] ?? []).map((id) => state.games[id]);
  for (const block of stage.blocks) {
    const winners = [];
    for (let index = 0; index < block.alive.length; index += 2) {
      const [a, b] = [block.alive[index], block.alive[index + 1]];
      if (a && b) {
        const game = games.find((entry) => entry.a === a && entry.b === b);
        let winner;
        if (game) {
          winner = game.winner === 'b' ? b : a;
          // プレイヤーが負けたら、その日に「敗退」を残す(段階の終わりを待たない。終局の窓に出す)。
          if (game.user && winner !== PRO_USER_ID) {
            const event = proEvent(cycle.event);
            noteMilestone(state, { event: event.id, kind: 'out', text: `${event.name} ${stage.label}で敗退` });
            stage.userOut = true;
          }
        } else {
          const aWins = simulateMemberGame(rng, state.players[a], state.players[b]).aWins;
          winner = aWins ? a : b;
          countRecord(state, winner, aWins ? b : a, feeOf(cycle, stage, block.group));
        }
        winners.push(winner);
        // 勝ち負けの歩みは、記録を作らないブロックも残す(表と、竜王戦の組の準優勝のため。24章)。
        (block.history ??= []).push([a, b, winner]);
      } else winners.push(a ?? b ?? null);
    }
    block.alive = winners;
  }
  const alive = Math.max(...stage.blocks.map((block) => block.alive.filter(Boolean).length));
  if (alive <= (stage.finalists ? 2 : 1)) {
    const def = proEvent(cycle.event).stages[stage.index];
    stage.winners = stage.finalists ? stage.blocks[0].alive.filter(Boolean) : stage.blocks.map((block) => block.alive.find(Boolean)).filter(Boolean);
    // 竜王戦: 組の優勝者6人と、1組・2組の準優勝の2人が決勝トーナメントへ。
    if (def.type === 'groups') {
      for (const block of stage.blocks.filter((entry) => entry.group <= 2)) {
        const final = block.history.at(-1);
        if (final) stage.winners.push(final[2] === final[0] ? final[1] : final[0]);
      }
    }
    finishStage(state, cycle, stage, rng);
    return;
  }
  openKnockoutRound(state, cycle, stage, rng);
}

function openLeagueRound(state, cycle, stage) {
  const round = stage.rounds.length;
  const withUser = stage.groups.some((group) => (group.schedule[round] ?? []).some((pair) => pair.includes(PRO_USER_ID)));
  const date = roundDate(state, stage, round, { withUser });
  stage.groups.forEach((group, groupIndex) => {
    for (const [a, b] of group.schedule[round] ?? []) addGame(state, { cycle, stage, round, a, b, date, block: groupIndex });
  });
  stage.rounds[round] ??= [];
}

function closeLeagueRound(state, cycle, stage, rng) {
  const round = stage.rounds.length - 1;
  for (const id of stage.rounds[round] ?? []) {
    const game = state.games[id];
    const group = stage.groups.find((entry) => entry.members.includes(game.a));
    const [winner, loser] = game.winner === 'b' ? [game.b, game.a] : [game.a, game.b];
    group.wins[winner] += 1;
    group.losses[loser] += 1;
  }
  if (round + 1 < stage.dates.length) {
    openLeagueRound(state, cycle, stage);
    return;
  }
  stage.winners = stage.groups.map((group) => leagueRows(state, group)[0]?.id).filter(Boolean);
  finishStage(state, cycle, stage, rng);
}

/** リーグの順位(勝ち数、同じなら強い順。プレーオフは省いた)。 */
function leagueRows(state, group) {
  return [...group.members]
    .map((id) => ({ id, wins: group.wins[id] ?? 0, losses: group.losses[id] ?? 0 }))
    .sort((a, b) => b.wins - a.wins || a.losses - b.losses || (state.players[b.id]?.rating ?? 0) - (state.players[a.id]?.rating ?? 0));
}

function openSeriesGame(state, cycle, stage) {
  const round = stage.rounds.length;
  const { a, b } = stage.series;
  const twoDay = stage.series.twoDay;
  const date = roundDate(state, stage, round, { withUser: a === PRO_USER_ID || b === PRO_USER_ID, twoDay });
  addGame(state, { cycle, stage, round, a: round % 2 ? b : a, b: round % 2 ? a : b, date, twoDay });
}

function closeSeriesGame(state, cycle, stage, rng) {
  const round = stage.rounds.length - 1;
  const game = state.games[stage.rounds[round][0]];
  const winner = game.winner === 'b' ? game.b : game.a;
  stage.series.wins[winner] += 1;
  if (stage.series.wins[winner] >= stage.series.need) {
    stage.winners = [winner];
    finishStage(state, cycle, stage, rng);
    return;
  }
  if (round + 1 >= stage.dates.length) {
    stage.winners = [winner];
    finishStage(state, cycle, stage, rng);
    return;
  }
  openSeriesGame(state, cycle, stage);
}

/** 段階が終わった。次の段階は、その時期になったら始める(期の最後なら、タイトル・優勝を決める)。 */
function finishStage(state, cycle, stage, rng) {
  stage.done = true;
  const event = proEvent(cycle.event);
  const def = event.stages[stage.index];
  const userIn = Boolean(stage.user);
  const userWon = stage.winners.includes(PRO_USER_ID);
  // タイトル戦の番勝負の結果は、防衛・獲得・奪還・失冠・届かずに分けて数える(19-3の3・4。settleUserTitle)。
  if (userIn && stage.type !== 'junni' && !def.title) {
    if (!(stage.userOut && !userWon)) noteMilestone(state, {
      event: event.id,
      kind: userWon ? 'advance' : 'out',
      text: userWon
        ? stage.index === event.stages.length - 1 ? `${event.name} 優勝` : `${event.name} ${stage.label}を突破`
        : `${event.name} ${stage.label}で敗退`,
    });
    // 次の期のシード(3章の10): 本戦・リーグ以上に入ったら、次の期は1つ上の段階から。
    if (!def.title && stage.index > 0) {
      state.user.seeds = { ...(state.user.seeds ?? {}), [event.id]: Math.max(state.user.seeds?.[event.id] ?? 0, Math.min(stage.index, event.stages.length - 2)) };
    }
  }
  // 竜王戦の組: ランキング戦で決勝に進めば、次の年度は1つ上の組(15-3の5)。
  if (def.type === 'groups' && userIn && cycle.withUser) {
    const block = stage.blocks.find((entry) => (entry.slots ?? []).includes(PRO_USER_ID));
    const final = block?.history?.at(-1);
    const group = block?.group ?? state.user.group;
    const reached = Boolean(final && final.slice(0, 2).includes(PRO_USER_ID) && block.alive.filter(Boolean).length <= 1);
    const next = ryuoGroupAfter(group, reached);
    state.user.ryuoResult = { group, next, promoted: next < group, base: cycle.base };
    // 組は決まったときに変える(次の期のランキング戦は12月から。前は年度の替わりまで待ち、1期遅れて効いていた。19-1の5)。
    state.user.group = next;
    if (next < group) {
      const text = `竜王戦 ${group}組で昇級（来期は${next}組）`;
      noteMilestone(state, { event: event.id, kind: 'advance', text });
      pushResult(state, { type: 'promote', event: event.id, text });
    }
  }
  if (def.title) {
    const winner = stage.winners[0] ?? cycle.holder;
    const series = stage.series ?? null;
    const userHolder = series?.a === PRO_USER_ID;
    if (userHolder || series?.b === PRO_USER_ID) settleUserTitle(state, cycle, stage, event, winner === PRO_USER_ID, userHolder);
    state.titles[event.id] = winner;
    closeCycle(state, cycle, winner);
    awardPrize(state, cycle);
    if (winner === PRO_USER_ID) {
      withdrawNewHolder(state, event.id);
      noteCrowns(state);
    }
    return;
  }
  if (stage.index === event.stages.length - 1) {
    closeCycle(state, cycle, stage.winners[0] ?? null);
    awardPrize(state, cycle);
    if (cycle.champion === PRO_USER_ID) pushResult(state, { type: 'cup', event: event.id, name: event.name, short: event.short });
    return;
  }
  // 次の段階は、その時期の始めに始める(runが拾う)。番勝負の保持者は、そのときのタイトル保持者。
  const nextDef = event.stages[stage.index + 1];
  if (nextDef.title) cycle.holder = state.titles[event.id] ?? cycle.holder;
}

/**
 * プレイヤーの番勝負の結果を数える(19-3の3〜6)。防衛・獲得・奪還・失冠・届かずの言葉、タイトルの記録(通算・連覇・防衛・永世)、
 * 節目の行・年度の記録・ニュース・結果の札、失冠したときの前の保持者のシード。数えるのはここだけ(分身の対局でも同じ)。
 */
function settleUserTitle(state, cycle, stage, event, won, holder) {
  const records = state.user.titleRecord ?? {};
  const counts = state.user.titleCounts ?? {};
  const before = records[event.id] ?? legacyTitleRecord(state, event.id);
  const firstEver = !TITLE_EVENTS.some((id) => (records[id]?.total ?? counts[id] ?? 0) > 0);
  const kind = titleKind({ holder, won, everHeld: (before.total ?? 0) > 0 });
  const after = applyTitleResult(before, { event: event.id, kind, fy: state.fy });
  state.user.titleRecord = { ...records, [event.id]: after };
  const series = stage.series ?? { wins: {} };
  const opponentId = holder ? series.b : series.a;
  const score = [series.wins?.[PRO_USER_ID] ?? 0, opponentId ? series.wins?.[opponentId] ?? 0 : 0];
  const text = titleResultText({ kind, short: event.short, streak: after.streak, score });
  const eternalNow = after.eternal !== null && before.eternal === null;
  cycle.titleResult = { kind, streak: after.streak, total: after.total, eternal: eternalNow };
  noteMilestone(state, { event: event.id, kind: isTitleWin(kind) ? 'advance' : 'out', title: kind, text });
  state.year.titleLog = [...(state.year.titleLog ?? []), { event: event.id, short: event.short, kind, streak: after.streak, total: after.total, score }];
  const opponent = opponentId ? nameOf(state, opponentId) : '';
  pushResult(state, {
    type: 'title', event: event.id, name: event.name, short: event.short, kind, text,
    streak: after.streak, total: after.total, defenses: after.defenses, score, need: series.need ?? 0, opponent,
    first: kind === 'take' && firstEver, eternal: eternalProgress(event.id, after),
    line: titleCoachLine({ kind, short: event.short, streak: after.streak, total: before.total ?? 0, first: kind === 'take' && firstEver }),
  });
  // 相手が羽音・善彦なら、番勝負のあとの夜は相手ごとの場面1つ(docs/design/pro-year-design.mdの22-3の4)。永世称号・連覇はその場面の1行で言う。
  const rival = proYearRival(opponentId ? state.players[opponentId] : null);
  const eternalName = eternalNow ? ETERNAL_RULES[event.id]?.name ?? '' : '';
  // 番勝負の流れ(32-3。ストレート・カド番からの逆転・王手から逆転された・フルセット)。羽音の夜(34章)も使う。
  const played = stage.rounds.flat().map((id) => state.games[id]).filter((entry) => entry?.winner);
  const games = played.map((entry) => (entry.winner === 'a' ? entry.a : entry.b) === PRO_USER_ID);
  const shape = seriesShape(games, series.need ?? 0);
  // 最後の1局の流れと、この番勝負で心に残る手(42・43章)。
  const flow = played.at(-1)?.flow ?? '';
  const keyMove = state.user.keyMove?.cycle === cycle.id && state.user.keyMove.stage === stage.index ? state.user.keyMove : null;
  delete state.user.keyMove;
  if (rival) {
    const won = isTitleWin(kind);
    const base = `pro-${won ? 'beat' : 'lost'}-${rival}`;
    let id = base;
    let streakWord = '';
    const log = state.user.seriesLog ?? [];
    // 相手との番勝負の記録(羽音・善彦ごと)。勝った夜・敗れた夜を、奪取か防衛か・流れ・何度目か・取り返した/取り返された・無冠で分ける(34〜36章)。
    const withRival = log.filter((entry) => proYearRival(state.players[entry.opponentId]) === rival);
    if (won) {
      // 羽音に勝った夜は、奪取か防衛か・流れ・何度目か・取り返したか・無冠にしたかで分ける(34章)。
      const defend = kind === 'defend';
      const beats = withRival.filter((entry) => entry.won && (entry.kind === 'defend') === defend).length;
      let defendRun = defend ? 1 : 0;
      if (defend) {
        const sameEvent = log.filter((entry) => entry.event === event.id);
        for (let index = sameEvent.length - 1; index >= 0; index -= 1) {
          const entry = sameEvent[index];
          if (entry.kind !== 'defend' || proYearRival(state.players[entry.opponentId]) !== rival) break;
          defendRun += 1;
        }
      }
      id = (rival === 'hanane' ? hananeBeatId : yoshihikoBeatId)({
        kind, shape, beats, series: withRival.length, eternal: eternalNow, defendRun,
        retake: !defend && withRival.some((entry) => entry.event === event.id && entry.kind === 'lost'),
        mukan: !defend && !TITLE_EVENTS.some((titleId) => titleId !== event.id && state.titles[titleId] === opponentId),
      });
      streakWord = String(id.endsWith('-long') ? withRival.length + 1 : defendRun);
    } else {
      // 羽音に敗れた夜は、取られたか届かなかったか・流れ・何度目か・取り返されたか・無冠になったかで分ける(35章)。
      const lostKind = kind === 'lost';
      const losses = withRival.filter((entry) => !entry.won && (entry.kind === 'lost') === lostKind).length;
      let missRun = lostKind ? 0 : 1;
      if (!lostKind) {
        const sameEvent = log.filter((entry) => entry.event === event.id);
        for (let index = sameEvent.length - 1; index >= 0; index -= 1) {
          const entry = sameEvent[index];
          if (entry.kind !== 'miss' || proYearRival(state.players[entry.opponentId]) !== rival) break;
          missRun += 1;
        }
      }
      id = (rival === 'hanane' ? hananeLostId : yoshihikoLostId)({
        kind, shape, losses, series: withRival.length, missRun,
        retaken: lostKind && withRival.some((entry) => entry.event === event.id && (entry.kind === 'take' || entry.kind === 'retake')),
        mukan: lostKind && !TITLE_EVENTS.some((titleId) => titleId !== event.id && state.titles[titleId] === PRO_USER_ID),
        longHeld: lostKind && (before.streak ?? 0) >= 3,
      });
      streakWord = String(id.endsWith('-long') ? withRival.length + 1 : missRun);
      id = keyMoveId(id, keyMove);
    }
    id = rivalFullsetId(id, flow);
    queueProYearScene(state, {
      key: `${id}:${event.id}:${state.fy}`,
      id,
      vars: {
        title: event.short,
        result: rivalResultText({ rival, kind, title: event.short }),
        record: won ? rivalRecordText({ eternal: eternalName, streak: kind === 'defend' ? after.streak : 0 }) : '',
        score: `${score[0]}勝${score[1]}敗`, played: String(games.length),
        ...(streakWord ? { streak: streakWord } : {}),
        ...(keyMove ? { game: String(keyMove.game), piece: keyMove.piece } : {}),
      },
    });
  }
  // ほかに持っているタイトルの数(失冠の夜の場合分け。31-3)。
  const crownsOther = TITLE_EVENTS.filter((id) => id !== event.id && state.titles[id] === PRO_USER_ID).length;
  // はじめてタイトルを取った夜(31-3。羽音・善彦から取ったときは、相手ごとの場面が言う)。
  const firstTitleNight = kind === 'take' && firstEver && !rival;
  if (firstTitleNight) queueProYearScene(state, { key: 'pro-first-title', id: 'pro-first-title', vars: { title: event.short } });
  // 番勝負の記録(雪辱・同じ挑戦者を見る)。flowは、落とした番勝負の最後の1局の流れ(42章)。
  state.user.seriesLog = [...(state.user.seriesLog ?? []), {
    event: event.id, fy: state.fy, opponentId: opponentId ?? '', won: isTitleWin(kind), kind, score, shape,
    ...(!won && flow ? { flow } : {}),
  }].slice(-40);
  if (isTitleWin(kind)) {
    state.user.titleCounts = { ...counts, [event.id]: after.total };
    state.user.crowns = (state.user.crowns ?? 0) + 1;
    noteEvent(state, kind === 'defend' ? { kind: 'defend', short: event.short, streak: after.streak } : { kind: 'crown', short: event.short, retake: kind === 'retake' });
    if (eternalNow) {
      const name = eternalName;
      noteMilestone(state, { event: event.id, kind: 'advance', title: 'eternal', text: `${name}の資格を得た` });
      noteEvent(state, { kind: 'eternal', name });
      pushResult(state, { type: 'eternal', event: event.id, name, short: event.short, total: after.total, streak: after.streak, rule: eternalRuleText(event.id) });
      // 永世称号の夜(20-3の4)。届いた番勝負では、連覇の夜は出さない。
      if (!rival) queueProYearScene(state, { key: `pro-eternal:${event.id}`, id: 'pro-eternal', vars: { title: event.short, eternal: name } });
    } else if (kind === 'defend' && isStreakSceneMark(after.streak) && !rival) {
      // 5連覇からは長い連覇の夜(31-3)。
      const id = after.streak >= 5 ? 'pro-defense-streak-long' : 'pro-defense-streak';
      queueProYearScene(state, { key: `${id}:${event.id}:${after.streak}`, id, vars: { title: event.short, streak: String(after.streak) } });
    }
  } else if (kind === 'lost') {
    noteEvent(state, { kind: 'lostTitle', short: event.short, winner: opponent });
    seedFormerHolder(state, cycle, event);
  }
  // 番勝負のあとの夜(羽音・善彦でないとき。31-3・32-3)。失冠の夜もここで選ぶ(棋戦と年度ごとに1回)。
  if (!rival) {
    const special = firstTitleNight || eternalNow || (kind === 'defend' && isStreakSceneMark(after.streak));
    // 相手の格(33-2)。相手のレーティングからあなたのレーティングを引いた差。
    const gap = Math.round((state.players[opponentId ?? '']?.rating ?? 0) - (state.players[PRO_USER_ID]?.rating ?? 0));
    const night = seriesNightId({ kind, shape, special, longHeld: (before.streak ?? 0) >= 3, crownsOther, gap: opponentId ? gap : 0, flow });
    if (night) {
      const wonWord = kind === 'defend' ? '防衛' : kind === 'retake' ? '奪還' : '獲得';
      const resultText = kind === 'lost' ? `${event.short}戦の番勝負が終わった。${event.short}の座は、${opponent}に移った。` : `${event.short}戦の番勝負が終わった。${event.short}には、届かなかった。`;
      queueProYearScene(state, {
        key: `${night}:${event.id}:${state.fy}`, id: night,
        vars: {
          title: event.short, challenger: opponent, total: String(before.total ?? 0), crowns: String(crownsOther),
          score: `${score[0]}勝${score[1]}敗`, won: wonWord, played: String(games.length), result: resultText,
        },
      });
    }
  }
}

/**
 * タイトルを取ったら、同じ棋戦のもう始まっている次の期の挑戦者決定(王位戦・王将戦の予選は、前の期の番勝負より先に始まる)
 * から抜ける(19-3の1)。まだ指していない対局は消し、トーナメントの枠は空けて(相手は不戦勝)、リーグは顔ぶれから外す。
 * 順位戦は、次の期を始めるときに名人なら指さない(startJunni)。
 */
function withdrawNewHolder(state, eventId) {
  const event = proEvent(eventId);
  for (const cycle of Object.values(state.cycles)) {
    if (cycle.event !== eventId || cycle.done) continue;
    const stage = cycle.stages[cycle.stage];
    if (!stage || stage.done || !stage.user || stage.userOut || event.stages[stage.index]?.title || stage.type === 'junni') continue;
    for (const round of stage.rounds) {
      for (let index = round.length - 1; index >= 0; index -= 1) {
        const game = state.games[round[index]];
        if (game && !game.winner && (game.a === PRO_USER_ID || game.b === PRO_USER_ID)) {
          delete state.games[round[index]];
          round.splice(index, 1);
        }
      }
    }
    for (const block of stage.blocks ?? []) block.alive = block.alive.map((id) => (id === PRO_USER_ID ? null : id));
    for (const group of stage.groups ?? []) {
      group.members = group.members.filter((id) => id !== PRO_USER_ID);
      group.schedule = group.schedule.map((pairs) => pairs.filter((pair) => !pair.includes(PRO_USER_ID)));
    }
    stage.userOut = true;
    stage.withdrew = true;
  }
}

/** 前の版の保存(titleCountsだけ)から、タイトルの記録を作る(連覇は分からないので、いま持っていれば1)。 */
function legacyTitleRecord(state, eventId) {
  const total = Number(state.user.titleCounts?.[eventId]) || 0;
  return { ...emptyTitleRecord(), total, streak: total && state.titles[eventId] === PRO_USER_ID ? 1 : 0, best: total ? 1 : 0 };
}

/**
 * 失冠したら、前の保持者として同じ棋戦の次の期のシードを持つ(19-3の6)。挑戦者決定の最後の段階(リーグ・本戦)から。
 * 竜王戦は次のランキング戦を1組で(前竜王は1組)、名人戦はA級のまま(順位戦のクラスは変えない)。
 */
function seedFormerHolder(state, cycle, event) {
  if (event.id === 'meijin') return;
  if (event.id === 'ryuo') {
    state.user.group = 1;
    return;
  }
  const last = event.stages.length - 2;
  if (last <= 0) return;
  state.user.seeds = { ...(state.user.seeds ?? {}), [event.id]: Math.max(state.user.seeds?.[event.id] ?? 0, last) };
  // もう始まっている次の期は、まだ始まっていない最後の段階に入れる(始まっていれば、その次の期から)。
  for (const other of Object.values(state.cycles)) {
    if (other.event !== event.id || other.done || other.base <= cycle.base || !other.withUser) continue;
    const userAlive = other.stages.some((entry) => entry?.user && !entry.done && !entry.userOut);
    if (!userAlive && other.stage < last) other.entry = last;
  }
}

/** 同時に持つタイトルが過去いちばん多くなったら(2つ以上)、○冠の札とニュース(19-3の9)。 */
function noteCrowns(state) {
  const holding = TITLE_EVENTS.filter((id) => state.titles[id] === PRO_USER_ID);
  const best = Number(state.user.bestCrowns) || 0;
  if (holding.length <= best) return;
  state.user.bestCrowns = holding.length;
  if (holding.length < 2) return;
  const text = holding.length >= TITLE_EVENTS.length ? '全冠制覇' : crownsLabel(holding.length);
  noteMilestone(state, { event: '', kind: 'advance', title: 'crowns', text: `${crownsLabel(holding.length)}（${holding.map((id) => proEvent(id)?.short ?? id).join('・')}）` });
  noteEvent(state, { kind: 'crowns', count: holding.length, text });
  pushResult(state, { type: 'crowns', count: holding.length, text, label: crownsLabel(holding.length), titles: holding.map((id) => proEvent(id)?.short ?? id) });
  // 全冠制覇の夜(20-3の4)。
  if (holding.length >= TITLE_EVENTS.length) queueProYearScene(state, { key: 'pro-all-crowns', id: 'pro-all-crowns', vars: {} });
}

// ---- 結果の札(19-3の7)

/** 積んでおく札の数の上限(超えたら、古い対局の札から消す)。 */
export const RESULTS_LIMIT = 30;

/** 結果の札を積む(1年の画面で1枚ずつ見せる)。 */
function pushResult(state, item) {
  state.resultSeq = (state.resultSeq ?? 0) + 1;
  const list = [...(state.results ?? []), { date: state.date, ...item, n: state.resultSeq }];
  while (list.length > RESULTS_LIMIT) {
    const index = list.findIndex((entry) => entry.type === 'game');
    list.splice(index >= 0 ? index : 0, 1);
    state.resultsDropped = (state.resultsDropped ?? 0) + 1;
  }
  state.results = list;
}

/**
 * 結果の札を見終えた(札を消す)。
 * @param {any} source
 */
export function clearProYearResults(source) {
  if (!source?.results?.length && !source?.resultsDropped) return source;
  return { ...source, results: [], resultsDropped: 0 };
}

/** 期の終わり。出場者の一覧は、次の段階のシードを選ぶためだけのものなので消す(保存を小さく)。 */
function closeCycle(state, cycle, champion) {
  cycle.champion = champion;
  // 棋士の通算に、タイトルの期数・棋戦優勝を足す(25章)。
  const member = champion ? state.players[champion] : null;
  if (member) {
    member.career ??= { w: 0, l: 0, titles: {}, cups: {} };
    const box = proEvent(cycle.event)?.kind === 'title' ? (member.career.titles ??= {}) : (member.career.cups ??= {});
    box[cycle.event] = (box[cycle.event] ?? 0) + 1;
  }
  cycle.done = true;
  for (const stage of cycle.stages) if (stage) delete stage.entrants;
}

// ---- 順位戦(名人戦)

/** 順位戦の世界(名簿の順位戦の世界を写す。プレイヤーのクラスは、名人戦に出ていればそこ、なければC級2組)。 */
function junniClasses(roster) {
  const classes = {};
  for (const [cls, ids] of Object.entries(roster?.junni?.classes ?? {})) classes[cls] = ids.filter((id) => roster.players?.[id]);
  return classes;
}

function startJunni(state, cycle, stage, rng) {
  // 名人のプレイヤーは順位戦を指さない(A級の1位が挑戦する。19-3の2)。
  const holds = state.titles.meijin === PRO_USER_ID;
  const cls = cycle.withUser && !holds ? state.user.cls : null;
  const members = cls ? [...(state.junni[cls] ?? [])] : [];
  if (cls && !members.includes(PRO_USER_ID)) members.push(PRO_USER_ID);
  stage.cls = cls;
  stage.members = members;
  stage.user = Boolean(cls);
  stage.wins = Object.fromEntries(members.map((id) => [id, 0]));
  stage.losses = Object.fromEntries(members.map((id) => [id, 0]));
  stage.met = { [PRO_USER_ID]: [] };
  // プレイヤーのいない期(デビュー前・名人のとき)も、ほかのクラスと同じように回戦ごとに進める(26章)。
  const rounds = cls ? CLASS_RULES[cls]?.rounds ?? 10 : JUNNI_ROUNDS_NO_USER;
  stage.dates = roundDates({ start: stage.start, end: stage.end }, Math.max(1, rounds));
  openOtherLeagues(state, stage, cls);
  openJunniRound(state, cycle, stage, rng);
}

/** プレイヤーのいない期の順位戦の回戦の数(ほかのクラスの対局は、この回戦の日に割り振る)。 */
const JUNNI_ROUNDS_NO_USER = 10;
const JUNNI_CLASS_ORDER = Object.freeze(['A', 'B1', 'B2', 'C1', 'C2']);
const PREV_CLASS = Object.freeze({ A: 'B1', B1: 'B2', B2: 'C1', C1: 'C2', C2: 'C2' });

/**
 * プレイヤーのクラスのほかの4つ(プレイヤーがいなければ5つ)のクラスのリーグを作る(26章)。
 * 名人はA級を指さない。総当たりのクラス(A級・B級1組)は総当たりの組み合わせ、ほかは回戦ごとにまだ当たっていない相手と組む。
 */
function openOtherLeagues(state, stage, skipCls) {
  stage.leagues = {};
  for (const cls of JUNNI_CLASS_ORDER) {
    if (cls === skipCls) continue;
    const members = (state.junni[cls] ?? []).filter((id) => state.players[id] && id !== PRO_USER_ID && !(cls === 'A' && id === state.titles.meijin));
    if (members.length < 2) continue;
    const rule = CLASS_RULES[cls] ?? { rounds: 10 };
    const schedule = rule.roundRobin ? roundRobin(members) : null;
    const rounds = Math.min(rule.rounds, schedule ? schedule.length : rule.rounds);
    stage.leagues[cls] = {
      members,
      wins: Object.fromEntries(members.map((id) => [id, 0])),
      losses: Object.fromEntries(members.map((id) => [id, 0])),
      played: 0,
      rounds,
      ...(schedule ? { schedule: schedule.slice(0, rounds) } : { met: Object.fromEntries(members.map((id) => [id, []])) }),
    };
  }
}

/** まだ当たっていない相手と組む(当たれる相手がいなければ、残りのだれかと)。 */
function pairUnmet(rng, members, met) {
  const left = shuffle(rng, members);
  const pairs = [];
  while (left.length > 1) {
    const a = left.shift();
    const index = left.findIndex((id) => !met[a]?.includes(id));
    const [b] = left.splice(index >= 0 ? index : 0, 1);
    pairs.push([a, b]);
  }
  return pairs;
}

/** 順位戦の回戦の日に、ほかのクラスの対局を進める(クラスの対局数を、期の回戦の日に割り振る)。count: 年間成績に数えるか。 */
function playOtherLeagues(state, cycle, stage, rng, round) {
  const total = Math.max(1, stage.dates.length);
  for (const [cls, league] of Object.entries(stage.leagues ?? {})) {
    const due = Math.round(((round + 1) * league.rounds) / total);
    while (league.played < Math.min(due, league.rounds)) {
      const pairs = league.schedule ? league.schedule[league.played] ?? [] : pairUnmet(rng, league.members, league.met);
      for (const [a, b] of pairs) {
        const aWins = simulateMemberGame(rng, state.players[a], state.players[b]).aWins;
        const [winner, loser] = aWins ? [a, b] : [b, a];
        league.wins[winner] += 1;
        league.losses[loser] += 1;
        if (league.met) {
          league.met[a].push(b);
          league.met[b].push(a);
        }
        if (cycle.withUser) countRecord(state, winner, loser, gameFee({ type: 'junni', cls }));
      }
      league.played += 1;
    }
  }
}

/** クラスの順位の行(勝ち数、同じなら前の期の順位=並びの順)。 */
function junniLeagueRows(league) {
  return league.members
    .map((id, order) => ({ id, order, wins: league.wins[id] ?? 0, losses: league.losses[id] ?? 0 }))
    .sort((a, b) => b.wins - a.wins || a.order - b.order);
}

/**
 * 期の終わり(26章): ほかのクラスの組み合わせの控えを消し(保存を小さく)、プレイヤーのいる年度なら、昇級・降級を順位戦の世界に写す。
 * 上がるのは各クラスの上位(昇級の人数)、下がるのはA級・B級1組の下位(降級の人数)。B級2組から下の降級点は数えない。
 */
function finishOtherLeagues(state, cycle, stage) {
  const moves = [];
  const tables = Object.entries(stage.leagues ?? {}).map(([cls, league]) => [cls, junniLeagueRows(league)]);
  if (stage.cls) tables.push([stage.cls, junniRows(state, stage)]);
  for (const [cls, rows] of tables) {
    const rule = CLASS_RULES[cls] ?? {};
    const ids = rows.map((row) => row.id).filter((id) => id !== PRO_USER_ID);
    if (cls !== 'A') for (const id of ids.slice(0, rule.promote ?? 0)) moves.push([id, cls, NEXT_CLASS[cls]]);
    if (rule.relegate) for (const id of ids.slice(-rule.relegate)) moves.push([id, cls, PREV_CLASS[cls]]);
  }
  for (const league of Object.values(stage.leagues ?? {})) {
    delete league.schedule;
    delete league.met;
  }
  if (!cycle.withUser) return;
  for (const [id, from, to] of moves) {
    if (!to || to === from) continue;
    state.junni[from] = (state.junni[from] ?? []).filter((entry) => entry !== id);
    state.junni[to] = [...(state.junni[to] ?? []), id];
  }
}

/** A級の1位(名人戦の挑戦者)。A級のリーグがなければ、前の決め方。 */
function junniChallenger(state, stage, rng) {
  if (stage.cls === 'A') return junniRows(state, stage)[0]?.id ?? null;
  const league = stage.leagues?.A;
  return league ? junniLeagueRows(league)[0]?.id ?? null : junniAWinner(state, rng, { count: false });
}

function openJunniRound(state, cycle, stage, rng) {
  const round = stage.rounds.length;
  // プレイヤーのいない期は、回戦の日だけ置く(ほかのクラスは閉じるときに進める。26章)。
  if (!stage.cls) {
    stage.rounds[round] ??= [];
    return;
  }
  // プレイヤーの相手(まだ当たっていない、同じクラスの棋士)。ほかの棋士どうしは結果だけ(閉じるときに数える)。
  const met = stage.met[PRO_USER_ID];
  const choices = stage.members.filter((id) => id !== PRO_USER_ID && !met.includes(id));
  const hanane = choices.find((id) => state.players[id]?.story === HANANE);
  // 羽音とは、期の後半(6割の回戦)に必ず1度当たる(名人戦と同じ)。
  const target = Math.floor((stage.dates.length - 1) * 0.6);
  const others = choices.filter((id) => id !== hanane);
  const opponent = hanane && round >= target ? hanane : pick(rng, others.length ? others : choices);
  const date = roundDate(state, stage, round, { withUser: Boolean(opponent) });
  if (opponent) {
    met.push(opponent);
    const userFirst = rng.next() < 0.5;
    addGame(state, { cycle, stage, round, a: userFirst ? PRO_USER_ID : opponent, b: userFirst ? opponent : PRO_USER_ID, date });
  }
  stage.rounds[round] ??= [];
}

function closeJunniRound(state, cycle, stage, rng) {
  const round = stage.rounds.length - 1;
  if (!stage.cls) {
    playOtherLeagues(state, cycle, stage, rng, round);
    if (round + 1 < stage.dates.length) {
      openJunniRound(state, cycle, stage, rng);
      return;
    }
    stage.winners = [junniChallenger(state, stage, rng)].filter(Boolean);
    finishOtherLeagues(state, cycle, stage);
    finishStage(state, cycle, stage, rng);
    return;
  }
  const busy = new Set();
  for (const id of stage.rounds[round] ?? []) {
    const game = state.games[id];
    const [winner, loser] = game.winner === 'b' ? [game.b, game.a] : [game.a, game.b];
    stage.wins[winner] += 1;
    stage.losses[loser] += 1;
    busy.add(game.a);
    busy.add(game.b);
  }
  // ほかの棋士どうし: 残りを組にして、勝率で勝ち負けだけ決める。
  const rest = shuffle(rng, stage.members.filter((id) => !busy.has(id)));
  for (let index = 0; index + 1 < rest.length; index += 2) {
    const [a, b] = [rest[index], rest[index + 1]];
    const aWins = simulateMemberGame(rng, state.players[a], state.players[b]).aWins;
    stage.wins[aWins ? a : b] += 1;
    stage.losses[aWins ? b : a] += 1;
    countRecord(state, aWins ? a : b, aWins ? b : a, gameFee({ type: 'junni', cls: stage.cls }));
  }
  playOtherLeagues(state, cycle, stage, rng, round);
  if (round + 1 < stage.dates.length) {
    openJunniRound(state, cycle, stage, rng);
    return;
  }
  // 期の終わり: プレイヤーのクラスの順位と昇級。A級の1位が名人戦の挑戦者。
  const rows = junniRows(state, stage);
  const rules = CLASS_RULES[stage.cls];
  const place = rows.findIndex((row) => row.id === PRO_USER_ID) + 1;
  const promoted = rules?.promote && place <= rules.promote;
  stage.result = { place, promoted: Boolean(promoted), size: rows.length };
  state.user.junniResult = { cls: stage.cls, place, promoted: Boolean(promoted), wins: stage.wins[PRO_USER_ID], losses: stage.losses[PRO_USER_ID] };
  const junniText = `順位戦 ${CLASS_NAMES[stage.cls]} ${stage.wins[PRO_USER_ID]}勝${stage.losses[PRO_USER_ID]}敗（${place}位）${promoted ? '・昇級' : ''}`;
  noteMilestone(state, { event: 'meijin', kind: promoted ? 'advance' : 'plain', text: junniText });
  if (promoted) pushResult(state, { type: 'promote', event: 'meijin', text: `順位戦 ${CLASS_NAMES[stage.cls]}から${CLASS_NAMES[NEXT_CLASS[stage.cls]] ?? ''}へ昇級`, sub: junniText });
  // A級の1位が名人戦の挑戦者(プレイヤーがA級なら、そのリーグの1位。ほかのクラスなら、A級を勝率で決める)。
  stage.winners = [junniChallenger(state, stage, rng)].filter(Boolean);
  finishOtherLeagues(state, cycle, stage);
  finishStage(state, cycle, stage, rng);
}

/** 順位の行(勝ち数、同じなら前の期の順位=並びの順)。 */
function junniRows(state, stage) {
  return stage.members
    .map((id, order) => ({ id, order, wins: stage.wins[id] ?? 0, losses: stage.losses[id] ?? 0 }))
    .sort((a, b) => b.wins - a.wins || a.order - b.order);
}

/**
 * A級の1位(プレイヤーのいないA級は、総当たりを勝率で決める)。count=trueは、その総当たりを年間成績と対局料に数える
 * (この年度のA級の対局。デビュー前の期は数えない)。
 */
function junniAWinner(state, rng, { count = false } = {}) {
  const members = (state.junni.A ?? []).filter((id) => state.players[id] && id !== PRO_USER_ID && id !== state.titles.meijin);
  const wins = Object.fromEntries(members.map((id) => [id, 0]));
  for (let i = 0; i < members.length; i += 1) {
    for (let j = i + 1; j < members.length; j += 1) {
      const aWins = simulateMemberGame(rng, state.players[members[i]], state.players[members[j]]).aWins;
      wins[aWins ? members[i] : members[j]] += 1;
      if (count) countRecord(state, aWins ? members[i] : members[j], aWins ? members[j] : members[i], gameFee({ type: 'junni', cls: 'A' }));
    }
  }
  return members.sort((a, b) => wins[b] - wins[a])[0] ?? null;
}

export const CLASS_NAMES = Object.freeze({ A: 'A級', B1: 'B級1組', B2: 'B級2組', C1: 'C級1組', C2: 'C級2組' });

// ---- 記録

/** 年間成績と対局料(1局ごとに両者へ。10-2の3)。 */
function countRecord(state, winner, loser, fee = 0) {
  for (const [id, won] of [[winner, true], [loser, false]]) {
    const record = (state.year.records[id] ??= { w: 0, l: 0, streak: 0, best: 0 });
    if (won) {
      record.w += 1;
      record.streak += 1;
      record.best = Math.max(record.best, record.streak);
    } else {
      record.l += 1;
      record.streak = 0;
    }
    if (fee) earn(state, id, fee, 'fee');
  }
  // あなたとの対戦成績(棋士の1年のあいだの通算。25章)。
  if (winner === PRO_USER_ID || loser === PRO_USER_ID) {
    const other = winner === PRO_USER_ID ? loser : winner;
    const vs = ((state.user.vs ??= {})[other] ??= { w: 0, l: 0 });
    if (winner === PRO_USER_ID) vs.w += 1;
    else vs.l += 1;
  }
}

/**
 * 年間の獲得(対局料・賞金・謝礼)を数える。プレイヤーは財布にも入る(研究の道具を買う)。
 * @param {any} state
 * @param {string} id
 * @param {number} amount 万円
 * @param {'fee' | 'prize' | 'gig'} kind
 */
function earn(state, id, amount, kind) {
  if (!id || !amount) return;
  const year = state.year;
  year.earn ??= {};
  year.earn[id] = (year.earn[id] ?? 0) + amount;
  if (id !== PRO_USER_ID) return;
  year.mine ??= { fee: 0, prize: 0, gig: 0 };
  year.mine[kind] = (year.mine[kind] ?? 0) + amount;
  state.user.money = (state.user.money ?? 0) + amount;
}

/** 段階の1局の対局料(竜王戦の組は、ブロックの組。順位戦はクラス)。 */
function feeOf(cycle, stage, group = null) {
  const def = proEvent(cycle.event).stages[stage.index];
  return gameFee({ type: def.type, title: Boolean(def.title), need: def.need, cls: stage.cls ?? null, group });
}

/** 期の優勝・タイトルの賞金(10-2の3)。 */
function awardPrize(state, cycle) {
  if (cycle.champion) earn(state, cycle.champion, prizeOf(cycle.event), 'prize');
}

function noteMilestone(state, item) {
  state.logSeq = (state.logSeq ?? 0) + 1;
  state.log = [...(state.log ?? []), { ...item, date: state.date, n: state.logSeq }].slice(-60);
}

// ---- 進める

/** いま決められる次の出来事(始まっていない段階の始まり・決まっていない回戦)。 */
function nextAction(state) {
  let best = null;
  const consider = (date, item) => {
    if (!best || date < best.date || (date === best.date && item.order < best.order)) best = { date, ...item };
  };
  for (const cycle of Object.values(state.cycles)) {
    if (cycle.done) continue;
    const event = proEvent(cycle.event);
    const stage = cycle.stages[cycle.stage];
    if (!stage || stage.done) {
      const index = cycle.stage + 1;
      const def = event.stages[index];
      if (!def) continue;
      // 前の段階が終わっていなければ、まだ。
      if (index > 0 && !cycle.stages[index - 1]?.done) continue;
      consider(stageWindow(cycle, def).start, { kind: 'start', cycle: cycle.id, index, order: 0 });
      continue;
    }
    const round = stage.rounds.length - 1;
    if (round < 0) continue;
    consider(stage.dates[round], { kind: 'round', cycle: cycle.id, stage: stage.index, round, order: 1 });
  }
  return best;
}

/** 回戦の対局を決める。プレイヤーの対局が残っていれば、それを返す(止まる)。 */
function playRound(state, cycle, stage, round, rng) {
  let userGame = null;
  for (const id of stage.rounds[round] ?? []) {
    const game = state.games[id];
    if (game.winner) continue;
    if (game.user) {
      userGame = game;
      continue;
    }
    const big = stage.type === 'series' && proEvent(cycle.event).stages[stage.index].title;
    const result = simulateMemberGame(rng, state.players[game.a], state.players[game.b], { big });
    const aWins = result.aWins;
    game.winner = aWins ? 'a' : 'b';
    // 観戦(10-2の2)のための、まねの記録(先手・勝ち方・形勢の線。先手から見た値)。
    const sign = result.aColor === 'black' ? 1 : -1;
    game.rec = { b: result.aColor === 'black' ? 'a' : 'b', how: result.how, s: (result.phases ?? []).map((value) => value * sign + 0) };
    countRecord(state, aWins ? game.a : game.b, aWins ? game.b : game.a, feeOf(cycle, stage, stage.blocks?.[game.k ?? 0]?.group ?? null));
  }
  if (userGame) return userGame;
  closeRound(state, cycle, stage, rng);
  return null;
}

function closeRound(state, cycle, stage, rng) {
  if (stage.type === 'series') closeSeriesGame(state, cycle, stage, rng);
  else if (stage.type === 'league') closeLeagueRound(state, cycle, stage, rng);
  else if (stage.type === 'junni') closeJunniRound(state, cycle, stage, rng);
  else closeKnockoutRound(state, cycle, stage, rng);
}

/**
 * 日付の順に進める。プレイヤーの対局の日に来たら止まり、pendingを付ける。untilの日(含む)まで進めたら止まる。
 * @returns {boolean} プレイヤーの対局で止まったら真
 */
function run(state, until, rng) {
  for (let guard = 0; guard < 20000; guard += 1) {
    if (state.pending) return true;
    const action = nextAction(state);
    if (!action || action.date > until) {
      state.date = until > state.date ? until : state.date;
      return false;
    }
    if (action.date > state.date) state.date = action.date;
    const cycle = state.cycles[action.cycle];
    if (action.kind === 'start') {
      startStage(state, cycle, action.index, rng);
      continue;
    }
    const stage = cycle.stages[action.stage];
    const userGame = playRound(state, cycle, stage, action.round, rng);
    if (userGame) {
      setPending(state, userGame, rng);
      return true;
    }
  }
  return false;
}

/** 相手のLv(大会の世界の物差し。本物の世界の善彦はいつもLv50)。 */
function levelOf(state, opponent) {
  const world = Number.isFinite(state.settings?.world) ? state.settings.world : recommendedWorldLevel(state.userLevel ?? 20);
  return isRealWorld(world) && opponent.story === YOSHIHIKO ? MAX_CPU_LEVEL : worldCpuLevel(opponent.rating, world);
}

/**
 * 棋士の1年の途中で難易度(世界)を変える(docs/design/tournament-strength-spread-design.mdの11章)。次の公式戦の相手のLvも付け直す。
 * 対局料や名簿のレーティングは変えない(強さの物差しだけ)。
 * @param {any} source
 * @param {{ difficulty: number, world: number }} next
 */
export function retuneProYearWorld(source, { difficulty, world }) {
  if (!source?.settings) return source;
  const state = structuredClone(source);
  state.settings = { ...state.settings, difficulty, world };
  // 公式戦と研究会の練習対局の相手(まつりの指導対局のお客は、手合いで決まるので変えない)。
  const opponent = state.pending?.opponentId && state.pending.kind !== 'shidou' ? state.players[state.pending.opponentId] : null;
  if (opponent) state.pending.level = levelOf(state, opponent);
  return state;
}

/** 調子の夜を出す連敗の数と、連勝の数(32-3)。 */
export const SLUMP_NIGHT_RUN = 4;
export const HOT_NIGHT_RUN = 10;

/**
 * 公式戦の調子を記録し、調子の夜を積む(docs/design/pro-year-design.mdの32-3)。runは連勝(正)・連敗(負)の数、recentは最近10局。
 * 連敗の夜は連敗が4になったとき1回(師匠と羽音の2本を回す)、連敗を勝ちで抜けた夜、10連勝・20連勝…の夜。
 * @param {any} state
 * @param {boolean} won
 * @param {string} gameId
 */
function noteForm(state, won, gameId) {
  const before = Number(state.user.form?.run) || 0;
  const run = won ? Math.max(0, before) + 1 : Math.min(0, before) - 1;
  const recent = [...(Array.isArray(state.user.form?.recent) ? state.user.form.recent : []), won ? 1 : 0].slice(-10);
  state.user.form = { run, recent };
  const seen = (prefix) => (state.scenes ?? []).filter((mark) => mark.split(':')[0] === prefix || mark.split(':')[0] === `${prefix}-2`).length;
  if (run === -SLUMP_NIGHT_RUN) {
    const id = rotateScene(['pro-slump', 'pro-slump-2'], seen('pro-slump'));
    queueProYearScene(state, { key: `${id}:${state.fy}:${gameId}`, id, vars: { run: String(SLUMP_NIGHT_RUN) } });
  } else if (won && before <= -SLUMP_NIGHT_RUN) {
    queueProYearScene(state, { key: `pro-slump-end:${state.fy}:${gameId}`, id: 'pro-slump-end', vars: { run: String(-before) } });
  } else if (won && run >= HOT_NIGHT_RUN && run % HOT_NIGHT_RUN === 0) {
    queueProYearScene(state, { key: `pro-hot-streak:${state.fy}:${gameId}`, id: 'pro-hot-streak', vars: { run: String(run) } });
  }
}

/** プレイヤーの対局の相手・Lv・先後・戦法。 */
function setPending(state, game, rng) {
  const opponentId = game.a === PRO_USER_ID ? game.b : game.a;
  const opponent = state.players[opponentId];
  // 相手のLv(大会の世界の物差し)は、棋士の写しに書かず、pendingに持つ(保存から戻しても同じ。対局画面は`proYearSeason`で付ける)。
  const level = levelOf(state, opponent);
  // 番勝負は、局ごとに先後を入れ替える(第1局は振り駒)。ほかは振り駒。
  const color = game.a === PRO_USER_ID ? 'black' : 'white';
  const style = opponent.repertoire ? pickGameStyle(rng, opponent.repertoire, { color: color === 'black' ? 'white' : 'black' }) : opponent.style ?? null;
  const event = proEvent(game.event);
  const cycle = state.cycles[game.cycle];
  const stage = cycle.stages[game.stage];
  const def = event.stages[game.stage];
  // 同じ回戦のほかの対局(もう決まっている。対局中の速報に使う。多くて12局)。
  const others = (stage.rounds[game.round] ?? []).map((id) => state.games[id])
    .filter((entry) => entry && entry.id !== game.id && entry.winner)
    .slice(0, 12)
    .map((entry) => ({ a: entry.a, b: entry.b, winner: entry.winner === 'a' ? entry.a : entry.b }));
  state.pending = {
    kind: def.title ? 'finals' : 'game',
    // 保持者として指す防衛戦(19-3の9)。
    defense: Boolean(def.title && stage.series?.a === PRO_USER_ID),
    // 防衛戦の連覇と永世称号までの残り(前夜の場面を選ぶ。20-3の2)。
    titleStakes: def.title && stage.series?.a === PRO_USER_ID ? (() => {
      const record = state.user.titleRecord?.[event.id] ?? legacyTitleRecord(state, event.id);
      return { streak: record.streak, eternal: eternalProgress(event.id, record) };
    })() : null,
    gameId: game.id,
    // 持ち時間の決まり(time-control.mjsのPRO_EVENT_RULES)を引く、棋戦と段階のid。
    eventId: game.event,
    stageId: def.id,
    opponentId,
    level,
    color,
    style,
    label: game.label,
    eventText: event.name,
    titleName: event.short,
    twoDay: Boolean(game.twoDay),
    date: game.date,
    stakes: { text: stakesText(state, cycle, stage, def), goal: '', win: '', boss: Boolean(def.title || def.type === 'series' || /決勝$/.test(game.label)) },
    // 番勝負は、これまでの星(タイトル戦の札と肩書。対局画面の`season.finals`)。
    series: stage.series ? {
      a: stage.series.a, b: stage.series.b, need: stage.series.need, wins: { ...stage.series.wins },
      games: stage.rounds.flat().map((id) => state.games[id]).filter((entry) => entry?.winner).map((entry) => ({ winner: entry.winner === 'a' ? entry.a : entry.b })),
    } : null,
    others: { games: others },
  };
  // 調子と対策★(13-3の3・4)。研究した戦法を相手が指してきたら「研究どおり」(閃きを1回足す)。
  const stars = starsFor(state.prep, opponentId);
  const hit = stars >= 1 && Boolean(style?.label) && Boolean(opponent.repertoire) && repertoireText(opponent.repertoire).includes(style.label);
  state.pending.prep = { stars, hit };
  state.pending.condition = clampCondition(state.condition ?? CONDITION_DEFAULT);
  // 羽音と会った週の閃き・羽音との絆の段5(15-3の2・3)。
  const vsHanane = opponent?.story === HANANE;
  const hananeBonus = vsHanane ? Math.min(1, state.user.hananeHint ?? 0) + (hasPerk(state, 'hanane') ? 1 : 0) : 0;
  state.pending.hintBonus = conditionHintBonus(state.pending.condition) + (hit ? 1 : 0) + hananeBonus;
  if (hananeBonus) state.pending.hananeBonus = hananeBonus;
  state.pending.weight = gameWeight(state, game);
}

function stakesText(state, cycle, stage, def) {
  const event = proEvent(cycle.event);
  if (def.title) return stage.series?.a === PRO_USER_ID ? `${event.short}の防衛をかけて` : `${event.short}のタイトルをかけて`;
  if (def.type === 'series') return def.need === 1 ? '勝てば挑戦者' : `${def.need}勝で${event.kind === 'open' ? '優勝' : '挑戦者'}`;
  if (def.type === 'junni') return `${CLASS_NAMES[stage.cls]}・昇級は上位${CLASS_RULES[stage.cls]?.promote ?? 0}人`;
  const next = event.stages[stage.index + 1];
  if (!next) return '勝ち抜けば優勝';
  return next.title ? '勝ち抜けば挑戦者' : `勝ち抜けば${next.label}へ`;
}

/**
 * 対局画面の期の形(`tournamentSeasonOf`が返す。pending・相手のLvを付けた棋士・設定)。
 * @param {any} state
 */
export function proYearSeason(state) {
  if (!state?.pending) return state ?? null;
  // 将棋まつりの指導対局の相手は、1年の棋士でない(参加者。pending.guest)。
  const opponent = state.players[state.pending.opponentId] ?? state.pending.guest ?? null;
  return {
    ...state,
    no: state.fy,
    finals: state.pending.kind === 'finals' ? state.pending.series : null,
    players: { ...state.players, [state.pending.opponentId]: { ...opponent, level: state.pending.level } },
  };
}

/**
 * 次のプレイヤーの対局まで進める(あいだの対局はすべて決まる)。対局がなければ年度の終わりまで。
 * @returns {any} 新しい状態
 */
export function advanceToNextGame(source) {
  const state = structuredClone(source);
  // まつりの途中は進めない(まつりを終えてから)。
  if (state.pending || state.yearDone || state.festival) return state;
  const rng = createRng(state.rng);
  const stopped = run(state, yearEnd(state.fy), rng);
  if (!stopped) {
    state.date = yearEnd(state.fy);
    state.yearDone = true;
    state.summary = yearSummary(state);
  }
  state.rng = rng.state;
  return state;
}

/**
 * プレイヤーの対局を記録する(千日手は指し直し)。auto=trueは、分身に任せた(世界の物差しの分身の強さの勝率で決める)。
 * @param {any} source
 * @param {'win' | 'loss' | 'draw' | 'auto'} outcome
 */
/** 絆を足す(段が上がったら週のまとめの1行。場面は次に今週の画面を開いたとき。15-3の3)。 */
function bond(state, id, amount) {
  if (!id || !state.bonds?.[id]) return null;
  const { bonds, up } = addBond(state.bonds, id, amount);
  state.bonds = bonds;
  if (up) noteWeek(state, 'bond', `${nameOf(state, id)}との絆が段${up.to}に`);
  return up;
}

/** 自分の段位を実績に合わせる(上がったらニュースと週のまとめ。15-3の5)。 */
function checkDan(state) {
  const me = state.players[PRO_USER_ID];
  if (!me) return null;
  const before = me.dan ?? '四段';
  const after = danFor({ dan: before, group: state.user.group, cls: state.user.cls, titles: state.user.titleCounts ?? {}, sinceWins: state.user.sinceWins ?? 0 });
  if (after === before) return null;
  me.dan = after;
  state.user.sinceWins = 0;
  state.user.danLog = [...(state.user.danLog ?? []), { dan: after, date: state.date, fy: state.fy }].slice(-10);
  noteEvent(state, { kind: 'danUp', dan: after, name: state.userName || 'あなた' });
  noteWeek(state, 'dan', `${after}に昇段`);
  bond(state, state.people?.mentor, BOND_SMALL);
  pushResult(state, { type: 'dan', from: before, to: after });
  return { from: before, to: after };
}

/**
 * 公式戦の1局を記録する。flowは1局の流れ、keyPieceは心に残る自分の手の駒の名前(どちらもmatch/loss-flow.mjs。画面で指した局だけ。分からなければ空)。
 * @param {any} source @param {'win' | 'loss' | 'draw' | 'auto'} outcome
 * @param {{ way?: 'full' | 'cut', flow?: import('../match/loss-flow.mjs').LossFlow | import('../match/loss-flow.mjs').WinFlow, keyPiece?: string }} [options]
 */
export function recordProGame(source, outcome, { way = 'full', flow = '', keyPiece = '' } = {}) {
  const state = structuredClone(source);
  const pending = state.pending;
  // 研究会・将棋まつりの対局(公式戦でない)は、それぞれの記録(`recordStudyGame`など)で。
  if (!pending?.gameId) return { state, replay: false };
  if (outcome === 'draw') {
    state.pending = { ...pending, color: pending.color === 'black' ? 'white' : 'black', replay: true };
    return { state, replay: true };
  }
  const rng = createRng(state.rng);
  const game = state.games[pending.gameId];
  let won = outcome === 'win';
  if (outcome === 'auto') {
    // 表示と同じ補正と先後で抽選する(30章)。実際の乱数を渡して、ここでだけ進める。
    const simulated = simulateProAutoGame(state, rng);
    if (!simulated) throw new Error('分身の対局相手が見つかりません');
    won = simulated.aWins;
    game.auto = true;
  }
  game.winner = (game.a === PRO_USER_ID) === won ? 'a' : 'b';
  // 番勝負が決まった局なら、この呼び出しの中でsettleUserTitleが使う(対局の行には保存しない)。
  if (outcome !== 'auto' && flow) game.flow = flow;
  const gameCycle = state.cycles[game.cycle];
  const gameStage = gameCycle.stages[game.stage];
  // 番勝負のあいだ覚えておく、心に残る手(43章)。番勝負が終わったら消す。
  if (outcome !== 'auto' && keyPiece && gameStage.series) {
    const number = gameStage.rounds.flat().filter((id) => state.games[id]?.winner).length;
    state.user.keyMove = { cycle: game.cycle, stage: game.stage, game: number, piece: keyPiece };
  }
  // 対局料は、分身に任せた局にも出る(棋士として出た局のため。10-2の3)。
  const fee = feeOf(gameCycle, gameStage, gameStage.blocks?.[game.k ?? 0]?.group ?? null);
  const moneyBefore = state.user.money ?? 0;
  countRecord(state, won ? PRO_USER_ID : pending.opponentId, won ? pending.opponentId : PRO_USER_ID, fee);
  // 羽音との通算(年度をまたいで数える。対局前の羽音の一言に使う)。
  if (state.players[pending.opponentId]?.story === HANANE) {
    const vs = state.user.vsHanane ?? { wins: 0, losses: 0 };
    state.user.vsHanane = won ? { ...vs, wins: vs.wins + 1 } : { ...vs, losses: vs.losses + 1 };
  }
  state.pending = null;
  state.lastGame = { id: game.id, won, auto: outcome === 'auto' };
  // 公式戦の調子(連勝・連敗と最近10局)と、調子の夜(32-3)。分身に任せた局も棋士としての成績なので数える。
  noteForm(state, won, game.id);
  // 公式戦で当たった同期・兄弟子との絆(15-3の2)。羽音と会って足した閃きは、この1局で使い切る。
  if (roleOf(state.people, pending.opponentId) && roleOf(state.people, pending.opponentId) !== 'mentor') bond(state, pending.opponentId, BOND_SMALL);
  if (state.players[pending.opponentId]?.story === HANANE) state.user.hananeHint = 0;
  // 調子(1局で−1・二日制は−2・勝てば＋1)と対策(同じ相手との番勝負の続きだけ残す)。13-3の3・4。
  const conditionBefore = clampCondition(state.condition ?? CONDITION_DEFAULT);
  state.condition = conditionAfterGame(conditionBefore, { won, twoDay: Boolean(game.twoDay) });
  const seriesGoesOn = Boolean(gameStage.series) && !gameStage.done;
  if (!seriesGoesOn) state.prep = { id: null, stars: 0 };
  noteWeek(state, 'game', `${game.label} ${nameOf(state, pending.opponentId)}に${won ? '勝ち' : '負け'}${outcome === 'auto' ? '（分身）' : way === 'cut' ? '（勝負どころから）' : ''}`);
  // 分身は、あなたが指した対局から学ぶ(任せた対局では育たない。14-3の2)。
  if (outcome !== 'auto') grow(state, mergeGains(way === 'cut' ? AVATAR_GAINS.gameCut : AVATAR_GAINS.gameFull, won ? AVATAR_GAINS.gameWin : {}));
  // ニュースの出来事(14-3の3)。
  const record = state.year.records[PRO_USER_ID] ?? { w: 0, streak: 0 };
  const isHanane = state.players[pending.opponentId]?.story === HANANE;
  if (isHanane) noteEvent(state, { kind: 'hanane', won });
  else if (won && record.w === 1 && !(state.history ?? []).length) noteEvent(state, { kind: 'firstWin' });
  else if (won && isStreakMark(record.streak)) noteEvent(state, { kind: 'streak', streak: record.streak, where: '' });
  else if (won && isWinsMark(record.w)) noteEvent(state, { kind: 'winsMark', wins: record.w });
  else noteEvent(state, { kind: won ? 'win' : 'loss', label: game.label });
  const challengeBefore = userInTitleSeries(state);
  const logBefore = state.logSeq ?? 0;
  // 結果の札の「この1局」(19-3の7)。節目の札より前に置き、回戦を閉じたあとで番勝負・節目の行・賞金を書き足す。
  pushResult(state, {
    type: 'game', gameId: game.id, label: game.label, event: game.event, eventName: proEvent(game.event)?.name ?? '',
    opponent: nameOf(state, pending.opponentId), opponentDan: state.players[pending.opponentId]?.dan ?? '', won, auto: outcome === 'auto', way,
  });
  const doneBefore = new Set(Object.values(state.cycles).filter((cycle) => cycle.done).map((cycle) => cycle.id));
  // その回戦のほかの対局はもう決まっているので、回戦を閉じて先へ。
  const cycle = state.cycles[game.cycle];
  const stage = cycle.stages[game.stage];
  closeRound(state, cycle, stage, rng);
  state.rng = rng.state;
  // この1局で決まった節目(予選突破・敗退・タイトル獲得)と、優勝した棋戦(賞状)。
  const milestones = (state.log ?? []).filter((item) => (item.n ?? 0) > logBefore);
  const champions = Object.values(state.cycles)
    .filter((entry) => entry.done && !doneBefore.has(entry.id) && entry.champion === PRO_USER_ID)
    .map((entry) => {
      const mine = Object.values(state.games).filter((item) => item.cycle === entry.id && item.user && item.winner);
      const wins = mine.filter((item) => (item.winner === 'a') === (item.a === PRO_USER_ID)).length;
      const event = proEvent(entry.event);
      // タイトルは防衛・獲得・奪還と連覇・通算(賞状と判子。19-3の3)。
      const result = entry.titleResult ?? null;
      return {
        cycle: entry.id, event: entry.event, name: event.name, short: event.short, title: event.kind === 'title', fy: state.fy, wins, losses: mine.length - wins,
        ...(result ? { kind: result.kind, streak: result.streak, total: result.total, eternal: result.eternal ? ETERNAL_RULES[entry.event]?.name ?? '' : '' } : {}),
      };
    });
  // 棋戦優勝の回数(揮毫の言葉が増える。10-2の6。やこびノートの札と称号。17章)。
  // タイトルの通算期数・連覇・同時に持った数は、番勝負が終わったときに数える(settleUserTitle・noteCrowns。19-3の4)。
  const cups = champions.filter((champion) => !champion.title);
  if (cups.length) state.user.crowns = (state.user.crowns ?? 0) + cups.length;
  // 昇段(勝数規定・タイトル。15-3の5)。
  if (won) state.user.sinceWins = (state.user.sinceWins ?? 0) + 1;
  for (const champion of cups) state.user.cupCounts = { ...(state.user.cupCounts ?? {}), [champion.event]: (state.user.cupCounts?.[champion.event] ?? 0) + 1 };
  checkDan(state);
  // 節目のニュース(優勝・挑戦・本戦入り・昇級。タイトルは番勝負が終わったときに)。
  for (const champion of cups) noteEvent(state, { kind: 'champion', name: champion.name });
  // 師匠への報告(優勝・タイトル・本戦入り)。
  if (champions.length || milestones.some((item) => item.kind === 'advance')) bond(state, state.people?.mentor, BOND_SMALL);
  if (!champions.length) {
    if (!challengeBefore && userInTitleSeries(state)) noteEvent(state, { kind: 'challenge', name: proEvent(game.event)?.name ?? '' });
    for (const item of milestones) {
      if (item.kind !== 'advance') continue;
      if (/昇級/.test(item.text)) noteEvent(state, { kind: 'promote', text: /竜王戦/.test(item.text) ? item.text.replace(/（.*）$/, '') : '' });
      else if (/突破/.test(item.text)) noteEvent(state, { kind: 'mainStage', text: item.text.replace(/を突破$/, '突破') });
    }
  }
  // この1局で達成した今年の目標(その場で判子。13-3の7)。
  const goalsDone = markGoals(state);
  for (const goal of goalsDone) pushResult(state, { type: 'goal', label: goal.label });
  // 棋士人生の目標の新しい段(27章)。
  for (const tier of markCareerGoals(state)) pushResult(state, { type: 'career', label: tier.label, line: careerCoachLine(tier.id, tier.target) });
  // 「この1局」の札に、番勝負の星・小さな節目(突破・敗退)・賞金・年度の成績を書き足す。
  const item = (state.results ?? []).find((entry) => entry.type === 'game' && entry.gameId === game.id);
  if (item) {
    const series = gameStage.series;
    const opponentId = pending.opponentId;
    Object.assign(item, {
      series: series ? {
        me: series.wins?.[PRO_USER_ID] ?? 0, them: series.wins?.[opponentId] ?? 0, need: series.need, defense: series.a === PRO_USER_ID,
        title: Boolean(proEvent(game.event)?.stages[game.stage]?.title),
        status: seriesStatusText({ me: series.wins?.[PRO_USER_ID] ?? 0, them: series.wins?.[opponentId] ?? 0, need: series.need, defense: series.a === PRO_USER_ID }),
      } : null,
      lines: milestones.filter((entry) => !entry.title).map((entry) => entry.text),
      earned: (state.user.money ?? 0) - moneyBefore,
      record: { w: state.year.records[PRO_USER_ID]?.w ?? 0, l: state.year.records[PRO_USER_ID]?.l ?? 0 },
    });
  }
  return { state, replay: false, won, game: { ...game }, milestones, champions, fee, earned: (state.user.money ?? 0) - moneyBefore, goalsDone };
}

// ---- 研究会(10-2の5)

/** 研究会の顔ぶれ(羽音と、同期の若手2人。若い四段から)。 */
function studyMembers(state) {
  const hanane = Object.values(state.players).find((member) => member.story === HANANE);
  const young = pros(state).filter((member) => !member.story)
    .sort((a, b) => Number(isRookie(b)) - Number(isRookie(a)) || (a.age ?? 99) - (b.age ?? 99) || String(a.id).localeCompare(String(b.id)));
  return [hanane?.id, ...young.map((member) => member.id)].filter(Boolean).slice(0, STUDY_SIZE);
}
const emptyStudy = (state) => ({ members: studyMembers(state), turn: 0, records: {}, log: [], last: '', talk: null });

/** 自分の公式戦の日(2日制は1日目も。研究会はこの日を避ける)。 */
function userBusy(state) {
  const busy = new Set();
  for (const game of Object.values(state.games)) {
    if (!game.user) continue;
    busy.add(game.date);
    if (game.twoDay) busy.add(addDays(game.date, -1));
  }
  return busy;
}

/**
 * いまプレイヤーと番勝負(タイトル戦・三番勝負など)を戦っている相手のid(docs/design/pro-year-design.mdの23章)。
 * 番勝負のあいだは、その相手と研究会で指さず、会わず、絆の場面も後回しにする(相手に応援・協力されるちぐはぐをなくす)。
 * @param {any} state
 * @returns {Set<string>}
 */
export function seriesRivalIds(state) {
  const ids = new Set();
  for (const cycle of Object.values(state?.cycles ?? {})) {
    if (cycle.done) continue;
    for (const stage of cycle.stages ?? []) {
      const series = stage?.series;
      if (!series || stage.done || !(series.a === PRO_USER_ID || series.b === PRO_USER_ID)) continue;
      const need = series.need ?? 1;
      if ((series.wins?.[series.a] ?? 0) >= need || (series.wins?.[series.b] ?? 0) >= need) continue;
      const other = series.a === PRO_USER_ID ? series.b : series.a;
      if (other) ids.add(other);
    }
  }
  return ids;
}

/** 次の研究会の相手(順番に回る)。番勝負を戦っている相手は飛ばす(23章)。 */
const studyOpponentId = (state) => {
  const members = state.study?.members ?? [];
  if (!members.length) return null;
  const held = seriesRivalIds(state);
  const turn = state.study.turn ?? 0;
  for (let step = 0; step < members.length; step += 1) {
    const id = members[(turn + step) % members.length];
    if (!held.has(id)) return id;
  }
  return null;
};

/**
 * 寄り道の研究会(次の公式戦の前にあれば。10-2の5)。行かなくても何も失わない(D:9-2)。
 * @param {any} state
 * @param {{ date: string } | null} [preview] 次の公式戦の見込み(`previewNextGame`)。なければ年度の終わりまで
 */
export function studyOffer(state, preview = null) {
  if (!state?.study || state.pending || state.yearDone || state.festival) return null;
  const until = preview?.date ?? addDays(yearEnd(state.fy), 1);
  const from = state.study.last > state.date ? state.study.last : state.date;
  const date = studyDaysBetween(from, until, userBusy(state))[0];
  const opponentId = studyOpponentId(state);
  if (!date || !opponentId) return null;
  return { kind: 'study', date, dateText: dateLabel(date), opponent: card(state, opponentId), members: state.study.members.map((id) => card(state, id)) };
}

/**
 * 研究会に参加する: その日まで進めて(あいだの対局は決まる)、研究会の1人と平手の練習対局(公式の成績・対局料には入らない)。
 * @param {any} source
 * @param {string} date
 */
export function joinStudy(source, date) {
  const state = structuredClone(source);
  if (!state.study || state.pending || state.yearDone || !date || date <= state.date) return state;
  const rng = createRng(state.rng);
  // その日より前に自分の公式戦があれば、そこで止まる(研究会は次の公式戦の前だけなので、ふつうは起きない)。
  if (run(state, date, rng)) {
    state.rng = rng.state;
    return state;
  }
  openStudy(state, date, rng);
  state.rng = rng.state;
  return state;
}

/** 研究会の練習対局を始める(その日まで進めてから)。 */
function openStudy(state, date, rng) {
  state.date = date;
  const opponentId = studyOpponentId(state);
  const opponent = state.players[opponentId];
  const color = (state.study.turn ?? 0) % 2 === 0 ? 'black' : 'white';
  const style = opponent.repertoire ? pickGameStyle(rng, opponent.repertoire, { color: color === 'black' ? 'white' : 'black' }) : opponent.style ?? null;
  state.pending = {
    kind: 'study', gameId: null, opponentId, level: levelOf(state, opponent), color, style,
    label: STUDY_TEXT.label, eventText: STUDY_TEXT.eventText, titleName: '', twoDay: false, date,
    stakes: { text: STUDY_TEXT.stakes, goal: '', win: '', boss: false }, coachLine: STUDY_TEXT.coach, series: null, others: { games: [] },
  };
}

/** 研究会の練習対局をやめて帰る(その日の研究会は終わり)。 */
export function leaveStudy(source) {
  const state = structuredClone(source);
  if (state.pending?.kind !== 'study') return state;
  state.study.last = state.pending.date;
  state.pending = null;
  return state;
}

/**
 * 研究会の練習対局を記録する(公式の成績・対局料には入らない)。千日手は引き分けのまま。
 * @param {any} source
 * @param {'win' | 'loss' | 'draw'} outcome
 */
export function recordStudyGame(source, outcome) {
  const state = structuredClone(source);
  const pending = state.pending;
  if (pending?.kind !== 'study') return { state, won: false, line: '', text: '' };
  const id = pending.opponentId;
  const record = (state.study.records[id] ??= { w: 0, l: 0, d: 0 });
  if (outcome === 'win') record.w += 1;
  else if (outcome === 'loss') record.l += 1;
  else record.d += 1;
  const count = state.study.turn ?? 0;
  state.study.turn = count + 1;
  state.study.last = pending.date;
  state.study.log = [...(state.study.log ?? []), { date: pending.date, id, r: outcome }].slice(-24);
  const line = studyHananeLine({ won: outcome === 'win', draw: outcome === 'draw', vsHanane: state.players[id]?.story === HANANE, count });
  state.study.talk = { date: pending.date, line };
  state.pending = null;
  const text = `研究会で${nameOf(state, id)}に${outcome === 'win' ? '勝ち' : outcome === 'loss' ? '負け' : '引き分け'}`;
  noteMilestone(state, { event: 'study', kind: 'plain', text });
  noteWeek(state, 'study', text);
  // 研究会の経験は、同期との絆の段5で2倍(15-3の3)。指した相手との絆＋1。
  const studyGains = mergeGains(AVATAR_GAINS.study, outcome === 'win' ? AVATAR_GAINS.studyWin : {});
  grow(state, peerPerk(state) ? mergeGains(studyGains, studyGains) : studyGains);
  bond(state, id, BOND_SMALL);
  return { state, won: outcome === 'win', line, text };
}

/** 研究仲間の成績(公式戦で当たると、次の対局の札に出す。道具がなくても)。 */
function studyMate(state, id) {
  const record = state.study?.records?.[id];
  if (!record) return null;
  const member = state.players[id];
  return { wins: record.w, losses: record.l, draws: record.d ?? 0, repertoire: member?.repertoire ? repertoireText(member.repertoire) : member?.style?.label ?? '' };
}

// ---- 将棋まつり(10-2の6)

/** 文字列から決まる数(まつりの種)。 */
function festivalSeed(state, date) {
  let hash = 2166136261 ^ (state.seed ?? 0);
  for (const ch of date) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return hash >>> 0;
}

/** その年度のまつりの日(自分の公式戦の日は翌日)。 */
const yearFestivals = (state) => festivalDays(state.fy, userBusy(state));

/**
 * 寄り道の将棋まつり(次の公式戦の前にあれば)。行かなくても何も失わない(D:9-2)。
 * @param {any} state
 * @param {{ date: string } | null} [preview]
 */
export function festivalOffer(state, preview = null) {
  if (!state || state.pending || state.yearDone || state.festival) return null;
  const until = preview?.date ?? addDays(yearEnd(state.fy), 1);
  const visited = new Set((state.festivals ?? []).map((item) => item.date));
  const festival = yearFestivals(state).find((item) => item.date > state.date && item.date < until && !visited.has(item.date));
  if (!festival) return null;
  return { kind: 'festival', id: festival.id, date: festival.date, dateText: dateLabel(festival.date), name: festival.name, place: festival.place };
}

/**
 * 将棋まつりに行く: その日まで進めて(あいだの対局は決まる)、まつりの画面(催しを選ぶ)。
 * @param {any} source
 * @param {string} date
 */
export function joinFestival(source, date) {
  const state = structuredClone(source);
  if (state.pending || state.yearDone || state.festival || !date || date <= state.date) return state;
  const festival = yearFestivals(state).find((item) => item.date === date);
  if (!festival) return state;
  const rng = createRng(state.rng);
  if (run(state, date, rng)) {
    state.rng = rng.state;
    return state;
  }
  state.rng = rng.state;
  openFestival(state, festival);
  return state;
}

function openFestival(state, festival) {
  state.date = festival.date;
  state.festival = { id: festival.id, name: festival.name, place: festival.place, date: festival.date, seed: festivalSeed(state, festival.date), done: {}, fans: 0, startFans: state.user.fans ?? 0 };
}

/** まつりのファンを足す(まつりの記録と、あなたのファン)。 */
function addFans(state, fans) {
  state.festival.fans += fans;
  state.user.fans = (state.user.fans ?? 0) + fans;
}

/** 駒落ち指導対局を始める(あなたが上手=後手で先に指す。レーティングには数えない)。 */
export function startShidou(source) {
  const state = structuredClone(source);
  const festival = state.festival;
  if (!festival || state.pending || festival.done.shidou) return state;
  const guest = shidouGuest(festival, state.userLevel ?? 20);
  state.pending = {
    kind: 'shidou', gameId: null, opponentId: guest.id, guest, level: guest.level, color: 'white', style: null,
    handicap: guest.handicap, handicapGiver: 'player',
    label: `指導対局（${guest.handicapLabel}）`, eventText: festival.name, titleName: '', twoDay: false, date: festival.date,
    stakes: { text: '勝ち負けより、楽しんでもらおう', goal: '', win: '', boss: false },
    coachLine: `${guest.name}との指導対局だよ。あなたが上手で先に指すよ。勝ち負けより、楽しんでもらおう！`,
    series: null, others: { games: [] },
  };
  return state;
}

/**
 * 指導対局の結果(あなたから見た勝ち負け)。勝っても負けてもファンが増える(参加者が勝つと大喜び)。
 * @param {any} source
 * @param {'win' | 'loss' | 'draw'} outcome
 */
export function recordShidou(source, outcome) {
  const state = structuredClone(source);
  const pending = state.pending;
  // 指導の仕事の対局(14-3の1)。勝ち負けによらず同じ謝礼。
  if (pending?.kind === 'shidou' && pending.work) {
    state.pending = null;
    const settled = settleWork(state, { score: 0 });
    const text = outcome === 'loss' ? `${pending.guest?.name ?? 'お客'}が大喜び` : `${pending.guest?.name ?? 'お客'}と指導対局`;
    return { state, fans: settled.fans, text: `${text}・謝礼 ${settled.fee}万円` };
  }
  if (pending?.kind !== 'shidou' || !state.festival) return { state, fans: 0, text: '' };
  const fans = outcome === 'loss' ? SHIDOU_FANS.guestWon : outcome === 'win' ? SHIDOU_FANS.userWon : SHIDOU_FANS.draw;
  state.festival.done.shidou = { r: outcome, fans, name: pending.guest?.name ?? '' };
  addFans(state, fans);
  state.pending = null;
  const text = outcome === 'loss' ? `${pending.guest?.name ?? '参加者'}が大喜び` : `${pending.guest?.name ?? '参加者'}と指導対局`;
  return { state, fans, text };
}

/** 指導対局をやめる(始める前に戻る)。 */
export function cancelShidou(source) {
  const state = structuredClone(source);
  // 指導の仕事の対局をやめたら、仕事の札へ戻る(state.workは残る)。
  if (state.pending?.kind === 'shidou') state.pending = null;
  return state;
}

/**
 * まつりの催しの結果(ぐるぐる指導・トークショー・揮毫)。
 * @param {any} source
 * @param {'simul' | 'talk' | 'kigou'} id
 * @param {{ wins?: number, losses?: number, draws?: number, reactions?: string[], word?: string }} result
 */
export function recordFestivalEvent(source, id, result) {
  const state = structuredClone(source);
  const festival = state.festival;
  if (!festival || festival.done[id]) return { state, fans: 0 };
  let fans = 0;
  if (id === 'simul') {
    const boards = (result.wins ?? 0) + (result.losses ?? 0) + (result.draws ?? 0);
    fans = SIMUL_FANS.perBoard * boards + ((result.wins ?? 0) >= 3 ? SIMUL_FANS.sweep : 0);
    festival.done.simul = { wins: result.wins ?? 0, losses: result.losses ?? 0, draws: result.draws ?? 0, fans };
  } else if (id === 'talk') {
    fans = talkFans(result.reactions);
    festival.done.talk = { reactions: [...(result.reactions ?? [])], fans };
  } else if (id === 'kigou') {
    const word = kigouWords(state.user.crowns).find((entry) => entry.open && entry.word === result.word)?.word;
    if (!word) return { state, fans: 0 };
    fans = KIGOU_FANS;
    festival.done.kigou = { word, fans };
    state.kigou = [...(state.kigou ?? []), { date: festival.date, word, place: festival.name }].slice(-KIGOU_BOOK_MAX);
  } else {
    return { state, fans: 0 };
  }
  addFans(state, fans);
  return { state, fans };
}

/** まつりを終える: 謝礼(基本＋催しごと。ファンが多いほど基本が増える)を受け取り、1年の画面へ戻る。 */
export function finishFestival(source) {
  const state = structuredClone(source);
  const festival = state.festival;
  if (!festival || state.pending) return { state, fee: 0, fans: 0 };
  const done = Object.keys(festival.done);
  const fee = festivalFee(festival.startFans ?? 0, done.length);
  earn(state, PRO_USER_ID, fee, 'gig');
  state.festivals = [...(state.festivals ?? []), { date: festival.date, id: festival.id, fee, fans: festival.fans, done }].slice(-30);
  noteMilestone(state, { event: 'festival', kind: 'plain', text: `${festival.name}（謝礼 ${fee}万円・ファン＋${festival.fans}）` });
  state.festival = null;
  // 遠出の疲れで調子が1段下がる(13-3の2)。
  state.condition = clampCondition((state.condition ?? CONDITION_DEFAULT) - 1);
  noteWeek(state, 'festival', `${festival.name}（謝礼 ${fee}万円）`);
  grow(state, AVATAR_GAINS.festival);
  return { state, fee, fans: festival.fans };
}

/** まつりの画面の形(催しの札・いまの謝礼の見込み・参加者・揮毫の言葉)。 */
function festivalView(state) {
  const festival = state.festival;
  if (!festival) return null;
  const done = Object.keys(festival.done);
  return {
    name: festival.name,
    place: festival.place,
    date: festival.date,
    dateText: dateLabel(festival.date),
    fans: festival.fans,
    fee: festivalFee(festival.startFans ?? 0, done.length),
    feePerEvent: 5,
    events: FESTIVAL_EVENTS.map((entry) => ({ ...entry, done: festival.done[entry.id] ?? null })),
    guest: shidouGuest(festival, state.userLevel ?? 20),
    simul: simulGuests(festival),
    // ぐるぐる指導で一緒に回る棋士2人(11章)。
    simulPartners: simulPartners(festival, Object.values(state.players ?? {}).filter((member) => member?.id !== PRO_USER_ID)),
    words: kigouWords(state.user.crowns),
    seed: festival.seed,
  };
}

// ---- 年度

/** 年度の記録(年間成績・獲得の合計・プレイヤーの獲得の内訳)。 */
const emptyYear = () => ({ records: {}, earn: {}, mine: { fee: 0, prize: 0, gig: 0 } });

/**
 * 年間の獲得賞金・対局料の順位(10-2の3)。上位の行と、自分の近く(自分と前後1人。D:5-6 少し上の目標)。
 * @returns {{ top: any[], near: any[], rank: number, size: number, amount: number }}
 */
export function earningsRanking(state, { top = 10 } = {}) {
  const earn = state?.year?.earn ?? {};
  const ids = Object.keys(state?.players ?? {}).filter((id) => state.players[id]?.kind === 'pro' || id === PRO_USER_ID);
  const rows = ids
    .map((id) => ({ id, name: nameOf(state, id), amount: earn[id] ?? 0, you: id === PRO_USER_ID, story: state.players[id]?.story ?? null }))
    .sort((a, b) => b.amount - a.amount || Number(b.you) - Number(a.you) || String(a.id).localeCompare(String(b.id)))
    .map((row, index) => ({ ...row, rank: index + 1 }));
  const index = rows.findIndex((row) => row.you);
  const near = index >= top ? rows.slice(Math.max(top, index - 1), index + 2) : [];
  return { top: rows.slice(0, top), near, rank: index + 1, size: rows.length, amount: earn[PRO_USER_ID] ?? 0 };
}

/**
 * 研究の道具を買う(10-2の4)。お金が足りなければ、そのまま返す。
 * @param {any} source
 * @returns {{ state: any, bought: any | null }}
 */
export function buyGear(source) {
  const state = structuredClone(source);
  const item = nextGear(state.user.gear ?? 0, state.user.money ?? 0);
  if (!item?.affordable) return { state, bought: null };
  state.user.money -= item.price;
  state.user.gear = item.level;
  noteMilestone(state, { event: 'life', kind: 'plain', text: `${item.name}を買った` });
  return { state, bought: GEAR.find((entry) => entry.level === item.level) ?? null };
}

/** 年度の期を作る(その年度に始まる期)。 */
function openYear(state, fy, rng) {
  for (const event of PRO_EVENTS) {
    const id = cycleId(event.id, fy);
    if (!state.cycles[id]) {
      const cycle = makeCycle(state, event, fy);
      cycle.holder = state.titles[event.id] ?? null;
      state.cycles[id] = cycle;
    }
  }
}

/** 年度のまとめ(年間成績・将棋大賞の記録部門・順位戦)。 */
export function yearSummary(state) {
  const records = state.year.records;
  const mine = records[PRO_USER_ID] ?? { w: 0, l: 0, streak: 0, best: 0 };
  const others = Object.entries(records).filter(([id]) => id !== PRO_USER_ID).map(([, record]) => record);
  const max = (key) => Math.max(0, ...others.map(key));
  const games = mine.w + mine.l;
  const rate = games ? mine.w / games : 0;
  const awards = [];
  if (games && games >= max((record) => record.w + record.l)) awards.push('最多対局賞');
  if (mine.w && mine.w >= max((record) => record.w)) awards.push('最多勝利賞');
  if (games >= 30 && rate >= max((record) => (record.w + record.l >= 30 ? record.w / (record.w + record.l) : 0))) awards.push('勝率一位賞');
  if (mine.best && mine.best >= max((record) => record.best)) awards.push('連勝賞');
  const titles = Object.entries(state.titles).filter(([, holder]) => holder === PRO_USER_ID).map(([id]) => proEvent(id)?.short ?? id);
  // 同期の羽音の1年(年間成績と、この年度の直接対決)。
  const hanane = Object.values(state.players).find((member) => member.story === HANANE);
  let rival = null;
  if (hanane) {
    const record = records[hanane.id] ?? { w: 0, l: 0 };
    const meetings = Object.values(state.games).filter((game) => game.user && game.winner && game.date >= yearStart(state.fy) && [game.a, game.b].includes(hanane.id));
    const won = meetings.filter((game) => (game.winner === 'a') === (game.a === PRO_USER_ID)).length;
    rival = { name: hanane.name, wins: record.w, losses: record.l, meetings: [won, meetings.length - won] };
  }
  const ranking = earningsRanking(state);
  const money = { ...(state.year.mine ?? { fee: 0, prize: 0, gig: 0 }), earned: ranking.amount, rank: ranking.rank, size: ranking.size, top10: ranking.rank <= 10 };
  if (money.top10 && money.earned > 0) awards.push('獲得賞金ランキング10位以内');
  // 年度の途中にデビューした半年の年度は、将棋大賞の記録部門の対象にしない(18章)。
  const half = halfYear(state);
  if (half) awards.length = 0;
  // 今年の目標の判子(達成・あと一歩・届かず)。
  const goals = state.goals?.ids?.length ? goalProgress({ ...state, yearDone: true }).map((goal) => ({ ...goal, stamp: goalStamp(goal) })) : [];
  const headlines = yearHeadlines((state.news ?? []).filter((item) => item.fy === state.fy));
  // 棋士の歩みの行(15-3の7): 段・クラス・組・優勝した棋戦と、来期に決まる昇段の見込み。
  const champions = Object.values(state.cycles)
    .filter((cycle) => cycle.done && cycle.champion === PRO_USER_ID && proEvent(cycle.event)?.kind !== 'title' && Object.values(state.games).some((game) => game.cycle === cycle.id && game.user && game.date >= yearStart(state.fy)))
    .map((cycle) => proEvent(cycle.event).name);
  const dan = state.players[PRO_USER_ID]?.dan ?? '四段';
  const junni = state.user.junniResult ?? null;
  const ryuo = state.user.ryuoResult ?? null;
  const nextCls = junni?.promoted ? NEXT_CLASS[junni.cls] ?? junni.cls : state.user.cls;
  const nextGroup = ryuo?.next ?? state.user.group;
  const projected = danFor({ dan, group: nextGroup, cls: nextCls, titles: state.user.titleCounts ?? {}, sinceWins: state.user.sinceWins ?? 0 });
  const startDan = state.user.danAtStart ?? dan;
  return {
    fy: state.fy, wins: mine.w, losses: mine.l, rate, best: mine.best, awards, titles, junni, rival, money, goals, headlines,
    // この年度の番勝負の結果(防衛・獲得・奪還・失冠・届かず。19-3の3)と、年度の終わりに持っているタイトル。
    titleLog: (state.year.titleLog ?? []).map((entry) => ({ ...entry, text: titleResultText(entry) })), crowns: crownsLabel(titles.length),
    ...(half ? { half: true, debut: state.debut } : {}),
    dan: projected, danUp: projected !== startDan ? { from: startDan, to: projected } : null,
    cls: state.user.cls, clsText: `${CLASS_NAMES[state.user.cls] ?? ''}${junni?.promoted ? ' 昇級' : ''}`, group: ryuo?.group ?? state.user.group, groupUp: Boolean(ryuo?.promoted), champions,
  };
}

const NEXT_CLASS = Object.freeze({ C2: 'C1', C1: 'B2', B2: 'B1', B1: 'A', A: 'A' });

/** 次の年度へ(順位戦のクラス・竜王戦の組・シードを持ち越す)。 */
export function startNextYear(source) {
  const state = structuredClone(source);
  if (!state.yearDone) return state;
  const rng = createRng(state.rng);
  const result = state.user.junniResult;
  if (result?.promoted) state.user.cls = NEXT_CLASS[result.cls] ?? result.cls;
  state.user.junniResult = null;
  // 竜王戦の組(ランキング戦の結果)と、それで決まる昇段(15-3の5)。
  if (state.user.ryuoResult) state.user.group = state.user.ryuoResult.next;
  state.user.ryuoResult = null;
  state.history = [...(state.history ?? []), state.summary].slice(-20);
  // その年度の勝ち負けを、棋士の通算に足す(25章)。
  for (const [id, record] of Object.entries(state.year.records ?? {})) {
    const member = state.players[id];
    if (!member) continue;
    member.career ??= { w: 0, l: 0, titles: {}, cups: {} };
    member.career.w += record.w ?? 0;
    member.career.l += record.l ?? 0;
  }
  state.fy += 1;
  state.date = yearStart(state.fy);
  state.year = emptyYear();
  state.yearDone = false;
  state.summary = null;
  pruneFinishedCycles(state);
  openYear(state, state.fy, rng);
  // 新しい年度の週と目標(目標は年度の始めに選び直す。13-3の7)。
  state.goals = null;
  state.prep = { id: null, stars: 0 };
  state.interview = null;
  state.news = [];
  state.week = newWeek(state, state.date);
  state.user.danAtStart = state.players[PRO_USER_ID]?.dan ?? '四段';
  checkDan(state);
  // 5年目・10年目・15年目……の年度の始まりの夜(docs/design/pro-year-design.mdの33-2)。
  const years = careerYears(state);
  if (years >= 5 && years % 5 === 0) queueProYearScene(state, { key: `pro-anniversary:${years}`, id: 'pro-anniversary', vars: { years: String(years) } });
  state.rng = rng.state;
  return state;
}

/**
 * 棋士の1年を始める(新四段のデビュー)。
 * debutは年度の途中のデビューの日(奨励会の前期の三段リーグを抜けた秋のデビューは10月1日。なければ4月1日)、
 * rivalDebutは羽音が棋戦に出始める日(なければdebut)、originは奨励会からの道(pro-year-origin.mjs。18章)。
 * @param {{
 *   seed: number, fiscalYear: number, roster: any, settings?: any, userLevel?: number, userName?: string, userGroup?: number, mentorName?: string,
 *   debut?: string | null, rivalDebut?: string | null, origin?: any,
 * }} options
 */
export function createProYear({ seed, fiscalYear, roster, settings = {}, userLevel = 20, userName = '', userGroup = 6, mentorName = '', debut = null, rivalDebut = null, origin = null }) {
  const rng = createRng(seed);
  const players = {};
  for (const member of Object.values(roster?.players ?? {})) {
    if (member.kind === 'pro') players[member.id] = copyMember(member);
  }
  const world = Number.isFinite(settings.world) ? settings.world : recommendedWorldLevel(userLevel);
  players[PRO_USER_ID] = {
    id: PRO_USER_ID, name: userName || 'あなた', kind: 'pro', dan: '四段', group: userGroup, rating: worldRating(userLevel, world), age: 18, story: null, you: true,
    career: { w: 0, l: 0, titles: {}, cups: {} },
  };
  // 羽音は、プレイヤーと同じ年度の新四段(3章の13)。竜王戦の組と順位戦のクラスもプレイヤーと同じところから。
  const hanane = Object.values(players).find((member) => member.story === HANANE);
  if (hanane) {
    hanane.dan = '四段';
    // デビューしたばかりなので、通算は0から(25章)。
    hanane.career = { w: 0, l: 0, titles: {}, cups: {} };
    hanane.group = clamp(Math.round(userGroup), 1, 6);
  }
  const fresh = new Set([PRO_USER_ID, hanane?.id].filter(Boolean));
  const titles = {};
  for (const event of TITLE_EVENTS) {
    const holder = event === 'ryuo' ? roster?.holder : roster?.titles?.[event];
    titles[event] = holder && !fresh.has(holder) && players[holder] ? holder : byRating(Object.values(players).filter((member) => !fresh.has(member.id)))[0]?.id ?? null;
  }
  // いまの保持者は、そのタイトルを少なくとも1期取ったことにする(名簿の外から選んだ保持者の通算が0期にならないように。25章)。
  for (const [event, holder] of Object.entries(titles)) {
    const member = holder ? players[holder] : null;
    if (member && !(member.career.titles[event] > 0)) member.career.titles[event] = 1;
  }
  const junniWorld = junniClasses(roster);
  const userClass = Object.entries(junniWorld).find(([, ids]) => ids.includes(PRO_USER_ID))?.[0] ?? 'C2';
  for (const cls of Object.keys(junniWorld)) junniWorld[cls] = junniWorld[cls].filter((id) => !fresh.has(id));
  if (hanane) junniWorld[userClass] = [...(junniWorld[userClass] ?? []), hanane.id];
  const state = {
    version: 1,
    ladder: LADDER_VERSION,
    seed,
    rng: 0,
    startFy: fiscalYear,
    fy: fiscalYear,
    debut: debutIn(fiscalYear, debut),
    rivalDebut: debutIn(fiscalYear, rivalDebut ?? debut),
    origin: origin ?? null,
    // 準備のあいだは、前の年度の始めから(デビュー前の対局を日付の順に決める)。
    date: yearStart(fiscalYear - 1),
    userName,
    userLevel,
    settings: { ...settings, world },
    players,
    titles,
    junni: junniWorld,
    user: { cls: userClass, group: clamp(Math.round(userGroup), 1, 6), seeds: {}, money: 0, gear: 0, fans: 0, crowns: 0, sinceWins: 0, titleCounts: {}, danAtStart: '四段', careerMarks: {} },
    cycles: {},
    games: {},
    nextGame: 1,
    pending: null,
    year: emptyYear(),
    yearDone: false,
    summary: null,
    history: [],
    log: [],
  };
  // デビュー前に始まった期(前の年度)から作る。番勝負やリーグは、この年度の中を日付どおりに進む。
  openYear(state, fiscalYear - 1, rng);
  openYear(state, fiscalYear, rng);
  run(state, addDays(state.debut, -1), rng);
  state.date = state.debut;
  state.year = emptyYear();
  state.user.money = 0;
  state.study = emptyStudy(state);
  // 5人(師匠・兄弟子・同期3人)と絆(15-3の1・3)。
  state.people = pickPeople(state.players, { seed, mentorName, studyMembers: state.study.members, userId: PRO_USER_ID });
  state.bonds = emptyBonds(state.people);
  state.log = [];
  state.condition = CONDITION_DEFAULT;
  state.prep = { id: null, stars: 0 };
  // 分身・ニュース・ファンレター・取材・仕事(14章)。
  state.avatar = emptyAvatar();
  state.news = [];
  state.letters = [];
  state.interview = null;
  state.work = null;
  state.week = newWeek(state, state.debut);
  // 年度の途中のデビュー(秋)は、1年目が半年。今年の目標は選ばず(順位戦も新人王戦もまだ)、次の年度の4月に選ぶ(18章)。
  if (halfYear(state)) state.goals = { fy: fiscalYear, ids: [], target: {}, done: {}, half: true };
  state.rng = rng.state;
  return state;
}

/** デビューの日(年度の中の日だけ。なければ年度の4月1日)。 */
function debutIn(fy, date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= yearStart(fy) && date <= yearEnd(fy) ? date : yearStart(fy);
}

/** いまの年度が、年度の途中にデビューした半年の年度か(18章)。 */
export const halfYear = (state) => Boolean(state?.debut) && state.debut > yearStart(state.fy) && state.debut <= yearEnd(state.fy);

// ---- 1週を選んで過ごす(13章)

/**
 * 新しい週。行動は、先週選んだもの(carry)を持ち越して始める(16-3の1)。
 * 実際の行動は、週を見る・選ぶ・進めるときに`seedWeek`が今週に合わせて入れる。
 * @param {any} state
 * @param {string} date
 * @param {(string | null)[] | null} [carry] 先週の行動(なければ、おすすめで始める)
 */
function newWeek(state, date, carry = null) {
  const range = weekRange(date, state.fy);
  return {
    start: range.start, end: range.end, actions: [], carry: Array.isArray(carry) ? [...carry] : null, seeded: false, marks: [], applied: false, stops: [], log: [], cond0: clampCondition(state.condition ?? CONDITION_DEFAULT),
    events: [], gains: {}, fans0: state.user?.fans ?? 0, quote: null,
  };
}

/** 今週の出来事(ニュースの見出しの元。14-3の3)。 */
function noteEvent(state, event) {
  if (!state.week) return;
  state.week.events = [...(state.week.events ?? []), event].slice(-20);
}

/** 分身に経験を足す(14-3の2)。Lvが上がった能力は週のまとめの1行に。 */
function grow(state, gains) {
  if (!gains || !Object.keys(gains).length) return [];
  const { avatar, ups } = gainAvatar(state.avatar, gains);
  state.avatar = avatar;
  if (state.week) state.week.gains = mergeGains(state.week.gains, gains);
  for (const up of ups) noteWeek(state, 'avatar', `分身の${up.label}がLv${up.to}に`);
  return ups;
}

/** どれかのタイトル戦の本戦・リーグに入ったか(解説の仕事が開く条件の1つ。目標の判定と同じ)。 */
function reachedMainStage(state) {
  return Object.values(state.games).some((game) => game.user && proEvent(game.event)?.kind === 'title'
    && ['knockout', 'league'].includes(proEvent(game.event)?.stages?.[game.stage]?.type));
}

/** プレイヤーがタイトルの番勝負に出ているか(挑戦が決まったかの判定)。 */
function userInTitleSeries(state) {
  return Object.values(state.cycles).some((cycle) => {
    const stage = cycle.stages?.[cycle.stage];
    return !cycle.done && stage?.started !== false && proEvent(cycle.event)?.stages?.[stage?.index ?? -1]?.title
      && (stage.series?.a === PRO_USER_ID || stage.series?.b === PRO_USER_ID);
  });
}

/** 解説の仕事が開いているか(ファン300人か、本戦・リーグ入り)。 */
function kaisetsuOpen(state) {
  return (state.user?.fans ?? 0) >= KAISETSU_FANS || reachedMainStage(state);
}

/** 解説の仕事で見る注目局(この2週に決着した、ほかの棋士どうしの対局。タイトル戦を先に)。 */
function kaisetsuGame(state, weekStart) {
  const from = addDays(weekStart, -14);
  const games = Object.values(state.games).filter((game) => !game.user && game.winner && game.rec && game.date >= from && game.date < weekStart);
  const titleOf = (game) => (proEvent(game.event)?.stages?.[game.stage]?.title ? 1 : 0);
  return games.sort((a, b) => titleOf(b) - titleOf(a) || b.date.localeCompare(a.date) || String(a.id).localeCompare(String(b.id)))[0] ?? null;
}

/** 今週の出来事を1行残す(週のまとめ)。 */
function noteWeek(state, kind, text) {
  if (!state.week) return;
  state.week.log = [...(state.week.log ?? []), { kind, text }].slice(-12);
}

/** 週の中のプレイヤーの公式戦(決まっていないもの。見込みの次の対局も入れる)。 */
function weekUserGames(state, preview) {
  const { start, end } = state.week;
  const games = Object.values(state.games).filter((game) => game.user && !game.winner && game.date >= start && game.date <= end)
    .map((game) => ({ id: game.id, date: game.date, label: game.label, opponentId: game.a === PRO_USER_ID ? game.b : game.a, twoDay: Boolean(game.twoDay) }));
  if (preview && preview.date >= start && preview.date <= end && !games.some((game) => game.id === preview.gameId)) {
    games.push({ id: preview.gameId, date: preview.date, label: preview.label, opponentId: preview.opponentId, twoDay: Boolean(preview.twoDay) });
  }
  return games.sort((a, b) => a.date.localeCompare(b.date));
}

/** 今週の研究会の日(行けるもの)。 */
function weekStudyDay(state) {
  if (!state.study?.members?.length) return null;
  const { start, end } = state.week;
  const from = [addDays(start, -1), state.study.last ?? '', addDays(state.date, -1)].sort().pop();
  return studyDaysBetween(from, addDays(end, 1), userBusy(state)).find((day) => day >= start && day <= end && day >= state.date) ?? null;
}

/** 今週の将棋まつり(行けるもの)。 */
function weekFestival(state) {
  const { start, end } = state.week;
  const visited = new Set((state.festivals ?? []).map((item) => item.date));
  return yearFestivals(state).find((item) => item.date >= start && item.date <= end && item.date >= state.date && !visited.has(item.date)) ?? null;
}

/**
 * 絆の場面を見た印(15-3の4)。
 * @param {any} source
 * @param {string} id 人のid
 * @param {number} level 段
 */
export function seeBondScene(source, id, level) {
  if (!source?.bonds?.[id]) return source;
  return { ...source, bonds: markBondScene(source.bonds, id, level) };
}

/** 5人の札(人の1行とシート。15-3の1・3)。 */
export function peopleView(state) {
  return BOND_ROLES.map((role) => {
    const id = state?.people?.[role];
    if (!id || !state.players?.[id]) return null;
    const points = state.bonds?.[id]?.points ?? 0;
    const level = bondLevel(points);
    const next = bondNext(points);
    const def = BOND_DEFS[role];
    return {
      role, id, rel: def.rel, name: nameOf(state, id), dan: state.players[id].dan ?? '', story: state.players[id].story ?? null, icon: def.icon || nameOf(state, id).slice(0, 1),
      level, points, next, perk: def.perk, perkOn: level >= 5, meet: def.meet, effect: def.effect,
      // 次の場面まで(段2〜5のうち場面のある段)。
      nextScene: def.scenes.find((at) => at > level) ?? null,
    };
  }).filter(Boolean);
}

/**
 * 今週の画面の形(13-3の1・2・9)。
 * @param {any} state
 */
export function weekView(source) {
  if (!source?.week || source.yearDone) return null;
  // 前の進め方(次の対局日へ)で週を越えていたら、今の日の週として見る。
  const state = source.week.end < source.date && !source.pending ? { ...source, week: newWeek(source, source.date, carryOf(source.week)) } : source;
  const week = state.week;
  const preview = state.pending?.gameId
    ? { date: state.pending.date, label: state.pending.label, opponentId: state.pending.opponentId, gameId: state.pending.gameId, twoDay: state.pending.twoDay }
    : previewNextGame(state);
  const games = weekUserGames(state, preview);
  const slots = weekSlots(games.reduce((sum, game) => sum + (game.twoDay ? 2 : 1), 0));
  const study = weekStudyDay(state);
  const festival = weekFestival(state);
  const nextOpponent = preview?.opponentId ?? null;
  const gear = state.user.gear ?? 0;
  const stars = nextOpponent ? starsFor(state.prep, nextOpponent) : 0;
  const capExtra = hasPerk(state, 'senior') ? 1 : 0;
  const condition = clampCondition(state.condition ?? CONDITION_DEFAULT);
  const actions = [];
  // 右の効き目と、分身の経験(14-3の2)。
  const avatarText = (gains) => (gains ? `分身：${gainsText(gains)}` : '');
  if (nextOpponent) actions.push({ ...WEEK_ACTIONS.research, target: card(state, nextOpponent), effect: stars >= prepCap(gear, capExtra) ? `対策 ★${stars}（いまの道具では上限）` : `対策 ★${stars} → ★${researched(state.prep, nextOpponent, gear, capExtra).stars}`, full: stars >= prepCap(gear, capExtra), grow: avatarText(AVATAR_GAINS.research) });
  actions.push({ ...WEEK_ACTIONS.rest, effect: condition >= CONDITION_LABELS.length - 1 ? '調子はもういちばん上' : `調子 ${CONDITION_LABELS[condition]} → ${CONDITION_LABELS[clampCondition(condition + 1)]}`, grow: avatarText(AVATAR_GAINS.rest) });
  if (study) actions.push({ ...WEEK_ACTIONS.study, date: study, dateText: dateLabel(study), effect: '研究仲間の対策 ★1', grow: avatarText(AVATAR_GAINS.study) });
  if (festival) actions.push({ ...WEEK_ACTIONS.festival, date: festival.date, dateText: dateLabel(festival.date), name: festival.name, effect: '謝礼とファン・調子−1', grow: avatarText(AVATAR_GAINS.festival) });
  // 仕事の依頼(14-3の1)。週に1つまで。
  const slotsNow = weekSlots(games.reduce((sum, game) => sum + (game.twoDay ? 2 : 1), 0));
  const open = kaisetsuOpen(state);
  const featured = open ? kaisetsuGame(state, week.start) : null;
  const offers = workOffers({ weekStart: week.start, seed: state.seed ?? 0, kaisetsuOpen: open, kaisetsuGame: featured, slots: slotsNow, lastWeek: week.end >= yearEnd(state.fy) });
  const works = [];
  for (const id of offers) {
    const def = WORKS[id];
    const date = addDays(weekRange(week.start, state.fy).monday, def.day);
    if (date < state.date || date > week.end || games.some((game) => game.date === date)) continue;
    const best = workReward(id, { score: def.scoreMax });
    const quick = workReward(id, { quick: true });
    works.push({
      id: `work-${id}`, work: id, label: def.title, icon: def.icon, note: `${def.client}・${def.note}`, date, dateText: dateLabel(date),
      effect: best.fee === quick.fee ? `${best.fee}万円・ファン＋${best.fans}` : `最大${best.fee}万円・ファン＋${quick.fans}〜`,
      grow: avatarText(def.gains), game: id === 'kaisetsu' ? featured?.id ?? null : null,
    });
  }
  actions.push(...works);
  // 人に会う(15-3の2)。週に1人まで。
  const meets = [];
  // 番勝負を戦っている相手とは会わない(23章。対局前に相手から閃きをもらうちぐはぐをなくす)。
  const heldRivals = seriesRivalIds(state);
  for (const role of BOND_ROLES) {
    const id = state.people?.[role];
    if (!id || !state.players[id] || heldRivals.has(id)) continue;
    const def = BOND_DEFS[role];
    const points = state.bonds?.[id]?.points ?? 0;
    let effect = def.effect;
    if (role === 'senior') effect = nextOpponent ? `${nameOf(state, nextOpponent)}の対策 ★＋1` : '研究（次の相手が決まっていない）';
    else if ((role === 'mentor' || role.startsWith('peer')) && condition >= CONDITION_LABELS.length - 1) effect = '調子はもういちばん上';
    else if (role === 'hanane' && (state.user.hananeHint ?? 0) > 0) effect = '羽音戦の閃き＋1（もう足してある）';
    meets.push({
      id: `meet-${role}`, meet: role, person: card(state, id), label: `${def.rel}：${nameOf(state, id)}`, icon: def.icon || nameOf(state, id).slice(0, 1), note: def.meet,
      effect, grow: `${avatarText(def.gains)}・絆＋${BOND_MEET}`, rel: def.rel, level: bondLevel(points), next: bondNext(points),
    });
  }
  actions.push(...meets);
  // 解説の仕事の鍵(開く前だけ。あと何人で開くか。D:5-2)。
  const lockedWork = !open && offers.length ? { id: 'kaisetsu', label: WORKS.kaisetsu.title, icon: WORKS.kaisetsu.icon, need: KAISETSU_FANS - (state.user.fans ?? 0) } : null;
  const days = weekRange(week.start, state.fy).days.map((date) => ({
    date,
    dow: '日月火水木金土'[weekdayOf(date)],
    inYear: date >= yearStart(state.fy) && date <= yearEnd(state.fy),
    past: date < state.date,
    today: date === state.date,
    game: games.some((game) => game.date === date || (game.twoDay && addDays(game.date, -1) === date)),
    study: study === date,
    festival: festival?.date === date,
  }));
  return {
    number: weekNumber(week.start, state.fy),
    start: week.start,
    end: week.end,
    startText: dateLabel(week.start),
    endText: dateLabel(week.end),
    days,
    games: games.map((game) => ({ ...game, dateText: dateLabel(game.date), opponent: card(state, game.opponentId), stars: starsFor(state.prep, game.opponentId), weight: state.games[game.id] ? gameWeight(state, state.games[game.id]) : 'mid' })),
    slots,
    // 今週の行動(まだ選び直していなければ、先週の持ち越しとおまかせで埋めた形。16-3の1)。
    ...weekChoice(week, { slots, actions, condition, stars, cap: prepCap(gear, capExtra), canResearch: Boolean(nextOpponent) }),
    applied: Boolean(week.applied),
    actions,
    condition,
    conditionLabel: CONDITION_LABELS[condition],
    hintBonus: conditionHintBonus(condition),
    prep: nextOpponent ? { opponent: card(state, nextOpponent), stars, cap: prepCap(gear, capExtra) } : null,
    lastWeek: state.lastWeek ?? null,
    lockedWork,
    avatar: avatarView(state.avatar, week.gains ?? {}),
    people: peopleView(state),
    news: (state.news ?? []).at(-1) ?? null,
    interview: state.interview ?? null,
    work: state.work ?? null,
    // 自分の公式戦がもう残っていない・残りが順位戦だけ(年度を締められる。15-3の6)。
    seasonOver: !preview && !state.pending && !state.festival && !state.work,
    closable: closableKind(state, preview),
    weeksLeft: Math.max(0, Math.ceil(((toDate(yearEnd(state.fy)) - toDate(week.end)) / 86400000) / 7)),
  };
}

/** 週に1つまでの行動の仲間(研究会・まつりはそれぞれ1回、仕事と人に会うは種類で1つ)。同じ仲間ならtrue。 */
function sameKind(a, b) {
  if (!a || !b) return false;
  if (a === b) return a === 'study' || a === 'festival' || a.startsWith('work-') || a.startsWith('meet-');
  if (a.startsWith('work-') && b.startsWith('work-')) return true;
  return a.startsWith('meet-') && b.startsWith('meet-');
}

/**
 * 今週の行動の形(16-3の1)。選び直していない週は、先週の行動(`carry`。前の保存では週の`actions`)を同じ順に入れ、
 * 今週に選べないものと足りない枠は、おまかせの決まり(13-3の10)で埋める。
 * 印は、先週と同じ`carry`・おまかせで入れた`auto`・はじめの週のおすすめ`recommend`・自分で選んだ`null`。
 * @param {any} week
 * @param {{ slots: number, actions: { id: string }[], condition: number, stars: number, cap: number, canResearch: boolean }} options
 * @returns {{ chosen: (string | null)[], marks: (string | null)[], carried: 'carry' | 'recommend' | null }}
 */
function weekChoice(week, { slots, actions, condition, stars, cap, canResearch }) {
  if (week.seeded || week.applied) {
    const chosen = Array.from({ length: slots }, (_, index) => week.actions?.[index] ?? null);
    const marks = Array.from({ length: slots }, (_, index) => week.marks?.[index] ?? null);
    return { chosen, marks, carried: carriedKind(marks) };
  }
  const prev = Array.isArray(week.carry) ? week.carry : week.actions?.length ? week.actions : null;
  const ids = new Set(actions.map((item) => item.id));
  const chosen = [];
  const marks = [];
  for (let index = 0; index < slots; index += 1) {
    const action = prev ? prev[index] : undefined;
    if (prev && action === null && index < prev.length) {
      // 「何もしない」も持ち越す(選んだのは遊ぶ人。N:3-4)。
      chosen.push(null);
      marks.push('carry');
    } else if (action && ids.has(action) && !chosen.some((item) => sameKind(item, action))) {
      chosen.push(action);
      marks.push('carry');
    } else {
      chosen.push(undefined);
      marks.push(prev ? 'auto' : 'recommend');
    }
  }
  const auto = autoActions({ slots, condition, stars, cap, canResearch });
  // 持ち越した行動の効き目を先に数えてから、空いた枠をおまかせで埋める。
  let cond = condition;
  let star = stars;
  for (const action of chosen) {
    if (action === 'rest') cond += 1;
    if (action === 'research') star += 1;
  }
  for (let index = 0; index < slots; index += 1) {
    if (chosen[index] !== undefined) continue;
    const next = autoActions({ slots: 1, condition: cond, stars: star, cap, canResearch })[0] ?? auto[index] ?? 'rest';
    chosen[index] = ids.has(next) ? next : ids.has('rest') ? 'rest' : null;
    if (chosen[index] === 'rest') cond += 1;
    if (chosen[index] === 'research') star += 1;
  }
  return { chosen, marks, carried: carriedKind(marks) };
}

/** 見出しの印(全部が先週と同じなら「先週と同じ」、はじめの週なら「おすすめ」)。 */
function carriedKind(marks) {
  if (!marks.length) return null;
  if (marks.every((mark) => mark === 'recommend')) return 'recommend';
  if (marks.some((mark) => mark === 'carry' || mark === 'auto')) return 'carry';
  return null;
}

/** 今週の行動を、見えている形(持ち越し・おまかせ)のまま決めて書き込む。選ぶ・進める前に呼ぶ。 */
function seedWeek(state) {
  const week = state.week;
  if (!week || week.seeded || week.applied) return;
  const view = weekView(state);
  if (!view) return;
  week.actions = [...view.chosen];
  week.marks = [...view.marks];
  week.seeded = true;
}

/**
 * 行動の札を押す(16-3の2)。押した行動が新しい枠に入り、枠がいっぱいなら、いちばん古い(①)ほかの行動が押し出される。
 * 研究と休むは2つの枠に入れられる(2回押すと2つ、もう1回押すと外れる)。ほかの行動は、もう入っていれば外れる。
 * 研究会・まつり・仕事・人に会うのような週に1つまでの行動は、同じ仲間の前のものと入れ替わる。
 * @param {any} source
 * @param {string} action
 */
export function pushWeekAction(source, action) {
  const state = structuredClone(source);
  if (!state.week || state.week.applied) return state;
  seedWeek(state);
  const view = weekView(state);
  if (!view || !view.slots || !view.actions.some((item) => item.id === action)) return state;
  const max = action === 'research' || action === 'rest' ? view.slots : 1;
  let list = state.week.actions.slice(0, view.slots).filter(Boolean);
  if (list.filter((item) => item === action).length >= max) list = list.filter((item) => item !== action);
  else {
    list = list.filter((item) => !sameKind(item, action));
    if (list.length >= view.slots) list.splice(list.findIndex((item) => item !== action), 1);
    list.push(action);
  }
  state.week.actions = Array.from({ length: view.slots }, (_, index) => list[index] ?? null);
  state.week.marks = [];
  return state;
}

/**
 * 今週の行動を全部空ける(「何もしない」)。
 * @param {any} source
 */
export function clearWeekActions(source) {
  const state = structuredClone(source);
  if (!state.week || state.week.applied) return state;
  seedWeek(state);
  state.week.actions = state.week.actions.map(() => null);
  state.week.marks = [];
  return state;
}

/**
 * 今週の行動を選ぶ(週を進める前なら何度でも選び直せる。13-2の画面の設計メモ)。nullで枠を空ける。
 * @param {any} source
 * @param {number} slot
 * @param {string | null} action
 */
export function chooseWeekAction(source, slot, action) {
  const state = structuredClone(source);
  if (!state.week || state.week.applied) return state;
  seedWeek(state);
  const view = weekView(state);
  if (!view || slot < 0 || slot >= view.slots) return state;
  if (action && !view.actions.some((item) => item.id === action)) return state;
  // 研究会とまつりは週に1回(同じ日に2つは行けない)。
  if (action && (action === 'study' || action === 'festival') && state.week.actions.some((item, index) => item === action && index !== slot)) return state;
  // 仕事は週に1つまで(14-3の1)。
  if (action?.startsWith('work-') && state.week.actions.some((item, index) => String(item ?? '').startsWith('work-') && index !== slot)) return state;
  // 人に会うのは週に1人まで(15-3の2)。
  if (action?.startsWith('meet-') && state.week.actions.some((item, index) => String(item ?? '').startsWith('meet-') && index !== slot)) return state;
  const actions = [...state.week.actions];
  actions[slot] = action ?? null;
  state.week.actions = actions.slice(0, view.slots);
  state.week.marks = [];
  return state;
}

/** 週の行動を、週の始めにまとめて効かせる(研究・休む)。研究会とまつりは、その日に止まる。 */
function applyWeek(state, view) {
  const week = state.week;
  week.cond0 = clampCondition(state.condition ?? CONDITION_DEFAULT);
  const chosen = (week.actions ?? []).slice(0, view.slots).filter(Boolean);
  const gear = state.user.gear ?? 0;
  const capExtra = hasPerk(state, 'senior') ? 1 : 0;
  const target = view.prep?.opponent?.id ?? null;
  // 師匠との絆の段5: 大一番の週の始めに、師匠の電話で調子＋1(15-3の3)。
  if (hasPerk(state, 'mentor') && (view.games ?? []).some((game) => game.weight === 'big')) {
    state.condition = clampCondition((state.condition ?? CONDITION_DEFAULT) + 1);
    noteWeek(state, 'bond', `${nameOf(state, state.people.mentor)}から電話（調子＋1）`);
  }
  for (const action of chosen) {
    if (String(action).startsWith('meet-')) {
      const role = String(action).slice(5);
      const id = state.people?.[role];
      if (!id || seriesRivalIds(state).has(id)) continue;
      if (role === 'senior') {
        if (target) state.prep = researched(state.prep, target, gear, capExtra);
      } else if (role === 'hanane') state.user.hananeHint = 1;
      else state.condition = clampCondition((state.condition ?? CONDITION_DEFAULT) + 1);
      noteWeek(state, 'meet', `${BOND_DEFS[role].rel}の${nameOf(state, id)}と会う${role === 'senior' && target ? `（${nameOf(state, target)}の対策 ★${state.prep.stars}）` : ''}`);
      grow(state, BOND_DEFS[role].gains);
      bond(state, id, BOND_MEET);
    } else if (action === 'research' && target) {
      state.prep = researched(state.prep, target, gear, capExtra);
      noteWeek(state, 'research', `研究 → ${nameOf(state, target)}の対策 ★${state.prep.stars}`);
      grow(state, AVATAR_GAINS.research);
    } else if (action === 'rest') {
      state.condition = clampCondition((state.condition ?? CONDITION_DEFAULT) + 1);
      noteWeek(state, 'rest', '休む');
      grow(state, AVATAR_GAINS.rest);
    } else if (String(action).startsWith('work-')) {
      const item = view.actions.find((entry) => entry.id === action);
      if (item) week.stops.push({ kind: 'work', date: item.date, work: item.work, game: item.game ?? null });
    } else if (action === 'study') {
      const item = view.actions.find((entry) => entry.id === 'study');
      if (item) week.stops.push({ kind: 'study', date: item.date });
    } else if (action === 'festival') {
      const item = view.actions.find((entry) => entry.id === 'festival');
      if (item) week.stops.push({ kind: 'festival', date: item.date });
    }
  }
  week.stops.sort((a, b) => a.date.localeCompare(b.date));
  week.applied = true;
}

const HANANE_NEWS_LINES = Object.freeze([
  '記事、ちょっと大げさじゃない？ 次の対局で白黒つけようよ。',
  '新聞、読んだよ。浮かれてる余裕なんてないでしょ。',
  'その記事、一応とっておいたよ。追いつかれる前に、もっと先へ行くから。',
]);

/** 週の将棋ニュースを作って残す。ファンレター・取材の依頼もここで決める(14-3の3・5・6)。 */
function writeNews(state, week, lines) {
  const number = weekNumber(week.start, state.fy);
  const seed = festivalSeed(state, `news-${week.start}`);
  const events = [...(week.events ?? [])];
  // ファンの節目(手紙が届く)。
  const letters = fanLettersBetween(week.fans0 ?? 0, state.user.fans ?? 0, seed).map((letter) => ({ ...letter, fy: state.fy, week: number }));
  if (letters.length) {
    state.letters = [...(state.letters ?? []), ...letters].slice(-20);
    events.push({ kind: 'fansMark', fans: letters.at(-1).mark });
  }
  // 記録の1行(自分が10位以内の部門)。
  const records = state.year?.records ?? {};
  const ranks = RECORD_KINDS.map((kind) => ({ kind, row: recordRanking(records, kind.id, PRO_USER_ID).you })).filter((item) => item.row);
  const record = ranks.length ? `記録：${ranks.slice(0, 2).map((item) => `${item.kind.label.replace(/（.*）/, '')} ${item.row.rank}位（${recordValueText(item.kind.id, item.row.value)}）`).join('・')}` : '';
  // ふつうの週は、棋界の話題(勝率の1位など)。
  const leader = recordRanking(records, 'wins', PRO_USER_ID).top[0];
  const world = leader ? `${nameOf(state, leader.id)}、今年度${leader.value}勝で勝数の首位` : '';
  const you = `${state.userName || 'あなた'}${state.players[PRO_USER_ID]?.dan ?? '四段'}`;
  const news = buildNews({ number, start: week.start, end: week.end, events, lines, you, world, quote: week.quote ?? null, letter: letters.at(-1) ?? null, record });
  if (news.mine) news.hanane = HANANE_NEWS_LINES[seed % HANANE_NEWS_LINES.length];
  state.news = [...(state.news ?? []), { ...news, fy: state.fy }].slice(-60);
  // 取材の依頼(次の週。答えなければその週で消える)。
  const worth = [...events].sort((a, b) => (NEWS_WEIGHT[b.kind] ?? 0) - (NEWS_WEIGHT[a.kind] ?? 0)).find((event) => interviewFor(event, seed));
  state.interview = worth ? { ...interviewFor(worth, seed), week: number + 1 } : null;
}

/** 週を閉じて、まとめを残し、次の週へ(年度の終わりなら年度のまとめ)。 */
function closeWeek(state) {
  const week = state.week;
  const lines = (week.log ?? []).map((item) => item.text);
  const cond1 = clampCondition(state.condition ?? CONDITION_DEFAULT);
  if (cond1 !== week.cond0) lines.push(`調子 ${CONDITION_LABELS[week.cond0]} → ${CONDITION_LABELS[cond1]}`);
  // 羽音とタイトル戦の結果(あれば)。
  for (const game of Object.values(state.games)) {
    if (game.user || !game.winner || game.date < week.start || game.date > week.end) continue;
    const winner = game.winner === 'a' ? game.a : game.b;
    const hanane = [game.a, game.b].find((id) => state.players[id]?.story === HANANE);
    if (hanane) lines.push(`羽音 ${gameLabel(state, game)} ${winner === hanane ? '勝ち' : '負け'}`);
    else if (proEvent(game.event)?.stages[game.stage]?.title) lines.push(`${proEvent(game.event).name} ${nameOf(state, winner)}の勝ち`);
  }
  state.lastWeek = { number: weekNumber(week.start, state.fy), lines: lines.slice(0, 4) };
  writeNews(state, week, lines);
  if (week.end >= yearEnd(state.fy)) {
    state.date = yearEnd(state.fy);
    state.yearDone = true;
    state.summary = yearSummary(state);
    return;
  }
  state.date = addDays(week.end, 1);
  state.week = newWeek(state, state.date, carryOf(week));
}

/** 次の週へ持ち越す行動。枠の少ない週(対局のある週)のあとも、その前に選んでいた2つめを覚えておく。 */
function carryOf(week) {
  const actions = (week?.actions ?? []).slice();
  const before = Array.isArray(week?.carry) ? week.carry : [];
  return [...actions, ...before.slice(actions.length)];
}

/**
 * 今週を進める(13-3の1)。研究会・まつり・自分の公式戦の日で止まり、終わったらもう一度呼ぶと続きから進む。
 * @param {any} source
 * @returns {any} 新しい状態(週が終わったら次の週。lastWeekにまとめ)
 */
export function advanceWeek(source) {
  const state = structuredClone(source);
  if (state.pending || state.yearDone || state.festival || state.work) return state;
  if (!state.week?.start || state.week.end < state.date) state.week = newWeek(state, state.date, carryOf(state.week));
  const rng = createRng(state.rng);
  if (!state.week.applied) {
    seedWeek(state);
    applyWeek(state, weekView(state));
  }
  const week = state.week;
  for (const stop of week.stops) {
    if (stop.done) continue;
    if (stop.date < state.date) {
      stop.done = true;
      continue;
    }
    if (run(state, stop.date, rng)) {
      state.rng = rng.state;
      return state;
    }
    stop.done = true;
    if (stop.kind === 'study') openStudy(state, stop.date, rng);
    else if (stop.kind === 'work') openWork(state, stop);
    else {
      const festival = yearFestivals(state).find((item) => item.date === stop.date);
      if (festival) openFestival(state, festival);
    }
    state.rng = rng.state;
    return state;
  }
  if (run(state, week.end, rng)) {
    state.rng = rng.state;
    return state;
  }
  state.rng = rng.state;
  closeWeek(state);
  return state;
}

/**
 * 次の自分の公式戦の週まで、おまかせで進める(13-3の10)。対局の日で止まる。
 * @param {any} source
 */
export function autoWeeks(source) {
  let state = source;
  for (let guard = 0; guard < 60; guard += 1) {
    if (state.pending || state.yearDone || state.festival || state.work) return state;
    if (!state.week?.applied) {
      const view = weekView(state);
      const actions = autoActions({
        slots: view.slots,
        condition: view.condition,
        stars: view.prep?.stars ?? 0,
        cap: view.prep?.cap ?? 1,
        canResearch: Boolean(view.prep),
      });
      state = structuredClone(state);
      state.week.actions = actions;
      state.week.marks = [];
      state.week.seeded = true;
    }
    state = advanceWeek(state);
  }
  return state;
}

/**
 * 年度を締められるか(15-3の6)。自分の公式戦がもうない('over')か、ほかの棋戦はすべて敗退していて、この年度に残るのが順位戦だけ('junni')。
 * @param {any} state
 * @param {any} [preview] 次の自分の対局の見込み(weekViewで出したもの)
 * @returns {'over' | 'junni' | null}
 */
function closableKind(state, preview) {
  if (!state || state.pending || state.festival || state.work || state.yearDone) return null;
  if (!preview) return 'over';
  if (state.games[preview.gameId] && state.games[preview.gameId].event !== 'meijin') return null;
  const fyEnd = yearEnd(state.fy);
  for (const cycle of Object.values(state.cycles)) {
    if (!cycle.withUser || cycle.done || cycle.event === 'meijin') continue;
    const status = userStatus(state, cycle);
    if (!status?.alive) continue;
    if (status.waiting && stageWindow(cycle, proEvent(cycle.event).stages[cycle.entry ?? 0]).start > fyEnd) continue;
    return null;
  }
  return 'junni';
}

/**
 * 年度を締める(15-3の6)。残りの週は世界だけ進め(順位戦の残りは分身に任せる)、年度のまとめへ。
 * ニュースは残りの大きな出来事を1枚(「年度末の将棋界」)にまとめる。
 * @param {any} source
 */
export function closeYearEarly(source) {
  const view = weekView(source);
  if (!view?.closable) return source;
  const from = source.date;
  const number = weekNumber(source.week?.start ?? from, source.fy);
  let state = source;
  let auto = 0;
  for (let guard = 0; guard < 200 && !state.yearDone; guard += 1) {
    state = advanceToNextGame(state);
    if (state.pending?.gameId) {
      state = recordProGame(state, 'auto').state;
      auto += 1;
    } else if (state.pending) state = { ...state, pending: null };
  }
  state = structuredClone(state);
  const lines = [];
  for (const cycle of Object.values(state.cycles)) {
    const event = proEvent(cycle.event);
    if (!cycle.done || !cycle.champion) continue;
    const last = Object.values(state.games).filter((game) => game.cycle === cycle.id && game.winner).map((game) => game.date).sort().pop();
    if (!last || last < from) continue;
    lines.push(event.kind === 'title' ? `${event.name}、${nameOf(state, cycle.champion)}が${event.short}に` : `${event.name}、${nameOf(state, cycle.champion)}が優勝`);
  }
  if (auto) lines.unshift(`順位戦の残り${auto}局は分身が指した`);
  state.news = [...(state.news ?? []), {
    number, start: from, end: yearEnd(state.fy), headline: '年度末の将棋界', lead: `${dateLabel(from)}から年度の終わりまでの、将棋界の結果。`, lines: lines.slice(0, 4),
    record: '', letter: null, hanane: '', kind: 'world', mine: false, weight: 0, fy: state.fy, closed: true,
  }].slice(-60);
  state.interview = null;
  state.date = yearEnd(state.fy);
  state.yearDone = true;
  state.summary = { ...yearSummary(state), closedEarly: from, autoGames: auto };
  return state;
}

/**
 * 年度のまとめのあとの「棋士の世界に残す」を選んだ印(15-3の8)。名簿を書くのは対局画面(pro-writeback.mjs)。
 * @param {any} source
 * @param {{ keep: boolean, always?: boolean, items?: { ok: boolean, text: string }[] }} choice
 */
export function markWriteBack(source, { keep, always = false, items = [] }) {
  if (!source?.yearDone || !source.summary) return source;
  return {
    ...source,
    summary: { ...source.summary, writeBack: keep ? 'kept' : 'skipped', writeBackItems: keep ? items : [] },
    settings: { ...(source.settings ?? {}), writeBack: always ? 'always' : (source.settings?.writeBack === 'always' && keep ? 'always' : null) },
  };
}

// ---- 棋士の仕事(14-3の1)

/** 仕事の日: その日で止まり、仕事の札を出す(遊ぶか、さっと済ませる)。 */
function openWork(state, stop) {
  const def = workDef(stop.work);
  if (!def) return;
  state.date = stop.date;
  state.work = { id: def.id, date: stop.date, dateText: dateLabel(stop.date), game: stop.game ?? null, seed: festivalSeed(state, `work-${stop.date}`) };
}

/** 仕事の札の形。 */
export function workView(state) {
  const work = state?.work;
  const def = work ? workDef(work.id) : null;
  if (!def) return null;
  const best = workReward(def.id, { score: def.scoreMax });
  const quick = workReward(def.id, { quick: true });
  const game = work.game ? state.games[work.game] : null;
  return {
    ...work, label: def.title, icon: def.icon, client: def.client, note: def.note, play: def.play, scoreMax: def.scoreMax,
    best, quick, bestGrow: gainsText(best.gains), quickGrow: gainsText(quick.gains),
    gameLabel: game ? `${gameLabel(state, game)} ${nameOf(state, game.a)}－${nameOf(state, game.b)}` : '',
  };
}

/**
 * 仕事を終える(遊んだ出来か、さっと済ませた)。謝礼・ファン・分身の経験(14-3の1)。指導の仕事は指導対局の記録から呼ぶ。
 * @param {any} source
 * @param {{ score?: number, quick?: boolean }} [result]
 */
export function finishWork(source, result = {}) {
  const state = structuredClone(source);
  return { state, ...settleWork(state, result) };
}

function settleWork(state, { score = 0, quick = false } = {}) {
  const work = state.work;
  const def = work ? workDef(work.id) : null;
  if (!def) return { fee: 0, fans: 0, ups: [], text: '' };
  const reward = workReward(def.id, { score, quick });
  earn(state, PRO_USER_ID, reward.fee, 'gig');
  state.user.fans = (state.user.fans ?? 0) + reward.fans;
  const ups = grow(state, reward.gains);
  const scoreText = quick ? 'さっと済ませた' : workScoreText(def.id, reward.score);
  const text = `${def.title}${scoreText ? `（${scoreText}）` : ''} 謝礼 ${reward.fee}万円・ファン＋${reward.fans}`;
  noteWeek(state, 'work', text);
  noteMilestone(state, { event: 'work', kind: 'plain', text });
  // 解説の仕事のはじめては、ニュースの見出し(14-3の3)。
  state.user.works = { ...(state.user.works ?? {}), [def.id]: (state.user.works?.[def.id] ?? 0) + 1 };
  if (def.id === 'kaisetsu' && state.user.works.kaisetsu === 1) noteEvent(state, { kind: 'kaisetsuDebut' });
  else noteEvent(state, { kind: 'work', text: `${def.title}の仕事` });
  state.work = null;
  return { fee: reward.fee, fans: reward.fans, ups, text };
}

/** 指導の仕事の対局(将棋サロンのお客。あなたが上手の駒落ち。まつりの指導対局と同じ流れ)。 */
export function startWorkShidou(source) {
  const state = structuredClone(source);
  const work = state.work;
  if (work?.id !== 'shidou' || state.pending) return state;
  const guest = shidouGuest({ seed: work.seed }, state.userLevel ?? 20);
  state.pending = {
    kind: 'shidou', work: true, gameId: null, opponentId: guest.id, guest, level: guest.level, color: 'white', style: null,
    handicap: guest.handicap, handicapGiver: 'player',
    label: `指導対局（${guest.handicapLabel}）`, eventText: WORKS.shidou.client, titleName: '', twoDay: false, date: work.date,
    stakes: { text: '勝ち負けより、楽しんでもらおう', goal: '', win: '', boss: false },
    coachLine: `${guest.name}との指導対局だよ。あなたが上手で先に指すよ。勝ち負けより、楽しんでもらおう！`,
    series: null, others: { games: [] },
  };
  return state;
}

// ---- 取材(14-3の5)

/**
 * 取材に答える(どの答えでもファン＋15。答えは次のニュースの記事に載る)。nullで答えずに閉じる。
 * @param {any} source
 * @param {string | null} answerId
 */
export function answerInterview(source, answerId) {
  const state = structuredClone(source);
  const interview = state.interview;
  if (!interview) return state;
  const answer = interview.answers?.find((item) => item.id === answerId);
  state.interview = null;
  if (!answer) return state;
  state.user.fans = (state.user.fans ?? 0) + INTERVIEW_FANS;
  if (state.week) state.week.quote = answer.text;
  noteWeek(state, 'interview', `取材に答えた（ファン＋${INTERVIEW_FANS}）`);
  return state;
}

// ---- 対局の重さ・今年の目標・次の大一番(13-3の5・7・8)

const opponentOf = (game) => (game.a === PRO_USER_ID ? game.b : game.a);

/**
 * 対局の重さ(small・mid・big)。大一番は番勝負・挑戦者決定戦・決勝・リーグと順位戦の最終局・羽音との公式戦。
 * 小は予選のブロックの決勝より前の回戦。
 * @param {any} state
 * @param {any} game
 */
export function gameWeight(state, game) {
  const event = proEvent(game?.event ?? String(game?.cycle ?? '').split('-')[0]);
  const def = event?.stages?.[game.stage];
  if (!def) return 'mid';
  if (state.players[opponentOf(game)]?.story === HANANE) return 'big';
  if (def.title || def.type === 'series' || /決勝$/.test(game.label ?? '')) return 'big';
  const stage = state.cycles[game.cycle]?.stages?.[game.stage];
  const rounds = stage?.dates?.length ?? 0;
  if ((def.type === 'league' || def.type === 'junni') && rounds && game.round >= rounds - 1) return 'big';
  if (def.type === 'blocks' && game.round < Math.log2(def.size) - 1) return 'small';
  return 'mid';
}

/** その期の自分の勝ち数(年度の中の対局)。 */
function userWinsIn(state, cycleId, stageIndex = null) {
  return Object.values(state.games).filter((game) => game.user && game.winner && game.cycle === cycleId && (stageIndex === null || game.stage === stageIndex)
    && (game.winner === 'a') === (game.a === PRO_USER_ID)).length;
}

/** 今年度の自分の公式戦(決着したもの)。 */
const yearUserGames = (state) => Object.values(state.games).filter((game) => game.user && game.winner && game.date >= yearStart(state.fy) && game.date <= yearEnd(state.fy));

/** 今年の勝ち数の目標(はじめての年度は15、次の年度からは前の年度より3つ多く。40まで)。 */
function winsTarget(state) {
  const last = state.history?.at(-1);
  return last ? Math.min(40, Math.max(15, (last.wins ?? 0) + 3)) : 15;
}

/** いま持っているタイトル。 */
const heldTitles = (state) => TITLE_EVENTS.filter((id) => state.titles?.[id] === PRO_USER_ID);
/** タイトルの通算期数(前の版の保存はtitleCounts)。 */
const titleTotal = (state, id) => Number(state.user?.titleRecord?.[id]?.total ?? state.user?.titleCounts?.[id] ?? 0) || 0;
/** 「二冠」「八冠」(1つなら「タイトル保持」)。 */
const crownsGoalLabel = (count) => (count >= TITLE_EVENTS.length ? '八冠' : crownsLabel(count) || 'タイトル保持');

/** 永世称号まで あと2期以内のいちばん近いもの(年度の目標に出す)。持っているタイトルだけ。 */
/**
 * 取り返す目標のタイトル(33-3)。前に持っていて今は持っていないタイトルのうち、いちばん新しく失ったもの。
 * @param {any} state
 * @returns {string} 棋戦のid(なければ空)
 */
function retakeTarget(state) {
  const held = new Set(heldTitles(state));
  const lost = [...(state.user?.seriesLog ?? [])].reverse().find((entry) => entry.kind === 'lost' && !held.has(entry.event));
  if (lost) return lost.event;
  return TITLE_EVENTS.find((id) => !held.has(id) && titleTotal(state, id) > 0) ?? '';
}

function nearEternal(state) {
  return heldTitles(state)
    .map((id) => ({ id, ...(eternalProgress(id, state.user.titleRecord?.[id] ?? legacyTitleRecord(state, id)) ?? {}) }))
    .filter((item) => item.name && !item.reached && item.left <= 2)
    .sort((a, b) => a.left - b.left)[0] ?? null;
}

/**
 * 棋士人生の目標(27章)。通算勝数・タイトル通算・○冠・棋戦優勝・段位の道と、いちばん上の永世八冠。
 * @param {any} state
 */
export function careerGoals(state) {
  if (!state) return null;
  // 通算は棋士の通算(年度の替わりに足す。25章)と今の年度。前の版の保存は年度のまとめから。
  const past = state.players?.[PRO_USER_ID]?.career?.w ?? (state.history ?? []).reduce((sum, item) => sum + (item.wins ?? 0), 0);
  const year = state.year?.records?.[PRO_USER_ID] ?? { w: 0 };
  const titles = TITLE_EVENTS.reduce((sum, id) => sum + titleTotal(state, id), 0);
  const cups = Object.values(state.user?.cupCounts ?? {}).reduce((sum, count) => sum + (Number(count) || 0), 0);
  const crowns = Math.max(Number(state.user?.bestCrowns) || 0, heldTitles(state).length);
  const eternal = TITLE_EVENTS.map((id) => {
    const record = state.user?.titleRecord?.[id] ?? (state.user?.titleCounts?.[id] ? legacyTitleRecord(state, id) : null);
    const progress = eternalProgress(id, record);
    return { id, short: proEvent(id).short, name: ETERNAL_RULES[id]?.name ?? '', reached: Boolean(progress?.reached), text: progress?.reached ? '資格あり' : progress ? `あと${progress.left}期` : '' };
  });
  return careerGoalsFrom({ wins: past + (year.w ?? 0), titles, crowns, cups, dan: state.players?.[PRO_USER_ID]?.dan ?? '四段', eternal });
}

/** 棋士人生の目標の新しく越えた段に印を付けて返す(結果の札)。 */
function markCareerGoals(state) {
  const goals = careerGoals(state);
  if (!goals) return [];
  const { marks, fresh } = crossedTiers(state.user.careerMarks, goals.tracks);
  state.user.careerMarks = marks;
  return fresh;
}

/**
 * 年度の始めに選ぶ目標の候補(13-3の7)。おすすめに印(はじめての年度は易しめ)。
 * @param {any} state
 */
export function goalChoices(state) {
  if (!state) return [];
  const shinjin = state.cycles[`shinjin-${state.fy}`];
  const list = [];
  const add = (id, extra = {}) => list.push({ id, ...GOAL_DEFS[id], ...extra });
  // 順位戦は、この年度の順位戦に出ているときだけ(秋のデビューの半年は出ない。18章)。
  const junni = state.cycles[`meijin-${state.fy}`];
  if (!junni || junni.withUser) {
    // A級の上位は名人への挑戦なので、昇級の目標は出さない(挑戦はタイトルの目標で)。
    if (state.user.cls !== 'A') add('junniPromote', { note: `${CLASS_NAMES[state.user.cls] ?? ''}で上位に入る` });
    add('junniWinning');
  }
  if (shinjin?.withUser) {
    add('shinjinBest4');
    add('shinjinWin');
  }
  // 強くなったら目標も上へ(27章)。持っているタイトル・前に持ったことがあるか・永世称号の近さで足す。
  const holding = heldTitles(state).length;
  const everHeld = TITLE_EVENTS.some((id) => titleTotal(state, id) > 0);
  // 地位と経験で変わる目標(33-3)。2つ以上持てば全冠防衛、失ったタイトルの奪還、まだなら初タイトル(2年目から)。
  const lostTitle = retakeTarget(state);
  const firstYear = !(state.history ?? []).some((entry) => !entry?.half);
  if (holding >= 2) add('defendAll', { note: `いま持っている${holding}つを全部守る` });
  if (lostTitle) add('retake', { label: `${proEvent(lostTitle).short}奪還`, note: `失った${proEvent(lostTitle).short}を取り返す` });
  if (!everHeld && !firstYear) add('firstTitle');
  // 地位の目標(33-3)。A級なら名人挑戦、竜王戦は1組なら決勝トーナメント・2組以下なら昇級。
  const group = Number(state.user.group) || 0;
  if (state.user.cls === 'A' && (!junni || junni.withUser) && state.titles?.meijin !== PRO_USER_ID) add('meijinChallenge');
  if (group >= 2) add('ryuoGroupUp', { label: `竜王戦 ${group}組で昇級`, note: `${group}組のランキング戦の決勝に進む` });
  if (group === 1) add('ryuoFinals');
  if (holding) add('defend');
  if (holding && holding < TITLE_EVENTS.length) add('crownsUp', { target: holding + 1, label: `${crownsGoalLabel(holding + 1)}になる`, note: `タイトルを同時に${holding + 1}つ持つ` });
  const near = nearEternal(state);
  if (near) add('eternal', { note: near.text });
  if (!holding) {
    if (everHeld) add('titleTake');
    add('mainStage');
    add('challenge');
  }
  add('wins', { target: winsTarget(state), label: `年間${winsTarget(state)}勝` });
  add('rate');
  if (Object.values(state.players).some((member) => member.story === HANANE)) add('hanane');
  add('money');
  // はじめての1年度(秋のデビューの半年の年度は数えない)。
  const first = !(state.history ?? []).some((entry) => !entry?.half);
  const offered = new Set(list.map((goal) => goal.id));
  const firstOf = (...ids) => ids.find((id) => offered.has(id)) ?? null;
  // 地位の目標(33-3): 名人挑戦か順位戦の昇級、竜王戦の決勝トーナメントか組の昇級。
  const standing = firstOf('meijinChallenge', 'junniPromote', 'ryuoFinals', 'ryuoGroupUp', 'junniWinning');
  const recommended = first
    ? ['junniPromote', shinjin?.withUser ? 'shinjinBest4' : 'junniWinning', 'wins']
    : holding >= 2
      ? ['defendAll', ...['eternal', 'crownsUp', 'wins'].filter((id) => offered.has(id)).slice(0, 2)]
      : holding
        ? ['defend', firstOf('eternal', 'crownsUp'), standing ?? 'wins']
        : everHeld
          ? [firstOf('retake', 'titleTake'), 'challenge', standing ?? 'wins']
          : [firstOf('firstTitle', 'challenge'), standing ?? 'wins', firstOf('mainStage', 'wins')];
  return list.map((goal) => ({ ...goal, recommended: recommended.includes(goal.id) }));
}

/**
 * 今年の目標を決める(3つ。年度の途中では変えない)。
 * @param {any} source
 * @param {string[]} ids
 */
export function setYearGoals(source, ids) {
  const state = structuredClone(source);
  const choices = goalChoices(state);
  const picked = [...new Set(ids)].filter((id) => choices.some((goal) => goal.id === id)).slice(0, GOAL_PICK);
  if (picked.length !== GOAL_PICK || state.goals?.fy === state.fy) return state;
  // 全冠防衛は決めたときに持っていたタイトル、奪還は取り返すタイトルを覚えておく(33-3)。
  state.goals = {
    fy: state.fy, ids: picked, done: {},
    target: { wins: winsTarget(state), crowns: heldTitles(state).length + 1, held: heldTitles(state), retake: retakeTarget(state), group: Number(state.user.group) || 0 },
  };
  return state;
}

/**
 * 目標の進み具合(上の帯と年度のまとめ)。年度の終わりに決まる目標(勝率・羽音・賞金)は、年度の終わりまで達成にしない。
 * @param {any} state
 * @returns {{ id: string, label: string, text: string, ratio: number, done: boolean }[]}
 */
export function goalProgress(state) {
  const goals = state?.goals;
  if (!goals?.ids?.length || goals.fy !== state.fy) return [];
  const records = state.year?.records?.[PRO_USER_ID] ?? { w: 0, l: 0 };
  const games = records.w + records.l;
  const end = Boolean(state.yearDone);
  const junniStage = state.cycles[`meijin-${state.fy}`]?.stages?.[0] ?? null;
  const jw = junniStage?.wins?.[PRO_USER_ID] ?? 0;
  const jl = junniStage?.losses?.[PRO_USER_ID] ?? 0;
  const shinjin = state.cycles[`shinjin-${state.fy}`];
  const sw = shinjin ? userWinsIn(state, shinjin.id) : 0;
  const mine = yearUserGames(state);
  const reachedMain = mine.some((game) => {
    const event = proEvent(game.event);
    const type = event?.stages?.[game.stage]?.type;
    return event?.kind === 'title' && ['knockout', 'league'].includes(type);
  }) || Object.values(state.games).some((game) => game.user && !game.winner && proEvent(game.event)?.kind === 'title' && ['knockout', 'league'].includes(proEvent(game.event)?.stages?.[game.stage]?.type));
  const challenged = Object.values(state.games).some((game) => game.user && game.date >= yearStart(state.fy) && proEvent(game.event)?.stages?.[game.stage]?.title);
  const hanane = mine.filter((game) => state.players[opponentOf(game)]?.story === HANANE);
  const hw = hanane.filter((game) => (game.winner === 'a') === (game.a === PRO_USER_ID)).length;
  const ranking = earningsRanking(state);
  return goals.ids.map((id) => {
    const def = GOAL_DEFS[id] ?? { label: id };
    let text = '';
    let ratio = 0;
    let done = Boolean(goals.done?.[id]);
    if (id === 'junniPromote') {
      text = `${jw}勝${jl}敗`;
      ratio = Math.min(1, jw / 8);
      done ||= Boolean(junniStage?.result?.promoted);
    } else if (id === 'junniWinning') {
      text = `${jw}勝${jl}敗`;
      ratio = Math.min(1, jw / 6);
      done ||= jw >= 6;
    } else if (id === 'shinjinBest4' || id === 'shinjinWin') {
      text = shinjin?.champion === PRO_USER_ID ? '優勝' : sw >= 3 ? '決勝進出' : sw >= 2 ? 'ベスト4' : sw >= 1 ? 'ベスト8' : 'これから';
      ratio = id === 'shinjinBest4' ? Math.min(1, sw / 2) : shinjin?.champion === PRO_USER_ID ? 1 : Math.min(0.9, sw / 5);
      done ||= id === 'shinjinBest4' ? sw >= 2 : shinjin?.champion === PRO_USER_ID;
    } else if (id === 'mainStage') {
      text = reachedMain ? '本戦・リーグ入り' : 'まだ予選';
      ratio = reachedMain ? 1 : 0;
      done ||= reachedMain;
    } else if (id === 'challenge') {
      text = challenged ? 'タイトル挑戦' : 'まだ';
      ratio = challenged ? 1 : reachedMain ? 0.5 : 0;
      done ||= challenged;
    } else if (id === 'wins') {
      const target = goals.target?.wins ?? 15;
      text = `${records.w}/${target}勝`;
      ratio = Math.min(1, records.w / target);
      done ||= records.w >= target;
    } else if (id === 'rate') {
      const rate = games ? records.w / games : 0;
      text = games ? `勝率${rate.toFixed(3).replace(/^0/, '')}（${games}局）` : 'まだ0局';
      ratio = Math.min(1, rate / 0.6);
      done ||= end && games >= 10 && rate >= 0.6;
    } else if (id === 'hanane') {
      text = `${hw}勝${hanane.length - hw}敗`;
      ratio = hanane.length ? (hw > hanane.length - hw ? 1 : hw * 2 === hanane.length ? 0.75 : 0.5) : 0;
      done ||= end && hw > hanane.length - hw;
    } else if (id === 'defend' || id === 'titleTake') {
      const kinds = id === 'defend' ? ['defend'] : ['take', 'retake'];
      const won = (state.year?.titleLog ?? []).filter((entry) => kinds.includes(entry.kind));
      text = won.length ? won.map((entry) => entry.short).join('・') : id === 'defend' ? (heldTitles(state).length ? '防衛戦はこれから' : 'タイトルなし') : challenged ? 'タイトル挑戦' : 'まだ';
      ratio = won.length ? 1 : challenged ? 0.5 : 0;
      done ||= won.length > 0;
    } else if (id === 'firstTitle') {
      const taken = (state.year?.titleLog ?? []).filter((entry) => entry.kind === 'take');
      text = taken.length ? taken.map((entry) => entry.short).join('・') : challenged ? 'タイトル挑戦' : 'まだ';
      ratio = taken.length ? 1 : challenged ? 0.5 : reachedMain ? 0.25 : 0;
      done ||= taken.length > 0;
    } else if (id === 'retake') {
      const target = goals.target?.retake ?? '';
      const back = (state.year?.titleLog ?? []).some((entry) => entry.event === target && entry.kind === 'retake');
      const there = Object.values(state.games).some((game) => game.user && game.event === target && game.date >= yearStart(state.fy) && proEvent(game.event)?.stages?.[game.stage]?.title);
      text = back ? '奪還' : there ? '番勝負へ' : 'まだ';
      ratio = back ? 1 : there ? 0.5 : 0;
      done ||= back;
    } else if (id === 'defendAll') {
      const held = goals.target?.held ?? [];
      const log = state.year?.titleLog ?? [];
      const kept = held.filter((event) => log.some((entry) => entry.event === event && entry.kind === 'defend')).length;
      const lost = held.some((event) => log.some((entry) => entry.event === event && entry.kind === 'lost'));
      text = lost ? '失冠あり' : `${kept}/${held.length}防衛`;
      ratio = lost ? Math.min(0.5, kept / Math.max(1, held.length)) : held.length ? kept / held.length : 0;
      done ||= !lost && held.length > 0 && kept === held.length;
    } else if (id === 'meijinChallenge') {
      const there = Object.values(state.games).some((game) => game.user && game.event === 'meijin' && game.date >= yearStart(state.fy) && proEvent(game.event)?.stages?.[game.stage]?.title);
      text = there ? '名人戦へ' : `順位戦 ${jw}勝${jl}敗`;
      ratio = there ? 1 : Math.min(0.9, jw / 9);
      done ||= there;
    } else if (id === 'ryuoGroupUp' || id === 'ryuoFinals') {
      const ryuoGames = mine.filter((game) => game.event === 'ryuo');
      const finals = Object.values(state.games).some((game) => game.user && game.event === 'ryuo' && game.date >= yearStart(state.fy) && proEvent('ryuo').stages[game.stage]?.id !== 'ranking');
      const up = Boolean(state.user.ryuoResult?.promoted);
      const wins = ryuoGames.filter((game) => (game.winner === 'a') === (game.a === PRO_USER_ID)).length;
      if (id === 'ryuoGroupUp') {
        text = up ? '昇級' : `ランキング戦 ${wins}勝`;
        ratio = up ? 1 : Math.min(0.75, wins / 4);
        done ||= up;
      } else {
        text = finals ? '決勝トーナメント' : `ランキング戦 ${wins}勝`;
        ratio = finals ? 1 : Math.min(0.75, wins / 4);
        done ||= finals;
      }
    } else if (id === 'crownsUp') {
      const target = goals.target?.crowns ?? 2;
      const now = heldTitles(state).length;
      text = `いま${now}つ／${target}つ`;
      ratio = Math.min(1, now / target);
      done ||= now >= target;
    } else if (id === 'eternal') {
      const reached = TITLE_EVENTS.filter((event) => state.user.titleRecord?.[event]?.eternal === state.fy);
      const near = nearEternal(state);
      text = reached.length ? reached.map((event) => ETERNAL_RULES[event]?.name ?? event).join('・') : near?.text ?? 'まだ';
      ratio = reached.length ? 1 : near ? Math.max(0, 1 - near.left / 3) : 0;
      done ||= reached.length > 0;
    } else if (id === 'money') {
      text = ranking.rank ? `${ranking.rank}位（${ranking.amount}万円）` : 'まだ';
      ratio = ranking.rank ? Math.min(1, 30 / ranking.rank) : 0;
      done ||= end && ranking.rank > 0 && ranking.rank <= 30;
    }
    // 選んだときの言葉に合わせる(奪還するタイトル・竜王戦の組。33-3)。
    const label = id === 'wins' ? `年間${goals.target?.wins ?? 15}勝`
      : id === 'crownsUp' ? `${crownsGoalLabel(goals.target?.crowns ?? 2)}になる`
        : id === 'retake' && goals.target?.retake ? `${proEvent(goals.target.retake)?.short ?? ''}奪還`
          : id === 'ryuoGroupUp' && goals.target?.group ? `竜王戦 ${goals.target.group}組で昇級`
            : def.label;
    return { id, label, text, ratio, done };
  });
}

/** 新しく達成した目標に印を付けて返す(その場の判子)。 */
function markGoals(state) {
  if (!state.goals?.ids?.length) return [];
  const fresh = goalProgress(state).filter((goal) => goal.done && !state.goals.done?.[goal.id]);
  state.goals.done = { ...(state.goals.done ?? {}), ...Object.fromEntries(fresh.map((goal) => [goal.id, state.date])) };
  return fresh;
}

/**
 * 次の大一番(13-3の8)。決まっている大一番がなければ「勝ち進めば」の一言。
 * @param {any} state
 */
export function nextBigGame(state) {
  if (!state || state.yearDone) return null;
  const preview = state.pending?.gameId ? state.games[state.pending.gameId] : null;
  const candidates = Object.values(state.games).filter((game) => game.user && !game.winner && game.date >= state.date);
  if (preview && !candidates.includes(preview)) candidates.push(preview);
  const big = candidates.filter((game) => gameWeight(state, game) === 'big').sort((a, b) => a.date.localeCompare(b.date))[0];
  if (big) {
    const weeks = weekNumber(big.date, state.fy) - weekNumber(state.date, state.fy);
    return { kind: 'fixed', label: big.label, opponent: card(state, opponentOf(big)), date: big.date, dateText: dateLabel(big.date), weeks, whenText: weeks <= 0 ? '今週' : `あと${weeks}週` };
  }
  // 予選のブロックを勝ち抜けば、次が本戦・リーグ・挑戦者決定戦のもの。
  let best = null;
  for (const cycle of Object.values(state.cycles)) {
    if (cycle.done || !cycle.withUser) continue;
    const stage = cycle.stages[cycle.stage];
    const event = proEvent(cycle.event);
    const def = event.stages[stage?.index ?? -1];
    if (!stage || stage.done || def?.type !== 'blocks') continue;
    const block = (stage.blocks ?? []).find((entry) => entry.alive?.includes(PRO_USER_ID));
    if (!block) continue;
    const next = event.stages[stage.index + 1];
    if (!next) continue;
    const rest = Math.max(1, Math.log2(def.size) - userWinsIn(state, cycle.id, stage.index));
    if (!best || rest < best.rest) best = { kind: 'reach', rest, text: `${event.short}${next.label}入りまで あと${rest}勝` };
  }
  return best;
}

// ---- 画面の形

const nameOf = (state, id) => (id === PRO_USER_ID ? state.userName || 'あなた' : state.players[id]?.name ?? '');
const card = (state, id) => (id ? { id, name: nameOf(state, id), dan: state.players[id]?.dan ?? '', you: id === PRO_USER_ID, story: state.players[id]?.story ?? null } : null);

/** プレイヤーのいまの位置(棋戦の一覧の1行)。 */
function userStatus(state, cycle) {
  if (!cycle.withUser) return null;
  const event = proEvent(cycle.event);
  // タイトル保持者は、挑戦者決定の段階に出ずに番勝負で待つ(19-3の1)。
  const titleIndex = event.kind === 'title' ? event.stages.length - 1 : -1;
  const holderWaits = titleIndex >= 0 && state.titles[event.id] === PRO_USER_ID && !cycle.stages[titleIndex]?.user && !cycle.done;
  if (holderWaits) return { text: `保持者・${event.stages[titleIndex].label}で待つ`, alive: true, waiting: true, holder: true };
  for (let index = cycle.stages.length - 1; index >= 0; index -= 1) {
    const stage = cycle.stages[index];
    if (!stage?.user) continue;
    // 段階の途中で負けた(トーナメント・予選のブロック)。
    if (stage.userOut) return { text: `${stage.label}で敗退`, alive: false };
    if (!stage.done) return { text: event.stages[index].title && stage.series?.a === PRO_USER_ID ? `${stage.label}（防衛戦）` : `${stage.label}`, alive: true };
    if (event.stages[index].title && cycle.titleResult) {
      const result = cycle.titleResult;
      const text = result.kind === 'defend' ? `${event.short}防衛${result.streak >= 2 ? `（${result.streak}連覇）` : ''}`
        : result.kind === 'retake' ? `${event.short}奪還` : result.kind === 'take' ? `${event.short}獲得` : result.kind === 'lost' ? `${event.short}失冠` : `${stage.label}で敗退`;
      return { text, alive: false, won: isTitleWin(result.kind) };
    }
    if (stage.winners.includes(PRO_USER_ID)) {
      if (event.stages[index].title) return { text: `${event.short}獲得`, alive: false, won: true };
      if (index === event.stages.length - 1) return { text: '優勝', alive: false, won: true };
      return { text: `${stage.label}突破`, alive: true };
    }
    if (stage.type === 'junni') return { text: `${CLASS_NAMES[stage.cls]} ${stage.result?.place ?? ''}位`, alive: false };
    return { text: `${stage.label}で敗退`, alive: false };
  }
  if (cycle.done) return { text: '今期の棋戦は終了', alive: false };
  const first = event.stages[cycle.entry ?? 0];
  const start = stageWindow(cycle, first).start;
  return { text: `${first.label}から ${Number(start.slice(5, 7))}/${Number(start.slice(8))}〜`, alive: true, waiting: true };
}

/**
 * 1年の画面の形: 日付・次の対局・棋戦の一覧(この年度にかかる期)・成績・タイトル保持者。
 */
export function proYearView(state) {
  if (!state) return null;
  const fyStart = yearStart(state.fy);
  const fyEnd = yearEnd(state.fy);
  const events = PRO_EVENTS.map((event) => {
    const cycles = Object.values(state.cycles).filter((cycle) => cycle.event === event.id).sort((a, b) => a.base - b.base);
    const active = cycles.filter((cycle) => {
      const first = stageWindow(cycle, event.stages[0]).start;
      const last = stageWindow(cycle, event.stages.at(-1)).end;
      return first <= fyEnd && last >= fyStart;
    });
    const mine = active.find((cycle) => cycle.withUser) ?? null;
    return {
      id: event.id,
      name: event.name,
      short: event.short,
      color: event.color,
      kind: event.kind,
      holder: event.kind === 'title' ? card(state, state.titles[event.id]) : null,
      status: mine ? userStatus(state, mine) : null,
      cycles: active.map((cycle) => cycle.id),
    };
  });
  const record = state.year.records[PRO_USER_ID] ?? { w: 0, l: 0, streak: 0, best: 0 };
  const hanane = Object.values(state.players).find((member) => member.story === HANANE) ?? null;
  const vsHanane = state.user.vsHanane ?? { wins: 0, losses: 0 };
  const official = Boolean(state.pending?.gameId);
  const pending = state.pending ? {
    ...state.pending,
    dateText: dateLabel(state.pending.date),
    opponent: card(state, state.pending.opponentId),
    // 羽音と当たる日は、対局の前に羽音の一言(3章の13)。
    hananeLine: official && state.players[state.pending.opponentId]?.story === HANANE ? hananeBeforeLine(vsHanane) : '',
    // 事前研究(研究の道具を持っていれば。10-2の4)と、研究仲間の成績(10-2の5)。公式戦だけ。
    prep: official ? gearPrep(state.user.gear ?? 0, state.players[state.pending.opponentId], state.pending.style) : null,
    // 週の研究で積んだ対策の★と、作戦が当たったか(13-3の3)。
    stars: official ? state.pending.prep?.stars ?? 0 : 0,
    // 世界の乱数の写しで、勝敗確定と同じ補正・先後・戦型の確率を表示する(30章)。
    autoChance: proAutoChance(state),
    starsHit: official ? Boolean(state.pending.prep?.hit) : false,
    studyMate: official ? studyMate(state, state.pending.opponentId) : null,
  } : null;
  const hananeRecord = hanane ? state.year.records[hanane.id] ?? { w: 0, l: 0 } : null;
  return {
    fy: state.fy,
    date: state.date,
    dateText: dateLabel(state.date),
    pending,
    yearDone: state.yearDone,
    summary: state.summary,
    record: { wins: record.w, losses: record.l, streak: record.streak, best: record.best },
    cls: CLASS_NAMES[state.user.cls] ?? state.user.cls,
    group: state.user.group,
    events,
    log: [...(state.log ?? [])].slice(-6).reverse(),
    titles: TITLE_EVENTS.filter((id) => state.titles[id] === PRO_USER_ID).map((id) => proEvent(id).short),
    // 「七冠」のような呼び方と、タイトルごとの通算・連覇・永世称号までの残り(19-3の4・5・9)。
    crowns: crownsLabel(TITLE_EVENTS.filter((id) => state.titles[id] === PRO_USER_ID).length),
    titleRecords: titleRecordsView(state),
    // 見ていない結果の札(19-3の7)。
    results: state.results ?? [],
    // 見ていない節目の夜(20-3の4)。
    sceneQueue: state.sceneQueue ?? [],
    resultsDropped: state.resultsDropped ?? 0,
    rival: hanane ? { id: hanane.id, name: hanane.name, wins: hananeRecord.w, losses: hananeRecord.l, vs: vsHanane } : null,
    lastGame: lastGameView(state),
    history: [...(state.history ?? [])].reverse(),
    wallet: walletView(state),
    study: studyView(state),
    festival: festivalView(state),
    kigou: [...(state.kigou ?? [])].reverse(),
    // 記録のランキング・ファンレター・分身・今の仕事(14章)。
    records: RECORD_KINDS.map((kind) => {
      const ranking = recordRanking(state.year.records ?? {}, kind.id, PRO_USER_ID);
      const row = (item) => ({ rank: item.rank, id: item.id, name: nameOf(state, item.id), you: item.id === PRO_USER_ID, value: recordValueText(kind.id, item.value) });
      return { ...kind, top: ranking.top.map(row), you: ranking.you && !ranking.top.some((item) => item.id === PRO_USER_ID) ? row(ranking.you) : null, near: ranking.near };
    }),
    letters: [...(state.letters ?? [])].reverse(),
    nextLetter: nextLetter(state.user.fans ?? 0),
    avatar: avatarView(state.avatar, state.week?.gains ?? {}),
    work: workView(state),
    interview: state.interview ?? null,
    news: [...(state.news ?? [])].filter((item) => item.fy === state.fy).reverse(),
    // 5人と絆(15-3の1・3)。
    people: peopleView(state),
    // 段位と棋士の歩み(15-3の5・7)。
    dan: state.players[PRO_USER_ID]?.dan ?? '四段',
    nextDan: nextDanHint({ dan: state.players[PRO_USER_ID]?.dan ?? '四段', group: state.user.group, cls: state.user.cls, sinceWins: state.user.sinceWins ?? 0 }),
    road: {
      // 年度を終えても、次の年度を始めるまでは年度のまとめに入らないので、今の年度の行として足す。
      ...careerRoad(state.history ?? [], (state.history ?? []).some((item) => item?.fy === state.fy) ? null : {
        fy: state.fy, wins: record.w, losses: record.l, dan: state.players[PRO_USER_ID]?.dan ?? '四段', clsText: CLASS_NAMES[state.user.cls] ?? '', group: state.user.group,
        titles: TITLE_EVENTS.filter((id) => state.titles[id] === PRO_USER_ID).map((id) => proEvent(id).short), champions: [],
        headlines: yearHeadlines((state.news ?? []).filter((item) => item.fy === state.fy)),
        ...(halfYear(state) ? { half: true, debut: state.debut } : {}),
      }),
      // 奨励会からの道(18章)。歩みのいちばん古い行。
      origin: state.origin ? originText(state.origin) : null,
    },
    // 年度の途中にデビューした半年の年度(18章)。
    half: halfYear(state),
  };
}

/** 研究会(顔ぶれと成績・今日の羽音の一言・デビューの日の誘い)。 */
function studyView(state) {
  const study = state.study;
  if (!study) return null;
  const members = study.members.map((id) => ({ ...card(state, id), record: study.records[id] ?? { w: 0, l: 0, d: 0 } }));
  const names = members.filter((member) => member.story !== HANANE).map((member) => member.name);
  const invite = !study.turn && !study.last && state.date === state.debut && !state.lastGame ? STUDY_TEXT.invite(names) : '';
  return {
    members,
    games: (study.log ?? []).length,
    talk: study.talk?.date === state.date ? study.talk.line : invite,
    next: card(state, studyOpponentId(state)),
  };
}

/** 財布(持っているお金・今年度の獲得と内訳・順位・研究の道具と次の道具)。 */
function walletView(state) {
  const money = state.user.money ?? 0;
  const gear = state.user.gear ?? 0;
  const ranking = earningsRanking(state);
  return {
    money,
    mine: { ...(state.year.mine ?? { fee: 0, prize: 0, gig: 0 }) },
    earned: ranking.amount,
    rank: ranking.rank,
    size: ranking.size,
    top: ranking.top,
    near: ranking.near,
    gear,
    gearName: GEAR.find((entry) => entry.level === gear)?.name ?? '',
    gearPrep: GEAR.find((entry) => entry.level === gear)?.prep ?? '',
    next: nextGear(gear, money),
    fans: state.user.fans ?? 0,
  };
}

/** いちばん最近の自分の対局(分身に任せた対局も)。 */
function lastGameView(state) {
  const game = state.lastGame ? state.games[state.lastGame.id] : null;
  if (!game) return null;
  return { date: game.date, label: gameLabel(state, game), won: state.lastGame.won, auto: state.lastGame.auto, opponent: card(state, game.a === PRO_USER_ID ? game.b : game.a) };
}

/**
 * 下の欄のやこび姫の一言(対局のない日)。今日の対局の結果・節目、それから次の対局日。
 * @param {ReturnType<typeof proYearView>} view
 * @param {{ dateText: string, label: string } | null} preview 次の対局日の見込み
 */
/**
 * タイトルごとの記録(通算・連覇・最長・防衛・永世称号までの残り)。持ったことのあるタイトルだけ、格の順。
 * @param {any} state
 */
export function titleRecordsView(state) {
  return TITLE_EVENTS.map((id) => {
    const record = state.user?.titleRecord?.[id] ?? (state.user?.titleCounts?.[id] ? legacyTitleRecord(state, id) : null);
    if (!record?.total) return null;
    return { id, short: proEvent(id).short, holding: state.titles[id] === PRO_USER_ID, ...record, eternalText: eternalProgress(id, record)?.text ?? '' };
  }).filter(Boolean);
}

export function proYearTalk(view, preview) {
  if (!view) return '';
  if (view.yearDone) return view.summary?.titles?.length ? PRO_YEAR_TEXT.yearDoneTitle : PRO_YEAR_TEXT.yearDone;
  const today = (view.log ?? []).filter((item) => item.date === view.date);
  const last = view.lastGame && view.lastGame.date === view.date ? view.lastGame : null;
  const parts = [];
  const milestone = today.find((item) => item.kind === 'advance') ?? today[0];
  if (milestone) parts.push(milestone.kind === 'advance' ? `${milestone.text}！` : `${milestone.text}。`);
  else if (last) parts.push(last.auto ? `分身が${last.won ? '勝った' : '負けちゃった'}よ。` : last.won ? 'お見事、勝ち！' : '負けちゃったね。');
  const next = preview ? `次は${preview.dateText.replace(/\(.\)$/, '')}の${preview.label.replace(/ .*$/, '')}だね！` : PRO_YEAR_TEXT.noMore;
  if (!parts.length && preview) return `次の対局は${preview.dateText}、${preview.label}だよ！`;
  return `${parts.join('')}${next}`;
}

/**
 * 次の対局日の見込み(「次の対局日へ」のボタンに出す)。同じ状態から進めた結果なので、実際に進めたときと同じ。
 * @returns {{ date: string, dateText: string, label: string } | null} 年度の終わりまで対局がなければnull
 */
export function previewNextGame(state) {
  if (!state || state.pending || state.yearDone) return null;
  const next = advanceToNextGame(state);
  if (!next.pending) return null;
  return { date: next.pending.date, dateText: dateLabel(next.pending.date), label: next.pending.label, opponentId: next.pending.opponentId, gameId: next.pending.gameId, twoDay: next.pending.twoDay };
}

/**
 * まだ始まっていない段階の見込みの日(カレンダーの「予定」。デビューの日に何も印がないと、1年の見通しが立たないため。D:2-2)。
 * プレイヤーが入る段階は回戦の日を「予定」、タイトル戦の番勝負は最低限の局数の日を★(予定)にする。
 * 日の割り当ては段階を始めるとき(`startStage`)と同じ式なので、始まればほぼ同じ日に組まれる(前の段階が長引けばずれる)。
 * @returns {Map<string, any[]>} 日付ごとの印
 */
function projectedItems(state) {
  const byDate = new Map();
  const add = (date, item) => {
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(item);
  };
  for (const cycle of Object.values(state.cycles)) {
    if (cycle.done) continue;
    const current = cycle.stages[cycle.stage];
    if (current && !current.done) continue;
    const index = cycle.stage + 1;
    const event = proEvent(cycle.event);
    const def = event.stages[index];
    if (!def) continue;
    const userEnters = cycle.withUser && cycle.entry === index;
    if (!def.title && !userEnters) continue;
    const window = stageWindow(cycle, def);
    if (window.start <= state.date) {
      window.start = addDays(state.date, 1);
      if (window.end <= window.start) window.end = addDays(window.start, 14);
    }
    const nextDef = event.stages[index + 1];
    const finalists = def.type === 'knockout' && nextDef?.type === 'series' && !nextDef.title;
    let dates;
    if (def.type === 'series') {
      const maxGames = def.need * 2 - 1;
      const span = (toDate(window.end) - toDate(window.start)) / 86400000;
      dates = roundDates(window, maxGames, { spacing: maxGames > 1 ? Math.max(3, Math.floor(span / maxGames)) : 0 }).slice(0, def.need);
    } else {
      const rounds = def.type === 'junni' ? CLASS_RULES[state.user.cls]?.rounds ?? 10
        : def.type === 'league' ? (def.size % 2 ? def.size : def.size - 1)
          : Math.max(1, Math.ceil(Math.log2(Math.max(2, def.size))) - (finalists ? 1 : 0));
      dates = roundDates(window, rounds, { broadcast: Boolean(def.broadcast) });
    }
    dates.forEach((day, round) => {
      if (def.title) {
        add(day, { kind: 'title', plan: true, event: event.id, color: event.color, label: `${def.label} 第${round + 1}局（予定）` });
        if (def.twoDay) add(addDays(day, -1), { kind: 'title', plan: true, event: event.id, color: event.color, label: `${def.label} 第${round + 1}局 1日目（予定）` });
      } else {
        add(day, { kind: 'plan', event: event.id, short: def.type === 'junni' ? '順位' : event.short, color: event.color, label: `${event.name} ${def.label}（予定）` });
      }
    });
  }
  return byDate;
}

/** カレンダーのマスの印(その日の対局)。kind: user(自分の対局)・title(タイトル戦)・rival(羽音)・plan(自分が勝ち残っていれば指す日)。 */
function dayItems(state, date, projected = null) {
  const items = [...(projected?.get(date) ?? [])];
  for (const game of Object.values(state.games)) {
    const days = game.twoDay ? [addDays(game.date, -1), game.date] : [game.date];
    if (!days.includes(date)) continue;
    const event = proEvent(game.event);
    const def = event.stages[game.stage];
    if (game.user) items.push({ kind: 'user', event: event.id, short: def.type === 'junni' ? '順位' : event.short, color: event.color, label: game.label, result: game.winner ? ((game.winner === 'a') === (game.a === PRO_USER_ID) ? 'win' : 'loss') : null, game: game.id });
    else if (def.title) items.push({ kind: 'title', event: event.id, color: event.color, label: gameLabel(state, game), game: game.id });
    else if (state.players[game.a]?.story === HANANE || state.players[game.b]?.story === HANANE) items.push({ kind: 'rival', event: event.id, color: event.color, label: gameLabel(state, game), game: game.id });
  }
  // まだ組まれていない、勝ち残っていれば指す日(いまの段階の後の回戦)。
  for (const cycle of Object.values(state.cycles)) {
    const stage = cycle.stages[cycle.stage];
    if (!stage || stage.done || !stage.user) continue;
    const alive = stage.type === 'junni' || stage.type === 'league'
      || (stage.blocks ?? []).some((block) => block.alive.includes(PRO_USER_ID));
    if (!alive) continue;
    stage.dates.forEach((day, round) => {
      if (day === date && round >= stage.rounds.length) {
        const event = proEvent(cycle.event);
        items.push({ kind: 'plan', event: event.id, short: stage.type === 'junni' ? '順位' : event.short, color: event.color, label: `${event.name} ${stage.label}（予定）` });
      }
    });
  }
  return items;
}

/** その月の研究会と将棋まつりの印(デビューの後。行った日は結果、これからの日は予定)。 */
function studyItems(state, year, month) {
  const byDate = new Map();
  if (!state.study) return byDate;
  const log = new Map((state.study.log ?? []).map((item) => [item.date, item]));
  for (const date of studyDaysOfMonth(year, month, userBusy(state))) {
    if (date < state.debut) continue;
    const done = log.get(date);
    // 寄り道に出せるのは明日から(今日の研究会は、参加したものだけ)。
    const today = state.pending?.kind === 'study' && state.pending.date === date;
    if (!done && !today && date <= state.date) continue;
    byDate.set(date, [{ kind: 'study', short: '研', color: '#c9b6e4', label: '研究会', result: done ? done.r : null }]);
  }
  // 将棋まつり(行った日と、これからの日)。
  const visited = new Map((state.festivals ?? []).map((item) => [item.date, item]));
  const fy = fiscalYearOf(`${year}-${pad(month)}-01`);
  for (const festival of festivalDays(fy, userBusy(state))) {
    if (Number(festival.date.slice(5, 7)) !== month || festival.date < state.debut) continue;
    const went = visited.has(festival.date) || state.festival?.date === festival.date;
    if (!went && festival.date <= state.date) continue;
    byDate.set(festival.date, [...(byDate.get(festival.date) ?? []), { kind: 'festival', short: '祭', color: '#f5b7b1', label: festival.name, went }]);
  }
  return byDate;
}

/** 月のカレンダー(週ごとの7マス。日曜はじまり)。 */
export function monthView(state, year, month) {
  const first = `${year}-${pad(month)}-01`;
  const start = addDays(first, -weekdayOf(first));
  const weeks = [];
  let day = start;
  const projected = projectedItems(state);
  const study = studyItems(state, year, month);
  for (let week = 0; week < 6; week += 1) {
    const row = [];
    for (let index = 0; index < 7; index += 1) {
      const inMonth = day.slice(0, 7) === first.slice(0, 7);
      row.push({ date: day, day: Number(day.slice(8)), inMonth, today: day === state.date, past: day < state.date, items: inMonth ? [...dayItems(state, day, projected), ...(study.get(day) ?? [])] : [] });
      day = addDays(day, 1);
    }
    weeks.push(row);
    if (day.slice(0, 7) !== first.slice(0, 7) && week >= 3) break;
  }
  return { year, month, title: `${year}年${month}月`, weeks };
}

/** その日の対局の一覧。 */
export function dayView(state, date) {
  return {
    date,
    dateText: dateLabel(date),
    games: Object.values(state.games).filter((game) => game.date === date || (game.twoDay && addDays(game.date, -1) === date)).map((game) => {
      const event = proEvent(game.event);
      return {
        id: game.id,
        event: event.id,
        color: event.color,
        label: gameLabel(state, game),
        a: card(state, game.a),
        b: card(state, game.b),
        winner: game.winner ? card(state, game.winner === 'a' ? game.a : game.b) : null,
        user: Boolean(game.user),
        watch: canWatchGame(game),
        twoDay: Boolean(game.twoDay),
      };
    }).sort((x, y) => Number(y.user) - Number(x.user)),
    // 研究会の日なら、顔ぶれと、行った日は結果(10-2の5)。将棋まつりの日なら、名前と会場(10-2の6)。
    study: dayStudy(state, date),
    festival: dayFestival(state, date),
  };
}

function dayFestival(state, date) {
  const item = festivalDays(fiscalYearOf(date), userBusy(state)).find((entry) => entry.date === date);
  if (!item || date < state.debut) return null;
  const went = (state.festivals ?? []).find((entry) => entry.date === date) ?? null;
  return { name: item.name, place: item.place, fee: went?.fee ?? null, fans: went?.fans ?? null };
}

function dayStudy(state, date) {
  const item = studyItems(state, Number(date.slice(0, 4)), Number(date.slice(5, 7))).get(date)?.find((entry) => entry.kind === 'study');
  if (!item) return null;
  const done = (state.study.log ?? []).find((entry) => entry.date === date) ?? null;
  return {
    members: state.study.members.map((id) => nameOf(state, id)),
    result: done ? { opponent: nameOf(state, done.id), r: done.r } : null,
  };
}

/** 棋戦の表(この年度にかかる期の段階ごと)。トーナメントは自分のブロックと勝ち上がり、リーグは表、番勝負は星。 */
export function eventView(state, eventId) {
  const event = proEvent(eventId);
  if (!event) return null;
  const view = proYearView(state).events.find((entry) => entry.id === eventId);
  // 今の年度にかかる期に、残してある終わった期も並べる(防衛戦・決勝のあとも見返せる。24章)。
  const cycles = Object.values(state.cycles).filter((cycle) => cycle.event === eventId).sort((a, b) => a.base - b.base);
  return {
    id: event.id,
    name: event.name,
    color: event.color,
    holder: view.holder,
    // あなたのこのタイトルの記録と、永世称号までの残り(19-3の5)。
    record: titleRecordsView(state).find((row) => row.id === event.id) ?? null,
    eternalRule: ETERNAL_RULES[event.id] ? `${ETERNAL_RULES[event.id].name}は${eternalRuleText(event.id)}` : '',
    cycles: cycles.map((cycle) => ({
      id: cycle.id,
      label: `${cycle.base}年度に始まった期`,
      withUser: cycle.withUser,
      champion: card(state, cycle.champion),
      // 番勝負で保持者が勝ったか(「○○が防衛」。19-3の3)。
      defended: Boolean(cycle.done && cycle.champion && cycle.stages.at(-1)?.series?.a === cycle.champion),
      stages: event.stages.map((def, index) => {
        const stage = cycle.stages[index];
        const window = stageWindow(cycle, def);
        // 今年度の外の時期は「前年度」「来年度」を添える(同じ4月が2つ並んでも分かるように)。
        // 2年度より前の期(残してある終わった期。24章)は年度の数で言う。
        const startFy = Number(window.start.slice(0, 4)) - (window.start.slice(5) < '04-01' ? 1 : 0);
        const when = startFy === state.fy ? '' : startFy === state.fy - 1 ? '前年度 ' : startFy === state.fy + 1 ? '来年度 ' : `${startFy}年度 `;
        const base = {
          label: def.label, type: def.type, title: Boolean(def.title),
          period: `${when}${dateLabel(window.start).replace(/日\(.\)$/, '日')}〜${dateLabel(window.end).replace(/日\(.\)$/, '日')}`,
          started: Boolean(stage), done: Boolean(stage?.done), you: Boolean(stage?.user), out: Boolean(stage?.userOut),
        };
        if (!stage) return base;
        return { ...base, ...stageDetail(state, cycle, stage, def) };
      }),
    })),
  };
}

/**
 * 順位戦の1つのクラスの表(26章)。印は、A級の1位が挑戦者(まだなら首位)、上位が昇級(まだなら昇級圏)、
 * A級・B級1組の下位が降級(まだなら降級圏)。何回戦まで終わったか(いちばん多く指した棋士の局数)。
 */
function junniTable(state, cls, rows, { done = false, you = false, rounds = null } = {}) {
  const rule = CLASS_RULES[cls] ?? {};
  const total = rounds ?? rule.rounds ?? 10;
  const played = Math.min(total, Math.max(0, ...rows.map((row) => row.wins + row.losses)));
  const size = rows.length;
  const markOf = (index) => {
    if (!played) return null;
    if (cls === 'A' && index === 0) return done ? { id: 'challenger', text: '挑戦者' } : { id: 'top', text: '首位' };
    if (cls !== 'A' && index < (rule.promote ?? 0)) return done ? { id: 'up', text: '昇級' } : { id: 'up-zone', text: '昇級圏' };
    if (rule.relegate && index >= size - rule.relegate) return done ? { id: 'down', text: '降級' } : { id: 'down-zone', text: '降級圏' };
    return null;
  };
  return {
    cls,
    name: CLASS_NAMES[cls] ?? cls,
    you,
    played,
    rounds: total,
    done,
    rule: cls === 'A' ? '1位が名人に挑戦' : `上位${rule.promote ?? 0}人が昇級${rule.relegate ? `・下位${rule.relegate}人が降級` : ''}`,
    rows: rows.map((row, index) => ({ rank: index + 1, ...card(state, row.id), wins: row.wins, losses: row.losses, mark: markOf(index) })),
  };
}

function stageDetail(state, cycle, stage, def) {
  if (stage.type === 'series') {
    const games = (stage.rounds ?? []).flat().map((id) => state.games[id]).filter(Boolean);
    const seriesA = stage.series.a;
    return {
      series: {
        a: card(state, stage.series.a),
        b: card(state, stage.series.b),
        wins: [stage.series.wins[stage.series.a] ?? 0, stage.series.wins[stage.series.b] ?? 0],
        need: stage.series.need,
        maxGames: stage.series.need * 2 - 1,
        // 局ごとの星(aから見た○●)・日付・aの先後・観戦できるか。
        games: games.map((game, index) => ({
          no: index + 1,
          id: game.id,
          date: dateLabel(game.date),
          winner: game.winner ? ((game.winner === 'a' ? game.a : game.b) === seriesA ? 'a' : 'b') : null,
          aColor: game.a === seriesA ? 'black' : 'white',
          watch: canWatchGame(game),
        })),
      },
      winners: stage.winners.map((id) => card(state, id)),
    };
  }
  if (stage.type === 'league') {
    return {
      groups: stage.groups.map((group) => {
        const rows = leagueRows(state, group);
        // 何回戦まで終わったか(26章。いちばん多く指した棋士の局数)。
        const played = Math.max(0, ...rows.map((row) => row.wins + row.losses));
        return {
          name: group.name,
          played,
          rounds: group.schedule?.length ?? 0,
          done: Boolean(stage.done),
          rows: rows.map((row, index) => ({ rank: index + 1, ...card(state, row.id), wins: row.wins, losses: row.losses, mark: index === 0 && played ? { id: stage.done ? 'challenger' : 'top', text: stage.done ? '1位' : '首位' } : null })),
        };
      }),
      winners: stage.winners.map((id) => card(state, id)),
    };
  }
  if (stage.type === 'junni') {
    // 順位戦(26章): 5つのクラスの順位表。あなたのクラスを先に、あとはA級から。
    const tables = [];
    if (stage.cls) tables.push(junniTable(state, stage.cls, junniRows(state, stage), { done: stage.done, you: true }));
    for (const cls of JUNNI_CLASS_ORDER) {
      const league = stage.leagues?.[cls];
      if (league) tables.push(junniTable(state, cls, junniLeagueRows(league), { done: stage.done, rounds: league.rounds }));
    }
    return {
      leagues: tables,
      cls: stage.cls ? CLASS_NAMES[stage.cls] : '',
      winners: stage.winners.map((id) => card(state, id)),
    };
  }
  // トーナメント・ブロック: 竜王戦と同じトーナメント表。すべてのブロック(24章。自分・羽音のブロックが先、あとは元の順)。
  const blocks = stage.blocks ?? [];
  const brackets = blocks
    .map((block, order) => ({ block, order }))
    .filter(({ block }) => block.slots)
    .map(({ block, order }) => ({ name: block.name, order, ...blockBracket(state, cycle, stage, def, block) }))
    .sort((x, y) => Number(y.you) - Number(x.you) || Number(y.rival) - Number(x.rival) || x.order - y.order);
  // 最初の並びを残していない前の保存のブロックは、勝ち上がった人の名前だけ(決まったら)。
  const advanced = blocks.filter((block) => !block.slots).map((block) => {
    const alive = block.alive.filter(Boolean);
    return { name: block.name, winner: alive.length === 1 ? card(state, alive[0]) : null };
  });
  const mineIndex = blocks.findIndex((block) => (block.history ?? []).some((game) => game[0] === PRO_USER_ID || game[1] === PRO_USER_ID) || block.alive.includes(PRO_USER_ID));
  const shown = blocks[mineIndex >= 0 ? mineIndex : 0];
  const pendingRound = (stage.rounds.at(-1) ?? []).map((id) => state.games[id]).filter((game) => game && !game.winner && blocks.indexOf(shown) >= 0
    && [game.a, game.b].some((pid) => shown.alive.includes(pid)));
  return {
    block: shown ? {
      name: shown.name,
      games: [
        ...(shown.history ?? []).map(([a, b, winner]) => ({ a: card(state, a), b: card(state, b), winner: winner === a ? 'a' : 'b' })),
        ...pendingRound.map((game) => ({ a: card(state, game.a), b: card(state, game.b), winner: null })),
      ],
    } : null,
    blockCount: blocks.length,
    brackets,
    others: advanced,
    winners: stage.winners.map((id) => card(state, id)),
  };
}

/** 文字列の種(中継の項目のseed。`relay-game.mjs`の`relaySeed`と同じ考え方の小さなハッシュ。棋譜の処理を読み込まないため)。 */
function textSeed(text) {
  let hash = 2166136261;
  for (const char of String(text)) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** 観戦できる対局か(決着した、自分の出ない、まねの記録のある対局)。 */
const canWatchGame = (game) => Boolean(game && !game.user && game.winner && game.rec);

/**
 * 記録を作るブロックの、竜王戦と同じ形のトーナメント表(`ryuo-stages.mjs`の`matchBracket`の形。`RyuoBracket.vue`に渡す)。
 * 最初の並び(slots)と対局の歩み(history)から、試合の札を組み直す。空き(null)は不戦勝で次の回戦へ上がる。
 * 2人で止める表(新人王戦)の決勝は、次の段階の三番勝負の勝者。
 */
function blockBracket(state, cycle, stage, def, block) {
  const nodes = {};
  const gameIds = {};
  let count = 0;
  let sides = block.slots.map((pid) => (pid ? { pid } : null));
  let round = 0;
  const history = block.history ?? [];
  const games = Object.values(state.games).filter((game) => game.cycle === cycle.id && game.stage === stage.index);
  const pidOf = (side) => side?.pid ?? nodes[side?.from]?.winner ?? null;
  while (sides.length > 1) {
    round += 1;
    const next = [];
    for (let index = 0; index < sides.length; index += 2) {
      const [x, y] = [sides[index], sides[index + 1]];
      if (x && y) {
        const id = `${block.name || 'main'}-${round}-${index / 2}`;
        count += 1;
        const node = { id, round, a: x, b: y, winner: null, game: null };
        nodes[id] = node;
        const [pa, pb] = [pidOf(x), pidOf(y)];
        if (pa && pb) {
          const done = history.find(([a, b]) => (a === pa && b === pb) || (a === pb && b === pa));
          if (done) node.winner = done[2];
          const game = games.find((entry) => (entry.a === pa && entry.b === pb) || (entry.a === pb && entry.b === pa));
          if (game) gameIds[id] = game.id;
        }
        next.push({ from: id });
      } else next.push(x ?? y ?? null);
    }
    sides = next;
  }
  const root = sides[0]?.from ? { from: sides[0].from } : null;
  // 2人で止めた表は、決勝を次の段階(決勝三番勝負)の勝者で埋める。
  if (stage.finalists && root && !nodes[root.from].winner) {
    const final = cycle.stages[stage.index + 1];
    if (final?.done) nodes[root.from].winner = final.winners[0] ?? null;
  }
  const total = round;
  const roundLabel = (value) => (stage.finalists && value === total ? '決勝三番勝負' : roundName({ type: def.type, finalists: stage.finalists }, value - 1, total - (stage.finalists ? 1 : 0)));
  const pendingGame = state.pending ? state.games[state.pending.gameId] : null;
  const pendingNodeId = pendingGame && pendingGame.cycle === cycle.id && pendingGame.stage === stage.index
    ? Object.keys(gameIds).find((id) => gameIds[id] === pendingGame.id) ?? null
    : null;
  const view = root ? matchBracket({ nodes, root, rounds: total }, {
    brief: (pid) => ({ name: nameOf(state, pid), dan: state.players[pid]?.dan ?? '', story: state.players[pid]?.story ?? null }),
    roundLabel,
    pendingNodeId,
  }) : { rounds: [], matches: [], leafCount: 0, userNext: null };
  void count;
  // 観戦できる試合(札の▶)と、その対局のid。
  const watch = Object.fromEntries(Object.entries(gameIds).filter(([, id]) => canWatchGame(state.games[id])));
  return {
    view,
    watch,
    you: block.slots.includes(PRO_USER_ID),
    rival: block.slots.some((pid) => state.players[pid]?.story === HANANE),
  };
}

// ---- 棋士の成績(25章)

/** 成績の並べ方。 */
export const PLAYER_SORTS = Object.freeze([
  { id: 'year', label: '今年度', title: '今年度の勝ち数の順' },
  { id: 'rate', label: '勝率', title: '今年度の勝率の順（5局以上）' },
  { id: 'career', label: '通算', title: '通算の勝ち数の順' },
  { id: 'titles', label: 'タイトル', title: 'いま持つタイトルと通算の期数の順' },
]);
/** 勝率で並べるときに数える、今年度の対局数の下限(少ない局数の10割を上に出さない)。 */
export const RATE_MIN_GAMES = 5;

const rateOf = (w, l) => (w + l ? w / (w + l) : 0);
const rateLabel = (w, l) => (w + l ? `.${String(Math.round(rateOf(w, l) * 1000)).padStart(3, '0')}`.replace('.1000', '1.000') : '—');
const sumValues = (box) => Object.values(box ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0);

/** タイトルの期数・棋戦優勝の行(暦の順。0は出さない)。 */
function honorRows(box) {
  return PRO_EVENTS.filter((event) => Number(box?.[event.id]) > 0).map((event) => ({ id: event.id, name: event.kind === 'title' ? event.short : event.name, count: Number(box[event.id]) }));
}

/** 1人の棋士の成績の行(一覧とシートで共通)。通算は、前の年度までの通算に今年度を足したもの。 */
function playerRow(state, id) {
  const member = state.players[id];
  const year = state.year.records[id] ?? { w: 0, l: 0, streak: 0, best: 0 };
  const career = member.career ?? { w: 0, l: 0, titles: {}, cups: {} };
  const held = TITLE_EVENTS.filter((event) => state.titles[event] === id).map((event) => proEvent(event).short);
  const w = career.w + year.w;
  const l = career.l + year.l;
  return {
    id,
    name: nameOf(state, id),
    dan: member.dan ?? '',
    you: id === PRO_USER_ID,
    story: member.story ?? null,
    held,
    year: { w: year.w, l: year.l, rate: rateLabel(year.w, year.l), streak: year.streak ?? 0, best: year.best ?? 0, games: year.w + year.l },
    career: { w, l, rate: rateLabel(w, l), games: w + l },
    titleTotal: sumValues(career.titles),
    cupTotal: sumValues(career.cups),
  };
}

/**
 * 棋士の成績の一覧(25章)。あなたと、名簿のプロ棋士。
 * @param {any} state
 * @param {{ sort?: string }} [options]
 */
export function playersView(state, { sort = 'year' } = {}) {
  if (!state) return { sort, rows: [] };
  const ids = Object.keys(state.players).filter((id) => state.players[id]?.kind === 'pro' || id === PRO_USER_ID);
  const rows = ids.map((id) => playerRow(state, id));
  const byName = (a, b) => String(a.id).localeCompare(String(b.id));
  const compare = {
    year: (a, b) => b.year.w - a.year.w || a.year.l - b.year.l || byName(a, b),
    rate: (a, b) => Number(b.year.games >= RATE_MIN_GAMES) - Number(a.year.games >= RATE_MIN_GAMES)
      || rateOf(b.year.w, b.year.l) - rateOf(a.year.w, a.year.l) || b.year.w - a.year.w || byName(a, b),
    career: (a, b) => b.career.w - a.career.w || a.career.l - b.career.l || byName(a, b),
    titles: (a, b) => b.held.length - a.held.length || b.titleTotal - a.titleTotal || b.cupTotal - a.cupTotal || b.career.w - a.career.w || byName(a, b),
  }[sort] ?? ((a, b) => b.year.w - a.year.w || byName(a, b));
  rows.sort(compare);
  return { sort, rows: rows.map((row, index) => ({ ...row, rank: index + 1 })) };
}

/**
 * 1人の棋士のくわしい成績(25章): 段位・年齢・所属(竜王戦の組・順位戦のクラス)、今年度、通算、タイトル(保持・経験)、棋戦優勝、
 * 今年度の獲得の順位、あなたとの対戦成績。
 * @param {any} state
 * @param {string} id
 */
export function playerCareerView(state, id) {
  const member = state?.players?.[id];
  if (!member) return null;
  const row = playerRow(state, id);
  const career = member.career ?? { titles: {}, cups: {} };
  const cls = id === PRO_USER_ID ? state.user.cls : Object.entries(state.junni ?? {}).find(([, ids]) => (ids ?? []).includes(id))?.[0] ?? null;
  const earn = state.year.earn ?? {};
  const amount = earn[id] ?? 0;
  const earnRank = amount > 0 ? 1 + Object.keys(state.players).filter((other) => (state.players[other]?.kind === 'pro' || other === PRO_USER_ID) && (earn[other] ?? 0) > amount).length : null;
  const vs = id === PRO_USER_ID ? null : state.user.vs?.[id] ?? null;
  return {
    ...row,
    age: member.age ?? null,
    group: id === PRO_USER_ID ? state.user.group : member.group ?? null,
    cls: cls ? CLASS_NAMES[cls] ?? cls : '',
    titles: honorRows(career.titles).map((entry) => ({ ...entry, held: row.held.includes(entry.name) })),
    cups: honorRows(career.cups),
    earn: { amount, rank: earnRank },
    vs: vs ? { w: vs.w, l: vs.l } : null,
  };
}

/**
 * 観戦(10-2の2)の中継の項目(`relay-games.mjs`の項目と同じ形)。決着した、自分の出ない、まねの記録のある対局だけ。
 * @param {any} state
 * @param {string} gameId
 */
export function proYearRelayGame(state, gameId) {
  const game = state?.games?.[gameId];
  if (!canWatchGame(game)) return null;
  const event = proEvent(game.event);
  const def = event.stages[game.stage];
  const stage = state.cycles[game.cycle]?.stages[game.stage];
  const blackId = game.rec.b === 'a' ? game.a : game.b;
  const whiteId = blackId === game.a ? game.b : game.a;
  const winnerId = game.winner === 'a' ? game.a : game.b;
  const held = (id) => TITLE_EVENTS.filter((eventId) => state.titles[eventId] === id).map((eventId) => proEvent(eventId).short);
  const relayPlayer = (id) => {
    const player = state.players[id];
    return {
      id, name: player?.name ?? '', dan: player?.dan ?? '', rating: player?.rating ?? 0, level: null, story: player?.story ?? null,
      kind: 'pro', age: player?.age ?? null, character: player?.character ?? null, repertoire: player?.repertoire ?? null, held: held(id),
    };
  };
  const key = `pro-year:${state.seed}:${game.cycle}:${game.id}`;
  const series = stage?.series && def.type === 'series' ? (() => {
    const ids = stage.rounds.flat();
    const before = ids.slice(0, ids.indexOf(game.id)).map((id) => state.games[id]).filter((entry) => entry?.winner);
    const wins = { [stage.series.a]: 0, [stage.series.b]: 0 };
    for (const entry of before) wins[entry.winner === 'a' ? entry.a : entry.b] += 1;
    return { holder: stage.series.a === blackId ? 'black' : 'white', need: stage.series.need, wins: { black: wins[blackId] ?? 0, white: wins[whiteId] ?? 0 } };
  })() : null;
  // 二日制のタイトル戦だけ二日制の持ち時間(中継のfinals)。ほかの番勝負は1日の大一番。
  const kind = def.title && def.twoDay ? 'finals' : def.type === 'series' ? 'playoff' : 'game';
  const players = [blackId, whiteId].map((id) => state.players[id]);
  return {
    key, event: 'pro-year', kind, label: gameLabel(state, game), section: 'pro-year', order: 0, round: game.round + 1,
    weight: def.title ? 'title' : def.type === 'series' || /決勝$/.test(gameLabel(state, game)) ? 'big' : 'plain',
    // 大会の規模(docs/design/tournament-relay-design.mdの48章)。一次予選は小さく、本戦・リーグは大きい。
    scale: def.title ? 'title' : def.type === 'series' || /決勝$/.test(gameLabel(state, game)) ? 'big'
      : def.type === 'blocks' ? (def.id === 'q1' ? 'local' : 'small') : def.type === 'junni' ? 'mid' : 'upper',
    venue: def.title ? stageVenue('ryuo', state.fy, game.round + 1) : '', gameNo: def.type === 'series' ? game.round + 1 : 0,
    seed: textSeed(key), series, quality: '', titleName: def.title ? event.short : '',
    black: relayPlayer(blackId), white: relayPlayer(whiteId),
    winner: winnerId === blackId ? 'black' : 'white',
    openings: { black: null, white: null }, castles: { black: null, white: null },
    story: Array.isArray(game.rec.s) && game.rec.s.length ? game.rec.s : null,
    how: game.rec.how ?? 'ending',
    noNews: true,
    tags: {
      rival: players.some((player) => player?.story === HANANE),
      father: players.some((player) => player?.story === YOSHIHIKO),
      oshi: false, next: false, self: false, current: false,
    },
  };
}

// ---- 保存

/** 勝ち方の短い番号(保存を小さくする)。`ryuo-simulation.mjs`の`classifyWin`の値。 */
const HOW_CODES = Object.freeze(['opening', 'middle', 'ending', 'comeback', 'recover']);

/**
 * 保存の形(棋士は名前・強さ・段位・組・年齢・人物だけ。棋風と得意戦法は、読むときに名簿から付け直す)。
 * @param {any} state
 */
export function packProYear(state) {
  if (!state) return null;
  const players = Object.fromEntries(Object.values(state.players).map((member) => [member.id, {
    n: member.name, r: member.rating, d: member.dan, g: member.group, a: member.age, s: member.story ?? null, k: member.kind, ...(member.you ? { y: 1 } : {}),
    // 通算(25章): [勝, 負]・タイトルの期数・棋戦優勝(0の棋戦は書かない)。
    ...(member.career ? { c: [member.career.w, member.career.l], ...(Object.keys(member.career.titles ?? {}).length ? { h: member.career.titles } : {}), ...(Object.keys(member.career.cups ?? {}).length ? { u: member.career.cups } : {}) } : {}),
  }]));
  // 対局は[番号, 期, 段階, 回戦, 先, 後, 日, 勝ち(0まだ・1先・2後), 印(1自分・2二日制・4分身), 組, 名前の札(自分の対局だけ)]。
  const games = Object.values(state.games).map((game) => {
    const row = [Number(String(game.id).slice(1)), game.cycle, game.stage, game.round, game.a, game.b, game.date,
      game.winner === 'a' ? 1 : game.winner === 'b' ? 2 : 0, (game.user ? 1 : 0) | (game.twoDay ? 2 : 0) | (game.auto ? 4 : 0), game.k ?? 0];
    if (game.user) row.push(game.label ?? '');
    // 観戦のまねの記録: [先手(0=a・1=b), 勝ち方, 形勢の線…]。
    else if (game.rec) row.push('', [game.rec.b === 'b' ? 1 : 0, HOW_CODES.indexOf(game.rec.how), ...(game.rec.s ?? [])]);
    return row;
  });
  return { ...state, players, games };
}

/**
 * 保存から戻す。名簿にいる棋士は、棋風・得意戦法・戦法を名簿から付け直す(強さは保存のまま。名簿から外れた棋士はそのまま)。
 * @param {any} packed
 * @param {any} roster
 */
export function unpackProYear(packed, roster) {
  if (!packed || packed.version !== 1) return null;
  const players = {};
  for (const [id, entry] of Object.entries(packed.players ?? {})) {
    const source = roster?.players?.[id];
    players[id] = { id, name: entry.n, rating: entry.r, dan: entry.d, group: entry.g, age: entry.a, story: entry.s, kind: entry.k ?? 'pro' };
    if (entry.y) players[id].you = true;
    else Object.assign(players[id], { style: source?.style ?? null, repertoire: source?.repertoire ?? null, character: source?.character ?? null });
    // 通算のない前の保存(25章)は、名簿の通算から始める。
    players[id].career = Array.isArray(entry.c)
      ? { w: Number(entry.c[0]) || 0, l: Number(entry.c[1]) || 0, titles: { ...(entry.h ?? {}) }, cups: { ...(entry.u ?? {}) } }
      : entry.y ? { w: 0, l: 0, titles: {}, cups: {} } : careerFromRoster(source);
  }
  const games = {};
  for (const row of Array.isArray(packed.games) ? packed.games : []) {
    if (!Array.isArray(row)) continue;
    const [number, cycle, stage, round, a, b, date, won, flags, k, label, rec] = row;
    const game = { id: `g${number}`, cycle, event: String(cycle).split('-')[0], stage, round, a, b, date, winner: won === 1 ? 'a' : won === 2 ? 'b' : null };
    if (k) game.k = k;
    if (flags & 2) game.twoDay = true;
    if (flags & 4) game.auto = true;
    if (flags & 1) {
      game.user = true;
      game.label = label ?? '';
    } else if (Array.isArray(rec)) {
      game.rec = { b: rec[0] === 1 ? 'b' : 'a', how: HOW_CODES[rec[1]] ?? 'ending', s: rec.slice(2) };
    }
    games[game.id] = game;
  }
  // 暮らしの記録のない前の保存は、0で埋める(版はそのまま。10-2の7)。
  const user = { money: 0, gear: 0, fans: 0, crowns: 0, sinceWins: 0, titleCounts: {}, ...(packed.user ?? {}) };
  // 段位の記録のない前の保存(15-3の5): 年度の始めの段は今の段。
  user.danAtStart ??= players[PRO_USER_ID]?.dan ?? '四段';
  const year = { ...emptyYear(), ...(packed.year ?? {}) };
  const restored = { ...packed, players, games, user, year };
  // 1Lvの差をそろえる(2026-12-28)前の保存(印がない)は、相手が同じ強さになるように世界の基準Lvを移す。
  if (restored.ladder !== LADDER_VERSION) {
    const move = seasonLevelMoverFromV3(restored.settings);
    restored.settings = evenWorldSettings(restored.settings);
    if (Number.isFinite(restored.userLevel)) restored.userLevel = evenLevelFromV3(restored.userLevel);
    if (Number.isFinite(restored.pending?.level)) restored.pending = { ...restored.pending, level: move(restored.pending.level) };
    restored.ladder = LADDER_VERSION;
  }
  if (!restored.study) restored.study = emptyStudy(restored);
  // 5人と絆のない前の保存(15-3の9): 5人を選び、全員段1から。
  if (!restored.people) restored.people = pickPeople(players, { seed: restored.seed ?? 0, studyMembers: restored.study.members ?? [], userId: PRO_USER_ID });
  if (!restored.bonds) restored.bonds = emptyBonds(restored.people);
  for (const id of Object.values(restored.people)) if (id && !restored.bonds[id]) restored.bonds[id] = { points: 0, seen: [] };
  // 週の形のない前の保存は、今の日の週から(13-3の12)。
  if (!Number.isFinite(restored.condition)) restored.condition = CONDITION_DEFAULT;
  if (!restored.prep) restored.prep = { id: null, stars: 0 };
  if (!restored.week?.start) restored.week = newWeek(restored, restored.date);
  // 分身・ニュースのない前の保存(14-3の7)。
  if (!restored.avatar?.exp) restored.avatar = emptyAvatar();
  if (!Array.isArray(restored.news)) restored.news = [];
  if (!Array.isArray(restored.letters)) restored.letters = [];
  if (restored.interview === undefined) restored.interview = null;
  if (restored.work === undefined) restored.work = null;
  // 結果の札のない前の保存(19-3の7)。
  if (!Array.isArray(restored.results)) restored.results = [];
  restoreDirectSeriesSeeds(restored);
  return restored;
}

/**
 * @param {Storage | null | undefined} storage
 * @param {any} [roster]
 */
export function loadProYear(storage, roster = null) {
  try {
    return unpackProYear(JSON.parse(storage?.getItem(PRO_YEAR_KEY) ?? 'null'), roster);
  } catch {
    return null;
  }
}

/** @param {Storage | null | undefined} storage */
export function saveProYear(storage, state) {
  try {
    if (state) storage?.setItem(PRO_YEAR_KEY, JSON.stringify(packProYear(state)));
    else storage?.removeItem(PRO_YEAR_KEY);
  } catch {
    // 保存できなくても遊べる。
  }
}
