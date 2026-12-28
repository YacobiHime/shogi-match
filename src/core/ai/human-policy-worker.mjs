// 人間の指し手の予測(human-policy.mjs)をWorkerで動かす。1局面に数十ミリ秒かかるので、画面の糸では動かさない。
import { createHumanPolicy } from "./human-policy.mjs";

/** @type {ReturnType<typeof createHumanPolicy> | null} */
let policy = null;

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
}

self.onmessage = async (event) => {
  const { id, load, request } = event.data;
  try {
    if (load) {
      policy = Promise.all([fetchBytes(load.wasm), fetchBytes(load.weights)]).then(([wasm, weights]) => createHumanPolicy({ wasm, weights }));
      await policy;
      self.postMessage({ id, result: true });
      return;
    }
    const predict = await policy;
    self.postMessage({ id, result: predict?.(request) ?? null });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) });
  }
};
