# 台本を直接書き直すAIへの指示書

この文書は、エディターの中でこのリポジトリを直接編集するAIに、ノベルの台本198本を書き直してもらうためのものです。

**使う人へ**: 一度にたくさん書かせると後半が雑になりやすいので、「3本書く」と「読み返して直す」を分けて頼みます。**毎回、新しい会話で始めます**（前の会話の言い回しを引きずらず、読み返すときも初めて読む目になるため）。続きの場所は、7章のチェックで分かります。

書いてもらうとき:

```
docs/guide/novel-rewrite-agent.md を最後まで読んで、その指示に従ってください。
今回は「書く回」です。7章のいちばん上の、まだ`[ ]`のある組から、上から3本だけ書き直して、止まって報告してください。
```

読み返して直してもらうとき（下書きが3〜6本たまったら）:

```
docs/guide/novel-rewrite-agent.md を最後まで読んで、その指示に従ってください。
今回は「読み返す回」です。7章の`[~]`の台本を上から6本まで読み返して直し、止まって報告してください。
```

「3本」「6本」は、出来を見て変えてかまいません。直してほしい所があれば、読み返す回の文に書き足します。

---

ここからは、書き直すAIへの指示です。

# 1. あなたの仕事

将棋ゲーム「将棋日々」の会話の場面を、あなたの感性で大きく書き直してください。

使う人は、いまの台本よりあなたの日本語の文章が好みで、この仕事を頼んでいます。**もとの台本は「どんな場面か」を知るための下書きです。** 文章を直すのではなく、同じ場面をあなたならどう書くかで、白紙から書いてください。もとの言い回しを残す必要はありません。

任せること: 話の運び、話題、しぐさや小道具、場面の切り取り方、間の取り方、題名、背景、表情と演出、`summary`。もとにないやり取りや小さな出来事を足しても、もとの話題を捨ててもかまいません。

お願いは2つだけです。人物がその人らしいことと、場面が短いこと（対局の合間に30秒ほどで読む）。

# 2. 触ってよいファイル

- 編集してよいのは、`src/story/scenes/`の中の、いま担当している組の`.md`と、この文書の7章のチェックだけです。
- 次のことはしません。
  - コード（`.mjs`・`.ts`・`.vue`・`.css`）・テスト・設定・ほかの文書の編集。検査やテストが落ちても、コードやテストのほうを直して通さない。
  - 台本のファイルを作る・消す・名前を変える。
  - `git commit`・`git push`・`git reset`・`git checkout`・`git stash`・デプロイ。`AGENTS.md`に「コミットしてpushする」とありますが、この作業では行いません。差分は使う人が読んで決めます。
- `src/story/scenes/sample-direction.md`は見本なので書き直しません。

# 3. 進め方

仕事は「書く回」と「読み返す回」に分かれています。どちらの回かは、使う人の文にあります。書いていなければ「書く回」です。**頼まれた本数を超えて進みません。** 早く終わらせることより、1本ずつの出来を大事にしてください。

7章の印: `[ ]`はまだ、`[~]`は下書きができた、`[x]`は読み返しまで済んだ。

どちらの回も、始める前に`docs/guide/characters.md`と`docs/guide/novel-authoring-guide.md`の5章・10章を読みます。一括の置き換えや、スクリプトで文章を作ることはしません。

## 書く回（1回に3本。本数の指定があればそれに従う）

1. 7章のいちばん上の、`[ ]`の残る組から、上から順に3本を選ぶ。組の残りが3本より少なければ、その分だけにする。
2. その組の台本を全部読む（もう書き直したものも）。似た場面でくり返し出るので、出だし・話題・小道具・終わり方が重ならないようにする。
3. 1本ずつ、次の順で仕上げてから次の1本へ進む。
   1. この場面だけの出来事や小道具を1つ決める。
   2. 白紙から書いて保存する。
   3. 読み返し、どの場面にも置けそうな台詞を、この場面でしか言えないものに替える。
4. 下の検査を通し、書いた台本を`[~]`にして、止まって報告する。

## 読み返す回（1回に6本まで）

1. 7章の`[~]`の台本を、上から6本まで選ぶ。組はまたがない。
2. もとの台本とは比べず、初めて遊ぶ人のつもりで1本ずつ読み、次の所を直す。よくできている所はそのまま残す。直す所がなければ直さなくてよい。
   - その人が言いそうにない台詞。名前を隠すと、だれの台詞か分からない所。
   - 気持ちや状況を説明しすぎている所。なくても通じる行。
   - 声に出すとつかえる所。
   - 同じ組のほかの台本と、出だし・話題・終わり方が似ている所。
3. 下の検査を通し、`[x]`にする。
4. これで組の全部が`[x]`になったら、組を続けて読み、くり返しの目立つ所だけ直す。
5. 止まって報告する。

## 検査

次の2つを実行し、どちらも0件になるまで台本を直します。

```sh
npm run novel:rewrite-check
npm run novel:check
```

## 報告

扱った台本の名前、検査の結果、いちばん自信のある1本と迷った1本（理由を1文ずつ）、設定と食い違うかもしれない所を書きます。読み返す回では、直した所のおもなものも書きます。台本の全文は貼らなくてかまいません。コマンドを実行できなかったときは、実行していないと書いてください。

1組目と2組目は、使う人がお試しで読み比べた台本です。使う人が採用した文章を渡したときは、それをそのまま入れ、検査に落ちた所だけ直して`[x]`にします。

# 4. 舞台

- 現代の日本。プレイヤー（`{name}`）は将棋のプロ棋士で、性別は決まっていない。`team/`の高校の場面（`invite-school`・`school-`）だけは、羽音・百花と同じ燈ヶ丘（ともりがおか）高校の生徒。

| 台本 | どんな場面か |
| --- | --- |
| `pro-bond-` | 新人棋士のプレイヤーが、師匠・兄弟子・同期と会う。末尾の数字が絆の段で、大きいほど親しい |
| `disciple-` | プレイヤーは弟子を育てる師匠。羽音も同じ時期に弟子をとったライバルの師匠 |
| `disciple-sys-` | 研修会・奨励会の決まりを教える場面。遊び方の説明を兼ねるので、**数字と決まりの中身だけは正しく全部残す**。会話の形は自由 |
| `team/` | 3人1組の団体戦。`invite-school`・`school-`は高校、`invite-pro`・`pro-`はプロの早指し |
| `pro-year/` | プロ棋士の1年の節目。名前とそれぞれの意味、差し込みに入る言葉は`docs/guide/novel-authoring-guide.md`の10章 |

- 弟子は、研修会 → 奨励会（6級から） → 三段リーグ → 四段（プロ）と進む。月に2回の対局の日を「例会」と呼ぶ。
- タイトル戦は「番勝負」で、先に決まった数を勝つとタイトルが取れる。長さはタイトルで違うので「7局」「4局」と書かない。

# 5. 人物

人物の核です。ここから外れなければ、書かれていない癖や好み、言い回しは自由にふくらませてください。

### 天鷺羽音（あまさぎ はのん）
性格と口調は`docs/guide/characters.md`の羽音の章に従います。「説明くさくせず、事実や本音をぽつりと置く」「感情語を使わない」「言うまでもない主語や前提を飛ばす」「好きな将棋の話では、わずかに熱が上がって早口になる」が大切です。ただし、ゲームでは次を優先します。

- **敬語は、目上の相手にも使わない**（`characters.md`では目上に使う）。です・ます・ください・お願いします・ありがとうございます・負けました、も不可。
- **「！」を使わない。** 「？」は控えめに。「〜なのかな」と落とすほうが羽音らしい。
- プレイヤーを「君」と呼ぶ。
- 立場は、父と同じプロ棋士。`pro-bond-`と`pro-year/`では、プレイヤーと同じころに四段になった17歳の高校生。`characters.md`の「本気で将棋はしていない」は使わない。
- 数学好きを示すためだけに「確率」「規則性」を言わせない。
- 相手が羽音自身の番勝負では、羽音は慰めも応援も言わない。相手が善彦の番勝負では、娘として父の話をする。
- 避ける描き方: 無機質なロボット、冷たい天才。友達への親しみはいつもある。

### 桜乃百花（さくらの ももか）
- 羽音の親友。元気でよく笑い、表情がころころ変わる。明るいが能天気ではなく、繊細で自分に自信がない。人の気持ちによく気づく。甘いものと読書が好き。`disciple-`では弟子の勉強や研究会を手伝う。
- 一人称「私」。明るいくだけた話し方で「！」を使う。自信がないと「〜かなあ」と濁す。「ごめんね」が多い。プレイヤーを呼ぶときは`{you}`と書く。羽音を呼ぶときは「羽音ちゃん」にそろえる（`characters.md`は呼び捨てだが、ゲームのほかの台詞に合わせる）。

### 師匠 `{mentor}`・師匠
- ベテラン棋士の男性。一人称「わし」。プレイヤーを「お前」と呼ぶ。
- 「〜しなさい」「〜だな」「〜といい」。寡黙で、ほめるときも遠回し。勝ち負けより、指した手の中身を見る。

### 兄弟子 `{senior}`
- 同じ師匠の門下の先輩。20代後半から30代の男性。一人称「俺」。プレイヤーを「お前」と呼ぶ。
- 気さくで面倒見がよく、研究熱心。「〜だよ」「〜しといたほうがいい」。きつい「〜だろ」「〜しとけ」は使わない。

### 同期 `{peer}`
- プレイヤーと同じころ四段になった若手の男性。一人称「俺」。くだけた友達の話し方。弱音も冗談も言う。

### 天鷺善彦（あまさぎ よしひこ）
- 羽音の父。史上最強と言われる名人。穏やかで礼儀正しく、声を荒げない。余裕は演技ではなく本心。羽音を何よりも大切にしている。
- 一人称「私」。プレイヤーを「あなた」と呼ぶ。丁寧語で、言い切らずにぽつぽつ話す（「〜かなという気がします」）。相手の良い手を心から面白がる。
- 立ち絵がないので声だけ。人を見下す黒幕のようには書かない。

### そのほかの声だけの人
- 観戦記者・立会人・記録係・宿のおかみ・幹事の先生・奨励会の幹事・家族: その仕事や立場の大人として、自然な丁寧語（奨励会の幹事はくだけた目上の言い方）。
- 早瀬・真壁: 弟子の研究会の先輩。`{senpai}`・`{ageSenpai}`は一門の先輩と、奨励会を去る先輩。

### 弟子 `{disciple}`
- プレイヤーを「先生」と呼び、丁寧語で話す。大人びすぎない、子どもの言葉にする。
- 次の3人のうち、だれか1人が入る。
  - 湊（みなと。中学1年の男の子。受け将棋）: 大会で負けて泣いた日に弟子入りを頼みに来た。素直で、気持ちが顔に出る。大舞台で硬くなる。
  - 紬（つむぎ。高校1年の女の子。研究型）: 将棋を始めたのは中学3年の冬。遅く始めたことを自分でよく分かっている。きちんとしていて、研究ノートが厚い。
  - 蒼（あお。小学6年。攻め将棋）: 詰将棋の大会で名を知られた、口数の少ない子。盤の外のことをまだ知らない。蒼の性別は決まっていないので、分かる言葉を使わない。
- `disciple-intro-minato`・`-tsumugi`・`-ao`は、その子だけの台本。その子らしさをはっきり出す。
- ほかの`disciple-`の台本は**3人で同じものを使う**。だれが言っても合うように、「僕」「私」「俺」や、性別・学年の分かる言葉を使わない。
- 本文に「湊」「紬」「蒼」と書かず、いつも`{disciple}`と書く。

### 羽音の弟子 `{rival}`
- 弟子の好敵手。人柄も性別も決まっていないので、決めつけない。

### 使わない設定
`characters.md`には、別の作品（ミステリー）の設定も入っています。戸鎖続・黒姫真理・転校・事件・暗号の話は使いません。主人公は続ではなく、`{name}`です。台詞の例は話し方の型をつかむためのもので、そのまま写しません。

# 6. ゲームのための決まり

ここだけは、守らないとゲームが正しく動きません。ほとんどは`npm run novel:rewrite-check`と`npm run novel:check`が教えてくれます。

- `id`・`cast`・`voices`・`vars`の行は変えない（出る人はもとのまま）。
- 選択肢の数・順番・`{答えの名前}`と、その答えで師匠が決めること（例: `{outing}`は出かける）は変えない。言い方は自由。返しの行は、頭に空白を2つ付ける。
- `{result}`（番勝負の結果）・`{challenger}`（相手の名前）のような、その場面でしか分からない差し込みは残す。もとにない差し込みは足さない。`{record}`は、その行に1つだけ書く。
- 勝ち負け、だれが相手か、何を渡したかなど、場面の前提は変えない。`pro-bond-mentor-5`・`-senior-5`・`-peer-5`と`disciple-slump`の終わりは、ゲームの効き目（師匠から電話が来る・ノートを一緒に使える・練習が身につく・次の大一番が乗り越えどころ）を伝えているので、どこかで分かるようにする。
- 1行に1つの台詞か地の文（`: 地の文`、`羽音(smile): 台詞`）で、60字まで。本文は12行まで（選択肢と返しは数えない）、3行以上。
- 台詞を「」で囲まない。台詞の最後には「。」を打つ（「？」「！」「……」で終わるときは不要）。
- プレイヤーは、選択肢のほかでは直接話さない。
- 番勝負の長さを「7局」「4局」と書かない。将棋の具体的な手順や符号は、自信があるときだけ書く。
- ミステリーの設定と、人の死・犯罪のような重い出来事は入れない。

表情（この名前だけ使える。ふつうの表情なら書かない）:
- 羽音: `smile`（笑顔）・`gentle`（やさしい）・`worried`（心配）
- 百花: `wry`（苦笑い）・`worried`（心配）。`smile`はない。
- 師匠・兄弟子・同期・弟子・家族: 立ち絵がないので、表情・動き・漫符は付けられない。

演出（行の終わりに付ける。数は任せる。ここぞという行に絞ると効く）:
- 動き: `[ぴょん]` `[大喜び]` `[うなずく]` `[首を振る]` `[かしげる]` `[おじぎ]` `[前に出る]` `[のけぞる]` `[しょんぼり]`
- 漫符: `[びっくり]` `[はてな]` `[汗]` `[ハート]` `[むっ]` `[♪]` `[ひらめき]` `[ため息]` `[きらきら]`
- 文の見せ方: `[大きく]` `[小さく]` `[ゆっくり]` `[間:600]`（600ミリ秒待つ。3000まで）
- 効果音: `[sfx:koma]`（駒音） `[sfx:door]`（戸） `[sfx:bell]`（チャイム） `[sfx:chime]`（うれしい知らせ） `[sfx:pop]`（軽い驚き）
- 画面: `[光る]` `[tone:dim]`（暗い色にする） `[tone:none]`（もとの色に戻す。`dim`を使ったら最後に戻す）
- 登場と退場: `[羽音:enter]` `[羽音:exit]`。
- 地の文の行に動きや漫符を付けるときは、`[羽音:うなずく]`のように名前を書く。
- 動きや音と同じことを、文でも分かるように書く。
- ここにない演出を作らない。
- 場所や時間を変えるときは`[暗転] [bg:night]`。背景は`classroom`・`hall`（将棋会館）・`venue`（会場）・`night`・`street`（帰り道）・`room`・`black`・`white`。

# 7. 進み具合

`[ ]`はまだ、`[~]`は下書きができた、`[x]`は読み返しまで済んだ、の印です（3章）。

## 組1: お試しで読み比べた台本（前半）

- [ ] `pro-bond-hanane-2`
- [ ] `pro-bond-hanane-3`
- [ ] `pro-bond-hanane-4`
- [ ] `pro-bond-hanane-5`
- [ ] `disciple-rival-first`
- [ ] `disciple-rival-lose-1`
- [ ] `disciple-rival-win-2`
- [ ] `pro-bond-mentor-3`
- [ ] `pro-bond-mentor-4`
- [ ] `pro-bond-mentor-5`

## 組2: お試しで読み比べた台本（後半）

- [ ] `pro-bond-senior-3`
- [ ] `pro-bond-senior-5`
- [ ] `pro-bond-peer-3`
- [ ] `disciple-intro-minato`
- [ ] `disciple-intro-tsumugi`
- [ ] `disciple-intro-ao`
- [ ] `disciple-slump`
- [ ] `disciple-clash`
- [ ] `disciple-school`
- [ ] `disciple-pro`

## 組3: 棋士の1年の絆の残りと、羽音の弟子の残り

- [ ] `pro-bond-mentor-2`
- [ ] `pro-bond-senior-2`
- [ ] `pro-bond-senior-4`
- [ ] `pro-bond-peer-5`
- [ ] `disciple-rival-lose-2`
- [ ] `disciple-rival-win-1`

## 組4: 師匠の1年の出来事

- [ ] `disciple-family`
- [ ] `disciple-jealous`
- [ ] `disciple-agelimit`
- [ ] `disciple-school-2`
- [ ] `disciple-school-3`
- [ ] `disciple-promote`
- [ ] `disciple-retired`

## 組5: 師匠の1年の昇段と、制度の説明（前半）

- [ ] `disciple-shoreikai`
- [ ] `disciple-shodan`
- [ ] `disciple-sandan`
- [ ] `disciple-sys-kenshukai`
- [ ] `disciple-sys-reikai`
- [ ] `disciple-sys-teai`
- [ ] `disciple-sys-shido`

## 組6: 制度の説明（後半）

- [ ] `disciple-sys-point`
- [ ] `disciple-sys-exit`
- [ ] `disciple-sys-hanko`
- [ ] `disciple-sys-final`
- [ ] `disciple-sys-extend`

## 組7: 団体戦

- [ ] `team/invite-school`
- [ ] `team/school-district`
- [ ] `team/school-prefecture`
- [ ] `team/school-start`
- [ ] `team/school-knockout`
- [ ] `team/school-final`
- [ ] `team/school-champion`
- [ ] `team/school-end`
- [ ] `team/invite-pro`
- [ ] `team/pro-knockout`
- [ ] `team/pro-champion`
- [ ] `team/pro-end`

## 組8: デビューと初対局・挑戦の前夜

- [ ] `pro-year/pro-debut`
- [ ] `pro-year/pro-debut-shoreikai`
- [ ] `pro-year/pro-hanane`
- [ ] `pro-year/pro-hanane-big`
- [ ] `pro-year/pro-yoshihiko`
- [ ] `pro-year/pro-title-eve`
- [ ] `pro-year/pro-title-eve-next`
- [ ] `pro-year/pro-title-eve-again`
- [ ] `pro-year/pro-title-eve-retake`
- [ ] `pro-year/pro-title-eve-crowned`

## 組9: 前夜（調子・因縁・絆）

- [ ] `pro-year/pro-title-eve-revenge`
- [ ] `pro-year/pro-title-eve-slump`
- [ ] `pro-year/pro-eve-hot`
- [ ] `pro-year/pro-eve-veteran`
- [ ] `pro-year/pro-eve-bond-mentor`
- [ ] `pro-year/pro-eve-bond-senior`
- [ ] `pro-year/pro-eve-bond-peer`
- [ ] `pro-year/pro-title-eve-hanane`
- [ ] `pro-year/pro-title-eve-yoshihiko`

## 組10: 防衛戦の前夜

- [ ] `pro-year/pro-defense-eve`
- [ ] `pro-year/pro-defense-eve-again`
- [ ] `pro-year/pro-defense-eve-crowns`
- [ ] `pro-year/pro-defense-eve-rematch`
- [ ] `pro-year/pro-defense-eve-slump`
- [ ] `pro-year/pro-defense-eternal`
- [ ] `pro-year/pro-defense-eve-hanane`
- [ ] `pro-year/pro-defense-eve-yoshihiko`

## 組11: 封じ手の夜（挑戦）

- [ ] `pro-year/pro-seal-tie`
- [ ] `pro-year/pro-seal-tie-2`
- [ ] `pro-year/pro-seal-tie-3`
- [ ] `pro-year/pro-seal-lead`
- [ ] `pro-year/pro-seal-lead-2`
- [ ] `pro-year/pro-seal-oute`
- [ ] `pro-year/pro-seal-oute-2`
- [ ] `pro-year/pro-seal-final`
- [ ] `pro-year/pro-seal-kado`
- [ ] `pro-year/pro-seal-kado-2`

## 組12: 封じ手の夜（防衛と、流れ）

- [ ] `pro-year/pro-seal-defense-tie`
- [ ] `pro-year/pro-seal-defense-tie-2`
- [ ] `pro-year/pro-seal-defense-tie-3`
- [ ] `pro-year/pro-seal-defense-lead`
- [ ] `pro-year/pro-seal-defense-lead-2`
- [ ] `pro-year/pro-seal-defense-oute`
- [ ] `pro-year/pro-seal-defense-final`
- [ ] `pro-year/pro-seal-defense-kado`
- [ ] `pro-year/pro-seal-defense-kado-2`
- [ ] `pro-year/pro-seal-after-losses`
- [ ] `pro-year/pro-seal-momentum`

## 組13: 封じ手の夜（羽音・善彦が相手）

- [ ] `pro-year/pro-seal-hanane-tie`
- [ ] `pro-year/pro-seal-hanane-tie-2`
- [ ] `pro-year/pro-seal-hanane-lead`
- [ ] `pro-year/pro-seal-hanane-kado`
- [ ] `pro-year/pro-seal-hanane-final`
- [ ] `pro-year/pro-seal-yoshihiko`
- [ ] `pro-year/pro-seal-yoshihiko-2`
- [ ] `pro-year/pro-seal-yoshihiko-3`

## 組14: 番勝負に勝った夜

- [ ] `pro-year/pro-first-title`
- [ ] `pro-year/pro-series-win`
- [ ] `pro-year/pro-series-sweep-win`
- [ ] `pro-year/pro-series-comeback-win`
- [ ] `pro-year/pro-series-fullset-win`
- [ ] `pro-year/pro-series-upset-win`
- [ ] `pro-year/pro-defense-streak`
- [ ] `pro-year/pro-defense-streak-long`
- [ ] `pro-year/pro-eternal`
- [ ] `pro-year/pro-all-crowns`

## 組15: 番勝負に敗れた夜と、調子の夜

- [ ] `pro-year/pro-title-lost`
- [ ] `pro-year/pro-title-lost-still`
- [ ] `pro-year/pro-title-lost-long`
- [ ] `pro-year/pro-series-miss`
- [ ] `pro-year/pro-series-sweep-loss`
- [ ] `pro-year/pro-series-collapse-loss`
- [ ] `pro-year/pro-series-close-loss`
- [ ] `pro-year/pro-series-upset-loss`
- [ ] `pro-year/pro-slump`
- [ ] `pro-year/pro-slump-2`
- [ ] `pro-year/pro-slump-end`
- [ ] `pro-year/pro-hot-streak`
- [ ] `pro-year/pro-anniversary`

## 組16: 羽音から取った夜

- [ ] `pro-year/pro-beat-hanane`
- [ ] `pro-year/pro-beat-hanane-2`
- [ ] `pro-year/pro-beat-hanane-take-first`
- [ ] `pro-year/pro-beat-hanane-take-3`
- [ ] `pro-year/pro-beat-hanane-take-4`
- [ ] `pro-year/pro-beat-hanane-take-sweep`
- [ ] `pro-year/pro-beat-hanane-take-comeback`
- [ ] `pro-year/pro-beat-hanane-take-fullset`
- [ ] `pro-year/pro-beat-hanane-retake`
- [ ] `pro-year/pro-beat-hanane-mukan`

## 組17: 羽音の挑戦を退けた夜

- [ ] `pro-year/pro-beat-hanane-defend-first`
- [ ] `pro-year/pro-beat-hanane-defend-again`
- [ ] `pro-year/pro-beat-hanane-defend-3`
- [ ] `pro-year/pro-beat-hanane-defend-4`
- [ ] `pro-year/pro-beat-hanane-defend-sweep`
- [ ] `pro-year/pro-beat-hanane-defend-comeback`
- [ ] `pro-year/pro-beat-hanane-defend-fullset`
- [ ] `pro-year/pro-beat-hanane-eternal`
- [ ] `pro-year/pro-beat-hanane-long`

## 組18: 羽音に取られた夜

- [ ] `pro-year/pro-lost-hanane`
- [ ] `pro-year/pro-lost-hanane-2`
- [ ] `pro-year/pro-lost-hanane-lost-first`
- [ ] `pro-year/pro-lost-hanane-lost-3`
- [ ] `pro-year/pro-lost-hanane-lost-4`
- [ ] `pro-year/pro-lost-hanane-lost-sweep`
- [ ] `pro-year/pro-lost-hanane-lost-collapse`
- [ ] `pro-year/pro-lost-hanane-lost-fullset`
- [ ] `pro-year/pro-lost-hanane-lost-long`
- [ ] `pro-year/pro-lost-hanane-retaken`
- [ ] `pro-year/pro-lost-hanane-mukan`

## 組19: 羽音に届かなかった夜

- [ ] `pro-year/pro-lost-hanane-miss-first`
- [ ] `pro-year/pro-lost-hanane-miss-again`
- [ ] `pro-year/pro-lost-hanane-miss-3`
- [ ] `pro-year/pro-lost-hanane-miss-4`
- [ ] `pro-year/pro-lost-hanane-miss-sweep`
- [ ] `pro-year/pro-lost-hanane-miss-collapse`
- [ ] `pro-year/pro-lost-hanane-miss-fullset`
- [ ] `pro-year/pro-lost-hanane-long`

## 組20: 善彦に勝った夜

- [ ] `pro-year/pro-beat-yoshihiko`
- [ ] `pro-year/pro-beat-yoshihiko-2`
- [ ] `pro-year/pro-beat-yoshihiko-3`
- [ ] `pro-year/pro-beat-yoshihiko-take-first`
- [ ] `pro-year/pro-beat-yoshihiko-retake`
- [ ] `pro-year/pro-beat-yoshihiko-defend-first`
- [ ] `pro-year/pro-beat-yoshihiko-defend-again`
- [ ] `pro-year/pro-beat-yoshihiko-sweep`
- [ ] `pro-year/pro-beat-yoshihiko-comeback`
- [ ] `pro-year/pro-beat-yoshihiko-fullset`
- [ ] `pro-year/pro-beat-yoshihiko-mukan`
- [ ] `pro-year/pro-beat-yoshihiko-eternal`

## 組21: 善彦に敗れた夜

- [ ] `pro-year/pro-lost-yoshihiko`
- [ ] `pro-year/pro-lost-yoshihiko-2`
- [ ] `pro-year/pro-lost-yoshihiko-3`
- [ ] `pro-year/pro-lost-yoshihiko-lost-first`
- [ ] `pro-year/pro-lost-yoshihiko-miss-first`
- [ ] `pro-year/pro-lost-yoshihiko-miss-again`
- [ ] `pro-year/pro-lost-yoshihiko-retaken`
- [ ] `pro-year/pro-lost-yoshihiko-sweep`
- [ ] `pro-year/pro-lost-yoshihiko-collapse`
- [ ] `pro-year/pro-lost-yoshihiko-fullset`
- [ ] `pro-year/pro-lost-yoshihiko-mukan`
- [ ] `pro-year/pro-yoshihiko-long`
