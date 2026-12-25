// 画面の大きさによる配置の決め方(docs/design/stable-board-layout-design.mdの11章)。
import { describe, expect, it } from 'vitest';
import { fitBoardFrame, fitStackFrame, layoutPlan, PORTRAIT_STACK_RATIO } from '../../composables/useResponsiveLayout.ts';

describe('縦長の画面はいつも縦積み', () => {
  it('iPadの縦画面のChrome(820×1047)で解析を開いても、横並びにならない', () => {
    expect(layoutPlan(820, 1047, true).side).toBe(false);
    expect(layoutPlan(820, 1047, false).side).toBe(false);
  });

  it('ほかの縦長のタブレット・スマホも縦積み', () => {
    for (const [w, h] of [[744, 1000], [810, 960], [768, 954], [1024, 1250], [820, 1180], [390, 844], [360, 640]]) {
      expect(h / w).toBeGreaterThanOrEqual(PORTRAIT_STACK_RATIO);
      expect(layoutPlan(w, h, true).side).toBe(false);
    }
  });

  it('横画面とほぼ正方形の画面は、今までどおり盤の大きい方を選ぶ', () => {
    expect(layoutPlan(1366, 768, true).side).toBe(true);
    expect(layoutPlan(1180, 820, false).side).toBe(true);
    expect(layoutPlan(844, 390, false).side).toBe(true);
  });

  it('タブレットの縦積みで解析を開くと、グラフの分だけ盤を小さく見積もる', () => {
    const wide = layoutPlan(820, 1180, true).stackBoard.scale;
    const without = layoutPlan(820, 1180, false).stackBoard.scale;
    expect(wide).toBeLessThan(without);
  });
});

// 背の低いスマホ縦では、駒台を左右に置くほうが盤も持ち駒も大きい(docs/design/stable-board-layout-design.mdの12章)。
describe('スマホ縦の駒台の置き方', () => {
  const frame = (w, h) => layoutPlan(w, h, false).stackBoard;
  it('背の低いスマホ縦では、いちばん大きく置ける枠を選ぶ', () => {
    expect(['compact', 'slim']).toContain(frame(360, 560).name);
    expect(frame(390, 664).scale).toBeGreaterThanOrEqual(0.97 * fitBoardFrame(['compact'], 378, 664 - 13 * 17.9 - 1).scale);
  });
  it('背の高いスマホ縦は、今までどおり駒台が盤の上下', () => {
    expect(frame(390, 844).name).toBe('portrait');
    expect(frame(412, 915).name).toBe('portrait');
  });
  it('タブレット縦は、今までどおり駒台が盤の左右', () => {
    expect(frame(820, 1180).name).toBe('compact');
    expect(frame(768, 954).name).toBe('compact');
  });
});

// 盤の上下に行を置かない枠(docs/design/stable-board-layout-design.mdの13章)。
describe('いちばん小さいスマホの大会の対局', () => {
  const board = ({ scale }) => 878 * scale;
  it('名札と時計を駒台の列に入れる枠で、盤が235px以上になる', () => {
    const fit = fitStackFrame(360, 560, 348, 266);
    expect(fit.name).toBe('slim');
    expect(board(fit)).toBeGreaterThan(235);
    expect(board(fit)).toBeGreaterThan(board(fitBoardFrame(['compact', 'standard'], 348, 266)) * 1.04);
  });
  it('差がわずかなら、名前が長く読める今までの枠を使う', () => {
    expect(fitStackFrame(390, 664, 378, 347).name).not.toBe('slim');
    expect(fitStackFrame(320, 568, 308, 273).name).toBe('compact');
  });
  it('高さが足りず盤がほぼ同じ大きさになるときは、持ち駒の大きい枠を使う(ペア将棋の札は背が高い)', () => {
    expect(fitStackFrame(360, 560, 348, 227).name).toBe('slim');
  });
  it('タブレットと横向きでは使わない', () => {
    for (const [w, h] of [[820, 1180], [600, 800], [844, 390], [640, 600]]) expect(fitStackFrame(w, h, 348, 266).name).not.toBe('slim');
  });
});
