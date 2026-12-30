# 台詞を直接書き直すAIへの指示書

この文書は、エディターの中でこのリポジトリを直接編集するAIに、ゲームの中のキャラクターの台詞を全部書き直してもらうためのものです。ノベルの台本230本と、ホーム画面・対局中・大会・教室などの台詞が入ったコードのファイルが対象です。

**使う人へ**: 指示は5回です。**1回ごとに新しい会話**で、次の文の「1回目」の所だけを変えて送ります。AIは、少し書いては読み返すのを自分でくり返し、その回の終わりまで進みます。

```
docs/guide/novel-rewrite-agent.md を最後まで読んで、その指示に従ってください。
今回は「1回目」です。その回の範囲が全部終わるまで、途中で確認を取らずに続けてください。時間はかかってかまいません。
```

| 回 | 範囲 |
| --- | --- |
| 1回目 | 組1〜10（ノベルの台本の前半） |
| 2回目 | 組11〜21（ノベルの台本の後半） |
| 3回目 | 組22〜26（羽音・百花・棋士・弟子・やこび姫の、ホーム・大会・対局中の台詞） |
| 4回目 | 組27〜29（教室・問題集・脳トレ・図鑑の、やこび姫の説明） |
| 5回目 | 仕上げ（全部を通して読み、くり返しと口調のずれを直す） |
| 追加 | 組30（雪辱の前夜を、前の負け方で書き分けた7本）。いつ頼んでもよい |
| 追加 | 組31（番勝負のあとの夜を、指した内容で書き分けた8本）。いつ頼んでもよい |
| 追加 | 組32（羽音・善彦との最終局の夜を、最終局の流れで書き分けた18本）。いつ頼んでもよい |
| 追加 | 組33（対局の山場での、相手と相棒の一言）。いつ頼んでもよい |
| 追加 | 組34（中継の神の一手・羽生マジックと、「よく見つけたね！」のほめ言葉）。いつ頼んでもよい |
| 追加 | 組35（あとから足した、やこび姫の台詞。羽生マジックの説明・表彰式のひとことなど）。いつ頼んでもよい |

途中で止まったら、同じ会話で「続けて」と送ります。止まった会話が使えなくなっても、新しい会話で同じ回の文を送れば、7章の印を見て続きから始まります。1回終わるごとに差分を確かめてコミットしておくと、次の回で何かあっても戻せます。

---

ここからは、書き直すAIへの指示です。

# 1. あなたの仕事

将棋ゲーム「将棋日々」のキャラクターの台詞を、あなたの感性で大きく書き直してください。ノベルの台本（組1〜21と組30〜32）と、コードの中の台詞（組22〜29と組33〜35）があります。この章の「台本」の話は組1〜21のことで、コードの中の台詞の決まりは6章の後半にあります。

使う人は、いまの台本よりあなたの日本語の文章が好みで、この仕事を頼んでいます。**もとの台本は「どんな場面か」を知るための下書きです。** 文章を直すのではなく、同じ場面をあなたならどう書くかで、白紙から書いてください。もとの言い回しを残す必要はありません。

任せること: 話の運び、話題、しぐさや小道具、場面の切り取り方、間の取り方、題名、背景、表情と演出、`summary`。もとにないやり取りや小さな出来事を足しても、もとの話題を捨ててもかまいません。

台本のお願いは2つだけです。人物がその人らしいことと、場面が短いこと（対局の合間に30秒ほどで読む）。

# 2. 触ってよいファイル

- 編集してよいのは、`src/story/scenes/`の中の台本（`.md`）、7章の組22〜29と組33〜35に名前のあるファイルの**台詞の文字だけ**、この文書の7章の印だけです。
- 次のことはしません。
  - 組22〜29と組33〜35の台詞のほかの、コード・テスト・設定・ほかの文書の編集。検査やテストが落ちても、処理やテストのほうを直して通さない。
  - ファイルを作る・消す・名前を変える。
  - `git commit`・`git push`・`git reset`・`git checkout`・`git stash`・デプロイ。`AGENTS.md`に「コミットしてpushする」とありますが、この作業では行いません。差分は使う人が読んで決めます。
- `src/story/scenes/sample-direction.md`は見本なので書き直しません。

# 3. 進め方

使う人の文にある回の範囲を、最後まで自分で進めます。**途中で「続けますか」と聞かず、範囲が終わるまで続けてください。** 時間はかかってかまいません。まとめて一気に書くと後半が雑になるので、必ず下の小さなくり返しで進めます。急いで本数をこなすより、1つずつの出来を大事にしてください。

7章の印: `[ ]`はまだ、`[~]`は下書きができた、`[x]`は読み返しまで済んだ。印は、その場ですぐ付けます（途中で止まっても続きから始められるように）。

一括の置き換えや、スクリプトで文章を作ることはしません。1つずつ考えて書きます。

## 組の始めに

1. この文書の5章・6章と、`docs/guide/characters.md`を読み直す。長く作業していると口調がずれてくるので、**組が変わるたびに**読み直す。はじめての組の前には`docs/guide/novel-authoring-guide.md`の5章・10章も読む。
2. その組の台本（コードの組なら、これから直すファイルの台詞）を、書く前に全部読む。

## くり返し（1回に台本3本。コードなら台詞30個くらい）

1. **書く**: 台本は、その場面だけの出来事や小道具を1つ決めてから、白紙から書く。コードの台詞は、いつ出るかを前後のコードで確かめてから書く。書いたら印を`[~]`にする。
2. **読み返す**: もとの文と比べず、初めて遊ぶ人のつもりで読み、次の所を直す。よくできている所は残す。
   - その人が言いそうにない台詞。名前を隠すと、だれの台詞か分からない所。
   - 気持ちや状況を説明しすぎている所。なくても通じる言葉。
   - どの場面にも置けそうな、当たりさわりのない台詞。
   - 声に出すとつかえる所。
   - 同じ組のほかの台詞と、出だし・話題・終わり方が似ている所。
3. **検査する**: 下の検査を通し、印を`[x]`にして、次のくり返しへ進む。大きなファイルは、ファイルの終わりまで済んだときに`[x]`にする。

前の会話が残した`[~]`があれば、先にそれを読み返して`[x]`にします。

## 組の終わりに

組を続けて読み、くり返しの目立つ所だけ直してから、次の組へ進む。

## 5回目（仕上げ）

書き直しではなく、通して読む回です。組1から順に、人物ごとの口調のずれ、別の組と同じ言い回しや小道具のくり返し、誤字を直します。よい所は変えません。済んだ組は、7章の見出しの終わりに「（仕上げ済み）」と書きます。終わったら`npm test`も実行します。

## 検査

くり返しのたびに実行し、どちらも0件になるまで文章を直します。

```sh
npm run novel:rewrite-check
npm run novel:check
```

コードの組（22〜29と33〜35）では、組の終わりに`npm test`も実行します。

- 字数・敬語・「！」などの決まりで落ちたら、台詞を直す。
- もとの言い回しそのものを探しているテスト（前の台詞がそのまま書いてあるもの）が落ちたら、台詞もテストも直さず、報告にテストの名前を書く。あとで使う人の側で直します。

## 報告（回の範囲が全部終わったとき）

済んだ組、検査とテストの結果、落ちたまま残したテストの名前、いちばん自信のある台本と迷った台本（理由を1文ずつ）、設定と食い違うかもしれない所を書きます。全文は貼らなくてかまいません。実行できなかったコマンドは、実行していないと書いてください。

組1と組2は、使う人がお試しで読み比べた台本です。使う人が採用した文章を渡したときは、それをそのまま入れ、検査に落ちた所だけ直して`[x]`にします。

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
性格と口調は`docs/guide/characters.md`の羽音の章を最優先します。「説明くさくせず、事実や本音をぽつりと置く」「感情語を使わない」「言うまでもない主語や前提を飛ばす」「好きな将棋の話では、わずかに熱が上がって早口になる」が大切です。ただし、ゲームでは次を優先します。

- **敬語は、目上の相手にも使わない**（`characters.md`では目上に使う）。です・ます・ください・お願いします・ありがとうございます・負けました、も不可。
- **「！」を使わない。** 「？」は控えめに。「〜なのかな」と落とすほうが羽音らしい。
- プレイヤーを`{name}`と呼び捨てにする。コードの台詞で、もとの文に名前の差し込みがないときは、呼ばずに書く（差し込みは足せないため）。どうしても要るときだけ「君」。
- 立場は、父と同じプロ棋士。`pro-bond-`と`pro-year/`では、プレイヤーと同じころに四段になった17歳の高校生。`characters.md`の「本気で将棋はしていない」は使わない。
- 数学好きを示すためだけに「確率」「規則性」を言わせない。
- 相手が落ち込んでいるとき、不器用ながら慰めよう・元気づけようとする。定型文の慰めはうまく言えないので、不器用に話しかけたり、飲み物を渡したり、何かに誘ったりして、「これってもしかして慰めてくれているのか……？」と思わせる距離感にする（不器用なので裏目に出ることもある。慰めを一切言わないわけではない）。ただし、相手が羽音自身の番勝負で他人事のように応援するちぐはぐは避け、相手が善彦の番勝負では娘として父の話をする。
- 避ける描き方: 無機質なロボット、冷たい天才。友達への親しみはいつもある。

### 桜乃百花（さくらの ももか）
- 羽音の親友。元気でよく笑い、表情がころころ変わる。明るいが能天気ではなく、繊細で自分に自信がない。人の気持ちによく気づく。甘いものと読書が好き。`disciple-`では弟子の勉強や研究会を手伝う。
- 一人称「私」。明るいくだけた話し方で「！」を使う。自信がないと「〜かなあ」と濁す。「ごめんね」が多い。プレイヤーを呼ぶときは`{you}`と書く。羽音を呼ぶときは呼び捨て（「羽音」）にする（`characters.md`に合わせる。メインストーリー最序盤の「天鷺さん」はユーザー側で書くため例外）。

### やこび姫（組22〜29）
- プレイヤーの相棒で、ホーム・対局中・大会・教室のほとんどの声。画面で名前なしに「〜だよ」と話しているのは、ほぼ全部やこび姫。
- 一人称「わたし」。プレイヤーを「あなた」と呼び、対局では「私たち」と自分も数える。明るいくだけた話し方で「！」を使う。
- いっしょに喜び、いっしょに悔しがる。プレイヤーを責めない（悪手は「やっちゃった…」と、並んで受け止める）。負けたあとは、次にできることを1つ言う。
- 教えるときは、先に答えや大事な所を言い、むずかしい言葉を使わない。
- 羽音とも百花とも別の話し方にする。百花が自信なさげに濁す所を、やこび姫はからりと言う。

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

## 台本（組1〜21）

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

## コードの中の台詞（組22〜29と組33〜35）

直すのは、`'…'`・`"…"`・`` `…` ``の中と、Vueの`<template>`の中にある、**キャラクターが話している文だけ**です。台詞の一覧は、次のコマンドで行の番号と一緒に出せます。

```sh
npm run novel:rewrite-check -- --list src/data/partner-lines.mjs
```

- 変えないもの: 台詞のほかの全部（式・鍵・記号・コメント・台詞の数と順番）、ボタンや見出しの名前、設定の項目、確認の窓の「〜を消します」のような事務の文、人の名前だけの文字列。迷ったら変えない。
- `{name}`・`{call}`や`${…}`の差し込みは、中身を1字も変えずに全部残す。文の中での場所は動かしてよい。
- `／`・`｜漢字《かな》`・`**`のような印の付いた言葉は、印の形を保つ。
- **長さはもとと同じくらいまで。** 1行の札や吹き出しに出るので、伸びると画面から溢れる（検査が、もとの1.3倍か4字多いところまでで止める）。短くなるのはかまわない。ホームの一言は16字まで。
- 台詞がいつ出るか（勝った・負けた・王手・はじめて など）と、伝えている中身（次にすること・数・条件）は変えない。
- 教室・問題集・図鑑では、将棋の中身（駒の動き・マス・手順・歴史・点数）と、画面の色の名前（「緑のマス」「青い点」）を、そのまま正しく残す。言い方だけを変える。
- 観戦記者・棋士・控室など、やこび姫ではない声が混ざっているファイルもある。前後を読んで、だれの声かを確かめる。
- `src/core/relay/relay-commentary.mjs`は、視聴者のコメントと天鷺善彦の解説を変えない（使う人が決めた言葉）。やこび姫の聞き手・羽音・ほかの解説者の台詞だけを直す。組34だけは、そこに書いた仮の文に限って、コメントと善彦も書き直す。

# 7. 進み具合

`[ ]`はまだ、`[~]`は下書きができた、`[x]`は読み返しまで済んだ、の印です（3章）。組1〜21と組30〜32はノベルの台本、組22〜29と組33〜35はコードの中の台詞です。

## 組1: お試しで読み比べた台本（前半）（仕上げ済み）

- [x] `pro-bond-hanane-2`
- [x] `pro-bond-hanane-3`
- [x] `pro-bond-hanane-4`
- [x] `pro-bond-hanane-5`
- [x] `disciple-rival-first`
- [x] `disciple-rival-lose-1`
- [x] `disciple-rival-win-2`
- [x] `pro-bond-mentor-3`
- [x] `pro-bond-mentor-4`
- [x] `pro-bond-mentor-5`

## 組2: お試しで読み比べた台本（後半）（仕上げ済み）

- [x] `pro-bond-senior-3`
- [x] `pro-bond-senior-5`
- [x] `pro-bond-peer-3`
- [x] `disciple-intro-minato`
- [x] `disciple-intro-tsumugi`
- [x] `disciple-intro-ao`
- [x] `disciple-slump`
- [x] `disciple-clash`
- [x] `disciple-school`
- [x] `disciple-pro`

## 組3: 棋士の1年の絆の残りと、羽音の弟子の残り（仕上げ済み）

- [x] `pro-bond-mentor-2`
- [x] `pro-bond-senior-2`
- [x] `pro-bond-senior-4`
- [x] `pro-bond-peer-5`
- [x] `disciple-rival-lose-2`
- [x] `disciple-rival-win-1`

## 組4: 師匠の1年の出来事（仕上げ済み）

- [x] `disciple-family`
- [x] `disciple-jealous`
- [x] `disciple-agelimit`
- [x] `disciple-school-2`
- [x] `disciple-school-3`
- [x] `disciple-promote`
- [x] `disciple-retired`

## 組5: 師匠の1年の昇段と、制度の説明（前半）（仕上げ済み）

- [x] `disciple-shoreikai`
- [x] `disciple-shodan`
- [x] `disciple-sandan`
- [x] `disciple-sys-kenshukai`
- [x] `disciple-sys-reikai`
- [x] `disciple-sys-teai`
- [x] `disciple-sys-shido`

## 組6: 制度の説明（後半）（仕上げ済み）

- [x] `disciple-sys-point`
- [x] `disciple-sys-exit`
- [x] `disciple-sys-hanko`
- [x] `disciple-sys-final`
- [x] `disciple-sys-extend`

## 組7: 団体戦（仕上げ済み）

- [x] `team/invite-school`
- [x] `team/school-district`
- [x] `team/school-prefecture`
- [x] `team/school-start`
- [x] `team/school-knockout`
- [x] `team/school-final`
- [x] `team/school-champion`
- [x] `team/school-end`
- [x] `team/invite-pro`
- [x] `team/pro-knockout`
- [x] `team/pro-champion`
- [x] `team/pro-end`

## 組8: デビューと初対局・挑戦の前夜（仕上げ済み）

- [x] `pro-year/pro-debut`
- [x] `pro-year/pro-debut-shoreikai`
- [x] `pro-year/pro-hanane`
- [x] `pro-year/pro-hanane-big`
- [x] `pro-year/pro-yoshihiko`
- [x] `pro-year/pro-title-eve`
- [x] `pro-year/pro-title-eve-next`
- [x] `pro-year/pro-title-eve-again`
- [x] `pro-year/pro-title-eve-retake`
- [x] `pro-year/pro-title-eve-crowned`

## 組9: 前夜（調子・因縁・絆）（仕上げ済み）

- [x] `pro-year/pro-title-eve-slump`
- [x] `pro-year/pro-eve-hot`
- [x] `pro-year/pro-eve-veteran`
- [x] `pro-year/pro-eve-bond-mentor`
- [x] `pro-year/pro-eve-bond-senior`
- [x] `pro-year/pro-eve-bond-peer`
- [x] `pro-year/pro-title-eve-hanane`
- [x] `pro-year/pro-title-eve-yoshihiko`

## 組10: 防衛戦の前夜（仕上げ済み）

- [x] `pro-year/pro-defense-eve`
- [x] `pro-year/pro-defense-eve-again`
- [x] `pro-year/pro-defense-eve-crowns`
- [x] `pro-year/pro-defense-eve-rematch`
- [x] `pro-year/pro-defense-eve-slump`
- [x] `pro-year/pro-defense-eternal`
- [x] `pro-year/pro-defense-eve-hanane`
- [x] `pro-year/pro-defense-eve-yoshihiko`

## 組11: 封じ手の夜（挑戦）（仕上げ済み）

- [x] `pro-year/pro-seal-tie`
- [x] `pro-year/pro-seal-tie-2`
- [x] `pro-year/pro-seal-tie-3`
- [x] `pro-year/pro-seal-lead`
- [x] `pro-year/pro-seal-lead-2`
- [x] `pro-year/pro-seal-oute`
- [x] `pro-year/pro-seal-oute-2`
- [x] `pro-year/pro-seal-final`
- [x] `pro-year/pro-seal-kado`
- [x] `pro-year/pro-seal-kado-2`

## 組12: 封じ手の夜（防衛と、流れ）（仕上げ済み）

- [x] `pro-year/pro-seal-defense-tie`
- [x] `pro-year/pro-seal-defense-tie-2`
- [x] `pro-year/pro-seal-defense-tie-3`
- [x] `pro-year/pro-seal-defense-lead`
- [x] `pro-year/pro-seal-defense-lead-2`
- [x] `pro-year/pro-seal-defense-oute`
- [x] `pro-year/pro-seal-defense-final`
- [x] `pro-year/pro-seal-defense-kado`
- [x] `pro-year/pro-seal-defense-kado-2`
- [x] `pro-year/pro-seal-after-losses`
- [x] `pro-year/pro-seal-momentum`

## 組13: 封じ手の夜（羽音・善彦が相手）（仕上げ済み）

- [x] `pro-year/pro-seal-hanane-tie`
- [x] `pro-year/pro-seal-hanane-tie-2`
- [x] `pro-year/pro-seal-hanane-lead`
- [x] `pro-year/pro-seal-hanane-kado`
- [x] `pro-year/pro-seal-hanane-final`
- [x] `pro-year/pro-seal-yoshihiko`
- [x] `pro-year/pro-seal-yoshihiko-2`
- [x] `pro-year/pro-seal-yoshihiko-3`

## 組14: 番勝負に勝った夜（仕上げ済み）

- [x] `pro-year/pro-first-title`
- [x] `pro-year/pro-series-win`
- [x] `pro-year/pro-series-sweep-win`
- [x] `pro-year/pro-series-comeback-win`
- [x] `pro-year/pro-series-fullset-win`
- [x] `pro-year/pro-series-upset-win`
- [x] `pro-year/pro-defense-streak`
- [x] `pro-year/pro-defense-streak-long`
- [x] `pro-year/pro-eternal`
- [x] `pro-year/pro-all-crowns`

## 組15: 番勝負に敗れた夜と、調子の夜（仕上げ済み）

- [x] `pro-year/pro-title-lost`
- [x] `pro-year/pro-title-lost-still`
- [x] `pro-year/pro-title-lost-long`
- [x] `pro-year/pro-series-miss`
- [x] `pro-year/pro-series-sweep-loss`
- [x] `pro-year/pro-series-collapse-loss`
- [x] `pro-year/pro-series-close-loss`
- [x] `pro-year/pro-series-upset-loss`
- [x] `pro-year/pro-slump`
- [x] `pro-year/pro-slump-2`
- [x] `pro-year/pro-slump-end`
- [x] `pro-year/pro-hot-streak`
- [x] `pro-year/pro-anniversary`

## 組16: 羽音から取った夜（仕上げ済み）

- [x] `pro-year/pro-beat-hanane`
- [x] `pro-year/pro-beat-hanane-2`
- [x] `pro-year/pro-beat-hanane-take-first`
- [x] `pro-year/pro-beat-hanane-take-3`
- [x] `pro-year/pro-beat-hanane-take-4`
- [x] `pro-year/pro-beat-hanane-take-sweep`
- [x] `pro-year/pro-beat-hanane-take-comeback`
- [x] `pro-year/pro-beat-hanane-take-fullset`
- [x] `pro-year/pro-beat-hanane-retake`
- [x] `pro-year/pro-beat-hanane-mukan`

## 組17: 羽音の挑戦を退けた夜（仕上げ済み）

- [x] `pro-year/pro-beat-hanane-defend-first`
- [x] `pro-year/pro-beat-hanane-defend-again`
- [x] `pro-year/pro-beat-hanane-defend-3`
- [x] `pro-year/pro-beat-hanane-defend-4`
- [x] `pro-year/pro-beat-hanane-defend-sweep`
- [x] `pro-year/pro-beat-hanane-defend-comeback`
- [x] `pro-year/pro-beat-hanane-defend-fullset`
- [x] `pro-year/pro-beat-hanane-eternal`
- [x] `pro-year/pro-beat-hanane-long`

## 組18: 羽音に取られた夜（仕上げ済み）

- [x] `pro-year/pro-lost-hanane`
- [x] `pro-year/pro-lost-hanane-2`
- [x] `pro-year/pro-lost-hanane-lost-first`
- [x] `pro-year/pro-lost-hanane-lost-3`
- [x] `pro-year/pro-lost-hanane-lost-4`
- [x] `pro-year/pro-lost-hanane-lost-sweep`
- [x] `pro-year/pro-lost-hanane-lost-collapse`
- [x] `pro-year/pro-lost-hanane-lost-fullset`
- [x] `pro-year/pro-lost-hanane-lost-long`
- [x] `pro-year/pro-lost-hanane-retaken`
- [x] `pro-year/pro-lost-hanane-mukan`

## 組19: 羽音に届かなかった夜（仕上げ済み）

- [x] `pro-year/pro-lost-hanane-miss-first`
- [x] `pro-year/pro-lost-hanane-miss-again`
- [x] `pro-year/pro-lost-hanane-miss-3`
- [x] `pro-year/pro-lost-hanane-miss-4`
- [x] `pro-year/pro-lost-hanane-miss-sweep`
- [x] `pro-year/pro-lost-hanane-miss-collapse`
- [x] `pro-year/pro-lost-hanane-miss-fullset`
- [x] `pro-year/pro-lost-hanane-long`

## 組20: 善彦に勝った夜（仕上げ済み）

- [x] `pro-year/pro-beat-yoshihiko`
- [x] `pro-year/pro-beat-yoshihiko-2`
- [x] `pro-year/pro-beat-yoshihiko-3`
- [x] `pro-year/pro-beat-yoshihiko-take-first`
- [x] `pro-year/pro-beat-yoshihiko-retake`
- [x] `pro-year/pro-beat-yoshihiko-defend-first`
- [x] `pro-year/pro-beat-yoshihiko-defend-again`
- [x] `pro-year/pro-beat-yoshihiko-sweep`
- [x] `pro-year/pro-beat-yoshihiko-comeback`
- [x] `pro-year/pro-beat-yoshihiko-fullset`
- [x] `pro-year/pro-beat-yoshihiko-mukan`
- [x] `pro-year/pro-beat-yoshihiko-eternal`

## 組21: 善彦に敗れた夜（仕上げ済み）

- [x] `pro-year/pro-lost-yoshihiko`
- [x] `pro-year/pro-lost-yoshihiko-2`
- [x] `pro-year/pro-lost-yoshihiko-3`
- [x] `pro-year/pro-lost-yoshihiko-lost-first`
- [x] `pro-year/pro-lost-yoshihiko-miss-first`
- [x] `pro-year/pro-lost-yoshihiko-miss-again`
- [x] `pro-year/pro-lost-yoshihiko-retaken`
- [x] `pro-year/pro-lost-yoshihiko-sweep`
- [x] `pro-year/pro-lost-yoshihiko-collapse`
- [x] `pro-year/pro-lost-yoshihiko-fullset`
- [x] `pro-year/pro-lost-yoshihiko-mukan`
- [x] `pro-year/pro-yoshihiko-long`

## 組22: 羽音・百花・師匠・棋士の台詞（仕上げ済み）

- [x] `src/core/events/ryuo/ryuo-story.mjs`
- [x] `src/core/match/match-presence.mjs`
- [x] `src/core/match/title-day.mjs`
- [x] `src/core/events/shoreikai-speech.mjs`
- [x] `src/core/pro-year/pro-life.mjs`
- [x] `src/core/pro-year/pro-festival.mjs`
- [x] `src/core/pro-year/pro-year.mjs`
- [x] `src/core/pro-year/pro-news.mjs`
- [x] `src/core/events/team/team-peek.mjs`
- [x] `src/core/events/team/team-finale.mjs`
- [x] `src/core/events/team/team-ceremony.mjs`
- [x] `src/core/events/team/team-celebration.mjs`
- [x] `src/core/events/team/team-battle.mjs`
- [x] `src/screens/events/ShogiTeamBattle.vue`

## 組23: 相棒・あいさつ・弟子・中継の台詞（仕上げ済み）

- [x] `src/data/partner-lines.mjs`
- [x] `src/data/pair-lines.mjs`
- [x] `src/data/greeting-lines.mjs`
- [x] `src/data/morse-talks.mjs`
- [x] `src/core/brain/morse-talk.mjs`
- [x] `src/data/lesson-lines.mjs`
- [x] `src/data/hall-lines.mjs`
- [x] `src/core/disciple/disciple-run.mjs`
- [x] `src/core/disciple/disciple-rules.mjs`
- [x] `src/core/disciple/disciple-review.mjs`
- [x] `src/screens/disciple/ShogiDisciple.vue`
- [x] `src/core/relay/relay-commentary.mjs`

## 組24: ホームと大会のやこび姫（仕上げ済み）

- [x] `src/core/home/play-coach.mjs`
- [x] `src/core/home/home-extras.mjs`
- [x] `src/core/events/ryuo/ryuo-speech.mjs`
- [x] `src/core/events/ryuo/ryuo-milestone.mjs`
- [x] `src/core/events/ryuo/ryuo-next.mjs`
- [x] `src/core/events/ryuo/ryuo-oshi.mjs`
- [x] `src/core/events/meijin-milestone.mjs`
- [x] `src/core/events/meijin-final-day.mjs`
- [x] `src/core/events/meijin-next.mjs`
- [x] `src/core/events/kenshukai-speech.mjs`
- [x] `src/core/events/opponent-memory.mjs`
- [x] `src/core/events/today/today-events.mjs`
- [x] `src/core/events/today/today-words.mjs`
- [x] `src/data/today-news-lines.mjs`
- [x] `src/data/weekly-lines.mjs`
- [x] `src/data/gonin-lines.mjs`
- [x] `src/core/pro-year/pro-title.mjs`
- [x] `src/core/pro-year/pro-milestones.mjs`
- [x] `src/core/pro-year/pro-year-results.mjs`
- [x] `src/core/pro-year/pro-year-origin.mjs`
- [x] `src/core/pro-year/pro-road.mjs`
- [x] `src/screens/events/ShogiTournament.vue`
- [x] `src/screens/events/ShogiMeijin.vue`
- [x] `src/screens/events/ShogiKenshukai.vue`
- [x] `src/screens/events/ShogiShoreikai.vue`
- [x] `src/screens/events/WeeklySheet.vue`
- [x] `src/screens/pro-year/ShogiProYear.vue`
- [x] `src/screens/pro-year/ProFestival.vue`
- [x] `src/screens/pro-year/FestivalSimul.vue`
- [x] `src/screens/pro-year/FestivalKigou.vue`

## 組25: 対局中のやこび姫の助言（仕上げ済み）

- [x] `src/core/coach/coach-advice.mjs`
- [x] `src/core/coach/coach-insight.mjs`
- [x] `src/core/coach/coach-opponent.mjs`
- [x] `src/core/coach/coach-plan-advice.mjs`
- [x] `src/core/coach/coach-reason.mjs`
- [x] `src/core/coach/counter-strategy.mjs`
- [x] `src/core/coach/danger-sensor.mjs`
- [x] `src/core/coach/idle-coach-advice.mjs`
- [x] `src/core/coach/match-assists.mjs`
- [x] `src/core/coach/move-praise.mjs`
- [x] `src/core/coach/move-tesuji.mjs`
- [x] `src/core/coach/tesuji-shape.mjs`
- [x] `src/core/coach/ugly-move.mjs`
- [x] `src/core/match/match-stage.mjs`
- [x] `src/core/match/endgame-start.mjs`
- [x] `src/core/match/learning-setup.mjs`
- [x] `src/core/events/power-scouter.mjs`
- [x] `src/data/read-out-lines.mjs`
- [x] `src/core/effects/move-waza.mjs`
- [x] `src/core/world/player-character.mjs`

## 組26: 対局画面・作戦・振り返りのやこび姫（仕上げ済み）

- [x] `src/screens/match/ShogiMatchGame.vue`
- [x] `src/core/opening/castle-advice.mjs`
- [x] `src/core/opening/opening-fortune.mjs`
- [x] `src/core/opening/opening-guide.mjs`
- [x] `src/core/analysis/guided-review.mjs`
- [x] `src/core/analysis/turning-points.mjs`
- [x] `src/core/analysis/resignation-explanation.mjs`
- [x] `src/core/analysis/research-analysis.mjs`
- [x] `src/composables/match/useGuidedReview.ts`
- [x] `src/core/skill/skill-test-feedback.mjs`
- [x] `src/core/progress/my-abilities.mjs`
- [x] `src/core/progress/play-streak.mjs`
- [x] `src/screens/skill/ShogiSkillTest.vue`
- [x] `src/screens/match/OpeningMaker.vue`
- [x] `src/screens/relay/RelayViewer.vue`
- [x] `src/screens/relay/RelayLivePanel.vue`
- [x] `src/screens/relay/RelayGameList.vue`

## 組27: 将棋教室（仕上げ済み）

- [x] `src/core/school/tutorial-curriculum.mjs`
- [x] `src/core/school/tutorial-callout.mjs`
- [x] `src/core/school/tutorial-runner.mjs`
- [x] `src/core/school/tutorial-problem.mjs`
- [x] `src/core/school/tip-moments.mjs`
- [x] `src/screens/school/ShogiTutorial.vue`

## 組28: 問題集と脳トレ（仕上げ済み）

- [x] `src/core/problems/problem-set.mjs`
- [x] `src/core/problems/review-problems.mjs`
- [x] `src/core/problems/tsume-champ.mjs`
- [x] `src/screens/problems/ShogiProblemSet.vue`
- [x] `src/screens/problems/TsumeChampionship.vue`
- [x] `src/core/brain/brain-sudoku.mjs`
- [x] `src/screens/brain/ShogiBrainTraining.vue`
- [x] `src/screens/brain/BrainPalace.vue`
- [x] `src/screens/brain/BrainPalaceBuilder.vue`
- [x] `src/screens/brain/BrainMemoryBox.vue`
- [x] `src/screens/brain/BrainMemoryTest.vue`
- [x] `src/screens/brain/BrainMorse.vue`
- [x] `src/screens/brain/BrainMorseTalk.vue`
- [x] `src/screens/brain/BrainShogiSense.vue`
- [x] `src/screens/brain/BrainSudoku.vue`
- [x] `src/screens/brain/BrainBoardMemory.vue`
- [x] `src/screens/brain/BrainGlance.vue`
- [x] `src/screens/brain/BrainNBack.vue`
- [x] `src/screens/brain/BrainOrderRecall.vue`
- [x] `src/screens/brain/BrainMentalBoard.vue`

## 組29: 図鑑・解説・ノート（仕上げ済み）

- [x] `src/core/opening/opening-explanations.mjs`
- [x] `src/data/shogi-glossary.mjs`
- [x] `src/core/dex/reference-dex.mjs`
- [x] `src/data/kifu-dex-games.mjs`
- [x] `src/core/analysis/reference-kifu-analysis.mjs`
- [x] `src/screens/dex/ShogiReferenceDex.vue`
- [x] `src/screens/dex/OpeningFortune.vue`
- [x] `src/data/highlight-text.mjs`
- [x] `src/screens/note/YakobiNote.vue`
- [x] `src/screens/research/ShogiResearch.vue`

## 組30: 雪辱の前夜の書き分け（追加）（仕上げ済み）

前の番勝負で負けた相手に、もう一度挑む前夜の電話です。同じ場面を、**前の負け方**で7本に分けました。いま入っている文は、どれもほとんど同じ仮の文です。1本ずつ、題名も`summary`も話題も白紙から書いてください。

- 遊ぶ人は、自分が本当にそう負けたあとで読みます。羽音がその負け方に触れる所を、必ず1か所は入れます。ほかの負け方の話はしません。
- 下に書いた事実から外れることは言いません（何勝何敗か、何手目か、どの駒か、いつの番勝負かは、ゲームが伝えていないので書かない）。
- 7本は、別の年に続けて読まれることがあります。出だし・小道具・終わり方を変えます。
- 台本の決まりは6章の「台本」と同じです。相手の名前は`{holder}`、棋戦の名前は`{title}`です。

- [x] `pro-year/pro-title-eve-revenge`: 負け方が分からないとき。**どう負けたかに触れない**（この1本だけ、上の「必ず1か所」は当てはまらない）
- [x] `pro-year/pro-title-eve-revenge-collapse`: {name}が先にあと1勝としてから、逆転で番勝負を落とした
- [x] `pro-year/pro-title-eve-revenge-sweep`: {name}は1つも勝てずに番勝負を落とした
- [x] `pro-year/pro-title-eve-revenge-close`: 番勝負の最後の1局は、終盤まで互角だった
- [x] `pro-year/pro-title-eve-revenge-slipped`: 番勝負の最後の1局は、{name}が優勢だったのに逆転された
- [x] `pro-year/pro-title-eve-revenge-behind`: 番勝負の最後の1局は、中盤からずっと{name}が苦しかった
- [x] `pro-year/pro-title-eve-revenge-fullset`: 最終局まで戦って落とした（最終局の形勢は分からないので、触れない）

## 組31: 番勝負のあとの夜の書き分け（追加）（仕上げ済み）

番勝負が終わった夜の場面です。同じ場面を、**実際に指した将棋の内容**で分けました。1本ずつ、題名も`summary`も話題も白紙から書いてください。

- 遊ぶ人は、自分が本当にそう指したあとで読みます。下に書いた事実から外れることは言いません（何手目か、どの駒か、どんな戦法か、時間に追われたかは、ゲームが伝えていないので書かない）。
- 「触れる」と書いた台本は、その内容に触れる所を必ず1か所は入れます。「触れない」と書いた台本は、1局の形勢や、どんな手を指したかを言いません。
- 途中の揺れはあるので、「一度も苦しくなかった」「最初から最後まで」とは言いません。
- 台本の決まりは6章の「台本」と同じです。使える差し込みは、それぞれの台本の`vars:`にあります。
- 書かない台本: 同じ名前の最後に`-close`・`-move`が付く4本は、前にあなたが書いた文がそのまま合うので、直しません。先に読んで、出だし・小道具・終わり方が重ならないようにします。

番勝負を最終局で落とした夜（相手は羽音でも善彦でもない）:

- [x] `pro-year/pro-series-close-loss`: 最終局の形勢が分からないとき。最終局まで行って負けたことだけが事実。**形勢に触れない**
- [x] `pro-year/pro-series-close-loss-slipped`: 最終局は、{name}が優勢だったのに逆転された。触れる
- [x] `pro-year/pro-series-close-loss-behind`: 最終局は、中盤から{name}が苦しかった。触れる

番勝負を最終局で勝った夜（相手は羽音でも善彦でもない）:

- [x] `pro-year/pro-series-fullset-win`: 最終局の形勢が分からないとき。最終局まで行って勝ったことだけが事実。**形勢に触れない**
- [x] `pro-year/pro-series-fullset-win-turned`: 最終局は、{name}が苦しかったのを逆転した。触れる
- [x] `pro-year/pro-series-fullset-win-ahead`: 最終局は、中盤から{name}がリードして押し切った。触れる

羽音・善彦との番勝負に敗れた帰り道（特に目立つ手がなかったとき）:

- [x] `pro-year/pro-lost-hanane-miss-3`: 羽音に挑んで届かなかった日。**どんな手を指したかに触れない**
- [x] `pro-year/pro-lost-yoshihiko-2`: 善彦との番勝負に敗れた日。**どんな手を指したかに触れない**

## 組32: 羽音・善彦との最終局の夜の書き分け（追加）（仕上げ済み）

羽音か善彦との番勝負が、最終局まで行って決まった日の場面です。6つの場面を、**最終局の将棋の内容**で分けました。いま入っているのは仮の文です。1本ずつ、題名も`summary`も話題も白紙から書いてください。

- 決まりは組31と同じです（事実から外れない・「触れる」は必ず1か所・「触れない」は形勢も指した手も言わない・「一度も」「最初から最後まで」と言わない）。
- 羽音は対局した本人です。負けた{name}には、6章のとおり不器用に気づかいます。善彦は声だけで、丁寧に、言い切らずに話します。
- ココアの缶と果物屋の誘いは、ほかの台本で使っているので使いません。同じ場面の3本で、出だし・小道具・終わり方を変えます。
- 触るのは下の18本だけです。ほかの台本・文書・テストで直したい所に気づいたら、直さずに、最後の報告に書いてください。
- 書かない台本: 名前の最後が`-close`の台本（下の一覧にある`pro-beat-hanane-take-fullset-close`だけは書く）と`pro-beat-hanane-take-fullset`は、前の文がそのまま合うので直しません。先に読んで、重ならないようにします。

羽音からタイトルを取った日:

- [x] `pro-year/pro-beat-hanane-take-fullset-close`: 最終局は、終盤まで互角だった。触れる
- [x] `pro-year/pro-beat-hanane-take-fullset-turned`: 最終局は、{name}が苦しかったのを逆転した。触れる
- [x] `pro-year/pro-beat-hanane-take-fullset-ahead`: 最終局は、中盤から{name}がリードして押し切った。触れる

羽音の挑戦を退けて、タイトルを守った日:

- [x] `pro-year/pro-beat-hanane-defend-fullset`: 最終局の形勢が分からないとき。**形勢に触れない**
- [x] `pro-year/pro-beat-hanane-defend-fullset-turned`: 最終局は、{name}が苦しかったのを逆転した。触れる
- [x] `pro-year/pro-beat-hanane-defend-fullset-ahead`: 最終局は、中盤から{name}がリードして押し切った。触れる

羽音にタイトルを取られた日:

- [x] `pro-year/pro-lost-hanane-lost-fullset`: 最終局の形勢が分からないとき。**形勢に触れない**
- [x] `pro-year/pro-lost-hanane-lost-fullset-slipped`: 最終局は、{name}が優勢だったのに逆転された。触れる
- [x] `pro-year/pro-lost-hanane-lost-fullset-behind`: 最終局は、中盤から{name}が苦しかった。触れる

羽音に挑んで届かなかった日:

- [x] `pro-year/pro-lost-hanane-miss-fullset`: 最終局の形勢が分からないとき。**形勢に触れない**
- [x] `pro-year/pro-lost-hanane-miss-fullset-slipped`: 最終局は、{name}が優勢だったのに逆転された。触れる
- [x] `pro-year/pro-lost-hanane-miss-fullset-behind`: 最終局は、中盤から{name}が苦しかった。触れる

善彦との番勝負に勝った日（取った日にも守った日にも読まれる）:

- [x] `pro-year/pro-beat-yoshihiko-fullset`: 最終局の形勢が分からないとき。**形勢に触れない**
- [x] `pro-year/pro-beat-yoshihiko-fullset-turned`: 最終局は、{name}が苦しかったのを逆転した。触れる
- [x] `pro-year/pro-beat-yoshihiko-fullset-ahead`: 最終局は、中盤から{name}がリードして押し切った。触れる

善彦との番勝負に敗れた日（取られた日にも届かなかった日にも読まれる）:

- [x] `pro-year/pro-lost-yoshihiko-fullset`: 最終局の形勢が分からないとき。**形勢に触れない**
- [x] `pro-year/pro-lost-yoshihiko-fullset-slipped`: 最終局は、{name}が優勢だったのに逆転された。触れる
- [x] `pro-year/pro-lost-yoshihiko-fullset-behind`: 最終局は、中盤から{name}が苦しかった。触れる

## 組33: 対局の山場での、相手と相棒の一言（追加）（仕上げ済み）

対局中に大きな出来事が起きると、盤の端に短い帯（「苦しい形勢から 逆転」など）が出ます。その帯が消えたすぐあとに、相手か相棒が言う一言です。いま入っているのは仮の文です。1つずつ、その人なら何と言うかで白紙から書いてください。

- 6章の「コードの中の台詞」の決まりに従います。台詞の数と順番は変えません。触るのは下の2つの範囲だけで、ほかに直したい所に気づいたら、直さずに最後の報告に書いてください。
- 出来事は3つです。`reversal`は、{name}が苦しい形勢をひっくり返した直後。`magic`は、{name}が前に指した不思議な手が、実は「羽生マジック」だったと分かった直後。`siege`は、相手の王手が4回以上続き、{name}が全部受けきった直後。
- 相手（`attack`＝攻め将棋の棋士、`defense`＝受け将棋の棋士、`balance`＝どちらでもない棋士、`hanane`＝羽音、`yoshihiko`＝善彦、`disciple`＝弟子）は、**やられた側**です。悔しさ・驚き・感心を、その人らしく短く言います。勝ち誇らず、からかわず、まだ対局の途中なので負けを認めきりません。`attack`〜`balance`は大勢の棋士が使うので、性別や年齢の分かる言葉を使いません。
- 相手の一言は**19文字まで**（「」は数えない）で、終わりに「。」を付けません。
- 相手も相棒も、次の手・狙い・いまの手の良し悪しを言いません（ヒントになるため）。
- 相棒（やこび姫・羽音・百花）の`siege`は、隣で息を詰めて見ていた人の一言です。王手を受けきったことに触れます。こちらは「。」や「！」で終えます。やこび姫の2つには「しのいだ」か「受けきった」を入れます（笑顔の絵を選ぶ印になっています）。
- くり返しのたびの検査に、`npx vitest run src/core/match/climax-voice.test.mjs`も足します。

直すもの:

- [x] `src/data/climax-voice-lines.mjs`: 相手の6人と、やこび姫の`CLIMAX_COACH_SIEGE`
- [x] `src/data/partner-lines.mjs`の`PARTNER_LINES`の`siege`だけ（羽音2つ・百花2つ。ほかの台詞は仕上がっているので触らない）

## 組34: 中継の神の一手・羽生マジックと、「よく見つけたね！」（追加）（仕上げ済み）

中継の解説と、対局中のやこび姫が、めずらしい手をほめる言葉です。いま入っているのは仮の文です。1つずつ、その人なら何と言うかで白紙から書いてください。

- 6章の「コードの中の台詞」の決まりに従います。台詞の数と順番は変えません。触るのは下の範囲だけで、ほかに直したい所に気づいたら、直さずに最後の報告に書いてください。
- くり返しのたびの検査に、`npx vitest run src/core/relay/relay-commentary.test.mjs src/core/coach/found-move.test.mjs`も足します。
  `Cannot read properties of undefined (reading 'config')`と出て全部落ちるのは、台詞のせいではなく、作業フォルダのドライブ文字が小文字（`c:`）のときに起きます。`cd C:/Users/…/shogi-match`のように、大文字で移動し直してから実行します。

### 中継の解説（`src/core/relay/relay-commentary.mjs`）

どれも棋士どうしの対局か、{name}が前に指した対局の中継で、20局に1回くらいしか出ない場面です。`speak(…)`の中は、ふつうの解説者（丁寧語。大勢の棋士が使うので、性別や年齢の分かる言葉を使わない）、`ha(…)`の中は羽音、`yo(…)`の中は善彦の台詞です。そのあとの`'host'`の行は、聞き手のやこび姫です。

**神の一手**（コメント`// 神の一手(magic-move-design.mdの13章)`の下）: 強い人でもまず選ばない、いちばん良い手が指された直後です。

- 解説者は、手の名前（`${text}`）と「神の一手」という言葉を必ず言います。`again ?`のすぐあとの文は、同じ対局で2回目のときの言い方で、上からふつうの解説者・羽音・善彦の順です（`ha(…)`・`yo(…)`の外にあります）。1回目と変えます。
- やこび姫の「`${rarityText(rare.p)}手`」には、「1000人に1人もいない」「100人に3人くらいの」のような言葉が入ります。どれが入っても、すぐ後ろの「手」につながる形にし、「強い人でも、選ぶ人は」に当たる言葉を残します（ないと、何の割合か分からない）。その次の「 AIも、軽く読んだだけだと…」は、AIも見落とした手のときだけ後ろに足す文です。「AI」という言葉と、頭の空白を残します。
- 「こんな手が見えるなんて…」は、珍しさが分からないときの代わりの文です。珍しさを数で言いません。

**羽生マジック**（コメント`// 羽生マジック。`の下）: 前に指した、AIの読みでは損な手（`${trick}`）が、相手を迷わせて、いま形勢が良くなった直後です。ここで初めて種明かしをします。

- 解説者は、`${trick}`と、それが読みの上では損な手だったことを言います。「羽生マジック」という名前は、次のやこび姫が言うので、解説者は言いません。
- やこび姫は「羽生マジック」という名前を必ず言います。
- **間違えた側のことは言いません。** 「ミス」「間違えた」「悪手」「引っかかった」のように、相手を責める言葉を使いません。
- 金の札（`cards.push`の`title`と`text`）は変えません。

**善彦**: 6章では善彦の解説を変えませんが、この2か所の善彦の文（`yo(…)`の4つと、神の一手の2回目の1つ）だけは仮の文なので書き直します。先にファイルの中のほかの`yo(…)`を読み、同じ話し方にそろえます（「まあ、」「あの、」「えぇ、ええ。」と、言葉を選びながらぽつぽつ話す。「！」は使わない）。ほかの`yo(…)`は1字も変えません。

**視聴者のコメント**: 6章では視聴者のコメントを変えませんが、`VIEWER`の`godMove`（8つ）と`magicMove`（8つ）だけは仮の文なので書き直します。

- 動画に流れるコメントです。**きれいな日本語に整えません。** ほかの束（`swing`・`only`など）を先に読み、同じくらい崩した短い言葉にします。「ｗ」や「！」、体言止めも使ってかまいません。長くても16字まで。
- 対局している人をばかにする言葉は入れません。
- `{move}`には「5五角」のような手の名前が入ります。付いている1つは、そのまま残します。

### 対局中のやこび姫（`src/data/found-move-lines.mjs`の3つ）

{name}が、同じくらいの棋力の人の5人に1人も選ばない好手を指した直後の、ほめ言葉です。1局に3回まで、上から順に出ます。

- `${label}`（「☗4五桂」のような手の名前）は必ず残します。
- 小さいスマホの吹き出し2行に収めるため、`${label}`のほかを**27文字まで**にします（空白も数える）。
- 「気づきにくい手を、自分で見つけた」ことをほめます。3つで言い方を変えます。
- 「同じ棋力の人」「○人に1人」のような、人と比べる言葉は使いません。「神の一手」「最善手」とも言いません（別のほめ言葉があるため）。次の手や狙いも言いません。
- 表情は言葉から決まります。「？」「かな」「かも」「みたい」などを入れると、困った顔になって検査で落ちることがあります。

直すもの:

- [x] `src/core/relay/relay-commentary.mjs`: 上の神の一手・羽生マジックの台詞と、コメントの`godMove`・`magicMove`だけ
- [x] `src/data/found-move-lines.mjs`

## 組35: あとから足した、やこび姫の台詞（追加）（仕上げ済み）

ここまでの組のあとに足した台詞と、どの組にも入っていなかった台詞です。話しているのは、全部やこび姫です。1つずつ、やこび姫なら何と言うかで白紙から書いてください。

- 6章の「コードの中の台詞」の決まりに従います。台詞の数と順番は変えません。**下に書いた台詞だけ**を直します。同じファイルのほかの台詞は、仕上がっているか、事務の文なので触りません。ほかに直したい所に気づいたら、直さずに最後の報告に書いてください。
- くり返しのたびの検査に、次も足します（全部落ちて`reading 'config'`と出るときは、組34の説明のとおり、作業フォルダを大文字のドライブ文字で開き直します）。

  ```sh
  npx vitest run src/core/coach src/core/analysis src/core/dex src/core/events/season-award.test.mjs src/core/events/rival.test.mjs src/core/events/ryuo/ryuo-road.test.mjs src/core/problems/tsume-champ.test.mjs
  ```

### 言葉の意味

- **神の一手**: 強い人でもまず選ばないのに、AIが一番いいと言う手。
- **見つけにくい最善手**: 神の一手ほど珍しくはないが、強い人でもあまり選ばない一番いい手。「神の一手」とは言わない。
- **羽生マジック**: AIの読みでは損なのに、相手がつい間違えて、そのあと形勢が良くなった手。良くなった所で初めて種明かしをする。
- 「`${rarityText(…)}手`」には「1000人に1人もいない」「100人に3人くらいの」のような言葉が入ります。「強い人でも、選ぶ人は」に当たる言葉を必ず残します（ないと、何の割合か分からない）。

### 対局中の一言

小さいスマホの吹き出し2行に収めます。

- `src/core/coach/rare-move-watch.mjs`の`magicReveal`: 羽生マジックが決まった瞬間。手の名前と「羽生マジック」の差し込みのほかを**20文字まで**にします。前に長すぎて短くした所なので、伸ばしません。損な手だったのに良くなった、という中身を残します。
- `src/core/coach/move-praise.mjs`: `強い人でも、選ぶ人は…手。`と、`深く読まないと見えない最善手だよ！ …`の2つだけ。1つ目のすぐ後ろに「正に神の一手だよ！」が続くので、つながる形にします（「正に神の一手だよ！」は変えない）。2つ目には「最善手」という言葉を残します。

### 対局のあとの振り返りと、棋譜の解説

- `src/core/analysis/guided-review.mjs`: 羽生マジックの4つだけ。
  - 上の2つは種明かしです。1つ目は{name}が相手の羽生マジックにかかったとき、2つ目は{name}が決めたときです。「羽生マジック」と「強い人」という言葉を残します。かかった{name}を責めず、強い人でもこう返すと伝えます。
  - 下の2つは、その前に、損に見える手が指された所です。「羽生マジック」とはまだ言わず、続きを見たくなるように言います。
- `src/core/analysis/reference-kifu-analysis.mjs`: 羽生マジックの種明かし（`point.magicFrom`）、損に見える手（`case "magic"`）、神の一手（`Number.isFinite(annotation.probability)`の中の2つ）だけ。昔の名局や、ほかの人の対局にも出るので、指した人を{name}と決めつけません。

### 図鑑

- `src/data/shogi-glossary.mjs`: 「神の一手」と「羽生マジック」の`"このアプリでは"`の行だけ。いつ・どこで出るかの説明なので、上の「言葉の意味」と、対局中と棋譜解析で出ることを正しく残します。

### 表彰式のひとこと（`src/core/events/season-award.mjs`の`awardTalk`）

大会や1年が終わって、賞状をもらう場面です。やこび姫が隣で言う、いちばんうれしい一言です。

- `head`（`第${award.no}期、おつかれさま！`）は、優勝した人にも、負けて終わった人にも出ます。どちらにも合うねぎらいにして、`第${award.no}期`で始めます。途中に空白を入れません。
- `award.prize`などには「竜王獲得」「5組 準優勝」「C2順位戦 2位」「挑戦者決定三番勝負 進出」のような賞の名前が入ります。どれが入ってもつながる形にします。
- いちばん下の`default`は、負けて終わった人への言葉です。負けを責めず、次につながる言葉にします。
- 四段昇段には「プロ棋士」、A2クラスには「奨励会」、いちばん上のクラスには「Sクラス」という言葉を残します。
- 台詞の最後に「。」を付けません。`awardTalk`のほかの文（賞状の本文）は変えません。

### 次の相手と好敵手のこと

1行の札に出ます。伸ばしません。

- `src/core/events/rival.mjs`: `rivalTip`の`…さんとは…度目。`の文と「むこうも燃えているはずだよ」、`rivalAhead`の2つだけ。数字と名前の差し込みを残します。「今度こそ！」などの短い言葉は変えません。竜王戦のほうは、勝ち進んでも当たるとは限らないので、言い切りません。
- `src/core/events/ryuo/ryuo-road.mjs`: `opponentArrivalLine`の最後の1つだけ。`${HOW_ARRIVAL[…]}`には「終盤の逆転で」「序盤のリードを守りきって」のような言葉が入ります。「前の回戦」という言葉を残します。

直すもの:

- [x] `src/core/coach/rare-move-watch.mjs`
- [x] `src/core/coach/move-praise.mjs`
- [x] `src/core/analysis/guided-review.mjs`
- [x] `src/core/analysis/reference-kifu-analysis.mjs`
- [x] `src/data/shogi-glossary.mjs`
- [x] `src/core/events/season-award.mjs`
- [x] `src/core/events/rival.mjs`
- [x] `src/core/events/ryuo/ryuo-road.mjs`
