// 気づきにくい好手をほめる、やこび姫の一言(docs/design/magic-move-design.mdの12章)。いつ言うかはsrc/core/coach/found-move.mjsで決める。

/** ほめる一言。1局のうちで同じ言葉を続けない。小さいスマホの吹き出し(2行)に収める。 */
export const FIND_LINES = Object.freeze([
  (/** @type {string} */ label) => `${label}、すごい発見だね！ パッと目につかない好手だよ！`,
  (/** @type {string} */ label) => `おおっ、${label}に目が届いたね！ 隠れた好手を見つけたよ！`,
  (/** @type {string} */ label) => `${label}を選ぶなんてお見事！ 気づきにくい一手だったね！`,
]);
