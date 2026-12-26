# 将棋日々

やこび姫と一緒に将棋を指して学べる、ブラウザ用の将棋ゲームです。
単体のWebゲームとして遊べるほか、Webページ・RPG・ノベルゲームに埋め込めます。
思考エンジンのやねうら王（WASM）を同梱していて、サーバー側の処理なしで動きます。
リポジトリ・パッケージ・Custom Elementの名前は`shogi-match`です。

- 公開版: <https://shogi-64125.web.app>
- ライセンス: GPL-3.0-or-later（[ライセンス](#ライセンス)を参照）

## できること

主役は**大会**です。そのほかの機能は、大会をもっと楽しむために強くなるためのものです。
各機能のくわしい説明は[機能の説明](docs/guide/features.md)にあります。

### 大会と物語

- **竜王戦・名人戦**: 架空の棋士たちと期をまたいで戦い、組やクラスを上がってタイトルを目指します。ライバルは天鷺羽音です。
- **今日の対局**: 現実の日付で進む、週に1局の大会です。竜王戦と名人戦が交互に来ます。対局の日が来ると、ホームに大きな札が出ます。
- **ペア将棋**: やこび姫・羽音・百花のだれかと組み、1手ずつ交代で指す2対2の将棋です。
- **今週のお祭り**: 週替わりの決まり（四間飛車の相手・早指し・駒落ち・終盤戦など9つ）で指す1局です。勝つと、その決まりの判子がもらえます。
- **五人抜き**: 終盤だけの5連戦です。くせのある相手に勝つたびに札を1枚もらい、いつ使うかを決めながら大将をめざします。
- **中継（観戦）**: ほかの棋士どうしの対局を、解説と視聴者のコメントつきで観戦します。分身を出場させることもできます。
- **奨励会・研修会・団体戦・詰将棋解答選手権**: プロへの道や、仲間と出る大会、詰将棋の早解き大会です。
- **棋士の1年**: プロ棋士として1年を過ごします。カレンダーの対局日に12の棋戦を指し、研究会・将棋まつり・仕事もあります。
- **師匠の1年**: 弟子をとって育てるモードです。自分で指さなくても遊べます。
- **物語**: ストーリー選択の画面とノベルの場面があります（メインの話は準備中）。

### 指す

- **CPU対局**: 強さは24級〜タイトル保持者並みの50段階です。人間らしく見落とすCPUや、理由を考えて指す将棋AI（論理）とも指せます。
- **やこび姫の補助**: 戦法と囲いを盤の上の矢印で案内し、助言やほめ言葉をくれます。中盤からは作戦ボードと寄せの速度計に変わります。
- **学習対局・2人対局**: 好きな局面から始めたり、閃き（ヒント）と待ったを使ったりできます。1台の端末で2人でも指せます。
- **棋譜解析と振り返り**: 終局後に全局面を解析し、大事な場面をやこび姫と振り返ります。

### 学ぶ・調べる

- **将棋教室**: 基礎のコース・すぐ使えるコツのコース・囲いで凌ぐコースがあります。
- **問題集**: 1〜15手詰めの詰将棋と、自分の対局から作った問題を解きます。
- **棋力測定・棋力テスト**: 対局と16問のテストで、このゲームのCPUと五分に指せるLvを測ります。
- **図鑑と研究モード**: 駒・手筋・定跡・将棋界・用語・棋譜の図鑑と、エンジンで検討できる研究モードがあります。
- **脳トレ道場**: 計算力と記憶力（場所法・モールス信号）の練習と、数独があります。

### 記録

- **やこびノート**: 成績・能力・コレクション・賞状・観戦記などをまとめて見られます。
- **自動保存と引き継ぎ**: 対局はリロードしても続きから指せます。記録は引き継ぎコードかGoogleアカウントで別の端末へ運べます。

## すぐに動かす

Node.js 20以上とnpmが必要です。

```sh
git clone https://github.com/YacobiHime/shogi-match.git
cd shogi-match
npm install
npm run build
npm run opening-editor
```

開発サーバーが起動したら、<http://127.0.0.1:5173/game.html> を開きます。

`game.html`は`dist/`のビルド結果を読み込みます。`src/`を変えたら、`npm run build`をやり直してから開き直してください。
初回の準備と、よくある問題の対処は[ローカル起動・定跡編集ガイド](docs/guide/local-development.md)にまとめています。

### 自分のサーバーへ置く

`game.html`、`dist/`、`vendor/`を同じ階層に置き、HTTPサーバーから`game.html`を開きます。`dist/`はフォルダーごと置いてください。
WASMエンジンは`SharedArrayBuffer`を使うため、サーバーは次の2つのヘッダーを返す必要があります。

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

やねうら王を取得・起動できない場合は、合法手から選ぶ軽量CPUに自動で切り替わります。

## 組み込む

- **Custom Element**: `<shogi-match-game>`（対局画面一式）と`<shogi-match-board>`（盤面だけ）を使えます。
- **URLパラメーター**: `game.html?mode=local`のように、モードや強さの初期値を指定できます。
- **iframe連携**: `game.html`をiframeで開くと、結果を`postMessage`で受け取れます。ティラノスクリプト用のタグもあります。
- **RPG向けランタイム**: `integrations/shogi-rpg.js`で、対局準備・消費する棋具・セーブ連携・敵ごとの定跡を扱えます。

属性・イベント・パラメーターの一覧は[組み込みガイド](docs/guide/embedding.md)にあります。

## 開発

### コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run opening-editor` | 開発サーバーを起動し、定跡エディターを開く（`game.html`も同じサーバーで開ける） |
| `npm run novel-editor` | ノベルの台本の試し読みのページを開く |
| `npm run novel:check` | ノベルの台本を検査する |
| `npm run build` | `dist/`へ配布用ファイルを生成する |
| `npm test` | 自動テスト（Vitest）を実行する |
| `npm run typecheck` | 型チェック（vue-tsc）を実行する |
| `npm run build:hosting` | `firebase-public/`へ公開用ファイルを生成する |
| `npm run deploy` | Firebase HostingとFirestoreのルールへ公開する |
| `npm run import:opening-library` | 定跡エディターで書き出したJSONを、内蔵定跡の上書きデータへ取り込む |
| `npm run optimize:images` | 画像を最適化する |

### フォルダー構成

| 場所 | 内容 |
| --- | --- |
| `src/screens/match/ShogiMatchGame.vue` | 対局画面の本体（ホーム、対局準備、対局、検討） |
| `src/screens/` | 各モードの画面（ホーム・大会・教室・図鑑・ノートなど）。分野ごとのフォルダ |
| `src/core/` | 画面に依存しない処理とテスト（定跡案内、CPU、大会、保存、解析など）。画面と同じ分野ごとのフォルダ |
| `src/composables/` | 対局画面から切り出した処理 |
| `src/data/` | 戦型の定義・問題・棋譜などのデータ（生成物を含む） |
| `src/story/scenes/` | ノベルの台本（書き方は`docs/guide/novel-authoring-guide.md`） |
| `src/tools/opening-editor/`、`src/tools/novel-editor/` | 定跡エディターと、台本の試し読みのページ |
| `integrations/shogi-rpg.js` | 将棋RPG用の対局画面 |
| `vendor/` | やねうら王（WASM）と評価データ |
| `scripts/` | 確認（`check`）・測定（`calibrate`）・データと配布物の作成（`build`）・運用（`ops`）の道具 |
| `docs/` | 機能の説明と書き方（`guide`）・設計文書（`design`）・測定の結果（`results`）・手動検証の記録 |
| `dist/`、`firebase-public/` | 生成物（直接編集しない） |

### 定跡エディター

`npm run opening-editor`で開く「やこび姫 定跡編集」で、戦法・囲いの案内手順を画面上で編集できます。下書きはそのブラウザにだけ保存されます。公開版へ反映するには、書き出したJSONを`npm run import:opening-library`で取り込んでコミットします。手順は[ローカル起動・定跡編集ガイド](docs/guide/local-development.md)にあります。

### Firebase Hostingへ公開

Firebase CLIでログインしていれば、`npm run deploy`で`.firebaserc`に設定したプロジェクトへ公開できます。GitHubのActionsの「Firebase Hostingへ公開」からも公開できます。キャッシュとFirestoreの設定は[組み込みガイド](docs/guide/embedding.md#firebase-hostingへ公開)にあります。

### 関連文書

- [機能の説明](docs/guide/features.md)：各機能のくわしい説明
- [組み込みガイド](docs/guide/embedding.md)：URLパラメーター・Custom Element・iframe連携
- [ローカル起動・定跡編集ガイド](docs/guide/local-development.md)
- [やりたいことリスト](docs/wishlist.md)：まだ作っていない案
- [手動検証の記録](docs/yakobihime-opening-guide-verification.md)
- [CPU難易度の調整方針](docs/results/difficulty-calibration.md)
- 設計文書：`docs/design/`（機能ごと）、遊びとUIの指針は`docs/nintendo-design/`
- 開発に参加するときの約束事：[AGENTS.md](AGENTS.md)

## ライセンス

このゲームはGPL-3.0-or-laterです。ShogiHome 1.28.0（盤面の描画）やtsshogiなど、MITライセンス由来のコードと素材の出典は[NOTICE.md](./NOTICE.md)を参照してください。

配布物にはやねうら王のWASMバイナリ、評価データ、Workerが含まれます。これらを再配布する場合は、各資産のライセンス（GPL-3.0-or-laterを含む）と、ソースコードを提供する条件を守ってください。
