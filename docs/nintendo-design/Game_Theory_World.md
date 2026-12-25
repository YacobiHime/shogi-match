# ほかの会社と作り手のゲーム論

最終更新: 2026-12-25

`Game_Nintendo_Design.md`は桜井政博氏・宮本茂氏・岩田聡氏などの考えを中心にまとめています。この文書は、それ以外の会社と作り手の考えを集めたものです。新しい遊びを考えるときに読みます。
コミットと設計文書では`W:章`で参照します（例: `(W:3 負けを進みに変える)`）。

- 「　」と" "は、記事にある言葉です。それ以外は要約です。
- 番号`[1]`は9章の出典です。記事を開いて読んだものと、検索の要約だけを見たものを分けています。検索の要約だけのものは`[要約]`と書き、設計の根拠の中心にはしません。
- 1人の作り手の発言を、会社全体の決まりとして扱いません。ホヨバースは『崩壊：スターレイル』の1人のデザイナーの話、Yostarは同社が日本で運営する『ブルーアーカイブ』の開発元（NEXON Games）の話だけが見つかりました。
- 桜井政博氏の考えは`D:`にあるので、ここでは2026年1月の記事の1点だけを足します（7章）。

## 1. 選ぶことを面白くする

- **面白い決断の条件**（シド・マイヤー、『シヴィライゼーション』）[1]: 得るものと失うものがある・その時の状況で答えが変わる・あとまで効く・判断の材料が見えている。いつも同じものを選べばよい、あるいはどれでも同じなら、面白い決断ではない。決めたらすぐ、音や文字で手応えを返す。
- **何もしない選択肢を置かない**（『Slay the Spire 2』）[2]: "avoid having any options where you simply do nothing and pass through"。
- **使う時を選ばせる**（『崩壊：スターレイル』）[3]: 必殺技は順番の外で使える。すぐ使うか、ここぞまで取っておくかを選べる。
- **降りることも判断にする**（『MARVEL SNAP』）[4][5]: 賭けを倍にする「スナップ」は、バックギャモンの倍賭けのさいころが元。降りるのは"a considered decision to minimize loss"。9通り試して、いちばん単純な形に絞った。
- **選ばれ方を数える**（『Slay the Spire』）[6]: 選ばれる頻度と、勝った組に入っている頻度の両方を見て直す。だれも選ばないものは"basically not a card in our game"。

**このゲームでは**: 将棋の1手がすでに面白い決断である。足りないのは、対局の前（どの作戦でこの相手に向かうか）と、終わりぎわ（助けを残すか手放すか）の決断。

## 2. 相手の考えが見える

- **狙いを先に見せる**（『Into the Breach』）[7][8]: 敵が次にどこを攻撃するかが、いつも見えている。伝わりにくい武器や攻撃は、面白くても削った。"we would sacrifice cool ideas for the sake of clarity every time"。
- **納得できる負け**（宮崎英高、フロム・ソフトウェア）[9]: "they can understand why they were killed in an instance, and it feels justified"。難しいゲームはよいが、不公平なゲームは信じない。
- **賢すぎる相手は疑われる**（シド・マイヤー）[10]: 相手の動きがあまりに良いと、遊ぶ人は「のぞき見している」と感じる。理由の見えない不利は、狙い撃ちに見える。

**このゲームでは**: やこび姫が相手の狙いを点線の矢印で教える（出る場面は限っている）。相手が強く見えた理由（研究してきた、得意の形だった）は、対局の前にも後にも出ない。

## 3. 負けを進みに変える

- **負けると話が進む**（『Hades』）[11][12]: 倒れるたびに拠点へ戻り、そこでの会話が進む。会話は、たくさん用意した中から今の状況に合うものが選ばれる。"Take the sting out of failure"。使った時間が無駄に感じられないようにする。
- **失うものを軽くする**（『Into the Breach』）[8]: 戦いが終わると機体は全部直り、修理のお金もかからない。負けの条件は別の1つに絞る。
- **言葉を替える**（『MARVEL SNAP』）[4]: 降りた人には「You Lose!」でなく"Escaped!"と出す。
- **取り返しがつく**（堀井雄二、『ドラゴンクエスト』）[13]: ローグは全部なくなるが、ドラクエは持ち物を残す方へ向かった。「取り返しがつかないゲームと思われるのは困りますから」。

**このゲームでは**: 振り返り・もう一局・節目の場面がある。竜王戦や名人戦で負けたとき、**負けた人だけが手に入れるもの**はまだない。

## 4. 伝統の盤のゲームを作り変える

- **変えるのは1か所だけ**（『Really Bad Chess』、ザック・ゲージ）[14]: 盤と駒の動きは残し、駒の配分だけを崩した。チェスは覚えるのが大変で、力の差があると面白くない、という不満から始まった。
- **偏りを難しさの段にする** [14]: 駒の点数の合計で盤を作り、段が低いと自分の駒が多く、真ん中で同じ、高いと相手が多い。
- **判断できる運にする**（『MARVEL SNAP』）[5]: 決める前に見える運と、決めた後に出る運を分けて考える。前に見える運は、考える材料になる。
- **だれでも知っている見た目を借りる**（『Balatro』）[15]: ポーカーの見た目と言葉は、みんなが知っているから使った。特別な札の説明は短く保つ。
- **短く終える**（『MARVEL SNAP』）[4][5]: 1局は数分、6ターン、12枚。

**このゲームでは**: 今週のお祭りが、決まりを1つだけ変える形になっている。1局ごとに自分で有利と不利を選び、続きの局へ持ち越す遊びはない。

## 5. 相手と相棒を「覚えていてくれる人」にする

- **相手が前の戦いを覚えている**（『シャドウ・オブ・モルドール』の宿敵、マイケル・デ・プラーター）[16][17]: 出発点の問いは"How can we make narrative out of the gameplay?"（遊びから物語を作るには）。1人用のゲームに、対戦の仕返しの気持ちを持ち込んだ。スポーツのシーズンで自然に生まれる物語が手本。はじめはもっと多くの数値があったが、削った [18]。
- **積み重ねた思い出が好きにさせる**（『ブルーアーカイブ』）[19]: 開発者は自分のいちばん好きな人物の理由を「これまでこのキャラクターと積み重ねてきた思い出があるから」と話している。愛されてきた所は変えず、運営は「庭園を手入れするようなもの」。更新のあとの反応を見るのが、作る支えになる [20]。
- **性格を遊び方に写す**（『崩壊：スターレイル』）[21]: 「キャラクターを実際に使う体験と、その人物の魅力がつながるようにしたいと考えています。」
- **見守る楽しみ**（『ウマ娘』、石原章弘）[22]: 「勝敗を見守ってハラハラするレース」。元には、応援したい、見守りたいという気持ちがある。

**このゲームでは**: 羽音だけは、直前の勝ち負けで言葉が変わる。ほかの棋士は、何度当たっても初めてのように指す。相棒は言葉が違うが、助け方は同じ。

## 6. 入口と期待

- **わかった気になってもらう**（堀井雄二）[23]: 「わからせるんじゃなくて、わかった気にさせることが大事」。要る事だけを先に伝え、細かい事は遊びながら。「レールは敷くけど、安心して脱線できる」。
- **「こうしたら、こうなりそう」を作る** [24]: 期待が生まれると、人は自分から動く。
- **作り手が簡単と思うくらいがちょうどいい** [13]。いちばん怖いのは「黙って去って行かれること」[24]。
- **初めは簡単に、やり込めば奥深く**（『崩壊：スターレイル』）[25]。
- **退屈の方をこわがる**（マーク・ローズウォーター、『マジック：ザ・ギャザリング』）[26]: "Be more afraid of boring your players than challenging them"。全員にほどほどに好かれるものより、だれかが大好きなものを作る。

**このゲームでは**: 入口（育つ景色・つぎはこれ）は手を入れたばかり。新しい遊びを足すときに、1行で「どうなりそうか」が伝わるかを見る。

## 7. 日常と本番、遊ぶ人の負担

- **ふだんと本番のリズム**（『ペルソナ』、橋野桂）[27]: 「その学園生活のリズム感が、ゲームプレイのリズム感になるかな」。1年の予定に何を入れるかを自分で選ぶから、行動に納得がある。
- **飛ばしてよい所は飛ばせる**（『栄冠クロス』）[28]: 勝てる相手の試合は、采配を飛ばして進められる。卒業するときに思い入れが残るようにする。
- **重い遊びは少しずつ**（『ブルーアーカイブ』）[19]: 難しい遊びは「年に2、3個ほど、慎重に追加する方針」。軽く遊ぶ人を、重く遊ぶ人に変えようとしない。
- **駆け引きだけではない**（桜井政博、2026年1月）[29]: 「ゲームの魅力や面白さというのは決して「駆け引き」だけではないです」。

**このゲームでは**: 棋士の1年と師匠の1年が、この形をしている。入口はもう多いので、新しい遊びは今ある画面の中に足す方を先に考える。

## 8. 研究で分かっていること、分かっていないこと

- **自己決定理論** [30]: 自分で選べる・できると感じる・人とつながる、の3つが満たされるほど、楽しさと続けたい気持ちが高い。4つの研究で示したとしている。宿敵の仕組みは、この3つで設計を整理した [16]。
- **終わり方の効き目は、思うほど確かではない** [31][要約]: ゲームの並びを変える実験では、難しさの記憶は変わったが、面白さと「またやりたい」は、はっきりしなかった。後の論文は、8つの条件のうち1つだけだったと書いている。終わりの演出を足すだけで面白くなる、とは考えない。

## 9. 出典

記事を開いて読んだもの（読み取りの道具で要点と引用を抜き出した）。

| 番号 | 記事 |
| --- | --- |
| 1 | Sid Meierの「面白い決断」（GDC 2012）<https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions> |
| 2 | Slay the Spire 2の出来事の作り直し <https://www.pcgamesn.com/slay-the-spire-2/events-redesign> |
| 3 | 崩壊：スターレイル、安承男氏（TechRadar）<https://www.techradar.com/gaming/how-honkai-star-rail-rejuvenated-turn-based-rpgs-with-the-feel-of-action-games> |
| 4 | MARVEL SNAPの設計（Apple）<https://developer.apple.com/news/?id=sosm2p7q> |
| 5 | Ben Brode氏の講演のまとめ <https://mobilegamer.biz/second-dinners-ben-brode-reveals-marvel-snaps-recipe-for-success-literally/> |
| 6 | Slay the Spireの数字の使い方 <https://gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder> |
| 7 | Into the Breachの画面の設計 <https://gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-> |
| 8 | Into the Breachの失敗の扱い <https://www.gamedeveloper.com/design/reimagining-failure-in-strategy-game-design-in-i-into-the-breach-i-> |
| 9 | 宮崎英高氏、難しさの考え（2024年）<https://gameinformer.com/interview/2024/06/24/from-softwares-hidetaka-miyazaki-discusses-the-studios-approach-to-difficulty> |
| 10 | Sid Meierの「ゲームの心理」（Kotakuの記事）<https://kotaku.com/civilization-creator-explains-why-everything-game-devs-5492078> |
| 11 | Hadesの物語と繰り返す死 <https://gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death> |
| 12 | Greg Kasavin氏の話 <https://inlander.com/culture/hades-writer-greg-kasavin-on-how-he-made-video-game-deaths-drive-a-feel-good-story-22725237> |
| 13 | 堀井雄二氏（2026年8月）<https://www.famitsu.com/article/202608/78518> |
| 14 | Really Bad Chess <https://gamedeveloper.com/design/how-zach-gage-breaks-all-of-the-rules-in-i-really-bad-chess-i-> |
| 15 | Balatroの作者の話 <https://www.gameinformer.com/interview/2024/03/21/balatro-was-almost-called-joker-poker-and-other-details-from-its-creator> |
| 16 | 宿敵の仕組みと自己決定理論（Gamasutraの抜粋）<https://selfdeterminationtheory.org/gamasutra/> |
| 17 | 宿敵の仕組みとスポーツ <https://www.pcgamer.com/shadow-of-mordors-nemesis-system-inspired-by-multiplayer-sports> |
| 18 | 宿敵の仕組みで削ったもの <https://www.gameinformer.com/b/news/archive/2015/01/20/shadow-of-mordor-s-nemesis-system-was-once-a-bit-more-complicated.aspx> |
| 19 | ブルーアーカイブの開発者の話 <https://news.denfaminicogamer.jp/interview/250428b>・<https://automaton-media.com/articles/newsjp/bluearchive-20240725-303149/>・<https://www.famitsu.com/article/202407/12098>・<https://www.invenglobal.com/articles/22852/kim-yong-ha-kim-ji-hoon-life-is-ultimately-a-gachayou-just-have-to-keep-pulling> |
| 20 | ブルーアーカイブの開発者の話（2026年6月）<https://www.4gamer.net/games/915/G091533/20260617004/> |
| 21 | 安承男氏（ファミ通、2026年11月）<https://www.famitsu.com/article/202611/93655> |
| 22 | 石原章弘氏（2017年）<https://www.famitsu.com/news/201703/30130054.html> |
| 23 | 堀井雄二氏（2018年）<https://realsound.jp/tech/2018/12/post-292440.html> |
| 24 | 堀井雄二氏（2009年）<https://www.itmedia.co.jp/news/article/0909/03/1090903106/> |
| 25 | 安承男氏（電撃オンライン、2026年11月）<https://dengekionline.com/article/202611/93665> |
| 26 | Mark Rosewater氏の20の教訓・3回目 <https://magic.wizards.com/en/news/making-magic/twenty-years-twenty-lessons-part-3-2016-06-13> |
| 27 | 橋野桂氏（2019年。3ページ）<https://news.denfaminicogamer.jp/projectbook/191030a> |
| 28 | 栄冠クロスの開発者（2023年）<https://www.famitsu.com/news/202309/22317253.html> |
| 29 | 桜井政博氏（2026年1月）<https://www.sakigake.jp/news/article/20260109EN0005/> |
| 30 | 自己決定理論とゲーム <https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/> |

検索の要約だけを見たもの（本文は未読）。

| 番号 | 記事 |
| --- | --- |
| 31 | Gutwinほか、ピーク・エンドの実験（CHI 2016）<https://dx.doi.org/10.1145/2858036.2858419> |

開けなかったもの: ホヨバースの英語の記事4本、Shotgun Kingの作者の話、Gutwinの論文の本文、惜しい負けの実験、宿敵の仕組みのGameSpotの記事。
