// 書き直した台本を、gitに入っている前の版と比べて、変えてはいけない所が変わっていないかを確かめる(docs/guide/novel-rewrite-agent.md)。
//   npm run novel:rewrite-check                    … 前のコミットから変えた台本を全部
//   npm run novel:rewrite-check -- --base <コミット>  … 比べる相手を変える
//   npm run novel:rewrite-check -- --list <ファイル>  … コードの中の台詞(日本語の文字列)を、行の番号と一緒に出す
// コードの中の台詞は、指示書の7章に名前のあるファイルだけを扱い、台詞のほかが変わっていないことも確かめる。
// 直すことが1つでもあれば、終わりのコードを1にする。

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { rewriteProblems } from '../../src/core/story/novel-rewrite.mjs';
import { lineProblems, readLines } from '../lib/line-skeleton.mjs';

const root = join(import.meta.dirname, '../..');
const listed = process.argv.indexOf('--list');
if (listed > 0) {
  const name = process.argv[listed + 1];
  for (const { line, text } of readLines(name, readFileSync(join(root, name), 'utf8')).lines) console.log(`${line}: ${text}`);
  process.exit(0);
}
const at = process.argv.indexOf('--base');
const base = at > 0 ? process.argv[at + 1] : 'HEAD';
const git = (...args) => execFileSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const names = (text) => text.split('\n').map((name) => name.trim()).filter(Boolean);

const changed = names(git('diff', '--name-only', '--no-renames', base));
const added = names(git('ls-files', '--others', '--exclude-standard'));
/** 指示書。7章に、台詞を書き直してよいコードのファイルが並んでいる。 */
const GUIDE = 'docs/guide/novel-rewrite-agent.md';
const codeFiles = new Set([...readFileSync(join(root, GUIDE), 'utf8').matchAll(/^- \[.\] `(src\/[^`]+\.(?:mjs|ts|vue))`/gm)].map((match) => match[1]));
/** 変えない台詞。中継の視聴者のコメントと、使う人が決めた善彦の解説(設計文書にそのまま書いてある)。freeは、組34で書き直すコメントの束。 */
const KEEP = {
  'src/core/relay/relay-commentary.mjs': { owners: ['VIEWER', 'NEWBIE', 'UNDER'], free: ['VIEWER.godMove', 'VIEWER.magicMove'], text: readFileSync(join(root, 'docs/design/tournament-relay-design.md'), 'utf8') },
};
const isScene = (name) => name.startsWith('src/story/scenes/') && name.endsWith('.md');
let bad = 0;
const report = (name, problems) => {
  if (problems.length) bad += 1;
  console.log(`${problems.length ? '×' : '○'} ${name}`);
  for (const problem of problems) console.log(`    ${problem}`);
};
for (const name of changed.filter(isScene)) {
  if (!existsSync(join(root, name))) report(name, ['台本を消しません。もとに戻します。']);
  else report(name, rewriteProblems(git('show', `${base}:${name}`), readFileSync(join(root, name), 'utf8')));
}
for (const name of added.filter(isScene)) report(name, ['新しい台本のファイルは作りません。']);
const code = changed.filter((name) => codeFiles.has(name));
for (const name of code) {
  if (!existsSync(join(root, name))) report(name, ['ファイルを消しません。もとに戻します。']);
  else report(name, lineProblems(name, git('show', `${base}:${name}`), readFileSync(join(root, name), 'utf8'), KEEP[name]));
}
const others = [...changed, ...added].filter((name) => !isScene(name) && !codeFiles.has(name) && name !== GUIDE);
if (others.length) console.log(`\n書き直しの対象のほかに変わっているファイル(書き直しで触ったなら、もとに戻す): ${others.join('、')}`);
console.log(`\n書き直しの検査: 変えた台本${changed.filter(isScene).length}本・コード${code.length}ファイル、直すところがあるファイル${bad}件。`);
process.exitCode = bad ? 1 : 0;
