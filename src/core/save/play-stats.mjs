// 遊んでいる人の数を、名前なしで数える(docs/design/play-stats-design.md)。
// 1台の端末が1日に送るのは「開いた」1回と、遊んだモードごとに1回だけ。名前・IP・記録の中身・棋譜は送らない。
// 文書の名前は「端末の番号＋日＋種類」をSHA-256でまとめたもので、日をまたいで同じ端末だと分からないようにする。
// 公式の公開先で開いたときだけ送る(展示用のパッケージ・ローカルでは送らない)。失敗しても遊びは止めない。画面に依存しない。

import { SKILL_DATA_HOSTS, firestoreValue } from '../skill/skill-data.mjs';

export const PLAY_STATS_KEY = 'yacobihime:shogi-match:play-stats:v1';
export const PLAY_STATS_OPTOUT_KEY = 'yacobihime:shogi-match:play-stats-optout:v1';
export const PLAY_STATS_VERSION = 1;
const PROJECT_ID = 'shogi-64125';
export const PLAY_STATS_COLLECTION = 'playStats';
export const PLAY_STATS_ENDPOINT = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${PLAY_STATS_COLLECTION}`;

/** 数える種類。open はアプリを開いた日、ほかは遊んだモード。足したらfirestore.rulesの一覧も直す。 */
export const PLAY_STAT_KINDS = Object.freeze([
  'open',
  'free', 'learning',
  'ryuo', 'meijin', 'shoreikai', 'kenshukai', 'team', 'pro-year', 'today', 'pair', 'weekly', 'gonin',
  'tutorial', 'problems', 'dex', 'note', 'story', 'disciple', 'research', 'brain',
]);

/** はじめて開いた日からの日数の段(同じ人だと結び付けずに、新しい人と続けている人を分ける)。 */
export const PLAY_STAT_AGES = Object.freeze(['new', 'd1-6', 'd7-29', 'd30+']);
/** 画面の大きさの段。 */
export const PLAY_STAT_DEVICES = Object.freeze(['phone', 'tablet', 'pc']);

/** 送らないと決めたか(既定は送る)。 */
export function loadPlayStatsOptOut(storage) {
  try {
    return storage?.getItem(PLAY_STATS_OPTOUT_KEY) === 'yes';
  } catch {
    return false;
  }
}

export function savePlayStatsOptOut(storage, optOut) {
  try {
    if (optOut) storage?.setItem(PLAY_STATS_OPTOUT_KEY, 'yes');
    else storage?.removeItem(PLAY_STATS_OPTOUT_KEY);
  } catch {
    // 保存できなければ、その場限り。
  }
}

/**
 * 送ってよい場所か(公式の公開先だけ)。公開ページはexhibitの属性を既定で付けている(game.html)ので、展示用かどうかでは分けない。
 * インターネットなしの展示用のパッケージは手元のサーバーで開くので、ここで外れる。
 * 自動で動くブラウザ(navigator.webdriverが真。公開したサイトの確かめや巡回)は人ではないので数えない。
 * @param {{ hostname?: string, webdriver?: boolean }} [where]
 */
export function canSendPlayStats({ hostname = '', webdriver = false } = {}) {
  if (webdriver) return false;
  return SKILL_DATA_HOSTS.includes(hostname);
}

/** その端末の時計での日付(YYYY-MM-DD)。 */
export function statsDay(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const dayNumber = (day) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5);

/** はじめて開いた日から今日までの段。 */
export function ageBucket(firstDay, day) {
  const days = dayNumber(day) - dayNumber(firstDay);
  if (!Number.isFinite(days) || days <= 0) return 'new';
  if (days < 7) return 'd1-6';
  if (days < 30) return 'd7-29';
  return 'd30+';
}

/** 画面の短い辺で、スマホ・タブレット・PCに分ける。 */
export function deviceKind(width = 0, height = 0) {
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  if (short > 0 && short < 600) return 'phone';
  if (short > 0 && short < 900 && long < 1300) return 'tablet';
  return 'pc';
}

/**
 * 端末の覚え(でたらめな番号・はじめて開いた日・今日送った種類)。壊れていれば作り直す。
 * @returns {{ anon: string, first: string, day: string, sent: string[] }}
 */
export function loadPlayStatsState(storage, { day = statsDay(), random = Math.random } = {}) {
  let state = null;
  try {
    state = JSON.parse(storage?.getItem(PLAY_STATS_KEY) ?? 'null');
  } catch {
    state = null;
  }
  const anon = typeof state?.anon === 'string' && /^[a-z0-9]{20}$/.test(state.anon)
    ? state.anon
    : Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(random() * 36)]).join('');
  const first = typeof state?.first === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(state.first) && state.first <= day ? state.first : day;
  const sent = state?.day === day && Array.isArray(state.sent) ? state.sent.filter((kind) => PLAY_STAT_KINDS.includes(kind)) : [];
  return { anon, first, day, sent };
}

export function savePlayStatsState(storage, state) {
  try {
    storage?.setItem(PLAY_STATS_KEY, JSON.stringify(state));
  } catch {
    // 保存できなければ、同じ日にもう一度送ることがある(同じ文書の名前なので数は増えない)。
  }
}

/** 文書の名前(端末の番号・日・種類をSHA-256でまとめた先頭32文字)。 */
export async function playStatDocId(anon, day, kind, subtle = globalThis.crypto?.subtle) {
  if (!subtle) return '';
  const bytes = new TextEncoder().encode(`${anon}|${day}|${kind}`);
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
  return Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** 送る中身。 */
export function playStatPayload({ day, kind, age, device }) {
  return { v: PLAY_STATS_VERSION, day, kind, age, device };
}

/**
 * 今日まだ送っていない種類なら1件送る。送れたら覚える。
 * @param {{ kind: string, storage: any, width?: number, height?: number, now?: Date, fetchImpl?: typeof fetch, subtle?: any }} options
 * @returns {Promise<boolean>} 送ったか
 */
export async function recordPlayStat({ kind, storage, width = 0, height = 0, now = new Date(), fetchImpl = globalThis.fetch, subtle = globalThis.crypto?.subtle }) {
  if (!PLAY_STAT_KINDS.includes(kind) || typeof fetchImpl !== 'function') return false;
  const day = statsDay(now);
  const state = loadPlayStatsState(storage, { day });
  if (state.sent.includes(kind)) return false;
  const id = await playStatDocId(state.anon, day, kind, subtle);
  if (!id) return false;
  // 送る前に覚えて、同じ日に何度も送らない(送れなかった日は数えない)。
  const latest = loadPlayStatsState(storage, { day });
  if (latest.sent.includes(kind)) return false;
  savePlayStatsState(storage, { ...latest, sent: [...latest.sent, kind] });
  const payload = playStatPayload({ day, kind, age: ageBucket(state.first, day), device: deviceKind(width, height) });
  try {
    const response = await fetchImpl(`${PLAY_STATS_ENDPOINT}?documentId=${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: firestoreValue(payload).mapValue.fields }),
      keepalive: true,
    });
    return Boolean(response?.ok);
  } catch {
    return false;
  }
}
