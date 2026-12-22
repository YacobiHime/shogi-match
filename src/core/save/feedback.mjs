// プレイヤーが開発者に意見を送る(docs/design/feedback-design.md)。
// 送り先は公開先のFirestoreの`feedback`(REST。ルールは作るだけを許し、誰にも読ませない)。
// 開発者は scripts/ops/feedback.mjs で読む(リポジトリは公開なので、自由な文をIssueにはしない)。
// 送るのは、選んだ種類・書いた文・開いた場所・画面の大きさの段と、選んだときだけ今の局面。名前・メールは送らない。画面に依存しない。

import { canSendSkillData, firestoreValue } from '../skill/skill-data.mjs';
import { deviceKind } from './play-stats.mjs';

const PROJECT_ID = 'shogi-64125';
export const FEEDBACK_ENDPOINT = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/feedback`;
export const FEEDBACK_VERSION = 1;
export const FEEDBACK_DAY_KEY = 'yacobihime:shogi-match:feedback:v1';
/** 1日に送れる数(端末で数える。いたずらで無料の枠を使い切られないように)。 */
export const FEEDBACK_DAILY = 5;
export const FEEDBACK_TEXT_MAX = 800;
export const FEEDBACK_SFEN_MAX = 200;

/** 意見の種類。足したらfirestore.rulesの一覧も直す。 */
export const FEEDBACK_KINDS = Object.freeze([
  Object.freeze({ id: 'bug', label: '困ったこと', hint: '動かない・おかしい・分かりにくいところ' }),
  Object.freeze({ id: 'idea', label: 'こうしてほしい', hint: 'ほしい機能や直してほしいところ' }),
  Object.freeze({ id: 'praise', label: 'よかったこと', hint: '楽しかったこと・気に入ったところ' }),
  Object.freeze({ id: 'other', label: 'そのほか', hint: '' }),
]);
export const FEEDBACK_KIND_IDS = Object.freeze(FEEDBACK_KINDS.map((kind) => kind.id));

/** 開いた場所(どの画面の話か)。足したらルールの一覧も直す。 */
export const FEEDBACK_PLACES = Object.freeze(['note', 'match']);

export const FEEDBACK_TEXT = Object.freeze({
  title: '開発者に意見を送る',
  lead: '困ったこと・ほしい機能・楽しかったことを、このゲームを作っている人に届けます。',
  kind: 'どんな話？',
  placeholder: 'ここに書いてね',
  attach: '今の局面もつける（どの場面の話か分かりやすくなる）',
  privacy: '名前やメールは送りません。返事はできないので、個人の情報は書かないでね。',
  send: '送る',
  cancel: 'やめる',
  sending: '送っています…',
  sent: '届けたよ。ありがとう！',
  close: '閉じる',
  failed: '送れなかったよ。あとでもう一度ためしてね',
  notHere: 'この場所からは送れないよ（公式のページで開くと送れる）',
  empty: '何か書いてから送ってね',
  limit: `送れるのは1日${FEEDBACK_DAILY}回までだよ。また明日ね`,
  open: '意見を送る',
  noteLine: 'このゲームへの意見や困ったことを、作っている人に送れます。',
});

const today = (now) => new Date(now).toISOString().slice(0, 10);

/** 今日送った数。 */
export function feedbackSentToday(storage, now = Date.now()) {
  try {
    const raw = JSON.parse(storage?.getItem(FEEDBACK_DAY_KEY) ?? 'null');
    return raw?.day === today(now) ? Math.max(0, Number(raw.count) || 0) : 0;
  } catch {
    return 0;
  }
}

export function noteFeedbackSent(storage, now = Date.now()) {
  try {
    storage?.setItem(FEEDBACK_DAY_KEY, JSON.stringify({ day: today(now), count: feedbackSentToday(storage, now) + 1 }));
  } catch {
    // 数えられなくても送れる。
  }
}

/** 文を整える(前後の空白を落とし、制御文字を外し、長さを切る)。 */
export function cleanFeedbackText(text) {
  return String(text ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, FEEDBACK_TEXT_MAX);
}

/** 送れる場所か(公式の公開先だけ)。 */
export function canSendFeedback({ hostname = '' } = {}) {
  return canSendSkillData({ hostname });
}

/**
 * 送れないわけ(送れるなら空)。
 * @param {{ text: string, storage?: any, hostname?: string, now?: number }} input
 */
export function feedbackBlocker({ text, storage, hostname = '', now = Date.now() }) {
  if (!canSendFeedback({ hostname })) return FEEDBACK_TEXT.notHere;
  if (!cleanFeedbackText(text)) return FEEDBACK_TEXT.empty;
  if (feedbackSentToday(storage, now) >= FEEDBACK_DAILY) return FEEDBACK_TEXT.limit;
  return '';
}

/**
 * 送る中身。
 * @param {{ kind: string, text: string, place: string, width?: number, height?: number, sfen?: string, ply?: number, at?: Date }} input
 */
export function feedbackPayload({ kind, text, place, width = 0, height = 0, sfen = '', ply = 0, at = new Date() }) {
  const payload = {
    v: FEEDBACK_VERSION,
    kind: FEEDBACK_KIND_IDS.includes(kind) ? kind : 'other',
    text: cleanFeedbackText(text),
    place: FEEDBACK_PLACES.includes(place) ? place : 'note',
    device: deviceKind(width, height),
    at,
  };
  const position = String(sfen ?? '').trim();
  if (position && position.length <= FEEDBACK_SFEN_MAX) {
    payload.sfen = position;
    payload.ply = Math.max(0, Math.min(9999, Math.round(Number(ply) || 0)));
  }
  return payload;
}

/** 1件を送る。送れたか。 */
export async function sendFeedback({ payload, fetchImpl = globalThis.fetch }) {
  if (typeof fetchImpl !== 'function') return false;
  try {
    const response = await fetchImpl(FEEDBACK_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: firestoreValue(payload).mapValue.fields }),
    });
    return Boolean(response?.ok);
  } catch {
    return false;
  }
}
