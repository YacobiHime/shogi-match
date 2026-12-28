// 書き直した台本を、gitに入っている前の版と比べて、変えてはいけない所が変わっていないかを確かめる(docs/guide/novel-rewrite-agent.md)。
//   npm run novel:rewrite-check                    … 前のコミットから変えた台本を全部
//   npm run novel:rewrite-check -- --base <コミット>  … 比べる相手を変える
// 直すことが1つでもあれば、終わりのコードを1にする。

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { rewriteProblems } from '../../src/core/story/novel-rewrite.mjs';

const root = join(import.meta.dirname, '../..');
const at = process.argv.indexOf('--base');
const base = at > 0 ? process.argv[at + 1] : 'HEAD';
const git = (...args) => execFileSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const names = (text) => text.split('\n').map((name) => name.trim()).filter(Boolean);

const changed = names(git('diff', '--name-only', '--no-renames', base));
const added = names(git('ls-files', '--others', '--exclude-standard'));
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
const others = [...changed, ...added].filter((name) => !isScene(name) && name !== 'docs/guide/novel-rewrite-agent.md');
if (others.length) console.log(`\n台本のほかに変わっているファイル(書き直しで触ったなら、もとに戻す): ${others.join('、')}`);
console.log(`\n書き直しの検査: 変えた台本${changed.filter(isScene).length}本、直すところがある台本${bad}本。`);
process.exitCode = bad ? 1 : 0;
