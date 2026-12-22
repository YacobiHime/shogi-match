import { describe, expect, it } from 'vitest';
import { createScreenStack } from './screen-stack.mjs';

/** 開いている画面の名前の集まりで、開閉を真似る。 */
function setup({ home = true, open = [] } = {}) {
  const opened = new Set(open);
  const state = { home };
  const screen = (id, on, back = () => opened.delete(id)) => ({ id, ...(on ? { on } : {}), open: () => opened.has(id), back });
  const stack = createScreenStack([
    screen('talk', 'match'), screen('name'), screen('tournament'), screen('tab', 'home'), screen('settings', 'match'),
  ], { home: () => state.home });
  return { stack, opened, state };
}

describe('画面の一覧(docs/design/tournament-parts-design.mdの4章)', () => {
  it('手前の画面から1段ずつ閉じる', () => {
    const { stack, opened } = setup({ open: ['tab', 'tournament', 'name'] });
    expect(stack.top()?.id).toBe('name');
    stack.back();
    expect([...opened]).toEqual(['tab', 'tournament']);
    stack.back();
    stack.back();
    expect(opened.size).toBe(0);
    expect(() => stack.back()).not.toThrow();
  });

  it('ホームでは、開いている画面があるときだけ戻れる(なければ元のページへ戻る)', () => {
    expect(setup().stack.canGoBack()).toBe(false);
    expect(setup({ open: ['tab'] }).stack.canGoBack()).toBe(true);
    expect(setup({ open: ['tournament'] }).stack.canGoBack()).toBe(true);
  });

  it('対局画面では、何も開いていなくても戻る操作を受け止める(対局から離れると保存が消えるため)', () => {
    const { stack } = setup({ home: false });
    expect(stack.top()).toBeNull();
    expect(stack.canGoBack()).toBe(true);
  });

  it('対局画面の札はホームでは数えず、ホームのタブは対局画面では数えない', () => {
    const { stack, state, opened } = setup({ open: ['talk', 'settings', 'tab'] });
    expect(stack.top()?.id).toBe('tab');
    state.home = false;
    expect(stack.top()?.id).toBe('talk');
    stack.back();
    expect(stack.top()?.id).toBe('settings');
    expect(opened.has('tab')).toBe(true);
  });

  it('back()が閉じないと決めた画面(中の画面を1段戻しただけ)は、開いたまま残る', () => {
    let inner = 1;
    const stack = createScreenStack([{ id: 'sheet', open: () => inner >= 0, back: () => { inner -= 1; } }], { home: () => true });
    stack.back();
    expect(stack.canGoBack()).toBe(true);
    stack.back();
    expect(stack.canGoBack()).toBe(false);
  });
});
