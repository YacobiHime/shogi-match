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
