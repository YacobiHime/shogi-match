// 開発用スクリプトで、ブラウザと同じ人間の指し手の予測(vendor/human-policy.*)をNode上で動かす。
import fs from "node:fs";
import path from "node:path";
import { createHumanPolicy } from "../../src/core/ai/human-policy.mjs";
import { projectRoot } from "./node-engine.mjs";

export async function createNodeHumanPolicy() {
  const read = (name) => fs.readFileSync(path.join(projectRoot, "vendor", name));
  const weights = read("human-policy.bin");
  return createHumanPolicy({
    wasm: read("human-policy.wasm"),
    weights: weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.byteLength),
  });
}
