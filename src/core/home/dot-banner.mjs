// 紺と橙のホームの札を、ドット絵の升で描く(docs/design/today-match-design.mdの6章)。1マスを1つの色で塗るだけで、光沢・ぼかし・グラデーションは使わない。
// 字と駒の形はsrc/data/dot-letters.mjs(scripts/build/build-dot-letters.mjsで作る)。書体のファイルは配らない。画面に依存しない(絵にするのはTodayBanner.vue)。

import { DOT_SHAPES } from '../../data/dot-letters.mjs';

/** 札の色。元にしたドット絵のホームの色だけを使う。 */
export const DOT_COLORS = Object.freeze({ navy: '#1d303f', orange: '#f1a54d', cream: '#fffcf5', wisteria: '#d8d0ff', peach: '#fed4bb', wood: '#c8742f' });
const { navy: NAVY, orange: ORANGE, cream: CREAM, wisteria: WISTERIA, peach: PEACH, wood: WOOD } = DOT_COLORS;

/** 細い字(札の上の行と帯)と、大きな字の高さ。6字からの大きな字は17、シートの見出しは20。 */
export const SMALL = 's';
const bigSize = (text) => (text.length > 5 ? 17 : 22);
const HEADING = 20;
const rowsOf = (size) => (size === SMALL ? 18 : Number(size) + 8);

/** @type {Map<string, boolean[][]>} */
const opened = new Map();
/** 字の形を、段ごとの升の並びにする。 @param {string} key @returns {boolean[][] | null} */
function shape(key) {
  const packed = DOT_SHAPES[key];
  if (!packed) return null;
  if (!opened.has(key)) {
    const [width, hex] = packed;
    opened.set(key, hex.split(' ').map((row) => [...BigInt(`0x${row}`).toString(2).padStart(width, '0')].map((bit) => bit === '1')));
  }
  return opened.get(key) ?? null;
}

/** 形のない字(空白は除く)。札の言葉を足したときの確かめに使う。 @param {string} text @param {string | number} size */
export const missingLetters = (text, size) => [...new Set(text)].filter((letter) => letter !== ' ' && !DOT_SHAPES[`${size}${letter}`]);
/** 大きな字に使う形の大きさ。 @param {string} text */
export const bigLetterSize = bigSize;
export const HEADING_SIZE = HEADING;

/** 文字を並べた升。上下の空いた段は詰める。形のない字は飛ばす。 @param {string} text @param {string | number} size */
function letters(text, size) {
  /** @type {boolean[][]} */
  const lines = Array.from({ length: rowsOf(size) }, () => []);
  for (const letter of text) {
    const rows = letter === ' ' ? null : shape(`${size}${letter}`);
    if (!rows && letter !== ' ') continue;
    lines.forEach((line, index) => line.push(...(rows ? rows[index] : Array(size === SMALL ? 5 : Math.round(Number(size) / 3)).fill(false))));
  }
  const used = lines.flatMap((line, index) => (line.some(Boolean) ? [index] : []));
  return used.length ? lines.slice(used[0], /** @type {number} */ (used.at(-1)) + 1) : [[false]];
}

/**
 * 升の絵。gridは段ごとの色(空はnull)。
 * @typedef {{ width: number, height: number, grid: (string | null)[][] }} DotPicture
 * @param {number} width @param {number} height @returns {DotPicture}
 */
const blank = (width, height) => ({ width, height, grid: Array.from({ length: height }, () => Array(width).fill(null)) });
/** @param {DotPicture} picture @param {number} x @param {number} y @param {number} w @param {number} h @param {string} color */
function rect(picture, x, y, w, h, color) {
  for (let row = Math.max(0, y); row < Math.min(picture.height, y + h); row += 1) picture.grid[row].fill(color, Math.max(0, x), Math.max(0, Math.min(picture.width, x + w)));
}
/**
 * 形を、k倍の升で置く。rimは紺の縁の太さ。
 * @template T
 * @param {DotPicture} picture @param {T[][]} rows @param {number} x @param {number} y @param {number} k @param {string | ((value: T) => string)} color @param {number} [rim]
 */
function put(picture, rows, x, y, k, color, rim = 1) {
  rows.forEach((row, j) => row.forEach((on, i) => { if (on) rect(picture, x + (i - rim) * k, y + (j - rim) * k, (rim * 2 + 1) * k, (rim * 2 + 1) * k, NAVY); }));
  rows.forEach((row, j) => row.forEach((on, i) => { if (on) rect(picture, x + i * k, y + j * k, k, k, typeof color === 'function' ? color(on) : color); }));
}

/** 駒の升(面・字・側面)。 @param {string} name dragon(竜王戦)・king(名人戦) */
function koma(name) {
  const out = shape(`${name}out`) ?? [];
  const ink = shape(`${name}ink`) ?? [];
  const on = (i, j) => Boolean(out[j]?.[i]);
  return out.map((row, j) => row.map((filled, i) => (!filled ? '' : ink[j][i] ? NAVY : !on(i, j + 1) || !on(i, j + 2) || !on(i + 1, j) ? WOOD : PEACH)));
}

/** 札の色。橙は今日指す、生成りは待つ・指し終えた、藤色は延期と分身。 @type {Record<string, { color: string, footBack?: string }>} */
const LOOKS = Object.freeze({
  soon: { color: CREAM }, day: { color: ORANGE }, late: { color: WISTERIA }, last: { color: ORANGE }, done: { color: CREAM }, proxy: { color: WISTERIA, footBack: CREAM },
});
/** 対局の日の札の色は、棋戦の駒で変える(11-5)。名人戦は、藤色に王の駒。延期の藤色には駒が付かないので、見分けられる。 @type {Record<string, string>} */
const KOMA_COLORS = Object.freeze({ dragon: ORANGE, king: WISTERIA });

/**
 * 紺と橙の札。上の行・大きな字・下の帯を右でそろえる。残りの日数は、背景の山道と同じ四角の点を日数の分だけ並べる。
 * @param {{ kind: string, top: string, big: string, foot: string, days: number, marks: readonly boolean[], koma?: string }} banner today-words.mjsのtodayBanner
 * @returns {DotPicture}
 */
export function dotBanner({ kind, top, big, foot, days, marks, koma: piece = '' }) {
  const look = LOOKS[kind] ?? LOOKS.soon;
  const color = KOMA_COLORS[piece] ?? look.color;
  const { footBack = color } = look;
  const topRows = letters(top, SMALL);
  const bigRows = letters(big, bigSize(big));
  const footRows = letters(foot, SMALL);
  const left = piece ? 72 : 0;
  const bigWidth = bigRows[0].length * 2;
  const footWidth = footRows[0].length + 14;
  const starWidth = marks.length * 15;
  const picture = blank(Math.max(topRows[0].length, bigWidth, footWidth + days * 13 + starWidth) + left + 6, 94);
  const right = picture.width - 3;
  if (piece) put(picture, koma(piece), 2, 14, 2, (value) => value);
  put(picture, topRows, right - topRows[0].length, 3, 1, CREAM, 2);
  const bigTop = 24 + (22 - bigRows.length);
  put(picture, bigRows, right - bigWidth, bigTop, 2, color, 1);
  const y = bigTop + bigRows.length * 2 + 5;
  rect(picture, right - footWidth - 1, y - 1, footWidth + 3, 22, NAVY);
  rect(picture, right - footWidth, y, footWidth + 1, 20, footBack);
  footRows.forEach((row, j) => row.forEach((on, i) => { if (on) rect(picture, right - footWidth + 7 + i, y + Math.round((20 - footRows.length) / 2) + j, 1, 1, NAVY); }));
  for (let index = 0; index < days; index += 1) {
    const x = right - footWidth - 15 - index * 13;
    rect(picture, x, y + 5, 10, 10, NAVY);
    rect(picture, x + 1, y + 6, 8, 8, color === CREAM ? ORANGE : color);
  }
  marks.forEach((win, index) => {
    const x = right - footWidth - 4 - starWidth + index * 15;
    rect(picture, x - 1, y + 3, 14, 14, NAVY);
    rect(picture, x, y + 4, 12, 12, win ? ORANGE : WISTERIA);
    if (win) rect(picture, x + 3, y + 7, 6, 6, NAVY);
  });
  return picture;
}

/** シートの見出しの、ドットの字。 @param {string} text @returns {DotPicture} */
export function dotHeading(text) {
  const rows = letters(text, HEADING);
  const picture = blank(rows[0].length + 2, rows.length + 2);
  put(picture, rows, 1, 1, 1, ORANGE);
  return picture;
}
