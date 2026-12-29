import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchScreenSource } from "../match/match-screen-source.mjs";

const source = matchScreenSource();
const responsiveSource = readFileSync(
  new URL("../../composables/useResponsiveLayout.ts", import.meta.url),
  "utf8",
);

describe("match screen regressions", () => {
  it("shows the tutorial-tip callout only for the player's own move in CPU games, once per game", () => {
    // 教室のコツの形ができた手に「コツどおり！」(docs/design/nyumon-mode-design.mdの21-14-2)。同じ手の囲いの札はまとめる。
    // 技の演出(docs/design/move-waza-design.mdの4-2の5)を出した手は、コツを数えたうえで帯に「コツどおり！」を添え、札は出さない。
    expect(source).toMatch(/const tip = notePlayerTipMoment\(previous, usi\);[\s\S]{0,200}?if \(noteWaza\(previous, usi, \{[^}]*\}, Boolean\(tip\)\)\) return;\s*if \(tip\) showTipCallout\(tip\);\s*else if \(castle\) showCastleCallout\(castle\);/);
    expect(source).toMatch(/return !reviewMode\.value && !measureMode\.value && !tutorialMatch\.value && !researchMatch\.value && !pairGame\.value && normalizedMode\.value === "cpu";/);
    expect(source).toMatch(/if \(!active\.value \|\| !tipsCounted\(\)\) return null;/);
    // 1つの手でできたコツは全部数え、札はそのコツを使った3回目までのものだけ(docs/design/nyumon-mode-design.mdの22-1)。
    expect(source).toMatch(/const usesBefore = loadTipUses\(store\)\[moment\.id\] \?\? 0;\s*tipMomentsFired\.add\(moment\.id\);\s*noteTipUse\(store, moment\.id\);/);
    expect(source).toMatch(/if \(!callout && tipCalloutDue\(usesBefore\)\) callout = moment;/);
    // 札を出した手では、同じ形の手筋のほめ言葉を出さない。
    expect(source).toMatch(/tesuji: flair && flair\.historyLength === tipCalloutHistoryLength \? \[\] : flair\?\.tesuji \?\? \[\],/);
    // 詰ませて勝ったら、詰ませた手のコツを数え、結果の窓(ふつうの対局と大会の両方)に「教室のコツ」の行。
    expect(source).toMatch(/if \(outcome === "win" && matchResult\.reason === "checkmate"\) finishStep\(\(\) => noteMateTips\(\)\);/);
    expect(source.match(/<p v-if="matchTipsUsed\.length" class="shogi-game__result-tips" data-result-tips>/g)?.length).toBe(2);
    // 対局の始めと、復元した局面で、もうできている形の印を作り直す。
    expect(source).toMatch(/syncPosition\(\);\s*resetTipMoments\(\);\s*emit\("match-ready"/);
    expect(source).toMatch(/startPresence\(\{ greet: false \}\);\s*(?:\}\s*else matchClock\.clear\(\);\s*)?resetTipMoments\(\);\s*restoreMatchTally\(snapshot\.tally, moves\.length\);\s*return true;/);
  });
  it("offers the tips course as the one small entry under the home's next step (21-14-4)", () => {
    // 駒の段を終えてコツに触れていない人だけ。ほかの小さな入口(竜王戦の対策・続き、立て直しの駒落ち)があれば出さない。
    expect(source).toMatch(/const homeTipsInvite = computed\(\(\) => Boolean\(homeRoadmapState\.value\.steps\[0\]\?\.done\) && !tipsTouched\(homeTutorialProgress\.value\)\);/);
    expect(source).toMatch(/if \(main\.id === "resume" \|\| main\.sub \|\| \(main\.handicapLevel !== undefined && main\.handicapLevel !== null\)\) return main;/);
    // 新しく見えた遊びだけはコツより先に出し、ほかの寄り道はコツのあと(docs/design/home-roadmap-design.mdの10-4の5)。
    expect(source).toMatch(/if \(homeTipsInvite\.value && !side\?\.fresh\) return \{ \.\.\.main, sub: \{ id: "tips"/);
    // 近くに見えた遊びは、どちらの結果の窓でも1行で知らせる。
    expect(source.match(/<p v-if="nearPlay\.news\.value"[^>]*data-result-near>/g)?.length).toBe(2);
    expect(source).toMatch(/if \(sub\?\.id === "tips"\) openTutorialTips\(\);/);
    expect(source).toMatch(/else if \(id === "tips"\) openTutorialTips\(\);/);
    // 開くときは、コツのコースを記録に残してから(教室は開いたときに記録を読む)。
    expect(source).toMatch(/saveTutorialProgress\(store, withTutorialCourse\(placed, "tips"\)\);\s*noteFeatureSeen\("tips"\);\s*tutorialAutoStart\.value = false;\s*tutorialOpen\.value = true;/);
  });
  it("warns about newly attacked pieces right after the CPU's move with the danger sensor", () => {
    // CPUが指した直後に、取り合いの計算だけで知らせる(エンジンの読みを待たない。docs/design/coach-advice-expansion-design.mdの12章)。
    expect(source).toMatch(/clearHintMarks\(\{ keepMistakeRing: actor !== "player" \}\);\s*if \(actor === "cpu" && !pairMatch\.mateTurn\.value\) senseDanger\(sfenBeforeMove\);/);
    expect(source).toMatch(/function senseDanger\(previousSfen: string\) \{\s*if \(!dangerSensorEnabled\.value \|\| reviewMode\.value \|\| measureMode\.value \|\| tutorialMatch\.value/);
    expect(source).toMatch(/if \(coachLevel\.value !== "off"\) showCoachAdvice\(\{ key: sensed\.key, text: sensed\.text \}\);/);
    // 輪は悪手の取られる駒の輪と同じ赤い輪。プレイヤーが指したら消す。
    expect(source).toMatch(/const boardRiskSquares = computed\(\(\) => \[\.\.\.new Set\(\[\.\.\.\(mistakeRingSquare\.value \? \[mistakeRingSquare\.value\] : \[\]\), \.\.\.dangerSquares\.value\]\)\]\);/);
    expect(source).toMatch(/talkOpen\.value = false;\s*dangerSquares\.value = \[\];/);
    // 表示補助の4つめの切り替え。決めていなければ、初心者向けに自動。
    expect(source).toMatch(/:aria-pressed="dangerSensorEnabled"\s*data-danger-sensor\s*@click="toggleDangerSensor"/);
    expect(source).toMatch(/: dangerSensorAuto\(\{ learning: matchKind\.value === "learning", cpuLevel: cpuStrengthPreset\.value\.level \}\)\)\);/);
  });
  it("never shows coach advice about a position the board has already left", () => {
    // 裏の読みの助言は、読んだ局面の印で出す(出すときの局面の印にしない)。docs/design/coach-advice-expansion-design.mdの11-5。
    expect(source).toMatch(/sfen: at\?\.sfen \?\? currentSfen\.value,\s*ply: at\?\.ply \?\? moveCount\.value,/);
    expect(source).toMatch(/const analyzedAt = \{ sfen: currentSfen\.value, ply: moveCount\.value \};/);
    // プレイヤーが指すと中断される詰めろの確かめのあとで、まだ同じ局面かを確かめる。
    expect(source).toMatch(/const mateThreatResult = threatSfen\s*\? await engineMateCheck\(threatSfen,[\s\S]{0,200}?: null;[\s\S]{0,160}?if \(!stillAnalyzedPosition\(\)\) return;/);
    expect(source).toMatch(/if \(!stillAnalyzedPosition\(\)\) return;\s*\/\/ 大会の相手の表情と中継は[\s\S]{0,160}?showCoachAdvice\(chosen, analyzedAt\);[\s\S]{0,40}?updateCoachAdviceFromPlayerScore\(score, chosen, false, mateByChecks, analyzedAt\);/);
    // いま出ている助言が過ぎた局面の話なら、繰り返しでも替える。
    expect(source).toMatch(/displayed: coachAdviceScheduler\.displayed\(\),/);
  });
  it("keeps what the human-like CPU missed for each of its moves and explains it in the review", () => {
    // CPUの手ごとに気づかなかったことを残し(待ったで戻した手は捨てる)、保存・復元し、新しい対局で消す(docs/design/cpu-human-model-design.mdの13-4)。
    expect(source).toMatch(/cpuNotes = normalizeCpuNotes\(\{\s*\.\.\.cpuNotes,\s*\[moveHistory\.length \+ 1\]: \(selection as \{ oversights\?: unknown\[\] \} \| null\)\?\.oversights \?\? \[\],\s*\}, moveHistory\.length \+ 1\);/);
    expect(source).toMatch(/cpuNotes: normalizeCpuNotes\(cpuNotes, moveHistory\.length\),/);
    expect(source).toMatch(/cpuNotes = normalizeCpuNotes\(snapshot\.cpuNotes, moves\.length\);/);
    expect(source).toMatch(/cpuBlunderPlies = \[\];\s*cpuNotes = \{\};/);
    expect(source).toMatch(/cpuNotes: \(\) => cpuNotes,/);
    expect(source).toMatch(/initialSfen: matchInitialSfen\.value,\s*cpuNotes: cpuNotes\(\),\s*opponent: reviewOpponent\(\),/);
    // 大会の相手なら、名前と能力のランクを渡す(低い能力を理由に添える。docs/design/player-abilities-design.mdの13-7)。
    expect(source).toMatch(/reviewOpponent: \(\) => \{\s*const member = ryuoOpponent\.value;/);
  });
  it("toggles a material balance chip and capture numbers in every match kind", () => {
    expect(source).toMatch(/aria-label="駒の損得を表示"\s*:aria-pressed="materialGuideEnabled"[\s\S]*?@click="toggleMaterialGuide"/);
    expect(source).toMatch(/v-if="materialChip"[\s\S]*?data-material-chip/);
    // 札は浮かべる数字の合計と同じ数え方(取った駒の差と成りの分。駒落ちの差は開始局面から)。
    expect(source).toMatch(/const materialChip = computed\(\(\) => \{\s*if \(!materialGuideEnabled\.value[\s\S]*?materialBalance\(currentSfen\.value, matchInitialSfen\.value\)/);
    expect(source).toMatch(/const pops = materialPops\(previous, usi, side, captureFloatSeq, AI_PIECE_POINTS, AI_PIECE_POINTS\.B\);/);
    // 学習対局ではいつも、ほかの対局では付けているときに、取ったマスへ数字を浮かべる。
    expect(source).toMatch(/\(matchKind\.value !== "learning" && !materialGuideEnabled\.value\)/);
  });
  it("lets the player enter a name next to the notebook band and shows it on the board and in the Ryuo season", () => {
    expect(source).toMatch(/<div class="shogi-title__record-row">[\s\S]*?data-player-name\s*@click="openNameDialog"[\s\S]*?class="shogi-title__record" @click="openYakobiNote"/);
    expect(source).toMatch(/v-if="nameDialogOpen"[\s\S]*?@submit\.prevent="acceptPlayerName"[\s\S]*?data-player-name-save>この名前にする</);
    // CPUとの対局では、プレイヤーの側の名札に名前を出す。対局準備と竜王戦の新しい期にも使う。
    // タイトル戦の防衛戦では、名前に肩書を足す(docs/design/match-stage-design.md)。名前を入れていなければ先手・後手の表示名。
    expect(source).toMatch(/const stageUserName = computed\(\(\) => \{[\s\S]*?: playerName\.value;/);
    expect(source).toMatch(/cpuColor\.value === Color\.WHITE && stageUserName\.value \? stageUserName\.value : props\.blackPlayerName/);
    expect(source).toMatch(/userName: playerDisplayName\(playerName\.value\)/);
  });
  it("shows a measuring card with one forward-only bar while the measurement is analyzed", () => {
    // 結果は少し遅れて出るので、測定中だと分かる札を盤の上に出す。閉じても状態表示の細い棒は残る。
    expect(source).toMatch(/v-if="measureAnalyzing && !measureWaitHidden"[\s\S]*?data-measure-wait[\s\S]*?role="progressbar"[\s\S]*?data-measure-wait-hide @click="measureWaitHidden = true">盤を見ながら待つ</);
    expect(source).toMatch(/MEASURE_STAGE_SPANS[^=]*= \{ scan: \[0, 60\], review: \[60, 85\], focus: \[85, 100\] \}/);
    expect(source).toMatch(/if \(measuring\) \{\s*measureWaitHidden\.value = false;\s*measureAnalyzing\.value = true;/);
  });
  it("棋力は棋力カルテ(勝ち負け・テスト・場面採点・札)で見立て、対局・テスト・中身が増えるたびにレーティングへ入れる(docs/design/skill-assessment-design.mdの6章)", () => {
    // 見立ての材料: レーティングの履歴(勝ち負け)、カルテ(テストと札)、対局の中身の記録(場面採点)。
    expect(source).toMatch(/estimateProfile\(\{\s*history: ratingState\.value\.history,\s*profile: skillProfile\.value,\s*content: contentFromInsight\(playInsight\.value\.games\),\s*\}\)/);
    // 対局のたび(Eloの直後に置き換える)、裏の解析で中身が増えたとき、テストのあと、申告のあと。
    expect(source).toMatch(/const profiled = applySkillProfileToRating\(\{ mark: "game" \}\);/);
    expect(source).toMatch(/saveRatingState\(browserStorage\(\), ratingState\.value\);\s*sendSkillPayload/);
    expect(source).toMatch(/function onPlayInsightUpdated\([^)]*\) \{\s*playInsight\.value = insight;\s*applySkillProfileToRating\(\);/);
    expect(source).toMatch(/onInsight: onPlayInsightUpdated,/);
    expect(source).toMatch(/onUpdated: onPlayInsightUpdated,/);
    expect(source).toMatch(/recordSkillTest\(skillProfile\.value, \{ level: result\.level, spread: result\.spread, abilities: result\.abilities \}\);[\s\S]{0,120}?applySkillProfileToRating\(\{ mark: "test" \}\)/);
    expect(source).toMatch(/function declareGrade[\s\S]{0,400}?setProfileBand\(skillProfile\.value, \[Math\.max\(1, grade\.level - 3\), grade\.level \+ 3\]\)/);
    // 測定の対局の診断も、カルテの見立て(この局の中身を足す)。
    expect(source).toMatch(/if \(measureSession\.value\) \{\s*const estimate = estimateProfile\(\{[\s\S]{0,200}?measureContent\.value \? \[measureContent\.value\] : \[\]/);
    // 答えを送るのは、送ってよい場所で同意があるときだけ。同意は、送ってよい場所でまだ聞いていないときだけ聞く。
    expect(source).toMatch(/if \(!skillDataAllowed\.value \|\| skillDataConsent\.value !== "yes"\) return;/);
    expect(source).toMatch(/:ask-consent="skillDataAllowed && skillDataConsent === ''"/);
  });

  it("棋力測定の対局中は、測定の札を出し、閃き・待った・作戦の案内を休む。中断・リロードのあとも測定のまま(docs/design/skill-measure-design.mdの6章)", () => {
    expect(source).toMatch(/v-else-if="measureBand" class="shogi-game__measure-band" data-measure-band/);
    expect(source).toMatch(/if \(!measureMode\.value \|\| reviewMode\.value \|\| !matchStarted\.value\) return null;/);
    expect(source).toMatch(/beginMatch\(\);\s*showStageCard\("measure"\);/);
    expect(source).toMatch(/<template v-if="stageCard\.kind === 'measure'">/);
    expect(source).toMatch(/function matchHintAllowance\(\) \{[\s\S]{0,320}?if \(measureMode\.value\) return 0;/);
    expect(source).toMatch(/function matchUndoAllowance\(\) \{[\s\S]{0,120}?if \(measureMode\.value\) return 0;/);
    expect(source).toMatch(/const openingGuideAvailable = computed\(\(\) => matchInitialSfen\.value === STANDARD_SFEN && !measureMode\.value\);/);
    expect(source).toMatch(/measure: measureMode\.value\s*\? \{ carry: measureCarry\.value, welcome: measureWelcome\.value, settingsBefore: settingsBeforeMeasure, prior: measurePriorState\.value \}/);
    expect(source).toMatch(/restoredMeasureState\(snapshot\.measure\)/);
    // 診断は、勝ち負け(持ち越した対局の分も)と、解析の読みの深さ(PC・スマホ)に合った表を使う(docs/design/skill-measure-design.mdの7章)。
    expect(source).toMatch(/results,\s*plan: analysisCompact\.value \? "compact" : "desktop",/);
    expect(source).toMatch(/results: \[\.\.\.\(measureCarry\.value\?\.results \?\? \[\]\), \.\.\.\(current \? \[current\] : \[\]\)\],/);
    expect(source).toMatch(/const level = measureAnalyzing\.value \? MEASURE_ANALYSIS_LEVEL : analysisLevelChoice\.value;/);
    // 推定の幅が広いときは、推定したLvの相手と「もう1局で確かめる」を主ボタンにする(docs/design/skill-measure-design.mdの8章)。
    expect(source).toMatch(/measureFollowUp\(\{ estimate: skillDiagnosis\.value, games: \(measureCarry\.value\?\.games \?\? 0\) \+ 1, opponent: from, outcome \}\)/);
    // 確かめの1局は選べる形で、竜王戦へ進む主ボタンより後ろに置く(主ボタンにしない)。
    expect(source).toMatch(/v-if="measureNext\?\.kind === 'confirm'" class="shogi-game__measure-confirm" data-measure-confirm>[\s\S]*?class="shogi-game__analysis-button" data-measure-continue @click="continueMeasure">\{\{ measureGuided \? "確かめの1局" : "もう1局で確かめる" \}\}/);
    // 測定の1局目は指導対局。勝ち負けはレーティングに数えず、中身だけ裏の解析へ入れる(docs/design/skill-measure-design.mdの13章)。
    expect(source).toMatch(/const measureGuided = computed\(\(\) => \(measureMode\.value \|\| measureSession\.value\) && !measureCarry\.value\);/);
    expect(source).toMatch(/if \(measureMode\.value && !measureCarry\.value\) \{[\s\S]{0,300}?event: "guided"[\s\S]{0,200}?return;/);
    expect(source).toMatch(/chooseGuidedMove\(\{ sfen: record\.value\.position\.sfen, candidates: searchedCandidates/);
    expect(source).toMatch(/\.shogi-game \.shogi-game__measure-band \{[^}]*border-left: 4px solid var\(--measure-accent\);/);
  });
  it("offers another measuring game with the carried moves when too few moves were measured", () => {
    // 力の差で早く形勢が決まると測れる手が足りない。相手を近づけてもう1局、手は持ち越す(docs/design/skill-measure-design.md)。
    expect(source).toMatch(/v-if="skillDiagnosis\.insufficient && measureNext"[\s\S]*?data-measure-continue @click="continueMeasure">もう1局指す（Lv\.\{\{ measureNext\.level \}\}）</);
    expect(source).toMatch(/estimateSkill\(analysisPoints\.value, [^;]*carried, \{/);
    expect(source).toMatch(/function continueMeasure\(\) \{[\s\S]*?measurableMoves\(analysisPoints\.value, color\)[\s\S]*?startMeasureMatchNow\(\{ level: next\.level, carry \}\)/);
    // 対局準備・ホームへ戻ると、持ち越した手は捨てる。
    expect(source).toMatch(/measureAnalyzing\.value = false;\s*measureCarry\.value = null;/);
  });
  it("shows the player's own abilities in the notebook like the roster players, with a roster player to compare", () => {
    // 対局画面は、最近の対局の要約と竜王戦の難易度(能力の物差し)をノートへ渡す。
    expect(source).toMatch(/<YakobiNote[\s\S]*?:insight-games="playInsight\.games"[\s\S]*?:ryuo-difficulty="/);
    const note = readFileSync(new URL("../../screens/note/YakobiNote.vue", import.meta.url), "utf8");
    expect(note).toMatch(/\{ id: "ability", label: "能力"/);
    // 横長の画面は2列(左にチャート、右にランク・型・特殊能力)。戦法の使用率は「戦型」の項目に出す(docs/design/player-world-note-design.mdの8-3)。
    expect(note).toMatch(/v-if="tab === 'ability'"[\s\S]*?<PlayerAbilityPanel :view="myAbility\.view" :compare="abilityCompare" part="chart" \/>[\s\S]*?<PlayerAbilityPanel :view="myAbility\.view" :compare="abilityCompare" part="details" :openings="false" \/>/);
    expect(note).toMatch(/myAbilityProfile\(\{\s*games: props\.insightGames,/);
    // 比べる棋士は、名鑑と同じ能力の値(abilityValues)を使う。
    expect(note).toMatch(/abilityValues\(rival\)/);
    const panel = readFileSync(new URL("../../screens/parts/PlayerAbilityPanel.vue", import.meta.url), "utf8");
    expect(panel).toMatch(/<RadarChart[^>]*:compare="compareValues"/);
  });
  it("fits each notebook item on one screen and scrolls only the lists inside their frames", () => {
    const note = readFileSync(new URL("../../screens/note/YakobiNote.vue", import.meta.url), "utf8");
    const book = readFileSync(new URL("../../screens/events/RyuoRosterBook.vue", import.meta.url), "utf8");
    // 項目の欄は中身の欄の高さいっぱい。一覧は枠の中で動き、下に続きがあれば下の端を薄くする(vScrollMore)。
    expect(note).toMatch(/\.shogi-note__pane > \.shogi-note__panel--fit \{ flex: 1 1 0; min-height: 0;/);
    expect(note).toMatch(/\.shogi-note__scroll\[data-more="true"\]/);
    // 「戦法」は「戦型」になり、使用率の表を出す。設定から「棋力を測る」をなくす(まとめだけに置く)。
    expect(note).toMatch(/\{ id: "style", label: "戦型", short: "戦型", description: "得意な戦法・囲いと使用率" \}/);
    expect(note).toMatch(/battleSplit\(props\.state\)/);
    const settings = note.slice(note.indexOf("v-if=\"tab === 'settings'\""), note.indexOf("</main>"));
    expect(settings).not.toMatch(/emit\('start-measure'\)/);
    expect(note.match(/emit\('start-measure'\)/g)).toHaveLength(1);
    // 大会は項目の中のタブ(棋戦・賞状・観戦記・記録)。成績と戦型は、スマホの縦だけタブで分ける。
    expect(note).toMatch(/data-tournament-view/);
    expect(note).toMatch(/shogi-note__segmented shogi-note__narrow-only/);
    // 名鑑はタイトル保持者の札をなくし、横長の広い画面では一覧の右にくわしい情報を並べる。×は44pxの丸。
    expect(book).not.toMatch(/data-note-book-holders/);
    expect(book).toMatch(/const id = selectedId\.value \|\| \(side\.value \? members\.value\[0\]\?\.id/);
    const close = book.match(/\.shogi-note__book-close \{([^}]*)\}/)?.[1] ?? "";
    expect(close).toContain("min-height: 0;");
    expect(close).toContain("aspect-ratio: 1;");
    expect(close).toContain("border-radius: 50%;");
  });

  it("keeps sheet close buttons still under the finger (no transform centering, 44px target)", () => {
    // ボタン共通の触れたとき・押したときのtransformが、真ん中寄せのtranslateY(-50%)を上書きして×が逃げていた。
    const sheets = [
      ["../../screens/parts/PregamePicker.vue", "pregame-picker__close"],
      ["../../screens/match/OpeningPlanSheet.vue", "plan-sheet__close"],
      ["../../screens/dex/ShogiOpeningDex.vue", "shogi-dex__fortune-close"],
    ];
    for (const [file, className] of sheets) {
      const css = readFileSync(new URL(file, import.meta.url), "utf8");
      const rule = css.match(new RegExp(`\\.${className}[^{]*\\{([^}]*)\\}`))?.[1] ?? "";
      expect(rule, className).toContain("bottom: 0;");
      expect(rule, className).toContain("44px");
      expect(rule, className).not.toMatch(/transform/);
    }
  });
  it("uses the aware selector in match and review, and falls back to Lv10 without bypassing opening restrictions", () => {
    expect(source).toContain('import { chooseAwareMove } from "../../core/ai/aware-move-choice.mjs"');
    expect(source).toContain('selectionStrength.logicHybrid ? chooseAwareMove : chooseCpuMove');
    expect(source).toMatch(/strength\.logicHybrid[\s\S]*?await chooseAwareMove\([\s\S]*?chooseLogicMove\([\s\S]*?level: 10/);
    expect(source).toMatch(/logicLevel === null && !selectionStrength\.logicHybrid[\s\S]*?allowedOpeningMove/);
    // 24級〜16級(ロジックAI)は、対局でも感想戦でも、表のsourceのロジックAIのLvで指す(docs/design/level-ladder-design.mdの12章)。
    expect(source).toMatch(/const cpuLogicLevel = computed\(\(\) => logicLevelOf\(searchNodes\.value\)\);/);
    expect(source).toMatch(/: logicLevel !== null\s*\? chooseLogicMove\(\{[\s\S]*?level: logicLevel,/);
    expect(source).toMatch(/chooseAwareMove : chooseCpuMove\)\(\{[\s\S]*?legalMoves: allowedCpuMoveList[\s\S]*?planMove: allowedOpeningMove/);
    expect(source).toMatch(/const hybridFallback[\s\S]*?cpuMovesAllowedByBishopSetting\(\)[\s\S]*?chooseLogicMove\([\s\S]*?legalMoves: fallbackAllowed/);
  });
  it("passes only the SFEN to the engine because setPosition adds \"position sfen\"", () => {
    // 「sfen sfen ...」になるとエンジンがbestmoveを返さず、平手以外の対局でCPUが止まる。
    expect(source).not.toMatch(/`sfen \$\{/);
    expect(source).toContain('const base = matchInitialSfen.value === STANDARD_SFEN ? "startpos" : matchInitialSfen.value;');
  });

  it("keeps display tools next to hints and collapses them without shrinking buttons", () => {
    // 頻繁に使う反転を操作列へ。幅が足りないときは3つを同じ折り畳みで開く。
    const displayTools = source.split('data-display-tools')[1]?.split('</details>')[0] ?? "";
    expect(displayTools).toContain('data-assist-flip');
    expect(displayTools).toContain('class="shogi-game__assist-toggle shogi-game__command--attack"');
    expect(displayTools).toContain('data-material-toggle');
    expect(source).toContain(':open="!assistToolsCollapsed || assistToolsOpen"');
    expect(source).toContain('@keydown.esc.stop.prevent="closeAssistTools(true)"');
    // 見出しのメニューにも同じ反転状態を残す。
    const menu = source.split('class="shogi-game__menu" role="menu"')[1]?.split("</header>")[0] ?? "";
    expect(menu).toMatch(/role="menuitemcheckbox"[\s\S]*?aria-label="盤面を上下反転（ひふみんアイ）"[\s\S]*?@click="boardFlipOverride = !boardFlipOverride"/);
    expect(menu).not.toMatch(/v-if="menuCollapsed"[^>]*>\s*<button[^>]*aria-label="盤面を上下反転/);
    // 狭い画面でもはみ出さないよう、操作列のボタンは区切り（<wbr>や空白）でだけ2行に折り返す。
    expect(source).toMatch(/\.shogi-game__assist-actions > button,[^{]*\{[^}]*word-break:\s*keep-all/s);
    // PC以外では見出しにボタンを並べない。棋譜解析中は解析パネルの「その他」からも反転できる。
    expect(responsiveSource).toMatch(/const menuCollapsed = computed\(\(\) => uiLayout\.value !== "wide"\)/);
    expect(source).toMatch(/role="menuitemcheckbox"[\s\S]*?ひふみんアイ（盤を反転）/);
  });

  it("suspends a match to the home screen and resumes it from the saved state", () => {
    // 中断は、ホームのある表示だけで出す。保存に印を付け、盤の状態を消してホームへ戻る。
    expect(source).toMatch(/v-if="!menuCollapsed && !reviewMode"[\s\S]*?v-if="showHome && !researchMatch"[\s\S]*?suspendConfirmOpen = true[\s\S]*?>中断<\/button>/);
    expect(source).toMatch(/v-if="menuCollapsed && !reviewMode"[\s\S]*?v-if="showHome"[\s\S]*?suspendConfirmOpen = true[\s\S]*?>対局を中断する<\/button>/);
    expect(source).toContain("suspended: suspendedMatch.value !== null,");
    expect(source).toMatch(/function suspendMatch\(\)[\s\S]*?persistMatchState\(\);[\s\S]*?matchStarted\.value = false;[\s\S]*?openHome\(\);/);
    // 中断した対局は、リロードしても自動では復元せず、ホームの「対局を再開」から復元する。
    expect(source).toMatch(/snapshot\.suspended === true && props\.showHome && !resume/);
    expect(source).toMatch(/function resumeSuspendedMatch\(\)[\s\S]*?restorePersistedMatch\(\{ resume: true \}\)[\s\S]*?scheduleCpuMove\(\);/);
    // 新しい対局を始めると中断した対局が消えるため、開始の3経路で確認する。
    expect(source).toMatch(/function openMatchSetup[\s\S]*?confirmDiscardSuspended/);
    // 棋力測定は、確認のあとに最初の相手を選ぶ札を開く。
    expect(source).toMatch(/confirmDiscardSuspended\(\(\) => openMeasureStart\(yakobiNoteOpen\.value \? "note" : "home"\)\)/);
    expect(source).toContain("confirmDiscardSuspended(() => startMatchFromTutorialNow(request))");
    // 竜王戦の対局を中断したら、竜王戦の画面の次の一局の枠からも再開できる(同じ相手のときだけ)。
    expect(source).toMatch(/ryuoOpponentId: ryuoGame\.value\?\.opponentId \?\? null/);
    // エントリーの「対局: 観戦」の期(17章)は、自分では指さず、期の画面の「観戦する」で分身の対局を見る。
    expect(source).toMatch(/:spectating="Boolean\(ryuoSeason\?\.spectator\)"[\s\S]*?@watch-play="playRyuoWatchGame"/);
    // 名人戦の自分の出ない番勝負(23章): 名簿は残りを確定してから進める。結果を見終えた・次の名人戦の始めにも確定する。
    expect(source).toMatch(/if \(!meijinRestOpen\(next\)\) applyMeijinWorld\(next\);/);
    expect(source).toMatch(/function markMeijinResultSeen\(\) \{[\s\S]*?settleMeijinSeason\(\);\s*\}/);
    expect(source).toMatch(/@meijin-watch-round="applyMeijinWatchRound"\s*@meijin-watch-settle="settleMeijinSeason"/);
    // 名人戦の分身(21章): 自分の席を分身にし、分身の次の一局は本局の結果(なければ自動対局)で記録する。
    expect(source).toMatch(/if \(settings\.watch\) meijinSeason\.value = asAvatarMeijinSeason\(meijinSeason\.value, avatarMember\(settings\.difficulty, strengthWorld\)\);/);
    // 分身の期の記録と難易度は、自分の能力値に入れない(40章)。いつもの世界(能力値の物差し)を保存しない・ノートの難易度に使わない・
    // 分身の対局は解析(play-insight)・レーティング・コレクションに数えない(それらは自分で指した対局の終局でだけ記録する)。
    expect(source).toMatch(/const world = commitTournamentWorld\(settings\.difficulty, \{ keep: !settings\.watch \}\);[\s\S]{0,800}?if \(settings\.watch\) asAvatarSeason\(season, avatarMember\(settings\.difficulty, world\)\);/);
    expect(source).toMatch(/const strengthWorld = commitTournamentWorld\(settings\.difficulty, \{ keep: !settings\.watch \}\);/);
    expect(source).toMatch(/if \(keep && world !== tournamentWorld\.value\) \{/);
    expect(source).toMatch(/const own = season && !season\.spectator \? season\.settings\?\.difficulty : undefined;/);
    expect(source).toMatch(/:ryuo-difficulty="ryuoAbilityDifficulty"/);
    expect(source).not.toMatch(/function playRyuoWatchGame\([^)]*\) \{[^}]*?(enqueuePlayInsight|applyRatedGame|recordCollection|analysisQueue)/);
    expect(source).not.toMatch(/function playMeijinWatchGame\([^)]*\) \{[^}]*?(enqueuePlayInsight|applyRatedGame|recordCollection|analysisQueue)/);
    expect(source).toMatch(/function playMeijinWatchGame\(real: any = null, round: any\[\] = \[\]\) \{[\s\S]*?playMeijinSpectatorGame\([\s\S]*?\{ real, round \}\)[\s\S]*?finalizeMeijinSeason\(next\);/);
    expect(source).toMatch(/@meijin-watch-play="playMeijinWatchGame"/);
    // 敗退後の観戦で見終えた回戦は、本局の結果で指し直した期に替え、竜王の発表・結果を見終えた・次の期で残りを確定する(20-10)。
    expect(source).toMatch(/@watch-round="applyRyuoWatchRound"\s*@watch-settle="settleRyuoSeason"/);
    expect(source).toMatch(/function markRyuoResultSeen\(\) \{[\s\S]*?settleRyuoSeason\(\);\s*\}/);
    expect(source).toMatch(/function enterRyuoSeason\([\s\S]*?\) \{[\s\S]*?settleRyuoSeason\(\);\s*settleMeijinSeason\(\);\s*const career = ryuoCareer\.value;/);
    // 本局の結果(分身の局と、同じ回戦のほかの局。20章)を、期を進める前に記録する。
    expect(source).toMatch(/function playRyuoWatchGame\(real: any = null, round: any\[\] = \[\]\) \{[\s\S]*?playSpectatorGame\(rawRyuoSeason\(\), \{ real, round \}\)/);
  });

  it("runs the Ryuo tournament as its own mode from the title screen, with saved seasons and its own result dialog", () => {
    // 大会は、対局設定ではなく、タイトル画面のボタンから入る専用の画面で参加する。
    expect(source).toMatch(/@click="openTournamentScreen"[\s\S]*?<span class="shogi-title__label">大会<\/span>/);
    const kindStart = source.indexOf("const MATCH_KIND_OPTIONS");
    const kindOptions = source.slice(kindStart, source.indexOf("\n];", kindStart));
    expect(kindOptions).toContain("learning");
    expect(kindOptions).not.toContain("tournament");
    expect(source).toMatch(/<ShogiTournament[\s\S]*?@enter="enterRyuoSeason"[\s\S]*?@play="startTournamentGame\('ryuo'\)"/);
    // 大会の対局は内部の種類「tournament」で動かし、通常の結果ダイアログとは別に、大会専用の結果を出す。
    expect(source).toContain('type MatchKind = "normal" | "learning" | "tournament";');
    expect(source).toMatch(/v-if="resultDialogOpen && result && resultPresentation && !ryuoGame"/);
    expect(source).toMatch(/v-if="resultDialogOpen && result && resultPresentation && ryuoGame"[\s\S]*?data-tournament-result/);
    // 対局準備を開くときは、通常対局へ戻す(大会の対局準備はない)。
    expect(source).toMatch(/if \(matchKind\.value === "tournament"\) matchKind\.value = "normal";/);
    // 終局を記録してから保存し、保存と復元に、いま指している大会の対局を含める。
    expect(source).toMatch(/recordTournamentOutcome\(matchResult\);[\s\S]*?persistMatchState\(\);/);
    expect(source).toContain("ryuoGame: ryuoGame.value,");
    expect(source).toMatch(/const savedRyuo = snapshot\.ryuoGame;/);
    // 終えた対局は、統計のために、別のエンジンで裏で解析する(保存して、リロードしても続ける)。
    expect(source).toMatch(/next\.analysisQueue = \[/);
    expect(source).toMatch(/async function processQueue\(\)/);
    expect(source).toMatch(/void ryuoStats\.processQueue\(\)/);
    expect(source).toMatch(/stages: \["scan"\]/);
    expect(source).toMatch(/current\.id !== job\.seasonId/);
    // 結果の画面を見終えたら記録し、次に竜王戦を選ぶと次の期のエントリーになる。
    expect(source).toMatch(/@result-seen="markRyuoResultSeen"/);
    expect(source).toMatch(/season\.phase !== "done" \|\| season\.applied/);
    // 大会の閃き・待ったの回数は、エントリー設定で決める。
    expect(source).toMatch(/matchKind\.value === "tournament"\) return assistAllowance\(Number\(tournamentSeasonOf\(ryuoGame\.value\)\?\.settings\?\.hintLimit/);
    // 竜王戦の対局も、自由対局と同じくレーティングとやこびノートに数え、棋戦・相手・段階を残す。千日手は指し直した対局だけを数える。
    expect(source).toMatch(/const rated = \(matchKind\.value === "normal" \|\| tournament\)/);
    expect(source).toMatch(/event: tournament \? ryuoGame\.value\?\.event \?\? "ryuo" : "free"/);
    expect(source).toMatch(/if \(!rated \|\| \(tournament && !matchResult\.winner\)\) return;/);
  });

  it("shows the diagnosis in the measuring game and sets the rating through the skill profile, not by a button", () => {
    // 診断は、棋力測定の対局では常に出し、ほかの棋譜解析では「その他」から開いた人だけに出す。
    // レーティングは棋力カルテが入れるので、「レーティングに設定」のボタンはない(docs/design/skill-assessment-design.mdの6-3)。
    expect(source).toMatch(/v-if="skillDiagnosis && \(measureSession \|\| skillDiagnosisVisible\)"/);
    expect(source).toMatch(/v-if="skillDiagnosis && !measureSession"[^>]*@click="skillDiagnosisVisible = !skillDiagnosisVisible"/);
    expect(source).not.toMatch(/applySkillDiagnosis|applyMeasuredRating/);
    // 測定の結果のダイアログは、測定の対局(measureSession)のときだけ開く。
    expect(source).toMatch(/measureSession\.value && !measureReportDismissed\.value && Boolean\(skillDiagnosis\.value\)/);
  });

  it("returns to the Ryuo screen, not the home screen, after a Ryuo game or its review", () => {
    // 対局や検討を終えたら、竜王戦の対局なら竜王戦の画面(トーナメント表)へ戻る。明示的な「ホームへ」だけはホームへ。
    expect(source).toMatch(/const backToTournament = !toHome && props\.showHome && Boolean\(ryuoGame\.value \|\| taught\)/);
    // 対局から戻ったときは、竜王への道で前の段から登る動きを見せる(fromGame)。
    expect(source).toMatch(/if \(backToTournament\) \{\s*tournamentStartAt\.value = backEvent === "meijin" \|\| backEvent === "shoreikai" \|\| backEvent === "kenshukai" \|\| backEvent === "team" \|\| backEvent === "pro-year" \? backEvent : "season";\s*tournamentFromGame\.value = true;\s*tournamentOpen\.value = true;/);
    // 名人戦の対局も同じ道を通る(大会の対局のevent: "meijin")。終えたら名人戦の画面へ。
    expect(source).toMatch(/const backEvent = taught\?\.event \?\? ryuoGame\.value\?\.event;[\s\S]{0,260}?stopGuidedReview\(\);\s*openPregame\(\);/);
    expect(source).toMatch(/:from-game="tournamentFromGame[^"]*"/);
    expect(source).toMatch(/@click="leaveFinishedMatch\(\{ toHome: true \}\)"/);
  });

  it("keeps the Ryuo screen buttons the same size and lets Yakobihime do the explaining", () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    // 選択肢の高さ・大きな操作ボタンの高さを、共通の値にそろえ、選択肢は等分のグリッドで並べる。
    expect(tournament).toContain("--tr-control: 2.75rem;");
    expect(tournament).toContain("--tr-action: 3.25rem;");
    expect(tournament).toMatch(/\.shogi-tournament__choices--ten \{ grid-template-columns: repeat\(14, minmax\(0, 1fr\)\); \}/);
    expect(tournament).toMatch(/\.shogi-tournament__choices button,[\s\S]*?height: var\(--tr-control\);/);
    expect(tournament).toMatch(/\.shogi-tournament__start,\s*\.shogi-game \.shogi-tournament__sub \{[\s\S]*?height: var\(--tr-action\);/);
    // 竜王戦と名人戦は、同じタイトル戦の枠に同格のタイルで並べる。
    const titleChoices = tournament.match(/<div[^>]* data-title-tournaments>([\s\S]*?)<\/div>/)?.[1] ?? "";
    expect(titleChoices.match(/class="shogi-title__tile" data-tournament="(?:ryuo|meijin)"/g)).toHaveLength(2);
    expect(tournament).not.toMatch(/class="shogi-title__next" data-tournament=/);
    expect(tournament).toMatch(/shogi-tournament-home \.shogi-tournament__soon-tiles \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
    // 説明・エントリーの一言・次の対局・結果の解説は、やこび姫のセリフにする。
    // 大きなやこび姫の解説役(xl)は、竜王戦の説明のシートと、結果の解説の2人だけ。次の一局では1行の手がかりにする。
    expect(tournament.match(/<YakobiSays[^>]*size="xl"/g)?.length).toBe(2);
    expect(tournament).toMatch(/data-tip data-coach-more @click="sheet = 'coach'">[\s\S]*?\{\{ tipLine \}\}/);
    // エントリーの設定を選ぶと、やこび姫がその設定について話す(選択シートで選んだとき)。
    expect(tournament).toMatch(/difficulty\.value = Number\(value\); talkTopic\.value = "difficulty";/);
    for (const helper of ["ryuoGuideLines", "entryDifficultyLine", "opponentLines", "resultLines", "seasonPhaseLines"]) {
      expect(tournament).toContain(helper);
    }
  });

  it("opens the Ryuo season with one goal and shows what the next game is for", () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    // 入口は1画面・1ボタン。目標の1行と、設定の要約。説明は「竜王戦ってなに？」で開く(docs/design/ryuo-ux-redesign.mdの4-1)。
    expect(tournament).toMatch(/data-entry-goal>\{\{ entryGoal \}\}/);
    expect(tournament).toMatch(/v-if="settingsOpen" class="shogi-tournament__settings"/);
    expect(tournament).toMatch(/v-if="guideOpen"[^>]*role="dialog"/);
    // 次の一局: 勝てば・負ければと、山場の札(4-2)。期の画面はドット絵の山の地図と下の枠(docs/design/ryuo-ui-renewal-design.mdの5-2)。
    // 表は「表」で重ねて開く。
    expect(tournament).toMatch(/data-stakes-win>\{\{ view\.pending\.stakes\.win \}\}/);
    expect(tournament).toMatch(/data-stakes-lose>\{\{ view\.pending\.stakes\.lose \}\}/);
    expect(tournament).toMatch(/shogi-tournament__hud--boss': view\.pending\.stakes\?\.boss/);
    expect(tournament).toMatch(/<RyuoMountain[\s\S]*?@open-opponent="sheet = 'opponent'"/);
    expect(tournament).not.toMatch(/data-pane=|pane-tabs/);
    // トーナメント表と相手の能力は、奥に隠さない。表は地図と並ぶタブ(広い画面では横にいつも)、能力は次の一局の枠にいつも出す。
    expect(tournament).toMatch(/role="tablist" aria-label="地図と表の切り替え"[\s\S]*?data-table-open @click="tableOpen = true">トーナメント表</);
    expect(tournament).toMatch(/\.shogi-tournament__stage > \.shogi-tournament__tables \{\s*grid-area: map;/);
    expect(tournament).toMatch(/grid-template-areas: "top top" "map hud" "table hud";/);
    expect(tournament).toMatch(/:wide="pcWide"/);
    expect(tournament).toMatch(/data-hud-ability\s*@click="sheet = 'opponent'"[\s\S]*?<RadarChart class="shogi-tournament__mini-radar"/);
    expect(tournament).toMatch(/data-pending[\s\S]*?opponentAbility\.specials\.slice\(0, 3\)[\s\S]*?data-tournament-play/);
    // 重ねて開いたものは、ブラウザの戻る操作で先に閉じる。
    expect(tournament).toMatch(/function goBack\(\) \{[\s\S]*?if \(sheet\.value\) sheet\.value = "";\s*else if \(resultDetailOpen\.value\)[\s\S]*?else if \(tableOpen\.value\) tableOpen\.value = false;/);
    // 入口と結果も、ドット絵の山の地図の画面(段階C)。入口はカメラが頂上から降りる。
    expect(tournament).toMatch(/<RyuoMountain :road="entryMapRoad" :asset-base-url="assetBaseUrl" intro/);
    expect(tournament).toMatch(/data-result-screen>[\s\S]*?<RyuoMountain v-if="view\.road"/);
    // ボタンは短い動詞(U:3-2)。結果の画面の主役は「次の期へ」。
    expect(tournament).toMatch(/data-tournament-play @click="versusOpen = true">\{\{ playText \}\}</);
    // 中断したこの対局があれば、「対局する」の代わりに「対局を再開」(VS画面を通さない)。
    expect(tournament).toMatch(/v-if="suspendedMoves !== null"[^>]*data-tournament-resume @click="emit\('resume'\)"/);
    // 番勝負では「第3局を指す」(docs/design/ryuo-stages-design.mdの4章)。
    expect(tournament).toMatch(/pending && pending\.kind !== "game" \? `第\$\{pending\.gameNo\}局を指す` : "対局する"/);
    // 期の画面は3つの段階(① 組・② 決勝トーナメント・③ 番勝負)。上の帯は1本で、段階の道のりを押すと、その段階の表を見る。
    expect(tournament).toMatch(/<header v-if="screen !== 'season' && screen !== 'meijin' && screen !== 'shoreikai' && screen !== 'kenshukai' && screen !== 'team' && screen !== 'pro-year' && screen !== 'tsume'" class="shogi-dex__header">/);
    // 名人戦は大会の選択の札から入り、大会の画面の中に出す(docs/design/meijin-design.md)。
    expect(tournament).toMatch(/data-tournament="meijin" @click="chooseMeijin"/);
    expect(tournament).toMatch(/<ShogiMeijin\s+v-(?:else-)?if="screen === 'meijin'"/);
    // 名人戦の3つの画面は、どれも同じ上の帯の左上に、行き先を書いた戻るを置く。入口は大会の選択へ、期の画面と結果は入口(五重塔)へ。
    // 大会の選択から選んだら入口から。対局から戻ったときだけ、期の画面を直接開く。
    const meijin = readFileSync(new URL("../../screens/events/ShogiMeijin.vue", import.meta.url), "utf8");
    expect(meijin.match(/<header class="shogi-tournament__topbar meijin__topbar">/g)).toHaveLength(4);
    // 足場・判子・最終局の一斉対局(docs/design/meijin-design.mdの17章)は、対局から戻ったときか、中継ボードを見終えて期が進んだときに1回だけ。
    expect(meijin).toMatch(/if \(props\.fromGame && !props\.waiting && playedCount\.value\) arrive\(\);/);
    expect(tournament).toMatch(/:open-season="meijinOpenSeason"\s*:from-game="meijinFromGame"/);
    // 左上の戻るボタンは「戻る」で、押すと1つ前の画面へ(docs/design/return-path-design.mdの5章)。
    expect(meijin).toMatch(/const backLabel = computed\(\(\) => "戻る"\);/);
    expect(meijin).toMatch(/function topBack\(\) \{\s*if \(screen\.value === "entry"\) \{\s*emit\("back"\);[\s\S]*?screen\.value = "entry";/);
    expect(meijin).toMatch(/props\.openSeason && props\.view && !props\.view\.result \? "season" : "entry"/);
    expect(tournament).toMatch(/const meijinFromGame = ref\(props\.fromGame && props\.startAt === "meijin"\);/);
    expect(tournament).toMatch(/function chooseMeijin\(\) \{\s*meijinFromGame\.value = false;/);
    expect(tournament).toMatch(/data-stage-steps[\s\S]*?@click="showStage\(index\)"/);
    expect(tournament).toMatch(/<RyuoBracket\s+v-if="viewStageIndex === 0[\s\S]*?<RyuoBracket\s+v-if="viewStageIndex === 1[\s\S]*?<RyuoSeries\s+v-if="viewStageIndex === 2"/);
    // 「対局する」のあとは、VS画面(段階B)を出してから対局を始める。押せばすぐ始まる。
    expect(tournament).toMatch(/<RyuoVersus[\s\S]*?@done="startPlay"/);
    // 観戦の期(18章)は、VS画面のあと、トーナメント表の回戦の中継ボードへ移る。
    expect(tournament).toMatch(/function startPlay\(\) \{\s*versusOpen\.value = false;\s*if \(props\.spectating\) \{\s*startLive\(\);\s*return;\s*\}\s*emit\("play"\);/);
    // 中継ボードは、見終えて(この回戦の結果へ)から本番の期を進める。途中で閉じても期は進めない。敗退後の観戦(19章)は次の回戦へ。
    // 回戦の対局は本局(20章)。エンジンが指し終えた分身の局と、同じ回戦のほかの局(20-9)の結果を記録する(終わっていなければ自動対局の結果)。
    expect(tournament).toMatch(/async function finishLive\(\) \{\s*if \(afterWatch\.value\) \{\s*nextAfterRound\(\);\s*return;\s*\}[\s\S]*?stopLiveTimer\(\);[\s\S]*?for \(const state of realGames\.values\(\)\) \{\s*if \(!state\.record\.end\) continue;[\s\S]*?real = engineGameResult\(state\.spec, game, "user"\);[\s\S]*?else round\.push\(\{ nodeId: tableOf\(state\.spec\.key\)\.id, aId, result: engineGameResult\([\s\S]*?stopRealGames\(\);[\s\S]*?live\.value = null;[\s\S]*?await commitAvatarGame\(real, round\);/);
    expect(tournament).toMatch(/emit\("watch-play", real, round\);/);
    // 注目の棋士のいない局は、はじめから決着した札(46章)。注目の局(と、指し終えた棋譜のある局)だけを本局にする。
    expect(tournament).toMatch(/if \(!kept && !featuredGame\(spec, avatarKey\)\) return \{ \.\.\.spec, ended: true \};\s*if \(!props\.relayEngineFactory\) return spec;\s*const real = startRealGame\(realGameSpec\(spec,/);
    // 「結果だけ見る」は、エンジンで指さずにすぐ決めて記録する(46章)。
    expect(tournament).toMatch(/function watchResultOnly\(\) \{\s*stopRealGames\(\);\s*void commitAvatarGame\(\);/);
    expect(tournament).toMatch(/@watch-skip="meijinResultOnly"/);
    // 中継ボードを閉じると、本局は止める(途中の手は残り、次は続きから)。
    expect(tournament).toMatch(/function closeLive\(\) \{\s*stopLiveTimer\(\);\s*stopRealGames\(\);/);
    // 敗退後の観戦は、結果の画面の「このあとの対局を観戦」から表のボードへ。見届けた回戦の数を残し、終えると結果の画面へ戻る。
    expect(tournament).toMatch(/data-watch-after @click="startAfterWatch"/);
    expect(tournament).toMatch(/async function nextAfterRound\(\) \{[\s\S]*?emit\("watch-round", applyWatchedRound\([\s\S]*?emit\("watch-progress", String\(season\.id\), Math\.max\(afterWatchRevealed\.value, done\)\);[\s\S]*?emit\("watch-settle"\);/);
    // 名人戦の分身の回戦(22章): リーグ表の上のボードで回戦の対局を本局にして進め、見終えたら分身の局と同じ回戦の結果を記録する。
    expect(tournament).toMatch(/function startMeijinLive\([\s\S]*?meijinLiveRound\([\s\S]*?realRoundSpecs\([\s\S]*?beginLive\(specs, round\.avatarKey, [^)]*"meijin"/);
    expect(tournament).toMatch(/if \(kind === "meijin"\) \{\s*emit\("meijin-watch-play", real, meijinRound\);\s*return;\s*\}/);
    const meijinScreen = readFileSync(new URL("../../screens/events/ShogiMeijin.vue", import.meta.url), "utf8");
    expect(meijinScreen).toMatch(/data-meijin-avatar-enter @click="enter\(true\)"/);
    expect(meijinScreen).toMatch(/data-meijin-watch-skip @click="emit\('watch-skip'\)"/);
    // 残りの対局が確定していない期は、回戦の対局を本局にする(20-10)。
    expect(tournament).toMatch(/function playAfterRound\([\s\S]*?if \(props\.relayEngineFactory && season && restOpen\(season\)\) \(\{ specs, records \} = realRoundSpecs\(round\.entries,[\s\S]*?else specs = quickEnded\(round\.entries\);/);
    expect(tournament).toMatch(/function endAfterWatch\(\) \{[\s\S]*?afterWatch\.value = null;[\s\S]*?screen\.value = "result";\s*\}/);
    expect(tournament).toMatch(/function closeLive\(\) \{\s*stopLiveTimer\(\);\s*stopRealGames\(\);\s*live\.value = null;\s*tableOpen\.value = false;\s*\}/);
    // 期の結果の主役は「表彰式へ」。賞状(縦書き・判子)をわたし、閉じると期を見終えて大会の選択へ(docs/design/season-award-design.md)。
    expect(tournament).toMatch(/data-award-open @click="openCeremony\(`ryuo-\$\{seasonNo\}`\)">表彰式へ</);
    expect(tournament).toMatch(/@ceremony="openCeremony\(`meijin-\$\{meijinView\?\.no \?\? 0\}`\)"/);
    // 研修会の修了証は、受け取ったあとも研修会の頂点の画面へ戻る(編入するか、終えるかを選ぶ)。団体戦の賞状も、団体戦の結果の画面へ戻る。詰将棋解答選手権も選手権の結果へ戻る。
    expect(tournament).toMatch(/:button-text="awardCeremony \? \(screen === 'kenshukai' \? '研修会へ' : screen === 'team' \? '団体戦へ' : screen === 'tsume' \? '選手権へ' : '大会の選択へ'\) : '閉じる'"/);
    expect(tournament).toMatch(/function finishCeremony\(\) \{[\s\S]*?if \(screen\.value === "kenshukai" \|\| screen\.value === "team" \|\| screen\.value === "tsume"\) return;/);
    // 名人戦の結果を見終えたら、読んでいない棋界ニュースを開いてから大会の選択へ(docs/design/tournament-design.mdの案A)。
    expect(tournament).toMatch(/function finishCeremony\(\) \{[\s\S]*?if \(screen\.value === "meijin"\) \{\s*meijinResultSeen\(\);\s*screen\.value = "select";[\s\S]*?backToSelect\(\);/);
    expect(tournament).toMatch(/function meijinResultSeen\(\) \{\s*emit\("meijin-result-seen"\);\s*showFreshNews\("meijin"\);/);
    // 戻る操作は、いちばん上に重ねた中継(画面→一覧)を先に閉じ、敗退後の観戦、回戦の中継ボード、次に賞状を閉じる。
    expect(tournament).toMatch(/function goBack\(\) \{\s*(?:\/\/[^\n]*\s*if \(rivalScene\.value\) \{[\s\S]{0,120}?return;\s*\}\s*)?if \(relayEntry\.value\) \{[\s\S]{0,120}?if \(relayViewerEl\.value\?\.goBack\(\)\) return;\s*relayEntry\.value = null;\s*return;\s*\}\s*if \(relayList\.value\) \{\s*relayList\.value = null;\s*return;\s*\}[\s\S]{0,120}?if \(livePanelEl\.value\?\.closeSheet\(\) \|\| meijinEl\.value\?\.closeLiveSheet\(\)\) return;\s*if \(afterWatch\.value\) \{\s*endAfterWatch\(\);\s*return;\s*\}\s*if \(meijinAfter\.value\) \{\s*endMeijinAfterWatch\(\);\s*return;\s*\}\s*if \(live\.value\) \{[\s\S]{0,200}?else closeLive\(\);\s*return;\s*\}\s*if \(awardShown\.value\) \{/);
    expect(tournament).toMatch(/data-award-book @click="bookOpen = true"/);
    // 賞状は期が終わったときに対局画面が足す(竜王戦・名人戦とも)。
    expect(source).toMatch(/saveCareer\(browserStorage\(\), career\);\s*awardRyuoSeason\(season\);/);
    expect(source).toMatch(/saveMeijinCareer\(browserStorage\(\), meijinCareer\.value\);\s*awardMeijinSeason\(next\);/);
    expect(source).toContain('{{ tournamentResult.done && !todayGame && !pairGame && !weeklyGame && !friendlyGame ? "結果を見る" : tournamentResult.back }}');
    // 節目の判子(段階3): 対局から戻ったときだけ出し、押すと閉じる。判子の音を鳴らすときは、登る音を鳴らさない。
    expect(tournament).toMatch(/const milestoneOpen = ref\(props\.fromGame && Boolean\(props\.view\?\.milestone\)/);
    expect(tournament).toMatch(/data-milestone\s*@click="milestoneOpen = false"/);
    expect(tournament).toMatch(/:muted="Boolean\(celebration\)"/);
    expect(tournament).toMatch(/soundPlayer\.play\("stamp"\)/);
  });

  it("asks before resigning from the toolbar and the menu", () => {
    expect(source.match(/@click="(?:closeSettings\(\); )?requestResign\(\)"/g)).toHaveLength(2);
    expect(source).not.toMatch(/@click="(?:closeSettings\(\); )?resign\(\)"/);
    expect(source).toMatch(/function confirmResign\(\) \{\s*resignConfirmOpen\.value = false;\s*resign\(\);/);
  });

  it("shows the button that finishes the review outside the menu, naming where it goes", () => {
    // 検討を終えるボタンは、狭い画面でもメニュー(ハンバーガー)にしまわない。
    const toolbar = source.split('class="shogi-game__toolbar"')[1]?.split('class="shogi-game__menu-toggle')[0] ?? "";
    expect(toolbar).toMatch(/v-if="reviewMode && !measureAnalyzing"[\s\S]*?@click="completeReview\(\)"/);
    expect(toolbar).not.toMatch(/v-if="!menuCollapsed"[^>]*>[\s\S]*?completeReview/);
    expect(source).toMatch(/"完了して教室へ"[\s\S]*"完了して竜王戦へ"[\s\S]*"完了してホームへ" : "完了して対局準備へ"/);
  });

  it("keeps the board still in portrait while the coach and the guide change (docs/design/stable-board-layout-design.md)", () => {
    const stack = source.split(".shogi-game--stack {")[1]?.split("}")[0] ?? "";
    // 盤の段は画面の幅で決まる上限まで、残りはやこび姫の欄(最低の高さを先に取る)。中身の高さで盤を動かさない。
    expect(stack).toMatch(/grid-template-rows:\s*auto auto minmax\(0, var\(--stack-board-max, 200vh\)\) minmax\(var\(--stack-dock-min\), 1fr\) auto;/);
    expect(stack).toMatch(/"board" "dock" "actions"/);
    expect(responsiveSource).toMatch(/"--stack-board-max": `\$\{Math\.floor\(uiStackBoardMax\.value\)\}px`/);
    expect(responsiveSource).toMatch(/uiStackBoardMax\.value = \(\(width - stackPad \* 2\) \* preferred\.height\) \/ preferred\.width;/);
    // 台詞と補助は1つの入れ物(縦積みでは決まった高さの欄)に入れ、横並びとPCでは包みを消す。
    expect(source).toMatch(/<div class="shogi-game__dock" data-dock>\s*<section class="shogi-game__coach"[\s\S]*?class="shogi-game__opening-guide"/);
    expect(source.match(/class="shogi-game__opening-guide"/g)).toHaveLength(1);
    expect(source.split(".shogi-game__dock {")[1]?.split("}")[0] ?? "").toMatch(/display:\s*contents;/);
    // いま答える札(勝負メシ・作戦の提案・振り先など)は、作戦カードなどをしまって、ボタンを横1列に出す(固定の高さで隠さない)。
    expect(source).toMatch(/:is\(\.shogi-game--stack, \.shogi-game--side\.shogi-game--short\) \.shogi-game__opening-guide:has\(> \.shogi-game__plan-interrupt, > \.shogi-game__rook-choice\) > :is\(\.shogi-game__opening-expand, \.shogi-game__opening-plan, p\) \{\s*display: none;/);
    expect(source).toMatch(/:is\(\.shogi-game--stack, \.shogi-game--side\.shogi-game--short\) \.shogi-game__rook-choice > div \{\s*grid-template-columns: none;\s*grid-auto-columns: minmax\(0, 1fr\);\s*grid-auto-flow: column;/);
    // 戦型の行は決まる前から取っておく(途中で行が増えない)。大会の札では星取りの行に入れる。
    expect(source).not.toMatch(/<div v-if="blackFormationText !== UNDETERMINED_FORMATION">/);
    expect(source).toMatch(/v-for="side in summaryFormations"/);
    expect(source).toMatch(/class="shogi-game__stage-formations" data-stage-formations/);
  });

  it("shows the opponent separately from the handicap", () => {
    expect(source).toMatch(/<dt>手合割<\/dt>/);
    expect(source).toMatch(/<dt>対戦相手<\/dt>/);
    expect(source).toMatch(/cpuPlayerName/);
    expect(source).not.toMatch(/手合割・対戦相手/);
  });

  it("keeps the menu above the board name plates", () => {
    const shell = source.split(".shogi-game__board-shell {")[1]?.split("}")[0] ?? "";
    expect(shell).toMatch(/isolation:\s*isolate;/);
  });

  it("puts the hands above and below the board on phone-shaped screens", () => {
    expect(responsiveSource).toMatch(/const PHONE_ASPECT_RATIO = 1\.5;/);
    expect(responsiveSource).toMatch(/height \/ width >= PHONE_ASPECT_RATIO\s*\?\s*\{ name: "portrait" as const/);
    expect(responsiveSource.match(/stackPreferredFrame\(/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("praises good moves only after mistakes are ruled out", () => {
    expect(source).toMatch(/const mistake = moveFeedback && \/move-\(blunder\|mistake\)\/\.test\(moveFeedback\.key\);/);
    // 午後の勝負メシのパワーは、悪手でないと決まったほめ言葉にだけ添える(docs/design/title-match-day-design.mdの8-3)。
    expect(source).toMatch(/if \(!mistake\) moveFeedback = withMealPower\(praise\);/);
    // 好手判定の解析はCPU着手を描画した後、定跡補助の後ろへ積む。その前に、局面の注意(詰み筋・評価の崖など)の解析を積む。
    expect(source).toMatch(/scheduleOpeningFollowupCandidates\(\);\s*if \([^)]*\)\) \{\s*scheduleDedicatedCoachAdvice\(null, \{ riskOnly: hadScore \}\);\s*\}\s*scheduleMoveJudgeBaseline\(\);\s*schedulePlayerMoveBaseline\(\);\s*schedulePlayerIdleAdvice\(\);/);
    // CPUの選んだ手の評価値がないとき(Lv0〜10など)も、プレイヤーの手番に読み直して形勢の助言を出す。
    expect(source).toContain("schedulePostCpuAssists(selectedCpuScore !== undefined && scoreAdviceShown);");
    // 悪手判定は、着手の前後を同じ深さで読んで比べる。着手後の局面は、相手の思考時間としてCPUの探索の前に読む。
    const cpuTurn = source.split("async function scheduleCpuMove()")[1]?.split("// 図鑑の棋譜解析")[0] ?? "";
    expect(cpuTurn.indexOf("judged = await judgePlayerMove(")).toBeGreaterThan(-1);
    expect(cpuTurn.indexOf("judged = await judgePlayerMove(")).toBeLessThan(cpuTurn.indexOf("const search = await engine.go({"));
    // 閃きの候補・読みの最善手を指したときは、深さの違う読みを混ぜずに比べる(悪手と言わない。docs/design/coach-advice-expansion-design.mdの15章)。
    expect(cpuTurn).toMatch(/const scored = judgedMoveScores\(\{ judged, hint: reusedHintAssessment, playedUsi: moveFlair\.usi \}\);/);
    expect(cpuTurn).toMatch(/beforeScore: scored\.before,\s*afterScore: scored\.after,/);
    expect(cpuTurn).not.toMatch(/beforeScore: judged\.before,\s*afterScore: judged\.after,/);
    expect(cpuTurn).toMatch(/if \(!judged\) \{\s*moveFeedback = getMoveFeedback\(/);
    expect(source).toMatch(/<ruby v-if="segment\.ruby">/);
  });

  it("announces the hint like a mentor naming the best move", () => {
    expect(source).toMatch(/const answerText = hintMoveText\(\{\s*moveText: formatSpokenMove\(bestHint\.move, currentSfen\.value\),/);
  });

  it("閃きは、1回押せばすぐ矢印と答えを出す(3段階は2026-10-29に外した。docs/design/coach-advice-expansion-design.mdの10-3)", () => {
    expect(source).toMatch(/if \(!reviewMode\.value\) hintsRemaining\.value -= 1;\s*hintCandidates\.value = arrowMoves;\s*hintText\.value = answerText;/);
    expect(source).not.toMatch(/hintStage|hintStyle|閃きの出し方/);
  });

  it("格言(N6)と大会の物語(N9)は、ほかに言うことがない手番だけ。格言は格言帳に入れる", () => {
    expect(source).toMatch(/riskAdvice \?\? proverbLine \?\? storyLine\);/);
    expect(source).toMatch(/recordProverb\(browserStorage\(\), proverbLine\.dex\)\.isNew/);
    expect(source).toMatch(/const quietTurn = !winningMate && !moveFeedback && !urgentAdvice && !threatLine && !policyLine && !planLine;/);
  });

  it("「なぜ？」で理由を1行足し、顔を押すとさっきの話(N11)。戻る操作で閉じる", () => {
    expect(source).toMatch(/v-if="adviceReasonText && !hintText && !partnerHelp\.reply\.value && !reasonShown"[\s\S]{0,120}data-coach-why/);
    expect(source).toMatch(/data-coach-talk\s+@click="talkOpen = !talkOpen"/);
    expect(source).toMatch(/currentAdviceKey\.value = advice\.key;\s*currentAdviceReason\.value = advice\.reason \?\? "";\s*currentAdviceDex\.value = advice\.reasonDex \?\? null;\s*guideText\.value = advice\.text;/);
    // 理由が手筋の名前なら、隣の「？」で図鑑のその項目を対局の上に開く(docs/design/coach-advice-expansion-design.mdの13章)。
    expect(source).toMatch(/v-if="adviceReasonDex"[\s\S]{0,120}data-coach-reason-dex[\s\S]{0,200}@click="openAdviceDex"/);
    expect(source).toMatch(/function openAdviceDex\(\) \{[\s\S]{0,120}dexFromMatch\.value = true;\s*referenceDexInitialId\.value = entry\.id;\s*referenceDexKind\.value = entry\.kind;/);
    expect(source).toMatch(/currentAdviceReason\.value = "";\s*currentAdviceDex\.value = null;/);
    expect(source).toMatch(/\.shogi-game \.shogi-game__reason-dex::before \{[^}]*inset: calc\(\(1\.9em - 44px\) \/ 2\);/);
    // 「なぜ？」は、その手の中身(最善手の手筋の名前など)があれば先に言う(docs/design/coach-advice-expansion-design.mdの11-4)。
    expect(source).toMatch(/const adviceReasonText = computed\(\(\) => currentAdviceReason\.value \|\| adviceReason\(currentAdviceKey\.value\)\);/);
    // 顔の上の透明なボタンは、全体のボタンの書式(.shogi-game button)より強く書き、背景で立ち絵を塗りつぶさない。
    expect(source).toMatch(/\.shogi-game \.shogi-game__portrait-talk \{[^}]*background: transparent;[^}]*\}/);
    expect(source).not.toMatch(/^\.shogi-game__portrait-talk \{/m);
  });

  it("相手の狙いは点線の矢印、悪手で取られる駒は赤い輪で盤に出し、指したら消す(N2)", () => {
    expect(source).toMatch(/threatArrow\.value = \{ usi: mateThreatResult\.best\.move, color: humanColor\.value === Color\.WHITE \? "black" : "white" \};/);
    expect(source).toMatch(/mistakeRingSquare\.value = mistakeTarget\(\{/);
    expect(source).toMatch(/clearHintMarks\(\{ keepMistakeRing: actor !== "player" \}\);/);
    expect(source).toMatch(/:threat-arrows="boardThreatArrows"/);
  });

  it("draws detour arrows from opening-compatible candidates", () => {
    expect(source).toMatch(/openingDetourArrowCandidates\(\s*unsafePlanUsi,\s*compatibleCandidates,/);
  });

  it("guides strategy and castle moves in parallel by evaluation", () => {
    expect(source).toMatch(/return openingPlanParallelCandidates\(\{/);
    // 上位候補に入らなかった戦法・囲いの予定手も、同じ探索で評価してから比べる。
    expect(source).toMatch(/searchMoves: unscoredPlans,/);
    expect(source).toMatch(/const bestPlanUsi = selectBestOpeningPlan\(plannedOptions, compatibleCandidates\);/);
  });

  it("builds a random registered opening for the おまかせ CPU and keeps it across reloads", () => {
    expect(source).toMatch(/if \(!cpuOpeningPlan\) cpuOpeningPlan = randomCpuOpeningCombination\(cpuMoves, configuredCpuColor, legalMoves\);/);
    expect(source).toMatch(/randomOpeningCombinationRate\(strengthPresetFor\(searchNodes\.value\)\.skill\)/);
    expect(source).toMatch(/\* strength\.openingPlanScoreScale/);
    expect(source).toMatch(/cpuOpeningPlan = restoredCpuOpeningPlan\(snapshot\.cpuOpeningPlan\);/);
    expect(source).toMatch(/if \(restoringSavedMatch\) return;\s*cpuOpeningPlan = null;\s*\}, \{ flush: "sync" \}\);/);
  });

  it("plays the move sound for moves made during review, including CPU play from a review position", () => {
    const applyMove = source.split("function applyMove(")[1]?.split("async function showHint")[0] ?? "";
    // 駒音は、検討中かどうかで分ける前に鳴らす(検討中の手にも鳴らす)。
    const soundAt = applyMove.indexOf("moveSounds.play(selectMoveSound(");
    const reviewGate = applyMove.indexOf("if (!reviewMode.value) {");
    expect(soundAt).toBeGreaterThan(-1);
    expect(soundAt).toBeLessThan(reviewGate);
    expect(applyMove.slice(0, soundAt)).not.toMatch(/if \(!?reviewMode\.value\) \{\s*$/);
  });

  it("picks the player's plan from opening plan cards and locks the CPU counterpart for combined definitions", () => {
    // やこび姫補助の作戦は、<select>ではなく、完成形の小さな盤が描かれた作戦カードのシートで選ぶ。
    expect(source).not.toMatch(/v-model="selected(Strategy|Castle)"/);
    // やこび姫のおすすめは、押すたびに変わるくじ引き(おまかせ)ではなく、決まった1枚をシートの上に見せ、くわしい画面で決めてもらう。
    expect(source).toMatch(/<OpeningPlanSheet[\s\S]*?@choose="choosePlan"[\s\S]*?:recommended-id="planSheet === 'cpu' \? '' : recommendedPlanId"/);
    expect(source).not.toMatch(/autoPickOpeningPlan|data-plan-auto/);
    // 対局準備の「あなたの作戦」は、おすすめと変更の2つのボタンを持つ行。おすすめは、おすすめの作戦のくわしい画面を開く。
    expect(source).toMatch(/kind: "plan", id: "playerPlan", label: "あなたの作戦"/);
    expect(source).toMatch(/row\.kind === 'plan'[\s\S]*?data-plan-recommend[\s\S]*?openRecommendedPlan\('pregame'\)[\s\S]*?openPlanSheet\('pregame'\)/);
    expect(source).toMatch(/function openRecommendedPlan[\s\S]*?planSheetDetailId\.value = recommendedPlanId\.value;/);
    // 対局中の欄は「定跡の案内」。作戦を選ぶと「戦法」「囲い」を1行ずつ見せる。
    // 定跡の案内が終わると、同じ欄の見出しは作戦ボード・寄せの速度計に替わる(docs/design/phase-guide-design.md)。
    expect(source).toMatch(/<h2>\{\{ openingGuideShown \|\| !phaseGuide \? "定跡の案内" : phaseGuide\.title \}\}<\/h2>/);
    expect(source).toMatch(/<span>戦法・囲いを選ぶ<\/span>/);
    expect(source).toMatch(/data-plan-strategy><em>戦法<\/em>[\s\S]*?data-plan-castle><em>囲い<\/em>/);
    // 序盤(30手目まで)を過ぎたり、今の局面から組める作戦がなくなったりしたら、作戦の選択と欄を消す。
    // 消えた欄は、中盤・終盤では作戦ボード・寄せの速度計が使う(docs/design/phase-guide-design.md)。
    expect(source).toMatch(/v-if="openingGuideShown \|\| phaseGuide \|\| partnerHelp\.opened\.value"[\s\S]{0,80}class="shogi-game__opening-guide"/);
    expect(source).toMatch(/v-if="!openingGuideShown && phaseGuide"[\s\S]{0,80}class="shogi-game__phase-guide"/);
    expect(source).toMatch(/const PLAN_CHOICE_MAX_PLY = 30;/);
    expect(source).toMatch(/moveHistory\.length > PLAN_CHOICE_MAX_PLY\) return false;/);
    expect(source).toMatch(/buildable\.strategies\.has\(id\)/);
    // 中断したら「作戦を変えよう」の札で、近い作戦を残り手数つきで並べる。
    expect(source).toMatch(/data-plan-interruption[\s\S]*?chooseSuggestedPlan\(suggestion\.kind, suggestion\.id\)/);
    // 完成形の駒を盤に薄く出す。
    expect(source).toMatch(/:ghost-pieces="planGhosts"/);
    // 戦法占いで出た作戦は解放に加え、定跡図鑑の占いの結果から対局準備へ進める。
    expect(source).toMatch(/@fortune-result="onFortuneResult"/);
    expect(source).toMatch(/extraIds: \[\.\.\.fortunePlanIds\.value,/);
    expect(source).toMatch(/@play-plan="playPlanFromDex"/);
    // 対局準備のCPUの作戦も「項目: 値 [変更]」の1行で、作戦カードのシート(大まかな方針と全部のカード)で選ぶ。
    expect(source).toMatch(/id: "cpuPlan",\s*label: "作戦"/);
    expect(source).toMatch(/if \(id === "cpuPlan"\) openPlanSheet\("cpu"\)/);
    expect(source).toMatch(/:mode="planSheet === 'cpu' \? 'cpu' : 'player'"[\s\S]*?@broad="chooseCpuBroadPlan"/);
    expect(source).toMatch(/class="shogi-game__pregame-change"\s+:disabled="row\.disabled"/);
  });

  it("puts the next challenge first on the result screen and keeps the retry suggestion optional", () => {
    // リトライは迅速に: 通常の対局の結果では「もう一局」が「対局を振り返る」より手前にある。
    const dialog = source.split('aria-labelledby="match-result-title"')[1]?.split('aria-labelledby="tournament-result-title"')[0] ?? "";
    expect(dialog.indexOf("data-rematch")).toBeGreaterThan(-1);
    expect(dialog.indexOf("data-rematch")).toBeLessThan(dialog.indexOf("対局を振り返る"));
    // 連敗の提案は、挑戦を続ける道を先頭に並べ、強さは自動では変えない。
    expect(dialog).toMatch(/data-retry-suggestion[\s\S]*?もう一度挑む[\s\S]*?で腕ならし[\s\S]*?rematch\(\{ handicapId: resultRetrySuggestion\.handicapId \}\)">\{\{ resultRetrySuggestion\.handicapLabel \}\}で挑む/);
    expect(source).not.toMatch(/resultRetrySuggestion[^\n]*searchNodes\.value\s*=/);
    // 次の級・段までの残りを、対局直後に見せる。
    expect(dialog).toContain("data-next-goal");
    // 「もう一局」は対局準備を開かずに始める。
    const rematch = source.split("function rematch(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(rematch).toMatch(/openPregame\(\);[\s\S]*?beginMatch\(\)/);
    expect(rematch).not.toMatch(/pregameOpen\.value = true/);
  });

  it("lets the player toggle the attack map in every match kind", () => {
    // 駒の利きは、学習対局だけでなく、通常対局・竜王戦でも付け外しできる。始めるときに勝手に消さない。
    expect(source).toMatch(/<button\s+type="button"\s+class="shogi-game__assist-toggle shogi-game__command--attack"/);
    expect(source).toMatch(/const attackGuideVisible = computed\(\(\) => \(\s*attackGuideEnabled\.value && matchStarted\.value && !pregameOpen\.value/);
    expect(source).toMatch(/const boardAttackMarks = computed\(\(\) => \(\s*attackGuideVisible\.value \? attackMap/);
    expect(source).not.toMatch(/matchKind\.value === "learning" && attackGuideEnabled/);
    expect(source).not.toMatch(/attackGuideEnabled\.value = false/);
    expect(source).toMatch(/attackGuideEnabled\.value = learning\.attackGuide === true;/);
  });

  it("analyzes finished free games in the background and offers practice from their content", () => {
    // 自由対局だけを、終局後に裏の解析の列へ足す(竜王戦は大会の統計で解析する)。対局中は解析を止める。
    const rated = source.split("function recordRatedGame(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(rated).toMatch(/const ryuoStatsGame = tournament && [\s\S]*?if \(!ryuoStatsGame\) \{[\s\S]*?enqueuePlayInsight\([\s\S]*?playInsightAnalysis\.processQueue\(\)/);
    expect(source).toMatch(/usePlayInsightAnalysis\(\{[\s\S]*?paused: \(\) => active\.value/);
    expect(source).toMatch(/playInsightAnalysis\.dispose\(\)/);
    // 見立ては中身の記録と復習の箱も見る。練習は「つぎはこれ」から始め、始めたことを記録する。
    expect(source).toMatch(/recommendPlay\(ratingState\.value, \{\s*insight: playInsight\.value,/);
    expect(source).toMatch(/if \(plan\.practice\) return \{ id: "practice"/);
    const practice = source.split("function startPractice(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(practice).toMatch(/recordPractice\(/);
    expect(practice).toMatch(/problemSetOpen\.value = true/);
    expect(practice).toMatch(/startEndgameNow\(\{ ownOnly: true \}\)/);
    expect(practice).toMatch(/startQuickMatch\(\{ attackGuide: true \}\)/);
    expect(practice).toMatch(/openPlanSheet\("pregame"\)/);
    expect(source).toMatch(/:start-problem-id="problemSetStart\?\.id \?\? ''"/);
  });

  it("starts the home recommendation without the setup screen and decides colors by furigoma", () => {
    const homeNext = source.split("function startHomeNext()")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(homeNext).toContain("startQuickMatch()");
    const quick = source.split("function startQuickMatch(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    // 強さは、実力と実績の見立て(play-coach)で決める。香落ちの立て直しは振り駒をしない。
    expect(quick).toMatch(/options\.level \?\? playPlan\.value\.level/);
    expect(quick).toMatch(/if \(options\.handicapId\) \{[\s\S]*?learningHandicapGiver\.value = "cpu";\s*beginMatch\(\);\s*return;/);
    expect(source).toMatch(/const step = roadStepNext\(homeRoadmapState\.value\.current\);\s*if \(step\) return step;[\s\S]{0,1800}?return \{ id: "match", label: plan\.title, description: plan\.reason, handicapLevel: plan\.handicapLevel, handicapId: plan\.handicapId \?\? null \}/);
    // 竜王戦の期の途中は、次の相手の対策か続き。主役でない方を小さな入口にする(docs/design/home-next-adaptive-design.mdの13章)。
    expect(source).toMatch(/const going = homeEventPlan\.value;[\s\S]*?id: `\$\{event\}-counter`[\s\S]*?sub: \{ id: `\$\{event\}-season`[\s\S]*?id: `\$\{event\}-season`[\s\S]*?sub: \{ id: `\$\{event\}-counter`/);
    // 竜王戦と名人戦のどちらを出すかは、直前に指した大会(docs/design/meijin-design.mdの17-6)。
    expect(source).toMatch(/pickEventPlan\(\{ ryuo: homeRyuoPlan\.value, meijin: homeMeijinPlan\.value, lastRatedEvent: lastRatedEvent\.value \}\)/);
    expect(source).toMatch(/v-if="homeNext\.sub"[\s\S]*?:data-next-sub="homeNext\.sub\.id"[\s\S]*?@click="startHomeNextSub"/);
    expect(homeNext).toContain('else if (startEventNext(homeNext.value.id)) return;');
    expect(source).toMatch(/if \(match\[2\] === "counter"\) startEventCounter\(event\);\s*else openEventSeasonScreen\(event\);/);
    // 対策は学習対局(レーティングにも竜王戦にも数えない)で、相手の棋風と得意戦法、本番と同じ手番。終局後は「本番へ」。
    const counter = source.split("function startEventCounter(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(counter).toMatch(/confirmDiscardSuspended[\s\S]*?matchKind\.value = "learning";[\s\S]*?selectedPlayerColor\.value = color;[\s\S]*?counterStyle\([\s\S]*?beginMatch\(\);/);
    expect(source).toMatch(/ryuoGame\.value \? ryuoOpponent\.value\?\.character \?\? null : \(lesson\.practice\.value \?\? ryuoCounterOpponent\.value\)\?\.character \?\? null/);
    expect(source).toMatch(/v-else-if="ryuoCounter && !tutorialMatch && !measureSession"[\s\S]*?data-counter-go @click="goToRyuoFromCounter"/);
    // 段階2(14章): 苦手な戦型の練習は、その戦法を指すCPUとの学習対局。練習で変えたCPUの設定は、離れたら戻す。
    expect(source).toMatch(/practice\.kind === "matchup"[\s\S]*?startMatchupPractice\(/);
    const matchup = source.split("function startMatchupPractice(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(matchup).toMatch(/settingsBeforePractice = captureMatchSettings\(\);[\s\S]*?matchKind\.value = "learning";[\s\S]*?cpuRookPreference\.value = rook;[\s\S]*?beginMatch\(\);/);
    expect(counter).toMatch(/settingsBeforePractice = captureMatchSettings\(\);/);
    expect(source).toMatch(/if \(settingsBeforePractice\) restoreMatchSettings\(settingsBeforePractice\);\s*settingsBeforePractice = null;/);
    // 段階3(15章): ふだんの対局の場面だけ、まだ見ていない遊びと「今日の1局」。図鑑や終盤戦を開いたら見たことを残す。
    expect(source).toMatch(/if \(plan\.kind === "normal"\) \{[\s\S]*?homeDiscovery\.value;[\s\S]*?id: "discover"[\s\S]*?todayPlan\(/);
    expect(source).toMatch(/watch\(dexOpen, \(open\) => \{ if \(open\) noteFeatureSeen\("opening-dex"\); \}\)/);
    expect(source).toMatch(/function startEndgameMatch\(\) \{\s*noteFeatureSeen\("endgame"\);/);
    expect(homeNext).toContain('homeNext.value.id === "discover" && homeDiscovery.value) openDiscovery(');
    // 竜王戦の統計の裏の解析から、対局の中身の要約も足す(二度読まない)。
    expect(source).toMatch(/useRyuoStatsAnalysis\(\{[\s\S]*?storage: browserStorage,[\s\S]*?onInsight:/);
    // 勝ったら次のLvへ(同じ相手ともう一局は小さく残す)。
    expect(source).toMatch(/v-else-if="!tutorialMatch && !measureSession && resultNextStep"[\s\S]*?data-next-step-go[\s\S]*?data-next-step-same/);
    expect(quick).toMatch(/throwFurigoma\(\)[\s\S]*?beginMatch\(\);[\s\S]*?showFurigoma/);
    // 振り駒の知らせは盤の操作を妨げない。
    expect(source).toMatch(/\.shogi-game__furigoma \{[^}]*pointer-events: none/s);
    // 振る音のあいだ揺らし、撒く音の位置で結果を見せる。押すか指すと飛ばす。音を消していれば振らない。
    const show = source.split("function showFurigoma(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(show).toMatch(/moveSounds\.play\("furigoma"\)[\s\S]*?setTimeout\(\(\) => landFurigoma\(\), FURIGOMA_LAND_AT\)/);
    expect(show).toMatch(/phase: shaking \? "shake" : "land"/);
    const land = source.split("function landFurigoma(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(land).toMatch(/if \(skipped\) \{\s*stopFurigomaShake\(\);\s*moveSounds\.play\("furigoma-land"\)/);
    expect(source).toMatch(/@click="landFurigoma\(\{ skipped: true \}\)"/);
    expect(source).toMatch(/watch\(moveCount, \(ply\) => \{\s*if \(ply > furigomaStartPly\) landFurigoma\(\{ skipped: true \}\)/);
  });

  it("lets a lost game be replayed from the position before the losing move", () => {
    expect(source).toMatch(/data-retry-from-losing[\s\S]*?@click="retryFromPly\(guidedRetryPly\)"/);
    const retry = source.split("function retryFromPly(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(retry).toContain("startPositionMatch(sfen, playerColor, RETRY_START_LABEL)");
    // 局面からの対局は平手の初期局面ではないので、レーティングの対象にならない。
    expect(source).toMatch(/&& matchInitialSfen\.value === STANDARD_SFEN[\s\S]{0,120}?&& isRatedLevel\(level\)/);
  });

  it("stops only what happens next for heavy moments, and the board can always cut the stop short", () => {
    // 止めるのはCPUの応手と結果画面の開始だけ。盤を触ると止めを打ち切る。
    expect(source).toMatch(/await waitForImpactHold\(\);\s*if \(generation !== matchGeneration\) return;\s*(?:\/\/[^\n]*\s*await matchClock\.settleCpuThink\(\);\s*if \(generation !== matchGeneration\) return;\s*)?if \(applyMove\(usi, "cpu"\)/);
    expect(source).toMatch(/class="shogi-game__board-shell"[\s\S]*?@pointerdown\.capture="onBoardShellPointerDown"/);
    // 解析のあいだは、はらって1手ずつ進むための始まりを覚えてから、止めを解く(docs/design/stable-board-layout-design.mdの8-3)。
    expect(source).toMatch(/function onBoardShellPointerDown\(event\?: PointerEvent\) \{\s*if \(event && reviewMode\.value && analysisOpen\.value\) \{[\s\S]{0,200}?\}\s*releaseImpactHold\(\);/);
    const finish = source.split("function finish(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(finish).toMatch(/finishImpact\([\s\S]*?setTimeout\(revealResult, finishing\.stopMs\)/);
    // 光りは升の色を変えず、揺れるのは光の枠だけにする。
    expect(source).toMatch(/\.shogi-game__board-impact \{[^}]*pointer-events: none/s);
    expect(source).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.shogi-game__board-shell--impact-5 \.shogi-game__board-impact \{\s*animation: shogi-board-impact-fade/);
    // 効果音は見出しのメニューで切り替えられる。
    expect(source).toMatch(/data-sound-toggle\s+@click="toggleSound"/);
  });

  it("records the collection at the end of a CPU game and shows what was gained", () => {
    // 対局中に一度でも組んだ形を控え、終局で記録する。保存はいつも読み直してから書く(盤の部品の解放済みを消さない)。
    expect(source).toMatch(/function observeFormations[\s\S]*?matchFormationNames\.add\(name\)/);
    const record = source.split("function recordCollection(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(record).toMatch(/if \(normalizedMode\.value !== "cpu"\) return;/);
    expect(record).toMatch(/const before = loadCollection\(browserStorage\(\)\);[\s\S]*?saveCollection\(browserStorage\(\), recorded\.state\)/);
    // Lvの壁は、レーティングが動いた対局で勝ったときだけ。
    expect(record).toMatch(/wonLevel: won && ratingChange\.value && level !== undefined \? level : null/);
    expect(source).toMatch(/finishStep\(\(\) => recordRatedGame\(matchResult\)\);\s*finishStep\(\(\) => recordCollection\(outcome === "win"\)\);/);
    const dialog = source.split('aria-labelledby="match-result-title"')[1]?.split('aria-labelledby="tournament-result-title"')[0] ?? "";
    expect(dialog).toContain("data-collection-result");
    // 強い相手を選ぶ見返りを、強さの選択肢に出す(レーティングの計算は変えない)。
    expect(source).toMatch(/初めて勝つと★/);
  });

  it("starts an endgame from a famous game without loading the game records up front", () => {
    // 代表局の棋譜は重いので、押したときに読み込む(最初に読むJSに入れない)。
    expect(source).not.toMatch(/^import [^;]*endgame-start\.mjs/m);
    expect(source).toMatch(/await import\("\.\.\/\.\.\/core\/match\/endgame-start\.mjs"\)/);
    expect(source).toMatch(/data-endgame-tile\s+@click="startEndgameMatch"/);
    const start = source.split("async function startEndgameNow(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(start).toMatch(/startPositionMatch\(start\.sfen, start\.playerColor, ENDGAME_START_LABEL\)/);
    // 「もう一局」は、別の名局の終盤を選ぶ。
    expect(source).toMatch(/learningStartLabel\.value === ENDGAME_START_LABEL[\s\S]{0,80}startEndgameNow\(\{ excludeSfen: matchInitialSfen\.value \}\)/);
  });

  it("brings back a struggled problem days later in the problem set", () => {
    const problemSet = readFileSync(new URL("../../screens/problems/ShogiProblemSet.vue", import.meta.url), "utf8");
    expect(problemSet).toMatch(/data-review-due[\s\S]*?openProblem\(reviewDueProblem\.id, \{ review: true \}\)/);
    // 解き終えたとき・答えを見たときに、復習の箱へ反映する。
    expect(problemSet).toMatch(/recordProblemSolved\([\s\S]*?recordReview\(problem, firstTry\)/);
    expect(problemSet).toMatch(/function openAnswer\(\)[\s\S]*?recordReview\(currentProblem\.value, false\)/);
  });

  it("lets the player cheer for a ryuo player and predict the group winner", () => {
    // 推しの棋士は名鑑で選び、大会の画面を開くたびに読み直して渡す。
    expect(source).toMatch(/watch\(tournamentOpen, \(open\) => \{[\s\S]*?loadOshi\(browserStorage\(\)\)/);
    expect(source).toMatch(/:oshi="ryuoOshi"/);
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/v-else-if="sheet === 'predict' && predictionOptions"[\s\S]*?data-prediction/);
    // 予想の的中は、計算(computed)の中ではなくwatchで一度だけ記録する。
    expect(tournament).toMatch(/watch\(predictionResult, countPredictionHit, \{ immediate: true \}\)/);
    expect(tournament).toMatch(/:oshi-id="oshi\?\.id \?\? ''"/);
    const book = readFileSync(new URL("../../screens/events/RyuoRosterBook.vue", import.meta.url), "utf8");
    expect(book).toMatch(/data-oshi-toggle[\s\S]*?@click="toggleOshi\(member\.id\)"/);
    // 名鑑は、顔の判子と肩書きの一覧から、くわしい情報を重ねて開く(個性の一言はくわしい情報に)。
    expect(book).toMatch(/selected\.catchphrase/);
    expect(book).toMatch(/data-book-member[\s\S]*?@click="openMember\(row\.id\)"/);
  });

  it("counts play days only for shogi actions and never pressures the player", () => {
    // 1局指し終えたら数える(すぐ投了した対局は数えない)。開いただけでは数えない。
    expect(source).toMatch(/if \(matchResult\.moveCount >= 2 && !researchMatch\.value\) savePlayStreak\(browserStorage\(\), recordPlay\(loadPlayStreak\(browserStorage\(\)\)\)\)/);
    expect(source).not.toMatch(/onMounted\([^)]*recordPlay/);
    const problemSet = readFileSync(new URL("../../screens/problems/ShogiProblemSet.vue", import.meta.url), "utf8");
    expect(problemSet).toMatch(/recordReview\(problem, firstTry\);[\s\S]{0,80}recordPlay\(loadPlayStreak\(storage\)\)/);
    const tutorial = readFileSync(new URL("../../screens/school/ShogiTutorial.vue", import.meta.url), "utf8");
    expect(tutorial).toMatch(/recordLessonCleared\([\s\S]{0,120}recordPlay\(loadPlayStreak\(storage\)\)/);
    // 「今日やらないと」と急かす言葉は使わない。
    expect(source + problemSet + tutorial).not.toMatch(/今日やらないと|記録が消え|途切れちゃう/);
  });

  it("connects tesuji, review positions, own games and the oshi's season result to the existing features", () => {
    // 手筋は、プレイヤーの手(検討中は除く)から見分け、終局でコレクションに渡す。
    expect(source).toMatch(/actor === "player" && !reviewMode\.value && normalizedMode\.value === "cpu"\) \{[\s\S]{0,120}?for \(const \{ id \} of detectWazaTesuji\(/);
    expect(source).toMatch(/tesuji: \[\.\.\.matchTesuji\],\s*tesujiNames: WAZA_TESUJI_NAMES,/);
    // 振り返りで見逃した短い詰みを、問題と復習の箱に入れる。
    expect(source).toMatch(/saveMissedMatesAsProblems\(guidedReviewScript\);/);
    // 終局まで指した平手の対局を残し、終盤戦の候補に加える。
    expect(source).toMatch(/saveRecentGames\(browserStorage\(\), addRecentGame\(/);
    expect(source).toMatch(/pickEndgameStart\(\[\.\.\.endgame\.endgameSources\(\), \.\.\.ownSources\]/);
    // 推しの棋士の組の順位は、名簿を進める前に控える(名簿を進めるのはapplyRyuoWorld。敗退した期は残りの対局を確定してから)。
    const world = source.split("function applyRyuoWorld(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(world.indexOf("oshiStandings")).toBeGreaterThan(-1);
    expect(world.indexOf("oshiStandings")).toBeLessThan(world.indexOf("applySeasonToRoster"));
    expect(source).toMatch(/const oshiLine = restOpen\(season\) \? "" : applyRyuoWorld\(season, career\.group\);/);
    expect(source).toMatch(/function settleRyuoSeason\(\) \{[\s\S]*?const settled = settleRest\(season\);\s*const oshiLine = applyRyuoWorld\(settled, ryuoCareer\.value\.group\);/);
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/props\.view\?\.result\?\.oshiLine/);
  });

  it("keeps the classroom lessons moving without hunting for buttons", () => {
    const tutorial = readFileSync(new URL("../../screens/school/ShogiTutorial.vue", import.meta.url), "utf8");
    // 説明は画面のどこを押しても進む。「次へ」のボタンは置かない。
    // 盤のマスはクリックを止めるので、キャプチャ段階で受け取り、盤を押しても進む。
    expect(tutorial).toMatch(/data-tutorial-stage @click\.capture="onStageTap"/);
    expect(tutorial).not.toMatch(/>\{\{ stepIndex >= currentLesson\.steps\.length - 1 \? "レッスン完了！" : "次へ" \}\}</);
    // 正解した押下で次まで飛ばないよう、正解の直後と続けての押下は無視する。
    expect(tutorial).toMatch(/now - lastTapAt < TUTORIAL_TAP_GUARD_MS \|\| now - solvedAt < 400/);
    // 選択問題も、正解すると解説を読む時間をとって自動で進む。まちがえた選択肢は押せなくする。
    expect(tutorial).toMatch(/choiceAdvanceDelay\(step\.explanation \?\? ""\)/);
    expect(tutorial).toMatch(/:disabled="stepSolved \|\| wrongChoices\.includes\(Number\(index\)\)"/);
    // 困ったら、ヒントはボタンを押さなくても、しばらくするとそっと出る。
    expect(tutorial).toMatch(/TUTORIAL_IDLE_HINT_MS/);
    expect(tutorial).not.toMatch(/@click="showHint"/);
    // スキップは見出しへ。タイトル画面の「つぎはこれ」からは、本棚を通さずにレッスンを始める。
    expect(tutorial).toMatch(/class="shogi-tutorial__header-skip"/);
    expect(source).toMatch(/homeNext\.value\.id === "tutorial"\) openTutorialLesson\(\)/);
    expect(source).toMatch(/:auto-start="tutorialAutoStart"/);
  });

  it("lays the classroom out as one map and chains short lessons within a chapter", () => {
    const tutorial = readFileSync(new URL("../../screens/school/ShogiTutorial.vue", import.meta.url), "utf8");
    // 本棚と巻の一覧のかわりに、1本の道の地図。マスを押せばすぐ始まる。
    // はじめて開いたときだけ、地図の前に「どのくらい知ってる？」の札を出す(設計17章)。
    expect(tutorial).toMatch(/v-if="view === 'map' && placementOpen"[\s\S]*?data-tutorial-placement/);
    expect(tutorial).toMatch(/v-if="view === 'map' && !placementOpen"[\s\S]*?data-tutorial-map/);
    expect(tutorial).not.toMatch(/view === 'shelf'|view === 'volume'/);
    expect(tutorial).toMatch(/@click="onNodeClick\(row\)"/);
    // 同じ章のあいだは、結果の画面を挟まずにクリアの知らせを出して続ける。章の最後だけ章クリアの画面。
    const finish = tutorial.split("function finishLesson()")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(finish).toMatch(/if \(maybeOfferReview\(lesson, stars\)\) return;\s*continueAfter\(lesson, stars\)/);
    // 腕だめしの飛び級は、★を記録したあと、復習のすすめより先に決める(設計20章)。
    expect(finish).toMatch(/recordLessonCleared\([\s\S]*?if \(lesson\.boss && finishSkipAhead\(lesson, stars\)\) return;\s*if \(maybeOfferReview/);
    // 先の腕だめしは鍵をかけず、押せば始まる(onNodeClickが止めるのは鍵のマスだけ)。
    expect(tutorial).toMatch(/if \(row\.state === "locked"\) \{/);
    expect(finish).not.toMatch(/showResult\(/);
    const after = tutorial.split("function continueAfter(")[1]?.split(/\r?\n\}\r?\n/)[0] ?? "";
    expect(after).toMatch(/nextLessonInChapter\([\s\S]*?showChapterClear\(lesson\.chapterId\)[\s\S]*?setTimeout\(continueChain, STAGE_CLEAR_MS\)/);
    expect(tutorial).toMatch(/data-stage-clear @click="continueChain"/);
    expect(tutorial).toMatch(/view === 'chapter' && clearedChapter/);
  });

  it('はじめての案内は出さず、棋力測定は強さ・難易度のシートの「棋力を測る」から測って来た場所へ戻る(docs/design/first-play-design.mdの13章)', () => {
    // はじめての案内(4つの札)はやめた。データを消して開いても、ホームからすぐ遊べる。
    expect(source).not.toMatch(/welcomeOpen|chooseWelcome|dismissWelcome|shouldShowWelcome/);
    // 対局準備の強さのシートと、4つの大会の難易度のシートの先頭に「棋力を測る」。
    expect(source).toContain(":action=\"pregamePicker === 'strength' ? MEASURE_PICKER_ACTION : null\"");
    expect(source).toContain("@action=\"pregamePicker = ''; openMeasureStart('pregame')\"");
    expect(source).toContain('@measure="openMeasureFromTournament"');
    const tournamentSource = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournamentSource).toContain(":action=\"entryPicker === 'difficulty' ? MEASURE_PICKER_ACTION : null\"");
    for (const [file, kind] of [["ShogiMeijin", "meijin"], ["ShogiShoreikai", "shoreikai"], ["ShogiKenshukai", "kenshukai"]]) {
      const child = readFileSync(new URL(`../../screens/events/${file}.vue`, import.meta.url), "utf8");
      expect(child, file).toContain(":action=\"picker === 'difficulty' ? MEASURE_PICKER_ACTION : null\"");
      expect(child, file).toContain("@action=\"picker = ''; emit('measure')\"");
      expect(tournamentSource, file).toContain(`@measure="emit('measure', '${kind}')"`);
    }
    // 大会から測ったら大会の画面を閉じて札を出し、やめても結果を閉じても、その大会の入口へ戻る。
    expect(source).toMatch(/function openMeasureFromTournament\([^)]*\) \{\s*tournamentOpen\.value = false;\s*openMeasureStart\(from\);/);
    expect(source).toMatch(/function returnToMeasureOrigin\([^)]*\) \{[\s\S]{0,200}?tournamentStartAt\.value = from as[^;]*;\s*tournamentFromGame\.value = false;\s*tournamentOpen\.value = true;/);
    // 対局準備から測ったら、見立てたLvを強さにして戻る。
    expect(source).toMatch(/if \(from === "pregame" && skillTestReport\.value\) searchNodes\.value = skillTestReportLevel\.value;/);
    // 棋力測定は、先に「どのくらい指せる？」の札で最初の相手を選ぶ(いきなり強い相手で始めない)。
    expect(source).toMatch(/v-if="measureStartFrom"[\s\S]{0,400}?data-measure-start[\s\S]*?v-for="choice in measureStartOptions"[\s\S]*?chooseMeasureStart\(choice\)/);
    // 札を選んだら、棋力テストを始める(札の幅はカルテにも残す)。対局で確かめるのは、テストの結果の札から(docs/design/skill-assessment-design.mdの4章)。
    expect(source).toMatch(/function chooseMeasureStart\([^)]*\) \{[\s\S]{0,300}?setProfileBand\(skillProfile\.value, \[choice\.band\[0\], choice\.band\[1\]\]\)[\s\S]{0,120}?openSkillTest\(choice\.band, from === "home" \? "" : from\);/);
    expect(source).toMatch(/function confirmSkillByGame\(\) \{[\s\S]{0,200}?startMeasureMatchNow\(\{ level \}\)/);
    // 続けて測るときは、案内の答えを引き継ぐ。対局準備へ戻ると捨てる。
    expect(source).toMatch(/measureWelcome\.value = options\.welcome \?\? \(options\.carry \? measureWelcome\.value : ""\);/);
    expect(source).toMatch(/measureSession\.value = false;\s*measureWelcome\.value = "";/);
    // テストの結果の札も、竜王戦に出るが主ボタンで、対局で確かめるより先に置く。
    const skillReport = source.split('data-skill-test-report')[1]?.split('</div>\n    </div>')[0] ?? "";
    expect(skillReport.indexOf("data-skill-report-tournament")).toBeGreaterThan(0);
    expect(skillReport.indexOf("data-skill-report-tournament")).toBeLessThan(skillReport.indexOf("data-skill-report-game"));
    expect(source).toMatch(/function enterTournamentFromSkillTest\(\) \{[\s\S]{0,120}?tournamentStartAt\.value = "ryuo";/);
    // 結果の札は、どこから測っても「竜王戦に出る（難易度N）」が主ボタンで、確かめの1局や細かい数字より先に置く。
    const report = source.split('data-measure-report')[1]?.split('</section>')[0] ?? "";
    expect(report).toMatch(/class="shogi-game__rematch shogi-game__rematch--primary"\s*data-measure-tournament\s*@click="enterTournamentFromMeasure"\s*>竜王戦に出る（難易度\{\{ ryuoDefaultDifficulty \}\}）/);
    expect(report.indexOf("data-measure-tournament")).toBeLessThan(report.indexOf("data-measure-confirm"));
    expect(report.indexOf("data-measure-tournament")).toBeLessThan(report.indexOf("shogi-game__result-details"));
    expect(report).not.toMatch(/measureWelcome/);
    expect(source).toMatch(/function enterTournamentFromMeasure\(\) \{[\s\S]{0,120}?tournamentStartAt\.value = "ryuo";/);
  });

  it('データリセットは種類を選んでから、選んだ種類だけ確認して消す(docs/design/data-reset-design.md)', () => {
    expect(source).toMatch(/v-if="exhibitResetOpen && !resetChoice && !resetTournamentList"[\s\S]{0,900}?v-for="group in RESET_GROUPS"[\s\S]{0,300}?@click="chooseDataReset\(group\.id\)"/);
    expect(source).toMatch(/v-if="exhibitResetOpen && resetChoiceGroup"[\s\S]{0,200}?role="alertdialog"/);
    // 確認の窓の最初のフォーカスは「戻る」。戻る操作は、確認の窓から種類の札へ、種類の札から閉じる。
    expect(source).toMatch(/function chooseDataReset\(id: string, confirmNow = false\) \{[\s\S]{0,400}?resetChoice\.value = id;[\s\S]{0,160}?resetConfirmCancel\.value\?\.focus\(\)/);
    // 大会の進み具合は、まず大会ごとの札(竜王戦・団体戦などと「大会すべて」)を出す(6章)。
    expect(source).toMatch(/if \(id === "tournament" && !confirmNow\) \{\s*resetTournamentList\.value = true;/);
    expect(source).toMatch(/v-for="part in TOURNAMENT_PARTS"[\s\S]{0,200}?@click="chooseDataReset\(part\.id\)"/);
    expect(source).toMatch(/function acceptExhibitReset\(\) \{\s*const id = resetChoice\.value \|\| "all";\s*resetData\(browserStorage\(\), id\);/);
  });

  it('ホームはスマホのブラウザで1画面に収める: 引き継ぎは記録の帯の行、データリセットは引き継ぎのシート、2つ目の入口は札の中(docs/design/home-roadmap-design.mdの5章)', () => {
    const home = source.slice(source.indexOf('<nav class="shogi-title__menu"'), source.indexOf("</nav>"));
    // 2つ目の入口は札(ボタン)の外の、同じ包みの中。札のボタンの中にボタンを入れない。
    expect(home).toMatch(/<div class="shogi-title__next-wrap" :class="\{ 'shogi-title__next-wrap--sub': homeNextHasSub \}">[\s\S]*?<\/button>\s*<!--[\s\S]*?-->\s*<button\s+v-if="homeNextHandicap"[\s\S]*?data-next-sub[\s\S]*?<\/button>\s*<\/div>/);
    // 引き継ぎのボタンと同期の一言は記録の帯の行の中。タイトルの下の行(shogi-title__tools)はなくした。
    const row = home.slice(home.indexOf('<div class="shogi-title__record-row">'), home.indexOf('<div class="shogi-title__groups">'));
    expect(row).toMatch(/data-save-transfer-open[\s\S]*?data-sync-status-text>\{\{ cloudSyncStatusText \}\}/);
    expect(row).toMatch(/data-sync-toast/);
    expect(source).not.toMatch(/shogi-title__tools/);
    // データリセットは引き継ぎのシートから開き、やめたらシートへ戻る。
    expect(source).toMatch(/:reset="exhibit"[\s\S]{0,80}?@reset="openResetFromTransfer"/);
    expect(source).toMatch(/function closeExhibitReset\(\) \{\s*exhibitResetOpen\.value = false;\s*if \(resetFromTransfer\) \{/);
    const sheet = readFileSync(new URL("../../screens/home/SaveTransferSheet.vue", import.meta.url), "utf8");
    expect(sheet).toMatch(/v-if="reset"[\s\S]{0,300}?data-exhibit-reset @click="emit\('reset'\)"/);
    // 同期の一言は押せない札(下のタイルを押せるまま)。
    expect(source).toMatch(/\.shogi-title__sync-toast \{[\s\S]*?pointer-events: none;/);
  });

  it('団体戦は大会の画面から入り、自分の局を指して記録し、終わったら団体戦の画面へ戻る(docs/design/team-battle-design.md)', () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/data-tournament="team" @click="chooseTeam"/);
    expect(tournament).toMatch(/<ShogiTeamBattle\s+v-else-if="screen === 'team'"/);
    expect(tournament).toMatch(/else if \(screen\.value === "team" && teamEl\.value\?\.goBack\(\)\) return;/);
    // 仲間の局の速報(決めておいた手数で)。
    const presence = readFileSync(new URL("../match/match-presence.mjs", import.meta.url), "utf8");
    expect(presence).toMatch(/if \(event === 'team'\) return teamNews\(season\);/);
  });

  it('棋士の1年はホームのあそぶ(師匠の1年の隣)から入り、自分の対局を指して記録し、終わったら棋士の1年の画面へ戻る(docs/design/pro-year-design.mdの39章)', () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).not.toMatch(/data-tournament="pro-year"/);
    expect(source).toMatch(/data-disciple-tile @click="openDisciple">[\s\S]{0,1200}?data-pro-year-tile @click="openTournamentAt\('pro-year'\)"/);
    // 相棒が立つホームと大会の選択では、棋士の道の駅から入る(docs/design/pro-road-design.md)。大会の選択から来たら、戻ると大会の選択へ。
    expect(source).toMatch(/if \(id === "disciple"\) openDisciple\(\);\s*else if \(id === "pro-year"\) openTournamentAt\("pro-year"\);/);
    expect(tournament).toMatch(/if \(screen\.value === "pro-year" && !proYearFromSelect\.value\) \{\s*emit\("close"\);/);
    expect(tournament).toMatch(/const proYearPick = ref\(props\.startAt === "pro-year" && !props\.fromGame\);/);
    expect(tournament).toMatch(/<ShogiProYear\s+v-if="screen === 'pro-year'"/);
    expect(tournament).toMatch(/else if \(screen\.value === "pro-year" && proYearEl\.value\?\.goBack\(\)\) return;/);
    // 千日手は指し直し。分身に任せた対局はレーティングに数えない(対局しないので記録の道を通らない)。
    expect(source).toMatch(/function autoProYearGame\(\) \{[\s\S]{0,600}?recordProGame\(state, "auto"\)/);
    // 分身に任せるは取り消せないので、はじめに「自分で指す」を選んでおく(UD:5-2)。
    const year = readFileSync(new URL("../../screens/pro-year/ShogiProYear.vue", import.meta.url), "utf8");
    expect(year).toMatch(/ref="autoCancel"[^>]*data-pro-auto-cancel/);
    expect(year).toMatch(/function openAuto\(\) \{\s*autoOpen\.value = true;\s*confirmShownAt = Date\.now\(\);\s*void nextTick\(\(\) => autoCancel\.value\?\.focus\(\)\);/);
    // 確認は押した段のその場で答え、出てすぐの2回押しは受けない(docs/design/pro-year-design.mdの16-3の4)。
    expect(year).toMatch(/function confirmAuto\(\) \{\s*if \(Date\.now\(\) - confirmShownAt < CONFIRM_GUARD_MS\) return;/);
    expect(year).not.toMatch(/data-pro-auto-sheet/);
  });

  it('棋士の暮らし: 研究の道具を買い、研究会の練習対局は公式戦と別に記録し、観戦記を書かない(docs/design/pro-year-design.mdの10章)', () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/@life="emit\('pro-year-life', \$event\)"/);
    expect(source).toMatch(/@pro-year-life="proYearLife"/);
    expect(source).toMatch(/function proYearLife\(action[\s\S]{0,400}?buyProYearGear\(state\)[\s\S]{0,300}?joinProYearStudy\(state, action\.date\)[\s\S]{0,500}?leaveProYearStudy\(state\)/);
    // 中断から戻しても、公式戦でない印は残る。
    expect(source).toMatch(/practice: savedRyuo\.practice === true,/);
    const year = readFileSync(new URL("../../screens/pro-year/ShogiProYear.vue", import.meta.url), "utf8");
    // 研究会の練習対局は分身に任せず、帰ってもよい(D:9-2)。研究会とまつりは、今週の行動で選ぶ(13-3の2)。
    expect(year).toMatch(/v-if="view\.pending\.kind === 'study'"[^>]*data-pro-leave-study/);
    // 週を過ごす・おまかせは、決める音を鳴らしてから同じイベントを送る(docs/design/sound-design.mdの3章)。
    expect(year).toMatch(/data-pro-auto-weeks @click="advanceWeek\('auto-weeks'\)"[\s\S]{0,300}?data-pro-advance @click="advanceWeek"/);
    expect(year).toMatch(/function advanceWeek\([\s\S]{0,200}?emit\("life", \{ kind: typeof kind === "string" \? kind : "week-advance" \}\)/);
    // 行動は札を1回押して入れる(16-3の2)。
    expect(year).toMatch(/emit\("life", \{ kind: "week-push", action: id \}\)/);
    expect(source).toMatch(/action\.kind === "week-push" && typeof action\.action === "string"\) \{[\s\S]{0,200}?pushProYearWeekAction\(state, action\.action\)/);
    expect(source).toMatch(/action\.kind === "week-advance"\) \{\s*setProYear\(advanceProYearWeek\(state\)\);/);
    // 閃きは調子と対策の当たりで増減する(13-3の3)。
    expect(source).toMatch(/proYearState\.value\?\.pending\?\.hintBonus/);
    expect(year).toMatch(/data-pro-buy-gear @click="emit\('life', \{ kind: 'buy-gear' \}\)"/);
    // 将棋まつり: まつりの画面は指導対局のあいだは閉じ、指導対局は対局画面で指してファンを記録する(10-2の6)。
    expect(year).toMatch(/<ProFestival\s+v-if="view\.festival && !view\.pending"/);
    expect(source).toMatch(/setProYear\(startProYearShidou\(state\)\);\s*if \(proYearState\.value\?\.pending\?\.kind === "shidou"\) startTournamentGame\("pro-year"\);/);
  });

  it('高校の団体戦は、対局中に仲間の盤をのぞける。棋譜は開いたときに作り始め、対局が終わったら止める(docs/design/team-battle-design.mdの14章)', () => {
    expect(source).toMatch(/v-if="teamPeekBoards\.length"[\s\S]{0,300}?data-team-peek-open\s+@click="teamPeekSeat = null; openTeamPeek\(\)"/);
    expect(source).toMatch(/const teamPeekBoards = computed\(\(\) => \(matchKind\.value === "tournament" && ryuoGame\.value\?\.event === "team" && !reviewMode\.value/);
    // 棋譜を作る処理は、開いたときに読み込む(最初に読むJSに入れない)。
    expect(source).toMatch(/const \{ useTeamPeek \} = await import\("\.\.\/\.\.\/composables\/match\/useTeamPeek"\);/);
    expect(source).toMatch(/const TeamPeekSheet = lazyScreen\(\(\) => import\("\.\/TeamPeekSheet\.vue"\)\);/);
    expect(source).toMatch(/teamPeek\?\.stop\(\);\s*teamPeekOpen\.value = false;/);
  });

  it('団体戦の仲間の局は、速報の札で知らせ、仲間のボタンに○●を出す。結果発表がまだなら終局の窓でチームの結果を言わない(docs/design/team-battle-design.mdの19章)', () => {
    // 速報は中継の1行ではなく、盤に重ねる札(盤の大きさを変えない)。押すとその席の盤を開く。
    expect(source).toMatch(/if \(ryuoGame\.value\?\.event === "team" && Number\.isFinite\(\(item as \{ seat\?: number \}\)\.seat\)\) \{\s*showTeamNews\(item\);\s*return;/);
    expect(source).toMatch(/\.shogi-game \.shogi-game__team-news \{\s*position: fixed;/);
    expect(source).toMatch(/data-team-news-open @click="openTeamPeekAt\(teamNewsCard\.seat\)"/);
    // ボタンは対局のはじめからあり、○●は中身だけが変わる。
    expect(source).toMatch(/>仲間<span v-if="teamPeekMarks" class="shogi-game__team-peek-marks"/);
  });

  it('ホームの主役の2枚の物語は、押すとストーリー選択を開く(docs/design/story-mode-design.md・docs/design/home-roadmap-design.mdの6章)', () => {
    expect(source).toMatch(/class="shogi-title__tile shogi-title__tile--pillar shogi-title__tile--story" data-story-tile @click="openStory\(\)"/);
    expect(source).toMatch(/const ShogiStory = lazyScreen\(\(\) => import\("\.\.\/story\/ShogiStory\.vue"\)\);/);
    // 団体戦で見た場面は、物語のサブの話として開く(物語の処理は押したときに読み込む)。
    expect(source).toMatch(/import\("\.\.\/\.\.\/core\/story\/story-mode\.mjs"\)/);
    expect(source).toMatch(/unlockStorySceneLater\(format === "school" \? "invite-school" : "invite-pro"\);/);
    expect(source).toMatch(/<p class="shogi-title__live" role="status">\{\{ loadNotice \}\}<\/p>/);
    expect(source).toMatch(/\.shogi-title__tiles--play \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
  });

  it('ホームのあそぶの行の師匠の1年は、押すと弟子を育てる画面を開く(docs/design/disciple-mode-design.mdの23章)', () => {
    expect(source).toMatch(/class="shogi-title__tile" data-disciple-tile @click="openDisciple"/);
    expect(source).toMatch(/const ShogiDisciple = lazyScreen\(\(\) => import\("\.\.\/disciple\/ShogiDisciple\.vue"\)\);/);
    // 研究で開いた棋譜を見ているあいだは、戻る操作は研究へ(docs/design/disciple-mode-design.mdの33-4)。
    expect(source).toMatch(/<ShogiDisciple v-if="discipleOpen" v-show="!researchOpen"[^>]*@research="openResearch\(\$event\)"/);
    expect(source).toMatch(/:not\(\.shogi-story\):not\(\.disciple\)/);
  });

  it('問題集は解く時間を測り、正解で止めて自己ベストを残す(docs/design/problem-set-timing-design.md)', () => {
    const problemSet = readFileSync(new URL("../../screens/problems/ShogiProblemSet.vue", import.meta.url), "utf8");
    expect(problemSet).toMatch(/const ms = answerSeen\.value \? null : clockElapsed\(\);[\s\S]{0,200}?recordProblemSolved\(progress\.value, problem\.id, \{ firstTry, ms \}\)/);
    // 答えを見たら測らない。画面を離れているあいだは止める。
    expect(problemSet).toMatch(/function openAnswer\(\) \{[\s\S]{0,200}?answerSeen\.value = true;\s*stopClock\(\);/);
    expect(problemSet).toMatch(/document\.addEventListener\("visibilitychange", onVisibility\)/);
    expect(problemSet).toMatch(/data-problem-clock/);
    expect(problemSet).toMatch(/data-solve-time/);
  });

  it('「つぎはこれ」の弱点の練習は教室の章・問題集の5問へ、大会への誘いは入口へ(docs/design/first-play-design.mdの6章)', () => {
    expect(source).toMatch(/tutorialLessons: homeTutorialProgress\.value\.lessons,/);
    expect(source).toMatch(/recordPractice\(loadPlayInsight\(browserStorage\(\)\), \{ kind: practice\.kind, games: ratingState\.value\.games, via: practice\.via \}\)/);
    expect(source).toMatch(/practice\.via === "tutorial" && practice\.chapterId\)[\s\S]{0,200}?tutorialStartChapter\.value = \{[\s\S]{0,120}?tutorialOpen\.value = true;/);
    expect(source).toMatch(/practice\.via === "problems" && practice\.drill\)[\s\S]{0,120}?problemSetDrill\.value = practice\.drill;[\s\S]{0,60}?problemSetOpen\.value = true;/);
    expect(source).toMatch(/:start-chapter="tutorialStartChapter"/);
    expect(source).toMatch(/:drill="problemSetDrill"/);
    // 誘いは強くなる道の段より先(中断した対局と、竜王戦の期の途中の次)。
    expect(source).toMatch(/const going = homeEventPlan\.value;[\s\S]{0,1200}?const invite = homeInvite\.value;[\s\S]{0,400}?const step = roadStepNext\(homeRoadmapState\.value\.current\)/);
    expect(source).toMatch(/homeNext\.value\.id === "ryuo-entry"\) openTournamentAt\("ryuo"\)/);
    expect(source).toMatch(/homeNext\.value\.id === "meijin-entry"\) openTournamentAt\("meijin"\)/);
  });
  it("対局中も見出しの「図鑑」から図鑑を開き、閉じると対局へ戻る(docs/design/match-dex-design.md)", () => {
    // メニューにしまわず、いつも見出しに出す。
    expect(source).toMatch(/<template v-if="!menuCollapsed && !reviewMode">[\s\S]*?<\/template>[\s\S]{0,700}?class="shogi-game__command shogi-game__dex-open"[\s\S]{0,120}?data-match-dex\s*@click="openDexShelf"/);
    expect(source).toMatch(/v-for="shelf in DEX_SHELF"[\s\S]{0,200}?@click="openDexFromShelf\(shelf\.kind\)"/);
    expect(source).toMatch(/function openDexFromShelf\(kind: DexKind\) \{\s*dexShelfOpen\.value = false;\s*dexFromMatch\.value = true;/);
    // 対局のエンジンを借りない。占いから新しい対局を始めない。戻る先は対局。
    expect(source).toMatch(/:analysis-engine="dexFromMatch \? null : dexAnalysisEngine"/);
    expect(source).toMatch(/:can-play="!dexFromMatch"/);
    expect(source).toMatch(/const dexBackLabel = computed\(\(\) => "戻る"\);/);
    // 対局は残したまま隠す。
    expect(source).toMatch(/'shogi-game--dex-over-match': dexOverMatch/);
    expect(source).toMatch(/\.shogi-game--dex-over-match > :not\(\.shogi-dex\)(?::not\(\.opening-maker\))? \{\s*visibility: hidden;/);
  });
  it("ホームのしらべるは5つの図鑑と研究の6枚で、図鑑のタイルは棚を挟まずにその図鑑を開く(docs/design/home-roadmap-design.mdの7章)", () => {
    expect(source).not.toMatch(/shogi-title__tile--small/);
    expect(source).toMatch(/<div class="shogi-title__tiles shogi-title__tiles--dex">\s*<button\s*v-for="shelf in DEX_SHELF"[\s\S]{0,200}?:data-dex-tile="shelf\.kind"\s*@click="openDexFromHome\(shelf\.kind\)"/);
    expect(source).toMatch(/data-research-tile @click="openResearch\(\)"/);
    expect(source).toMatch(/function openDexFromHome\(kind: DexKind\) \{\s*dexFromMatch\.value = false;\s*openDex\(kind\);/);
    expect(source).not.toMatch(/openHomeDexShelf|dexShelfFrom/);
    expect(source).toMatch(/\.shogi-title__tiles--dex \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/);
  });
  it("広い横向きの画面では、ホームから開いたノートを左のタブの列の右に置き、列を残す(docs/design/home-roadmap-design.mdの7章)", () => {
    expect(source).toMatch(/:class="\{ 'shogi-note--beside-rail': noteBesideRail, 'shogi-note--above-bar': noteAboveBar \}"/);
    expect(source).toMatch(/const noteBesideRail = computed\(\(\) => homeOpen\.value && yakobiNoteOpen\.value && !noteFromTournament\.value && homeRailWidth\.value > 0\);/);
    expect(source).toMatch(/homeRailWidth\.value = !bar && window\.innerWidth >= NOTE_RAIL_MIN_WIDTH \? Math\.round\(rect\.width\) : 0;/);
    expect(source).toMatch(/if \(noteBesideRail\.value \|\| noteAboveBar\.value\) closeYakobiNote\(\);\s*homeTab\.value = id;/);
    expect(source).toMatch(/\.shogi-game \.shogi-dex\.shogi-note--beside-rail \{\s*left: var\(--note-rail, 0px\);/);
  });
  it("縦向きでホームから開いたノートは下のタブの帯を残し、ホームのタブが見えるときは戻るを出さない(docs/design/home-roadmap-design.mdの8章)", () => {
    expect(source).toMatch(/homeBarHeight\.value = bar && rect\.height > 0 \? Math\.round\(rect\.height\) : 0;/);
    expect(source).toMatch(/const noteShowsBack = computed\(\(\) => !noteBesideRail\.value && !noteAboveBar\.value\);/);
    expect(source).toMatch(/:show-back="noteShowsBack"/);
    expect(source).toMatch(/\.shogi-game \.shogi-dex\.shogi-note--above-bar \{\s*bottom: var\(--note-bar, 0px\);/);
  });
  it("まなぶ・しらべるの札は進み具合を出し、数える処理は遅れて読む(docs/design/home-roadmap-design.mdの8章)", () => {
    expect(source).not.toMatch(/^import .*home-tab-stats/m);
    expect(source).toMatch(/await import\("\.\.\/\.\.\/core\/home\/home-tab-stats\.mjs"\)/);
    expect(source).toMatch(/data-learn-card="tutorial"[\s\S]*?learnCardView\.tutorial\.line/);
    expect(source).toMatch(/\{\{ dexCardLines\[shelf\.kind\] \}\}/);
    expect(source).toMatch(/\.shogi-title__group--learn,\s*\.shogi-title__group--dex \{\s*align-self: stretch;/);
  });
  it("まなぶは将棋教室・問題集・脳トレの3枚。脳トレは遅れて読み込み、戻る操作で閉じる", () => {
    expect(source).toMatch(/class="shogi-title__tiles shogi-title__tiles--learn"[\s\S]*?将棋教室[\s\S]*?問題集[\s\S]*?data-brain-tile @click="openBrainTraining"/);
    expect(source).toMatch(/const ShogiBrainTraining = lazyScreen\(loadBrainTraining\);/);
  });
  it("やこび姫の作戦の助言は、危険の知らせのあと・ほかの助言の前に、確かめの読みを通してから出す(docs/design/coach-plan-advice-design.md)", () => {
    // 王手・詰まされる知らせ → 終盤の方針(N3) → 詰めろ・評価の崖 → 相手の狙い → 作戦の提案 → ほかの知らせ。
    expect(source).toMatch(/\?\? \(winningMate \? null : urgentFirst \?\? policyLine \?\? urgentAdvice \?\? threatLine \?\? planLine \?\? riskAdvice \?\? proverbLine \?\? storyLine\);/);
    expect(source).toMatch(/URGENT_RISK_ADVICE = \/\^\(forced-mate-loss\|king-in-check\|mate-risk\|candidate-evaluation-cliff\)\//);
    // 浅い読みの候補から提案を作り、2手に絞った読みで確かめる。
    expect(source).toMatch(/const proposal = planAdvice\(\{[\s\S]{0,1200}?searchMoves: \[proposal\.swingMove, proposal\.otherMove\][\s\S]{0,400}?confirmPlanAdvice\(proposal,/);
    // 「にする」は作戦カードに入れ、まだ使えない段でも使えるようにする。
    expect(source).toMatch(/function acceptCoachPlanOffer\(\) \{[\s\S]{0,200}?recordCoachPlan\(browserStorage\(\), offer\.planId\)[\s\S]{0,200}?applyPlan\(entry\.plan\.id/);
    expect(source).toMatch(/extraIds: \[\.\.\.fortunePlanIds\.value, \.\.\.coachPlanIds\.value\]/);
    expect(source).toMatch(/v-if="coachPlanOffer"[\s\S]{0,200}?data-plan-offer[\s\S]{0,600}?data-plan-offer-basis/);
  });
  it("助言の強化・段階1をつなぐ(docs/design/coach-advice-expansion-design.md)", () => {
    // N1: 最善手の種類を、助言の読みと考えているあいだの一言で言う。教える助言は間隔をあける。
    expect(source).toMatch(/bestMoveInsight: bestMove \? meaningAdvice\(moveMeaning\(currentSfen\.value, bestMove\)\) : null,\s*insightAllowed: analyzedHistoryLength - lastInsightPly >= INSIGHT_INTERVAL_PLIES,/);
    expect(source).toMatch(/insight: meaningAdvice\(moveMeaning\(currentSfen\.value, best\.move\)\),/);
    // N4: 悪手の理由のあとで、見逃しを優先する。
    expect(source).toMatch(/moveFeedback = missedChanceAdvice\(\{[\s\S]*?beforePv: judged\.beforePv,\s*\}\) \?\? moveFeedback;/);
    // N5: 相手のミスは、CPUの手を指したあと、形勢の一言より先に言う。
    expect(source).toMatch(/const slipAdvice = cpuSlip[\s\S]*?showCoachAdvice\(slipAdvice\);\s*\}\s*const scoreAdviceShown = updateCoachAdvice\(selectedCpuScore\);/);
    // N8: 対局の始めの弱点の一言と、終局の画面の一言。
    expect(source).toMatch(/schedulePlayerIdleAdvice\(\);\s*announceWeakness\(\);\s*persistMatchState\(\);/);
    expect(source).toMatch(/finishInsightLine = finishInsightFor\(matchResult\);\s*result\.value = matchResult;/);
    // N10: ほめ言葉は、手筋の次に見る。
    expect(source).toMatch(/defendedMateThreat,\s*insight,/);
  });

  it("悪手には相手の応手から理由を添え、相手の狙いは詰めろの確かめの最善手から言う(docs/design/coach-plan-advice-design.mdの9章)", () => {
    // 悪手判定の着手後の読み筋(相手のいちばんの応手)を、悪手の台詞に添える。
    expect(source).toMatch(/return \{ before, after, afterPv: afterSearch\.pv, beforePv \};/);
    expect(source).toMatch(/moveFeedback = withMistakeReason\(getMoveFeedback\(\{[\s\S]{0,300}?\}\), mistakeReason\(\{[\s\S]{0,300}?pv: judged\.afterPv,/);
    // 相手の狙いは、新しい探索を足さず、詰めろの確かめ(手番を入れ替えた局面)の最善手を使う。
    expect(source).toMatch(/best: best\?\.move \? \{ move: best\.move, score: best\.score as EngineEvaluation \| undefined, pv: best\.pv/);
    expect(source).toMatch(/threatAdvice\(\{\s*threatSfen,\s*threatMove: mateThreatResult\.best\.move,/);
  });
  it("大会の1局の始めに、相手の棋風と特殊能力から戦い方を一言いう(大一番は開幕の一言を優先)", () => {
    expect(source).toMatch(/const opponentLine = discipleMatchAdvice\(opponent\) \?\? opponentMemory\.opening\(opponentStyleAdvice\(opponent\.character, opponent\.name\)\);[\s\S]{0,500}?if \(stage\?\.coachLine && coachLevel\.value !== "off"\) guideText\.value = stage\.coachLine;[\s\S]{0,500}?else if \(opponentLine && coachLevel\.value !== "off"\) showCoachAdvice\(opponentLine\);/);
    // 研究の一言は局面を付けずに出す(相手の初手のすぐあとに、形勢の一言で消えない)。
    expect(source).toMatch(/opponentLine\.key\.startsWith\("strategy-research"\)\) coachAdviceScheduler\.present\(opponentLine\);/);
  });
  it("前に当たった相手の研究は、始める前に用意し、相手の手番に当たり外れを見て、期を記録する前に形を残す(docs/design/opponent-memory-design.md)", () => {
    expect(source).toMatch(/opponentMemory\.begin\(\);[\s\S]{0,300}?restart\(\);/);
    expect(source).toMatch(/opponentMemory\.observe\(\);\s*const cpuCharacter = opponentMemory\.tune\(/);
    expect(source).toMatch(/opponentMemory\.noteFinish\(outcome === "win"\)\);[\s\S]*?recordTournamentOutcome\(matchResult\);/);
    expect(source).toMatch(/opponentMemory\.trim\(moveHistory\.length\);/);
    expect(source).toMatch(/study: opponentMemory\.snapshot\(\)/);
    expect(source).toMatch(/opponentMemory\.restore\(tally\.study, plies\);/);
    // 研究は1局に1回だけ決める。観戦の期(分身の対局)には付けない。
    expect(source).toMatch(/if \(!pending \|\| now\.spectator \|\| pending\.research !== undefined\) return;/);
    // 世界を最初に戻したら、名簿のIDが別の人になるので忘れる。
    expect(source).toMatch(/function resetTournamentWorld\(\)[\s\S]*?opponentMemory\.forget\(\);/);
  });
  it("形勢の一言には駒の損得を、好手のほめ言葉には指した手の手筋を渡す", () => {
    expect(source).toMatch(/advisedTopics: advisedCoachTopics,\s*materialBalance: playerMaterialBalance\(\),/);
    expect(source).toMatch(/tesuji: detectTesuji\(\{ sfenBefore: sfenBeforeMove, usi \}\),/);
    // コツの札を出した手だけは空にする(docs/design/nyumon-mode-design.mdの22-1)。ほかの手は、指した手の手筋を渡す。
    expect(source).toMatch(/tesuji: flair && flair\.historyLength === tipCalloutHistoryLength \? \[\] : flair\?\.tesuji \?\? \[\],/);
  });
  it("大会の1局で、相手の顔・一言・特殊能力の札・速報を、決まった高さの中継の1行に出す(docs/design/tournament-match-presence-design.md)", () => {
    expect(source).toMatch(/v-if="opponentFace"[\s\S]{0,500}?data-opponent-face/);
    expect(source).toMatch(/class="shogi-game__presence-line"[\s\S]{0,300}?data-presence-line/);
    // 始めのあいさつと速報の準備、CPUの手の特殊能力、手番ごとの速報、評価値での表情。
    expect(source).toMatch(/restart\(\);\s*(?:\/\/[^\n]*\s*matchClock\.start\([^\n]*\);\s*)?startPresence\(\);/);
    expect(source).toMatch(/ryuoCpuMoves = \[[\s\S]{0,120}?cpuMoveRecord\];\s*notePresenceCpuMove\(cpuMoveRecord\);/);
    expect(source).toMatch(/schedulePlayerIdleAdvice\(\);\s*tickPresenceNews\(\);/);
    // 詳しい助言では、助言の読みの評価値だけを使う(浅いCPUの評価値でバーが跳ねないように)。
    expect(source).toMatch(/if \(coachLevel\.value === "encourage"\) notePresenceScore\(score\);/);
    expect(source).toMatch(/if \(coachLevel\.value !== "off" && !reviewMode\.value\) notePresenceScore\(score\);/);
    // 盤の大きさを変えないよう、中継の1行は高さを決めておく。
    expect(source).toMatch(/\.shogi-game__presence-line \{\s*display: block;\s*min-height: 1\.4em;/);
  });
  it("ホームは下のタブ(広い画面は左の列)で、ホーム・まなぶ・しらべるを切り替え、ノートはやこびノートを開く(docs/design/home-roadmap-design.mdの6章)", () => {
    expect(source).toMatch(/const HOME_TABS(?:: [^=]+)? = \[\s*\{ id: "home", label: "ホーム" \},\s*\{ id: "learn", label: "まなぶ" \},\s*\{ id: "dex", label: "しらべる" \},\s*\{ id: "note", label: "ノート" \},/);
    expect(source).toMatch(/if \(id === "note"\) \{\s*if \(!yakobiNoteOpen\.value\) openYakobiNote\(\);\s*return;\s*\}/);
    // タブの中身は同じ場所に重ね、見えないタブは隠す(タブを替えてもタイトルが動かない)。
    expect(source).toMatch(/\.shogi-title__panel \{ grid-area: 1 \/ 1;/);
    expect(source).toMatch(/:inert="homeTab !== 'learn'"/);
    // 主役の2枚と、あそぶの3つ。
    expect(source).toMatch(/shogi-title__tiles--pillars[\s\S]*?data-home-pillar="tournament"[\s\S]*?data-story-tile[\s\S]*?shogi-title__tiles--play/);
  });
  it('近くの遊びだけを見せる形でも、全部の一覧へ1回で行け、印はつぎはこれと同じ行き先だけに付く', () => {
    expect(source).toMatch(/<template v-if="nearPlay\.play\.value">[\s\S]*?@all="nearPlay\.setAll\(true\)"[\s\S]*?<template v-else>/);
    expect(source).toMatch(/data-play-less @click="nearPlay\.setAll\(false\)"/);
    expect(source).toMatch(/:near="nearPlay\.select\.value"[\s\S]{0,120}?@view-all="nearPlay\.setAll"/);
    expect(source).toMatch(/target: \(\) => homeNextTarget\.value/);
    // 起動のとき、後ろで用意される値を先に読まない(最初の記録は、画面ができてから取る)。
    expect(source).toMatch(/onMounted\(\(\) => save\(\{ all: false, seen: view\.value\.near \}\)\)/);
  });

  it("縦向きと横向きのホームは相棒が立つ形で、5つのタブの中央がホーム、大会の選択はあそぶのタブにある(docs/design/home-roadmap-design.mdの9章)", () => {
    expect(source).toMatch(/const HOME_STAGE_TABS(?:: [^=]+)? = \[\s*\{ id: "play", label: "あそぶ" \},\s*\{ id: "learn", label: "まなぶ" \},\s*\{ id: "home", label: "ホーム" \},/);
    expect(source).toMatch(/const homeStage = computed\(\(\) => props\.showHome && \(homeShape\.value === "tall" \|\| \(homeWide\.value && !homeClassic\.value\)\)\)/);
    // 今までの形(9-20)は、メニュー・コレクション・ノートの設定のどこからでも切り替えられる。
    // メニューは、相棒が立たない横向きのホームにもある(左の列。9-23)。ここで消すと、新しい形に戻せなくなる。
    expect(source).toMatch(/<button v-if="!homeStage"[^>]*data-home-menu-open @click="openRailMenu"/);
    expect(source).toMatch(/<div v-if="homeMenuOpen" class="shogi-stage__veil"/);
    expect(source).toMatch(/<button v-if="homeShape"[^>]*data-home-layout-toggle/);
    expect(source).toMatch(/data-home-layout-toggle @click="setHomeLayout\(otherHomeLayout\(homeSkin\.layout\)\.id\)"/);
    expect(source).toMatch(/@home-layout="setHomeLayout"/);
    expect(source).toMatch(/:is="homeClassic \? HomeClassic : HomeLobby"/);
    // スマホの横(背の低い横向き)も相棒が立つ形(9-22の1)。もっと小さい横向きだけが、前からのタイトル画面のまま。
    expect(source).toContain('HOME_WIDE_QUERY = "(orientation: landscape) and (min-width: 640px) and (min-height: 320px)"');
    expect(source).toContain('HOME_ROOMY_QUERY = "(min-width: 960px) and (min-height: 560px)"');
    // 画面を回したときに一瞬「どの形でもない」と見て、開いているタブを閉じない(3つの条件を、どの知らせでも全部見直す)。
    expect(source).toMatch(/for \(const media of \[tall, wide, roomy\]\) media\?\.addEventListener\?\.\("change", sync\)/);
    expect(source).toMatch(/v-if="homeStage"[\s\S]*?data-home-group="play-tab"/);
    // 大会の画面の選択は、縦向きではあそぶのタブへ戻す。
    expect(source).toMatch(/:home-select="homeStage[^"]*"[\s\S]{0,320}?@to-select="onTournamentToSelect"/);
    // 棋士の道の地図は、駅を閉じると地図へ戻り、戻る操作で閉じる(docs/design/pro-road-design.mdの4章)。
    expect(source).toMatch(/:home-select="homeStage \|\| proRoadOpen"/);
  });
  it("相棒が立つホームは、11の入口をどれも本物の行き先につなぐ(docs/design/home-roadmap-design.mdの9-19・docs/design/pro-road-design.md)", () => {
    const lobby = readFileSync(new URL("../../screens/home/HomeLobby.vue", import.meta.url), "utf8");
    const ids = ["tournament", "road", "story", "match", "tutorial", "problems", "endgame", "brain", "dex", "research", "note"];
    for (const id of ids) {
      expect(lobby).toContain(`{ id: "${id}", label:`);
      expect(source).toContain(`if (id === "${id}")`);
    }
    // きせかえの色と背景は遊ぶと開く。ホームに戻ったときに条件を見る。
    expect(source).toMatch(/announceHomeUnlocks\(homeSkin\.value, homeFacts\.value\)/);
  });
  it("ホームのあそぶのタイルは、どの大きさでもアイコンの下に名前を置き、名前の大きさをタイルの幅から決める(docs/design/home-roadmap-design.mdの5-7)", () => {
    expect(source).toMatch(/\.shogi-game \.shogi-title__tiles--play \.shogi-title__tile \{\s*container-type: inline-size;\s*grid-template-columns: minmax\(0, 1fr\);\s*grid-template-areas: "icon" "label" "desc";/);
    expect(source).toMatch(/\.shogi-game \.shogi-title__tiles--play \.shogi-title__label \{\s*max-width: 100%;\s*font-size: min\(1\.1em, \d+cqi\);/);
    expect(source).toMatch(/\.shogi-game \.shogi-title__tiles--play \.shogi-title__tile-badge \{[^}]*white-space: nowrap;/);
  });
  it("羽音との1局では、開幕の札だけ立ち絵を出し、ほかはドット絵のまま(docs/design/hanane-rival-design.mdの12章)", () => {
    expect(source).toMatch(/sprite: opponent\.story === HANANE \? `\$\{props\.assetBaseUrl\}\/characters\/\$\{HANANE_SPRITE\.file\}/);
    expect(source).toMatch(/<img v-if="opponentFace\.sprite" :src="opponentFace\.sprite"/);
    expect(source).toMatch(/v-if="rivalName" class="shogi-game__stage-card-rival" data-stage-card-rival>\s*<HananePortrait crop="bust"/);
    // 育てた弟子・羽音の弟子との1局も、開幕の札を出す(docs/design/disciple-mode-design.mdの32章)。
    expect(source).toMatch(/if \(stage && \(stage\.weight !== "plain" \|\| opponent\.story === HANANE(?: \|\| opponent\.\w+)*\)\) showStageCard\("opening"\);/);
    expect(source.match(/<HananePortrait/g)).toHaveLength(1);
  });
  it("大会の1局で、中継の勝率バーと控室の一言を出す(助言なし・中継を切ったときは出さない)", () => {
    expect(source).toMatch(/const broadcastShown = computed\(\(\) => Boolean\(tournamentOpponent\.value\) && !pairGame\.value && coachLevel\.value !== "off" && broadcastEnabled\.value\);/);
    expect(source).toMatch(/v-if="broadcastShown"[\s\S]{0,400}?data-broadcast/);
    expect(source).toMatch(/data-broadcast-toggle\s*@click="toggleBroadcast"/);
    expect(source).toMatch(/const BROADCAST_KEY = "yacobihime:shogi-match:broadcast:v1";/);
    expect(source).toMatch(/function noteRoomComment\(\) \{\s*if \(!broadcastShown\.value\) return;/);
    expect(source).toMatch(/notePresenceScore\(score\);\s*if \(riskOnly && !winningMate\) \{/);
    expect(source).toMatch(/\.shogi-game__broadcast \{[^}]*min-height: 1\.4em;/);
  });
  it("リロードや中断のあとも、相棒が残り、組んだ囲い・手筋・神の一手・コツを続きから数える", () => {
    expect(source).toMatch(/resetTipMoments\(\);\s*restoreMatchTally\(snapshot\.tally, moves\.length\);\s*return true;/);
    expect(source).toMatch(/function restoreMatchTally\([^)]*\) \{\s*preparePartner\(\);/);
    expect(source).toMatch(/tally: tallySnapshot\(\{ formations: matchFormationNames, tesuji: matchTesuji, godMoves: matchGodMoves/);
  });

  it("名場面の札は、ほめたときに手数を控え、大会の記録のあと・測定の印を消す前に残す(docs/design/highlight-card-design.md)", () => {
    expect(source).toMatch(/climax\.after\(historyLength, afterScore, turning\.advice\?\.key === "praise-reversal"\);\s*if \(coachLevel\.value === "off"\) return null;/);
    expect(source).toMatch(/matchGodMoves \+= 1;\s*highlights\.note\("god", playerMoveHistoryLength, moveFlair\);/);
    expect(source).toMatch(/recordTournamentOutcome\(matchResult\);[\s\S]*?recordHighlights\(matchResult, outcome === "win"\);\s*const measuring = [^;]*;\s*measureMode\.value = false;/);
    // 待った・始め直し・中断とリロードで、控えがずれない。
    expect(source).toMatch(/pairMatch\.trim\(moveHistory\.length\);\s*highlights\.trim\(moveHistory\.length\);/);
    expect(source).toMatch(/matchGodMoves = 0;\s*highlights\.reset\(\);/);
    expect(source).toMatch(/highlights: highlights\.snapshot\(\),/);
    expect(source).toMatch(/highlights\.restore\(snapshot\.highlights, moves\.length\);/);
    // 測る・習う・調べる対局と、同じ局面を何度でも指せる対局(敗着の前・終盤戦・札から)は残さない。
    // 今週のお祭りの「終盤戦の週」は大会の1局なので、札の名前が同じでも残し、礼もできる。
    expect(source).toMatch(/practiceStart = \(\) => matchKind\.value !== "tournament" && \[RETRY_START_LABEL, ENDGAME_START_LABEL, HIGHLIGHT_START_LABEL, LESSON_START_LABEL\]\.includes\(learningStartLabel\.value\)/);
    expect(source).toMatch(/!researchMatch\.value && !tutorialMatch\.value && !measureMode\.value && !practiceStart\(\)/);
    expect(source).toMatch(/useGreeting\(\{\s*enabled: [\s\S]{0,260}?&& !practiceStart\(\),/);
    // 結果の窓は、どちらの窓でも1行。名前が付いた対局では、名前の行にまとめる。
    expect(source.match(/data-result-highlight/g)).toHaveLength(2);
    expect(source.match(/v-if="highlights\.saved\.value\.length && !climax\.name\.value"/g)).toHaveLength(2);
  });
  it("対局中の神の一手と羽生マジックは、悪手判定の読みを使い、CPUの探索の前に終える(docs/design/magic-move-design.mdの11章)", () => {
    expect(source).toMatch(/void rareMoves\.read\(historyLength, moveJudgeBefore\.score\);/);
    expect(source).toMatch(/judged = await judgePlayerMove\([\s\S]{0,700}?rareFind = await rareMoves\.judge\(playerMoveHistoryLength/);
    // 神の一手を、評価値が下がっただけで悪手と言わない。閃きで指した手は神の一手にしない。
    expect(source).toMatch(/if \(judged && scored && !rareFind\?\.god\) \{/);
    expect(source).toMatch(/decided: moveFlair\.fromHint \|\| moveFlair\.trivial/);
    // 明かすところ。札に残し、読み切り中は光と音を控え、保存する。
    expect(source).toMatch(/reveal\(magic\) \{[\s\S]*?highlights\.note\("magic", magic\.ply, null, magic\.revealPly\);[\s\S]*?if \(!readOut\.quiet\.value\) \{[\s\S]*?climax\.showMagic\(label\);\s*showCoachAdvice\(magicReveal\([\s\S]*?persistMatchState\(\);/);
    // 待った・始め直し・中断とリロードで、控えがずれない。
    expect(source).toMatch(/rareMoves\.trim\(moveHistory\.length\);/);
    expect(source).toMatch(/climax\.reset\(\);\s*rareMoves\.reset\(\);/);
    expect(source).toMatch(/rare: rareMoves\.snapshot\(\) \}\)/);
    expect(source).toMatch(/rareMoves\.restore\(tally\.rare, plies\);/);
  });
  it("気づきにくい好手は、好手と決まった手だけで予測し、ほめたときだけ数える(docs/design/magic-move-design.mdの12章)", () => {
    expect(source).toMatch(/judgedQuality\?\.kind === "good" \? foundQuality\(judgedQuality, await rareMoves\.peerChance\(historyLength\)\) : judgedQuality;/);
    expect(source).toMatch(/peerRating: \(\) => peerPolicyRating\(ratingState\.value, cpuStrengthLevel\(\)\)/);
    expect(source).toMatch(/if \(moveFeedback\.key === "praise-find-move"\) rareMoves\.noteFound\(playerMoveHistoryLength\);/);
    // 読みの最善手を指したのに、評価値の揺れでほめるのをやめない。
    expect(source).toMatch(/playedBest: Boolean\(flair && judgedBest && flair\.usi === judgedBest\)/);
    expect(source).toMatch(/judgedBest: judged\?\.beforePv\[0\]/);
    // 同じ棋力の人の予測も、CPUの応手を待たせる上限(LATE_MS)を通る。
    expect(source).toMatch(/await inTime\(chanceOf\(ply, input\.peerRating\(\)\)\)/);
  });
  it("1局を画像にする窓は、押したときだけ読み込み、結果の窓の名前の行から開く(docs/design/highlight-card-design.mdの8章)", () => {
    expect(source).toContain('const ShareCardSheet = lazyScreen(() => import("../parts/ShareCardSheet.vue"));');
    expect(source.match(/<GameNameLine [^>]*@share="openShareCard" \/>/g)).toHaveLength(2);
    expect(source).toMatch(/shareFromMatch\(\{\s*game: highlightGame\(\{ \.\.\.finishedGame\(\)/);
  });

  it("1局の名前は、読み切りの記録のあとに1回だけ決め、観戦記・名場面の札・結果の窓が同じ名前を使う(docs/design/game-climax-design.md)", () => {
    expect(source).toMatch(/noteReversal: \(ply\) => highlights\.note\("reversal", ply\)/);
    expect(source.match(/climax\.finish\(\{/g)).toHaveLength(1);
    expect(source).toMatch(/readOut\.finish\(\{[\s\S]*?climax\.finish\(\{[\s\S]*?writeTournamentKansenki\(outcome === "win"[\s\S]*?recordHighlights\(matchResult/);
    expect(source).toMatch(/rates: climax\.rates\(\), reversal: climax\.reversal\(\), name: climax\.name\.value,/);
    expect(source).toMatch(/highlights\.finish\(\{\s*\.\.\.finishedGame\(\), own: ownMatch\(\), siege: climax\.siege\(\)/);
    expect(source).toMatch(/function finishedGame\(\) \{[\s\S]{0,120}?name: climax\.name\.value\?\.id \?\? ""/);
    expect(source.match(/<GameNameLine /g)).toHaveLength(2);
    // 待った・始め直し・中断とリロードで、控えがずれない。
    expect(source).toMatch(/climax\.trim\(moveHistory\.length\);/);
    expect(source).toMatch(/readOut\.reset\(\);\s*climax\.reset\(\);/);
    expect(source).toMatch(/climax: climax\.snapshot\(\), rare/);
    expect(source).toMatch(/climax\.restore\(tally\.climax, plies\);/);
    // 神の一手には譲り、技の帯とは重ねない。
    expect(source).toMatch(/climax\.showReversal\(playerMoveHistoryLength, moveFeedback\?\.key === "praise-god-move"\);/);
    expect(source).toMatch(/<WazaCutin v-if="wazaCutin && !checkCallout && !stageCard && !climax\.band\.value"/);
  });
  it("大会の1局の背景(竜王戦は山、名人戦は暮れる空)と、勝った終局の判子(docs/design/tournament-match-presence-design.mdの5・6章)", () => {
    expect(source).toMatch(/matchStage\?\.scenery && !homeOpen \? `shogi-game--scenery-\$\{matchStage\.scenery\}`/);
    expect(source).toMatch(/matchStage\?\.scenery === 'sky' && !homeOpen \? `shogi-game--sky-\$\{matchSky\}`/);
    expect(source).toMatch(/v-if="matchStage\.longestDay"[^>]*>将棋界の一番長い日/);
    // 判子は期の結果を記録した節目から決め、1.2秒で結果の窓へ。負けは判子を押さない。
    expect(source).toMatch(/recordTournamentOutcome\(matchResult\);\s*(?:if \(tournamentFinish && !pairGame\.value\) \{\s*writeTournamentKansenki\([^;]*\);\s*recordTitleMeal\([^;]*\);\s*\}\s*)?if \(tournamentFinish\) showFinishStamp\(outcome === "win",/);
    // 決め手の演出が判子より長ければ、演出を見終えてから開く(docs/design/jantama-reference-design.mdの10章)。
    expect(source).toMatch(/resultRevealTimer = setTimeout\(revealResult, Math\.max\(FINISH_STAMP_MS, finishFxMs\)\);/);
    expect(source).toMatch(/v-if="finishStampShown && !resultDialogOpen && !reviewMode"/);
    // 判子は結果の窓が開いたら消す(閉じて棋譜解析へ進んでも、勝ちの判子を盤に残さない)。
    expect(source).toMatch(/watch\(resultDialogOpen, \(open\) => \{\s*if \(open\) finishStampShown\.value = null;/);
    // 大一番の朱の明かりは、景色の上に重ねる(景色の規則は大一番の背景より後ろに置く)。
    expect(source).toMatch(/\.shogi-game\.shogi-game--stage-big \{[\s\S]*?\.shogi-game\.shogi-game--scenery-foot,/);
  });
  it("はじめの数局は見せるものを減らし、次の1つを勧める(docs/design/first-play-design.mdの14章)", () => {
    // 対局準備の強さは、組み込む側の指定か自分の選択がなければ、おすすめ。
    expect(source).toMatch(/engineNodes: \{ type: Number, default: undefined \}/);
    expect(source).toMatch(/if \(props\.engineNodes === undefined && !strengthPicked\) searchNodes\.value = playPreset\.value\.value;/);
    expect(source).toMatch(/key === "strength"\) \{\s*strengthPicked = true;/);
    // 「もう指せる人は、対局へ」は、準備を通さずに始める。
    expect(source).toMatch(/if \(id === "match"\) startQuickMatch\(\);\s*else openNearPlay\(id\);/);
    // 静かな結果の窓では、1回しか言わない知らせを使い切らない。
    expect(source).toMatch(/!quietResult\.value && Boolean\(result\.value\)/);
    expect(source).toMatch(/if \(!quietResult\.value\) state = announced\.state;/);
    expect(source).toMatch(/quiet: quietResult\.value,/);
    expect(source.match(/'shogi-game__result--quiet': quietResult/g)).toHaveLength(2);
    // 1局の名前と画像の行も、静かな窓では出さない。負けたときのひとことは、代わりに残す。
    expect(source.match(/<GameNameLine v-if="climax\.name\.value[^"]* && !quietResult"/g)).toHaveLength(2);
    expect(source).toMatch(/cheer: climax\.name\.value && !quietResult\.value \? "" :/);
    // 教室の巻の終わりと、初めて勝った結果の窓から、対局か竜王戦へ。
    expect(source).toMatch(/:exit="tutorialExit"\s*@exit="leaveTutorialTo"/);
    expect(source).toMatch(/v-else-if="resultTournamentInvite"[\s\S]{0,400}?data-result-tournament @click="goToTournamentFromResult"/);
    expect(source).toMatch(/:first-visit="isFirstTournament\(ryuoFirstSteps\)"/);
  });
  it("珍しい出来事・決め手の演出・相棒(docs/design/jantama-reference-design.mdの9〜11章)", () => {
    // 決め手の演出は盤に渡し、結果の窓が開いたら消す。技の演出が「なし」なら流さない。
    expect(source).toMatch(/:finish-effect="finishFx"/);
    expect(source).toMatch(/if \(!mateWin \|\| wazaEffectChoice\.value === "off"\) return 0;/);
    // 珍しい出来事・演出の解放・相棒の一言は、どちらの結果の窓にも出す。
    expect(source.match(/data-result-feat=/g)?.length).toBe(2);
    expect(source.match(/data-result-effect/g)?.length).toBe(2);
    expect(source.match(/:data-result-partner=/g)?.length).toBe(2);
    // 相棒は、やこび姫のほめ言葉(神の一手・逆転・受け切り)を代わりに言う。鍵と優先度はそのまま。
    expect(source).toMatch(/coachAdviceScheduler\.present\(advice \? \{\s*\.\.\.withPartnerVoice\(advice\),/);
    // 助言が「なし」なら、対局中の相棒も話さない(同じ欄で話すため)。結果の窓の一言は出す。
    expect(source).toMatch(/function greetPartner\(tournament: boolean\) \{\s*const id = matchPartnerId\.value;\s*if \(!id \|\| coachLevel\.value === "off"\) return;/);
    expect(source).toMatch(/function partnerOnCheck\(\) \{\s*const id = matchPartnerId\.value;\s*if \(!id \|\| partnerCheckSaid \|\| coachLevel\.value === "off" \|\| reviewMode\.value\) return;/);
    // 相手が相棒その人なら、その対局は相棒にならない。CPUとの対局だけ(教室・研究・棋力測定を除く)。
    expect(source).toMatch(/activePartner\(met\.state, \{ opponentStory: ryuoOpponent\.value\?\.story \?\? "" \}\)/);
    expect(source).toMatch(/const cpuMatch = normalizedMode\.value === "cpu" && !tutorialMatch\.value && !researchMatch\.value && !measureMode\.value;/);
    // 相棒が話すときは、炎の印の代わりに顔と名前。閃きの答えのあいだは出さない。
    expect(source).toMatch(/const id = hintText\.value \? null : partnerHelp\.reply\.value\?\.id \?\? adviceSpeaker\.value;/);
    expect(source).toMatch(/v-if="partnerSpeaking" class="shogi-game__dialogue-partner"/);
  });
  it("大会の秒読みの演出は、プレイヤーの手番だけ名札に輪を出し、補助のあいだは止める(docs/design/tournament-match-presence-design.mdの7章)", () => {
    // 持ち時間を使い切ったら、その大会の秒読みの秒数。持ち時間のあいだは、エントリー設定の秒読みの演出(15章)。
    expect(source).toMatch(/seconds: \(\) => \(matchKind\.value !== "tournament" \? 0\s*: matchClock\.playerByoyomi\.value && matchClock\.rule\.value \? matchClock\.rule\.value\.byoyomi\s*: byoyomiSeconds\(tournamentSeasonOf\(ryuoGame\.value\)\?\.settings\)\)/);
    expect(source).toMatch(/record\.value\.position\.color === humanColor\.value,\s*paused: \(\) => thinking\.value \|\| guidedMateReplyPending\.value \|\| dexFromMatch\.value/);
    expect(source).toMatch(/turnKey: \(\) => moveCount\.value,/);
    expect(source).toMatch(/:player-countdown="playerCountdown"/);
    // 画面を隠しているあいだは数えない。0秒でも負けにはしない(時間切れの処理を持たない)。
    expect(source).toMatch(/if \(typeof document !== "undefined" && document\.hidden\) return;/);
    expect(source).not.toMatch(/byoyomi[\s\S]{0,80}finish\(/);
  });
  it("大会の対局は持ち時間の時計を出し、相手の時計は早送りで減らし、重圧を強さに効かせる(docs/design/tournament-match-presence-design.mdの15章)", () => {
    expect(source).toMatch(/matchClock\.start\(tournamentTimeControl\(\{ event, season \}\)/);
    expect(source).toMatch(/:clocks="matchClocks"/);
    expect(source).toMatch(/const cpuClock = matchClock\.beginCpuThink\(\);/);
    expect(source).toMatch(/applyCharacter\(baseStrength, strengthCharacter, \{ \.\.\.cpuSituation, advantage, clock: clockPressure \}/);
    // 早送りの時計を回し切ってから、相手の手を盤に置く。
    expect(source).toMatch(/await matchClock\.settleCpuThink\(\);\s*if \(generation !== matchGeneration\) return;\s*if \(applyMove\(usi, "cpu"\)/);
    expect(source).toMatch(/matchClock: matchKind\.value === "tournament" \? matchClock\.snapshot\(\) : null/);
    // 時間切れ負けは作らない。
    expect(source).not.toMatch(/time-?up[\s\S]{0,60}finish\(/i);
  });
  it("タイトル戦の封じ手は、1日目のまとめ・開封の札・勝負メシ・観戦記につなぐ(docs/design/title-match-day-design.md)", () => {
    // 記録はタイトル戦(二日制)の局だけ。保存と一緒にリロードでも戻す。
    expect(source).toMatch(/day: stage\?\.twoDay \? emptyDay\(\) : undefined/);
    expect(source).toMatch(/day: savedRyuo\.stage\?\.twoDay \? normalizeDay\(savedRyuo\.day\) : undefined/);
    // 封じ手のあとは休憩の画面(docs/design/seal-break-design.md)。2日目の朝の札のあとに開封の札、そのあと封じ手を盤に指す。
    expect(source).toMatch(/if \(kind === "morning" && active\.value && unsealView\.value\) showStageCard\("unseal"\);\s*else if \(\(kind === "morning" \|\| kind === "unseal"\) && sealMorning\.value\) playSealedMove\(\);/);
    expect(source).toMatch(/v-if="stageDayText && titleDay\?\.meal"[\s\S]{0,200}?@click="daySummaryOpen = true"/);
    // 休憩(昼休み・2日目の朝)は、次に自分が指すまで「ふりかえる」を勧める。押したときだけ開く(9章)。
    expect(source).toMatch(/if \(record\.value\.position\.color !== humanColor\.value\) dayBreak\.value = null;/);
    expect(source).toMatch(/data-day-break-open @click="daySummaryOpen = true; dayBreak = null"/);
    expect(source).toMatch(/review: dayReview\(untilPly, day\.rates\),/);
    expect(source).not.toMatch(/daySummaryOpen\.value = true/);
    // 封じ手予想は、助言の読みの最善手(新しい探索は足さない)。
    expect(source).toMatch(/if \(bestMove\) roomPick = \{ ply: analyzedHistoryLength, move: bestMove \};/);
    // 観戦記は終局で書き、結果の窓から読める。重ねたシートは戻る操作で閉じ、開いているあいだは秒読みを止める。
    expect(source).toMatch(/if \(tournamentFinish && !pairGame\.value\) \{\s*writeTournamentKansenki\(outcome === "win", matchResult\.moveCount, matchResult\.reason\);\s*recordTitleMeal\(outcome === "win"\);/);
    expect(source).toMatch(/v-if="resultKansenki"[^>]*data-kansenki-open/);
    // 舞台の札がない局(前の版で始めた局など)でも、大会の名前と回戦で必ず書く(docs/design/mate-finish-design.mdの3章)。
    expect(source).toMatch(/function writeTournamentKansenki\(win: boolean, plies: number, reason = ""\) \{\s*const game = ryuoGame\.value;\s*if \(!game \|\| game\.practice\) return;/);
    expect(source).toMatch(/const stage = matchStage\.value \?\? game\.stage \?\? null;\s*const eventText = stage\?\.eventText \|\| TOURNAMENT_EVENT_TEXT\[/);
    // 大会の結果の画面から開いたノートは「大会へ戻る」で、閉じると大会の画面(結果)へ戻る。戻る操作も同じ。
    expect(source).toMatch(/@open-note="openNoteFromTournament"/);
    expect(source).toMatch(/function closeYakobiNote\(\) \{[\s\S]*?if \(!noteFromTournament\.value\) return;[\s\S]*?tournamentOpen\.value = true;/);
    expect(source).toMatch(/function closeYakobiNote\(\) \{[\s\S]*?tournamentStartAt\.value = "season";[\s\S]*?tournamentOpen\.value = true;/);
    expect(source).toMatch(/if \(!noteView\.value\?\.goBack\(\)\) closeYakobiNote\(\);/);
  });
  it("ノート・図鑑から開いた画面は、閉じると来た場所へ戻る(docs/design/return-path-design.md)", () => {
    // 対局準備の「←」と戻る操作は、開いた元(ノート・図鑑)へ。開き直したら忘れる。
    expect(source).toMatch(/data-pregame-back\s*@click="leavePregame"/);
    expect(source).toMatch(/pregameOpen\.value = true;\s*\/\/[^\n]*\n\s*pregameReturn\.value = null;/);
    expect(source).toMatch(/function openPlanFromNote\(planId: string\) \{[\s\S]*?closeHome\(\);\s*pregameReturn\.value = \{ to: "note" \};\s*planSheetFromNote = true;/);
    expect(source).toMatch(/function startMatchFromNote\(\) \{[\s\S]*?closeHome\(\);\s*pregameReturn\.value = \{ to: "note" \};/);
    expect(source).toMatch(/closeHome\(\);\s*pregameReturn\.value = back;/);
    // 作戦カードを選ばずに閉じたら、ノートへ。選んだら対局準備に残る。
    expect(source).toMatch(/if \(planSheetFromNote\) leavePregame\(\);/);
    expect(source).toMatch(/function choosePlan\([^)]*\) \{\s*const context = [^;]*;\s*planSheetFromNote = false;\s*closePlanSheet\(\);/);
    // ノートから開いた図鑑は「ノートへ戻る」で、閉じるとノートへ。
    expect(source).toMatch(/function openDexFromNote\([^)]*\) \{\s*yakobiNoteOpen\.value = false;\s*dexFromNote\.value = true;/);
    // ノートから始めた棋力テストは、やめても結果を閉じてもノートへ。
    expect(source).toMatch(/function openSkillTest\(band: readonly number\[\] \| null, from: MeasureOrigin = yakobiNoteOpen\.value \? "note" : ""\)/);
    expect(source).toMatch(/skillTestFrom\.value = from;/);
    expect(source).toMatch(/@close="closeSkillTest"/);
    expect(source).toMatch(/if \(skillTestFrom\.value === "note"\) return "ノートへ戻る";/);
    expect(source).toMatch(/data-skill-report-close @click="closeSkillTestReport">\{\{ skillTestBackLabel \}\}/);
    expect(source).toMatch(/\|\| daySummaryOpen\.value(?: \|\| sealPending\.value \|\| Boolean\(sealConfirm\.value\))?,/);
  });
  it("封じ手で1日目を区切る: 予告・帯・確認・盤に出さない・休憩の画面・2日目の朝(docs/design/seal-break-design.md)", () => {
    // 予告と帯。封じ手の番は、盤の上の端の帯とやこび姫の一言(助言がなしでも出す)。
    expect(source).toMatch(/stageDayLabel\(matchStage\.value, moveCount\.value, activePlayerColor\.value\)/);
    expect(source).toMatch(/<p v-if="sealTurn && !sealConfirm" class="shogi-game__seal-band"[^>]*data-seal-band/);
    expect(source).toMatch(/if \(coachLevel\.value === "off"\) guideText\.value = SEAL_TURN_LINE;/);
    // 指すと確認。考え直すで盤は動かない(手は盤に出さず確認だけ)。
    expect(source).toMatch(/if \(sealTurn\.value\) \{\s*askSeal\(usi\);\s*return;\s*\}\s*if \(!applyMove\(usi, "player"\)\) return;/);
    expect(source).toMatch(/data-seal-confirm-cancel autofocus @click="sealConfirm = null"/);
    // 封じると、手はpendingで控え、CPU・助言の読みを止める。盤は動かせず、待ったも時計も止まる。
    expect(source).toMatch(/seal: \{ ply, move, predicted, material: playerMaterialBalance\(\), black: dayFormation\(Color\.BLACK\), white: dayFormation\(Color\.WHITE\), pending: true \}/);
    expect(source).toMatch(/function confirmSeal\(\) \{[\s\S]*?matchGeneration \+= 1;[\s\S]*?coachAdviceScheduler\.reset\(\);[\s\S]*?persistMatchState\(\);/);
    expect(source).toMatch(/!sealPending\.value &&\s*!sealConfirm\.value &&/);
    // 休憩の画面は、まとめを必ず出し、2日目を始める・中断を選べる。戻る操作は段を進める。
    expect(source).toMatch(/<SealBreak[\s\S]*?@start="startSecondDay"[\s\S]*?@suspend="suspendAtSealBreak"/);
    // 2日目の朝に、封じ手をpendingから外して盤に指す。リロードはまとめから(④なら④から)。
    expect(source).toMatch(/function playSealedMove\(\) \{[\s\S]*?pending: false[\s\S]*?onPlayerMove\(seal\.move\);/);
    expect(source).toMatch(/const step = resumeSealBreakStep\(ryuoGame\.value\.day\.sealBreak\);/);
  });
  it("勝負メシは、選ぶと札と一言が出て、午後のほめ言葉・控室・勝ちメシにつながる(docs/design/title-match-day-design.mdの8章)", () => {
    // 選んだ瞬間: 札(盤の上に1.8秒)・やこび姫の料理の一言・中継の1行に相手の一言。
    expect(source).toMatch(/function chooseLunch\(meal: string, \{ auto = false \}[\s\S]*?showStageCard\("lunch"\);[\s\S]*?lunchCoachLine\(meal, \{ auto \}\)[\s\S]*?lunchOpponentLine\(theirMeal, opponentVoice\(opponent\)\)/);
    expect(source).toMatch(/v-else-if="stageCard\.kind === 'lunch' && lunchShown"/);
    // 選ばずに指し続けたらおまかせ。選んだ少しあとに控室の注文(中継を出しているときだけ)。
    expect(source).toMatch(/else if \(lunchAutoDue\(titleDay\.value, ply\)\) chooseLunch\(lunchMenu\(stage\.venue \?\? ""\)\[0\], \{ auto: true \}\);/);
    expect(source).toMatch(/if \(broadcastShown\.value\) showPresence\("room", lunchRushLine\(meal\)\);/);
    // 勝ちメシ: 終局で勝負メシ帳に残し、次の札では★。結果の窓に出す。
    expect(source).toMatch(/mealBook\.value = saveMealBook\(browserStorage\(\), noteMealBook\(mealBook\.value, \{ venue: stage\.venue, meal, win \}\)\);/);
    expect(source).toMatch(/const wins = winningMeals\(mealBook\.value, venue\);/);
    expect(source).toMatch(/<p v-if="resultMeal" class="shogi-game__result-meal" data-result-meal>/);
  });
  it("奨励会は大会の画面から入り、1局を挑戦に記録して奨励会の画面へ戻る(docs/design/shoreikai-design.md)", () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/<ShogiShoreikai\s+v-else-if="screen === 'shoreikai'"/);
    expect(tournament).toMatch(/if \(id === "kenshukai"\) chooseKenshukai\(\);\s*else if \(id === "shoreikai"\) chooseShoreikai\(\);/);
    // 戻る操作は、奨励会の画面の中で重ねたものから閉じる。
    expect(tournament).toMatch(/shoreikaiEl\.value\?\.goBack\(\)/);
  });

  it("研修会は大会の画面から入り、指導対局は駒落ちで始め、A2で奨励会へ編入できる(docs/design/kenshukai-design.md)", () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/<ShogiKenshukai\s+v-else-if="screen === 'kenshukai'"/);
    expect(tournament).toMatch(/kenshukaiEl\.value\?\.goBack\(\)/);
    // 奨励会の挑戦の途中は、編入できない(終えてから)。
    expect(tournament).toMatch(/function transferToShoreikai\(\) \{\s*if \(shoreikaiBusy\.value\) return;\s*emit\("kenshukai-transfer"\);/);
    // 指導対局は駒落ちの開始局面(上手のCPUが先に指す)。作戦の指定はしない。平手でないので、レーティングには数えない。
    // 棋士の1年の将棋まつりの指導対局だけ、あなたが上手(handicapGiver: "player")。
    expect(source).toMatch(/learningStartPosition\(\{ startType: "handicap", handicapId: pending\.handicap, handicapGiver: pending\.handicapGiver === "player" \? "player" : "cpu"/);
    // 駒落ちと、棋士の1年の勝負どころから(作った局面から指す)は、序盤の作戦を指定しない。
    expect(source).toMatch(/const gameStyle = handicapStart \|\| cutStart \? null : pending\.style \?\? opponent\.style;/);
    expect(source).toMatch(/matchInitialSfen\.value = handicapStart\?\.sfen \?\? cutStart\?\.sfen \?\? props\.initialSfen;/);
    expect(source).toMatch(/&& matchInitialSfen\.value === STANDARD_SFEN\s*\/\/ Lv0/);
    // A2・Sに上がったら賞状。編入は奨励会のキャリアに資格を書く。
    expect(source).toMatch(/setShoreikaiCareer\(\{ \.\.\.base, run: null, transfer: \{ from: "kenshukai", label \} \}\);/);
  });

  it("大会で詰ませて勝ったら、寄せの手数を判子と結果の窓に出し、棋譜を残して中継で振り返れる(docs/design/mate-finish-design.md)", () => {
    // 期を記録する前(相手と回戦が次の局に変わる前)に、寄せを数えて棋譜を残す。
    expect(source).toMatch(/finishMate\.value = tournamentFinish && !pairGame\.value && outcome === "win" && matchResult\.reason === "checkmate" \? finishStep\(\(\) => noteMateFinish\(\)\) : null;\s*lastMyRelayKey\.value = tournamentFinish && !pairGame\.value \? finishStep\(\(\) => saveOwnGame\(matchResult\)\) \?\? "" : "";\s*pendingPlayed = null;\s*recordTournamentOutcome\(matchResult\);/);
    expect(source).toMatch(/mateTier: win \? finishMate\.value\?\.tier \?\? null : null/);
    expect(source).toMatch(/v-if="finishMate && !readOut\.win\.value"[^>]*data-finish-mate/);
    expect(source).toMatch(/data-result-mate/);
    expect(source).toMatch(/data-my-relay @click="watchOwnRelay"/);
    expect(source).toMatch(/:relay-key="tournamentRelayKey"/);
    // 1手も指さずに終わった対局は残さない(ボタンだけ出て、中継が開かない)。
    expect(source).toMatch(/if \(!game \|\| [^\n]*!moveHistory\.length\) return "";/);
    // 名鑑や今週のお祭りのシートへ戻る対局は、それを開かない(中継の手前に重なって、中継が見えなくなる)。
    expect(source).toContain("leaveFinishedMatch({ toHome: friendlyGame.value || weeklyGame.value });");
    // 観戦記は、タイトル戦でなくても書く(寄せの一文つき)。
    expect(source).toMatch(/if \(!stage\?\.twoDay \|\| !day\) \{[\s\S]{0,600}?writeGameKansenki\(\{/);
  });
  it("ふつうの期も、対局後に同じ回戦のほかの対局を中継ボードで見て、本局の結果で回戦を決める(docs/design/tournament-relay-design.mdの35章)", () => {
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    // 速報で伝えた対局は、ボードではじめから終局した札にする。
    expect(source).toMatch(/const settled = matchNews\.slice\(0, matchNewsShown\)\.map\(\(item\) => \[\.\.\.item\.pair\]\);/);
    // 大会の画面へ戻るときだけボードを開く。ボードのあいだは記録する前の期を見せ、見終えたら決め直す。
    expect(source).toMatch(/playedBoard\.value = backToTournament \? backBoard : null;/);
    expect(source).toMatch(/:ryuo-season="playedBoard\?\.event === 'ryuo' \? playedBoard\.before : ryuoSeason"/);
    expect(source).toMatch(/const next = replayUserRound\(current, board\.before, board\.outcome, results\);/);
    expect(source).toMatch(/const next = replayMeijinUserRound\(current, board\.before, board\.outcome, results\);/);
    // 大会の画面: 開いたらすぐボード。戻ると、終わった本局の結果で回戦を決めて閉じる。終わったら竜王への道を登る。
    expect(tournament).toMatch(/onMounted\(startPlayedLive\);/);
    expect(tournament).toMatch(/if \(live\.value\.kind === "played" \|\| live\.value\.kind === "meijin-played"\) void finishLive\(\);/);
    expect(tournament).toMatch(/emit\("played-round", kind === "played" \? round : meijinRound\);[\s\S]{0,120}?arriveFromGame\(\);/);
    expect(tournament).toMatch(/if \(spec\.elsewhere \|\| spec\.ended\) return spec;/);
  });
});

describe('遅れて読み込む部分が読めなかったとき(docs/design/chunk-reload-design.md)', () => {
  it('画面と終盤戦の読み込みの失敗を黙らずに扱う(1回だけ読み込み直すか、一言で知らせる)', () => {
    expect(source).toMatch(/const lazyScreen = [\s\S]{0,200}defineAsyncComponent\(\{\s*loader,\s*onError\(error, _retry, fail\) \{\s*onLazyLoadError\(error\);/);
    expect(source).not.toMatch(/= defineAsyncComponent\(load/);
    expect(source).toMatch(/isChunkLoadError\(error\) && claimChunkReload\(browserSession\(\)\)[\s\S]{0,80}window\.location\.reload\(\)/);
    expect(source).toMatch(/async function startEndgameNow[\s\S]{0,400}try \{[\s\S]{0,1600}\} catch \(error\) \{\s*onLazyLoadError\(error\);/);
  });

  it("研究モード: 研究の対局は閃き・待ったが∞で記録に数えず、研究へ戻れる。研究の画面は開いたときに読む(docs/design/research-mode-design.md)", () => {
    const research = readFileSync(new URL("../../screens/research/ShogiResearch.vue", import.meta.url), "utf8");
    expect(source).toMatch(/const ShogiResearch = lazyScreen\(\(\) => import\("\.\.\/research\/ShogiResearch\.vue"\)\)/);
    expect(source).not.toMatch(/import ShogiResearch from/);
    expect(source).toMatch(/function matchHintAllowance\(\) \{[\s\S]{0,160}if \(researchMatch\.value\) return Number\.POSITIVE_INFINITY;/);
    expect(source).toMatch(/function matchUndoAllowance\(\) \{\s*if \(researchMatch\.value\) return Number\.POSITIVE_INFINITY;/);
    // 終局しても、レーティング・コレクション・最近の対局・続けて遊んだ日に数えない。
    // 珍しい出来事と決め手の演出も、研究の対局では数えず流さない(docs/design/jantama-reference-design.mdの9・10章)。
    expect(source).toMatch(/if \(researchMatch\.value\) \{\s*ratingChange\.value = null;\s*collectionResult\.value = null;\s*matchFeats\.value = \[\];\s*finishFx\.value = null;\s*effectUnlocks\.value = \[\];\s*partnerResult\.value = null;\s*\} else \{[\s\S]{0,400}?\} else \{\s*finishStep\(\(\) => recordRatedGame\(matchResult\)\);/);
    expect(source).toMatch(/matchResult\.winner && !researchMatch\.value\) \{\s*saveRecentGames/);
    // 研究へ戻ると、指した手を始めた局面からの分岐として研究に渡す。
    expect(source).toMatch(/function returnToResearch\(\) \{[\s\S]{0,400}researchMatchReturn\.value = \{ researchId: match\.researchId, path: match\.path, moves \};/);
    // 対局準備へ戻ると(研究の対局から離れると)、研究の前の強さに戻す。
    expect(source).toMatch(/if \(researchMatch\.value && researchStrengthBefore !== null\) searchNodes\.value = researchStrengthBefore;\s*researchMatch\.value = null;/);
    // 研究の画面: 新しい局面を読む前に前の探索を止め、編集のあいだは読まない。
    expect(research).toMatch(/if \(!analyzing\.value \|\| editing\.value \|\| kifuAnalysisBlocksEngine\.value\) \{\s*void engine\.stop\(\);/);
    expect(research).toMatch(/defineExpose\(\{ goBack \}\)/);
  });

  it("opens the save transfer sheet from home and closes it step by step with back and Escape", () => {
    // 引き継ぎ(docs/design/save-transfer-design.mdの4章)。ホームのタイトルの下の「引き継ぎ」から開き、戻る・Escは段を1つ戻す。
    expect(source).toMatch(/data-save-transfer-open[^>]*@click="openSaveTransfer"/);
    // Googleアカウントの同期(docs/design/cloud-sync-design.md)。準備の最初に呼び、ホームのボタンの下に状態を出す。どちらを使うか聞くときはシートの段を変えて開く。
    expect(source).toMatch(/const cloudSync = useCloudSync\(\{ enabled: props\.showHome, onChoose: \(\) => openCloudChoice\(\), canApply: \(\) => canApplyCloudSave\(\) \}\);/);
    expect(source).toMatch(/data-sync-status-text>\{\{ cloudSyncStatusText \}\}/);
    expect(source).toMatch(/saveTransferStep\.value = cloudSync\.status\.value === "choose" && cloudSync\.choice\.value \? "cloud-choice" : "menu";/);
    expect(source).toMatch(/if \(saveTransferOpen\.value && !saveTransferView\.value\?\.goBack\(\)\) saveTransferOpen\.value = false;/);
    // 引き継ぎコードは公式の公開先で、暗号が使えるときだけ。
    expect(source).toMatch(/canUseSaveCloud\(\{\s*hostname: window\.location\.hostname,[\s\S]{0,160}secure: window\.isSecureContext/);
  });

  it("keeps the layout stable across sizes: re-observes the board, batches updates, and fits the analysis band on phones", () => {
    // 大きさが変わったら1コマに1回だけ計算し直し、盤の段はあとから出ても見張る(docs/design/stable-board-layout-design.mdの8-1)。
    expect(responsiveSource).toMatch(/requestAnimationFrame\(run\)/);
    expect(responsiveSource).toMatch(/watch\(boardShell, \(shell, previous\) => \{/);
    // スマホ縦と背の低い横画面の解析は1つの帯(8-3)。盤をはらって1手ずつ進む。
    expect(source).toMatch(/const analysisBand = computed\(\(\) => uiLayout\.value === "stack" \|\| \(uiLayout\.value === "side" && uiShort\.value\)\);/);
    expect(source).toMatch(/'shogi-game__analysis--compact': analysisBand/);
    expect(source).toMatch(/if \(record\.value\.position\.sfen !== start\.sfen\) return;\s*navigateAnalysis\(step\);/);
    // 完了のボタンは「完了」と行き先の2行にし、見出しの手数を押し出さない(8-4)。
    expect(source).toMatch(/<span class="shogi-game__complete-verb">完了<\/span><small class="shogi-game__complete-dest" aria-hidden="true">\{\{ reviewCompleteDest \}\}<\/small>/);
    // 棋士の1年の対局のあとも「Lv.undefined」にしない(8-4)。
    expect(source).toMatch(/const level = ryuoOpponent\.value\.level \?\? cpuStrengthLevel\(\);/);
  });
});

describe('棋士の1年の結果の札と防衛(docs/design/pro-year-design.mdの19章)', () => {
  const year = readFileSync(new URL('../../screens/pro-year/ShogiProYear.vue', import.meta.url), 'utf8');
  const results = readFileSync(new URL('../../screens/pro-year/ProYearResults.vue', import.meta.url), 'utf8');

  it('終局の窓は、見ていない結果の札があれば「結果を見る」、判子は防衛を「獲得」と言わない', () => {
    expect(source).toMatch(/action\.kind === "results-seen"[\s\S]{0,120}clearProYearResults\(state\)/);
  });

  it('結果の札は物語の場面のあとに出し、戻る操作は1枚前へ。札が出た直後は「次へ」を押せない', () => {
    expect(year).toMatch(/resultsShown = computed\(\(\) => Boolean\(view\.value\?\.results\?\.length && !storyScene\.value\)\)/);
    expect(year).toMatch(/if \(resultsShown\.value && resultsEl\.value\) return resultsEl\.value\.goBack\(\);/);
    expect(year).toMatch(/else if \(!state\.results\?\.length && !state\.pending/);
    expect(results).toMatch(/:disabled="guarding"/);
    expect(results).toMatch(/if \(guarding\.value \|\| !page\.value\) return;/);
    expect(results).not.toMatch(/@click\.self/);
  });
});

describe('防衛戦の夜(docs/design/pro-year-design.mdの20章)', () => {
  const year = readFileSync(new URL('../../screens/pro-year/ShogiProYear.vue', import.meta.url), 'utf8');
  it('封じ手の夜は防衛戦を見分け、節目の夜は結果の札のあと・絆の場面より先に出す', () => {
    expect(source).toMatch(/defense: Boolean\(stage\.sides\?\.some\(\(side: \{ you: boolean; role: string \}\) => side\.you && side\.role !== "挑戦者"\)\)/);
    expect(year).toMatch(/const queued = queuedProYearScene\(state\);\s*if \(queued\) openScene\(queued, null\);\s*else \{/);
  });
});

describe("画面の一覧と大会の進め方(docs/design/tournament-parts-design.md)", () => {
  /** 対局画面の「画面の一覧」を、手前に出る順の行に分ける。 */
  const block = /const screens = createScreenStack\(\[([\s\S]*?)\n\], \{ home: \(\) => homeOpen\.value \}\);/.exec(source)?.[1] ?? "";
  const rows = block.split(/\n {2}(?=\{ id: ")/).slice(1).map((text) => ({
    id: /^\{ id: "([^"]+)"/.exec(text)?.[1] ?? "", on: /, on: "([^"]+)"/.exec(text)?.[1] ?? "", text,
  }));
  const row = (id) => rows.find((item) => item.id === id)?.text ?? "";

  it("負けた大会の対局だけ、相手に教わる感想戦を出し、指し直しからも同じ出口で大会へ戻る(docs/design/opponent-memory-design.md)", () => {
    expect(source).toMatch(/const lost = game && !game\.practice && Boolean\(result\.value\?\.winner\) && result\.value\?\.winner !== humanColor\.value;/);
    expect(source).toMatch(/v-if="lesson\.available\.value"[^>]*data-lesson-open/);
    // 読みは助言の順番待ちに乗せ、対局から離れたら・棋譜解析を始めたら止める。
    expect(source).toMatch(/enqueue: \(task\) => \{ dedicatedCoachQueue = dedicatedCoachQueue\.catch/);
    expect(source).toMatch(/opponentMemory\.clear\(\);\s*lesson\.clear\(\);/);
    expect(source).toMatch(/function enterAnalysisMode[\s\S]{0,160}?lesson\.cancel\(\);/);
    // 指し直しは学習対局で、絆に数えない。回戦の中継ボードは、元の対局のものを持って戻る。
    expect(source).toMatch(/matchKind\.value = "learning";[\s\S]{0,300}?startPositionMatch\(practice\.sfen, practice\.color, LESSON_START_LABEL\);/);
    expect(source).toMatch(/tutorialMatch\.value \|\| lesson\.practice\.value\) return;/);
    expect(source).toMatch(/const backBoard = taught \? taught\.board as PlayedBoard \| null : pendingPlayed;/);
  });

  it("戻る操作は、手前に重なる順の1つの一覧から閉じる", () => {
    expect(rows.map(({ id }) => id)).toEqual([
      // 対局の上の札(手前ほど先)。
      "seal-confirm", "seal-break", "lesson", "share-card", "kansenki", "talk", "day-summary", "match-scouter", "assist-tools",
      // どの画面の上にも重なる窓。
      "ladder-notice", "feedback", "save-transfer", "data-reset", "discard-suspended", "player-name", "skill-report", "skill-test", "measure-start",
      // ホームから開く画面。
      "opening-maker", "tournament", "note", "reference-dex", "opening-dex", "tutorial", "problem-set", "brain-training", "disciple", "story", "research",
      "today", "pair", "weekly", "gonin", "pro-road", "home-menu", "home-dress", "home-viewing", "home-tab",
      // 対局画面と対局準備。
      "dex-shelf", "team-peek", "suspend-confirm", "resign-confirm", "plan-sheet", "analysis-menu", "settings", "greeting", "pregame-picker", "pregame", "guided-review", "analysis",
    ]);
    expect(rows.filter(({ on }) => on === "home").map(({ id }) => id)).toEqual(["today", "pair", "weekly", "gonin", "pro-road", "home-menu", "home-dress", "home-viewing", "home-tab"]);
    // ブラウザの戻るも同じ一覧を読む。
    expect(source).toMatch(/useBackNavigation\(\{ enabled: props\.showHome, canGoBack: screens\.canGoBack, goBack: screens\.back \}\);/);
  });

  it("中に画面を持つものは、中を1段戻してから閉じる", () => {
    for (const [id, view] of Object.entries({
      feedback: "feedbackView", "save-transfer": "saveTransferView", "opening-maker": "openingMakerView", tournament: "tournamentView", note: "noteView",
      "reference-dex": "referenceDexView", tutorial: "tutorialView", "problem-set": "problemSetView", "brain-training": "brainTrainingView",
      disciple: "discipleView", story: "storyView", research: "researchView", today: "todaySheetView", pair: "pairSheetView",
    })) expect(row(id), id).toMatch(new RegExp(`${view}\\.value\\??\\.goBack\\(\\)`));
    // データのリセットは、選んだもの・大会の一覧・窓の順に閉じる。
    expect(row("data-reset")).toMatch(/if \(resetChoice\.value\) resetChoice\.value = "";\s*else if \(resetTournamentList\.value\) resetTournamentList\.value = false;\s*else closeExhibitReset\(\);/);
    // 休憩の画面は、対局から離れずに段を進める(docs/design/seal-break-design.mdの2-3)。研究を重ねているあいだは、師匠の1年は数えない。
    expect(row("seal-break")).toMatch(/sealBreakView\.value\?\.goBack\(\)/);
    expect(row("disciple")).toMatch(/discipleOpen\.value && !researchOpen\.value/);
    expect(row("pregame")).toMatch(/leavePregame\(\)/);
    expect(row("measure-start")).toMatch(/cancelMeasureStart\(\)/);
    expect(row("plan-sheet")).toMatch(/closePlanSheet\(\)/);
  });

  it("今日の対局は、ホームの上のシートから始め、終わったらホームへ戻る(docs/design/today-match-design.md)", () => {
    expect(source).toMatch(/v-if="homeOpen && todayMatch\.view\.value"\s*ref="todaySheetView"/);
    expect(source).toMatch(/@play="startTournamentGame\('today'\)"/);
    // 札を選ぶ画面が出す3つの入口: 「つぎはこれ」・お知らせの札・あそぶのタブ(と大会の選択)。
    expect(source).toMatch(/homeNext\.value\.id === "today"\) todayMatch\.open\(\)/);
    expect(source).toMatch(/if \(id === "today"\) todayMatch\.open\(\);/);
    // ほかの棋士の結果は、どの色のホームの札からも、日程と道のりからも開ける(同じ文書の10章)。
    expect(source.match(/\], todayMatch\.news\.value\)\.slice\(0, 3\)/g)).toHaveLength(2);
    expect(source).toMatch(/id === "today-news"\) todayMatch\.openNews\(\);/);
    expect(source).toMatch(/@news="todayMatch\.openNews\(\)"/);
    expect(source).toMatch(/data-tournament="today" @click="todayMatch\.open\(\)"/);
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/data-tournament="today" @click="emit\('today'\)"/);
    // 大会の画面を持たないので、終局後はホームへ。日付は対局した日を記録する。
    expect(source).toMatch(/const backToTournament = [^;]*&& !today && !backToPair && !backToWeekly && !backToGonin && !backToFriendly;/);
    expect(source).toMatch(/today: localDay\(\),\s*pair: pairMatch\.tally\.value,\s*\}\);/);
    // 日付を進めるのは、保存を読み直したあと、ホームが開いているときだけ。
    expect(source).toMatch(/onMounted\(\(\) => \{[\s\S]*?if \(homeOpen\.value\) todayMatch\.sync\(\);/);
    expect(source).toMatch(/visibilityState === "visible" && homeOpen\.value\) todayMatch\.sync\(\);/);
    expect(source).toMatch(/suspended: \(\) => suspendedMatch\.value\?\.event === "today"/);
  });

  it("ペア将棋は、相棒の番をCPUの番と同じ所から始め、あなたの番でだけ助言と着手を受ける(docs/design/pair-shogi-design.md)", () => {
    const schedule = /async function scheduleCpuMove\(\) \{([\s\S]*?)\r?\n\}\r?\n/.exec(source)?.[1] ?? /function scheduleCpuMove\(\) \{([\s\S]*?)\r?\n\}\r?\n/.exec(source)?.[1] ?? "";
    expect(schedule).toMatch(/\(record\.value\.position\.color === humanColor\.value && !pairMatch\.mateTurn\.value\)/);
    expect(schedule).toMatch(/if \(pairMatch\.mateTurn\.value\) \{\s*schedulePairMateMove\(\);\s*return;/);
    // 相手が指して次が相棒なら、助言を挟まずに相棒の番へ(考え中のまま)。
    expect(schedule.match(/if \(pairMatch\.mateTurn\.value\) \{\s*void scheduleCpuMove\(\);\s*return;/g)).toHaveLength(2);
    expect(source).toMatch(/record\.value\.position\.color === humanColor\.value && !pairMatch\.mateTurn\.value\)\)\s*\);\s*const canUseHint/);
    // あなたの手番だけで動く読みと助言は、相棒の番では動かさない。
    for (const name of ["scheduleMoveJudgeBaseline", "scheduleOpeningGuideSafety", "scheduleOpeningFollowupCandidates", "schedulePlayerMoveBaseline", "schedulePlayerIdleAdvice", "updateDedicatedCoachAdvice"]) {
      const at = source.search(new RegExp(`function ${name}\\(`));
      expect(source.slice(at, at + 1200), name).toMatch(/\|\| pairMatch\.mateTurn\.value/);
    }
    // 待ったは、あなたの前の手番まで戻す。記録(レーティング・コレクション)には数えない。
    expect(source).toMatch(/pairGame\.value \? pairMatch\.undoPlies\.value : 2/);
    expect(source).toMatch(/if \(pairGame\.value\) \{\s*ratingChange\.value = null;\s*collectionResult\.value = null;\s*matchFeats\.value = \[\];\s*\} else \{\s*finishStep\(\(\) => recordRatedGame/);
    // 帯は、相手の行と中継の行の代わり(両方は出さない)。
    expect(source).toMatch(/<PairTurns v-if="pairGame"/);
    expect(source).toMatch(/v-if="!pairGame"\s*type="button"\s*class="shogi-game__stage-opponent"/);
    expect(source).toMatch(/v-if="!pairGame"\s*class="shogi-game__presence-line"/);
    // 入口は、あそぶのタブと大会の選択。
    expect(source).toMatch(/data-tournament="pair" @click="pairMatch\.open\(\)"/);
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/data-tournament="pair" @click="emit\('pair'\)"/);
    // 中断した対局は、組ごと戻す。終わったらシートへ戻る。
    expect(source).toMatch(/pair: savedEvent === "pair" \? pairMatch\.restoreGame\(savedRyuo\.pair\) : undefined/);
    expect(source).toMatch(/if \(backToPair\) pairMatch\.open\(\);/);
  });

  it("今週のお祭りは、週の決まりで1局を始め、終わったらシートへ戻る(docs/design/weekly-festival-design.md)", () => {
    // 入口は、あそぶのタブ・大会の選択・おしらせ。
    expect(source).toMatch(/data-tournament="weekly" @click="weeklyFestival\.open\(\)"/);
    expect(source).toMatch(/else if \(id === "weekly"\) weeklyFestival\.open\(\);/);
    const tournament = readFileSync(new URL("../../screens/events/ShogiTournament.vue", import.meta.url), "utf8");
    expect(tournament).toMatch(/data-tournament="weekly" @click="emit\('weekly'\)"/);
    // 始めるときは確認を挟み、局面が用意できてから始める。読めなければ知らせる。
    expect(source).toMatch(/async function prepareWeekly[\s\S]*?await weeklyFestival\.prepare\(slot\);\s*\} catch \(error\) \{\s*onLazyLoadError\(error\);/);
    expect(source).toMatch(/function startWeekly\(slot: WeeklySlot\) \{\s*confirmDiscardSuspended\(async \(\) => \{\s*if \(await prepareWeekly\(slot\)\) startTournamentGameNow\("weekly"\);/);
    // もう一局は、用意が済んでから同じ瞬間に始める(間にホームを映すと、盤の大きさを測り違える)。
    expect(source).toMatch(/if \(!await prepareWeekly\([^;]*\)\) return;\s*leaveFinishedMatch\(\{ toHome: true \}\);\s*startTournamentGameNow\("weekly"\);/);
    // 局面から始める週は、棋士の1年の「勝負どころから」と同じ道で始める。棋譜の手合いは局面の名前。
    expect(source).toMatch(/=== "pro-year" \? proYearCutStart : pending\.start \?\? null;/);
    expect(source).toMatch(/learningStartLabel\.value = cutStart \? pending\.start\?\.label \?\? PRO_YEAR_CUT_LABEL : "";/);
    // お祭りの判子は、名場面の理由にしない。
    expect(source).toMatch(/milestone: weeklyGame\.value \? null : finishMilestone/);
    expect(source).toMatch(/if \(backToWeekly\) weeklyFestival\.open\(\);/);
  });

  it("五人抜きは、負けたら1人目からすぐやり直し、くせと助けの数は五人抜きだけに効く(docs/design/gonin-nuki-design.md)", () => {
    expect(source).toMatch(/data-tournament="gonin" @click="gonin\.open\(\)"/);
    expect(source).toMatch(/else if \(id === "gonin"\) gonin\.open\(\);/);
    expect(source).toMatch(/if \(backToGonin\) gonin\.open\(\);/);
    expect(source).toMatch(/goninGame && ryuoGame\.outcome === 'loss'[^>]*@click="replayGonin">もう一度、1人目から/);
    expect(source).toMatch(/function replayGonin\(\) \{\s*leaveFinishedMatch\(\{ toHome: true \}\);\s*startGonin\(\);/);
    // くせは、手が決まったあとの1か所だけ。ほかの対局では空で、何もしない。
    expect(source.match(/bendMove\(/g)).toHaveLength(1);
    expect(source).toMatch(/const quirk = goninGame\.value && usi \? tournamentSeasonOf\(ryuoGame\.value\)\?\.pending\?\.quirk \?\? "" : "";\s*if \(quirk\) \{/);
    expect(source.match(/const goninHelp = goninGame\.value \? /g)).toHaveLength(2);
  });

  it("どの大会も、確認を挟んで同じ流れで始め、中断した対局は同じ大会の画面から再開する", () => {
    expect(source).toMatch(/function startTournamentGame\(event: TournamentEvent\) \{\s*confirmDiscardSuspended\(\(\) => startTournamentGameNow\(event\)\);/);
    expect(source).toMatch(/function resumeTournamentGame\(\) \{\s*tournamentOpen\.value = false;\s*resumeSuspendedMatch\(\);/);
    expect(source).toMatch(/:suspended-moves="suspendedMoves\.ryuo"\s*@play="startTournamentGame\('ryuo'\)"\s*@resume="resumeTournamentGame"/);
    for (const event of ["meijin", "shoreikai", "kenshukai", "team", "pro-year"]) {
      expect(source, event).toContain(`@${event}-play="startTournamentGame('${event}')"`);
      expect(source, event).toContain(`@${event}-resume="resumeTournamentGame"`);
      expect(source, event).toContain(event === "pro-year" ? `:pro-year-suspended-moves="suspendedMoves['pro-year']"` : `:${event}-suspended-moves="suspendedMoves.${event}"`);
    }
    // 観戦の期(17章)は、自分では指さず、期の画面の「観戦する」で分身の対局を見る。
    expect(source).toMatch(/instead\(\) \{[\s\S]{0,120}?if \(!ryuoSeason\.value\?\.spectator\) return false;\s*openRyuoSeasonScreen\(\);\s*return true;/);
  });

  it("好敵手に申し込んだ1局は、中断を確かめて始め、レーティングと大会の種類には数えず、名鑑のその人へ戻る(docs/design/rival-design.mdの9章)", () => {
    expect(source).toMatch(/function startFriendly\([^)]*\) \{\s*confirmDiscardSuspended\(/);
    expect(source).toMatch(/const rated = [^;]*&& !friendlyGame\.value/);
    expect(source).toContain('notePlay(key.startsWith("friendly:") ? "free"');
    expect(source).toMatch(/if \(backToFriendly\) openRosterBook\(backToFriendly\);/);
    // 通算・印・相手の記憶に足すのは、公式戦の3つだけ。
    expect(source).toMatch(/event === "ryuo" \|\| event === "meijin" \|\| event === "today"\) \? \{ event, opponentId/);
  });

  it("記録は、保存してから大会だけの後始末をし、賞状を足す。千日手は指し直しだけを保存する", () => {
    const record = /function recordTournamentOutcome\(matchResult: MatchResult\) \{([\s\S]*?)\r?\n\}\r?\n/.exec(source)?.[1] ?? "";
    expect(record).toMatch(/if \(result\.replay\) \{\s*host\.save\(result\.state\);\s*ryuoGame\.value = \{ \.\.\.game, replay: true \};\s*return;/);
    expect(record).toMatch(/host\.prepare\?\.\([\s\S]*?host\.save\(result\.state\);[\s\S]*?host\.recorded\?\.\(played\);[\s\S]*?addAward\(browserStorage\(\), award\)/);
    // 自分の局の手数で、団体戦の仲間の局が先に終わったかを決める。勝負どころから指した対局は、分身の育ち方が違う。
    expect(record).toMatch(/ply: teamNewsPly\(\),\s*way: learningStartLabel\.value === PRO_YEAR_CUT_LABEL \? "cut" : "full",/);
    // 期が続くときだけ、記録する前の期と勝ち負けを控える(分身の期・敗退・順位戦の最終回戦は対象にしない)。
    expect(source).toMatch(/if \(!before\.spectator && before\.pending\.kind === "game" && !next\.result && !isFirstTournamentGame\(ryuoFirstSteps\.value\)\) notePlayedRound\("ryuo", before,/);
    expect(source).toMatch(/if \(!before\.spectator && before\.pending\.kind === "league" && next\.phase === "league" && next\.pending\?\.kind === "league"\) \{\s*notePlayedRound\("meijin", before,/);
    // 表彰式が決まったら、入賞と個人賞の賞状も入れる。
    expect(source).toMatch(/recorded\(\{ next \}\) \{\s*teamNews\.value = "";\s*issueTeamCeremonyAwards\(next\.current\);/);
    // 棄権した期は、観戦を待たずに名簿まで確定する。
    expect(source).toMatch(/withdrawn\(\) \{\s*finalizeRyuoSeason\(\);[\s\S]{0,80}?settleRyuoSeason\(\);/);
    expect(source).toMatch(/withdrawn\(\) \{\s*finalizeMeijinSeason\(meijinSeason\.value\);\s*settleMeijinSeason\(\);/);
  });
});

// 1局を通した点検で直したこと(docs/design/stable-board-layout-design.mdの12章)。
describe("スマホ縦の対局の札", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  it("長い台詞は上の行まで送って読める(縦の中央は余白でそろえる)", () => {
    expect(source).toMatch(/\.shogi-game__dialogue \{[^}]*align-items: flex-start;[^}]*overflow: auto;/);
    expect(source).toMatch(/\.shogi-game__dialogue > \* \{\s*margin-block: auto;/);
  });
  it("解析の「その他」は、開いているあいだ帯の外まで見せる", () => {
    expect(source).toMatch(/\.shogi-game__analysis--compact:has\(\.shogi-game__analysis-menu\) \{\s*overflow: visible;/);
  });
  it("振り返りの枠は、文の長さで高さを変えず、ボタンを1行に並べる", () => {
    expect(source).toMatch(/ \.shogi-game__guided-text \{\s*height: 4\.5em;\s*overflow-y: auto;/);
    expect(source).toMatch(/ \.shogi-game__guided-actions \{\s*flex-wrap: nowrap;/);
  });
  it("背の低い画面では、案内の文を作戦カードの2行目へまとめる(タブレットとPCには出さない)", () => {
    expect(source).toMatch(/<span v-if="openingGuideStatus" class="shogi-game__tight" aria-hidden="true">/);
    expect(source).toMatch(/\n\.shogi-game__tight,\s*\.shogi-game__narrow-only \{\s*display: none;/);
    expect(source).toMatch(/\.shogi-game--stack\.shogi-game--narrow\.shogi-game--short \.shogi-game__opening-status \{\s*display: none;/);
  });
  it("封じ手の番に札の見出しが長くなっても、札の行を増やさない(盤が小さくなっていた)", () => {
    expect(source).toMatch(/:is\(\.shogi-game--narrow, \.shogi-game--side\.shogi-game--short\) \.shogi-game__stage-band \.shogi-game__stage-head \{\s*flex-wrap: nowrap;/);
  });
  it("横向きのスマホでは、表示補助を画面の高さに収め、解析と振り返りへ高さを回す", () => {
    expect(source).toMatch(/\.shogi-game--side\.shogi-game--short \.shogi-game__display-tools--collapsed > \.shogi-game__display-tools-buttons \{[^}]*max-height: calc\(100dvh - 5\.4em\);\s*overflow-y: auto;/);
    expect(source).toMatch(/\.shogi-game--side\.shogi-game--short\.shogi-game--analysis > \.shogi-game__summary \{\s*display: none;/);
    expect(source).toMatch(/\.shogi-game--side\.shogi-game--short\.shogi-game--analysis:has\(\.shogi-game__guided\) :is\(\.shogi-game__coach, \.shogi-game__assist-actions\) \{\s*display: none;/);
  });
  it("横向きのスマホの札(勝負メシ・飛車の振り先)は、中身の高さを先に取る", () => {
    expect(source).toMatch(/\.shogi-game--side\.shogi-game--short:has\(\.shogi-game__plan-interrupt, \.shogi-game__rook-choice\) \{\s*grid-template-rows: auto auto max-content minmax\(0, 1fr\) auto;/);
  });
  it("問題集の盤は、台詞が横に並ぶ画面を教室と同じ印で見分ける(縦の計算になって盤が潰れていた)", () => {
    expect(read("screens/problems/ShogiProblemSet.vue")).toMatch(/const row = style\.getPropertyValue\("--tutorial-side"\)\.trim\(\) === "1" \|\| style\.flexDirection === "row";/);
  });
  it("読む字の下限は、スマホの縦と横だけで効かせる(タブレットとPCの字は変えない)", () => {
    expect(source).toMatch(/@media \(max-width: 600px\), \(orientation: landscape\) and \(max-height: 560px\) \{\s*\.shogi-game \{ --read-min: 10\.5px; \}/);
    expect(source).not.toMatch(/\n\.shogi-game \{[^}]*--read-min/);
  });
  it("教室の盤の重なりは盤の中で閉じる(「クリア！」の知らせの上に盤が出て「地図へ」が押せなかった)", () => {
    expect(read("screens/school/ShogiTutorial.vue")).toMatch(/\.shogi-tutorial__stage \.shogi-dex__board \{\s*isolation: isolate;/);
  });
  it("問題集は、背の低い画面で判定の札を欄に重ね、盤の大きさを変えない", () => {
    expect(read("screens/problems/ShogiProblemSet.vue")).toMatch(/@media \(max-width: 34rem\) and \(max-height: 700px\) and \(orientation: portrait\) \{[\s\S]*?\.shogi-tutorial__feedback \{\s*position: absolute;/);
  });
  it("竜王戦などの入口と期の結果は、背の低い画面で絵の高さを先に取り、画面ごと送る", () => {
    expect(read("screens/events/ShogiTournament.vue")).toMatch(/\.shogi-tournament__stage--entry,\s*\.shogi-game \.shogi-tournament__stage--result \{\s*grid-template-rows: minmax\(12\.5rem, 1fr\) auto;\s*overflow-y: auto;/);
  });
  it("棋士の1年のカレンダーは、週の行を日の升より縮めない(升が重なって違う週が受け取っていた)", () => {
    const year = read("screens/pro-year/ShogiProYear.vue");
    expect(year).toMatch(/\.pro-year__calendar \{ --pro-day-min: 44px;[^}]*minmax\(min-content, 1fr\)/);
    expect(year).toMatch(/\.pro-year__grid \{[^}]*grid-auto-rows: minmax\(var\(--pro-day-min\), 1fr\);/);
    expect(year).toMatch(/\.pro-year__stage--calendar \{ --tr-mid-min: 34rem; \}/);
    // 横のスマホでは、目標・タブ・中身をまとめて送れる。
    expect(year).toMatch(/\.pro-year__stage:not\(\.pro-year__stage--wide\) \.pro-year__main \{ display: flex;[^}]*overflow-y: auto;/);
    expect(read("screens/pro-year/ProYearResults.vue")).toMatch(/\.pro-results__rows \{ grid-auto-rows: max-content;/);
  });
  // いちばん小さいスマホの盤を広げる(同じ文書の13章)。
  it("背の低いスマホ縦の大会の札は3行。一言・速報は相手の行に重ね、行を増減しない", () => {
    const small = String.raw`\.shogi-game--stack\.shogi-game--narrow\.shogi-game--short`;
    expect(source).toMatch(new RegExp(`${small} \\.shogi-game__stage-band \\.shogi-game__presence-line \\{[^}]*grid-row: 3;[^}]*min-height: 0;`));
    // 出ているあいだは、相手の顔だけを残して、同じ行の中継と名前を隠す。
    expect(source).toMatch(new RegExp(`${small} \\.shogi-game__stage-band:has\\(> \\.shogi-game__presence-line > span\\) > \\.shogi-game__broadcast,`));
    expect(source).toMatch(/\.shogi-game__stage-opponent > :not\(\.shogi-game__opponent-face\)/);
  });
  it("教室は、できたあとの一言の分を課題のあいだに空けておく(正解で盤が縮んでいた)", () => {
    const school = read("screens/school/ShogiTutorial.vue");
    expect(school).toMatch(/shogi-tutorial__feedback--reserve" aria-hidden="true">\{\{ solvedReserveText\(currentStep\)/);
    expect(school).toMatch(/@media \(max-width: 34rem\) and \(max-height: 700px\) and \(orientation: portrait\) \{[\s\S]*?\.shogi-tutorial__tap-row:not\(:has\(\.shogi-tutorial__dex-link\)\) \{\s*position: absolute;/);
  });

  it("読み切り: 閃き・待ったの隣にボタンを置き、読み切り中は助けと助言を1か所で止める(docs/design/read-out-design.md)", () => {
    expect(source).toMatch(/v-if="readOut\.shown\.value"[\s\S]{0,500}data-read-out\s*@click="readOut\.press"/);
    expect(source).toMatch(/if \(readOut\.shown\.value\) count \+= 1;/);
    // 手放した閃きと待ったは、検討では関係ない。
    expect(source).toMatch(/reviewMode\.value \|\| \(hintsRemaining\.value > 0 && !readOut\.spent\.value\)/);
    expect(source).toMatch(/reviewMode\.value \|\| \(undosRemaining\.value > 0 && !readOut\.spent\.value\)/);
    expect(source).toMatch(/if \(advice && readOut\.quiet\.value && advice\.key !== READ_OUT_START_KEY\) return;/);
    // 新しい対局(千日手の指し直しも)ではじめに戻し、保存した対局からは続きから戻す。
    expect(source).toMatch(/function restart\(\) \{[\s\S]*?readOut\.reset\(\);/);
    expect(source).toMatch(/readOut\.restore\(tally\.readOut, plies\);/);
    expect(source).toMatch(/readOut: readOut\.snapshot\(\)/);
    // 詰ませて勝った回数を数えたあと、相手と回戦が次の局に変わる前に記録する。
    expect(source).toMatch(/playFinishEffect\(matchResult, outcome\)\)[\s\S]*?readOut\.finish\(\{[\s\S]*?recordTournamentOutcome\(matchResult\);/);
  });

  it("狙いが見える対局: 決まりの名前でなくpending.sightで出し、読み切りと検討では出さず、閃きの矢印を優先する(docs/design/weekly-festival-design.mdの10章)", () => {
    expect(source).toMatch(/lines: \(\) => \(readOut\.quiet\.value \? 0 : Math\.max\(partnerHelp\.aimLines\.value, matchKind\.value === "tournament" && [^;]*pending\?\.sight === true \? 1 : 0\)\)/);
    expect(source).toMatch(/ready: \(\) => normalizedMode\.value === "cpu" && engineReady\.value && active\.value && !reviewMode\.value/);
    expect(source).toMatch(/boardThreatArrows = computed\(\(\) => \(hintCandidates\.value\.length \? \[\] : aimView\.arrows\.value\.length \? aimView\.arrows\.value/);
    // CPUが指す前に空になる列へ積む。自分が指したら、裏の読みとして止まる。
    expect(source).toMatch(/enqueue: \(task\) => \{ dedicatedCoachQueue = dedicatedCoachQueue/);
    expect(source).toMatch(/async function searchOpponentAim[\s\S]{0,400}assistSearchControl\.run/);
  });

  it("相棒のここぞ: 閃きのボタンから札を出し、答えは助言「なし」でも出す。使った印は対局の控えに入れる(docs/design/partner-help-design.md)", () => {
    expect(source).toMatch(/class="shogi-game__awakening"[\s\S]{0,200}@click="partnerHelp\.press"/);
    expect(source).toMatch(/v-if="partnerHelp\.opened\.value && partnerHelp\.partner\.value"/);
    expect(source).toMatch(/const partnerHelp = usePartnerHelp\(\{\s*partner: \(\) => matchPartnerId\.value,\s*allowed: plainCpuMatch,/);
    expect(source).toMatch(/plainCpuMatch = \(\) => normalizedMode\.value === "cpu" && !reviewMode\.value && !measureMode\.value[\s\S]{0,120}!pairGame\.value/);
    // 助言の順番待ち(助言「なし」では出ない)を通さず、吹き出しに出す。
    expect(source).toMatch(/const activeCoachText = computed\(\(\) => hintText\.value \|\| partnerHelp\.reply\.value\?\.text \|\| guideText\.value\);/);
    expect(source).toMatch(/hints: \(\) => \(readOut\.spent\.value \? 0 : hintsRemaining\.value\)/);
    expect(source).toMatch(/partnerHelp\.restore\(tally\.partnerHelp\);/);
    expect(source).toMatch(/partnerHelp: partnerHelp\.snapshot\(\)/);
    expect(source).toMatch(/function restart\(\) \{[\s\S]*?partnerHelp\.reset\(\);/);
  });
});
