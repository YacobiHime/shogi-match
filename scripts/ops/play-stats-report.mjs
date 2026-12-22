#!/usr/bin/env node
// 遊んでいる人の数と、Firebaseの無料の上限までの余裕を出す(docs/design/play-stats-design.md)。
//
//   node scripts/ops/play-stats-report.mjs            # 直近14日
//   node scripts/ops/play-stats-report.mjs --days 30
//
// 読むのはFirebaseのCLIのログイン(npx firebase-tools login。デプロイと同じもの)。
// playStatsはルールで誰も読めないので、プロジェクトの管理者の鍵で「数だけ」を数える(中身は読まない)。

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PLAY_STAT_AGES, PLAY_STAT_DEVICES, PLAY_STAT_KINDS, statsDay } from "../../src/core/save/play-stats.mjs";

const PROJECT = "shogi-64125";
const args = process.argv.slice(2);
const days = Math.max(1, Math.min(90, Number(args[args.indexOf("--days") + 1]) || 14));
const CONFIG = path.join(os.homedir(), ".config/configstore/firebase-tools.json");

function accessToken() {
  const read = () => JSON.parse(fs.readFileSync(CONFIG, "utf8")).tokens ?? {};
  let tokens = read();
  if (!tokens.access_token || !(tokens.expires_at > Date.now() + 60_000)) {
    // 期限が切れていれば、CLIに読み直させる(projects:listは読むだけ)。
    execFileSync("npx", ["-y", "firebase-tools", "projects:list"], { stdio: "ignore" });
    tokens = read();
  }
  if (!tokens.access_token) throw new Error("Firebaseにログインしていません(npx firebase-tools login)。");
  return tokens.access_token;
}

const token = accessToken();
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

async function count(filters) {
  const where = filters.length === 1 ? filters[0] : { compositeFilter: { op: "AND", filters } };
  const body = {
    structuredAggregationQuery: {
      structuredQuery: { from: [{ collectionId: "playStats" }], where },
      aggregations: [{ alias: "n", count: {} }],
    },
  };
  const response = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents:runAggregationQuery`, {
    method: "POST", headers, body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(json).slice(0, 300));
  return Number(json[0]?.result?.aggregateFields?.n?.integerValue ?? 0);
}
const eq = (field, value) => ({ fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } } });

async function monitoring(type, span, aligner = "ALIGN_SUM", reducer = "REDUCE_SUM") {
  const end = new Date();
  const start = new Date(end.getTime() - span * 864e5);
  const query = new URLSearchParams({
    filter: `metric.type="${type}"`, "interval.startTime": start.toISOString(), "interval.endTime": end.toISOString(),
    "aggregation.alignmentPeriod": "86400s", "aggregation.perSeriesAligner": aligner, "aggregation.crossSeriesReducer": reducer,
  });
  const response = await fetch(`https://monitoring.googleapis.com/v3/projects/${PROJECT}/timeSeries?${query}`, { headers });
  const json = await response.json();
  return (json.timeSeries?.[0]?.points ?? []).map((point) => Number(point.value.int64Value ?? point.value.doubleValue ?? 0));
}

const dayList = Array.from({ length: days }, (_, index) => statsDay(new Date(Date.now() - (days - 1 - index) * 864e5)));

console.log(`遊んでいる人の数(端末の数。直近${days}日)`);
console.log("日付        開いた  はじめて  スマホ  タブレット  PC");
for (const day of dayList) {
  const [open, fresh, ...devices] = await Promise.all([
    count([eq("day", day), eq("kind", "open")]),
    count([eq("day", day), eq("kind", "open"), eq("age", "new")]),
    ...PLAY_STAT_DEVICES.map((device) => count([eq("day", day), eq("kind", "open"), eq("device", device)])),
  ]);
  console.log(`${day}  ${String(open).padStart(6)}  ${String(fresh).padStart(8)}  ${devices.map((n, i) => String(n).padStart([6, 10, 4][i])).join("  ")}`);
}

console.log(`\nはじめて開いた日からの段(直近${days}日の「開いた」の合計)`);
for (const age of PLAY_STAT_AGES) {
  const sums = await Promise.all(dayList.map((day) => count([eq("day", day), eq("kind", "open"), eq("age", age)])));
  console.log(`  ${age.padEnd(6)} ${sums.reduce((a, b) => a + b, 0)}`);
}

console.log(`\nモードごと(直近${days}日。1台が1日に1回まで)`);
const modes = [];
for (const kind of PLAY_STAT_KINDS.filter((kind) => kind !== "open")) {
  const sums = await Promise.all(dayList.map((day) => count([eq("day", day), eq("kind", kind)])));
  modes.push([kind, sums.reduce((a, b) => a + b, 0)]);
}
for (const [kind, total] of modes.sort((a, b) => b[1] - a[1])) console.log(`  ${kind.padEnd(10)} ${total}`);

const mb = (bytes) => `${(bytes / 1e6).toFixed(1)}MB`;
const monthly = (await monitoring("firebasehosting.googleapis.com/network/monthly_sent", 2, "ALIGN_MAX", "REDUCE_MAX")).at(0) ?? 0;
const monthlyLimit = (await monitoring("firebasehosting.googleapis.com/network/monthly_sent_limit", 2, "ALIGN_MAX", "REDUCE_MAX")).at(0) ?? 0;
const storage = (await monitoring("firebasehosting.googleapis.com/storage/total_bytes", 2, "ALIGN_MAX", "REDUCE_MAX")).at(0) ?? 0;
const storageLimit = (await monitoring("firebasehosting.googleapis.com/storage/limit", 2, "ALIGN_MAX", "REDUCE_MAX")).at(0) ?? 0;
const reads = await monitoring("firestore.googleapis.com/document/read_count", days);
const writes = await monitoring("firestore.googleapis.com/document/write_count", days);
const pct = (value, limit) => (limit ? `${((value / limit) * 100).toFixed(1)}%` : "?");
console.log("\nFirebaseの無料の上限");
console.log(`  Hostingの今月の転送  ${mb(monthly)} / ${mb(monthlyLimit)} (${pct(monthly, monthlyLimit)})`);
console.log(`  Hostingの置き場      ${mb(storage)} / ${mb(storageLimit)} (${pct(storage, storageLimit)})`);
console.log(`  Firestoreの読み取り  1日の最大 ${Math.max(0, ...reads)} / 50000`);
console.log(`  Firestoreの書き込み  1日の最大 ${Math.max(0, ...writes)} / 20000`);
