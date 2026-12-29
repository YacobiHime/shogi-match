// 気づきにくい好手をほめる、やこび姫の一言(docs/design/magic-move-design.mdの12章)。いつ言うかはsrc/core/coach/found-move.mjsで決める。

/** ほめる一言。1局のうちで同じ言葉を続けない。小さいスマホの吹き出し(2行)に収める。 */
export const FIND_LINES = Object.freeze([
  (/** @type {string} */ label) => `${label}、よく見つけたね！ なかなか気づけない好手だよ！`,
  (/** @type {string} */ label) => `${label}が見えてたんだね！ 見落としやすい好手だよ！`,
  (/** @type {string} */ label) => `${label}に気づくなんてすごい！ これ、いい手だよ！`,
]);
