// 囲いで凌ぐ(docs/design/nyumon-mode-design.mdの23章)の攻め手を、画面を止めないよう別の糸(Worker)で考える。
import { chooseSiegeMove } from "./castle-siege-ai.mjs";

self.onmessage = (event) => {
  const { id, sfen } = event.data ?? {};
  try {
    self.postMessage({ id, result: chooseSiegeMove(sfen) });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) });
  }
};
