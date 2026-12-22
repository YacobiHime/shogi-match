#!/usr/bin/env node
// 送られた自作の定跡を読む道具(docs/design/custom-opening-design.mdの10章)。
//
// 使い方:
//   node scripts/ops/opening-submissions.mjs --list                 # まだIssueにしていない投稿を並べる
//   node scripts/ops/opening-submissions.mjs --issues               # まだIssueにしていない投稿をIssueにし、文書に印を付ける(毎日のActions)
//   node scripts/ops/opening-submissions.mjs --issues --dry-run     # Issueの題と本文を出すだけ
//   node scripts/ops/opening-submissions.mjs --adopt <文書のid>     # 確かめてから、みんなの定跡(src/data/community-openings.mjs)に足す
//
// Firestoreを読む権限(ルールは誰にも読ませないので、プロジェクトのサービスアカウントか持ち主のトークン):
//   FIREBASE_SERVICE_ACCOUNT='<サービスアカウントのJSON>'  か  FIRESTORE_TOKEN="$(gcloud auth print-access-token)"
// Issueを作る権限: GITHUB_TOKEN(ActionsのGITHUB_TOKEN。issues: write)と GITHUB_REPOSITORY(owner/repo)。
// 鍵はファイルにもログにも書かない。

import { createSign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../lib/ts-register.mjs';

// 盤の処理(TypeScriptを含む)を読むので、登録のあとに読む。
const { OPENING_SUBMIT_ENDPOINT, anonFingerprint } = await import('../../src/core/opening/opening-submit.mjs');
const { communityFileText, communityIdOf, submissionIssue, submissionToOpening, SUBMISSION_LABEL } = await import('../../src/core/opening/opening-submission-review.mjs');
const { checkMyOpening } = await import('../../src/core/opening/my-openings.mjs');
const { appendUsiMove, createGameRecord, enumerateLegalMoves } = await import('../../src/board/game-state.ts');

const args = process.argv.slice(2);
const has = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const COMMUNITY_FILE = fileURLToPath(new URL('../../src/data/community-openings.mjs', import.meta.url));

/** FirestoreのRESTの値を、JSの値に戻す。 */
function plainValue(value) {
  if (!value || typeof value !== 'object') return value;
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('stringValue' in value) return value.stringValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(plainValue);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields ?? {}).map(([key, entry]) => [key, plainValue(entry)]));
  return value;
}
const docIdOf = (doc) => String(doc.name ?? '').split('/').at(-1) ?? '';

/** サービスアカウントのJSONから、Firestoreを読むアクセストークンを作る(JWTを署名してGoogleと交換する)。 */
async function serviceAccountToken(json) {
  const account = JSON.parse(json);
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const head = encode({ alg: 'RS256', typ: 'JWT' });
  const claim = encode({
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600,
  });
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${claim}`);
  const assertion = `${head}.${claim}.${signer.sign(account.private_key).toString('base64url')}`;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!response.ok) throw new Error(`トークンを作れませんでした: ${response.status}`);
  return (await response.json()).access_token;
}

async function firestoreToken() {
  if (process.env.FIRESTORE_TOKEN) return process.env.FIRESTORE_TOKEN;
  if (process.env.FIREBASE_SERVICE_ACCOUNT) return serviceAccountToken(process.env.FIREBASE_SERVICE_ACCOUNT);
  throw new Error('FIREBASE_SERVICE_ACCOUNT か FIRESTORE_TOKEN がいります。');
}

async function fetchAll(token) {
  const docs = [];
  let pageToken = '';
  do {
    const url = `${OPENING_SUBMIT_ENDPOINT}?pageSize=300${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`読めませんでした: ${response.status} ${await response.text()}`);
    const body = await response.json();
    docs.push(...(body.documents ?? []));
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return docs;
}

/** 文書にIssueの番号の印を付ける(持ち主の権限なのでルールを通らない。ほかの欄は変えない)。 */
async function markIssued(token, docId, issue) {
  const url = `${OPENING_SUBMIT_ENDPOINT}/${encodeURIComponent(docId)}?updateMask.fieldPaths=issue`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { issue: { integerValue: String(issue) } } }),
  });
  if (!response.ok) throw new Error(`印を付けられませんでした(${docId}): ${response.status}`);
}

async function createIssue({ title, body, labels }) {
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error('GITHUB_REPOSITORY と GITHUB_TOKEN がいります。');
  const response = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, body, labels }),
  });
  if (!response.ok) throw new Error(`Issueを作れませんでした: ${response.status} ${await response.text()}`);
  return (await response.json()).number;
}

function newGame() {
  const record = createGameRecord();
  return {
    sfen: () => record.position.sfen,
    legalMoves: () => enumerateLegalMoves(record.position).map(({ usi }) => usi),
    play: (usi) => appendUsiMove(record, usi),
  };
}

async function main() {
  const token = await firestoreToken();
  const docs = (await fetchAll(token)).map((doc) => ({ id: docIdOf(doc), data: plainValue({ mapValue: { fields: doc.fields ?? {} } }) }));
  if (has('--list') || has('--issues')) {
    const waiting = docs.filter(({ data }) => !data.issue);
    console.log(`投稿 ${docs.length}件、まだIssueにしていないもの ${waiting.length}件`);
    for (const { id, data } of waiting) {
      const issue = submissionIssue(id, data);
      if (!issue) {
        console.log(`- ${id}: 形がおかしいので飛ばします`);
        continue;
      }
      if (has('--list') || has('--dry-run')) {
        console.log(`\n## ${issue.title}\n${issue.body}`);
        continue;
      }
      const number = await createIssue(issue);
      await markIssued(token, id, number);
      console.log(`- ${id}: Issue #${number}（ラベル ${SUBMISSION_LABEL}）`);
    }
    return;
  }
  const adopt = option('--adopt');
  if (adopt) {
    const found = docs.find(({ id }) => id === adopt);
    if (!found) throw new Error(`文書 ${adopt} が見つかりません。`);
    const opening = submissionToOpening(found.id, found.data);
    if (!opening) throw new Error('形がおかしいので採用できません。');
    const check = checkMyOpening(opening, { newGame });
    if (!check.ok) throw new Error(`確かめに通りません: ${check.summary}\n${check.problems.map((problem) => `  ${problem.text}`).join('\n')}`);
    const { COMMUNITY_OPENINGS } = await import('../../src/data/community-openings.mjs');
    const list = COMMUNITY_OPENINGS.filter((entry) => entry.id !== communityIdOf(found.id));
    list.push({ ...opening, anon: anonFingerprint(found.data.anon ?? '') });
    writeFileSync(COMMUNITY_FILE, communityFileText(list));
    console.log(`${opening.label}（${opening.id}）をみんなの定跡に足しました。npm testのあとコミットしてください。`);
    return;
  }
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n'));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
