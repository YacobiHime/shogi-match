// 人間の指し手の予測(docs/design/cpu-human-model-design.mdの17章)の窓口。対局・ペア将棋・観戦で1つのWorkerを分け合う。
// ファイルが約15MBあるので、対局が始まるまで読み込まない。読み込み中・読めない端末ではnullを返し、呼ぶ側は今までの選び方で指す。
import PolicyWorker from "../../core/ai/human-policy-worker.mjs?worker&inline";
import { humanPolicyUrls } from "../../core/ai/human-policy-source.mjs";

export type HumanPolicyRequest = {
  initialSfen?: string; moves: readonly string[]; rating: number; opponentRating?: number; legalMoves: readonly string[];
};
export type HumanPrediction = { usi: string; probability: number };

/** 1手の予測を待つ上限。遅い端末では、待たずに今までの選び方で指す。 */
const PREDICT_TIMEOUT_MS = 2500;
const WATCH_TIMEOUT_MS = 10000;
/** 棋譜解析が、読み込みを待つ上限。 */
const LOAD_WAIT_MS = 20000;
/** 続けてこの回数だけ間に合わなければ、その端末では使わない。 */
const MAX_TIMEOUTS = 3;

type Client = { prepare: () => void; predict: (request: HumanPolicyRequest) => Promise<HumanPrediction[] | null>;
  /** 読み込み済みのときだけ予測する(観戦のために大きなファイルを読ませない。何局も同時に指すので、長めに待つ)。 */
  predictIfReady: (request: HumanPolicyRequest) => Promise<HumanPrediction[] | null>;
  /** 読み込みが終わるのを待ってから予測する(棋譜解析)。使えない端末ではnull。 */
  predictWhenReady: (request: HumanPolicyRequest) => Promise<HumanPrediction[] | null>;
};
const clients = new Map<string, Client>();

function createClient(urls: { wasm: string; weights: string }): Client {
  let worker: Worker | null = null;
  let state: "idle" | "loading" | "ready" | "broken" = "idle";
  let loading: Promise<unknown> = Promise.resolve();
  let sequence = 0;
  let timeouts = 0;
  const pending = new Map<number, (value: any) => void>();

  function stop() {
    state = "broken";
    for (const settle of pending.values()) settle(null);
    pending.clear();
    worker?.terminate();
    worker = null;
  }

  function ask(message: Record<string, unknown>): Promise<any> {
    const target = worker;
    if (!target) return Promise.resolve(null);
    const id = ++sequence;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      target.postMessage({ id, ...message });
    });
  }

  function prepare() {
    // データを節約する設定の端末では、大きなファイルを読まない。
    if (state !== "idle" || (navigator as any).connection?.saveData) return;
    state = "loading";
    try {
      worker = new PolicyWorker();
      worker.onmessage = (event: MessageEvent) => {
        const { id, result, error } = event.data ?? {};
        const settle = pending.get(id);
        pending.delete(id);
        settle?.(error ? null : result);
      };
      worker.onerror = stop;
      loading = ask({ load: urls }).then((loaded) => {
        if (loaded) state = "ready";
        else stop();
      });
    } catch {
      stop();
    }
  }

  async function request({ moves, legalMoves, ...rest }: HumanPolicyRequest, limitMs: number) {
    if (state !== "ready") return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), limitMs); });
    const result = await Promise.race([ask({ request: { ...rest, moves: [...moves], legalMoves: [...legalMoves] } }), late]);
    clearTimeout(timer);
    timeouts = result ? 0 : timeouts + 1;
    if (timeouts >= MAX_TIMEOUTS) stop();
    return result as HumanPrediction[] | null;
  }

  return {
    prepare,
    predict: (input) => { prepare(); return request(input, PREDICT_TIMEOUT_MS); },
    predictIfReady: (input) => request(input, WATCH_TIMEOUT_MS),
    predictWhenReady: async (input) => {
      prepare();
      await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, LOAD_WAIT_MS))]);
      return request(input, WATCH_TIMEOUT_MS);
    },
  };
}

/** vendor/の場所ごとに1つだけ作る。 */
export function humanPolicyClient(engineBaseUrl: string): Client {
  const urls = humanPolicyUrls(engineBaseUrl, document.baseURI);
  let client = clients.get(urls.weights);
  if (!client) {
    client = createClient(urls);
    clients.set(urls.weights, client);
  }
  return client;
}
