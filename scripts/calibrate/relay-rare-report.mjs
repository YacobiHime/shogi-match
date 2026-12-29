// 観戦の本局で、棋士の手に神の一手と羽生マジックの名前がどれくらい付くか、そのために足す読みと時間を数える開発用スクリプト
// (docs/design/magic-move-design.mdの13章)。本局と同じplayEngineGameで、同じLvどうしを指させる。
// 使い方:
//   node --experimental-strip-types --no-warnings --import ./scripts/lib/ts-register.mjs scripts/calibrate/relay-rare-report.mjs \
//     --levels 20,40 [--full] [--seed 1] [--seconds 200] --out out.jsonl
//   (同じ起動のしかたで) --sum out1.jsonl,out2.jsonl
// --fullは対局用の読み(主要キャラと本物の世界)。付けなければ観戦用の軽い読み。
import fs from "node:fs";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
if (option("sum", "")) {
  const rows = option("sum", "").split(",").flatMap((file) => fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)));
  const mean = (list, of) => list.reduce((sum, row) => sum + of(row), 0) / list.length;
  console.log("| Lv | 読み | 局数 | 手数 | 神の一手 | 羽生マジック | 予測(1局) | 読み直し(1局) | 足した時間(1局・全体の割合) |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const key of [...new Set(rows.map(({ level, full }) => `${String(level).padStart(2, "0")}|${full}`))].sort()) {
    const list = rows.filter(({ level, full }) => `${String(level).padStart(2, "0")}|${full}` === key);
    const named = (kind) => list.reduce((sum, { rare }) => sum + rare.filter(({ k }) => k === kind).length, 0);
    console.log(`| ${list[0].level} | ${list[0].full ? "対局用" : "観戦用"} | ${list.length} | ${Math.round(mean(list, ({ plies }) => plies))} | ${named("god")} | ${named("magic")} | ${mean(list, ({ predict }) => predict).toFixed(1)} | ${mean(list, ({ read }) => read).toFixed(1)} | ${mean(list, ({ rareMs }) => rareMs / 1000).toFixed(1)}秒・${Math.round(100 * mean(list, ({ rareMs }) => rareMs) / mean(list, ({ ms }) => ms))}% |`);
  }
  process.exit(0);
}
const { createNodeEngine, search } = await import("../lib/node-engine.mjs");
const { createNodeHumanPolicy } = await import("../lib/node-human-policy.mjs");
const { STRONG_HUMAN_RATING } = await import("../../src/core/coach/god-move.mjs");
const { playEngineGame } = await import("../../src/core/ai/engine-game.mjs");
const rareNodes = Object.entries(await import("../../src/core/relay/relay-rare.mjs")).flatMap(([name, value]) => (name.endsWith("_NODES") ? [value] : []));
const levels = option("levels", "20,40").split(",").map(Number);
const seconds = Number(option("seconds", 200));
const seed = Number(option("seed", 1));
const full = args.includes("--full");
const engine = await createNodeEngine();
const policy = await createNodeHumanPolicy();
const started = Date.now();
for (let index = 0; Date.now() - started < seconds * 1000; index += 1) {
  const level = levels[index % levels.length];
  const count = { predict: 0, read: 0 };
  let rareMs = 0;
  engine.newGame();
  const player = (id) => ({ id, name: id, level, rating: 1500 });
  const spec = { key: `rare:${seed}:${index}`, seed: seed * 7919 + index * 104729, winner: null, how: null, story: null, event: "ryuo", kind: "game", light: !full, black: player("b"), white: player("w") };
  const begun = Date.now();
  const game = await playEngineGame({
    spec, onRareWork: (kind) => { count[kind] += 1; },
    isCancelled: () => Date.now() - started > seconds * 1000 + 60000,
    search: async ({ moves, nodes, multiPv, searchMoves }) => {
      const from = Date.now();
      const result = await search(engine, `startpos${moves.length ? ` moves ${moves.join(" ")}` : ""}`, { nodes, multiPv: Math.max(1, multiPv), searchMoves });
      if (rareNodes.includes(nodes)) rareMs += Date.now() - from;
      return result;
    },
    predict: async (request) => {
      const from = Date.now();
      const result = policy(request);
      if (request.rating === STRONG_HUMAN_RATING) rareMs += Date.now() - from;
      return result;
    },
  });
  if (!game) break;
  const rare = game.entries.flatMap((entry, at) => (entry.rare ? [{ ply: at + 1, move: entry.move, eval: entry.eval, ...entry.rare }] : []));
  fs.appendFileSync(option("out", "relay-rare.jsonl"), `${JSON.stringify({ level, full, plies: game.entries.length, ms: Date.now() - begun, rareMs, ...count, rare, moves: rare.length ? game.entries.map(({ move }) => move).join(" ") : "" })}\n`);
}
process.exit(0);
