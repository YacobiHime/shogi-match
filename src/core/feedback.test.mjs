import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_DAILY,
  FEEDBACK_DAY_KEY,
  FEEDBACK_ENDPOINT,
  FEEDBACK_TEXT,
  FEEDBACK_TEXT_MAX,
  canSendFeedback,
  cleanFeedbackText,
  feedbackBlocker,
  feedbackPayload,
  feedbackSentToday,
  noteFeedbackSent,
  sendFeedback,
} from './feedback.mjs';

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) };
}

const HOST = 'shogi-64125.web.app';
const NOON = Date.parse('2026-12-10T03:00:00Z');

describe('意見を送る', () => {
  it('公式の公開先だけで送れる', () => {
    expect(canSendFeedback({ hostname: HOST })).toBe(true);
    expect(canSendFeedback({ hostname: '127.0.0.1' })).toBe(false);
    expect(feedbackBlocker({ text: 'よかった', hostname: 'localhost' })).toBe(FEEDBACK_TEXT.notHere);
  });

  it('文を整える(制御文字・改行・長さ)', () => {
    expect(cleanFeedbackText('  あ\r\nい\u0007 ')).toBe('あ\nい');
    expect(cleanFeedbackText('x'.repeat(FEEDBACK_TEXT_MAX + 50))).toHaveLength(FEEDBACK_TEXT_MAX);
    expect(feedbackBlocker({ text: '   ', hostname: HOST })).toBe(FEEDBACK_TEXT.empty);
  });

  it('1日に送れる数を端末で数え、日が替わると戻る', () => {
    const storage = memoryStorage();
    for (let i = 0; i < FEEDBACK_DAILY; i += 1) {
      expect(feedbackBlocker({ text: 'a', storage, hostname: HOST, now: NOON })).toBe('');
      noteFeedbackSent(storage, NOON);
    }
    expect(feedbackSentToday(storage, NOON)).toBe(FEEDBACK_DAILY);
    expect(feedbackBlocker({ text: 'a', storage, hostname: HOST, now: NOON })).toBe(FEEDBACK_TEXT.limit);
    expect(feedbackBlocker({ text: 'a', storage, hostname: HOST, now: NOON + 86400000 })).toBe('');
    expect(JSON.parse(storage.getItem(FEEDBACK_DAY_KEY)).day).toBe('2026-12-10');
  });

  it('中身はルールの鍵だけで、局面は選んだときだけ', () => {
    const at = new Date(NOON);
    const plain = feedbackPayload({ kind: 'idea', text: ' ほしい ', place: 'note', width: 390, height: 844, at });
    expect(plain).toEqual({ v: 1, kind: 'idea', text: 'ほしい', place: 'note', device: 'phone', at });
    const withBoard = feedbackPayload({ kind: 'nope', text: 'a', place: 'x', width: 1366, height: 768, sfen: 'lnsgkgsnl/9/9/9/9/9/9/9/LNSGKGSNL b - 1', ply: 12.4, at });
    expect(withBoard.kind).toBe('other');
    expect(withBoard.place).toBe('note');
    expect(withBoard.device).toBe('pc');
    expect(withBoard.ply).toBe(12);
    expect(Object.keys(withBoard).sort()).toEqual(['at', 'device', 'kind', 'place', 'ply', 'sfen', 'text', 'v']);
    expect(feedbackPayload({ kind: 'bug', text: 'a', place: 'match', sfen: 'x'.repeat(201), at })).not.toHaveProperty('sfen');
  });

  it('送るのはFirestoreのRESTの形', async () => {
    const calls = [];
    const ok = await sendFeedback({
      payload: feedbackPayload({ kind: 'praise', text: 'たのしい', place: 'match', at: new Date(NOON) }),
      fetchImpl: async (url, init) => { calls.push({ url, init }); return { ok: true }; },
    });
    expect(ok).toBe(true);
    expect(calls[0].url).toBe(FEEDBACK_ENDPOINT);
    const body = JSON.parse(calls[0].init.body);
    expect(body.fields.text).toEqual({ stringValue: 'たのしい' });
    expect(body.fields.at).toEqual({ timestampValue: '2026-12-10T03:00:00.000Z' });
    expect(await sendFeedback({ payload: {}, fetchImpl: async () => { throw new Error('offline'); } })).toBe(false);
  });
});
