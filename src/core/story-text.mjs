// ストーリー選択と選ぶカード(PickCard.vue)の言葉。カードは大会の画面も使うので、台本を読むstory-mode.mjsから分けておく
// (大会を開いただけで物語の台本を全部読まないように。docs/structure-review.mdの7-1)。

/** 画面の言葉(U:4 文言はまとめる)。案内の一文は、参考の画像と同じく丁寧な形にする。 */
export const STORY_TEXT = Object.freeze({
  title: 'ストーリー選択',
  intro: Object.freeze({
    main: 'メインストーリーの一覧です。読みたい話を選んでください。',
    sub: 'サブストーリーの一覧です。大会で見た場面を、もう一度読めます。',
  }),
  ribbon: Object.freeze({ soon: '準備中', locked: '未開放' }),
  read: '読んだ',
  readMark: '済',
  isNew: 'NEW',
});
