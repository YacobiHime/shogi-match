import { describe, expect, it } from 'vitest';
import { isStageScreen, stageScaleOf } from './disciple-stage.mjs';

describe('師匠の1年のPCの舞台(50-4)', () => {
  it('広い横長のPCの画面だけ舞台を使う', () => {
    expect(isStageScreen(1920, 1080)).toBe(true);
    expect(isStageScreen(1366, 768)).toBe(true);
    expect(isStageScreen(1280, 720)).toBe(true);
    expect(isStageScreen(390, 844)).toBe(false);
    expect(isStageScreen(820, 1180)).toBe(false);
    expect(isStageScreen(1180, 820)).toBe(false);
    expect(isStageScreen(844, 390)).toBe(false);
    expect(isStageScreen(1600, 1300)).toBe(false);
    expect(isStageScreen(0, 0)).toBe(false);
  });
  it('倍率は幅と高さの小さいほう', () => {
    expect(stageScaleOf(1920, 1080)).toBe(1.5);
    expect(stageScaleOf(1366, 768)).toBe(1.067);
    expect(stageScaleOf(2560, 1080)).toBe(1.5);
    expect(stageScaleOf(0, 0)).toBe(1);
  });
});
