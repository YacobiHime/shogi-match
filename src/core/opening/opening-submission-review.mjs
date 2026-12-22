// 送られた自作の定跡を読む側の処理(docs/design/custom-opening-design.mdの10章)。画面からは読まない。
// scripts/ops/opening-submissions.mjs(手で動かす道具と、毎日のGitHub Actions)が使う。
// 送られた中身は誰が書いたか分からない文字なので、IssueではMarkdownとして働かないようにして載せる。

import { makerMoveLabel, normalizeMyOpening } from './my-openings.mjs';
import { anonFingerprint, PEN_NAME_MAX } from './opening-submit.mjs';

/** Issueに付けるラベル。 */
export const SUBMISSION_LABEL = 'opening-submission';

/** 文書のidから、みんなの定跡のid(cm-)。Firestoreの自動のidは英数字20字。 */
export function communityIdOf(docId) {
  const tail = String(docId).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  return tail.length >= 3 ? `cm-${tail}` : '';
}

/**
 * 送られた1件を、自作の定跡の形(my-openings.mjsのnormalizeMyOpening)に戻す。だめならnull。
 * @param {string} docId
 * @param {any} data 文書の中身(RESTの値をJSの値に戻したもの)
 */
export function submissionToOpening(docId, data) {
  const opening = data?.opening;
  if (!opening || typeof opening !== 'object') return null;
  const id = communityIdOf(docId);
  const base = typeof opening.base === 'string' && opening.base.includes(':')
    ? { kind: opening.base.split(':')[0], id: opening.base.split(':').slice(1).join(':') }
    : null;
  return normalizeMyOpening({
    id,
    kind: opening.kind,
    label: opening.label,
    note: opening.note,
    blackMoves: Array.isArray(opening.moves) ? opening.moves : [],
    completionSquares: (Array.isArray(opening.squares) ? opening.squares : [])
      .map((entry) => String(entry).split(':'))
      .filter((pair) => pair.length === 2),
    rookStyle: opening.rookStyle,
    base,
    branches: Array.isArray(opening.branches) ? opening.branches : [],
    author: String(data.author ?? '').slice(0, PEN_NAME_MAX),
    createdAt: Date.parse(data.at) || 0,
    updatedAt: Date.parse(data.at) || 0,
  });
}

/**
 * 誰が書いたか分からない文字を、Issueの本文で働かない形にする。
 * Markdownの記号・HTML・メンション(@)・Issueの番号(#)を全角にし、改行を空白にする。
 */
export function inertText(text, max = 80) {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\\`*_{}[\]()<>#+!|~@:]/g, (char) => String.fromCharCode(char.charCodeAt(0) + 0xfee0))
    .slice(0, max);
}

/** 手順を「▲2六歩 ▲2五歩」の形で。 */
export function movesText(moves) {
  return moves.map((_, index) => makerMoveLabel(moves, index)).join(' ');
}

/**
 * 1件のIssue。題と本文とラベル。採用のコマンドを本文の終わりに書く。
 * @param {string} docId
 * @param {any} data
 * @returns {{ title: string, body: string, labels: string[] } | null}
 */
export function submissionIssue(docId, data) {
  const opening = submissionToOpening(docId, data);
  if (!opening) return null;
  const kind = opening.kind === 'castle' ? '囲い' : '戦法';
  const rook = { static: '居飛車', ranging: '振り飛車', both: 'どちらでも' }[opening.rookStyle] ?? 'どちらでも';
  const author = inertText(data.author, PEN_NAME_MAX) || '（ペンネームなし）';
  const lines = [
    `送られた自作の定跡です（文書 \`${docId.replace(/[^A-Za-z0-9]/g, '')}\`）。`,
    '',
    `- 名前: ${inertText(opening.label, 24)}`,
    `- 種類: ${kind}（${rook}）`,
    `- ペンネーム: ${author}`,
    `- 送った端末の指紋: ${anonFingerprint(data.anon ?? '')}`,
    `- 送った日: ${inertText(String(data.at ?? '').slice(0, 10), 10)}`,
    `- アプリの版: ${inertText(data.app, 40) || '—'}`,
    `- 発展させたもと: ${opening.base ? inertText(`${opening.base.kind} ${opening.base.id}`, 60) : 'なし（新しく作った）'}`,
    `- 確かめ: ${data.check?.ok ? '通った' : '通っていない'}（${inertText(data.check?.summary, 80)}）`,
    '',
    `手順（${opening.blackMoves.length}手）: ${movesText(opening.blackMoves)}`,
    '',
    opening.note ? `ひとこと: ${inertText(opening.note, 40)}` : 'ひとこと: なし',
    '',
    `完成形: ${opening.completionSquares.map(([square, piece]) => `${square}${piece}`).join(' ') || 'なし'}`,
    `分かれ: ${opening.branches.length}つ`,
    ...opening.branches.map((branch) => `- ${branch.after}手目のあと相手が${inertText(branch.reply, 6)}なら ${movesText([...opening.blackMoves.slice(0, branch.after), ...branch.moves]).split(' ').slice(branch.after).join(' ') || '（ここで終わり）'}${branch.edited ? '（手直しあり）' : ''}`),
    '',
    '採用するときは、手元で次を動かし、確かめてからコミットします。',
    '',
    '```sh',
    `node scripts/ops/opening-submissions.mjs --adopt ${docId.replace(/[^A-Za-z0-9]/g, '')}`,
    '```',
  ];
  return { title: `定跡の投稿: ${inertText(opening.label, 24)}`, body: lines.join('\n'), labels: [SUBMISSION_LABEL] };
}

/**
 * みんなの定跡のファイル(src/data/community-openings.mjs)の中身。
 * @param {any[]} list
 */
export function communityFileText(list) {
  const entries = list.map((entry) => `  ${JSON.stringify(entry)},`).join('\n');
  return [
    '// みんなの定跡(docs/design/custom-opening-design.mdの6-3・10章)。遊ぶ人が送った自作の定跡のうち、採用したもの。',
    '// scripts/ops/opening-submissions.mjs --adopt <文書のid> で1件ずつ足す。手で書き換えない(書き換えるなら同じ形を守る)。',
    '// 1件の形はsrc/core/opening/my-openings.mjsのnormalizeMyOpeningと同じ。idは`cm-`で始め、authorは作った人のペンネーム、',
    '// anonは送った端末の匿名の番号の短い指紋(採用の知らせに使う)。',
    '',
    '/** @type {readonly any[]} */',
    list.length ? `export const COMMUNITY_OPENINGS = Object.freeze([\n${entries}\n]);` : 'export const COMMUNITY_OPENINGS = Object.freeze([]);',
    '',
  ].join('\n');
}
