import { describe, expect, it } from 'vitest';
import { rewriteProblems } from './novel-rewrite.mjs';

const files = import.meta.glob('../../story/scenes/**/*.md', { query: '?raw', import: 'default', eager: true });

// 台本の文章は書き直されるので、ここでは決まった見本で確かめる。
const TALK = `# 盤の前で
id: disciple-sample
bg: room
voices: {disciple}
vars: disciple
summary: 弟子が悩んでいる。

{disciple}: 先生。向いていないのかもしれません。
- 出かけよう {outing}
  {disciple}: いいんですか。
- 並べよう {together}
  {disciple}: はい。
: {disciple}は駒をつまんだ。
`;
const NIGHT = `# 番勝負のあと
id: pro-beat-sample
bg: venue
cast: hanane
vars: title result record
summary: {title}戦に勝った日。

: {result}
: {record}
羽音: 強くなったね。
`;

describe('台本の書き直しの検査(docs/guide/novel-rewrite-agent.md)', () => {
  it('いまの台本は、変えていなければ、直すことは弟子の一人称だけ', () => {
    for (const [path, text] of Object.entries(files)) {
      expect(rewriteProblems(String(text), String(text)).filter((problem) => !problem.includes('3人の弟子')), path).toEqual([]);
    }
  });
  it('台詞・地の文・題名・背景・あらすじ・演出・行の数は変えてよい', () => {
    const after = NIGHT.replace(/^# .*/, '# 帰りの電車').replace('bg: venue', 'bg: street').replace(/summary: .*/, 'summary: 羽音と帰る。')
      .replace('羽音: 強くなったね。', ': 改札の前で、羽音が立ち止まった。 [間:400]\n羽音(smile): 切符、買いすぎた。いる？\n羽音: 遠回りの分。');
    expect(rewriteProblems(NIGHT, after)).toEqual([]);
  });
  it('出る人・選択肢の答え・差し込みを変えると知らせる', () => {
    const problems = (before, from, to) => {
      expect(before).toContain(from);
      return rewriteProblems(before, before.replace(from, to)).join();
    };
    expect(problems(TALK, 'voices: {disciple}', 'voices: {disciple} 先生')).toContain('「voices」');
    expect(problems(TALK, '{outing}', '{walk}')).toContain('選択肢');
    expect(problems(TALK, '先生。向いて', '先生。僕は向いて')).toContain('3人の弟子');
    expect(problems(NIGHT, ': {result}\n', '')).toContain('{result}');
    expect(problems(NIGHT, ': {record}', ': 夜。{record}')).toContain('行ごと');
    expect(problems(NIGHT, '強くなったね', '7局とも強かった')).toContain('番勝負の長さ');
  });
});
