// 感想戦で、負けた相手が教えてくれる1文と、手元に残る覚え書き(docs/design/opponent-memory-design.mdの8章と11章)。
// どれも仮の言葉で、ユーザーが書き換えられる。{n}は手数、{move}は最善手、{tesuji}は手筋の名前。
// 責める言葉(「大悪手」「負けた原因」)は使わない。

/** 相手の1文。口調は core/match/match-presence.mjs の opponentVoice の分け方。mateは、詰みを逃した局面のとき。 */
export const LESSON_LINES = Object.freeze({
  balance: { move: '{n}手目に{move}と指されたら、こちらが困っていました', mate: '{n}手目で詰みがありましたね。冷や汗が出ました' },
  attack: { move: '{n}手目の{move}がいちばん怖かったです。あれで攻めが止まるところでした', mate: '{n}手目、自玉に詰みがありましたね。攻めに夢中で冷や汗が出ました' },
  defense: { move: '{n}手目に{move}と指されたら、受けがなかったと思います', mate: '{n}手目に詰みがありましたね。受け切れず、冷や汗ものでした' },
  disciple: { move: '先生、{n}手目の{move}がすごく嫌でした。あれなら負けでした', mate: '先生、{n}手目に詰みがありました。本当にひやっとしました' },
  // 羽音と善彦の台詞は、ユーザーが書く。空のあいだは、下の語り手の文を出す。書いたら、その文を台詞として出す。
  hanane: { move: '', mate: '' },
  yoshihiko: { move: '', mate: '' },
});
/** 台詞がまだない人の、語り手の文。 */
export const LESSON_NARRATION = Object.freeze({ move: '{n}手目、{move}なら、相手が困る局面だった。', mate: '{n}手目、相手の玉に詰みがあった。' });

/** 覚え書き。次の対局でも使える言葉にする。 */
export const LESSON_NOTES = Object.freeze({
  'missed-mate': '詰みがあった。終盤は、王手から考える',
  'allowed-mate': '終盤は、自分の玉から見る',
  'left-free': '動かす前に、離れる駒を見る',
  'missed-free': '相手が指したら、浮いた駒を探す',
  tesuji: '{tesuji}の形を探す',
  opening: '序盤の分かれ目は、{move}だった',
  middle: '中盤の分かれ目は、{move}だった',
  ending: '終盤の分かれ目は、{move}だった',
});

const fill = (/** @type {string} */ template, /** @type {Record<string, string | number>} */ values) => template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));

/**
 * 感想戦の言葉。
 * @param {{ kind: string, tesuji?: string, ply: number }} point
 * @param {{ voice: string, move: string }} options
 * @returns {{ text: string, spoken: boolean, note: string }} spokenは、相手の台詞か(偽なら語り手の文)
 */
export function lessonWords(point, { voice, move }) {
  const values = { n: point.ply, move, tesuji: point.tesuji ?? '' };
  const form = point.kind === 'missed-mate' ? 'mate' : 'move';
  const line = (LESSON_LINES[voice] ?? LESSON_LINES.balance)[form];
  return { text: fill(line || LESSON_NARRATION[form], values), spoken: Boolean(line), note: fill(LESSON_NOTES[point.kind] ?? LESSON_NOTES.middle, values) };
}
