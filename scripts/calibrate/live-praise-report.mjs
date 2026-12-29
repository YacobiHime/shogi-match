// 対局中の神の一手・見つけにくい最善手・羽生マジックが、どれくらい出るかを数える開発用スクリプト(docs/design/magic-move-design.mdの11章)。
// 対局画面と同じ部品(rare-move-watch.mjs・classifyMoveQuality)を、棋譜の両側をそれぞれ「あなた」として通す。
// 使い方:
//   node --experimental-strip-types --no-warnings --import ./scripts/lib/ts-register.mjs scripts/calibrate/live-praise-report.mjs \
//     games.json [--shard 0/3] [--seconds 500] [--desktop] [--out out.jsonl]
import fs from "node:fs";
import { Position } from "tsshogi";
import { createNodeEngine } from "../lib/node-engine.mjs";
import { createNodeHumanPolicy } from "../lib/node-human-policy.mjs";
import { moveContext, winRate } from "../../src/core/coach/god-move.mjs";
import { classifyMoveQuality } from "../../src/core/coach/move-praise.mjs";
import { getMoveJudgeSearchSettings, getPraiseBaselineSearchSettings, getRareMoveSearchSettings } from "../../src/core/coach/match-assists.mjs";
import { emptyRareWatch, findGodMove, magicCandidates, noteRareChance, noteRareRead, settleMagic, strongHumanChance } from "../../src/core/coach/rare-move-watch.mjs";
import { uglyMove } from "../../src/core/coach/ugly-move.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const [shard, of] = option("shard", "0/1").split("/").map(Number);
const seconds = Number(option("seconds", 500));
const out = option("out", "");
const mobile = !args.includes("--desktop");
const games = args.filter((arg) => arg.endsWith(".json")).flatMap((file) => JSON.parse(fs.readFileSync(file, "utf8")));
const engine = await createNodeEngine();
const policy = await createNodeHumanPolicy();
const predict = async (input) => {
  await new Promise((resolve) => { setImmediate(resolve); });
  return policy(input);
};
async function read(sfen, { nodes, maxTimeMs, multiPv = 1 }, searchMoves) {
  engine.applyStrengthOptions({ multiPv: searchMoves?.length ?? multiPv });
  engine.setPosition(sfen);
  return (await engine.go({ nodes, maxTimeMs, ...(searchMoves ? { searchMoves } : {}) })).candidates;
}
const flip = (score) => (score ? { type: score.type, value: -score.value } : undefined);

const finished = new Set(out && fs.existsSync(out) ? fs.readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line).id) : []);
const started = Date.now();
for (const [index, game] of games.entries()) {
  if (index % of !== shard || finished.has(game.id)) continue;
  if (Date.now() - started > seconds * 1000) break;
  const position = Position.newBySFEN(game.init);
  const sfens = [position.sfen];
  for (const usi of game.moves) {
    position.doMove(position.createMoveByUSI(usi));
    sfens.push(position.sfen);
  }
  engine.newGame();
  const watches = [emptyRareWatch(), emptyRareWatch()];
  const marks = [];
  let reads = 0;
  let previous = null;
  for (let ply = 0; ply <= game.moves.length; ply += 1) {
    const baseline = getPraiseBaselineSearchSettings(mobile);
    const [judged] = ply < game.moves.length || ply ? await read(sfens[ply], getMoveJudgeSearchSettings(mobile)) : [];
    const score = judged?.score;
    for (const mine of [0, 1]) watches[mine] = noteRareRead(watches[mine], ply, ply % 2 === mine ? score : flip(score));
    if (ply) {
      const usi = game.moves[ply - 1];
      const me = (ply - 1) % 2;
      const human = await strongHumanChance({ ply, moves: game.moves, initialSfen: game.init, predict });
      if (human && previous?.score && score) {
        const after = flip(score);
        const context = moveContext(sfens[ply - 1], usi, game.moves[ply - 2]);
        let ugly = [];
        try { ugly = uglyMove(sfens[ply - 1], usi, { history: game.moves.slice(0, ply - 1), context }).kinds; } catch { ugly = []; }
        const second = previous.deep.find(({ rank }) => rank === 2);
        const god = context.trivial ? null : await findGodMove({
          move: usi, human, before: previous.score, after, best: previous.best, shallow: previous.shallow, decided: Boolean(second && winRate(second.score) >= 99),
          readMoves: (moves) => { reads += 1; return read(sfens[ply - 1], getRareMoveSearchSettings(mobile), moves); },
        });
        const quality = context.trivial ? null : classifyMoveQuality({
          move: usi, deepCandidates: previous.deep, shallowCandidates: previous.shallow, sacrifice: context.sacrifice, obvious: context.obvious, ugly, human: { god, chance: human.played },
        });
        if (quality?.kind === "god" || quality?.kind === "hard") marks.push({ ply, usi, kind: quality.kind, p: human.played, gain: god?.gain, unseen: god?.unseen });
        watches[me] = noteRareChance(watches[me], ply, human.played);
      }
      const other = 1 - me;
      if (human && magicCandidates(watches[other], ply).length) {
        watches[other] = settleMagic(watches[other], ply, human.played);
        const { magic } = watches[other];
        if (magic) marks.push({ ...magic, usi: game.moves[magic.ply - 1], kind: "magic", slip: human.played });
      }
    }
    if (ply < game.moves.length) {
      previous = { score, best: judged?.move ?? "", shallow: await read(sfens[ply], baseline.shallow), deep: await read(sfens[ply], baseline.deep) };
    }
  }
  const row = { id: game.id, group: game.group, plies: game.moves.length, reads, marks };
  if (out) fs.appendFileSync(out, `${JSON.stringify(row)}\n`);
  for (const mark of marks) console.log(game.id, JSON.stringify(mark));
}
console.log(`${shard}/${of}: ${Math.round((Date.now() - started) / 1000)}秒`);
process.exit(0);
