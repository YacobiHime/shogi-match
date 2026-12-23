// 解説の棋士が色紙に書く言葉(仮の言葉。直すときはここだけ)。設計はdocs/design/board-commentary-event-design.mdの6章。
// だれのものでもない熟語と、昔からの言い回しだけを置く。noteは言葉の意味を1文で(将棋の言葉に寄せる)。
// forは合う棋士: 特徴のid(core/world/player-character.mjsのTRAITS)、static(居飛車党)・ranging(振り飛車党)・both(どちらも指す)、
// attack(攻め)・defense(受け)・balance(どちらでもない)、any(だれでも)。

export const SHIKISHI_WORDS = Object.freeze([
  // 特徴・特殊能力に合う言葉
  { word: '金城鉄壁', note: '守りがとても堅いこと。攻めは、堅い玉から始まる。', for: ['endgame-defense', 'defense-master'] },
  { word: '一気呵成', note: '勢いに乗って、最後まで仕上げること。寄せは止まらない。', for: ['fast-attack'] },
  { word: '一刀両断', note: 'ためらわずに決めること。詰みが見えたら迷わない。', for: ['tsume', 'fast-attack'] },
  { word: '深謀遠慮', note: 'ずっと先まで考えて備えること。', for: ['deep-reading', 'demon-reading'] },
  { word: '熟慮断行', note: 'よく考えて、決めたら思いきって指す。', for: ['deep-reading', 'middle-strong'] },
  { word: '百戦錬磨', note: 'たくさん戦って鍛えられること。力勝負は経験がものを言う。', for: ['middle-strong'] },
  { word: '温故知新', note: '昔の棋譜から、新しい手を見つけること。', for: ['opening-study', 'research-demon'] },
  { word: '研鑽', note: '学びを深めて、みがき続けること。', for: ['opening-study', 'research-demon'] },
  { word: '知己知彼', note: '相手を知り、自分を知る。得意な相手ほど、よく調べる。', for: ['vs-ranging', 'vs-static'] },
  { word: '大局観', note: '盤の全体を見て、どちらへ進むかを決める力。', for: ['grand-view', 'wide-vision'] },
  { word: '千里眼', note: '遠くの駒の利きまで、よく見えていること。', for: ['wide-vision', 'clairvoyance'] },
  { word: '創意工夫', note: 'だれかの真似でない手を、自分で考え出すこと。', for: ['creative', 'myoshu'] },
  { word: '奇想天外', note: 'だれも思いつかないこと。妙手はそこから生まれる。', for: ['creative', 'myoshu'] },
  { word: '不撓不屈', note: '苦しい局面でも、心が折れないこと。', for: ['tenacious', 'comeback'] },
  { word: '起死回生', note: '負けそうな所から立て直すこと。', for: ['comeback', 'tenacious'] },
  { word: '大器晩成', note: '大きな器は、できあがるまでに時間がかかる。', for: ['late-bloom'] },
  { word: '威風堂々', note: '大きな舞台でも、いつもどおり堂々と指すこと。', for: ['big-stage'] },
  { word: '油断大敵', note: '気を抜くことが、いちばんの敵。自分への戒め。', for: ['careless', 'endgame-collapse', 'loose-when-ahead'] },
  { word: '初志貫徹', note: '初めに決めたことを、最後までやり通すこと。', for: ['loose-when-ahead', 'endgame-collapse'] },
  { word: '平常心', note: 'どんな勝負でも、ふだんと同じ心で指すこと。', for: ['big-stage-weak', 'balance'] },
  { word: '寸陰是競', note: '短い時間も惜しんで使うこと。秒読みになって思い出す言葉。', for: ['time-trouble'] },
  { word: '堅忍不抜', note: 'じっとがまんして、心を動かさないこと。', for: ['weak-defense', 'defense'] },
  // 居飛車党・振り飛車党に合う言葉
  { word: '正々堂々', note: '正面から向き合って戦うこと。', for: ['static'] },
  { word: '一意専心', note: '1つのことに、心を集めること。', for: ['static'] },
  { word: '着実', note: '1手ずつ、たしかに良くしていくこと。', for: ['static'] },
  { word: '日進月歩', note: '日ごとに進むこと。定跡も、毎日少しずつ変わる。', for: ['static', 'both'] },
  { word: '変幻自在', note: '思いのままに形を変えること。飛車はどこへでも振れる。', for: ['ranging', 'both'] },
  { word: '行雲流水', note: '雲や水のように、逆らわずに流れること。駒のさばきの心。', for: ['ranging'] },
  { word: '柔能制剛', note: 'しなやかなものが、強いものを受け流して勝つ。', for: ['ranging'] },
  { word: '臨機応変', note: 'その場に合わせて、いちばん良い形を選ぶこと。', for: ['ranging', 'both'] },
  // 攻め・受け・どちらでもない
  { word: '疾風迅雷', note: '風や雷のように速いこと。攻めは速さが命。', for: ['attack'] },
  { word: '勇往邁進', note: 'ひるまずに、前へ進むこと。', for: ['attack'] },
  { word: '電光石火', note: 'あっという間のこと。気づいたときには攻めが届いている。', for: ['attack'] },
  { word: '泰然自若', note: '何が起きても、落ち着いていること。', for: ['defense'] },
  { word: '不動心', note: '攻められても、動じない心。', for: ['defense'] },
  { word: '明鏡止水', note: 'くもりのない鏡や、静かな水のような心。', for: ['balance'] },
  { word: '虚心坦懐', note: '先入観を持たずに、盤に向かうこと。', for: ['balance'] },
  // だれにでも合う言葉
  { word: '一歩千金', note: '歩1枚が、千金の値打ちになることがある。', for: ['any'] },
  { word: '一局入魂', note: '1局ごとに、心をこめて指すこと。', for: ['any'] },
  { word: '継続', note: '続けること。それだけで力になる。', for: ['any'] },
  { word: '初心', note: '駒の動かし方を覚えた日の気持ち。', for: ['any'] },
  { word: '精進', note: '一つのことに、力をつくすこと。', for: ['any'] },
  { word: '感謝', note: '相手がいるから、将棋が指せる。', for: ['any'] },
  { word: '一期一会', note: '同じ局面には、二度と会えないかもしれない。', for: ['any'] },
  { word: '楽', note: '楽しむこと。楽しんでいる人は、強くなる。', for: ['any'] },
].map((item) => Object.freeze({ ...item, for: Object.freeze(item.for) })));

/** 物語の人物の言葉(仮。鍵はcore/events/ryuo/ryuo-story.mjsのHANANE・YOSHIHIKO)。 */
export const STORY_SHIKISHI_WORDS = Object.freeze({
  hanane: Object.freeze([
    Object.freeze({ word: '探究', note: '面白いと思ったことを、とことん調べること。' }),
    Object.freeze({ word: '無我夢中', note: '自分を忘れるくらい、打ちこむこと。' }),
    Object.freeze({ word: '一手一会', note: '同じ手でも、指すときの気持ちは毎回ちがう。' }),
  ]),
  yoshihiko: Object.freeze([
    Object.freeze({ word: '無窮', note: '終わりがないこと。将棋は、どこまで行っても分からない。' }),
    Object.freeze({ word: '一歩一歩', note: '近道をしないで、1つずつ進むこと。' }),
    Object.freeze({ word: '盤上無限', note: '9×9の盤の中に、限りない世界がある。' }),
  ]),
});
