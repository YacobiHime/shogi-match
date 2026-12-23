/**
 * ホームの相棒（docs/design/jantama-reference-design.mdの22章）。
 *
 * ホームに選んだ相棒が立っていて、押すと一言話す。押すたびに話題を進め、同じ一言を続けない。
 * 押しても強さと絆は変わらない(押して稼がない)。久しぶりに来た人を責めない。
 * 台詞は src/data/partner-lines.mjs の PARTNER_HOME_LINES と PARTNER_HOME_TALKS。
 */
import { DEFAULT_PARTNER, bondLevel } from '../progress/partner.mjs';
import { PARTNER_HOME_LINES, PARTNER_HOME_TALKS } from '../../data/partner-lines.mjs';

/** 一言の字数の上限。吹き出しを1行にして、狭い画面でもタイトルより広くしない(ホームが横に動かないように。22-1)。 */
export const HOME_LINE_MAX = 16;
/** やりとりの2行目は顔と名前の札が付くので短くする。 */
export const HOME_TALK_LINE_MAX = 12;
/** 最後に指した日からこの日数あいたら「久しぶり」(22-2)。 */
export const AWAY_DAYS = 3;
/** この日数より前の対局は、最近の対局として話題にしない(22-3)。 */
export const RECENT_DAYS = 3;
/** これ以上の詰みを、最近の対局の話題にする(mate-finish.mjsのmateTierの「長い」)。 */
export const LONG_MATE_PLIES = 9;
/** 押したときの話題の順番(22-3)。話せない話題は飛ばす。 */
export const HOME_TOPICS = Object.freeze(['next', 'recent', 'cover', 'time', 'talk', 'season', 'bond']);
/** やりとりの2行目に自動で替わるまで(押せばすぐ。U:6)。 */
export const HOME_TALK_REPLY_MS = 2200;
/** 押して替わった表情が、いつもの顔に戻るまで(docs/design/home-roadmap-design.mdの9-22の5)。 */
export const HOME_FACE_MS = 6000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** 文字数(絵文字や結合文字を1つに数える)。 */
export const lineLength = (text) => Array.from(String(text ?? '')).length;

/** 朝・昼・夜・深夜。 @param {number} hour 0〜23 */
export function timeOfDay(hour) {
  const h = Math.floor(Number(hour)) % 24;
  if (h >= 5 && h <= 10) return 'morning';
  if (h >= 11 && h <= 16) return 'day';
  if (h >= 17 && h <= 22) return 'evening';
  return 'night';
}

/** 季節。1月1日〜3日は正月。 @param {number} month 1〜12 @param {number} date 1〜31 */
export function seasonOf(month, date) {
  if (month === 1 && date <= 3) return 'newyear';
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

/** 'YYYY-MM-DD'の日数(暦の差を数えるため)。 */
function dayIndex(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  if (!y || !m || !d) return null;
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/**
 * 最後に指した日から何日あいたか。今日指していれば0、まだ1度も指していなければnull。
 * @param {readonly string[]} playedDays play-streak.mjsの記録(YYYY-MM-DD)
 * @param {string} today YYYY-MM-DD
 */
export function daysAway(playedDays, today) {
  const last = [...(playedDays ?? [])].sort().at(-1);
  if (!last) return null;
  const a = dayIndex(last);
  const b = dayIndex(today);
  if (a === null || b === null) return null;
  return Math.max(0, b - a);
}

/**
 * つぎはこれの場面。次の相手が羽音・善彦なら、それぞれの場面にする。
 * @param {{ nextId?: string, opponent?: string, opponentStory?: string | null }} next
 * @returns {{ key: string, opponent: string }}
 */
export function nextTopic({ nextId = '', opponent = '', opponentStory = '' } = {}) {
  if (nextId === 'resume') return { key: 'next-resume', opponent: '' };
  if (['ryuo-season', 'ryuo-counter', 'meijin-season', 'meijin-counter', 'today'].includes(nextId)) {
    if (opponentStory === 'hanane') return { key: 'next-rival', opponent };
    if (opponentStory === 'yoshihiko') return { key: 'next-father', opponent };
    if (opponent) return { key: 'next-opponent', opponent };
    return { key: 'next-entry', opponent: '' };
  }
  if (['ryuo-entry', 'meijin-entry', 'tournament'].includes(nextId)) return { key: 'next-entry', opponent: '' };
  if (['tutorial', 'problems', 'practice', 'tips'].includes(nextId)) return { key: 'next-study', opponent: '' };
  return { key: 'next-play', opponent: '' };
}

/**
 * 最後のCPUとの対局を残す形(partner.mjsの`last`)。
 * @typedef {{ at: number, outcome: 'win' | 'loss' | 'draw', mate: number, god: number, feat: string }} LastGame
 */

/**
 * 最近の対局の話題。3日より前の対局は話さない。神の一手・珍しい出来事・長い詰み・勝ち・負け・千日手の順で1つ。
 * @param {LastGame | null | undefined} last
 * @param {number} now
 * @returns {{ key: string, feat?: string, mate?: number } | null}
 */
export function recentTopic(last, now) {
  if (!last || !Number.isFinite(last.at)) return null;
  if (now - last.at > RECENT_DAYS * DAY_MS || now < last.at - DAY_MS) return null;
  if (last.outcome === 'win' && last.god > 0) return { key: 'recent-god' };
  if (last.outcome === 'win' && last.feat) return { key: 'recent-feat', feat: last.feat };
  if (last.outcome === 'win' && last.mate >= LONG_MATE_PLIES) return { key: 'recent-mate', mate: last.mate };
  if (last.outcome === 'win') return { key: 'recent-win' };
  if (last.outcome === 'loss') return { key: 'recent-loss' };
  if (last.outcome === 'draw') return { key: 'recent-draw' };
  return null;
}

/**
 * 一言の{…}を埋める。百花の呼び方で20字を越えるときは「あなた」で呼ぶ(22-5)。収まらなければ空。
 * @param {string} text
 * @param {{ call?: string, opponent?: string, feat?: string, mate?: number, scene?: string }} words
 * @param {number} [max]
 */
export function fillLine(text, { call = 'あなた', opponent = '', feat = '', mate = 0, scene = '' } = {}, max = HOME_LINE_MAX) {
  if (text.includes('{opponent}') && !opponent) return '';
  if (text.includes('{feat}') && !feat) return '';
  if (text.includes('{mate}') && !mate) return '';
  if (text.includes('{scene}') && !scene) return '';
  const base = text
    .replaceAll('{opponent}', opponent)
    .replaceAll('{feat}', feat)
    .replaceAll('{scene}', scene)
    .replaceAll('{mate}', String(mate));
  const named = base.replaceAll('{call}', call || 'あなた');
  if (lineLength(named) <= max) return named;
  const plain = base.replaceAll('{call}', 'あなた');
  return lineLength(plain) <= max ? plain : '';
}

/**
 * 話題の場面から一言を1つ選ぶ。絆の段で出せるもの・字数に収まるもの・いまの吹き出しと違うものから、seedで選ぶ。
 * 次の相手が羽音・善彦の一言がない人物は、ふつうの相手の一言にする。
 * @param {string} partner
 * @param {string} key
 * @param {{ level?: number, seed?: number, avoid?: string, words?: Parameters<typeof fillLine>[1] }} [options]
 */
export function homeLine(partner, key, { level = 1, seed = 0, avoid = '', words = {} } = {}) {
  const table = PARTNER_HOME_LINES[partner] ?? {};
  const lines = table[key] ?? (key === 'next-rival' || key === 'next-father' ? table['next-opponent'] : undefined) ?? [];
  const open = lines
    .filter((line) => line.from <= level)
    .map((line) => fillLine(line.text, words))
    .filter((text) => text && text !== avoid);
  if (!open.length) return '';
  return open[Math.abs(Math.floor(Number(seed) || 0)) % open.length];
}

/**
 * ホームで話すための材料。画面が作る。
 * @typedef {{
 *   partner: string,
 *   bond?: number,
 *   met?: Record<string, boolean>,
 *   hour: number, month: number, date: number,
 *   away?: number | null,
 *   next?: { key: string, opponent: string },
 *   recent?: { key: string, feat?: string, mate?: number } | null,
 *   cover?: { scene: string } | null,
 *   call?: string,
 *   day?: number,
 * }} HomeTalkContext
 */

/**
 * 話す一言。linesは1行か、やりとりの2行。speakerは話す人。
 * @typedef {{ topic: string, lines: { speaker: string, text: string }[] }} HomeTalk
 */

/** やこび姫には絆の段がない(段の一言もない)。 */
function levelOf(ctx) {
  return ctx.partner === DEFAULT_PARTNER ? 1 : bondLevel(ctx.bond ?? 0);
}

/** 話題の場面(PARTNER_HOME_LINESの鍵)。やりとり(talk)は鍵がないのでそのまま。話せないときは空。 */
function topicKey(ctx, topic) {
  if (topic === 'next') return ctx.next?.key ?? '';
  if (topic === 'recent') return ctx.recent?.key ?? '';
  // ノートの表紙に選んだ名場面(docs/design/highlight-card-design.mdの4-4)。
  if (topic === 'cover') return ctx.cover ? 'cover' : '';
  if (topic === 'time') return `time-${timeOfDay(ctx.hour)}`;
  if (topic === 'season') return `season-${seasonOf(ctx.month, ctx.date)}`;
  return ['away', 'bond', 'talk'].includes(topic) ? topic : '';
}

/** 1行の話題の一言。 */
function topicLine(ctx, topic, seed, avoid) {
  const level = levelOf(ctx);
  const words = { call: ctx.call, opponent: ctx.next?.opponent ?? '', feat: ctx.recent?.feat ?? '', mate: ctx.recent?.mate ?? 0, scene: ctx.cover?.scene ?? '' };
  const key = topicKey(ctx, topic);
  if (!key) return '';
  const text = homeLine(ctx.partner, key, { level, seed, avoid, words });
  // 札の名前が長くて一言に収まらないときは、ふつうの勝ちの一言にする。
  if (!text && topic === 'recent' && ['recent-god', 'recent-feat', 'recent-mate'].includes(key)) {
    return homeLine(ctx.partner, 'recent-win', { level, seed, avoid, words });
  }
  return text;
}

/**
 * 羽音と百花のやりとり。両方に出会っていて、立っているのが羽音か百花のときだけ(22-3)。
 * @param {HomeTalkContext} ctx
 * @param {number} seed
 * @returns {{ speaker: string, text: string }[] | null}
 */
export function homeExchange(ctx, seed) {
  if (!['hanane', 'momoka'].includes(ctx.partner) || !ctx.met?.hanane || !ctx.met?.momoka) return null;
  const level = levelOf(ctx);
  const open = PARTNER_HOME_TALKS
    .filter((talk) => talk.from <= level && talk.lines[0][0] === ctx.partner)
    .map((talk) => talk.lines.map(([speaker, text], index) => ({
      speaker, text: fillLine(text, { call: ctx.call }, index === 0 ? HOME_LINE_MAX : HOME_TALK_LINE_MAX),
    })))
    .filter((lines) => lines.every((line) => line.text));
  if (!open.length) return null;
  return open[Math.abs(Math.floor(Number(seed) || 0)) % open.length];
}

/**
 * ホームを開いたときの一言。やこび姫はnull(今の吹き出しのまま。22-2)。
 * 久しぶり → つぎはこれ → 時刻の順。
 * @param {HomeTalkContext} ctx
 * @returns {HomeTalk | null}
 */
export function homeGreetingTalk(ctx) {
  if (!ctx.partner || ctx.partner === DEFAULT_PARTNER) return null;
  const seed = ctx.day ?? 0;
  const order = [];
  if (ctx.away !== null && ctx.away !== undefined && ctx.away >= AWAY_DAYS) order.push('away');
  order.push('next', 'time');
  for (const topic of order) {
    const text = topicLine(ctx, topic, seed, '');
    if (text) return { topic, lines: [{ speaker: ctx.partner, text }] };
  }
  return null;
}

/**
 * 押したときの一言。tapは押した回数(1から)。話題を順に進め、話せない話題といまの吹き出しと同じ一言は飛ばす。
 * @param {HomeTalkContext} ctx
 * @param {number} tap
 * @param {string} [current] いまの吹き出しの文
 * @returns {HomeTalk}
 */
export function homeTapTalk(ctx, tap, current = '') {
  const n = Math.max(1, Math.floor(Number(tap) || 1));
  const topics = homeTopics(ctx);
  const round = Math.floor((n - 1) / topics.length);
  const seed = (ctx.day ?? 0) + round;
  for (let step = 0; step < topics.length; step += 1) {
    const topic = topics[(n - 1 + step) % topics.length];
    if (topic === 'talk') {
      const lines = homeExchange(ctx, seed);
      if (lines && lines[0].text !== current) return { topic, lines };
      continue;
    }
    const text = topicLine(ctx, topic, seed, current);
    if (text) return { topic, lines: [{ speaker: ctx.partner, text }] };
  }
  // どの話題もいまの吹き出しと同じになるとき(一言が1つしかない話題だけのとき)、時刻の一言を返す。
  return { topic: 'time', lines: [{ speaker: ctx.partner, text: topicLine(ctx, 'time', seed, '') || current }] };
}

/**
 * いま話せる話題の並び(HOME_TOPICSの順)。押すたびにこの並びを1つずつ進む。
 * @param {HomeTalkContext} ctx
 */
export function homeTopics(ctx) {
  const topics = HOME_TOPICS.filter((topic) => (topic === 'talk' ? Boolean(homeExchange(ctx, 0)) : Boolean(topicLine(ctx, topic, 0, ''))));
  return topics.length ? topics : ['time'];
}

/**
 * 話題に合う表情(9-22の5)。書いていない場面は、いつもの顔(羽音はほほえみ、百花は笑顔)。やこび姫は絵が1枚なので替えない。
 * 羽音は、次の相手の話で真剣な顔、最近負けた話で心配する顔、久しぶりと絆の話で優しい顔。百花は、最近負けた話で心配する顔、
 * おしゃべりと夜ふかしの話で苦笑い(勝った話は、いつもの笑顔がいちばん合う)。
 * @type {Readonly<Record<string, Readonly<Record<string, string>>>>}
 */
const HOME_FACES = Object.freeze({
  hanane: Object.freeze({
    'next-rival': 'neutral', 'next-father': 'neutral', 'next-opponent': 'neutral', 'recent-loss': 'worried', away: 'gentle', bond: 'gentle',
  }),
  momoka: Object.freeze({ 'recent-loss': 'worried', talk: 'wry', 'time-night': 'wry' }),
});

/** その相棒が使う表情の絵(先に読んでおくため)。 @param {string} partner */
export const homeFacesOf = (partner) => [...new Set(Object.values(HOME_FACES[partner] ?? {}))];

/**
 * 一言に合う表情。いつもの顔なら空。
 * @param {HomeTalkContext} ctx
 * @param {{ topic: string } | null | undefined} talk
 */
export function homeTalkFace(ctx, talk) {
  return (talk && HOME_FACES[ctx.partner]?.[topicKey(ctx, talk.topic)]) || '';
}

/** 端末の暦の日の番号(一言を日ごとに替える種)。 @param {number} time */
export function dayNumber(time) {
  const date = new Date(time);
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}
