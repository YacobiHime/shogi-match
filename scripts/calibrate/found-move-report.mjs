// 「あなたの棋力では、なかなか見つからない手」が、1局にどれくらい出るかを数える開発用スクリプト(docs/design/magic-move-design.mdの12章)。
// 同じLvどうしを人間の指し手の予測で対局させ、対局中と同じ深さで読んで、指した手を同じ棋力の人が選ぶ確率と、手の良さを書き出す。
// 使い方:
//   node --experimental-strip-types --no-warnings --import ./scripts/lib/ts-register.mjs scripts/calibrate/found-move-report.mjs \
//     --levels 1,5,10 [--seed 1] [--seconds 200] [--desktop] --out out.jsonl
//   (同じ起動のしかたで) --sum out1.jsonl,out2.jsonl
import fs from "node:fs";
import { Position } from "tsshogi";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);

const { PRAISE_MAX_LOSS } = await import("../../src/core/coach/move-praise.mjs");
const { isFoundMove } = await import("../../src/core/coach/found-move.mjs");
if (option("sum", "")) {
  const rows = option("sum", "").split(",").flatMap((file) => fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)));
  const per = (count, sides) => (count / Math.max(1, sides)).toFixed(2);
  console.log("| Lv | 片側ずつの数 | 今までの好手 | 気づきにくい好手 | 1回も出ない割合 | 片側でいちばん多い数 |\n| --- | --- | --- | --- | --- | --- |");
  for (const level of [...new Set(rows.map((row) => row.level))].sort((a, b) => a - b)) {
    const games = rows.filter((row) => row.level === level);
    const sides = games.flatMap(({ moves }) => [0, 1].map((side) => moves.filter(({ ply }) => (ply - 1) % 2 === side)));
    const found = sides.map((moves) => moves.filter((move) => isFoundMove(move) && (move.judgedBest || move.loss <= PRAISE_MAX_LOSS)).length);
    console.log(`| ${level} | ${sides.length} | ${per(sides.flat().filter(({ gap }) => gap >= 350).length, sides.length)} | ${per(found.reduce((a, b) => a + b, 0), sides.length)} | ${Math.round(100 * found.filter((count) => !count).length / sides.length)}% | ${Math.max(...found)} |`);
  }
  process.exit(0);
}

const { createNodeEngine, legalMoves, search, seededRandom, STANDARD_SFEN } = await import("../lib/node-engine.mjs");
const { createNodeHumanPolicy } = await import("../lib/node-human-policy.mjs");
const { moveContext, STRONG_HUMAN_RATING, winRate } = await import("../../src/core/coach/god-move.mjs");
const { getMoveJudgeSearchSettings, getPraiseBaselineSearchSettings } = await import("../../src/core/coach/match-assists.mjs");
const { chooseHumanMove } = await import("../../src/core/ai/human-move-choice.mjs");
const { policyForLevel } = await import("../../src/core/ai/human-policy-levels.mjs");
const { detectTesuji } = await import("../../src/core/coach/move-tesuji.mjs");

const levels = option("levels", "1,5,10").split(",").map(Number);
const seconds = Number(option("seconds", 200));
const mobile = !args.includes("--desktop");
const out = option("out", "");
const random = seededRandom(Number(option("seed", 1)));
const [engine, player] = [await createNodeEngine(), await createNodeEngine()];
const policyModel = await createNodeHumanPolicy();
const baseline = getPraiseBaselineSearchSettings(mobile);
const judge = getMoveJudgeSearchSettings(mobile);
const value = (score) => (score?.type === "mate" ? (score.value > 0 ? 100000 - score.value : -100000 - score.value) : score?.value);
const started = Date.now();
for (let game = 0; Date.now() - started < seconds * 1000; game += 1) {
  const level = levels[game % levels.length];
  const policy = policyForLevel(level, { grown: true });
  const position = Position.newBySFEN(STANDARD_SFEN);
  const history = [];
  const moves = [];
  engine.newGame();
  for (let ply = 1; ply <= 200; ply += 1) {
    const legal = legalMoves(position);
    if (!legal.length) break;
    const sfen = position.sfen;
    const ask = (rating) => policyModel({ moves: history, rating, legalMoves: legal });
    const predictions = ask(policy.rating);
    const choice = await chooseHumanMove({
      predictions, policy, sfen, legalMoves: legal, moveHistory: history, random,
      verify: (searchMoves, nodes) => search(player, sfen, { nodes, multiPv: searchMoves.length, searchMoves }),
    });
    const usi = choice.move;
    const context = moveContext(sfen, usi, history.at(-1));
    position.doMove(position.createMoveByUSI(usi));
    if (ply > 20 && !context.trivial) {
      const deep = (await search(engine, sfen, baseline.deep)).candidates;
      const [best, second] = [1, 2].map((rank) => deep.find((entry) => entry.rank === rank));
      if (best?.move === usi && second?.score) {
        const p = predictions.find((entry) => entry.usi === usi)?.probability ?? 0;
        const row = { ply, usi, p, gap: value(best.score) - value(second.score), rateGap: winRate(best.score) - winRate(second.score), secondRate: winRate(second.score), obvious: context.obvious, sacrifice: context.sacrifice };
        if (p < 0.3) {
          const read = (await search(engine, sfen, { ...judge, multiPv: 1 })).candidates[0];
          const before = read?.score;
          row.judgedBest = read?.move === usi;
          const after = (await search(engine, position.sfen, { ...judge, multiPv: 1 })).candidates[0]?.score;
          row.loss = before && after ? value(before) + value(after) : 0;
          row.strong = ask(STRONG_HUMAN_RATING).find((entry) => entry.usi === usi)?.probability ?? 0;
          row.tesuji = detectTesuji({ sfenBefore: sfen, usi });
        }
        moves.push(row);
      }
    }
    history.push(usi);
  }
  if (out) fs.appendFileSync(out, `${JSON.stringify({ level, plies: history.length, history, moves })}\n`);
}
process.exit(0);
