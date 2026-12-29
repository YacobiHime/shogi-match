// ソースから、台詞になりうる日本語の文字列と、それを除いた骨組みを取り出す(docs/guide/novel-rewrite-agent.md)。
// 台詞の書き直しで、文字列のほかが変わっていないことを確かめるために使う。開発の道具で、ゲームには入れない。

import ts from 'typescript';
import { parse as parseSfc } from '@vue/compiler-sfc';

const JAPANESE = /[぀-ヿ㐀-鿿]/;
const COMPARE = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.InKeyword]);
/** 文字列を探す・比べる関数。引数を変えると動きが変わる。 */
const SEARCH = new Set(['includes', 'startsWith', 'endsWith', 'indexOf', 'split', 'replace', 'replaceAll', 'has', 'get', 'join', 'match']);

/** 変えると動きが変わる場所の文字列か(鍵・比べる相手・読み込み先・型)。 */
function isFixed(node) {
  const parent = node.parent;
  if (!parent) return false;
  if ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent) || ts.isMethodDeclaration(parent)) && parent.name === node) return true;
  if (ts.isBinaryExpression(parent) && COMPARE.has(parent.operatorToken.kind)) return true;
  if (ts.isElementAccessExpression(parent) || ts.isCaseClause(parent) || ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isLiteralTypeNode(parent)) return true;
  return ts.isCallExpression(parent) && ts.isPropertyAccessExpression(parent.expression) && SEARCH.has(parent.expression.name.text);
}

/** JavaScript・TypeScriptの骨組みと文字列。 */
function readScript(code, lineOffset, out) {
  const file = ts.createSourceFile('x.ts', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  if (file.parseDiagnostics.length) {
    const first = file.parseDiagnostics[0];
    out.errors.push(`${lineOffset + file.getLineAndCharacterOfPosition(first.start ?? 0).line + 1}行目: 書き方がまちがっています(${ts.flattenDiagnosticMessageText(first.messageText, ' ')})。`);
  }
  /** いちばん外側の宣言の名前(触らない表を見分けるため)。 */
  let owner = '';
  /** その宣言の中の、いちばん外側の鍵の名前(表の中の束を見分けるため)。 */
  let key = '';
  const line = (node) => lineOffset + file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  const visit = (node) => {
    // 説明のコメントは、動きに関わらないので比べない。
    if (ts.isJSDoc(node)) return;
    if (!key && ts.isPropertyAssignment(node)) {
      key = node.name.getText(file);
      for (const child of node.getChildren(file)) visit(child);
      key = '';
      return;
    }
    if (ts.isStringLiteralLike(node) && JAPANESE.test(node.text) && !isFixed(node)) {
      out.skeleton.push('<台詞>');
      out.lines.push({ line: line(node), text: node.text, owner, key });
      return;
    }
    if (ts.isTemplateExpression(node)) {
      const text = node.head.text + node.templateSpans.map((span) => `\${${span.expression.getText(file)}}${span.literal.text}`).join('');
      if (JAPANESE.test(text)) {
        // 差し込みの順番は、語順を変えると入れ替わる。中身は台詞の側で比べる。
        out.skeleton.push('<台詞>');
        out.lines.push({ line: line(node), text, owner, key, inserts: node.templateSpans.map((span) => span.expression.getText(file)).sort() });
        return;
      }
    }
    if (node.getChildCount(file) === 0) { const text = node.getText(file); if (text) out.skeleton.push(text); return; }
    for (const child of node.getChildren(file)) visit(child);
  };
  for (const statement of file.statements) {
    const named = /** @type {any} */ (statement);
    owner = named.name?.text ?? named.declarationList?.declarations[0]?.name.text ?? '';
    visit(statement);
  }
}

/** Vueのひな形の骨組みと文字列。 */
function readTemplate(root, out) {
  const expression = (exp) => {
    if (!exp) return;
    if (exp.type === 4 && exp.isStatic) { out.skeleton.push(exp.content); return; }
    if (typeof exp.content === 'string') readScript(`(${exp.content}\n)`.replace(/^\((.*) (?:in|of) /s, '($1, '), exp.loc.start.line - 1, { ...out, errors: [] });
  };
  const visit = (node) => {
    if (node.type === 1) {
      out.skeleton.push(`<${node.tag}`);
      for (const prop of node.props) {
        out.skeleton.push(prop.type === 6 ? prop.name : prop.rawName ?? prop.name);
        if (prop.type === 6) {
          const value = prop.value?.content ?? '';
          if (JAPANESE.test(value)) { out.skeleton.push('<台詞>'); out.lines.push({ line: prop.loc.start.line, text: value }); } else out.skeleton.push(value);
        } else { expression(prop.arg); expression(prop.exp); }
      }
      out.skeleton.push('>');
    } else if (node.type === 2) {
      const text = node.content.trim();
      if (JAPANESE.test(text)) { out.skeleton.push('<台詞>'); out.lines.push({ line: node.loc.start.line, text }); } else if (text) out.skeleton.push(text);
      return;
    } else if (node.type === 5) { expression(node.content); return; } else if (node.type === 3) return;
    for (const child of node.children ?? []) visit(child);
  };
  visit(root);
}

/**
 * ファイルの骨組み(台詞を抜いた並び)と、台詞の一覧。
 * @param {string} name
 * @param {string} source
 */
export function readLines(name, source) {
  const text = String(source).replace(/\r\n?/g, '\n');
  /** @type {{ skeleton: string[], lines: { line: number, text: string, owner?: string, key?: string, inserts?: string[] }[], errors: string[] }} */
  const out = { skeleton: [], lines: [], errors: [] };
  if (!name.endsWith('.vue')) { readScript(text, 0, out); return out; }
  const { descriptor, errors } = parseSfc(text, { filename: name });
  for (const error of errors) out.errors.push(`書き方がまちがっています(${error.message})。`);
  if (descriptor.template?.ast) readTemplate(descriptor.template.ast, out);
  for (const block of [descriptor.script, descriptor.scriptSetup]) if (block) readScript(block.content, block.loc.start.line - 1, out);
  for (const style of descriptor.styles) out.skeleton.push(style.content);
  return out;
}

/** 名前だけの文字列。だれが話すかを決めるので変えない。 */
const NAME = /^(天鷺)?(羽音|善彦)$|^(桜乃)?百花$|^(やこび姫|師匠|兄弟子|同期|弟子|解説|聞き手|視聴者|司会|控室)$/;
/** 差し込み(`{name}`など)の種類。 */
const braces = (text) => [...new Set([...text.replace(/\$\{[^}]*\}/g, '').matchAll(/\{[^{}\s]+\}/g)].map((match) => match[0]))].sort().join(' ');
const size = (text) => Array.from(text.replace(/\$\{[^}]*\}/g, '')).length;
/** もとの長さから、伸ばしてよい上限(吹き出しや1行の札から溢れないように)。 */
export const lineLimit = (text) => Math.max(size(text) + 4, Math.ceil(size(text) * 1.3));

/**
 * コードの中の台詞を書き直した前と後を比べ、直すことを文で返す(空なら合格)。
 * @param {string} name
 * @param {string} before
 * @param {string} after
 * @param {{ owners?: string[], text?: string, free?: string[] }} keep 変えない表の名前と、変えない台詞が書いてある文書。freeは、変えない表の中でも書き直してよい束(「表の名前.鍵」)
 * @returns {string[]}
 */
export function lineProblems(name, before, after, keep = {}) {
  const [old, now] = [readLines(name, before), readLines(name, after)];
  if (now.errors.length) return now.errors;
  const at = old.skeleton.findIndex((token, i) => token !== now.skeleton[i]);
  if (at >= 0 || old.skeleton.length !== now.skeleton.length) {
    const index = at >= 0 ? at : old.skeleton.length;
    const near = (/** @type {string[]} */ list) => list.slice(Math.max(0, index - 6), index + 4).join(' ').slice(0, 160);
    const count = now.skeleton.slice(0, index).filter((token) => token === '<台詞>').length;
    return [`${now.lines[Math.max(0, count - 1)]?.line ?? 1}行目の近く: 台詞のほか(式・記号・行の数・鍵)が変わっています。もとは「${near(old.skeleton)}」、いまは「${near(now.skeleton)}」。`];
  }
  const out = [];
  old.lines.forEach((was, i) => {
    const is = now.lines[i];
    if (was.text === is.text) return;
    const say = (/** @type {string} */ message) => out.push(`${is.line}行目「${is.text.slice(0, 24)}」: ${message}`);
    if (NAME.test(was.text.trim())) say(`人の名前だけの所は変えません。もとは「${was.text}」。`);
    const free = keep.free?.includes(`${was.owner}.${was.key}`);
    if (!free && (keep.owners?.includes(was.owner ?? '') || (size(was.text) > 5 && keep.text?.includes(was.text)))) say(`ここは変えない決まりの言葉です。もとは「${was.text}」。`);
    if ((was.inserts ?? []).join() !== (is.inserts ?? []).join()) say(`\${…}の差し込みが変わっています。もとは「${was.text}」。`);
    if (braces(was.text) !== braces(is.text)) say(`差し込みが変わっています。もとは「${braces(was.text) || 'なし'}」。`);
    if (!is.text.trim()) say('台詞が空です。');
    if (size(is.text) > lineLimit(was.text)) say(`長すぎます(${size(is.text)}字)。${lineLimit(was.text)}字までにします。`);
  });
  return out;
}
