// 神の一手と羽生マジックが、棋譜でどれくらい出るかを数える開発用スクリプト(docs/design/magic-move-design.mdの10章)。
// ゲームの棋譜解析と同じ流れ(analyzeKifuStaged)に、人間の指し手の予測を渡して読む。
// 使い方:
//   node --experimental-strip-types --no-warnings --import ./scripts/lib/ts-register.mjs scripts/calibrate/god-move-report.mjs \
//     games.json [--shard 0/3] [--seconds 200] [--plan desktop|mobile] [--no-human] [--out out.jsonl]
//   games.jsonは[{ id, group, init, moves }]の並び(initは初めの局面のSFEN、movesはUSIの指し手)。何個でも並べられる。
//   --no-human は、予測を使わない今までの判定で数える。
import fs from "node:fs";
import { Position } from "tsshogi";
import { createNodeEngine } from "../lib/node-engine.mjs";
import { createNodeHumanPolicy } from "../lib/node-human-policy.mjs";
import { STAGED_ANALYSIS_PLANS, analysisPointsFromResults, analyzeKifuStaged } from "../../src/core/analysis/kifu-analysis-pipeline.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const [shard, of] = option("shard", "0/1").split("/").map(Number);
const seconds = Number(option("seconds", 200));
const out = option("out", "");
const plan = STAGED_ANALYSIS_PLANS[option("plan", "desktop")];
const games = args.filter((arg) => arg.endsWith(".json")).flatMap((file) => JSON.parse(fs.readFileSync(file, "utf8")));

const engine = await createNodeEngine();
const policy = args.includes("--no-human") ? null : await createNodeHumanPolicy();
const lane = async (sfen, { nodes, multiPv, maxTimeMs, fresh, searchMoves }) => {
  if (fresh) {
    engine.newGame();
    await engine.ready();
  }
  engine.applyStrengthOptions({ multiPv });
  engine.setPosition(sfen);
  return engine.go({ nodes, maxTimeMs, ...(searchMoves ? { searchMoves } : {}) });
};

// 同じ--outに書いてある局は飛ばす(長い測定を何回かに分けられる)。
const finished = new Set(out && fs.existsSync(out) ? fs.readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line).id) : []);
const started = Date.now();
let done = 0;
let predictions = 0;
for (const [index, game] of games.entries()) {
  if (index % of !== shard || finished.has(game.id)) continue;
  if (Date.now() - started > seconds * 1000) break;
  const position = Position.newBySFEN(game.init);
  const steps = [{ sfen: position.sfen, lastMove: "", label: "" }];
  for (const usi of game.moves) {
    const move = position.createMoveByUSI(usi);
    position.doMove(move);
    steps.push({ sfen: position.sfen, lastMove: usi, label: usi });
  }
  engine.newGame();
  let contexts = [];
  const begin = Date.now();
  const results = await analyzeKifuStaged({
    steps, lanes: [lane], plan,
    // ゲームでは予測は別のWorkerで動く。ここでは同じスレッドなので、1回ごとにエンジンの返事を受け取る間を空ける。
    predict: policy && (async (input) => {
      predictions += 1;
      await new Promise((resolve) => { setImmediate(resolve); });
      return policy(input);
    }),
    onResults: (_results, latest) => { contexts = latest; },
  });
  const marks = analysisPointsFromResults(steps, results, contexts)
    .filter(({ annotation }) => annotation?.kind === "brilliant" || annotation?.kind === "magic")
    .map(({ ply, annotation: { kind, label, mover, probability, unseen, revealPly, base, loss, strength } }) => (
      { ply, usi: steps[ply].lastMove, kind, label, mover, probability, unseen, revealPly, base, loss, strength }));
  const row = { id: game.id, group: game.group, plies: game.moves.length, ms: Date.now() - begin, marks };
  if (out) fs.appendFileSync(out, `${JSON.stringify(row)}\n`);
  for (const mark of marks) console.log(game.id, mark.ply, mark.usi, mark.label, JSON.stringify(mark));
  done += 1;
}
console.log(`${shard}/${of}: ${done}局、予測${predictions}回、${Math.round((Date.now() - started) / 1000)}秒`);
process.exit(0);
