// 大盤解説会の、会場のお客さんの一言とやこび姫の一言(仮の言葉。直すときはここだけ)。
// 設計はdocs/design/board-commentary-event-design.mdの4章・5章。物語の台詞ではない、ふだんの短い一言。
// ownは癖のとおりに選んで当てたとき、hitはほかの手で当てたとき、missは外れたとき。責めない・悔しがりすぎない。

export const HALL_GUEST_LINES = Object.freeze({
  'a-sora': Object.freeze({
    own: Object.freeze(['やっぱり、ここは攻めだよね', '玉に近いほうだと思った']),
    hit: Object.freeze(['攻めたい気持ち、がまんしてよかった', 'お、当たった']),
    miss: Object.freeze(['攻めたかったなあ', '次も玉をねらいます']),
  }),
  'a-riku': Object.freeze({
    own: Object.freeze(['取れる駒は、まず取る', 'ほら、取ったでしょ']),
    hit: Object.freeze(['今のは取らないほうだと思った', '当たった、当たった']),
    miss: Object.freeze(['取らないんだ……', '取りたくなるんだけどな']),
  }),
  'a-yui': Object.freeze({
    own: Object.freeze(['読みどおりでした', 'ここはこの一手だと思います']),
    hit: Object.freeze(['読みどおりでした', '本筋の手ですね']),
    miss: Object.freeze(['そんな手があるんですね', '帰ったら並べ直します']),
  }),
  'a-takumi': Object.freeze({
    own: Object.freeze(['前に出る手が好きなんだ', '行けると思ったら行く']),
    hit: Object.freeze(['たまには引いて考えました', '当たった、うれしい']),
    miss: Object.freeze(['前に行くと思ったのにな', '次も前に出ます']),
  }),
  'a-okajima': Object.freeze({
    own: Object.freeze(['大駒は動いてこそだよ', '飛車と角を見ていれば分かる']),
    hit: Object.freeze(['道場に40年通ったかいがあった', '小駒も見てるんだよ、これでも']),
    miss: Object.freeze(['大駒が泣いてるよ', 'いやあ、プロは違うね']),
  }),
  'a-midori': Object.freeze({
    own: Object.freeze(['まず玉のまわりを固めないとね', 'あわてない、あわてない']),
    hit: Object.freeze(['サークルのみんなに自慢しなくちゃ', '今日はさえてるわ']),
    miss: Object.freeze(['あら、強気なのね', '私なら一回受けておくわ']),
  }),
  'a-sugimoto': Object.freeze({
    own: Object.freeze(['持ち駒は打つためにある', '詰将棋で鍛えた手です']),
    hit: Object.freeze(['盤の駒も使わないとね', '詰将棋より先に解けました']),
    miss: Object.freeze(['打ちたくなるのは、くせですね', 'まだ温存ですか']),
  }),
  'a-noguchi': Object.freeze({
    own: Object.freeze(['歩の使い方が、いちばん大事なの', '教室でも、いつも歩から教えるのよ']),
    hit: Object.freeze(['生徒さんにも話してあげましょう', 'あら、当たったわ']),
    miss: Object.freeze(['歩では間に合わなかったのね', '次の教室の宿題にするわ']),
  }),
});

/** 3問目と終局の抽選の1行({name}は当たった人、{n}は抽選に入った人数、{kishi}は解説の棋士)。 */
export const HALL_DRAW_TEXT = Object.freeze({
  drawing: '当てた{n}人の中から、{kishi}が1人を選びます…',
  drawingOne: '当てた人に、{kishi}の色紙です…',
  winner: '色紙は{name}さんへ',
  nobody: '当てた人がいなかったので、色紙は次の会へ',
  end: '終局です。ここまでに当てた人の中から、色紙を1枚',
});

/** 色紙が当たったときの、やこび姫の一言。perfectは3問とも当てたとき。 */
export const SHIKISHI_LINES = Object.freeze({
  perfect: '3問とも当てちゃった！ 抽選なしで、あなたの色紙だよ！',
  draw: '抽選で、あなたに決まったよ！',
  only: '当てたのは、あなただけ！ 色紙をもらえるよ！',
});
