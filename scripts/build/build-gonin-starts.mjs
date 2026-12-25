/**
 * 五人抜きの始まりの局面(docs/design/gonin-nuki-design.mdの5章)を集めて、src/data/gonin-starts.mjsを作る。
 * 元は、代表局(平手)と棋譜図鑑の15局。1手おきに軽く読んで絞り、残りを深く読んで、互角で詰みのない局面を選ぶ。
 *
 *   node scripts/build/build-gonin-starts.mjs scan --part 0 --parts 2 --out <一時の置き場所>   # 1つ1〜2分。partごとに動かす
 *   node scripts/build/build-gonin-starts.mjs write --out <一時の置き場所>                      # 集めて書き出す
 *
 * 自己対局(scripts/calibrate/gonin-selfplay.mjsのstarts)で片方に偏ると分かった局面は、EXCLUDEDに書いて外す。
 */
import '../lib/ts-register.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Position } from 'tsshogi';

const { createNodeEngine, projectRoot, search } = await import('../lib/node-engine.mjs');
const { endgameSources, materialBalance } = await import('../../src/core/match/endgame-start.mjs');
const { KIFU_DEX_GAMES } = await import('../../src/data/kifu-dex-games.mjs');
const { comparableScore } = await import('../../src/core/ai/move-selection.mjs');
const { isKingAttacked, parseSfenState } = await import('../../src/core/rules/piece-movement.mjs');

/** 選ぶ条件(5章の3)。 */
const RULE = Object.freeze({ from: 44, to: 110, leftMin: 20, leftMax: 90, material: 4, cp: 200, perGame: 5, gap: 8, roughNodes: 40000, roughCp: 380, nodes: 300000 });
/** 自己対局で、手番の側の勝率が3割より低いか7割より高かった局面のID。 @type {readonly string[]} */
const EXCLUDED = Object.freeze([
  // 手番の側の勝率が3割より低い
  'd3ccb8c5', '3a42dfc3', 'efd9edf5', '2b92f504', '16f61f15', '01f79080', 'dfc44b5b', 'bbff23e1',
  // 7割より高い
  '6cdd35b2', '1f91d891', 'a90fda8e', '391ce4ef', '43df6c00', 'fa081056', 'aaad9bcb', '58dcebcc',
]);

const option = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
};
const outDir = option('out', '');
if (!outDir) throw new Error('--out に、一時の置き場所を渡してください');

/** 元の対局。同じ対局が両方にあれば、代表局のほうを使う。 */
function sources() {
  const list = endgameSources().map(({ title, sfens }) => ({ title, sfens }));
  for (const game of KIFU_DEX_GAMES) {
    const position = Position.newBySFEN(game.sfen);
    const sfens = [position.sfen];
    for (const usi of game.usi.split(' ')) {
      const move = position.createMoveByUSI(usi);
      if (!move || !position.doMove(move)) break;
      sfens.push(position.sfen);
    }
    if (!list.some((known) => known.sfens[44] === sfens[44])) list.push({ title: `${game.players?.black ?? game.black} 対 ${game.players?.white ?? game.white}`, sfens });
  }
  return list;
}

async function scan() {
  const part = Number(option('part', 0));
  const parts = Number(option('parts', 1));
  const engine = await createNodeEngine();
  const found = [];
  let checked = 0;
  for (const [index, { title, sfens }] of sources().entries()) {
    if (index % parts !== part) continue;
    const end = sfens.length - 1;
    for (let ply = Math.max(RULE.from, end - RULE.leftMax); ply <= Math.min(RULE.to, end - RULE.leftMin); ply += 1) {
      const sfen = sfens[ply];
      const { board, turn } = parseSfenState(sfen);
      if (Math.abs(materialBalance(sfen)) > RULE.material || isKingAttacked(board, turn)) continue;
      checked += 1;
      const rough = comparableScore((await search(engine, sfen, { nodes: RULE.roughNodes, multiPv: 1 })).candidates[0]?.score);
      if (rough === undefined || Math.abs(rough) > RULE.roughCp) continue;
      const cp = comparableScore((await search(engine, sfen, { nodes: RULE.nodes, multiPv: 1 })).candidates[0]?.score);
      if (cp === undefined || Math.abs(cp) > RULE.cp) continue;
      found.push({ game: index, title, ply, left: end - ply, cp, sfen });
    }
  }
  fs.writeFileSync(path.join(outDir, `gonin-scan-${part}.json`), JSON.stringify(found));
  console.log(JSON.stringify({ part, checked, found: found.length, games: new Set(found.map(({ game }) => game)).size }));
}

/** 1局から、離れた手数を多く取れる組み合わせで、形勢の近い局面を選ぶ。 @param {any[]} list */
function spread(list) {
  const rows = [...list].sort((a, b) => a.ply - b.ply);
  /** その局面までで取れる、いちばん良い組(数が多く、形勢の差が小さい)。 @type {{ cost: number, picks: any[] }[][]} */
  const best = rows.map(() => []);
  const better = (a, b) => (!b || a.cost < b.cost ? a : b);
  let answer = { cost: 0, picks: /** @type {any[]} */ ([]) };
  rows.forEach((row, at) => {
    for (let count = 1; count <= RULE.perGame; count += 1) {
      let prev = count === 1 ? { cost: 0, picks: [] } : null;
      if (count > 1) for (let j = 0; j < at; j += 1) if (row.ply - rows[j].ply >= RULE.gap && best[j][count - 1]) prev = better(best[j][count - 1], prev);
      if (!prev) continue;
      best[at][count] = { cost: prev.cost + Math.abs(row.cp), picks: [...prev.picks, row] };
      if (count > answer.picks.length || (count === answer.picks.length && best[at][count].cost < answer.cost)) answer = best[at][count];
    }
  });
  return answer.picks;
}

function write() {
  const rows = fs.readdirSync(outDir).filter((name) => /^gonin-scan-\d+\.json$/.test(name)).flatMap((name) => JSON.parse(fs.readFileSync(path.join(outDir, name), 'utf8')));
  const idOf = (sfen) => createHash('sha1').update(sfen.split(' ').slice(0, 3).join(' ')).digest('hex').slice(0, 8);
  const byGame = new Map();
  for (const row of rows) {
    const id = idOf(row.sfen);
    byGame.set(row.game, [...(byGame.get(row.game) ?? []), { ...row, id }]);
  }
  // 外すのは選んだあと。先に外すと、まだ測っていない隣の局面で埋まる。
  const starts = [...byGame.keys()].sort((a, b) => a - b).flatMap((game) => spread(byGame.get(game)).filter(({ id }) => !EXCLUDED.includes(id)).map(({ id, title, ply, sfen }) => ({ id, game: title, ply, sfen: sfen.replace(/^sfen /, '') })));
  const body = `// 五人抜きの始まりの局面(docs/design/gonin-nuki-design.mdの5章)。scripts/build/build-gonin-starts.mjsが作る。手で書き換えない。\n`
    + `// gameは元の対局の名前、plyはその何手目か。プレイヤーは、その局面で手番の側を持つ。\n`
    + `/** @type {readonly { id: string, game: string, ply: number, sfen: string }[]} */\n`
    + `export const GONIN_STARTS = Object.freeze([\n${starts.map((start) => `  ${JSON.stringify(start)},`).join('\n')}\n]);\n`;
  fs.writeFileSync(path.join(projectRoot, 'src/data/gonin-starts.mjs'), body);
  console.log(JSON.stringify({ rows: rows.length, starts: starts.length, games: byGame.size, black: starts.filter(({ sfen }) => sfen.split(' ')[1] === 'b').length, titles: [...new Set(starts.map(({ game }) => game))] }, null, 1));
}

if (process.argv[2] === 'scan') await scan();
else write();
process.exit(0);
