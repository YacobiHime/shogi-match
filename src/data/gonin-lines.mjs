/**
 * 五人抜きの言葉(docs/design/gonin-nuki-design.mdの3・4章)。相手の名前・くせの説明・札の説明・結果の1行。
 * どれも仮の言葉(人物の名前と台詞は、あとで決める)。直すときはこのファイルだけ。負けても責めない。
 */

/**
 * 相手。nameは仮の呼び名、habitはくせ、tipは始めの一言(くせの利用の仕方)、shortは印の欄の短い名前。
 * @type {Readonly<Record<string, { name: string, short: string, habit: string, tip: string }>>}
 */
export const GONIN_RIVAL_WORDS = Object.freeze({
  check: { name: '王手が好きな人', short: '王手', habit: '王手ができるなら、かけてくる', tip: '王手に飛び出した駒をいただいちゃおう！' },
  grab: { name: '何でも取る人', short: '取る', habit: '取れる駒は、損でも取る', tip: 'わざと取らせて、できた隙に寄せよう！' },
  major: { name: '大駒が命の人', short: '逃げる', habit: '飛車と角が狙われたら、必ず逃げる', tip: '飛車や角を追い回して手を稼ごう！' },
  swing: { name: '大駒好きの人', short: '大駒', habit: '飛車と角ばかり動かす', tip: '相手の金銀が遊んでるかも！ そこを狙おう！' },
  drop: { name: 'すぐ打つ人', short: '打つ', habit: '持ち駒を、すぐ使ってしまう', tip: '相手の持ち駒が尽きるまで粘ろう！' },
  guard: { name: '受けばかりの人', short: '受け', habit: '玉のまわりを固める', tip: '攻めてこないから、じっくり準備しよう！' },
  forward: { name: '下がらない人', short: '前へ', habit: '駒を後ろへ引かず、前へ出てくる', tip: '前に出た駒の後ろが空くよ！' },
  boss: { name: '大将', short: '大将', habit: 'くせがない。いちばん強い', tip: 'いよいよ大将だよ！ ここまで来たあなたなら大丈夫！' },
});

/**
 * 札。nameは札の名前、effectは効き目、costは不利(なければ空)。
 * @type {Readonly<Record<string, { name: string, effect: string, cost: string }>>}
 */
export const GONIN_CARD_WORDS = Object.freeze({
  pawn: { name: '歩を3枚', effect: '相手の歩が3枚まで、あなたの持ち駒に', cost: '' },
  lance: { name: '香を1枚', effect: '相手の香が1枚、あなたの持ち駒に', cost: '' },
  knight: { name: '桂を1枚', effect: '相手の桂が1枚、あなたの持ち駒に', cost: '' },
  silver: { name: '銀を1枚', effect: '相手の銀が1枚、あなたの持ち駒に', cost: '使う局は、閃きと待ったなし' },
  gold: { name: '金を1枚', effect: '相手の金が1枚、あなたの持ち駒に', cost: '使う局は、閃きと待ったなし' },
  hint: { name: '閃きを2回', effect: 'その局の閃きが2回ふえる', cost: '' },
  undo: { name: '待ったを3回', effect: 'その局の待ったが3回ふえる', cost: '' },
  sight: { name: '狙いが見える', effect: '相手の次の狙いが、点線で見える', cost: '' },
  stake: { name: '背水', effect: '次に勝つと、3枚から2枚もらえる', cost: 'いまは札をもらわない' },
});

/** 駒の呼び名(「相手に香がない」)。 */
export const GONIN_PIECE_NAMES = Object.freeze({ P: '歩', L: '香', N: '桂', S: '銀', G: '金' });

export const GONIN_TITLE = '五人抜き';

export const GONIN_TEXT = Object.freeze({
  rule: ['終盤だけの5連戦だよ！ 相手には1人ずつクセがあるんだ。', '勝つと札を1枚ゲット！ どの相手に使うかはあなた次第。負けたら1人目からだよ！'],
  /** @param {number} wins */
  count: (wins) => `${wins}人抜き`,
  /** 1人目に負けたとき。0人とは言わない。 */
  first: '1人目が手ごわかった',
  cleared: '五人抜き！',
  clearedSub: '大将を破った',
  clean: '札を1枚も使わずに、五人抜き！',
  best: '自己最多！',
  /** @param {string} piece */
  noPiece: (piece) => `相手に${piece}がない`,
  /** 元の対局(盤の下)。 @param {{ game: string, ply: number }} start */
  from: ({ game, ply }) => `${game}の${ply}手目から`,
});
