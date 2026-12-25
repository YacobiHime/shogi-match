# Stable Audio Openで効果音を作る指示書

この文書は、手元のGPUで効果音を作ってもらうための指示書です。読む人はこのゲームを知らない前提で書いています。上から順に進めてください。

背景と決まりは`docs/design/sound-design.md`（1章の決まり・4章の案・5章と6章の決めたこと）にあります。作った音をゲームに入れる作業（切り詰め・変換・組み込み）は、受け取ったあとにこのリポジトリの側で行います。作る人がやるのは「音を作って、決めた名前で保存して、記録を残し、ユーザーが選んだ音をまとめる」までです。

はじめはStable Audioのサイトで作る予定でしたが、無料の回数が少ないので、公開されているモデルStable Audio Open 1.0を手元のGPUで動かします（2026-12-21）。

## 1. やること

1. 2章の準備をする（GPUのマシン・Pythonの環境・モデルの利用規約への同意）。
2. 5章のコマンドで、4章の表の音を作る。表は道具（`scripts/sfx-gen/generate.py`）がこの文書から直接読みます。
3. 聞き比べのページを作り、ユーザーが選んだ音だけを`stable-audio-picks.zip`にまとめて渡す（6章）。
4. 7章の「止めて聞くこと」に当たったら、作るのを止めてユーザーに聞く。

作るのは全部で53種類（作り直し40・新しい音13）です。回数の上限がないので、1つの音に6テイク（A〜F）作り、良いものを選びます（全部で318個）。時間が足りなければ、4章の「優先」がAの音から作ります。

## 2. 準備

### マシン

2026-12-25に、VRAM 16GBのRTX 4060 Tiの1台で作ると決めました。下の表は、ほかのマシンも使うときの控えです。

| マシン | GPU | 使い方 |
|---|---|---|
| cyprus・panama・hampton | RTX 4060 Ti | どれか1台で作る（いつでも使える）。空いていれば2〜3台で分ける |
| alexandria | RTX 4060 Ti × 2 | 空いていれば2つのGPUで分ける |
| ananke | RTX 4090 | 空いていればいちばん速い。なくてもよい |
| madagascar | RTX 3060 × 2 | 予備 |
| ulysses | RX 7900 XTX | 使わない（AMDのGPUは準備に手間がかかるため） |

- どれもProxmox（PVE）なので、GPUを渡したVMかコンテナの中で動かします。`nvidia-smi`でGPUが見えることを先に確かめます。
- ほかの人がGPUを使っていたら（`nvidia-smi`でメモリが埋まっていたら）、そのマシンは使いません。
- VRAMは8GBで足りる見込みなので、16GBなら`--cpu-offload`は付けません。足りないと言われたときだけ付けます（遅くなります）。

### Pythonの環境

```sh
git clone https://github.com/YacobiHime/shogi-match.git   # すでにあれば git pull
cd shogi-match/scripts/sfx-gen
python3 -m venv .venv && . .venv/bin/activate
pip install torch          # Linux。WindowsはPyTorchのサイトの案内にあるCUDA版を入れる
pip install -r requirements.txt
python -c "import torch; print(torch.__version__, torch.cuda.is_available(), torch.cuda.get_device_name(0))"
```

- Pythonは3.11以上です（いまのdiffusersが3.11以上を求めるため）。
- 最後の行が`True`とGPUの名前を出せば準備ができています。`False`なら、マシンのドライバが対応するCUDAの版の`torch`を入れ直します（`nvidia-smi`の右上の「CUDA Version」以下の版）。

### モデルの利用規約（ユーザーが行う）

- Stable Audio Open 1.0は、Hugging Faceで利用規約に同意した人だけが落とせます。
- **ユーザー本人が**Hugging Faceにログインし、モデルのページ（https://huggingface.co/stabilityai/stable-audio-open-1.0）で同意します。そのあと、マシンで`hf auth login`（古い版は`huggingface-cli login`）を流し、ユーザーがトークンを入れます。作る人はトークンを自分で作らず、チャットや文書にも貼りません。
- 同意したときのライセンスの名前と、商用利用・再配布について書いてある部分の文を、`stable-audio-raw/license-notes.txt`に写します（作り始める前に1回）。

## 3. どの音にも共通の決まり

### 音の性格（このゲームらしさ）

- 将棋のゲームです。木の駒・畳・和室・和紙・お寺の鈴・拍子木・琴・小さな鈴の「和の、落ち着いた、木と金属の音」にそろえます。
- 明るく、短く、耳に痛くない音にします。電子音のピコピコ・8bit・SF・ゲームセンターの音・EDMのような音にしません。
- 声（人の声・掛け声・笑い声・合唱）を入れません。メロディのある音楽（BGM）にしません。
- 1つの音は1つの出来事だけを鳴らします。前後に無音や余計な音を入れません。

### プロンプト（道具が自動で付ける）

- 4章の英語のプロンプトの最後に、次の共通の文を付けます。

  ```
  , single isolated sound effect, clean studio recording, dry, no music, no melody, no vocals, no background noise, starts immediately, short natural decay
  ```

- ネガティブプロンプトは次の文です。

  ```
  music, melody, drums loop, vocals, speech, singing, crowd chatter, reverb tail, hiss, hum, distortion, 8-bit, chiptune, synth bass, EDM
  ```

- 道具は、この2つの文がこの文書と同じかを毎回確かめます。文を変えるときは、この文書と`generate.py`の両方を直します。
- 長さは表の秒数です。1秒より短い音も1秒で作り、どの音も後ろに0.5秒の余白を足します（短すぎる長さはモデルが苦手なため。切り詰めはこちらで行います）。
- テイクごとのシードは、idとテイクの文字から決まります。どのマシンで作っても、同じテイクは同じ音になります。
- プロンプトを自分で大きく書き換えません。外れが多い音は、聞き比べのあとにこちらで言い換えます。

## 4. 作る音の一覧

表の見方:

- `id`はファイルの名前に使う英数字です。変えないでください。
- 「いまの音」は、いまゲームの中で鳴っている音の作り方（ブラウザの中で数字から作った音）の場所です。作る人は見なくてかまいません。
- 「長さ」は秒です。主な部分は1.5秒以内に鳴り終わる決まりがあります（重い出来事ほど長く、軽い操作ほど短く）。
- 「優先」はA（先に作る）・B・C（時間が足りなければ後回し）です。

### 4-1. お祝いの音（重さの5段。作り直し）

軽い順に、同じ楽器の仲間で大きく・長く・華やかにしていきます。5つを聞き比べたとき「段が上がった」と分かることがいちばん大事です。

| id | どんなときに鳴るか | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `cele-notice` | お知らせ（相手が決まった、など） | `two soft high wind chime notes, gentle Japanese glass furin bell, light notification` | 1 | A | `celebration-sound.mjs`の`notice` |
| `cele-win` | 1局の勝ち | `bright sparkling three-note chime, small Japanese temple bells and glass, quick rising shimmer, happy and short` | 1.5 | A | 同`win` |
| `cele-good` | 節目（昇段・昇級・棋戦優勝・目標達成） | `warm low gong hit followed by sparkling high bells, Japanese rin bowl and chimes, uplifting achievement sound` | 2 | A | 同`good` |
| `cele-title` | タイトルの獲得・防衛 | `rising arpeggio of koto plucks into a shimmering bell chord, Japanese festive fanfare without brass, triumphant but short` | 2.5 | A | 同`title` |
| `cele-legend` | 永世称号・全冠制覇 | `grand rising koto and bell arpeggio, deep resonant temple gong underneath, long shimmering chime chord, majestic Japanese celebration` | 3 | A | 同`legend` |

### 4-2. 操作と育成の音（作り直し）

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

### 4-3. 技の演出の音（手筋・囲い・戦法の名前の帯。作り直し）

| id | どんなときに鳴るか | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `waza-opp` | 相手が技を使った | `short low two-note koto pluck, slightly ominous, subtle` | 0.5 | B | `move-waza.mjs`の`wazaChime`（`mine`がfalse） |
| `waza-normal` | 自分の技（ふつう） | `quick bright two-note koto pluck with light shimmer, skill activated` | 0.6 | A | 同`normal` |
| `waza-rare` | 自分の技（めずらしい） | `quick rising three-note koto phrase with bell shimmer, special skill activated` | 0.8 | A | 同`rare` |
| `waza-legend` | 自分の技（伝説） | `rising four-note koto phrase ending in a high bright bell and soft taiko hit, legendary skill activated` | 1.2 | A | 同`legend` |

### 4-4. 決め手の演出の音（詰ませた一手。作り直し）

盤の上に絵が流れるあいだ鳴ります。絵に合う音にします。

| id | 絵 | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `finish-sumi` | 墨の一筆 | `calligraphy brush swiftly stroking on washi paper, then a soft low wooden thump` | 1 | A | `finish-effects.mjs`の`sumi` |
| `finish-sakura` | 桜吹雪 | `gentle descending small bells like falling cherry petals, airy and delicate` | 1.5 | A | 同`sakura` |
| `finish-kaminari` | 雷 | `sharp lightning crack followed by a short deep thunder rumble, not too long` | 1.5 | A | 同`kaminari` |
| `finish-momiji` | 紅葉 | `autumn wind gust with rustling leaves and two soft low bells` | 1.5 | A | 同`momiji` |
| `finish-kin` | 金の光 | `bright golden shimmering bell chord, magical gold sparkle` | 1.5 | A | 同`kin` |

### 4-5. ノベルの場面の効果音（作り直し）

台本で`sfx:<名前>`と書いた場面で鳴ります（`docs/guide/novel-authoring-guide.md`）。

| id | 名前 | プロンプト | 長さ | 優先 | いまの音 |
|---|---|---|---|---|---|
| `novel-pop` | ぽん（何かが出てくる） | `light cute pop, soft bubble pop, short` | 0.3 | B | `novel-sound.mjs`の`SFX.pop` |
| `novel-chime` | きらり（ひらめき） | `three quick high sparkling glass chimes, idea sparkle` | 1 | A | 同`chime` |
| `novel-impact` | どん（衝撃・決意） | `single deep taiko drum hit with short low boom, dramatic impact` | 1 | A | 同`impact` |
| `novel-koma` | 駒音 | `single shogi piece placed firmly on a wooden board, sharp wooden click` | 0.4 | B | 同`koma` |
| `novel-door` | 戸（戸を開ける・人が来る） | `Japanese sliding wooden door opening, fusuma sliding on its track` | 1 | A | 同`door` |
| `novel-bell` | チャイム（学校） | `Japanese school chime, two slow soft bell tones, distant and gentle` | 2.5 | A | 同`bell` |

### 4-6. 脳トレ道場の音（作り直し）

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

### 4-7. 新しい音（いまは鳴っていない場面）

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

`new-rain`・`new-cicada`・`new-crowd`は背景に繰り返し流す音です。始まりと終わりがつながるよう、途中で大きな音が鳴らないテイクがあるか、聞き比べのときに見ます。

- 表を直すときは、行の形（先頭のセルが`` `id` ``、プロンプトをバッククォートで囲む、長さは数字、優先はA・B・C）を保ちます。生成の道具がこの表を直接読みます。

## 5. 作る

`scripts/sfx-gen/`で、仮想環境に入ってから流します。できたファイルは作り直さないので、途中で止めても、同じコマンドをもう一度流せば続きから作ります。

```sh
python generate.py --dry-run                     # 作る予定と数だけを出す（GPUは使わない）
python generate.py --ids cele-win,ui-select --takes 2   # はじめに2つだけ作って、聞いて確かめる
python generate.py --priority A                  # 優先Aの音を6テイクずつ
python generate.py                               # 残りの全部
```

- 出力は`--out`で変えられます（既定はいまいるフォルダの`stable-audio-raw/`）。
- 2つのGPU、または2台のマシンで分けるときは、`--shard 0/2`と`--shard 1/2`を別々に流します（GPUは`--device cuda:0`・`cuda:1`）。分けたフォルダは、最後に1つにまとめます（`provenance.csv`は見出しの行を1つにしてつなぎます）。
- そのほかの設定: `--takes`（テイクの数）・`--steps`（既定100。増やすと丁寧で遅い）・`--cfg`（既定7。プロンプトに従う強さ）・`--seed-base`（変えると全部のテイクが別の音になる）。
- はじめの2つは、聞いて次を確かめてから先へ進みます。声や音楽が入っていないこと、和の音（鈴・拍子木）に聞こえること。ひどく外れていたら、作るのを止めてユーザーに聞きます。

## 6. ファイルと記録

- 名前は`<id>__<テイク>.wav`です（例: `cele-win__A.wav`〜`cele-win__F.wav`）。44.1kHz・ステレオ・24bitのWAVで、道具がこの名前で保存します。
- 道具は、作った音ごとに`stable-audio-raw/provenance.csv`へ1行書きます（ファイル・id・テイク・プロンプト全文・ネガティブ・長さ・作った長さ・シード・ステップ・cfg・モデル・作った時刻・`local`・GPUの名前）。
- 全部のテイクはWAVで約170MBになり、送りづらいので、**手元で聞き比べて、選んだ音だけを渡します**。
  1. `stable-audio-raw/listen.html`（聞き比べのページ）を作ります。音ごとにA〜Fを鳴らせて、1つか「全部外れ」を選べ、ひとこと書けるもの。選んだ内容はブラウザに残し、`picks.json`（`{ "<id>": { "take": "A", "memo": "" } }`。全部外れは`take`を`null`）に書き出せるようにします。
  2. ユーザーが選びます。AIは音を聞けないので、代わりに選びません。
  3. 選んだ音を`stable-audio-picks/`に`<id>__<テイク>.flac`（24bit。音は劣化せず小さくなる）で置き、`provenance.csv`・`license-notes.txt`・`picks.json`と一緒に`stable-audio-picks.zip`にまとめて、ユーザーに渡します。
- `stable-audio-raw/`は、組み込みが終わるまで手元に残します（選び直すため）。
- どちらもこのリポジトリには入れません。受け取ったあと、こちらで縮めたものだけを`public/audio/sfx/`に置きます。

## 7. 止めて聞くこと

次のときは作るのを止め、ユーザーに聞いてください。

- Hugging Faceのログイン・トークン・利用規約への同意を求められた。
- ライセンスの文から、作った音を「公開のウェブサイトとソースコード（誰でも見られるリポジトリ）で配る」ことが許されるか、はっきり読めない（このゲームは無料で公開していますが、音のファイルは誰でもダウンロードできます）。
- 使えるGPUがない（どのマシンもほかの人が使っている）。
- はじめの2つが、声や音楽が入るなど、ひどく外れていた。
- 道具がエラーで止まり、1回流し直しても同じところで止まる。

## 8. 受け取ったあと（こちらで行うこと。作る人はしなくてよい）

- `picks.json`を見て、選ばれた音と「全部外れ」の音を確かめる。
- 選ばれた音を、頭の無音を切り、長さを表に合わせて切り詰め、大きさをそろえ（お祝い＞技・決め手＞操作の順）、モノラルのMP3（小さく）にして`public/audio/sfx/<id>.mp3`に置く。
- 鳴らす部品は、いまの表の名前（`CELEBRATION_SOUNDS`・`UI_SOUNDS`など）からファイルを引き、読めないときはいまの作った音で鳴らす。効果音のオン/オフに従う。
- モールス信号の音とノベルの文字の音は、作った音のまま残す（押す長さ・話す人ごとの高さに合わせて鳴らすため。`docs/design/sound-design.md`の5章）。
- 外れが多かった音は、プロンプトを言い換えて、その音だけ作り直してもらう（`--ids`）。
