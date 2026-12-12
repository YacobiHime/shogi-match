import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import {
  PLAY_STATS_KEY, ageBucket, canSendPlayStats, deviceKind, loadPlayStatsOptOut, loadPlayStatsState,
  playStatDocId, recordPlayStat, savePlayStatsOptOut, statsDay,
} from './play-stats.mjs';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

describe('遊んでいる人の数え方', () => {
  it('公式の公開先だけで送り、手元のサーバー(展示用のパッケージ)では送らない', () => {
    expect(canSendPlayStats({ hostname: 'shogi-64125.web.app' })).toBe(true);
    expect(canSendPlayStats({ hostname: 'shogi-64125.firebaseapp.com' })).toBe(true);
    expect(canSendPlayStats({ hostname: '127.0.0.1' })).toBe(false);
    // 自動で動くブラウザは、公開先でも数えない。
    expect(canSendPlayStats({ hostname: 'shogi-64125.web.app', webdriver: true })).toBe(false);
  });

  it('はじめて開いた日からの段と画面の大きさの段', () => {
    expect(ageBucket('2026-12-10', '2026-12-10')).toBe('new');
    expect(ageBucket('2026-12-04', '2026-12-10')).toBe('d1-6');
    expect(ageBucket('2026-12-03', '2026-12-10')).toBe('d7-29');
    expect(ageBucket('2026-11-01', '2026-12-10')).toBe('d30+');
    expect(deviceKind(390, 844)).toBe('phone');
    expect(deviceKind(820, 1180)).toBe('tablet');
    expect(deviceKind(1366, 768)).toBe('pc');
  });

  it('文書の名前は日と種類で変わり、同じ組なら同じ', async () => {
    const a = await playStatDocId('abc', '2026-12-10', 'open', webcrypto.subtle);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(await playStatDocId('abc', '2026-12-10', 'open', webcrypto.subtle)).toBe(a);
    expect(await playStatDocId('abc', '2026-12-11', 'open', webcrypto.subtle)).not.toBe(a);
    expect(await playStatDocId('abc', '2026-12-10', 'ryuo', webcrypto.subtle)).not.toBe(a);
  });

  it('1日に同じ種類は1回だけ送り、名前のない中身を送る', async () => {
    const storage = memoryStorage();
    const calls = [];
    const fetchImpl = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true }; };
    const now = new Date(2026, 11, 10, 9);
    const options = { storage, width: 390, height: 844, now, fetchImpl, subtle: webcrypto.subtle };
    expect(await recordPlayStat({ kind: 'open', ...options })).toBe(true);
    expect(await recordPlayStat({ kind: 'open', ...options })).toBe(false);
    expect(await recordPlayStat({ kind: 'ryuo', ...options })).toBe(true);
    expect(await recordPlayStat({ kind: 'unknown', ...options })).toBe(false);
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toMatch(/playStats\?documentId=[0-9a-f]{32}$/);
    expect(Object.keys(calls[0].body.fields).sort()).toEqual(['age', 'day', 'device', 'kind', 'v']);
    expect(calls[0].body.fields.day.stringValue).toBe('2026-12-10');
    expect(calls[0].body.fields.age.stringValue).toBe('new');
    expect(calls[0].body.fields.device.stringValue).toBe('phone');
    // 次の日はまた送り、段が進む。
    const next = new Date(2026, 11, 12, 9);
    expect(await recordPlayStat({ kind: 'open', ...options, now: next })).toBe(true);
    expect(calls[2].body.fields.age.stringValue).toBe('d1-6');
    expect(calls[2].url).not.toBe(calls[0].url);
  });

  it('覚えが壊れていても作り直す', () => {
    const storage = memoryStorage();
    storage.setItem(PLAY_STATS_KEY, '{bad');
    const state = loadPlayStatsState(storage, { day: '2026-12-10' });
    expect(state.anon).toMatch(/^[a-z0-9]{20}$/);
    expect(state.first).toBe('2026-12-10');
    expect(statsDay(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('送らない設定を覚える', () => {
    const storage = memoryStorage();
    expect(loadPlayStatsOptOut(storage)).toBe(false);
    savePlayStatsOptOut(storage, true);
    expect(loadPlayStatsOptOut(storage)).toBe(true);
    savePlayStatsOptOut(storage, false);
    expect(loadPlayStatsOptOut(storage)).toBe(false);
  });
});
