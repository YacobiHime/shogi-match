// 画面の一覧(docs/design/tournament-parts-design.mdの4章)。上に重なる順に並べ、戻る操作とブラウザの戻るの両方がこの1つの並びを読む。

/**
 * 重ねて開く画面。onは、その画面がどこの上に開くか(homeはホームだけ、matchは対局画面だけ。省くとどちらの上にも)。
 * @typedef {{ id: string, on?: 'home' | 'match', open: () => boolean, back: () => void }} StackedScreen
 */

/**
 * @param {readonly StackedScreen[]} screens 手前に出る順
 * @param {{ home: () => boolean }} options homeは、ホームを出しているか
 */
export function createScreenStack(screens, { home }) {
  /** いちばん手前に開いている画面(なければnull)。 */
  const top = () => {
    const under = home() ? 'home' : 'match';
    return screens.find(({ on, open }) => (!on || on === under) && open()) ?? null;
  };
  return {
    top,
    /** 手前の画面を1段閉じる。 */
    back: () => { top()?.back(); },
    /** 1段戻れるか。対局画面では、何も開いていなくても対局から離れないので、いつも戻れることにする(戻るを受け止める)。 */
    canGoBack: () => !home() || top() !== null,
  };
}
