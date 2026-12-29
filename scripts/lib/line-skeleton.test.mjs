import { describe, expect, it } from 'vitest';
import { lineProblems, readLines } from './line-skeleton.mjs';

const CODE = `import { a } from './a.mjs';
const VIEWER = { start: ['きたー！'] };
export const LINES = { '鍵': ['よし、いこう！', '{name}、次だよ。'], who: '羽音' };
export function talk(n) {
  if (n === '王手') return 'こわいね。';
  return \`\${n}連勝だね！ あと\${3 - n}勝だよ。\`;
}
`;
const problems = (from, to, keep) => {
  expect(CODE).toContain(from);
  return lineProblems('x.mjs', CODE, CODE.replace(from, to), keep).join();
};

describe('コードの中の台詞の書き直しの検査(docs/guide/novel-rewrite-agent.md)', () => {
  it('台詞だけを取り出す。鍵と、比べる言葉は入れない', () => {
    expect(readLines('x.mjs', CODE).lines.map((line) => line.text)).toEqual(['きたー！', 'よし、いこう！', '{name}、次だよ。', '羽音', 'こわいね。', '${n}連勝だね！ あと${3 - n}勝だよ。']);
  });
  it('台詞の言い方と、差し込みの順番は変えてよい', () => {
    expect(problems('よし、いこう！', 'さあ、行くよ！')).toBe('');
    expect(problems('export const LINES', '/** 台詞の表。 */\nexport const LINES')).toBe('');
    expect(problems('${n}連勝だね！ あと${3 - n}勝だよ。', 'あと${3 - n}勝。${n}連勝中！')).toBe('');
  });
  it('台詞のほか・差し込み・名前・長さを変えると知らせる', () => {
    expect(problems('3 - n', '4 - n')).toContain('差し込み');
    expect(problems("n === '王手'", "n === '詰み'")).toContain('台詞のほか');
    expect(problems("'鍵'", "'かぎ'")).toContain('台詞のほか');
    expect(problems("'よし、いこう！', ", '')).toContain('台詞のほか');
    expect(problems('{name}、次だよ。', '次だよ。')).toContain('{name}');
    expect(problems("who: '羽音'", "who: '百花'")).toContain('名前');
    expect(problems('こわいね。', 'こわいね。でもだいじょうぶ、いっしょに考えよう。')).toContain('長すぎ');
    expect(problems("'こわいね。'", "'こわいね。")).toContain('書き方');
    expect(problems('きたー！', '来たね！', { owners: ['VIEWER'] })).toContain('変えない決まり');
    // 変えない表の中でも、名前を挙げた束だけは変えてよい。
    expect(problems('きたー！', '来たね！', { owners: ['VIEWER'], free: ['VIEWER.start'] })).toBe('');
    expect(problems('きたー！', '来たね！', { owners: ['VIEWER'], free: ['VIEWER.end'] })).toContain('変えない決まり');
    expect(problems('よし、いこう！', 'さあ、行くよ！', { text: '例: よし、いこう！' })).toContain('変えない決まり');
  });
  it('Vueは、ひな形の文と式の中の台詞を読む', () => {
    const vue = '<script setup lang="ts">\nconst t = "やあ。";\n</script>\n<template><p :title="on ? \'はい。\' : x" v-for="(a, i) in list">こんにちは。{{ a.name }}</p></template>\n';
    expect(readLines('x.vue', vue).lines.map((line) => line.text)).toEqual(['はい。', 'こんにちは。', 'やあ。']);
    expect(lineProblems('x.vue', vue, vue.replace('こんにちは。', 'やあやあ。'))).toEqual([]);
    expect(lineProblems('x.vue', vue, vue.replace('a.name', 'a.id')).join()).toContain('台詞のほか');
    expect(lineProblems('x.vue', vue, vue.replace('in list', 'in rows')).join()).toContain('台詞のほか');
    expect(lineProblems('x.vue', vue, vue.replace('on ?', 'off ?')).join()).toContain('台詞のほか');
  });
});
