import type { DotPicture } from "../../core/home/dot-banner.mjs";

/** 1マスを何ピクセルで描くか(拡大しても縁がぼけないように)。 */
const CELL = 4;

/** ドットの絵(dot-banner.mjs)を、<img>で出せる絵にする。canvasが使えないときは空(読み上げの文は別にある)。 */
export function dotImage(picture: DotPicture): string {
  const canvas = document.createElement("canvas");
  canvas.width = picture.width * CELL;
  canvas.height = picture.height * CELL;
  const pen = canvas.getContext("2d");
  if (!pen) return "";
  picture.grid.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const color = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === color) end += 1;
      if (color) {
        pen.fillStyle = color;
        pen.fillRect(x * CELL, y * CELL, (end - x) * CELL, CELL);
      }
      x = end;
    }
  });
  return canvas.toDataURL();
}
