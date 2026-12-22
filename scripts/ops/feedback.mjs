#!/usr/bin/env node
// プレイヤーから届いた意見を読む(docs/design/feedback-design.md)。開発者だけが使う。
//
//   node scripts/ops/feedback.mjs              # まだ読んでいない意見(古い順)
//   node scripts/ops/feedback.mjs --all        # 読んだものも全部
//   node scripts/ops/feedback.mjs --done <id>  # 読んだ印を付ける(いくつでも)
//   node scripts/ops/feedback.mjs --json       # JSONで出す
//
// feedbackはルールで誰も読めないので、FirebaseのCLIのログイン(デプロイと同じもの)の管理者の鍵で読む。
// 環境変数FIRESTORE_TOKENがあればそれを使う。リポジトリは公開なので、中身をIssueなどに書き写さない。

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { FEEDBACK_KINDS } from "../../src/core/save/feedback.mjs";

const PROJECT = "shogi-64125";
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const CONFIG = path.join(os.homedir(), ".config/configstore/firebase-tools.json");
const args = process.argv.slice(2);

function accessToken() {
  if (process.env.FIRESTORE_TOKEN) return process.env.FIRESTORE_TOKEN;
  const read = () => JSON.parse(fs.readFileSync(CONFIG, "utf8")).tokens ?? {};
  let tokens = read();
  if (!tokens.access_token || !(tokens.expires_at > Date.now() + 60_000)) {
    execFileSync("npx", ["-y", "firebase-tools", "projects:list"], { stdio: "ignore" });
    tokens = read();
  }
  if (!tokens.access_token) throw new Error("Firebaseにログインしていません(npx firebase-tools login)。");
  return tokens.access_token;
}

const headers = { Authorization: `Bearer ${accessToken()}`, "Content-Type": "application/json" };

function plain(value) {
  if (!value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  return null;
}

async function fetchAll() {
  const items = [];
  let pageToken = "";
  do {
    const query = new URLSearchParams({ pageSize: "300" });
    if (pageToken) query.set("pageToken", pageToken);
    const response = await fetch(`${BASE}/feedback?${query}`, { headers });
    const json = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(json).slice(0, 300));
    for (const doc of json.documents ?? []) {
      const fields = Object.fromEntries(Object.entries(doc.fields ?? {}).map(([key, value]) => [key, plain(value)]));
      items.push({ id: doc.name.split("/").pop(), ...fields });
    }
    pageToken = json.nextPageToken ?? "";
  } while (pageToken);
  return items.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

async function markRead(id) {
  const query = new URLSearchParams({ "updateMask.fieldPaths": "read", "currentDocument.exists": "true" });
  const response = await fetch(`${BASE}/feedback/${encodeURIComponent(id)}?${query}`, {
    method: "PATCH", headers, body: JSON.stringify({ fields: { read: { booleanValue: true } } }),
  });
  if (!response.ok) throw new Error(`${id}: ${(await response.text()).slice(0, 200)}`);
}

const doneAt = args.indexOf("--done");
if (doneAt >= 0) {
  const ids = args.slice(doneAt + 1).filter((arg) => !arg.startsWith("--"));
  if (!ids.length) throw new Error("--done のあとに意見のidを書いてください。");
  for (const id of ids) await markRead(id);
  console.log(`読んだ印を付けました: ${ids.length}件`);
} else {
  const all = await fetchAll();
  const shown = args.includes("--all") ? all : all.filter((item) => !item.read);
  if (args.includes("--json")) {
    console.log(JSON.stringify(shown, null, 2));
  } else {
    const label = (id) => FEEDBACK_KINDS.find((kind) => kind.id === id)?.label ?? id;
    console.log(`意見: 全部で${all.length}件、まだ読んでいない${all.filter((item) => !item.read).length}件\n`);
    for (const item of shown) {
      const when = item.at ? new Date(item.at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "";
      console.log(`── ${item.id}  ${when}  ${label(item.kind)}  (${item.place}・${item.device})${item.read ? "  [読んだ]" : ""}`);
      console.log(item.text);
      if (item.sfen) console.log(`  局面(${item.ply}手目): ${item.sfen}`);
      console.log("");
    }
    if (!shown.length) console.log("新しい意見はありません。");
  }
}
