// 囲いで凌ぐ(docs/design/nyumon-mode-design.mdの23章)の目標を決めるための測定。
// 攻め手(chooseSiegeMove)と、同じ形の点で読む受け手(chooseDefenseMove)で指し、囲いごとに何手凌いだかを出す。
// 読みの時間を局ごとに少し変えて、手順を散らす。
// 使い方: npx vite-node scripts/calibrate/castle-siege-report.mjs -- [囲いのid(省くと全部)] [局数=4] [受けの深さ=4]
import { FastBoard } from "../../src/core/rules/fast-board.mjs";
import { SIEGE_CASTLES, siegeStartSfen } from "../../src/core/school/castle-siege.mjs";
import { chooseDefenseMove, chooseSiegeMove, siegeStatus } from "../../src/core/school/castle-siege-ai.mjs";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const only = args[0] && args[0] !== "all" ? args[0] : "";
const games = Number(args[1] ?? 4);
const defenseDepth = Number(args[2] ?? 4);
const LIMIT = 40;

function play(sfen, usi) {
  const board = FastBoard.fromSfen(sfen);
  const move = board.fromUsi(usi);
  if (!move) throw new Error(`指せない手: ${usi} ${sfen}`);
  board.make(move);
  return board.toSfen();
}

for (const castle of SIEGE_CASTLES.filter((entry) => !only || entry.id === only)) {
  const results = [];
  for (let game = 0; game < games; game += 1) {
    let sfen = siegeStartSfen(castle.castleId);
    let held = 0;
    while (held < LIMIT) {
      const attack = chooseSiegeMove(sfen, { timeMs: 350 + game * 100 });
      if (!attack) break;
      sfen = play(sfen, attack.move);
      if (siegeStatus(sfen).mated) break;
      const reply = chooseDefenseMove(sfen, { depth: defenseDepth, timeMs: 300 + game * 120 });
      if (!reply) break;
      sfen = play(sfen, reply);
      held += 1;
    }
    results.push(held);
  }
  const sorted = [...results].sort((a, b) => a - b);
  console.log(`${castle.label}: ${results.join(", ")} (中央 ${sorted[Math.floor(sorted.length / 2)]})`);
}
