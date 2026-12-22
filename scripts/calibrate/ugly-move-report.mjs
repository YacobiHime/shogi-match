// 人が避ける「見た目の悪い手」(タダ捨て・手損・利きの悪い駒打ち・悪形)が、プロの棋譜とCPUの対局でどのくらい出るかを数える開発用スクリプト。
// 設計はdocs/design/magic-move-design.mdの3章。分類はmove-naturalness.mjsのタグとgod-move.mjsのmoveContext(捨て駒)。
// --judge: 見た目の悪い手をエンジン(--nodes)で読み、最善との差が300以上の「悪い」手と、それ未満の「よい」手に分ける。最善手だった手(よい手のうち差0)も数える。
// 使い方: npx vite-node scripts/calibrate/ugly-move-report.mjs -- [--pro 300] [--logic 1,5,9] [--think 12,30,49] [--games 6] [--plies 140] [--judge] [--nodes 20000]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { importCSA } from 'tsshogi';
import { createGameRecord, appendUsiMove, enumerateLegalMoves, STANDARD_SFEN } from '../../src/board/game-state';
import { createNaturalnessEvaluator } from '../../src/core/ai/move-naturalness.mjs';
import { moveContext } from '../../src/core/coach/god-move.mjs';
import { chooseLogicMove } from '../../src/core/ai/logic-ai.mjs';
import { chooseThinkingMove, thinkProfile } from '../../src/core/ai/reason-think.mjs';
import { createRng } from '../../src/core/events/ryuo/ryuo.mjs';
import { comparableScore } from '../../src/core/ai/move-selection.mjs';
import { createNodeEngine, search } from '../lib/node-engine.mjs';

const JUDGE = process.argv.includes('--judge');
const NODES = Number(process.argv[process.argv.indexOf('--nodes') + 1]) || 20000;
const engine = JUDGE ? await createNodeEngine() : null;
const BAD = 300;
/** 手の損(最善との差)。同じ探索で最善と比べる。 */
async function lossOf(sfen, usi) {
  const first = await search(engine, sfen, { nodes: NODES, multiPv: 1 });
  if (!first?.move) return null;
  if (first.move === usi) return 0;
  const both = await search(engine, sfen, { nodes: NODES, multiPv: 2, searchMoves: [first.move, usi] });
  const of = (move) => comparableScore(both.candidates.find((c) => c.move === move)?.score);
  const best = of(first.move); const value = of(usi);
  return best === undefined || value === undefined ? null : Math.max(0, Math.min(3000, best - value));
}

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const list = (text) => String(text).split(',').filter(Boolean).map(Number);

/** 見た目の悪い手の分類。1手に複数付くことがある。 */
export const UGLY_KINDS = ['pawn-sac', 'piece-sac', 'shuffle', 'idle-drop', 'castle-break', 'early-king', 'aimless'];
function classify(sfen, usi, history) {
  const tags = new Set(createNaturalnessEvaluator(sfen, { moveHistory: history })(usi).tags);
  const kinds = [];
  // 捨て駒は、歩の突き捨て(プロもよく指す)と、歩以外の駒をただで渡す手に分ける。
  if (moveContext(sfen, usi, history.at(-1) ?? '').sacrifice) kinds.push(tags.has('piece-sacrifice') ? 'piece-sac' : 'pawn-sac');
  if (tags.has('shuffle')) kinds.push('shuffle');
  if (tags.has('idle-drop') || tags.has('corner-drop')) kinds.push('idle-drop');
  if (tags.has('castle-break')) kinds.push('castle-break');
  if (tags.has('early-king')) kinds.push('early-king');
  if (tags.has('aimless')) kinds.push('aimless');
  return kinds;
}
function tally() { return { moves: 0, items: [], ...Object.fromEntries(UGLY_KINDS.map((k) => [k, 0])) }; }
function add(t, sfen, usi, history) {
  t.moves += 1;
  const kinds = classify(sfen, usi, history);
  for (const k of kinds) t[k] += 1;
  if (kinds.length) t.items.push({ sfen, usi, kinds });
}
/** 見た目の悪い手を読み、種類ごとに悪い手(差300以上)・最善手の数を1000手あたりで出す。 */
async function judged(name, t, limit = 400) {
  if (!JUDGE) return;
  const bad = Object.fromEntries(UGLY_KINDS.map((k) => [k, 0]));
  const top = Object.fromEntries(UGLY_KINDS.map((k) => [k, 0]));
  const items = t.items.length > limit ? t.items.filter((_, i) => i % Math.ceil(t.items.length / limit) === 0) : t.items;
  const scale = t.items.length / Math.max(1, items.length);
  for (const item of items) {
    const loss = await lossOf(item.sfen, item.usi);
    if (loss == null) continue;
    for (const k of item.kinds) { if (loss >= BAD) bad[k] += scale; if (loss === 0) top[k] += scale; }
  }
  console.log(`${''.padEnd(14)}  └ 悪い(差${BAD}以上) ` + UGLY_KINDS.map((k) => `${k} ${(1000 * bad[k] / t.moves).toFixed(1)}`).join(' / '));
  console.log(`${''.padEnd(14)}  └ 最善手        ` + UGLY_KINDS.map((k) => `${k} ${(1000 * top[k] / t.moves).toFixed(1)}`).join(' / '));
}
function line(name, t) {
  return `${name.padEnd(14)} ${String(t.moves).padStart(6)}手 ` + UGLY_KINDS.map((k) => `${k} ${(1000 * t[k] / Math.max(1, t.moves)).toFixed(1)}`).join(' / ');
}

// プロの棋譜(江戸を除く平手)。
const proCount = Number(opt('pro', '300'));
const dir = join('.kifu-cache', 'games');
if (proCount > 0 && existsSync(dir)) {
  const t = tally();
  const index = JSON.parse(readFileSync(join('.kifu-cache', 'index.json'), 'utf8')).games;
  const files = readdirSync(dir).filter((f) => { const g = index[f.slice(0, -4)]; return g && g.tournament !== '江戸時代の古典棋譜' && (!g.handicap || g.handicap === '平手'); }).slice(0, proCount);
  for (const file of files) {
    const record = importCSA(readFileSync(join(dir, file), 'utf8'));
    if (record instanceof Error) continue;
    const history = [];
    record.goto(0);
    for (const node of record.moves) {
      if (node.ply === 0) continue;
      if (!node.move?.usi) break;
      const sfen = record.position.sfen;
      add(t, sfen, node.move.usi, history);
      history.push(node.move.usi);
      record.goForward();
    }
  }
  console.log(line(`プロ${files.length}局`, t));
  await judged('pro', t);
}

async function selfPlay(name, choose, games, plies, seed) {
  const t = tally();
  for (let g = 0; g < games; g += 1) {
    const rng = createRng(seed + g);
    const random = () => rng.next();
    const record = createGameRecord(STANDARD_SFEN);
    const history = [];
    for (let ply = 0; ply < plies; ply += 1) {
      const sfen = record.position.sfen;
      const legal = enumerateLegalMoves(record.position).map(({ usi }) => usi);
      if (!legal.length) break;
      const usi = choose({ sfen, legal, history, random });
      if (!usi || !appendUsiMove(record, usi)) break;
      add(t, sfen, usi, history);
      history.push(usi);
    }
  }
  console.log(line(name, t));
  await judged(name, t);
}
const games = Number(opt('games', '6'));
const plies = Number(opt('plies', '140'));
for (const level of list(opt('logic', '1,5,9'))) {
  await selfPlay(`ロジックLv${level}`, ({ sfen, legal, history, random }) => chooseLogicMove({ sfen, legalMoves: legal, level, moveHistory: history, random, maxTimeMs: 200 })?.move, games, plies, 100 + level);
}
for (const lv of list(opt('think', '12,30,49'))) {
  const profile = thinkProfile({ reading: lv, plan: lv, steady: lv, mate: lv });
  await selfPlay(`論理Lv${lv}`, ({ sfen, history, random }) => chooseThinkingMove({ sfen, profile: { ...profile, timeMs: Math.min(profile.timeMs, 600) }, random, lastMove: history.at(-1) ?? null, history })?.move, games, plies, 200 + lv);
}

engine?.quit?.();
process.exit(0);
