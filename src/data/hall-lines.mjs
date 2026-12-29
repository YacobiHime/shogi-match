// 大盤解説会の、会場のお客さんの一言とやこび姫の一言(仮の言葉。直すときはここだけ)。
// 設計はdocs/design/board-commentary-event-design.mdの4章・5章。物語の台詞ではない、ふだんの短い一言。
// ownは癖のとおりに選んで当てたとき、hitはほかの手で当てたとき、missは外れたとき。責めない・悔しがりすぎない。

export const HALL_GUEST_LINES = Object.freeze({
  'a-sora': Object.freeze({
    own: Object.freeze(['やっぱりここは攻めだよね！', '玉に近い手だと思ったんだ']),
    hit: Object.freeze(['攻めたい気持ちをこらえてよかった！', 'おっ、当たったよ！']),
    miss: Object.freeze(['攻めたかったのになあ', '次こそ玉をねらうぞ']),
  }),
  'a-riku': Object.freeze({
    own: Object.freeze(['取れる駒はまず取るんだよ', 'ほらね、取ったでしょ']),
    hit: Object.freeze(['ここは取らない手だと思ったんだ', 'やった、当たったよ']),
    miss: Object.freeze(['えっ、取らないんだ……', 'つい取りたくなるんだけどな']),
  }),
  'a-yui': Object.freeze({
    own: Object.freeze(['読みどおりの一手でした', 'ここはこの手しかないと思いました']),
    hit: Object.freeze(['読みどおりでしたね', 'やっぱり本筋の手ですね']),
    miss: Object.freeze(['そんな手があったんですね', '帰って棋譜を並べ直します']),
  }),
  'a-takumi': Object.freeze({
    own: Object.freeze(['前に出る手が好きなんだよね', '行けそうなら行くしかない！']),
    hit: Object.freeze(['たまには引いて考えてみたんだ', '当たった、うれしいな']),
    miss: Object.freeze(['前に出ると思ったのになあ', '次も前向きに読むぞ']),
  }),
  'a-okajima': Object.freeze({
    own: Object.freeze(['大駒は動かしてナンボだよ', '飛車と角を見てりゃ分かるんだ']),
    hit: Object.freeze(['道場に40年通ったかいがあったよ', '小駒もちゃんと見てるんだよ']),
    miss: Object.freeze(['大駒が泣いてるぞ', 'いやあ、プロの目は違うね']),
  }),
  'a-midori': Object.freeze({
    own: Object.freeze(['まず玉の周りを固めないとね', '慌てない、慌てない']),
    hit: Object.freeze(['サークルのみんなに自慢しようっと', '今日はなんだか冴えてるわ']),
    miss: Object.freeze(['あら、ずいぶん強気なのね', '私なら一手受けておくわ']),
  }),
  'a-sugimoto': Object.freeze({
    own: Object.freeze(['持ち駒は打ってこそ活きますよ', '詰将棋で鍛えた手です']),
    hit: Object.freeze(['盤上の駒も使わないとね', '詰将棋より早く見えました']),
    miss: Object.freeze(['すぐ打ちたくなるのは癖ですね', 'まだ温存するんですね']),
  }),
  'a-noguchi': Object.freeze({
    own: Object.freeze(['歩の使い方がいちばん大切なのよ', '教室でもいつも歩から教えるの']),
    hit: Object.freeze(['生徒さんにも話してあげなくちゃ', 'あら、当たったわね']),
    miss: Object.freeze(['歩では間に合わなかったのね', '今度の教室の宿題にしましょう']),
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
  perfect: '3問ぜんぶ当てちゃった！ 抽選なしで色紙ゲットだよ！',
  draw: 'やったね、抽選であなたに決まったよ！',
  only: '当てたのはあなただけ！ 色紙をもらえるよ！',
});
