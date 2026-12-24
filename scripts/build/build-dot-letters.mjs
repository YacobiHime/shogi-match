// 紺と橙のホームの札のドットの字と駒を作る(docs/design/today-match-design.mdの6章)。
// 使い方: node scripts/build/build-dot-letters.mjs   (src/data/dot-letters.mjsを書き直す)
// 作る字はsrc/core/events/today/today-words.mjsのDOT_TEXTS。札の言葉を足したら作り直す。
// 元の書体はGoogle Fonts(どちらもOFL)。細い字はDotGothic16、大きな字はNoto Sans JPのいちばん太いもの。できた形だけを配り、書体のファイルは入れない。
// Playwrightはリポジトリの依存に入れない。入っている環境(require('playwright')か/opt/node-tools)のものを使う。

import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { TODAY_EVENTS } from '../../src/core/events/today/today-events.mjs';
import { DOT_TEXTS } from '../../src/core/events/today/today-words.mjs';

const OUT = new URL('../../src/data/dot-letters.mjs', import.meta.url);
/** 棋戦の駒(today-events.mjsのkoma)。 */
const KOMA = Object.values(TODAY_EVENTS).map(({ koma }) => koma);
const komaData = (name) => `data:image/webp;base64,${readFileSync(new URL(`../../public/piece/hitomoji/black_${name}.webp`, import.meta.url)).toString('base64')}`;
const FONTS = 'https://fonts.googleapis.com/css2?family=DotGothic16&family=Noto+Sans+JP:wght@900&display=swap';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const name of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(name); } catch { /* 次を試す */ }
  }
  throw new Error('Playwrightが見つかりません。リポジトリの外に用意してください。');
}

/** ページの中で、字と駒を升に直す。 */
async function draw({ texts, koma }) {
  const pen = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
  const pack = (rows) => [rows[0].length, rows.map((row) => BigInt(`0b0${row.map((on) => (on ? 1 : 0)).join('')}`).toString(16)).join(' ')];
  // 細い字: DotGothic16を大きく描き、升の真ん中が塗られているかを拾う。升の幅は字の大きさの0.0618倍で、半分ずれた字がある。
  const small = (letter) => {
    const size = 260;
    const pitch = size * 0.0618;
    const x = pen(300, 340);
    x.font = `${size}px DotGothic16`;
    x.fillText(letter, 0, 260);
    const wide = Math.round(x.measureText(letter).width / pitch);
    const { data } = x.getImageData(0, 0, 300, 340);
    const on = (i, j, from) => data[(Math.round(260 - size * 0.878 + (j - 0.5) * pitch) * 300 + Math.max(0, Math.round((from + i + 0.5) * pitch))) * 4 + 3] > 128;
    const each = (read) => Array.from({ length: 18 }, (_, j) => Array.from({ length: wide }, (__, i) => read(i, j)));
    const miss = (from) => each((i, j) => on(i - 0.3, j, from) !== on(i + 0.3, j, from)).flat().filter(Boolean).length;
    const from = miss(0.5) <= miss(0) ? 0.5 : 0;
    return each((i, j) => on(i, j, from));
  };
  const big = (letter, h) => {
    const x = pen(h + 12, h + 8);
    x.font = `900 ${h}px "Noto Sans JP"`;
    x.fillText(letter, 0, Math.round(h * 0.88) + 4);
    const wide = Math.ceil(x.measureText(letter).width);
    const { data } = x.getImageData(0, 0, h + 12, h + 8);
    return Array.from({ length: h + 8 }, (_, j) => Array.from({ length: wide }, (__, i) => data[(j * (h + 12) + i) * 4 + 3] > 128));
  };
  const photos = await Promise.all(koma.map(async ([name, src]) => {
    const photo = Object.assign(new Image(), { src });
    await photo.decode();
    return { name, photo };
  }));
  const piece = (photo, h, layer) => {
    const w = Math.round((h * photo.width) / photo.height);
    const x = pen(w, h);
    x.imageSmoothingQuality = 'high';
    x.drawImage(photo, 0, 0, w, h);
    const { data } = x.getImageData(0, 0, w, h);
    return Array.from({ length: h }, (_, j) => Array.from({ length: w }, (__, i) => data[(j * w + i) * 4 + 3] > 140 && (layer === 'out' || data[(j * w + i) * 4 + 1] < 128)));
  };
  await Promise.all([document.fonts.load('16px DotGothic16', texts.small), document.fonts.load('900 22px "Noto Sans JP"', texts.big22 + texts.big17 + texts.big20)]);
  if (!document.fonts.check('16px DotGothic16', texts.small) || !document.fonts.check('900 22px "Noto Sans JP"', texts.big22)) throw new Error('書体を読み込めません');
  const shapes = {};
  const each = (text, make, key) => { for (const letter of [...new Set(text)].sort()) if (letter !== ' ') shapes[`${key}${letter}`] = pack(make(letter)); };
  each(texts.small, small, 's');
  for (const h of [22, 17, 20]) each(texts[`big${h}`], (letter) => big(letter, h), h);
  for (const { name, photo } of photos) for (const layer of ['out', 'ink']) shapes[`${name}${layer}`] = pack(piece(photo, 34, layer));
  return shapes;
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<link rel="stylesheet" href="${FONTS}">`, { waitUntil: 'load' });
  const shapes = await page.evaluate(draw, { texts: DOT_TEXTS, koma: KOMA.map((name) => [name, komaData(name)]) });
  const lines = Object.entries(shapes).map(([key, [width, rows]]) => `  ${JSON.stringify(key)}: [${width}, '${rows}'],`);
  writeFileSync(OUT, `// 生成物。node scripts/build/build-dot-letters.mjs で作り直す(手で書き換えない)。
// 紺と橙のホームの札のドットの字と棋戦の駒(docs/design/today-match-design.mdの6章)。[幅, 段ごとの升(16進)]。
// 鍵の頭は、sが細い字、22・17が札の大きな字、20がシートの見出し。元の書体はDotGothic16とNoto Sans JP(どちらもSIL Open Font License)。

/** @type {Readonly<Record<string, readonly [number, string]>>} */
export const DOT_SHAPES = Object.freeze({
${lines.join('\n')}
});
`);
  console.log(`${lines.length}個の形を書きました`);
} finally {
  await browser.close();
}
