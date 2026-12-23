import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RESET_GROUPS } from '../save/data-reset.mjs';
import { SHIKISHI_KEY } from './shikishi.mjs';
import { QUIZ_KEY } from './relay-fun.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const viewer = read('screens/relay/RelayViewer.vue');
const hall = read('composables/match/useRelayHall.ts');
const book = read('screens/relay/ShikishiBook.vue');

describe('大盤解説会と中継の画面のつなぎ', () => {
  it('会の問いは、解説者が選んだ次の一手だけ。問いの出し方と★の数え方は変えない', () => {
    expect(viewer).toContain('spot: spots.value.some((item) => item.ply === ply && item.kind === "move")');
    expect(viewer).toMatch(/settleQuiz\(\{ \.\.\.current, stars, result: hit \? "hit" : "miss"[\s\S]{0,240}if \(settleHall\(answer\?\.move \?\? ""\)\) return;/);
    expect(hall).not.toContain('scoreQuiz');
  });

  it('お客さんの答えは、自分が答えたあとに決まる', () => {
    const open = hall.slice(hall.indexOf('function open('), hall.indexOf('function answer('));
    expect(open).not.toContain('hallAnswers');
    expect(open).toContain('answers: []');
    expect(hall.slice(hall.indexOf('function answer('), hall.indexOf('function takeGift('))).toContain('hallAnswers(');
  });

  it('色紙は、抽選を開く前に色紙帳へ入れる(途中で離れても失わない)。札が閉じたら、まだ見せていない色紙を見せる', () => {
    const settle = hall.slice(hall.indexOf('function settle('), hall.indexOf('function reveal('));
    expect(settle.indexOf('takeGift(')).toBeGreaterThan(0);
    expect(settle.indexOf('takeGift(')).toBeLessThan(settle.indexOf('after(DRAW_MS'));
    expect(hall).toMatch(/function leave\(\) \{[\s\S]*showGift\(false\);\s*\}/);
    expect(viewer).toContain('watch(quiz, (value) => { if (!value) leaveHall(); });');
  });

  it('帯は当てものの札の中だけに出し、盤の上には出さない。戻る操作は色紙帳・色紙から閉じる', () => {
    const panel = viewer.slice(viewer.indexOf('data-relay-quiz-panel'), viewer.indexOf('data-relay-highlight>'));
    expect(panel).toContain('<HallBand v-if="hallRound"');
    const back = viewer.slice(viewer.indexOf('function goBack()'), viewer.indexOf('defineExpose({ goBack })'));
    expect(back.indexOf('shikishiBookOpen')).toBeLessThan(back.indexOf('hallGift'));
    expect(back.indexOf('hallGift')).toBeLessThan(back.indexOf('flowSheetOpen'));
  });

  it('色紙帳は、集めた数だけを出す(全部の数・足りない数を出さない)', () => {
    const template = book.slice(0, book.indexOf('<script'));
    expect(template).not.toMatch(/\{\{ total \}\}\s*\//);
    expect(template).not.toMatch(/あと|未|コンプリート|？？？/);
  });

  it('大会を最初からにしても色紙は残り、コレクションを消すと消える', () => {
    const keysOf = (id) => RESET_GROUPS.find((group) => group.id === id)?.keys ?? [];
    expect(keysOf('collection')).toContain(SHIKISHI_KEY);
    expect(RESET_GROUPS.filter((group) => group.keys.includes(SHIKISHI_KEY))).toHaveLength(1);
    expect(keysOf('collection')).not.toContain(QUIZ_KEY);
  });
});
