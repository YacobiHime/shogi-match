/**
 * 立ち絵の身長(cm。ユーザーの指定 2026-11-01)と、絵の中の体の範囲。
 * ノベルの場面(team-story.mjs)とホーム(docs/design/home-roadmap-design.mdの9-19)の両方が使う。ホームの最初のJSに台本を入れないため、ここに分けた。
 */
export const PORTRAIT_HEIGHT_CM = Object.freeze({ hanane: 147, momoka: 158 });

/** 全身の絵の高さと、髪の上の端(跳ねた1本の毛を除く)・足の下の位置(px。測った値)。 */
const PORTRAIT_BODY = Object.freeze({
  hanane: Object.freeze({ image: 2325, head: 28, foot: 2315 }),
  momoka: Object.freeze({ image: 2325, head: 56, foot: 2311 }),
});
const REFERENCE = 'momoka';

/**
 * 表情の絵が、いつもの絵とどれだけずれているか(px。imageは絵の高さ、x・yは体が右・下へずれている量。測った値)。
 * 百花の表情の絵は余白が少しずつ違い、そのまま替えると体が動いて見える。羽音の表情の絵はずれていない。
 * @type {Readonly<Record<string, Readonly<Record<string, { image: number, width: number, x: number, y: number }>>>>}
 */
const FACE_SHIFT = Object.freeze({
  momoka: Object.freeze({
    worried: Object.freeze({ image: 2340, width: 800, x: 17, y: 11 }),
    wry: Object.freeze({ image: 2308, width: 800, x: 16, y: -10 }),
  }),
});

/**
 * 表情の絵を、いつもの絵と体が重なるように置く値(ホームの大きな相棒。docs/design/home-roadmap-design.mdの9-22の5)。
 * heightはいつもの絵の高さに対する割合、x・yはその絵自身の幅・高さに対する割合。ずれていなければnull。
 * @param {string} who
 * @param {string} face
 * @returns {{ height: number, x: number, y: number } | null}
 */
export function homeFaceShift(who, face) {
  const shift = FACE_SHIFT[who]?.[face];
  if (!shift) return null;
  return { height: shift.image / PORTRAIT_BODY[/** @type {keyof typeof PORTRAIT_BODY} */ (who)].image, x: -shift.x / shift.width, y: -shift.y / shift.image };
}

/**
 * ホームで1人ずつ立つときの、絵の高さと上の位置(百花の絵の高さを1とした値)。
 * 百花と同じ1cmあたりの大きさにし、足の下を同じ床にそろえる(画像の余白が違うので、画像の高さではなく体の高さで合わせる)。
 * 1人ずつ立つので、ノベルの場面のように差を縮めず、実際の身長差を出す。知らない人は百花と同じ。
 * @param {string} who
 * @returns {{ height: number, top: number }}
 */
export function homePortraitPlacement(who) {
  const id = /** @type {keyof typeof PORTRAIT_BODY} */ (who in PORTRAIT_BODY ? who : REFERENCE);
  const base = PORTRAIT_BODY[REFERENCE];
  const body = PORTRAIT_BODY[id];
  const perCm = (base.foot - base.head) / base.image / PORTRAIT_HEIGHT_CM[REFERENCE];
  const height = (perCm * PORTRAIT_HEIGHT_CM[id] * body.image) / (body.foot - body.head);
  return { height, top: base.foot / base.image - (height * body.foot) / body.image };
}
