import { defineCustomElement } from "vue";
import ShogiMatchBoard from "./screens/parts/ShogiMatchBoard.vue";
import ShogiMatchGame from "./screens/match/ShogiMatchGame.vue";
import {
  buildGameUrl,
  openShogiMatch,
  parseMatchResultMessage,
  registerTyranoShogiMatch,
} from "./embed/novel-bridge";

export { ShogiMatchBoard, ShogiMatchGame };
export {
  buildGameUrl,
  openShogiMatch,
  parseMatchResultMessage,
  registerTyranoShogiMatch,
};
export * from "./core/embed/difficulty.mjs";
export * from "./core/embed/board.js";
export * from "./core/embed/board-theme.mjs";
export * from "./core/embed/enemies.mjs";
export * from "./core/embed/enemy-opening-books.mjs";
export * from "./core/ai/engine-loader.mjs";
export * from "./core/ai/engine.js";
export * from "./core/rules/entering-king.mjs";
export * from "./core/embed/formation-callouts.mjs";
export * from "./core/embed/formations.mjs";
export * from "./core/opening/hiragana-suisho-formations.mjs";
export * from "./core/embed/items.mjs";
export * from "./core/rules/legal-moves.mjs";
export * from "./core/embed/level-unlocks.mjs";
export * from "./core/coach/match-assists.mjs";
export * from "./core/embed/match-setup.mjs";
export * from "./core/ai/move-selection.mjs";
export * from "./core/embed/nnue.mjs";
export * from "./core/rules/repetition.mjs";
export * from "./core/embed/selection-highlights.mjs";
export * from "./core/embed/shogihome-board-adapter.mjs";

// BoardViewのscoped CSSを利用ページ側の同梱CSSから適用するため、
// light DOMで描画する。これによりネストしたShogiHomeコンポーネントにも
// 抽出済みスタイルが届く。
export const ShogiMatchBoardElement = defineCustomElement(
  ShogiMatchBoard,
  { shadowRoot: false },
);
export const ShogiMatchGameElement = defineCustomElement(
  ShogiMatchGame,
  { shadowRoot: false },
);

if (typeof customElements !== "undefined" && !customElements.get("shogi-match-board")) {
  customElements.define("shogi-match-board", ShogiMatchBoardElement);
}
if (typeof customElements !== "undefined" && !customElements.get("shogi-match-game")) {
  customElements.define("shogi-match-game", ShogiMatchGameElement);
}
