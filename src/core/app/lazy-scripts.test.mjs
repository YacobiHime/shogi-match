import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 最初に読むJS(runtime)に、開いたときに読むはずの重いモジュールが混ざらないようにする(docs/structure-review.mdの7-1)。
// 入口から静的なimportだけをたどる。

const root = resolve(import.meta.dirname, "../../..");

/** 静的なimportの行き先(type importとimport()は数えない)。 */
function staticImports(file) {
  const source = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const found = [];
  for (const [, spec] of source.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^;"']*?from\s*)?["']([^"']+)["']/gm)) {
    const base = spec.startsWith(".") ? resolve(dirname(file), spec) : spec.startsWith("@/") ? resolve(root, "src", spec.slice(2)) : "";
    if (!base) continue;
    const hit = ["", ".ts", ".mjs", ".vue", "/index.ts"].map((end) => `${base}${end}`).find((path) => existsSync(path) && !path.endsWith("/"));
    if (hit && /\.(?:vue|ts|mjs|js)$/.test(hit)) found.push(hit);
  }
  return found;
}

function reachable(entry) {
  const seen = new Set();
  const queue = [resolve(root, entry)];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    queue.push(...staticImports(file));
  }
  return [...seen].map((file) => file.slice(root.length + 1).replaceAll("\\", "/"));
}

describe("lazy scripts", () => {
  it("keeps the pro-year scenes out of the first JS", () => {
    const files = reachable("src/index.js");
    // たどれていること(対局画面から大会の処理まで)。
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((file) => file.endsWith("/pro-year.mjs"))).toBe(true);
    // 棋士の1年と団体戦の台本(src/story/scenes/)を読むモジュール。
    expect(files.filter((file) => /pro-year-scenes|team-scenes|scene-files/.test(file))).toEqual([]);
  });
  it("keeps the pro-year screen out of the other tournaments", () => {
    const files = reachable("src/screens/events/ShogiTournament.vue");
    expect(files.filter((file) => /pro-year-scenes|ShogiProYear\.vue/.test(file))).toEqual([]);
  });
});
