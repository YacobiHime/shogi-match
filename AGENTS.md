# shogi-match 作業ガイド

このリポジトリは、将棋ゲーム「将棋日々」です。Vue Custom Elementとして配布します。
ゲームのタイトルは「将棋日々」（画面・ページの題名・README）、`shogi-match`は中の名前（リポジトリ・パッケージ・Custom Element・ファイル名・保存の鍵・メッセージの種類）です。中の名前は、組み込んだ先と遊んだ記録が使えなくなるので変えません。
ふだん変更するのは`src/`です。公開の入口は`game.html`、Firebase Hostingの設定は`firebase.json`にあります。
人間向けの入口の案内は`README.md`（短く保つ）、機能のくわしい説明は`docs/guide/features.md`、組み込みの説明は`docs/guide/embedding.md`、ローカルでの起動と定跡編集の手順は`docs/guide/local-development.md`にあります。
遊びとUIの設計の指針（桜井政博・任天堂のゲーム論とUI論）は`docs/nintendo-design/`にあります。ゲームデザインやUIデザインに関わる作業では、必ずこれを読んでから始めます（下の「遊びとUIの設計指針」）。

## このゲームの柱

- 主役は**大会**（竜王戦・名人戦）と**物語モード**（後で作る）です。
- 将棋教室・問題集（詰将棋）・図鑑・終盤戦・自由対局は、主役を楽しむために強くなるための機能です。
- 設計で迷ったら「大会（と物語）をもっと楽しむことにつながるか」を問います。「つぎはこれ」の練習も、最後は大会へ戻る道として勧めます（`docs/design/first-play-design.md`の0章）。

## ユーザーとの約束（会話を消しても、毎回守ること）

会話の履歴（`/clear`・要約）は消えても、この節は残ります。前の会話で決めた約束はここに書き足します。

- **返事は日本語**で書きます。コード・コミット・文書も日本語です（識別子は英語）。
- **迷っても質問せず、自分で決めて進めます。** 決めた理由（どの設計原則か）は設計文書かコミットの本文に書きます。ユーザーにしか決められないこと（公開・削除など）だけ確かめます。
- **1つの依頼が終わったら、コミットして作業ブランチへpushします。** 作業ブランチの名前は、セッションの指示（システムの指示）にあるものを使います。`git push -q -u origin HEAD:<作業ブランチ>`。
- **mainへのpushとデプロイは、ユーザーが「pushとデプロイ」と言ったときだけ**行います。手順は次の1行です。mainが手元の祖先でないとき（ほかの変更が入った）は止めて、取り込んでから確かめ直します。

  ```sh
  git fetch -q origin main && git merge-base --is-ancestor origin/main HEAD && git push origin HEAD:main && npm run deploy
  ```

  終わったら、公開先（`https://shogi-64125.web.app`）とコミット、公開したサイトをブラウザで確かめたかどうかを報告します。前にpushしただけでmainに出していなかったコミットも一緒に公開されるので、それも伝えます。
- **AIのモデルの名前や型番**を、コミット・文書・コードのコメントに書きません（コミットの末尾の署名の行はセッションの指示どおり）。
- **確かめていないことを確かめたと書きません。** 検証記録（`docs/yakobihime-opening-guide-verification.md`）には「実装・自動テスト済み」と書き、実際に遊んでの確認はユーザーがするまで「未確認」とします。報告でも、テスト・型・ビルド・ブラウザのどれを確かめたかを分けて言います。
- **キャラクターの書き方（羽音・百花）**：人物と口調は`docs/guide/characters.md`を最優先します（古い`docs/guide/hanane-character.md`は削除済み）。羽音は敬語を使わず、「！」もふだん使いませんが、物語の内容によってごく稀に使う予定です（2026-11-28のユーザーの指定。ノベルの台本では頭に`exclaim: 羽音`を書いた場面だけ許し、検査は止めずに知らせる。推敲の道具に機械的に消させない。`docs/design/text-polish-design.md`の2章）。羽音はプレイヤーを名前呼び捨て（`{name}`。名前の差し込みがないコード台詞では呼ばずに書き、要るときだけ「君」）にします。また、羽音は不器用ながら相手を慰めよう・元気づけようとします（定型文の慰めではなく、不器用に話しかけたり、飲み物をくれたり、何かに誘ったりして「これってもしかして慰めてくれているのか……？」となる距離感。裏目に出ることもある。慰めを一切言わないわけではない）。百花も羽音を呼び捨て（「羽音」）にします（メインストーリー最序盤の「天鷺さん」はユーザー側で書くため例外）。CPUの強さの上限はLv50（下の「CPU」）。
- **ノベルのリポジトリ（`YacobiHime/novel`）はミステリー作品**です。**ミステリーの部分（黒姫真理の計画と裏の顔・犯罪組織YATA・事件・暗号と情報戦・続が真理の協力者であること）だけは使わず、それ以外（人物の性格・口調・経歴・人間関係、燈ヶ丘高校などの舞台、テーマ、将棋の設定）は自由に参考にしてよい**です。将棋の作品にうまく取り込めるなら何でも使ってかまいません（2026-11-01のユーザーの指定。2026-10-31の「キャラクター性だけ」から広げた）。使える部分のまとめは`docs/guide/novel-reference.md`、羽音の性格と口調は`docs/guide/characters.md`。このゲームですでに決めたこと（羽音がプロの新四段・敬語と「！」なし、など）と食い違うときは、このゲームの決定を優先します。
- 型エラーは0件のままにします（下の「検証」）。
- **盤面や駒を画面に出すときは、既存の盤と駒の素材を使います**（2026-11-21のユーザーの指定）。自分で升目や漢字の駒を描かず、対局と同じ部品`ShogiMatchBoard.vue`（読むだけなら`allow-move`を切る。枠の大きさの合わせ方は`TeamPeekSheet.vue`の`onBoardResize`・`layoutBoardBox`）を使います。モックアップでも、なるべく既存の素材の写真を使います。キャラクターも同じで、モックアップには`public/characters/`の立ち絵を使います（2026-12-22のユーザーの指定）。

## 1つの依頼の進め方

1. **読む**: ゲームやUIに触れるなら`docs/nintendo-design/`（下の「遊びとUIの設計指針」）、上の索引で関係する場所と設計文書（くわしくは`docs/agents/code-map.md`の行）。
2. **設計する**: 新しい遊びや画面は、その機能の設計文書（`docs/design/*-design.md`）に章を足して、「機能設計メモのテンプレート」の形で決めたことと原則を書きます。続きの依頼は同じ文書に章を足します（例: `docs/design/tournament-relay-design.md`の11〜13章）。
3. **作る**: 画面に依存しない処理は`src/core/<分野>/*.mjs`に置き、テスト（`*.test.mjs`）を書きます。画面はVueの部品、対局画面とのつなぎは`ShogiMatchGame.vue`か`src/composables/match/`。
4. **確かめる**: `npm test`・`npm run typecheck`・`npm run build`・`git diff --check`と、画面を変えたらブラウザで3つの大きさ（下の「検証」）。
5. **文書を直す**: 設計文書に「実装（日付、実装・自動テスト済み）」の節、`docs/guide/features.md`の機能の説明（新しいモードならREADMEの「できること」にも1行）、`docs/agents/code-map.md`の行（新しい分野ならこの`AGENTS.md`の索引にも1行）、検証記録の1行。
6. **コミットしてpush**し、ユーザーに日本語で短く報告します（何ができたか、確かめたこと、確かめていないこと）。

### コミットの本文と、設計原則の書き方

本文の箇条書きには、その決定がどの原則に基づくかを括弧で書きます。記号は次のとおりです（過去のコミットには揺れがあります）。

| 記号 | 文書 | 例 |
| --- | --- | --- |
| `D:章` | `docs/nintendo-design/Game_Nintendo_Design.md` | `(D:2-2 溜めと解放)` |
| `G:章` | `Game_Nintendo_Implementation.md` | `(G:3 出来事の重さと演出)` |
| `UD:章` | `UI_Nintendo_Design.md` | `(UD:4-1 対局画面)` |
| `U:章` | `UI_Nintendo_Implementation.md` | `(U:7-4 操作しやすさ)` |
| `N:章` | `UI_Nintendo.md` | `(N:6-1)` |
| `S:章` | `Game_Sound.md` | `(S:3 アタック強め)` |
| `W:章` | `Game_Theory_World.md` | `(W:3 負けを進みに変える)` |

本文の最後の箇条は「設計はn章、README・AGENTS.md・検証記録を更新」のように、直した文書を書きます。

## 最初に確認する場所

分野ごとの入口だけを書きます。関数・保存の鍵・CSSのクラス・章の番号まで書いたくわしい版は`docs/agents/code-map.md`です。作業する分野の行を`grep`で引いて読みます（全部は読まない）。設計文書は`docs/design/`の下です（ほかの場所のものだけ、`guide/`・`results/`から書きます）。

フォルダは分野で分けています。`src/core/<分野>/`（画面に依存しない処理とテスト）と`src/screens/<分野>/`（画面）は同じ名前です。新しいファイルは、いちばん近い分野のフォルダに置きます（`src/`・`src/core/`・`scripts/`・`docs/`の直下には足さない）。

| 場所 | 中身 |
| --- | --- |
| `src/core/` | `rules`（ルールと盤）・`ai`（CPUとエンジン）・`coach`（やこび姫の助言）・`effects`（演出と音の判定）・`analysis`（棋譜解析と研究）・`opening`（定跡と戦型）・`match`（対局の進み方と保存）・`skill`（棋力）・`events`（大会。`parts`・`ryuo`・`team`）・`world`（棋士の世界）・`relay`（中継）・`pro-year`・`disciple`・`school`（教室）・`problems`・`brain`・`dex`・`home`・`story`・`progress`（ノートと記録）・`save`（保存・同期・通信）・`app`（画面の一覧など全体）・`embed`（組み込む側に出す部品） |
| `src/screens/` | 上と同じ分野の画面。`match`に対局画面、いくつもの画面で使う部品は`parts` |
| `src/`のほか | `composables`・`audio`（音を鳴らす）・`board`（局面）・`data`・`story`（台本）・`renderer`（盤の描画）・`tools`（エディター）・`embed`（ノベル連携） |
| `scripts/` | `check`（画面・台本・定跡の確かめ）・`calibrate`（強さの測定）・`portrait`（立ち絵から素材を作る）・`build`（データと配布物を作る）・`ops`（届いた意見と定跡）・`lib` |
| `docs/` | `design`（設計）・`guide`（説明と書き方）・`results`（測定の結果）・`mockups`・`agents`・`nintendo-design` |

| 分野 | 入口のファイル | 設計文書 |
| --- | --- | --- |
| 対局画面・状態遷移・やこび姫の表示 | `src/screens/match/ShogiMatchGame.vue`・`.css`、切り出した部品は`src/composables/match/` | — |
| 「つぎはこれ」・大会への誘い・弱点の練習 | `src/core/home/play-coach.mjs`・`home-roadmap.mjs`・`home-extras.mjs`・`src/core/skill/play-insight.mjs` | `first-play-design.md`・`home-next-adaptive-design.md` |
| ホーム（タブ・大きな相棒のホーム・きせかえ・今までの形） | `src/screens/home/HomeLobby.vue`・`HomeClassic.vue`・`HomeBackdrop.vue`・`HomeDressSheet.vue`、縦・横・スマホの横の判定`src/composables/match/useHomeShape.ts`、対局画面の`home*`、`src/core/home/home-skin.mjs`・`src/core/home/home-tab-cards.mjs`・`home-tab-stats.mjs`・`src/screens/home/HomeIcon.vue`。足したら`node scripts/check/home-fit-check.mjs`で溢れを確かめ、新しい1行にしない | `home-roadmap-design.md`（5〜9章。はじめの形は今までの形で9-20・9-23・9-24、新しい形は9-19・9-22） |
| 近くの遊び（育つ景色）・「つぎ」の印・めざす先 | `src/core/home/home-near.mjs`・`src/composables/match/useNearPlays.ts`・`src/screens/home/PlayNearby.vue` | `home-roadmap-design.md`（10章） |
| 対局中の棋譜の書き出し | `src/core/rules/kifu-export.mjs` | `kifu-export-design.md` |
| 対局準備の画面 | 対局画面の`pregameSides`・`pregameCommonRows`、`src/composables/match/pregameOptions.ts`・`src/screens/parts/PregamePicker.vue` | `local-two-player-design.md` |
| 戻る操作と来た場所へ戻る | `src/core/app/screen-stack.mjs`、対局画面の画面の一覧`screens`、`src/composables/useBackNavigation.ts` | `return-path-design.md`・`tournament-parts-design.md`（4章） |
| 画面の大きさによる配置 | `src/composables/useResponsiveLayout.ts`、`src/screens/match/ShogiMatchGame.css`の「レイアウト: 縦積み」、`node scripts/check/layout-resize-check.mjs`・`play-through-check.mjs` | `stable-board-layout-design.md` |
| 戦法・囲いの手順・完成条件・分類 | `src/core/opening/opening-guide.mjs`・`opening-audit.mjs`、`scripts/check/opening-guide-audit.mjs` | `opening-guide-integrity-design.md` |
| 作戦カード・囲いのおすすめ | `src/core/opening/opening-catalog.mjs`・`opening-unlocks.mjs`・`opening-formation.mjs`・`castle-advice.mjs`、`src/screens/match/OpeningPlanSheet.vue` | `opening-guide-ux-design.md` |
| 自作の定跡 | `src/core/opening/my-openings.mjs`・`my-opening-branches.mjs`・`opening-submit.mjs`、`src/screens/match/OpeningMaker.vue` | `custom-opening-design.md` |
| 序盤のあとの補助（作戦ボード・寄せの速度計） | `src/core/opening/phase-guide.mjs` | `phase-guide-design.md` |
| 定跡エディターの上書きデータ・解説文 | `src/data/opening-guide-overrides.mjs`（生成物）・`src/core/opening/opening-explanations.mjs` | `guide/local-development.md` |
| 戦型検出・★の演出 | `src/core/opening/formation-tracker.mjs`・`formation-catalog.mjs`、`src/data/formation-rules.mjs`・`formation-catalog.mjs` | `formation-detect-design.md` |
| やこび姫の助言・称賛・危機センサー | `src/core/coach/coach-advice.mjs`・`coach-insight.mjs`・`coach-reason.mjs`・`coach-advice-scheduler.mjs`・`danger-sensor.mjs`・`move-praise.mjs`・`god-move.mjs`・`habu-magic.mjs`・`rare-move-watch.mjs`・`found-move.mjs` | `coach-advice-expansion-design.md`・`coach-plan-advice-design.md`・`magic-move-design.md` |
| CPUの強さ・選び方（Lv0〜44は人間の指し手の予測で指す） | `src/core/ai/human-policy-levels.mjs`・`human-move-choice.mjs`・`human-policy.mjs`・`src/composables/match/useHumanPolicy.ts`（重みは`vendor/human-policy.bin`、作り方は`scripts/human-policy/`）、予測が使えないときは`src/core/ai/strength-settings.mjs`・`level-ladder.mjs`・`logic-ai.mjs`・`aware-move-choice.mjs`・`human-model.mjs`・`cpu-opening-repertoire.mjs` | `results/difficulty-calibration.md`・`level-ladder-design.md`・`cpu-human-model-design.md`・`logic-ai-design.md` |
| 将棋AI（論理）・理由で指す | `src/core/ai/reason-think.mjs`・`logic-search.mjs`・`reason-opponent.mjs` | `disciple-mode-design.md`（34・40・41章） |
| 棋譜解析・振り返り | `src/core/analysis/kifu-analysis.mjs`・`guided-review.mjs`、`src/composables/match/analysisEngines.ts`・`useGuidedReview.ts` | — |
| リロード復元 | `src/core/match/match-persistence.mjs` | — |
| プレイヤー名 | `src/core/progress/player-name.mjs` | `player-name-design.md` |
| 棋力測定・棋力テスト | `src/core/skill/skill-estimate.mjs`・`player-rating.mjs`・`guided-play.mjs`・`skill-profile.mjs`・`skill-test.mjs`、`src/screens/skill/ShogiSkillTest.vue`（問題の束は`scripts/build/build-skill-test-items.mjs`で作る。手で書き換えない） | `skill-measure-design.md`・`skill-assessment-design.md` |
| 大会の部品（どの大会も同じ流れで始め・記録し・やめる。足し方は3章） | `src/core/events/parts/`、対局画面の`tournamentHosts` | `tournament-parts-design.md` |
| 竜王戦・名人戦・棋士の世界 | `src/core/events/ryuo/ryuo*.mjs`・`src/core/events/meijin.mjs`・`src/core/world/tournament-world.mjs`・`src/core/match/time-control.mjs`・`match-stage.mjs`・`match-presence.mjs`、`src/screens/events/ShogiTournament.vue`・`ShogiMeijin.vue` | `tournament-design.md`・`meijin-design.md`・`tournament-strength-spread-design.md`・`tournament-match-presence-design.md`・`player-abilities-design.md`・`player-world-note-design.md` |
| 中継（観戦）・本局 | `src/core/relay/relay-*.mjs`・`src/core/ai/engine-game.mjs`、`src/screens/relay/RelayViewer.vue`・`RelayLivePanel.vue` | `tournament-relay-design.md` |
| 大盤解説会（会場の4人と次の一手を当て合う・色紙帳） | `src/core/relay/relay-hall.mjs`・`shikishi.mjs`・`src/composables/match/useRelayHall.ts`、`src/screens/relay/HallBand.vue`・`ShikishiBook.vue`・`src/screens/events/TeamHallLinks.vue`（仮の言葉は`src/data/hall-lines.mjs`・`shikishi-words.mjs`） | `board-commentary-event-design.md` |
| 今日の対局（現実の日付で週に1局。竜王戦と名人戦が交互・ほかの棋士の結果） | `src/core/events/today/today-*.mjs`・`src/data/today-news-lines.mjs`・`src/composables/match/useTodayMatch.ts`、`src/screens/events/TodayMatchSheet.vue`・`JunniTable.vue`・`src/screens/home/TodayBanner.vue`（ドットの字`src/data/dot-letters.mjs`は`scripts/build/build-dot-letters.mjs`で作る） | `today-match-design.md` |
| ペア将棋（相棒と1手ずつ交代で指す2対2） | `src/core/events/pair/pair-*.mjs`・`src/data/pair-lines.mjs`・`src/composables/match/usePairMatch.ts`、`src/screens/events/PairSheet.vue`・`PairTurns.vue` | `pair-shogi-design.md` |
| 今週のお祭り（週替わりの決まりで1局） | `src/core/events/weekly/weekly-*.mjs`・`src/data/weekly-lines.mjs`・`src/composables/match/useWeeklyFestival.ts`、`src/screens/events/WeeklySheet.vue` | `weekly-festival-design.md` |
| 五人抜き（終盤だけの5連戦。勝つと札を1枚） | `src/core/events/gonin/gonin-*.mjs`・`src/data/gonin-lines.mjs`・`src/composables/match/useGonin.ts`、`src/screens/events/GoninSheet.vue`（局面`src/data/gonin-starts.mjs`は`scripts/build/build-gonin-starts.mjs`で作る） | `gonin-nuki-design.md` |
| 覚えている棋士（前の相手が作戦を研究してくる）・感想戦（負けた相手に1か所教わる） | `src/core/events/opponent-memory.mjs`・`src/composables/match/useOpponentMemory.ts`、`src/core/analysis/lesson-point.mjs`・`src/composables/match/useLessonPoint.ts`・`src/data/lesson-lines.mjs`、`src/screens/events/LessonSheet.vue` | `opponent-memory-design.md` |
| 好敵手（何度も当たった棋士。名鑑から1局申し込める）・あなたとの通算成績（通算はここを通して出す） | `src/core/events/rival.mjs`・`head-to-head.mjs`・`friendly.mjs`・`src/composables/match/useRivals.ts`・`useFriendly.ts`（仮の言葉は`src/data/rival-words.mjs`） | `rival-design.md` |
| 読み切り（詰みを読み切ったと合図する） | `src/core/match/read-out.mjs`・`src/composables/match/useReadOut.ts` | `read-out-design.md` |
| 礼とひとこと（相手に話しかける） | `src/core/match/greeting.mjs`・`src/data/greeting-lines.mjs`・`src/composables/match/useGreeting.ts`、`src/screens/match/GreetingTalk.vue`・`GreetingResult.vue` | `greeting-design.md` |
| 寄せの記録・観戦記・自分の対局の中継 | `src/core/match/mate-finish.mjs`・`src/core/relay/game-kansenki.mjs`・`kansenki-writer.mjs`・`my-games.mjs` | `mate-finish-design.md` |
| タイトル戦の二日制・封じ手 | `src/core/match/title-day.mjs`、`src/screens/match/TitleDaySheet.vue`・`SealBreak.vue` | `title-match-day-design.md`・`seal-break-design.md` |
| 賞状 | `src/core/events/season-award.mjs`、`src/screens/events/SeasonAward.vue`（縦書きは`src/screens/parts/VerticalText.vue`） | `season-award-design.md` |
| 団体戦 | `src/core/events/team/team-*.mjs`、`src/screens/events/ShogiTeamBattle.vue` | `team-battle-design.md` |
| 棋士の1年 | `src/core/pro-year/pro-*.mjs`、`src/screens/pro-year/ShogiProYear.vue` | `pro-year-design.md` |
| 師匠の1年 | `src/core/disciple/disciple-*.mjs`、`src/screens/disciple/ShogiDisciple.vue` | `disciple-mode-design.md` |
| 棋士の道（研修会→奨励会→棋士の1年→師匠の1年の入口） | `src/core/pro-year/pro-road.mjs`、`src/screens/pro-year/ProRoad.vue`・`ProRoadMap.vue` | `pro-road-design.md` |
| 研修会・奨励会 | `src/core/events/kenshukai.mjs`・`shoreikai.mjs`、`src/screens/events/ShogiKenshukai.vue`・`ShogiShoreikai.vue` | `kenshukai-design.md`・`shoreikai-design.md` |
| 詰将棋解答選手権 | `src/core/problems/tsume-champ.mjs`・`tsume-champ-record.mjs`、`src/screens/problems/TsumeChampionship.vue` | `jantama-reference-design.md`（21章） |
| 大会をやめる・難易度を変える・世界を戻す | `src/core/events/tournament-withdraw.mjs`・`src/core/world/world-change.mjs`・`world-reset.mjs` | `tournament-withdraw-design.md` |
| 物語（ストーリー選択） | `src/screens/story/ShogiStory.vue`・`src/screens/parts/PickFrame.vue`・`PickCard.vue`、`src/core/story/story-mode.mjs`・`story-main.mjs`（メインの話の目録） | `story-mode-design.md` |
| ノベルの場面 | `src/screens/parts/NovelScene.vue`、`src/core/story/novel-*.mjs`、台本は`src/story/scenes/`。**台本を書く・直すときは必ず`docs/guide/novel-authoring-guide.md`を読む**。外部のAIに作り直しを頼む指示書は`docs/guide/novel-rewrite-agent.md`（直接編集する。変えてはいけない所は`npm run novel:rewrite-check`）と`novel-rewrite-prompt.md`（お試しの20本を貼って頼む）、ノベル側の人物設定は`docs/guide/characters.md` | `novel-scene-design.md` |
| 将棋教室 | `src/screens/school/ShogiTutorial.vue`、`src/core/school/tutorial-*.mjs`・`castle-siege*.mjs`・`tip-moments.mjs` | `nyumon-mode-design.md` |
| 技の演出 | `src/core/effects/move-waza.mjs`、`src/screens/match/WazaCutin.vue`・`src/audio/waza-audio.ts` | `move-waza-design.md` |
| 珍しい出来事・決め手の演出・相棒 | `src/core/effects/rare-feats.mjs`・`finish-effects.mjs`・`src/core/progress/partner.mjs`・`partner-help.mjs`（相棒のここぞ）・`src/core/home/home-partner.mjs`、`src/data/partner-lines.mjs` | `jantama-reference-design.md`・`partner-help-design.md` |
| 1局の山場と名前・人に見せる画像 | `src/core/match/game-name.mjs`・`game-climax.mjs`・`src/composables/match/useGameClimax.ts`、`src/core/progress/share-card.mjs`・`src/composables/useShareCard.ts`・`src/screens/parts/ShareCardSheet.vue` | `game-climax-design.md`・`highlight-card-design.md`（8章） |
| 名場面の札（ノートのコレクション・表紙） | `src/core/progress/highlight-cards.mjs`・`src/composables/match/useHighlightCards.ts`・`src/composables/useNoteHighlights.ts`、`src/screens/note/HighlightAlbum.vue`・`HighlightSheet.vue`、`src/data/highlight-text.mjs` | `highlight-card-design.md` |
| 盤の見える化（駒の損得・利き） | `src/core/rules/piece-points.mjs`・`src/core/coach/board-insight.mjs`・`src/core/rules/exchange-eval.mjs` | `material-guide-design.md` |
| 将棋問題集 | `src/screens/problems/ShogiProblemSet.vue`、`src/core/problems/problem-set.mjs`・`review-problems.mjs`・`problem-solver.ts`（`src/data/*tsume*`は外部データ。手で書き換えない） | `missed-mate-problems-design.md`・`problem-set-timing-design.md` |
| 研究モード | `src/screens/research/ShogiResearch.vue`、`src/composables/useResearchEngine.ts`、`src/core/analysis/research-*.mjs`・`src/core/rules/position-editor.mjs` | `research-mode-design.md` |
| 図鑑 | `src/screens/dex/ShogiOpeningDex.vue`・`ShogiReferenceDex.vue`、`src/core/dex/reference-dex.mjs`、`src/data/kifu-dex-games.mjs` | `match-dex-design.md`・`kifu-dex-design.md` |
| やこびノート | `src/screens/note/YakobiNote.vue`、`src/core/progress/collection.mjs`・`my-abilities.mjs`・`style-usage.mjs` | `player-world-note-design.md` |
| 脳トレ道場 | `src/screens/brain/ShogiBrainTraining.vue`・`src/screens/brain/`、`src/core/brain/brain-*.mjs`・`memory-*.mjs`・`palace-*.mjs`・`morse-*.mjs` | `brain-training-design.md` |
| 展示とデータリセット | `src/core/save/exhibit-reset.mjs`・`data-reset.mjs`、`scripts/build/build-exhibit.mjs`。**新しい保存の鍵を足したら`RESET_GROUPS`かテストの`SETTING_KEYS`に入れる** | `exhibit-design.md`・`data-reset-design.md` |
| 引き継ぎとGoogleアカウントの同期 | `src/core/save/save-transfer.mjs`・`save-cloud.mjs`・`cloud-sync.mjs`、`src/composables/useCloudSync.ts`・`auth.html` | `save-transfer-design.md`・`cloud-sync-design.md` |
| 遊んでいる人の数・開発者への意見 | `src/core/save/play-stats.mjs`・`feedback.mjs`、`firestore.rules`（種類を足したらルールも直す） | `play-stats-design.md`・`feedback-design.md` |
| 効果音 | `src/core/effects/celebration-sound.mjs`・`ui-sound.mjs`、`src/audio/sfx-audio.ts`、ファイルの音は`src/core/effects/sfx-files.mjs`・`src/audio/sfx-samples.ts`（作る道具は`scripts/sfx-gen/synth.py`） | `sound-design.md`・理論は`nintendo-design/Game_Sound.md` |
| iframe・ノベル連携 | `src/embed/novel-bridge.ts`、`integrations/shogi-rpg.js` | — |
| 文章の推敲 | `.claude/skills/yomiyasu/`・`.yomiyasu-words/`・`scripts/build/polish-commas.py` | `text-polish-design.md` |
| 手動検証の記録 | — | `yakobihime-opening-guide-verification.md` |
| いずれ作る案（やりたいことリスト。実装面と、ユーザーが作る素材面に分ける） | — | `wishlist.md` |
| 見た目をユーザーの素材で作り直す（分担・素材の決まり・順番・見本3回分。描いてもらう物の一覧は`guide/ui-art-list.md`） | — | `handmade-ui-design.md` |
| 立ち絵から素材を作る（版画・ドット・線画・影絵・切り抜き） | `scripts/portrait/materials.py`・`colors.json` | `guide/portrait-materials.md` |
| 遊びとUIの設計の指針 | — | `nintendo-design/`（下の「遊びとUIの設計指針」） |

文書と実装が食い違う場合は、テスト済みのコードを現在の仕様として扱います。同じ変更で文書も直してください。
ただし、ユーザーが手動で検証した結果を、自動テストだけで「動作確認済み」へ書き換えてはいけません。

## コミットメッセージ

- 日本語で書きます。件名は`<種別>: <内容>`の一行です。例: `fix: 角換わり手順の中断判定を修正する。`
- 種別には`feat`、`fix`、`style`、`perf`、`refactor`、`tune`、`docs`、`chore`、`revert`などを使います。
- 内容は、何を変えたかを体言止めか「〜する」の形で書きます。末尾には句点「。」を付けます。
- 補足が要るときは、本文を1行空けて箇条書きで書きます。設計原則の書き方は上の「コミットの本文と、設計原則の書き方」。

## 実装上の重要事項

### 遊びとUIの設計指針

- ゲームデザインやUIデザインに関わる作業では、**必ず**`docs/nintendo-design/`の文書を読んでから始めます。小さな修正でも省きません。
  - 対象は、遊び・演出・ご褒美・難易度・教え方・やこび姫の台詞と、画面の配置・操作・ボタン・文言・色・アニメーションを、新しく作る・変える・直す作業すべてです。
  - 設計する（何を作るか決める）ときは`*_Design.md`、コードを書くときは`*_Implementation.md`を読みます。両方に当たる作業では両方を読みます。
  - 文書は次の7つです。
    - `Game_Nintendo_Design.md`と`Game_Nintendo_Implementation.md`：遊び・演出・ご褒美・難易度・教え方
    - `UI_Nintendo_Design.md`と`UI_Nintendo_Implementation.md`：画面・操作・文言
    - `UI_Nintendo.md`：UI論の根拠と出典
    - `Game_Sound.md`：効果音の理論と、このゲームでの作り方（効果音を作る・選ぶ・鳴らす場所を決めるときに読む）
    - `Game_Theory_World.md`：任天堂と桜井政博氏のほかの会社と作り手の考え（新しい遊びを考えるときに読む）
- 設計を決めたら、どの原則に基づいたかを、設計文書（`docs/design/`）か、コミットの本文に書きます。新しい遊びや画面は、`Game_Nintendo_Design.md`の「機能設計メモのテンプレート」の形で設計文書に残します。
- 実装したら、`*_Implementation.md`の「実装後のチェックリスト」で確かめます。
- これらの文書にある時間や段階の数値は初期値です。触って調整したら、文書の表も直します。
- これらの文書とこの`AGENTS.md`が食い違ったら、`AGENTS.md`に従い、文書のほうを直します。

### 文章の推敲（yomiyasu）

- 日本語の文章を推敲するときは、このリポジトリに写したyomiyasu（`.claude/skills/yomiyasu/`。出どころは`VENDOR.md`）の手順を使います（2026-11-29のユーザーの指定。`docs/design/text-polish-design.md`の3章）。写したフォルダの中身は書き換えず、このゲームの決まりはこの節と`.yomiyasu-words/`（直さない語の`allow.txt`、見直す語の`flag.txt`）に書きます。
- 推敲してよいのは、設計文書・README・`docs/guide/features.md`・画面の説明文（`manual`）と、ノベルの台本の地の文です。頼むときは次を添えます。
  - 台詞の最後の「。」は外さない（このゲームの台本は台詞に句点を打つ書き方でそろえている。yomiyasuの`script`の型は、指定がないと外す）。
  - 人物の口調を変えない（羽音は敬語なし・「！」はごく稀に`exclaim: 羽音`の場面だけ。`docs/guide/characters.md`。やこび姫・百花の「！」も残す）。
  - 識別子・保存の鍵・設計の章の番号・数字は変えない。
- 推敲しないもの: 中継の視聴者のコメント（`relay-commentary.mjs`。わざと崩した言葉）と、ユーザーが入力した台詞（善彦の解説など）。
- textlintは使いません（人物の「！」や句点のない画面の言葉を咎め、小説の規則は台本の書式を壊す。`docs/design/text-polish-design.md`の2章）。
- 推敲したら、yomiyasuの検査（`yomiyasu_check.py run`の前後の差分）で意味の変化の候補を確かめ、ノベルの台本なら`npm run novel:check`も通します。検査の状態フォルダ`.yomiyasu/`はgitに入れません。

### 戦法・囲いの案内

- 戦法と囲いは別の計画です。囲いの定義に、特定の振り飛車の導入手順を入れないでください。振り飛車用の囲いでは、先に飛車の振り先を選ばせます。
- 戦法・囲いの手順は先手向けに定義し、後手では反転します。変更したら、先後の両方で合法性と完成判定をテストします。
- 完成後の計画はロックします。駒が動いて完成形が崩れても、寄り道判定へは戻しません。完成後の定跡・AI候補の案内は戦法だけに出し、囲いには出しません。
- 危険な定跡手を避ける場面では、危険な定跡手1本とAI候補3本を区別して表示します。
- 安全な寄り道は3手までです。次の場合は寄り道せずにすぐ中断し、別の戦法・囲いを選ぶよう促します。
  - 作戦の成立条件が失われた場合
  - 定跡の経路へ戻れない場合
- 角換わり系は、交換前に相手が角道を閉じたら中断し、右四間飛車への切り替えを案内します。
- 角交換は、誰が指したかではなく、盤上の角・馬と持ち駒から判定します。相手から交換された場合は取り返しを案内し、交換後の手順へ合流させます。
- 定跡手を消化したかどうかは、次の2つを併用して判定します。
  - 着手履歴での出現回数
  - 現在の局面で、同じ種類の駒が目的地に着いたか
- 予定の移動元が空でも、別の同じ種類の駒が目的地へ合法に動けるなら、その手を案内します。到達も代わりの手も無理なときだけ中断します。
- 原始棒銀は、銀が2六へ出た時点で完成です。合法なら1五銀・3五銀と、その後の飛車先交換を定跡候補として案内します。
- 完成形のマスは、その定義の手順を初めの配置から指した最後の形に合わせます。手順どおりに指せないときの近道は、完成形に割り当てた駒だけを動かし、道をふさぐだけの駒（8九の桂など）は動かしません。
- 戦法と囲いは駒ごとに合わせます（`composeOpeningPlan`）。戦法が動かした駒を使う囲いの手は外し、それでも組めない組は作戦カードに出しません。
- 定跡エディターの上書きデータは、テスト中は無効です（`opening-guide.mjs`の`EDITOR_OVERRIDES_ENABLED`）。環境変数`OPENING_GUIDE_EDITOR_OVERRIDES=1`を立ててから読むと有効になります（`opening-guide-integrity.test.mjs`）。
  - 本番では、上書きデータがある戦法・囲いに限り、`blackMoves`と完成条件がその内容で置き換わります。
  - 組み込みの定義を直す前に、`src/data/opening-guide-overrides.mjs`に同じIDのキー（`castle:<id>`・`strategy:<id>`）がないか確認してください。
  - 同じIDがあるときは、上書きデータも直さないと本番に反映されません。

### CPU

- 対局準備の「序盤傾向」の角道では、次の5つから選べます。
  - 開けたまま
  - 開けてから閉じる
  - CPUから角交換
  - プレイヤーからの角交換を待つ
  - 閉じたまま
- 角道の具体的な指定は、初手の指定の次に優先します。定跡が終わった後のAI候補にも、この制約を保ちます。
- 交換を待つ設定や閉じる設定などでは、CPUの角で相手の角を取りに行く手を除外します。
- CPU対局の強さの上限はLv50「藤井聡太並み」（54万ノード）です（2026-12-28のユーザーの指定。その前はLv49・72万ノード、2026-10-23に下へ9段階足す前はLv40）。藤井聡太より強い人間はいないため、それより強いレベルは追加しません。棋譜解析は対局の強さとは別で、より深く読んでかまいません。
- 探索はエンジン内部のWorkerで動き、画面を止めません。
  - ただし、同じエンジンは一度に1つの探索しか処理できません。CPUが指す前に、助言用の探索を積まないでください。
  - JavaScript側の重い処理（詰み判定など）には時間の上限を付けます。原則としてエンジンに任せます。

### 画面と状態

- 対局中と終局後の状態は`localStorage`へ保存します。「対局準備」へ戻る操作が、保存を削除する境界です。
  - 対局の「中断」（ホーム画面がある表示だけ）は、保存を残したままホームへ戻ります。スナップショットの`suspended`を真にし、盤の状態は消します。再開はホームの「対局を再開」から`restorePersistedMatch({ resume: true })`で行います。リロードしたときは、中断した対局を自動では復元しません。
  - 中断した対局を消す操作（新しい対局・教室の対局・棋力測定の開始）には、`confirmDiscardSuspended`で確認を挟みます。ホームの上に出す確認は、`.shogi-game--home`が他の要素を隠すため、`shogi-game__confirm--over-home`を付けます。
- 縦画面では、飛車の選択などの操作を固定高で隠さないでください。スマホ幅とタブレット縦の両方を確認します。
- 縦画面（縦積み）では、盤の大きさと位置を中身で変えないでください（`docs/design/stable-board-layout-design.md`）。
  - 盤の段は`--stack-board-max`まで、残りはやこび姫の欄（`shogi-game__dock`。最低の高さ`--stack-dock-min`を先に取る）です。台詞や補助の欄に何を足しても、盤は動きません。
  - 補助の欄に新しい札を足すときは、`shogi-game__plan-interrupt`か`shogi-game__rook-choice`の形にします。札のあいだは作戦カードなどがしまわれ、ボタンが横1列になります。
  - 対局の札（上の欄）に、対局の途中で出たり消えたりする行を足さないでください。足すなら、最初から行を取っておきます（戦型の行と同じ）。
- 対局準備の設定項目は「項目: 値 [変更]」の行で表示し、選択肢は`PregamePicker.vue`の選択シートで選ばせます。項目を増やすときの手順は次のとおりです。
  - `<select>`は直接置かず、`pregameSides`か`pregameCommonRows`に行を足します。
  - `pregamePickerConfig`と`onPregamePick`に、選択肢と反映先を足します。
- ホーム画面がある表示（`show-home`）では、ブラウザの戻る操作をアプリ内の戻る操作として扱います。
  - 重ねて開く画面やダイアログを増やしたら、対局画面の画面の一覧`screens`の、手前に出る順の場所に1行足します（`docs/design/tournament-parts-design.md`の4章。ホームで戻れるかの判定も、この一覧から決まる）。
  - 対局中と検討中は、戻る操作で対局画面から離れないでください。離れると保存した対局が消えるためです。

## 盤面の色の使い分け

盤の木目が黄色系なので、升の強調に黄色を使わないでください。図鑑・将棋教室・対局で、次の意味をそろえます。

| 色 | 意味 | 定義場所 |
| --- | --- | --- |
| 緑 | 駒が動いた跡、図鑑・教室の「大事なマス」（`square-mark--key`） | `src/renderer/view/primitive/board/params.ts`の`lastMoveTo`、`src/renderer/view/primitive/BoardView.vue`の`.square-mark--key` |
| 青い点 | 駒の動けるマス（`square-mark--reach`） | `BoardView.vue`の`.square-mark--reach` |
| 赤 | ねらう駒・目標のマス（`square-mark--target`）、駒を選んだときの相手の駒を取れる移動先 | `BoardView.vue`の`.square-mark--target`、`params.ts`の`captureDestination` |
| 青・赤・紫の面と数字 | 駒の利き（対局の「駒の利き」。学習・通常・竜王戦のどれでも使える。教室の利きメガネ）。青は先手、赤は後手、紫は両方の利き | `BoardView.vue`の`.attack-tint--*`・`.attack-count--*` |
| 青・赤の× | 玉の逃げ道で、相手の駒が利いているマス。後手の玉のまわりは先手の利き（青、`square-mark--covered`）、先手の玉のまわりは後手の利き（赤、`square-mark--danger`）。逃げられるマスは緑（`square-mark--key`） | `BoardView.vue`の`.square-mark--covered`・`.square-mark--danger` |
| 赤い輪 | 利きメガネで、駒を選んだとき、動かすと取られて損をする移動先。やこび姫が悪手の理由で「取られちゃう」と言った駒の升と、危機感知センサーが知らせた、相手の手で取られて損をする形になった駒の升（どちらも次に自分が指すまで） | `BoardView.vue`の`.risk-ring`（固定の輪は`riskSquares`） |

- 図鑑の凡例（`ShogiReferenceDex.vue`の`__swatch--*`）と、教室の吹き出しの色の札（`ShogiTutorial.vue`の`__swatch--*`。「緑のマス」などの言葉の前に付く）は、盤上の色と同じ色相にします。
- 升の色を変えるときは、台詞や凡例にある色の名前（「緑のマス」など）も同じ変更で直します。
- 対局中の矢印（危険な定跡手の黄色、AI候補の赤など）は升の強調とは別の表示で、この表の対象外です。やこび姫が言った相手の狙いは**点線**の矢印で、色は「駒の利き」と同じ（先手の狙いは青、後手の狙いは赤。`BoardView.vue`の`threat-black`・`threat-white`）にして、AI候補の赤い実線と見分けます。
- 駒得の数字（取ったマスに浮かべる緑の「＋6」・赤の「−5」、`BoardView.vue`の`.float-label`）と、囲いを組もうの薄い駒（`.ghost-piece`）、教室の盤の上のひとこと（`.board-callout`。白地に濃い縁で、黄色は使わない）も、升の強調とは別の表示です。駒得の数字の色は、教室の札（`ShogiTutorial.vue`の`--material-good`・`--material-bad`）とそろえます。

## 検証

変更の範囲に応じて、最低限次を実行します。

```sh
npm test
npm run build
npm run typecheck
git diff --check
```

- 型チェックのエラーは0件です（2026-10-07に、残っていた140件を解消しました）。型エラーを出さないでください。
  - `.mjs`の関数で`fn({ a = 1, b } = {})`と書くと、既定値のない`b`が型から落ち、呼び出し側でエラーになります。JSDocの`@param`で引数の型を書いてください。
- 戦法・囲いを変更したら、`src/core/opening/opening-guide.test.mjs`で次の4つを確かめます。
  - 手順の合法性
  - 先後の反転
  - 完成条件
  - 分類
- 定跡エディターの上書きデータを直したら、`src/core/opening/opening-guide-integrity.test.mjs`（本番と同じデータ）が通ることを確かめます。一覧は`node scripts/check/opening-guide-audit.mjs`で出せます。
- `src/core/app/match-ui-regression.test.mjs`は、`src/screens/match/ShogiMatchGame.vue`のソースを正規表現で調べるテストです。
  - 調べるソースは、`ShogiMatchGame.vue`・`ShogiMatchGame.css`・`src/composables/match/*.ts`をつないだもの（`src/core/match/match-screen-source.mjs`）です。対局画面の処理を`src/composables/match/`へ移しても、同じテストで確かめられます。
  - 画面の書き方を変えると失敗することがあります。
  - 失敗したら、守りたい性質が新しい書き方でも保たれているかを確かめてから、パターンを直してください。
- 画面の操作を変更したら、可能なら実際のブラウザで、デスクトップ、スマホ縦、タブレット縦の3つを確認します。
  - 大きさは390×844（スマホ縦）・820×1180（タブレット縦）・1366×768（デスクトップ）です。どれでも横にはみ出さない（`scrollWidth`が`clientWidth`以下）ことと、写真で重なり・切れがないことを見ます。
  - スマホのブラウザはアドレスバーの分だけ背が低いので（390×664など）、`node scripts/check/phone-size-check.mjs`も通して、図・盤・一覧が小さく潰れていないかを見ます。主役の図や一覧に残りの高さだけを渡さず、最低の大きさを先に取ります（`docs/design/player-world-note-design.md`の8-8）。
  - 対局・大会・練習の途中や終わりに出るものを変えたら、`node scripts/check/play-through-check.mjs --sizes 390x664,360x560,844x330 --only <道>`で、始めから終わりまで通します（道の一覧は`--list`）。出たものは「見に行く所」なので、写真と合わせて判断します（`docs/design/stable-board-layout-design.md`の12章）。
  - `game.html`は`src/`ではなく`dist/`を読み込みます。確認の前に`npm run build`を実行してください。
  - Viteの開発サーバーを起動したままビルドし直すと、古い`dist/`のJSが配信され続けることがあります。ビルドし直したら、開発サーバーを起動し直すか、キャッシュしない静的サーバーを使ってください。
  - WASMエンジンを動かすには、サーバーがCOOP/COEPヘッダーを返す必要があります。
  - ブラウザ操作の自動化ツール（Playwright）は、リポジトリの依存関係に入っていません。使うときは、リポジトリの外に用意してください（クラウドの作業環境には入っています。`/opt/node-tools/node_modules/playwright`）。
  - 手順は次のとおりです。`serve-static.mjs`はCOOP/COEPを返し、キャッシュさせない静的サーバーです。`browser-check.mjs`は3つの大きさで開き、はじめての案内と段級位のお知らせ（`[data-ladder-notice-ok]`）を飛ばして、ホームのタイル・ボタンを順に押し、写真とはみ出しを出します。

    ```sh
    npm run build
    node scripts/check/serve-static.mjs 8766 &   # http://127.0.0.1:8766/game.html
    node scripts/check/browser-check.mjs --out <一時の置き場所> --tile 大会 --click '[data-tournament="ryuo"]'
    ```

    - 写真や一時の確認用スクリプトは、リポジトリの外（作業用の一時フォルダー）に置きます。`browser-check.mjs`は`--out`を省くとOSの一時フォルダーの`shogi-browser-check`に置きます。リポジトリの直下の`*.png`と`browser-check/`は`.gitignore`で外しています。
    - 途中の状態（竜王戦の期の途中など）から見るときは、`--seed`に保存の中身のJSON（`{ "ryuo-career": …, "ryuo-roster": … }`。キーは`yacobihime:shogi-match:`の後ろで、`:v1`などの版も含める）を渡します。保存の名前は各モジュールの`*_KEY`（`export const …_KEY`）にあります。
    - 込み入った操作は、`browser-check.mjs`を写して一時の置き場所で書き換えます。押す場所は、なるべく`data-*`の属性（`[data-watch-enter]`など）で指します。
    - 大会はホームのタイル「大会」→`[data-tournament="ryuo"]`（竜王戦）・`"meijin"`（名人戦）などで入ります。

## 生成物と公開

- `dist/`と`firebase-public/`と`exhibit/`は生成物です。直接編集せず、`npm run build`か`npm run build:hosting`で作り直します。
- `src/data/opening-guide-overrides.mjs`は、定跡エディターのJSONから`npm run import:opening-library`で生成します。
- Firebase Hostingへは`npm run deploy`で公開します。pushとデプロイは、ユーザーが明示的に頼んだときだけ行います。
- HostingではHTMLを毎回再検証し、`scripts/build/build-hosting.mjs`がJSとCSSに内容のハッシュを付けます。大きな静的資産はキャッシュします。キャッシュの方針を変えるときは、ビルドスクリプトと`firebase.json`を一緒に確認します。
- 教室・問題集・図鑑・やこびノート・大会の画面は、`ShogiMatchGame.vue`から`defineAsyncComponent`で開いたときに読み込みます。
  - 入口から静的にたどれるモジュールは、`vite.config.js`の`codeSplitting`で`dist/chunks/runtime-<hash>.js`にまとめます。遅延チャンクが入口の`shogi-match.js`（`?v=`なし）をimportして、同じモジュールが2回読まれるのを防ぐためです。
  - 対局画面から、これらの画面だけが使う重いモジュール（`reference-dex.mjs`・`problem-set.mjs`・`tutorial-curriculum.mjs`・棋士の1年の台本`pro-year-scenes.mjs`など）を静的にimportしないでください。最初に読むJSに入ってしまいます。
  - 公開し直すと遅延チャンクのファイルが入れ替わり、開いたままのページは古い名前を読んで失敗します。画面は`lazyScreen`、終盤戦などの`import()`は`try`で包み、失敗は`onLazyLoadError`に渡します（1回だけ読み込み直すか、一言で知らせる。`src/core/app/chunk-reload.mjs`、設計は`docs/design/chunk-reload-design.md`）。黙って何もしない形にしないでください。
  - ビルドの後でJSの中身を書き換えないでください。チャンクの名前のハッシュが変わらず、長期キャッシュに古い中身が残ります。エンジンの版は`vite.config.js`の`engineVersionPlugin`が埋め込みます。

## 文書の保守

- 機能を足したり変えたりしたら、`docs/guide/features.md`の説明を直します。`README.md`は人間向けの入口の案内なので、新しいモードを足したときに「できること」へ1行足すだけにし、くわしい説明や識別子は書きません。
- 公開API、URLパラメーター、Custom Elementの属性とイベント、配布物が変わったら、`docs/guide/embedding.md`を更新します（READMEの「組み込む」の要約も合わなくなったら直す）。
- ローカルでの起動方法や、定跡エディターの操作が変わったら、`docs/guide/local-development.md`を更新します。
- 難易度の実際の値を変えたら、`docs/results/difficulty-calibration.md`を更新します。必要なら`docs/results/fujii-sota-strength-calibration.md`も更新します。
- やこび姫の補助の実装を変えたら、検証記録へ「実装・自動テスト済み」として追記します。実際の対局で確認されるまでは、手動検証済みとは区別します。
- 自己対局・校正・速さの測定などの結果のJSONは、`docs/`の直下ではなく`docs/results/`に置き、文書からは`results/<ファイル名>`で参照します。
- 案を出して作らなかったもの、作らずに残した「まだ作っていないもの」は、`docs/wishlist.md`に1行足します（こちらが作るものは「実装面」、ユーザーが作る絵・音・台本は「素材面」）。作ったら、その行を消します。
- 依頼を終えたら、下の「いまの状態と次の候補」を直します（短く保つ）。ユーザーが決めたことは「ユーザーが決めたこと」の行か、毎回守るものなら「ユーザーとの約束」に書きます。

## いまの状態と次の候補（引き継ぎ）

会話を消したあとに続きを頼まれたら、ここと`git log --oneline -20`から始めます。くわしい経緯は各設計文書の最後の章にあります。2026-12-20までの引き継ぎの記録は`docs/agents/history.md`に移しました（毎回は読まず、昔の経緯を調べるときに`grep`で引きます）。

この節は短く保ちます。依頼を終えたら「最近の依頼」を1行足し、5行を超えたら古い行を消します（経緯は設計文書と`git log`に残っています）。

### ユーザーが決めたこと・ユーザーの答えを待っていること

- ゲームのタイトルは「将棋日々」（2026-12-24。前は`shogi-match`）。
- **見える部分はユーザーが素材を作り、こちらが組み込む**（2026-12-29の希望。いまの見た目がAIっぽいため）。分担と進め方は`docs/design/handmade-ui-design.md`。1回目の見本（8章の3案）のあと、ユーザーが次の2つを決めた。**基調の色は、紺と橙の基準のドット絵の色から変えない。立ち絵を画像処理して素材を増やすやり方で進める**。2回目の見本（9章、`docs/mockups/handmade-ui-2/`）の版画とドットのどちらにするかと、百花の髪の色（橙・薄い桃・元の桃色）、絵柄・字・盤と駒を替えるか・素材の使用条件の答えを待っている。2026-12-30に「素材はSAI2で描く。背景は確実に変えたい。全部は替えない」と聞いた。描く物の一覧は`docs/guide/ui-art-list.md`で、背景1（空き教室）の絵が届いたら、ホームと物語に入れて写真を返す。
- 物語モードの筋はユーザーが自分で考える（2026-12-11）。頼まれるまで、こちらから物語の筋や新しい場面の台詞の案を出さない（大会の強化の案Cも同じ）。台本の置き方は`docs/guide/novel-authoring-guide.md`と`story-main.mjs`の`MAIN_EPISODES`。
- ノベルの日本語の文章は、試した外部のAIの書き方が好み（2026-12-28に20本を読み比べて決めた）。台本の書き直しはその文章を使う。どのAIかはユーザーに聞く。
- 展示は終わった（2026-11-11）。公開ページをリンクで知った人が自由に遊ぶ前提で作る。
- ホームのはじめの形は「今までの形」（2026-12-24。新しい形はまだ見づらいので、選んだ人だけ。9-24）。新しい形の見づらい所は、ユーザーに聞いてから直す。
- 新しい形のホームの色と背景（2026-12-22）: はじめは紺と橙・星空の山。ほかは遊ぶと少しずつ開く（勝たないと開かない物は作らない）。羽音は百花より約10cm低い（`src/core/home/portrait-height.mjs`）。`docs/design/home-roadmap-design.md`の9-19。**紺と橙のホームに足す物は、元のドット絵の世界観に合わせてベタ塗りにし、テカテカさせない**（グラデーション・光沢・走る光を使わない。2026-12-23、`docs/design/today-match-design.md`の6章）。
- 効果音（2026-12-25にユーザーが聞いて決めた）: お祝い・お知らせ・札を選ぶ・伸びの音は**いまのまま**。決める・うまくいかなかった・技・ノベルの衝撃ときらり・開幕の太鼓は選ばれた音に替えた。**王手と成りの音は足さない**。開幕の拍子木も入れない。扇子と戸はStable Audio Openの音を使う（ファイルを待っている）。`docs/design/sound-design.md`の8・9章。
- 雀魂とアワーノーツを参考にした案（D・E・H・J・K）は、2026-12-23にユーザーが全部作ると決めた（`docs/design/jantama-reference-design.md`の3章・16章）。
- 棋士の1年: 「負けても予定が空かない」（案H）はやめた。三段のうちに新人王戦に出る形は作らない。
- CPUの人間らしさ（2026-12-28に「おすすめで」）: 公開モデルを使ってよい（対局が始まってから読み込む）。人物像の表のとおりに進める。覚えたての子供は「取れる駒は喜んで取り、王手をかけたがるが、自分の駒が取られることには気づかない」で、反則はしない。大会の棋士はいちばん下でも「小学生の初心者」（`docs/design/cpu-human-model-design.md`の16-5・17章）。
- 将棋DB2の棋譜は私的利用で集めて数え、数えた数だけをアプリに入れる（`.kifu-cache/`はgitに入れない）。棋譜図鑑の15局は公開してよい（2026-12-05）。
- CPUのLvの間隔（2026-12-28に決めた）: 藤井聡太並みはLv50・54万ノード。両端（Lv1と54万ノード）の強さはそのままにして、あいだを等しい間隔にする（自己対局で1Lv約73点。画面のレーティングは1Lv60点のまま）。`docs/design/cpu-human-model-design.md`の18章・`docs/results/difficulty-calibration.md`の「1Lvの差をそろえる」。

### 最近の依頼

- 2027-01-02: やりたいことリストを実装面と素材面に分け、衣装を増やす案を足した。素材の指示書（PDF）とSAI2用の下敷きをリポジトリに入れた（`docs/guide/ui-art/`。アプリは変えていない）。
- 2026-12-30: ユーザーがSAI2で描く素材の一覧（背景6・題字3・部品8・アイコン12）と、見本・下敷きを作った（アプリは変えていない。`docs/guide/ui-art-list.md`）。
- 2026-12-29: 立ち絵工房（`YacobiHime/image_processing`）に、29種類の加工・模様と枠づくり・きれいな拡大を足した。画像処理の道具は、いったんここまで（ユーザーの指定。アプリは変えていない。`docs/guide/portrait-materials.md`）。
- 2026-12-29: 立ち絵の画像処理を、画面付きの道具「立ち絵工房」として別のリポジトリ（`YacobiHime/image_processing`）に作った（アプリは変えていない。`docs/guide/portrait-materials.md`）。
- 2026-12-29: 立ち絵から素材を作る画像処理を、どの絵にも使える道具にし、使い方を書いた（`docs/guide/portrait-materials.md`）。

### 次の候補

- 次に何を作るか聞かれたら、`docs/wishlist.md`の「実装面」から選ぶ（「素材面」はユーザーが作る）。
- 実際に遊んでの確認がまだのもの: 検証記録（`docs/yakobihime-opening-guide-verification.md`）の「未確認」の行。
