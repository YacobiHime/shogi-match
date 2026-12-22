// 自作の定跡を作者(このゲームを作った人)へ送る(docs/design/custom-opening-design.mdの6章・10章)。
// 送り先はこのゲームの公開先のFirebaseプロジェクトのFirestoreの`openingSubmissions`(REST。棋力テストの答えと同じしくみ)。
// 作るだけを許し、読む・直す・消すはルールで断る。届いたものは scripts/ops/opening-submissions.mjs と、毎日のGitHub Actions
// (.github/workflows/opening-submissions.yml)がGitHubのIssueにする。名前・メール・対局の記録は送らない。

import { canSendSkillData, firestoreValue, skillDataAnonId } from '../skill/skill-data.mjs';
import { MY_OPENING_LABEL_MAX, MY_OPENING_MOVES_MAX, MY_OPENING_NOTE_MAX, MY_OPENING_SQUARES_MAX, BRANCH_MAX, cleanText, myOpeningHash } from './my-openings.mjs';

const PROJECT_ID = 'shogi-64125';
export const OPENING_SUBMIT_ENDPOINT = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/openingSubmissions`;
export const OPENING_SUBMIT_VERSION = 1;
export const OPENING_SUBMIT_DAY_KEY = 'yacobihime:shogi-match:opening-submit:v1';
/** 1日に送れる数(端末で数える)。 */
export const OPENING_SUBMIT_DAILY = 5;
export const PEN_NAME_MAX = 16;

export const OPENING_SUBMIT_TEXT = Object.freeze({
  title: 'この定跡を作者に送る',
  body: '作者がGitHubで読み、よければ「みんなの定跡」として採用します。採用されると、定跡図鑑と作戦カードにペンネームが載ります。名前やメール、対局の記録は送りません。',
  penName: 'ペンネーム（なくてもよい）',
  send: '送る',
  cancel: 'やめる',
  sent: '送ったよ。作者に届くのを待ってね',
  failed: '送れなかったよ。あとでもう一度ためしてね',
  notHere: 'この場所からは送れないよ（公式のページで開くと送れる）',
  notChecked: '確かめに通った定跡だけ送れるよ',
  already: 'この中身はもう送ってあるよ',
  limit: `送れるのは1日${OPENING_SUBMIT_DAILY}つまでだよ。また明日ね`,
});

/** 送れる場所で開いているか(棋力テストの答えと同じ判定)。 */
export const canSendOpening = canSendSkillData;

const today = (now) => new Date(now).toISOString().slice(0, 10);

/** 今日送った数。 */
export function sentToday(storage, now = Date.now()) {
  try {
    const raw = JSON.parse(storage?.getItem(OPENING_SUBMIT_DAY_KEY) ?? 'null');
    return raw?.day === today(now) ? Math.max(0, Number(raw.count) || 0) : 0;
  } catch {
    return 0;
  }
}

export function noteSent(storage, now = Date.now()) {
  try {
    storage?.setItem(OPENING_SUBMIT_DAY_KEY, JSON.stringify({ day: today(now), count: sentToday(storage, now) + 1 }));
  } catch {
    // 数えられなくても送れる。
  }
}

/**
 * 送れないわけ(送れるなら空)。
 * @param {any} opening my-openings.mjsの1件
 * @param {{ checkOk: boolean, storage?: any, hostname?: string, exhibit?: boolean, now?: number }} context
 */
export function submitBlocker(opening, { checkOk, storage, hostname = '', exhibit = false, now = Date.now() }) {
  if (!canSendOpening({ hostname, exhibit })) return OPENING_SUBMIT_TEXT.notHere;
  if (!checkOk) return OPENING_SUBMIT_TEXT.notChecked;
  if (opening.sent?.hash && opening.sent.hash === myOpeningHash(opening)) return OPENING_SUBMIT_TEXT.already;
  if (sentToday(storage, now) >= OPENING_SUBMIT_DAILY) return OPENING_SUBMIT_TEXT.limit;
  return '';
}

/**
 * 送る中身。Firestoreは配列の中に配列を持てないので、完成形のマスは「2f:S」の文字にする。
 * @param {{ opening: any, anon: string, author?: string, check: { ok: boolean, summary: string }, app?: string, at?: Date }} input
 */
export function openingPayload({ opening, anon, author = '', check, app = '', at = new Date() }) {
  return {
    v: OPENING_SUBMIT_VERSION,
    anon,
    at,
    app: String(app).slice(0, 40),
    author: cleanText(author, PEN_NAME_MAX),
    opening: {
      kind: opening.kind === 'castle' ? 'castle' : 'strategy',
      label: cleanText(opening.label, MY_OPENING_LABEL_MAX),
      note: cleanText(opening.note, MY_OPENING_NOTE_MAX),
      moves: opening.blackMoves.slice(0, MY_OPENING_MOVES_MAX),
      squares: opening.completionSquares.slice(0, MY_OPENING_SQUARES_MAX).map(([square, kind]) => `${square}:${kind}`),
      rookStyle: ['static', 'ranging'].includes(opening.rookStyle) ? opening.rookStyle : 'both',
      base: opening.base ? `${opening.base.kind}:${opening.base.id}`.slice(0, 60) : '',
      branches: (opening.branches ?? []).slice(0, BRANCH_MAX).map((branch) => ({
        after: branch.after, reply: branch.reply, moves: branch.moves.slice(0, MY_OPENING_MOVES_MAX), edited: Boolean(branch.edited),
      })),
    },
    check: { ok: Boolean(check.ok), summary: String(check.summary ?? '').slice(0, 80) },
  };
}

/**
 * 1件を送る。
 * @param {{ payload: object, fetchImpl?: typeof fetch }} input
 * @returns {Promise<boolean>}
 */
export async function sendOpening({ payload, fetchImpl = globalThis.fetch }) {
  if (typeof fetchImpl !== 'function') return false;
  try {
    const response = await fetchImpl(OPENING_SUBMIT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: firestoreValue(payload).mapValue.fields }),
    });
    return Boolean(response?.ok);
  } catch {
    return false;
  }
}

/** 端末の匿名の番号(棋力テストと同じ)。 */
export const submitAnonId = skillDataAnonId;

/** 匿名の番号の短い指紋(みんなの定跡に載せ、採用の知らせに使う。番号そのものは載せない)。 */
export function anonFingerprint(anon) {
  let hash = 5381;
  for (const char of String(anon)) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0;
  return hash.toString(36).padStart(6, '0').slice(-6);
}
