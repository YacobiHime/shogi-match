# Stable Audioで効果音を作る指示書（Muse向け）

この文書は、ブラウザを操作してStable Audioで効果音を作ってもらうための指示書です。読む人はこのゲームを知らない前提で書いています。上から順に進めてください。

背景と決まりは`docs/sound-design.md`（1章の決まり・4章の案・5章の決めたこと）にあります。作った音をゲームに入れる作業（切り詰め・変換・組み込み）は、受け取ったあとにこのリポジトリの側で行います。Museがやるのは「音を作って、決めた名前で保存して、記録を書く」までです。

## 1. やること

1. Stable Audio（https://stableaudio.com）を開き、ユーザーのアカウントでログイン済みの状態を使う。ログインできていなければ止めて、ユーザーに頼む。パスワードや支払い情報を自分で入れない。
2. 3章の表の音を、1つにつき3つずつ（テイクA・B・C）作る。
3. 作った音をダウンロードし（形式は2章の「書き出し」）、4章の名前で保存する。
4. 5章の記録（`provenance.csv`）を書く。
5. 6章の「止めて聞くこと」に当たったら、作るのを止めてユーザーに聞く。

作るのは全部で53種類（作り直し40・新しい音13）、テイクは159個です。生成の回数に上限があるプランなら、3章の「優先」がAの音から作り、残りが足りないときはBとCの音のテイクを2つに減らしてください。

## 2. どの音にも共通の決まり

### 音の性格（このゲームらしさ）

- 将棋のゲームです。木の駒・畳・和室・和紙・お寺の鈴・拍子木・琴・小さな鈴の「和の、落ち着いた、木と金属の音」にそろえます。
- 明るく、短く、耳に痛くない音にします。電子音のピコピコ・8bit・SF・ゲームセンターの音・EDMのような音にしません。
- 声（人の声・掛け声・笑い声・合唱）を入れません。メロディのある音楽（BGM）にしません。
- 1つの音は1つの出来事だけを鳴らします。前後に無音や余計な音を入れません。

### プロンプトの書き方

- 3章の英語のプロンプトをそのまま貼ります。表の「長さ」はStable Audioの長さの設定に入れます。設定できるいちばん短い長さが表より長いときは、その最短の長さで作ります（あとでこちらで切り詰めます）。
- 毎回、プロンプトの最後に次の共通の文を足します（表のプロンプトには含めていません）。

  ```
  , single isolated sound effect, clean studio recording, dry, no music, no melody, no vocals, no background noise, starts immediately, short natural decay
  ```

- 「ネガティブプロンプト」の欄がある画面なら、次を入れます。

  ```
  music, melody, drums loop, vocals, speech, singing, crowd chatter, reverb tail, hiss, hum, distortion, 8-bit, chiptune, synth bass, EDM
  ```

- テイクB・Cは、同じプロンプトでシード（seed）だけを変えて作ります。シードを選べない画面なら、もう一度生成します。
- 結果が明らかに外れたとき（声が入った・音楽になった・違う音が鳴っている）は、そのテイクを捨てて作り直します。3回作り直しても外れるなら、その音は飛ばして記録の`note`に「外れが続いた」と書きます。プロンプトを自分で大きく書き換えません（小さな言い換えは`note`に書けば可）。

### 書き出し

- 形式はWAV・FLAC・M4A（AAC）・MP3のどれでもかまいません。選べるなら、WAV、FLAC、M4A、MP3の順に選びます。サンプリング周波数・チャンネルは既定のままでかまいません。
- 自分でM4Aに変換するなら、AACの256kbps以上にします。MP3からM4Aへの変換はしません（音が2回劣化するため。MP3のまま渡します）。
- 1つの音のテイクA・B・Cは、同じ形式にそろえます。
- 音の切り詰め・大きさの調整・圧縮はしなくてかまいません（こちらで行います）。

## 3. 作る音の一覧

表の見方:

- `id`はファイルの名前に使う英数字です。変えないでください。
- 「いまの音」は、いまゲームの中で鳴っている音の作り方（ブラウザの中で数字から作った音）の場所です。Museは見なくてかまいません。
- 「長さ」は秒です。主な部分は1.5秒以内に鳴り終わる決まりがあります（重い出来事ほど長く、軽い操作ほど短く）。
- 「優先」はA（先に作る）・B・C（回数が足りなければ後回し）です。

### 3-1. お祝いの音（重さの5段。作り直し）

軽い順に、同じ楽器の仲間で大きく・長く・華やかにしていきます。5つを聞き比べたとき「段が上がった」と分かることがいちばん大事です。

| id | どんなときに鳴るか | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `cele-notice` | お知らせ（相手が決まった、など） | `two soft high wind chime notes, gentle Japanese glass furin bell, light notification` | 1 | A | `celebration-sound.mjs`の`notice` |
| `cele-win` | 1局の勝ち | `bright sparkling three-note chime, small Japanese temple bells and glass, quick rising shimmer, happy and short` | 1.5 | A | 同`win` |
| `cele-good` | 節目（昇段・昇級・棋戦優勝・目標達成） | `warm low gong hit followed by sparkling high bells, Japanese rin bowl and chimes, uplifting achievement sound` | 2 | A | 同`good` |
| `cele-title` | タイトルの獲得・防衛 | `rising arpeggio of koto plucks into a shimmering bell chord, Japanese festive fanfare without brass, triumphant but short` | 2.5 | A | 同`title` |
| `cele-legend` | 永世称号・全冠制覇 | `grand rising koto and bell arpeggio, deep resonant temple gong underneath, long shimmering chime chord, majestic Japanese celebration` | 3 | A | 同`legend` |

### 3-2. 操作と育成の音（作り直し）

小さく、短く、何度鳴っても耳が疲れない音にします。お祝いの音より必ず控えめです。

| id | どんなときに鳴るか | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `ui-select` | 札を選ぶ | `tiny soft wooden tap, light click of a shogi piece on wood, subtle UI select` | 0.3 | A | `ui-sound.mjs`の`select` |
| `ui-unselect` | 選んだ札を外す | `tiny soft wooden tap slightly lower and duller, subtle UI deselect` | 0.3 | B | 同`unselect` |
| `ui-open` | シートを開く | `soft paper sliding open, Japanese shoji screen sliding gently, short whoosh` | 0.5 | A | 同`open` |
| `ui-close` | シートを閉じる | `soft paper sliding closed, Japanese shoji screen closing gently, short` | 0.5 | B | 同`close` |
| `ui-decide` | 決めるボタン | `two quick wooden clapper taps, hyoshigi, crisp and light confirmation` | 0.5 | A | 同`decide` |
| `ui-rest` | 休む（体力が戻る） | `calm soft wind chime and a gentle breath of air, relaxing rest sound` | 1.2 | B | 同`rest` |
| `ui-miss` | 失敗・うまくいかなかった | `soft low muted wooden knock, gentle disappointed thud, not harsh` | 0.5 | A | 同`miss` |
| `ui-grow1` | 能力が少し伸びた | `two small rising wooden marimba notes, light growth` | 0.6 | A | 同`grow1` |
| `ui-grow2` | 能力がそこそこ伸びた | `four quick rising wooden marimba notes with a tiny bell on top, growth` | 0.8 | A | 同`grow2` |
| `ui-grow3` | 能力が大きく伸びた | `six quick rising marimba notes ending with a bright small bell sparkle, big growth` | 1 | A | 同`grow3` |

### 3-3. 技の演出の音（手筋・囲い・戦法の名前の帯。作り直し）

| id | どんなときに鳴るか | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `waza-opp` | 相手が技を使った | `short low two-note koto pluck, slightly ominous, subtle` | 0.5 | B | `move-waza.mjs`の`wazaChime`（`mine`がfalse） |
| `waza-normal` | 自分の技（ふつう） | `quick bright two-note koto pluck with light shimmer, skill activated` | 0.6 | A | 同`normal` |
| `waza-rare` | 自分の技（めずらしい） | `quick rising three-note koto phrase with bell shimmer, special skill activated` | 0.8 | A | 同`rare` |
| `waza-legend` | 自分の技（伝説） | `rising four-note koto phrase ending in a high bright bell and soft taiko hit, legendary skill activated` | 1.2 | A | 同`legend` |

### 3-4. 決め手の演出の音（詰ませた一手。作り直し）

盤の上に絵が流れるあいだ鳴ります。絵に合う音にします。

| id | 絵 | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `finish-sumi` | 墨の一筆 | `calligraphy brush swiftly stroking on washi paper, then a soft low wooden thump` | 1 | A | `finish-effects.mjs`の`sumi` |
| `finish-sakura` | 桜吹雪 | `gentle descending small bells like falling cherry petals, airy and delicate` | 1.5 | A | 同`sakura` |
| `finish-kaminari` | 雷 | `sharp lightning crack followed by a short deep thunder rumble, not too long` | 1.5 | A | 同`kaminari` |
| `finish-momiji` | 紅葉 | `autumn wind gust with rustling leaves and two soft low bells` | 1.5 | A | 同`momiji` |
| `finish-kin` | 金の光 | `bright golden shimmering bell chord, magical gold sparkle` | 1.5 | A | 同`kin` |

### 3-5. ノベルの場面の効果音（作り直し）

台本で`sfx:<名前>`と書いた場面で鳴ります（`docs/novel-authoring-guide.md`）。

| id | 名前 | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `novel-pop` | ぽん（何かが出てくる） | `light cute pop, soft bubble pop, short` | 0.3 | B | `novel-sound.mjs`の`SFX.pop` |
| `novel-chime` | きらり（ひらめき） | `three quick high sparkling glass chimes, idea sparkle` | 1 | A | 同`chime` |
| `novel-impact` | どん（衝撃・決意） | `single deep taiko drum hit with short low boom, dramatic impact` | 1 | A | 同`impact` |
| `novel-koma` | 駒音 | `single shogi piece placed firmly on a wooden board, sharp wooden click` | 0.4 | B | 同`koma` |
| `novel-door` | 戸（戸を開ける・人が来る） | `Japanese sliding wooden door opening, fusuma sliding on its track` | 1 | A | 同`door` |
| `novel-bell` | チャイム（学校） | `Japanese school chime, two slow soft bell tones, distant and gentle` | 2.5 | A | 同`bell` |

### 3-6. 脳トレ道場の音（作り直し）

| id | どんなときに鳴るか | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `brain-tick` | 時を刻む | `single soft wooden clock tick` | 0.2 | C | `brain-audio.ts`の`tick` |
| `brain-place` | 札を置く | `soft card placed on a wooden table, gentle tap` | 0.3 | B | 同`place` |
| `brain-ready` | よーい | `single soft wooden block knock, get ready` | 0.4 | B | 同`ready` |
| `brain-go` | はじめ | `bright single bell strike, start signal, clear and short` | 0.6 | B | 同`go` |
| `brain-correct` | 正解（続けて正解すると高くなる） | `single bright small bell ding, correct answer, clean pitch` | 0.5 | A | 同`correct`（高さはこちらで変える） |
| `brain-miss` | まちがい | `soft low muted wooden knock, gentle wrong answer, not harsh` | 0.4 | A | 同`miss` |
| `brain-finish` | 終わり | `two calm bell tones descending, session finished` | 1.2 | B | 同`finish` |
| `brain-stamp` | 判子 | `rubber hanko stamp pressed firmly on paper, satisfying thump` | 0.5 | A | 同`stamp` |
| `brain-best` | 自己ベスト | `sparkling rising chime with a small gong, personal best` | 1.5 | B | 同`best` |
| `brain-lantern` | 灯籠がともる | `soft warm whoosh of a lantern flame lighting up, gentle glow` | 0.8 | C | 同`lantern` |

### 3-7. 新しい音（いまは鳴っていない場面）

| id | どんなときに鳴るか | プロンプト | 長さ | 優先 |
|---|---|---|---|---|
| `new-phone` | ノベルの電話（台本に「電話」が200回以上出る） | `smartphone vibrating on a wooden desk, two short buzz pulses` | 1.5 | A |
| `new-applause` | 表彰式・賞状 | `warm polite applause from a small audience in a hall, short` | 2.5 | A |
| `new-shutter` | 記念撮影 | `single camera shutter click` | 0.4 | B |
| `new-paper` | 結果の札をめくる・観戦記を開く | `single crisp page flip of thick Japanese paper` | 0.5 | A |
| `new-sensu` | 扇子を開く（対局の始まりの札） | `Japanese folding fan snapping open` | 0.5 | B |
| `new-hyoshigi` | 対局・大会の開幕 | `two sharp hyoshigi wooden clapper strikes, opening of a ceremony` | 1 | A |
| `new-check` | 王手 | `short tense low koto string pluck with a sharp accent, danger` | 0.6 | B |
| `new-promote` | 駒が成る | `quick bright upward swish with a small shimmer, power up` | 0.6 | B |
| `new-taiko-roll` | タイトル戦の開幕の札 | `short Japanese taiko drum roll building up and ending on one strong hit` | 2 | B |
| `new-rain` | ノベルの雨の場面（音の背景） | `light rain on a Japanese roof, calm, seamless` | 6 | C |
| `new-cicada` | ノベルの夏の場面（音の背景） | `distant Japanese summer cicadas, calm, seamless` | 6 | C |
| `new-crowd` | 大盤解説会・会場のざわめき（音の背景） | `murmur of a quiet audience in a hall before an event, no clear words` | 6 | C |
| `new-tsume-start` | 詰将棋解答選手権の区間の始まり | `single clear bell strike followed by a short wooden knock, competition start` | 1 | B |

`new-rain`・`new-cicada`・`new-crowd`は背景に繰り返し流す音です。始まりと終わりがつながるよう、途中で大きな音が鳴らないテイクを選んでください（選べなければ3つ作るだけでかまいません）。

## 4. ファイルの名前と置き場所

- 名前は`<id>__<テイク>.wav`（例: `cele-win__A.wav`・`cele-win__B.wav`・`cele-win__C.wav`）。M4Aなら拡張子を`.m4a`、MP3なら`.mp3`にします。
- 全部を1つのフォルダ`stable-audio-raw/`に入れ、終わったら`stable-audio-raw.zip`にまとめます。
- このリポジトリには直接入れません（受け取ったあと、こちらで選んで縮めたものだけを`public/audio/sfx/`に置きます）。zipはユーザーに渡します。

## 5. 記録（provenance.csv）

配ってよいかを後から確かめられるよう、作った音ごとに1行書きます。フォルダ`stable-audio-raw/`に`provenance.csv`として入れます。

```csv
file,id,take,prompt,negative,duration_s,seed,model,created_at,plan,note
cele-win__A.wav,cele-win,A,"<貼ったプロンプト全文>","<ネガティブ>",1.5,12345,"Stable Audio 2.x",2026-12-20T10:00:00+09:00,"<プランの名前>",""
```

- `prompt`は共通の文を足したあとの全文です。
- `model`と`plan`は、画面に出ている名前をそのまま書きます。
- そのとき開いていた利用規約・ライセンスのページのURLと、商用利用・再配布について書いてある部分の文を、`license-notes.txt`に写して同じフォルダに入れます（作り始める前に1回）。

## 6. 止めて聞くこと

次のときは作るのを止め、ユーザーに聞いてください。

- ログインが切れた、プランの選択・支払い・利用規約への同意を求められた。
- いまのプランで、作った音を「公開のウェブサイトとソースコード（誰でも見られるリポジトリ）で配る」ことが許されているか、規約からはっきり読めない（このゲームは無料で公開していますが、音のファイルは誰でもダウンロードできます）。
- 生成の回数・クレジットが、1章の数の半分より少ない。
- サイトの画面が、この指示書と大きく違う（長さを設定できない、WAV・FLAC・M4A・MP3のどれでも書き出せない、など）。

## 7. 受け取ったあと（こちらで行うこと。Museはしなくてよい）

- テイクを聞き比べるページを作り、ユーザーが1つずつ選ぶ（選ぶのは耳で聞ける人）。
- 選んだ音を、頭の無音を切り、長さを表に合わせて切り詰め、大きさをそろえ（お祝い＞技・決め手＞操作の順）、モノラルのMP3（小さく）にして`public/audio/sfx/<id>.mp3`に置く。
- 鳴らす部品は、いまの表の名前（`CELEBRATION_SOUNDS`・`UI_SOUNDS`など）からファイルを引き、読めないときはいまの作った音で鳴らす。効果音のオン/オフに従う。
- モールス信号の音とノベルの文字の音は、作った音のまま残す（押す長さ・話す人ごとの高さに合わせて鳴らすため。`docs/sound-design.md`の5章）。
