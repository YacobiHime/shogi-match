// 棋譜図鑑のデータを書く(docs/design/kifu-dex-design.md)。scripts/build/kifu-dex-picks.mjsの目録と、手元に集めた将棋DB2の棋譜(.kifu-cache/games/<id>.csa)から、
// src/data/kifu-dex-games.mjsを書き出す。棋譜は初めの局面(SFEN)とUSIの手の並びにして小さくする。
//
// 使い方:
//   node scripts/build/build-kifu-dex.mjs                 目録のopen: trueの局を書く(2026-12-05から全15局)
//   node scripts/build/build-kifu-dex.mjs --with-modern   open: falseの局も書く(公開を決める前の確かめ用。2章)
// 足りない棋譜は先に読む: node scripts/build/fetch-pro-kifu.mjs ids --ids <id>,<id>

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { importCSA } from 'tsshogi';
import { KIFU_DEX_PICKS } from './kifu-dex-picks.mjs';

const GAMES = join('.kifu-cache', 'games');
const OUT = join('src', 'data', 'kifu-dex-games.mjs');

/** 名前の後ろの段位を外す(「藤井聡太 二段」→「藤井聡太」)。段位は見出しの文に書く。 */
export function plainName(name) {
  return String(name ?? '').replace(/[\s　]+/g, ' ').trim().replace(/\s*(?:[一二三四五六七八九十]+段|[一二三四五六七八九十]+級|名人|九段|王将|アマ)$/u, '').replace(/\s+/g, '');
}

/** CSAの棋譜を、初めの局面・USIの手・終わり方にする。 */
export function compactGame(csa) {
  const record = importCSA(csa);
  if (record instanceof Error) throw record;
  const usi = [];
  let ending = '';
  record.goto(0);
  for (const node of record.moves) {
    if (node.ply === 0) continue;
    if (!node.move?.usi) {
      ending = node.displayText;
      break;
    }
    usi.push(node.move.usi);
  }
  const meta = (key) => record.metadata.getStandardMetadata(key) ?? '';
  return {
    sfen: record.initialPosition.sfen,
    usi: usi.join(' '),
    ending,
    black: plainName(meta('blackName') || meta('shitateName')),
    white: plainName(meta('whiteName') || meta('uwateName')),
  };
}

function resolveId(prefix, files) {
  const hits = files.filter((file) => file.startsWith(prefix));
  if (hits.length !== 1) throw new Error(`${prefix}: 手元の棋譜が${hits.length}局あります(1局のはず)`);
  return hits[0];
}

function main() {
  const withModern = process.argv.includes('--with-modern');
  const files = existsSync(GAMES) ? readdirSync(GAMES) : [];
  const games = [];
  for (const pick of KIFU_DEX_PICKS) {
    if (!pick.open && !withModern) continue;
    const file = resolveId(pick.id, files);
    const game = compactGame(readFileSync(join(GAMES, file), 'utf8'));
    games.push({
      id: `kifu-${pick.id.slice(0, 10)}`,
      group: pick.group,
      label: pick.label,
      kifuTitle: pick.title,
      ...(pick.flip ? { flip: true } : {}),
      overview: pick.overview,
      rows: pick.rows,
      ...game,
    });
  }
  const body = [
    '// このファイルはscripts/build/build-kifu-dex.mjsが書く。手で書き換えない(docs/design/kifu-dex-design.md)。',
    '// 棋譜は将棋DB2(https://shogidb2.com/)の棋譜をもとにした。usiは初めの局面からの手の並び。',
    '',
    '/** 棋譜図鑑の対局。 */',
    `export const KIFU_DEX_GAMES = Object.freeze(${JSON.stringify(games, null, 2)});`,
    '',
  ].join('\n');
  writeFileSync(OUT, body);
  console.log(`${OUT}に${games.length}局を書きました${withModern ? '(今の棋士の局も入れた)' : ''}`);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) main();
