// 囲いで凌ぐ(docs/design/nyumon-mode-design.mdの23章)の攻め手をWorkerで考える。1手に1秒弱かかるので、画面の糸で動かすと盤が止まる。
// Workerが使えない環境では、その場で考える。
import SiegeWorker from "../core/school/castle-siege-worker.mjs?worker&inline";
import { chooseSiegeMove } from "../core/school/castle-siege-ai.mjs";

type SiegeMove = { move: string; mate: boolean } | null;

export function createSiegeThinker() {
  let worker: Worker | null = null;
  let broken = false;
  let sequence = 0;
  const pending = new Map<number, { resolve: (value: SiegeMove) => void; reject: (error: unknown) => void }>();

  function ensure(): Worker | null {
    if (worker || broken) return worker;
    try {
      worker = new SiegeWorker();
      worker.onmessage = (event: MessageEvent) => {
        const { id, result, error } = event.data ?? {};
        const waiter = pending.get(id);
        if (!waiter) return;
        pending.delete(id);
        if (error) waiter.reject(new Error(error));
        else waiter.resolve(result);
      };
      worker.onerror = () => {
        broken = true;
        for (const waiter of pending.values()) waiter.reject(new Error("siege worker failed"));
        pending.clear();
        worker?.terminate();
        worker = null;
      };
    } catch {
      broken = true;
      worker = null;
    }
    return worker;
  }

  /** 攻め手の1手(Workerが使えなければ、その場で)。 */
  async function think(sfen: string): Promise<SiegeMove> {
    const target = ensure();
    if (!target) return chooseSiegeMove(sfen);
    const id = ++sequence;
    try {
      return await new Promise<SiegeMove>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        target.postMessage({ id, sfen });
      });
    } catch {
      return chooseSiegeMove(sfen);
    }
  }

  function dispose() {
    worker?.terminate();
    worker = null;
    pending.clear();
  }

  return { think, dispose };
}
