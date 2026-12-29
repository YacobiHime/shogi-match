import { describe, expect, it } from "vitest";
import { appendUsiMove, createGameRecord, enumerateLegalMoves } from "../../board/game-state";
import {
  availableOpeningDefinitions,
  bishopExchangeState,
  chooseAdaptiveOpeningMove,
  filterOpeningCompatibleCandidates,
  inferOpeningRookStyle,
  isOpeningGuideExpired,
  isOpeningPlanComplete,
  isStandaloneOpening,
  matchesMovePositionPrerequisites,
  mirrorUsiMove,
  nextOpeningPlanMove,
  openingDefinitionRookStyle,
  openingCanonicalFollowupCandidates,
  openingDetourArrowCandidates,
  openingUrgentResponse,
  chooseSafeOpeningMove,
  openingFollowupCount,
  openingGuideScoreLossLimit,
  openingGuideRoutineStatus,
  openingPlanBranchMessage,
  openingPlanCandidates,
  openingPlanInterruption,
  openingPlanParallelCandidates,
  openingPlanSteps,
  rangingRookStrategyChoices,
  selectBestOpeningPlan,
  openingStrategyCompletionChoices,
  shouldAbandonOpeningGuide,
  shouldShowOpeningFollowup,
  OPENING_CASTLE_GROUPS,
  OPENING_CASTLES,
  OPENING_GUIDE_ROUTINES,
  OPENING_STRATEGIES,
} from "./opening-guide.mjs";

it("matches AND groups containing OR position alternatives", () => {
  const pieces = new Map([
    ["8b", { color: "white", kind: "R" }],
    ["8e", { color: "white", kind: "P" }],
  ]);
  const conditions = [
    { alternatives: [{ square: "8b", owner: "opponent", kind: "R" }] },
    { alternatives: [
      { square: "8d", owner: "opponent", kind: "P" },
      { square: "8e", owner: "opponent", kind: "P" },
    ] },
  ];
  expect(matchesMovePositionPrerequisites(conditions, { pieceAt: (square) => pieces.get(square) })).toBe(true);
  pieces.delete("8e");
  expect(matchesMovePositionPrerequisites(conditions, { pieceAt: (square) => pieces.get(square) })).toBe(false);
});
import { OPENING_GUIDE_OVERRIDES } from "../../data/opening-guide-overrides.mjs";
import { OPENING_EXPLANATIONS, openingExplanation } from "./opening-explanations.mjs";

function withTurn(sfen, color) {
  const fields = sfen.split(" ");
  fields[1] = color === "black" ? "b" : "w";
  return fields.join(" ");
}

function expectPlanLegal(strategyId, castleId, color, opponentDependent = []) {
  let record = createGameRecord();
  for (const { usi } of openingPlanSteps(strategyId, castleId, color)) {
    record = createGameRecord(withTurn(record.position.sfen, color));
    const applied = appendUsiMove(record, usi);
    if (!applied && opponentDependent.includes(usi)) continue;
    expect(applied, `${color}: ${usi}`).toBe(true);
  }
}

function sfenAfterMoves(moves, color = "black") {
  let record = createGameRecord();
  for (const usi of moves) {
    record = createGameRecord(withTurn(record.position.sfen, color));
    expect(appendUsiMove(record, usi), `${color}: ${usi}`).toBe(true);
  }
  return record.position.sfen;
}

describe("opening guide", () => {
  it.each([
    ["black", ["7g7f", "3c3d", "2g2f", "2b8h+"], "7i8h"],
    ["white", ["7g7f", "3c3d", "8h2b+"], "3a2b"],
    ["black", ["7g7f", "3c3d", "2g2f", "2b8h"], "7i8h"],
    ["white", ["7g7f", "3c3d", "8h2b"], "3a2b"],
  ])("recaptures the opponent's bishop as %s and resumes both Bishop Exchange plans", (color, prefix, recapture) => {
    const record = createGameRecord();
    for (const usi of prefix) expect(appendUsiMove(record, usi), usi).toBe(true);
    const own = prefix.filter((_, index) => (index % 2 === 0) === (color === "black"));
    const opponent = prefix.filter((_, index) => (index % 2 === 0) !== (color === "black"));
    expect(bishopExchangeState(record.position.sfen, color)).toBe("awaiting-recapture");
    for (const strategyId of ["kakugawari-koshikake-gin", "kakugawari-45-knight"]) {
      expect(openingGuideRoutineStatus({
        strategyId, color, playedMoves: own, legalMoves: [recapture],
        currentSfen: record.position.sfen,
      })).toMatchObject({ status: "active", candidates: [{ usi: recapture }] });
      expect(openingPlanInterruption({
        strategyId, color, playedMoves: own, opponentMoves: opponent,
        moveHistory: prefix, currentSfen: record.position.sfen,
      })).toBeNull();
    }
    expect(appendUsiMove(record, recapture)).toBe(true);
    expect(bishopExchangeState(record.position.sfen, color)).toBe("exchanged");
    expect(openingGuideRoutineStatus({
      strategyId: "kakugawari-koshikake-gin", color,
      playedMoves: [...own, recapture], currentSfen: record.position.sfen,
    }).status).toBe("complete");
    const pawn = color === "black" ? "2f2e" : "8c8d";
    for (const strategyId of ["kakugawari-koshikake-gin", "kakugawari-45-knight"]) {
      expect(nextOpeningPlanMove({
        strategyId, color, playedMoves: [...own, recapture],
        legalMoves: [pawn], currentSfen: record.position.sfen,
      })?.usi).toBe(pawn);
    }
  });

  it("completes the black Bishop Exchange silver plan after an opponent initiated exchange", () => {
    const line = [
      "7g7f", "3c3d", "2g2f", "2b8h+", "7i8h", "8c8d", "2f2e", "4a3b",
      "6i7h", "6a5b", "4g4f", "5c5d", "3i4h", "6c6d", "4h4g", "7c7d", "4g5f",
    ];
    const record = createGameRecord();
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
    expect(isOpeningPlanComplete({
      strategyId: "kakugawari-koshikake-gin", color: "black",
      playedMoves: line.filter((_, index) => index % 2 === 0),
      opponentMoves: line.filter((_, index) => index % 2 === 1),
      currentSfen: record.position.sfen,
      // 一体型の内蔵囲い（6八玉・4八金・2九飛）は別に判定する。
      completedPhases: { castle: true },
    })).toBe(true);
  });

  it.each([
    ["black", ["7g7f", "3c3d", "8h7g", "8c8d", "7i8h", "2b7g+"], "8h7g"],
    ["white", ["7g7f", "3c3d", "8h7g", "2b3c", "2g2f", "3a2b", "7g3c+"], "2b3c"],
  ])("continues a Bishop Exchange after the opponent promotes into the prepared camp as %s", (color, line, recapture) => {
    const record = createGameRecord();
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
    expect(bishopExchangeState(record.position.sfen, color)).toBe("awaiting-recapture");
    expect(openingGuideRoutineStatus({
      strategyId: "kakugawari-koshikake-gin", color,
      playedMoves: line.filter((_, index) => (index % 2 === 0) === (color === "black")),
      legalMoves: [recapture], currentSfen: record.position.sfen,
    })).toMatchObject({ status: "active", candidates: [{ usi: recapture }] });
    expect(openingPlanInterruption({
      strategyId: "kakugawari-koshikake-gin", color,
      playedMoves: line.filter((_, index) => (index % 2 === 0) === (color === "black")),
      opponentMoves: line.filter((_, index) => (index % 2 === 0) !== (color === "black")),
      moveHistory: line, legalMoves: [recapture], currentSfen: record.position.sfen,
    })).toBeNull();
    expect(appendUsiMove(record, recapture)).toBe(true);
    expect(bishopExchangeState(record.position.sfen, color)).toBe("exchanged");
  });

  it("keeps a bishop on 3c as a reachable exchange target", () => {
    const line = ["7g7f", "3c3d", "2g2f", "2b3c"];
    const record = createGameRecord();
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
    expect(openingGuideRoutineStatus({
      strategyId: "kakugawari-koshikake-gin", color: "black",
      playedMoves: ["7g7f", "2g2f"], legalMoves: ["8h3c+"],
      currentSfen: record.position.sfen,
    })).toMatchObject({ status: "active", candidates: [{ usi: "8h3c+" }] });
  });

  it("completes the 4e Knight plan without requiring an own bishop capture", () => {
    const line = [
      "7g7f", "3c3d", "2g2f", "2b8h+", "7i8h", "8c8d", "2f2e", "4a3b",
      "4g4f", "6a5b", "3g3f", "5c5d", "2i3g", "6c6d", "3g4e",
    ];
    const record = createGameRecord();
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
    expect(isOpeningPlanComplete({
      strategyId: "kakugawari-45-knight", color: "black",
      playedMoves: line.filter((_, index) => index % 2 === 0),
      opponentMoves: line.filter((_, index) => index % 2 === 1),
      currentSfen: record.position.sfen,
    })).toBe(true);
  });

  it.each([
    ["kakugawari-koshikake-gin", ["8c8d", "8d8e", "4a3b", "6c6d", "7a6b", "6b6c", "6c5d"]],
    ["kakugawari-45-knight", ["8c8d", "8d8e", "6c6d", "7c7d", "8a7c", "7c6e"]],
  ])("completes %s as White after Black exchanges bishops", (strategyId, continuation) => {
    let record = createGameRecord();
    for (const usi of ["7g7f", "3c3d", "8h2b+", "3a2b"]) {
      expect(appendUsiMove(record, usi), usi).toBe(true);
    }
    const playedMoves = ["3c3d", "3a2b"];
    for (const usi of continuation) {
      record = createGameRecord(withTurn(record.position.sfen, "white"));
      expect(appendUsiMove(record, usi), `${strategyId}: ${usi}`).toBe(true);
      playedMoves.push(usi);
    }
    expect(isOpeningPlanComplete({
      strategyId, color: "white", playedMoves,
      opponentMoves: ["7g7f", "8h2b+"], currentSfen: record.position.sfen,
      completedPhases: { castle: true },
    })).toBe(true);
  });

  it("continues every production override Bishop Exchange plan after the opponent exchanges", async () => {
    const original = process.env.VITEST;
    process.env.VITEST = "false";
    let production;
    try {
      production = await import("./opening-guide.mjs?production-bishop-exchange");
    } finally {
      process.env.VITEST = original;
    }
    const plans = [
      ["kakugawari", ["8h7g"]],
      ["kakugawari-koshikake-gin", [
        "8h7g", "6i7h", "3i4h", "3g3f", "2i3g", "2h2i",
        "4g4f", "4h4g", "4i4h", "5i6h", "4g5f",
      ]],
      ["kakugawari-45-knight", [
        "8h7g", "3i4h", "4g4f", "3g3f", "2i3g", "3g4e",
      ]],
    ];
    for (const color of ["black", "white"]) {
      const opening = createGameRecord();
      const prefix = color === "black"
        ? ["7g7f", "3c3d", "2g2f", "2b8h+", "7i8h"]
        : ["7g7f", "3c3d", "2g2f", "8c8d", "8h2b+", "3a2b"];
      for (const usi of prefix) expect(appendUsiMove(opening, usi), usi).toBe(true);
      const convert = color === "white" ? mirrorUsiMove : (move) => move;
      for (const [strategyId, continuation] of plans) {
        const definition = production.OPENING_STRATEGIES.find(({ id }) => id === strategyId);
        expect(definition.blackMoves[0]).toBe("@kakugawari");
        expect(definition.completionRequiresBishopExchange).toBe(true);
        expect(definition.completionRequiredMoves ?? []).not.toContain("8h2b+");
        let record = createGameRecord(opening.position.sfen);
        const playedMoves = ["7g7f", "2g2f", "7i8h"].map(convert);
        for (const move of continuation) {
          const usi = convert(move);
          record = createGameRecord(withTurn(record.position.sfen, color));
          expect(appendUsiMove(record, usi), `${color} ${strategyId}: ${usi}`).toBe(true);
          playedMoves.push(usi);
        }
        expect(production.isOpeningPlanComplete({
          strategyId, color, playedMoves,
          opponentMoves: prefix.filter((_, index) => (index % 2 === 0) !== (color === "black")),
          currentSfen: record.position.sfen,
        }), `${color} ${strategyId}`).toBe(true);
      }
    }
  });
  it("keeps preparing Kakugawari until the opponent opens the bishop diagonal", () => {
    const strategy = OPENING_STRATEGIES.find(({ id }) => id === "kakugawari-koshikake-gin");
    const routine = OPENING_GUIDE_ROUTINES.find(({ token }) => token === "@kakugawari");
    expect(routine?.previewMoves).toEqual(["7g7f", "3c3d", "8h2b+", "3a2b"]);
    expect(strategy.blackMoves[0]).toBe("@kakugawari");

    expect(nextOpeningPlanMove({
      strategyId: strategy.id,
      color: "black",
      playedMoves: [],
      legalMoves: ["7g7f", "2g2f"],
      currentSfen: createGameRecord().position.sfen,
    })?.usi).toBe("7g7f");

    const waiting = createGameRecord();
    for (const usi of ["7g7f", "8c8d"]) expect(appendUsiMove(waiting, usi), usi).toBe(true);
    expect(nextOpeningPlanMove({
      strategyId: strategy.id,
      color: "black",
      playedMoves: ["7g7f"],
      moveHistory: ["7g7f", "8c8d"],
      legalMoves: ["2g2f"],
      currentSfen: waiting.position.sfen,
    })?.usi).toBe("2g2f");
    expect(openingPlanInterruption({
      strategyId: strategy.id,
      color: "black",
      playedMoves: ["7g7f"],
      moveHistory: ["7g7f", "8c8d"],
      currentSfen: waiting.position.sfen,
    })).toBeNull();

    const openedLater = createGameRecord();
    for (const usi of ["7g7f", "8c8d", "2g2f", "3c3d"]) {
      expect(appendUsiMove(openedLater, usi), usi).toBe(true);
    }
    expect(nextOpeningPlanMove({
      strategyId: strategy.id,
      color: "black",
      playedMoves: ["7g7f", "2g2f"],
      moveHistory: ["7g7f", "8c8d", "2g2f", "3c3d"],
      legalMoves: ["8h2b+", "2f2e"],
      currentSfen: openedLater.position.sfen,
    })?.usi).toBe("8h2b+");
    expect(openingPlanInterruption({
      strategyId: strategy.id,
      color: "black",
      playedMoves: ["7g7f", "2g2f"],
      moveHistory: ["7g7f", "8c8d", "2g2f", "3c3d"],
      currentSfen: openedLater.position.sfen,
    })).toBeNull();

    const whiteExchange = createGameRecord();
    for (const usi of ["2g2f", "3c3d", "7g7f"]) {
      expect(appendUsiMove(whiteExchange, usi), usi).toBe(true);
    }
    expect(nextOpeningPlanMove({
      strategyId: strategy.id,
      color: "white",
      playedMoves: ["3c3d"],
      moveHistory: ["2g2f", "3c3d", "7g7f"],
      legalMoves: ["2b8h+", "8c8d"],
      currentSfen: whiteExchange.position.sfen,
    })?.usi).toBe("2b8h+");
  });

  it("plays remaining setup moves after an immediate exchange", () => {
    const exchanged = createGameRecord();
    const line = ["7g7f", "3c3d", "8h2b+", "3a2b", "7i8h"];
    for (const usi of line) expect(appendUsiMove(exchanged, usi), usi).toBe(true);

    expect(nextOpeningPlanMove({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: ["7g7f", "8h2b+", "7i8h"],
      moveHistory: line,
      legalMoves: ["2g2f", "4g4f"],
      currentSfen: exchanged.position.sfen,
    })?.usi).toBe("2g2f");
  });

  it("skips waiting moves already played before the exchange", () => {
    const exchanged = createGameRecord();
    const line = [
      "7g7f", "8c8d", "2g2f", "4a3b", "2f2e", "6a5b",
      "6i7h", "3c3d", "8h2b+", "3a2b", "7i8h",
    ];
    for (const usi of line) expect(appendUsiMove(exchanged, usi), usi).toBe(true);

    expect(nextOpeningPlanMove({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: ["7g7f", "2g2f", "2f2e", "6i7h", "8h2b+", "7i8h"],
      moveHistory: line,
      legalMoves: ["4g4f"],
      currentSfen: exchanged.position.sfen,
    })?.usi).toBe("4g4f");
  });

  it("answers an eighth-file pawn push before exchanging bishops from 7g", () => {
    const line = ["7g7f", "8c8d", "2g2f", "8d8e"];
    const defended = createGameRecord();
    for (const usi of line) expect(appendUsiMove(defended, usi), usi).toBe(true);
    expect(openingGuideRoutineStatus({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: ["7g7f", "2g2f"],
      legalMoves: ["8h7g", "2f2e"],
      currentSfen: defended.position.sfen,
    }).candidates[0]?.usi).toBe("8h7g");

    const prepared = createGameRecord();
    const preparedLine = [...line, "8h7g", "4a3b"];
    for (const usi of preparedLine) expect(appendUsiMove(prepared, usi), usi).toBe(true);
    expect(nextOpeningPlanMove({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: ["7g7f", "2g2f", "8h7g"],
      legalMoves: ["7i8h", "2f2e"],
      currentSfen: prepared.position.sfen,
    })?.usi).toBe("7i8h");

    expect(appendUsiMove(prepared, "7i8h")).toBe(true);
    expect(appendUsiMove(prepared, "3c3d")).toBe(true);
    expect(nextOpeningPlanMove({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: ["7g7f", "2g2f", "8h7g", "7i8h"],
      legalMoves: ["7g2b+", "2f2e"],
      currentSfen: prepared.position.sfen,
    })?.usi).toBe("7g2b+");
  });

  it("abandons the Kakugawari routine after all waiting moves are exhausted", () => {
    const playedMoves = ["7g7f", "2g2f", "2f2e", "6i7h"];
    expect(openingPlanInterruption({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves,
      currentSfen: sfenAfterMoves(playedMoves),
    })).toMatchObject({
      requiresReselection: true,
      clearStrategy: true,
      message: expect.stringContaining("角換わり手順はここまで"),
    });
  });

  it("starts a fresh guidance window when a reachable plan is selected late", () => {
    expect(isOpeningGuideExpired(39, 30, 40)).toBe(false);
    expect(isOpeningGuideExpired(40, 30, 40)).toBe(false);
    expect(isOpeningGuideExpired(97, 90, 40)).toBe(false);
  });

  it("also retains the per-selection limit for nonstandard starting positions", () => {
    expect(isOpeningGuideExpired(39, 0, 40)).toBe(false);
    expect(isOpeningGuideExpired(50, 10, 40)).toBe(true);
    expect(isOpeningGuideExpired(97, 57, 40)).toBe(true);
  });

  it("abandons an opening plan after three followed detours", () => {
    expect(shouldAbandonOpeningGuide(2)).toBe(false);
    expect(shouldAbandonOpeningGuide(3)).toBe(true);
    expect(shouldAbandonOpeningGuide(4)).toBe(true);
  });

  it("shows completion followups only for a completed strategy without a castle", () => {
    expect(shouldShowOpeningFollowup({
      strategyId: "bougin",
      planComplete: true,
    })).toBe(true);
    expect(shouldShowOpeningFollowup({
      castleId: "minogakoi",
      planComplete: true,
    })).toBe(false);
    expect(shouldShowOpeningFollowup({
      strategyId: "bougin",
      castleId: "nakazumai",
      planComplete: true,
    })).toBe(false);
    expect(shouldShowOpeningFollowup({
      strategyId: "bougin",
      planComplete: true,
      planExpired: true,
    })).toBe(false);
  });

  it("has an explanation for every selectable strategy", () => {
    for (const { id } of OPENING_STRATEGIES) {
      expect(openingExplanation(id)).toMatchObject({
        overview: expect.any(String),
        aim: expect.any(String),
        castles: expect.any(String),
        tip: expect.any(String),
        caution: expect.any(String),
      });
    }
  });

  it("has an explanation for every castle", () => {
    // テストでは定跡エディターの追加分（無敵囲いなど）を読み込まないので、その解説は追加分のIDとして確かめる。
    const builtInIds = [...OPENING_STRATEGIES, ...OPENING_CASTLES].map(({ id }) => id);
    const editorOnlyIds = Object.values(OPENING_GUIDE_OVERRIDES).map(({ id }) => id)
      .filter((id) => !builtInIds.includes(id));
    const explained = Object.keys(OPENING_EXPLANATIONS);
    expect(explained.filter((id) => builtInIds.includes(id)).sort()).toEqual([...builtInIds].sort());
    expect(explained.filter((id) => !builtInIds.includes(id)).every((id) => editorOnlyIds.includes(id))).toBe(true);
    expect(openingExplanation("muteki")).toMatchObject({ overview: expect.stringContaining("ネタ") });
    expect(openingExplanation("renmei-mino")).toMatchObject({ overview: expect.stringContaining("ネタ") });
    for (const { id } of OPENING_CASTLES) {
      expect(openingExplanation(id)).toMatchObject({
        overview: expect.any(String),
        weakness: expect.any(String),
        development: expect.any(String),
        compatibleStrategies: expect.any(String),
      });
    }
  });

  it("classifies every castle as static-rook, ranging-rook, or dual-use", () => {
    const groups = Object.groupBy(OPENING_CASTLES, ({ id }) => (
      openingDefinitionRookStyle(id, "castle") ?? "both"
    ));
    expect(groups.static?.map(({ label }) => label)).toEqual([
      "舟囲い", "箱入り娘", "早囲い", "金矢倉", "土居矢倉", "菊水矢倉", "エルモ囲い",
      "雁木", "左美濃", "天守閣美濃", "居飛車穴熊", "松尾流穴熊",
      "右玉", "大隅囲い", "中住まい", "中原囲い", "カニ囲い",
      "銀冠穴熊", "ビッグ4", "矢倉穴熊", "居飛車銀冠", "菱矢倉", "銀立ち矢倉", "天野矢倉", "ボナンザ囲い",
    ]);
    expect(groups.ranging?.map(({ label }) => label)).toEqual([
      "片美濃", "本美濃", "高美濃", "ダイヤモンド美濃", "連盟美濃",
      "振り飛車銀冠", "振り飛車穴熊", "振り飛車エルモ",
      "金無双", "片金無双", "右矢倉",
      "片銀冠", "四枚美濃", "早美濃", "木村美濃",
    ]);
    expect(groups.both?.map(({ label }) => label)).toEqual(["ミレニアム"]);
  });

  it("classifies every castle by family, contexts, and a visible menu group", () => {
    const menuGroupIds = new Set(OPENING_CASTLE_GROUPS.map(({ id }) => id));
    expect(OPENING_CASTLES.every(({ family, contexts, menuGroup }) => (
      typeof family === "string"
      && Array.isArray(contexts)
      && contexts.length > 0
      && menuGroupIds.has(menuGroup)
    ))).toBe(true);
    expect(OPENING_CASTLES.find(({ id }) => id === "mino")).toMatchObject({
      label: "本美濃",
      family: "mino",
      contexts: ["anti-static-ranging", "double-ranging"],
      menuGroup: "ranging-mino",
    });
    expect(OPENING_CASTLES.find(({ id }) => id === "right-yagura")).toMatchObject({
      family: "yagura",
      contexts: ["double-ranging"],
      menuGroup: "double-ranging",
    });
  });

  it("offers basic rook destinations only for Ranging Rook castles", () => {
    expect(rangingRookStrategyChoices("half-mino").map(({ id }) => id)).toEqual([
      "shiken", "sangen", "nakabisha", "mukai",
    ]);
    expect(rangingRookStrategyChoices("mino", ["shiken", "sangen"]).map(({ id }) => id))
      .toEqual(["shiken", "sangen"]);
    expect(rangingRookStrategyChoices("right-yagura").map(({ id }) => id))
      .toEqual(["mukai"]);
    expect(rangingRookStrategyChoices("funagakoi")).toEqual([]);
  });

  it("offers configured continuations after completing Static Rook", () => {
    expect(openingStrategyCompletionChoices("ibisha").map(({ id }) => id)).toEqual([
      "bougin", "hayaguri-gin", "koshikake-gin",
    ]);
    expect(openingStrategyCompletionChoices("ibisha", ["bougin", "koshikake-gin"])
      .map(({ id }) => id)).toEqual(["bougin", "koshikake-gin"]);
    expect(openingStrategyCompletionChoices("shiken")).toEqual([]);
  });

  it.each(["shiken", "sangen", "nakabisha", "mukai"])(
    "builds Half Mino after selecting the %s rook destination",
    (strategyId) => {
      expectPlanLegal(strategyId, "half-mino", "black");
      expectPlanLegal(strategyId, "half-mino", "white");
    },
  );

  it("does not move a Third-file Rook back to the fourth file while building Mino", () => {
    const moves = openingPlanSteps("sangen", "mino").map(({ usi }) => usi);
    expect(moves).toContain("2h7h");
    expect(moves).not.toContain("2h6h");
    expectPlanLegal("sangen", "mino", "black");
  });

  it("places every strategy in an opening family for the guide menu", () => {
    expect(OPENING_STRATEGIES.every(({ family }) =>
      ["ibisha", "aigakari", "yokofudori", "yagura", "kakugawari", "gangi", "anti-ranging", "shiken", "sangen", "nakabisha", "mukai", "special"].includes(family)
    )).toBe(true);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "shiken").map(({ label }) => label))
      .toEqual(["ノーマル四間飛車", "藤井システム"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "sangen").map(({ label }) => label))
      .toEqual(["ノーマル三間飛車", "早石田", "新鬼殺し", "7八飛戦法", "2手目3二飛戦法"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "nakabisha").map(({ label }) => label))
      .toEqual(["原始中飛車", "ゴキゲン中飛車", "端角中飛車"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "ibisha").map(({ label }) => label))
      .toEqual(["居飛車", "棒銀", "早繰り銀", "腰掛け銀"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "kakugawari").map(({ label }) => label))
      .toEqual(["角換わり", "角換わり腰掛け銀", "角換わり4五桂速攻"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "aigakari").map(({ label }) => label))
      .toEqual(["相掛かり", "ひねり飛車"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "yokofudori").map(({ label }) => label))
      .toEqual(["横歩取り", "横歩取り3三角型", "横歩取り青野流"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "yagura").map(({ label }) => label))
      .toEqual(["矢倉戦法", "雀刺し", "矢倉3七銀", "森下システム"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "gangi").map(({ label }) => label))
      .toEqual(["雁木戦法", "雁木右四間"]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "special").map(({ label }) => label))
      .toEqual([
        "やばボーズ流", "鬼殺し", "筋違い角", "角頭歩戦法",
        "アヒル囲い", "パックマン", "嬉野流",
      ]);
    expect(OPENING_STRATEGIES.filter(({ family }) => family === "anti-ranging").map(({ label }) => label))
      .toEqual(["右四間飛車", "右四間飛車エルモ囲い", "袖飛車", "地下鉄飛車", "鳥刺し"]);
    expect(OPENING_STRATEGIES.find(({ id }) => id === "ibisha")?.guideSelectable).toBe(true);
    expect(OPENING_STRATEGIES.filter(({ guideSelectable }) => guideSelectable === false).map(({ id }) => id))
      .toEqual([
        "aigakari", "yokofudori", "gangi-strategy", "kakugawari",
        "yagura-strategy", "hayaguri-gin", "koshikake-gin",
      ]);
  });

  it("does not complete a contextual silver strategy without its base opening", () => {
    expect(isOpeningPlanComplete({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: ["7g7f", "2g2f", "2f2e", "4g4f", "3i4h", "4h4g", "4g5f"],
    })).toBe(false);
    expect(isOpeningPlanComplete({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: [
        "7g7f", "2g2f", "2f2e", "6i7h", "8h2b+", "7i8h",
        "4g4f", "3i4h", "4h4g", "4g5f",
      ],
      completedPhases: { castle: true },
    })).toBe(true);
  });

  it("guides the left silver to 8h immediately after a Bishop Exchange", () => {
    expect(nextOpeningPlanMove({
      strategyId: "kakugawari-koshikake-gin",
      playedMoves: ["7g7f", "2g2f", "2f2e", "8h2b+"],
      legalMoves: ["7i8h", "4g4f", "3i4h"],
    })).toEqual({ usi: "7i8h", phase: "strategy" });
  });

  it("keeps an AI detour from moving the piece or occupying the square needed next", () => {
    expect(filterOpeningCompatibleCandidates({
      plannedMoves: [{ usi: "5i6h", phase: "castle" }],
      candidates: [
        { rank: 1, move: "5i4h" },
        { rank: 2, move: "4g4f" },
        { rank: 3, move: "7g6h" },
        { rank: 4, move: "5i6h" },
      ],
    }).map(({ move }) => move)).toEqual(["4g4f", "5i6h"]);
  });

  it("uses the researched Doi and Kikusui Fortress shapes", () => {
    expect(OPENING_CASTLES.find(({ id }) => id === "doi-yagura")?.completionSquares).toEqual([
      ["7h", "K"], ["7g", "S"], ["6g", "G"], ["5h", "G"],
    ]);
    expect(OPENING_CASTLES.find(({ id }) => id === "kikusui-yagura")?.completionSquares).toEqual([
      ["8i", "K"], ["8h", "S"], ["7h", "G"], ["7g", "N"], ["6g", "G"],
    ]);
  });

  it("uses the researched Ureshino, Bird Spear, and Bishop Exchange 4e Knight skeletons", () => {
    expect(openingPlanSteps("ureshino", "").map(({ usi }) => usi)).toEqual([
      "7i6h", "5g5f", "6h5g",
    ]);
    expect(openingPlanSteps("torizashi", "").map(({ usi }) => usi)).toEqual([
      "5g5f", "7i6h", "6h5g", "8h7i", "5g4f",
    ]);
    expect(openingPlanSteps("kakugawari-45-knight", "").map(({ usi }) => usi)).toContain("7i8h");
  });

  it("offers Yababozu to Black after White opens the bishop diagonal", () => {
    const yababozu = OPENING_STRATEGIES.find(({ id }) => id === "yababozu");
    expect(availableOpeningDefinitions({
      definitions: [yababozu],
      kind: "strategy",
      color: "black",
      playedMoves: ["7g7f"],
      moveHistory: ["7g7f", "3c3d"],
      legalMoves: ["8h2b+"],
    }).map(({ id }) => id)).toEqual(["yababozu"]);
    expect(availableOpeningDefinitions({
      definitions: [yababozu],
      kind: "strategy",
      color: "black",
      playedMoves: ["7g7f"],
      moveHistory: ["7g7f", "8c8d"],
      legalMoves: ["2g2f"],
    })).toEqual([]);
  });

  it("requires White to recapture with the silver before Black continues Yababozu", () => {
    const yababozu = OPENING_STRATEGIES.find(({ id }) => id === "yababozu");
    const common = {
      definitions: [yababozu],
      kind: "strategy",
      color: "black",
      playedMoves: ["7g7f", "8h2b+"],
      legalMoves: ["6i7h"],
    };
    expect(availableOpeningDefinitions({
      ...common,
      moveHistory: ["7g7f", "3c3d", "8h2b+", "8b2b"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      ...common,
      moveHistory: ["7g7f", "3c3d", "8h2b+", "3a2b"],
    }).map(({ id }) => id)).toEqual(["yababozu"]);
  });

  it("guides Black through the complete Yababozu shape in a legal game", () => {
    const record = createGameRecord();
    const blackMoves = [
      "7g7f", "8h2b+", "6i7h", "7i6h", "6g6f", "6h6g",
      "2h6h", "5i4h", "4h3h", "8i7g", "6h6i",
    ];
    const whiteMoves = [
      "3c3d", "3a2b", "9c9d", "1c1d", "7a7b", "5a4b", "4b3b", "6a5b", "9d9e", "1d1e",
    ];
    const moveHistory = [];
    blackMoves.forEach((expected, index) => {
      const candidates = openingPlanCandidates({
        strategyId: "yababozu",
        color: "black",
        playedMoves: moveHistory.filter((_, ply) => ply % 2 === 0),
        opponentMoves: moveHistory.filter((_, ply) => ply % 2 === 1),
        moveHistory,
        legalMoves: enumerateLegalMoves(record.position).map(({ usi }) => usi),
        currentSfen: record.position.sfen,
      }).map(({ usi }) => usi);
      expect(candidates, `black ${index + 1}`).toContain(expected);
      expect(appendUsiMove(record, expected), expected).toBe(true);
      moveHistory.push(expected);
      const reply = whiteMoves[index];
      if (!reply) return;
      expect(appendUsiMove(record, reply), reply).toBe(true);
      moveHistory.push(reply);
    });
    expect(isOpeningPlanComplete({
      strategyId: "yababozu",
      color: "black",
      playedMoves: blackMoves,
      currentSfen: record.position.sfen,
    })).toBe(true);
  });

  it("guides a promoting bishop exchange from a real position", () => {
    const record = createGameRecord();
    for (const usi of ["7g7f", "3c3d", "2g2f"]) expect(appendUsiMove(record, usi), usi).toBe(true);
    expect(openingPlanCandidates({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["3c3d"],
      opponentMoves: ["7g7f", "2g2f"],
      moveHistory: ["7g7f", "3c3d", "2g2f"],
      legalMoves: enumerateLegalMoves(record.position).map(({ usi }) => usi),
      currentSfen: record.position.sfen,
    }).map(({ usi }) => usi)).toContain("2b8h+");
  });

  it("keeps Yababozu available to White after Black opens the bishop diagonal", () => {
    const yababozu = OPENING_STRATEGIES.find(({ id }) => id === "yababozu");
    expect(availableOpeningDefinitions({
      definitions: [yababozu],
      kind: "strategy",
      color: "white",
      moveHistory: ["7g7f"],
      legalMoves: ["3c3d"],
    }).map(({ id }) => id)).toEqual(["yababozu"]);
    expect(availableOpeningDefinitions({
      definitions: [yababozu],
      kind: "strategy",
      color: "white",
      moveHistory: ["2g2f"],
      legalMoves: ["3c3d"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      definitions: [yababozu],
      kind: "strategy",
      color: "black",
      moveHistory: ["7g7f"],
      legalMoves: ["7g7f"],
    })).toEqual([]);
  });

  it("requires Black to recapture the exchanged bishop before continuing Yababozu", () => {
    const yababozu = OPENING_STRATEGIES.find(({ id }) => id === "yababozu");
    const common = {
      definitions: [yababozu],
      kind: "strategy",
      color: "white",
      playedMoves: ["3c3d", "2b8h+"],
      legalMoves: ["4a3b"],
    };
    expect(availableOpeningDefinitions({
      ...common,
      moveHistory: ["7g7f", "3c3d", "2g2f", "2b8h+", "2f2e"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      ...common,
      moveHistory: ["7g7f", "3c3d", "2g2f", "2b8h+", "7i8h"],
    }).map(({ id }) => id)).toEqual(["yababozu"]);
  });

  it("recognizes Static Rook commitment from the rook pawn, 4h silver, or bishop exchange", () => {
    expect(inferOpeningRookStyle({ playedMoves: ["2g2f"] })).toBe("static");
    expect(inferOpeningRookStyle({ playedMoves: ["7g7f", "3i4h"] })).toBe("static");
    expect(inferOpeningRookStyle({ playedMoves: ["7g7f", "8h2b+"] })).toBe("static");
    expect(inferOpeningRookStyle({ color: "white", playedMoves: ["8c8d"] })).toBe("static");
  });

  it("recognizes Ranging Rook commitment after moving the rook off its home file", () => {
    expect(inferOpeningRookStyle({ playedMoves: ["7g7f", "2h6h"] })).toBe("ranging");
    expect(inferOpeningRookStyle({ color: "white", playedMoves: ["3c3d", "8b4b"] }))
      .toBe("ranging");
  });

  it("keeps Right Fourth-file Rook in the Static Rook family", () => {
    expect(inferOpeningRookStyle({ playedMoves: ["4g4f", "2h4h"] })).toBe("static");
    expect(inferOpeningRookStyle({ color: "white", playedMoves: ["6c6d", "8b6b"] }))
      .toBe("static");
  });

  it("hides Ranging Rook castles and strategies after Static Rook commitment", () => {
    expect(availableOpeningDefinitions({
      definitions: OPENING_CASTLES.filter(({ id }) => ["mino", "yagura"].includes(id)),
      kind: "castle",
      rookStyle: "static",
      legalMoves: ["2h6h", "7g7f"],
    }).map(({ id }) => id)).toEqual(["yagura"]);
    expect(availableOpeningDefinitions({
      definitions: OPENING_STRATEGIES.filter(({ id }) => ["shiken", "bougin"].includes(id)),
      kind: "strategy",
      rookStyle: "static",
      legalMoves: ["2h6h", "2g2f"],
    }).map(({ id }) => id)).toEqual(["bougin"]);
  });

  it("hides Static Rook castles and strategies after Ranging Rook commitment", () => {
    expect(availableOpeningDefinitions({
      definitions: OPENING_CASTLES.filter(({ id }) => ["mino", "yagura"].includes(id)),
      kind: "castle",
      rookStyle: "ranging",
      legalMoves: ["2h6h", "7g7f"],
    }).map(({ id }) => id)).toEqual(["mino"]);
    expect(availableOpeningDefinitions({
      definitions: OPENING_STRATEGIES.filter(({ id }) => ["shiken", "bougin"].includes(id)),
      kind: "strategy",
      rookStyle: "ranging",
      legalMoves: ["2h6h", "2g2f"],
    }).map(({ id }) => id)).toEqual(["shiken"]);
  });

  it("offers reachable White-side castles from a partially built Ranging Rook position", () => {
    const definitions = OPENING_CASTLES.filter(({ id }) => (
      ["furibisha-elmo", "half-mino", "osumi"].includes(id)
    ));
    expect(availableOpeningDefinitions({
      definitions,
      kind: "castle",
      color: "white",
      rookStyle: "ranging",
      playedMoves: ["3c3d", "4c4d", "8b4b", "5a6b", "6b7b"],
      moveHistory: Array.from({ length: 44 }, (_, index) => `move-${index}`),
      legalMoves: ["7a6b", "7b8b", "6a6b"],
    }).map(({ id }) => id)).toEqual(["half-mino", "furibisha-elmo"]);
  });

  it("shows Pacman only to White after Black opens the bishop diagonal", () => {
    const pacman = OPENING_STRATEGIES.find(({ id }) => id === "pacman");
    expect(availableOpeningDefinitions({
      definitions: [pacman],
      kind: "strategy",
      color: "white",
      moveHistory: ["7g7f"],
      legalMoves: ["4c4d"],
    }).map(({ id }) => id)).toEqual(["pacman"]);
    expect(availableOpeningDefinitions({
      definitions: [pacman],
      kind: "strategy",
      color: "white",
      moveHistory: ["2g2f"],
      legalMoves: ["4c4d"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      definitions: [pacman],
      kind: "strategy",
      color: "black",
      legalMoves: ["6g6f"],
    })).toEqual([]);
  });

  it("offers first-move and reply-dependent surprise openings only in their exact window", () => {
    const sujichigai = OPENING_STRATEGIES.find(({ id }) => id === "sujichigai-kaku");
    const first78 = OPENING_STRATEGIES.find(({ id }) => id === "first-78-rook");
    const second32 = OPENING_STRATEGIES.find(({ id }) => id === "second-32-rook");
    expect(availableOpeningDefinitions({
      definitions: [sujichigai], kind: "strategy", color: "black",
      playedMoves: ["7g7f"], moveHistory: ["7g7f", "3c3d"], legalMoves: ["8h2b+"],
    }).map(({ id }) => id)).toEqual(["sujichigai-kaku"]);
    expect(availableOpeningDefinitions({
      definitions: [sujichigai], kind: "strategy", color: "black",
      playedMoves: ["7g7f"], moveHistory: ["7g7f", "8c8d"], legalMoves: ["8h2b+"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      definitions: [first78], kind: "strategy", color: "black",
      moveHistory: [], legalMoves: ["2h7h"],
    }).map(({ id }) => id)).toEqual(["first-78-rook"]);
    expect(availableOpeningDefinitions({
      definitions: [first78], kind: "strategy", color: "black",
      moveHistory: ["7g7f", "3c3d"], legalMoves: ["2h7h"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      definitions: [first78], kind: "strategy", color: "black",
      playedMoves: ["7g7f"], moveHistory: ["7g7f", "3c3d"], legalMoves: ["2h7h"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      definitions: [second32], kind: "strategy", color: "white",
      moveHistory: ["7g7f"], legalMoves: ["8b3b"],
    }).map(({ id }) => id)).toEqual(["second-32-rook"]);
  });

  it("hides an opening whose remaining planned moves cannot be played", () => {
    const shiken = OPENING_STRATEGIES.find(({ id }) => id === "shiken");
    expect(availableOpeningDefinitions({
      definitions: [shiken],
      kind: "strategy",
      color: "black",
      legalMoves: ["2g2f", "5g5f"],
    })).toEqual([]);
  });

  it("stops Pacman guidance when the offered pawn is not captured", () => {
    const pacman = OPENING_STRATEGIES.find(({ id }) => id === "pacman");
    expect(availableOpeningDefinitions({
      definitions: [pacman],
      kind: "strategy",
      color: "white",
      playedMoves: ["4c4d"],
      moveHistory: ["7g7f", "4c4d", "2g2f"],
      legalMoves: ["8b4b"],
    })).toEqual([]);
    expect(availableOpeningDefinitions({
      definitions: [pacman],
      kind: "strategy",
      color: "white",
      playedMoves: ["4c4d"],
      moveHistory: ["7g7f", "4c4d", "8h4d"],
      legalMoves: ["8b4b"],
    }).map(({ id }) => id)).toEqual(["pacman"]);
  });

  it("distinguishes a completed plan from a temporarily unavailable next move", () => {
    expect(isOpeningPlanComplete({
      strategyId: "shiken",
      playedMoves: ["7g7f", "6g6f"],
    })).toBe(false);
    expect(isOpeningPlanComplete({
      strategyId: "shiken",
      playedMoves: ["7g7f", "6g6f", "2h6h"],
    })).toBe(true);
    expect(isOpeningPlanComplete({
      strategyId: "shiken",
      detectedFormations: ["四間飛車"],
    })).toBe(true);
  });

  it("continues Primitive Climbing Silver from 2g silver to the canonical 2f silver shape", () => {
    const setupMoves = ["2g2f", "2f2e", "3i3h", "3h2g"];
    const setupSfen = sfenAfterMoves(setupMoves);
    expect(isOpeningPlanComplete({
      strategyId: "bougin",
      playedMoves: setupMoves,
      detectedFormations: ["棒銀"],
      currentSfen: setupSfen,
    })).toBe(false);
    expect(nextOpeningPlanMove({
      strategyId: "bougin",
      playedMoves: setupMoves,
      detectedFormations: ["棒銀"],
      currentSfen: setupSfen,
      legalMoves: ["2g2f"],
    })).toEqual({ usi: "2g2f", phase: "strategy" });

    const completedMoves = [...setupMoves, "2g2f"];
    expect(isOpeningPlanComplete({
      strategyId: "bougin",
      playedMoves: completedMoves,
      currentSfen: sfenAfterMoves(completedMoves),
    })).toBe(true);

    const whiteSetupMoves = ["8c8d", "8d8e", "7a7b", "7b8c"];
    expect(nextOpeningPlanMove({
      strategyId: "bougin",
      color: "white",
      playedMoves: whiteSetupMoves,
      detectedFormations: ["棒銀"],
      currentSfen: sfenAfterMoves(whiteSetupMoves, "white"),
      legalMoves: ["8c8d"],
    })).toEqual({ usi: "8c8d", phase: "strategy" });
  });

  it("treats 2f silver as complete, then guides Primitive Climbing Silver through pawn exchange", () => {
    const completedMoves = ["2g2f", "2f2e", "3i3h", "3h2g", "2g2f"];
    expect(openingCanonicalFollowupCandidates({
      strategyId: "bougin",
      currentSfen: sfenAfterMoves(completedMoves),
      legalMoves: ["2f1e", "2f2e", "2f3e"],
    })).toEqual([
      { usi: "2f1e", kind: "silver-advance" },
      { usi: "2f3e", kind: "silver-advance" },
    ]);

    const advancedMoves = [...completedMoves, "2f1e"];
    expect(isOpeningPlanComplete({
      strategyId: "bougin",
      playedMoves: advancedMoves,
      currentSfen: sfenAfterMoves(advancedMoves),
    })).toBe(true);
    expect(openingCanonicalFollowupCandidates({
      strategyId: "bougin",
      currentSfen: sfenAfterMoves(advancedMoves),
      legalMoves: ["2e2d"],
    })).toEqual([{ usi: "2e2d", kind: "pawn-exchange" }]);

    let record = createGameRecord();
    for (const usi of [...advancedMoves, "2e2d"]) {
      record = createGameRecord(withTurn(record.position.sfen, "black"));
      expect(appendUsiMove(record, usi), `black: ${usi}`).toBe(true);
    }
    record = createGameRecord(withTurn(record.position.sfen, "white"));
    expect(appendUsiMove(record, "2c2d")).toBe(true);
    expect(openingCanonicalFollowupCandidates({
      strategyId: "bougin",
      currentSfen: record.position.sfen,
      legalMoves: ["2h2d"],
    })).toEqual([{ usi: "2h2d", kind: "pawn-exchange" }]);
  });

  it("mirrors Primitive Climbing Silver continuation for White", () => {
    const completedMoves = ["8c8d", "8d8e", "7a7b", "7b8c", "8c8d"];
    expect(openingCanonicalFollowupCandidates({
      strategyId: "bougin",
      color: "white",
      currentSfen: sfenAfterMoves(completedMoves, "white"),
      legalMoves: ["8d9e", "8d7e"],
    })).toEqual([
      { usi: "8d9e", kind: "silver-advance" },
      { usi: "8d7e", kind: "silver-advance" },
    ]);
  });

  it("shows three to five AI follow-up arrows", () => {
    expect([0, 0.34, 0.99].map((value) => openingFollowupCount(() => value)))
      .toEqual([3, 4, 5]);
  });

  it("mirrors black guidance for a white player", () => {
    expect(mirrorUsiMove("7g7f")).toBe("3c3d");
    expect(mirrorUsiMove("2h6h")).toBe("8b4b");
  });

  it("builds the normal Yababozu shape through the rook retreat", () => {
    const moves = openingPlanSteps("yababozu", "", "white").map(({ usi }) => usi);
    expect(moves).toEqual([
      "3c3d", "2b8h+", "4a3b", "3a4b", "4c4d", "4b4c", "8b4b", "5a6b", "6b7b",
      "2a3c", "4b4a",
    ]);
    expect(moves.indexOf("4c4d")).toBeGreaterThan(moves.indexOf("4a3b"));
    expect(moves.indexOf("4c4d")).toBeGreaterThan(moves.indexOf("3a4b"));
  });

  it("keeps the rook at home and counters with 5f silver against sixth-file Koshikake pressure", () => {
    const context = {
      playedMoves: ["3c3d", "2b8h+", "4a3b", "3a4b", "4c4d", "4b4c"],
      opponentMoves: ["6g6f", "3i4h", "4h4g", "4g5f"],
      opponentFormations: ["腰掛け銀"],
    };
    expect(openingPlanSteps("yababozu", "", "white", context).map(({ usi }) => usi))
      .toEqual([
        "3c3d", "2b8h+", "4a3b", "3a4b", "4c4d", "4b4c",
        "4c5d", "5a6b", "6b7b", "2a3c",
      ]);
    expect(openingPlanCandidates({
      strategyId: "yababozu",
      color: "white",
      ...context,
      legalMoves: ["8b4b", "4c5d", "5a6b"],
    }).map(({ usi }) => usi)).toEqual(["4c5d"]);
  });

  it("builds the standard White Gokigen Central Rook with 5c silver and 7b king", () => {
    expect(openingPlanSteps("gokigen", "", "white").map(({ usi }) => usi)).toEqual([
      "3c3d", "5c5d", "8b5b", "5d5e", "3a4b", "4b5c", "5a6b", "6b7b",
    ]);
  });

  it("switches Gokigen to the silver opposition against Super-Speed Silver", () => {
    const context = { opponentMoves: ["3g3f", "3i3h", "3h3g", "3g4f"] };
    expect(openingPlanSteps("gokigen", "", "white", context).map(({ usi }) => usi)).toEqual([
      "3c3d", "5c5d", "8b5b", "5d5e", "3a4b", "4b5c", "5c4d", "5a6b", "6b7b",
    ]);
    expect(openingPlanBranchMessage({
      strategyId: "gokigen", color: "white", ...context,
    })).toContain("4二銀→5三銀→4四銀");
  });

  it("switches Gokigen through recapture and Opposing Rook against Maruyama Vaccine", () => {
    const context = { opponentMoves: ["8h2b+"] };
    expect(openingPlanSteps("gokigen", "", "white", context).map(({ usi }) => usi)).toEqual([
      "3c3d", "5c5d", "8b5b", "3a2b", "2b3c", "5b2b", "5a6b", "6b7b",
    ]);
    expect(openingPlanBranchMessage({
      strategyId: "gokigen", color: "white", ...context,
    })).toContain("丸山ワクチン");
  });

  it("avoids the ultra-rapid line when the opponent shows right gold on 5h", () => {
    const context = { opponentMoves: ["4i5h"] };
    expect(openingPlanSteps("gokigen", "", "white", context).map(({ usi }) => usi)).toEqual([
      "3c3d", "5c5d", "8b5b", "5a6b", "6b7b", "7b8b", "7a7b",
    ]);
    expect(openingPlanBranchMessage({
      strategyId: "gokigen", color: "white", ...context,
    })).toContain("5八金右は超急戦の合図");
  });

  it("does not abandon the normal Yababozu branch after the rook has moved", () => {
    expect(openingPlanSteps("yababozu", "", "white", {
      playedMoves: ["8b4b"],
      opponentMoves: ["6g6f", "6f6e"],
      opponentFormations: ["腰掛け銀"],
    }).map(({ usi }) => usi)).toContain("4b4a");
    expect(openingPlanSteps("yababozu", "", "white", {
      playedMoves: ["8b4b"],
      opponentMoves: ["6g6f", "6f6e"],
      opponentFormations: ["腰掛け銀"],
    }).map(({ usi }) => usi)).not.toContain("4c5d");
  });

  it("exposes only Yababozu moves whose prerequisites are complete", () => {
    expect(openingPlanCandidates({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["3c3d", "2b8h+"],
      moveHistory: ["7g7f", "3c3d", "2g2f", "2b8h+", "7i8h"],
      legalMoves: ["4a3b", "3a4b", "4c4d"],
    }).map(({ usi }) => usi)).toEqual(["4a3b"]);
    expect(openingPlanCandidates({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["3c3d", "2b8h+", "4a3b"],
      moveHistory: ["7g7f", "3c3d", "2g2f", "2b8h+", "7i8h", "4a3b"],
      legalMoves: ["3a4b", "4c4d"],
    }).map(({ usi }) => usi)).toEqual(["3a4b"]);
    expect(openingPlanCandidates({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["3c3d", "2b8h+", "4a3b", "3a4b"],
      moveHistory: ["7g7f", "3c3d", "2g2f", "2b8h+", "7i8h", "4a3b", "2f2e", "3a4b"],
      legalMoves: ["4c4d", "8b4b"],
    }).map(({ usi }) => usi)).toEqual(["4c4d"]);
  });

  it.each(OPENING_STRATEGIES)("uses a legal strategy sequence for $label", ({ id }) => {
    const exchangeDependent = id.startsWith("kakugawari") || id === "yababozu";
    const blackConditional = id === "sujichigai-kaku"
      ? ["8h2b+", "B*4e", "4e3d"]
      : id === "yokofudori"
        ? ["2h2d", "2d3d"]
        : id === "yokofudori-33-bishop"
          ? ["2h2d", "2d3d", "3d3f", "3f2f"]
        : id === "aono-ryu"
          ? ["2h2d", "2d3d"]
        : id === "hineribisha"
          ? ["2h2d", "2d2f", "2f3f"]
      : exchangeDependent ? ["8h2b+", "7i8h"] : [];
    const whiteConditional = id === "sujichigai-kaku"
      ? ["2b8h+", "B*6e", "6e7f"]
      : id === "yokofudori"
        ? ["8b8f", "8f7f"]
        : id === "yokofudori-33-bishop"
          ? ["8b8f", "8f7f", "7f7d", "7d8d"]
        : id === "aono-ryu"
          ? ["8b8f", "8f7f"]
        : id === "hineribisha"
          ? ["8b8f", "8f8d", "8d7d"]
      : exchangeDependent ? ["2b8h+", "3a2b"] : [];
    expectPlanLegal(id, "", "black", blackConditional);
    expectPlanLegal(id, "", "white", whiteConditional);
  });

  it("builds the complete Ahiru castle in the requested order", () => {
    expect(openingPlanSteps("ahiru", "", "black").map(({ usi }) => usi)).toEqual([
      "2g2f", "2f2e", "3i4h", "9g9f", "2h2f", "7i6h",
      "6i7i", "8h9g", "4i3i", "5i5h", "1g1f",
    ]);
  });

  it.each(["black", "white"])("builds Left Mino with a 7g bishop and the 4i gold on 5h as %s", (color) => {
    const own = openingPlanSteps("", "left-mino", color).map(({ usi }) => usi);
    const convert = color === "white" ? mirrorUsiMove : (move) => move;
    expect(own).toEqual(["7g7f", "8h7g", "7i7h", "5i6h", "6h7i", "7i8h", "4i5h"].map(convert));
    // 相手は囲いに干渉しない端歩と飛車の上下だけを指す。
    const fillers = ["1g1f", "9g9f", "2h1h", "1h2h", "2h1h", "1h2h", "2h1h"].map(color === "white" ? (move) => move : mirrorUsiMove);
    const record = createGameRecord();
    const played = [];
    const opponent = [];
    for (let index = 0; index < own.length; index += 1) {
      const pair = color === "black" ? [own[index], fillers[index]] : [fillers[index], own[index]];
      for (const usi of pair) expect(appendUsiMove(record, usi), usi).toBe(true);
      played.push(own[index]);
      opponent.push(fillers[index]);
      const complete = isOpeningPlanComplete({
        castleId: "left-mino", color, playedMoves: played, opponentMoves: opponent, currentSfen: record.position.sfen,
        // 戦型検出の「左美濃」（8八玉・7八銀・6九金）だけでは、5八金の前に完成扱いしない。
        detectedFormations: ["左美濃"],
      });
      expect(complete, own[index]).toBe(index === own.length - 1);
    }
  });

  it("switches Ahiru to the third-file rook attack against 3d pawn and 3c bishop", () => {
    expect(openingPlanSteps("ahiru", "", "black", {
      playedMoves: ["2g2f", "2f2e", "3i4h"],
      opponentMoves: ["3c3d", "2b3c"],
    }).map(({ usi }) => usi)).toEqual(["2g2f", "2f2e", "3i4h", "2h2f", "2f3f"]);
  });

  it("plays the Yokofudori guide through a legal alternating main line", () => {
    const record = createGameRecord();
    const line = [
      "7g7f", "3c3d", "2g2f", "8c8d", "2f2e", "8d8e", "6i7h", "4a3b",
      "2e2d", "2c2d", "2h2d", "8e8f", "8g8f", "8b8f", "2d3d",
    ];
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
  });

  it.each(["yokofudori", "aono-ryu"])(
    "opens the player's bishop diagonal in %s",
    (strategyId) => {
      expect(openingPlanSteps(strategyId, "").map(({ usi }) => usi)).toContain("7g7f");
      expect(openingPlanSteps(strategyId, "", "white").map(({ usi }) => usi)).toContain("3c3d");
    },
  );

  it("waits for the opponent before showing Yokofudori capture moves", () => {
    const beforeEighthFileExchange = createGameRecord();
    const firstPart = [
      "7g7f", "3c3d", "2g2f", "8c8d", "2f2e", "8d8e", "6i7h", "4a3b",
      "2e2d", "2c2d", "2h2d", "5a4b",
    ];
    for (const usi of firstPart) expect(appendUsiMove(beforeEighthFileExchange, usi), usi).toBe(true);
    const ownMoves = firstPart.filter((_, index) => index % 2 === 0);
    expect(openingPlanCandidates({
      strategyId: "yokofudori",
      playedMoves: ownMoves,
      moveHistory: firstPart,
      legalMoves: ["8g8f"],
      currentSfen: beforeEighthFileExchange.position.sfen,
    })).toEqual([]);

    const throughPawnPush = createGameRecord();
    const withEighthFilePush = [...firstPart.slice(0, -1), "8e8f"];
    for (const usi of withEighthFilePush) expect(appendUsiMove(throughPawnPush, usi), usi).toBe(true);
    expect(openingPlanCandidates({
      strategyId: "yokofudori",
      playedMoves: ownMoves,
      moveHistory: withEighthFilePush,
      legalMoves: ["8g8f"],
      currentSfen: throughPawnPush.position.sfen,
    }).map(({ usi }) => usi)).toEqual(["8g8f"]);

    expect(appendUsiMove(throughPawnPush, "8g8f")).toBe(true);
    expect(openingPlanCandidates({
      strategyId: "yokofudori",
      playedMoves: [...ownMoves, "8g8f"],
      moveHistory: [...withEighthFilePush, "8g8f"],
      legalMoves: ["2d3d"],
      currentSfen: throughPawnPush.position.sfen,
    })).toEqual([]);
    expect(appendUsiMove(throughPawnPush, "8b8f")).toBe(true);
    expect(openingPlanCandidates({
      strategyId: "yokofudori",
      playedMoves: [...ownMoves, "8g8f"],
      moveHistory: [...withEighthFilePush, "8g8f", "8b8f"],
      legalMoves: ["2d3d"],
      currentSfen: throughPawnPush.position.sfen,
    }).map(({ usi }) => usi)).toEqual(["2d3d"]);
  });

  it("uses 5八玉・3六歩・3七桂 for the Aono variation", () => {
    const moves = openingPlanSteps("aono-ryu", "").map(({ usi }) => usi);
    expect(moves.slice(-3)).toEqual(["5i5h", "3g3f", "2i3g"]);
    expect(moves).not.toContain("8i7g");
  });

  it("adds the traditional Bishop-33 Yokofudori guide as a selectable line", () => {
    const strategy = OPENING_STRATEGIES.find(({ id }) => id === "yokofudori-33-bishop");
    expect(strategy).toMatchObject({
      label: "横歩取り3三角型",
      family: "yokofudori",
    });
    expect(strategy?.guideSelectable).not.toBe(false);
    expect(openingPlanSteps(strategy.id, "").map(({ usi }) => usi).slice(-2))
      .toEqual(["3d3f", "3f2f"]);

    const record = createGameRecord();
    const line = [
      "7g7f", "3c3d", "2g2f", "8c8d", "2f2e", "8d8e", "6i7h", "4a3b",
      "2e2d", "2c2d", "2h2d", "8e8f", "8g8f", "8b8f", "2d3d", "2b3c",
      "3d3f", "8f8d", "3f2f",
    ];
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
  });

  it("builds the Subway Rook track and attack pieces", () => {
    const moves = openingPlanSteps("chikatetsu-bisha", "").map(({ usi }) => usi);
    expect(moves).toEqual([
      "7g7f", "8h6f", "7i8h", "8i7g",
      "6i6h", "5i6i", "6i7h", "4i5h", "5g5f",
      "9i9h", "3g3f", "2i3g", "3i4h", "2h2i", "2i9i",
    ]);
    const finalSfen = sfenAfterMoves(moves);
    expect(isOpeningPlanComplete({
      strategyId: "chikatetsu-bisha",
      playedMoves: moves,
      currentSfen: finalSfen,
    })).toBe(true);
    expect(isOpeningPlanComplete({
      strategyId: "chikatetsu-bisha",
      playedMoves: moves.slice(0, -1),
      currentSfen: sfenAfterMoves(moves.slice(0, -1)),
    })).toBe(false);
  });

  it("plays the Twisting Rook guide after the mutual rook-pawn exchange", () => {
    const record = createGameRecord();
    const line = [
      "2g2f", "8c8d", "2f2e", "8d8e", "6i7h", "4a3b", "2e2d", "2c2d",
      "2h2d", "8e8f", "8g8f", "8b8f", "2d2f", "4c4d", "2f3f", "6c6d",
      "7g7f", "5c5d", "8i7g",
    ];
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
  });

  it("abandons Yababozu with an explanation when the opponent closes the bishop diagonal", () => {
    expect(openingPlanInterruption({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["3c3d"],
      opponentMoves: ["7g7f", "6g6f"],
      moveHistory: ["7g7f", "3c3d", "6g6f"],
    })).toMatchObject({
      fallbackStrategyId: "shiken",
      message: expect.stringContaining("角道を止めちゃった"),
    });
  });

  it.each([
    "kakugawari",
    "kakugawari-koshikake-gin",
    "kakugawari-45-knight",
  ])("switches %s to Right Fourth-file Rook when White closes the bishop diagonal", (strategyId) => {
    expect(openingPlanInterruption({
      strategyId,
      color: "black",
      playedMoves: ["7g7f", "2g2f"],
      opponentMoves: ["3c3d", "4c4d"],
      moveHistory: ["7g7f", "3c3d", "2g2f", "4c4d"],
    })).toMatchObject({
      fallbackStrategyId: "right-shiken",
      message: expect.stringContaining("△4四歩"),
    });
  });

  it("switches a White-side Bishop Exchange plan when Black closes the bishop diagonal", () => {
    expect(openingPlanInterruption({
      strategyId: "kakugawari-koshikake-gin",
      color: "white",
      playedMoves: ["3c3d", "8c8d"],
      opponentMoves: ["7g7f", "6g6f"],
      moveHistory: ["7g7f", "3c3d", "6g6f"],
    })).toMatchObject({
      fallbackStrategyId: "right-shiken",
      message: expect.stringContaining("▲6六歩"),
    });
  });

  it("keeps a Bishop Exchange plan after the bishops have already been exchanged", () => {
    expect(openingPlanInterruption({
      strategyId: "kakugawari-koshikake-gin",
      color: "black",
      playedMoves: ["7g7f", "8h2b+"],
      opponentMoves: ["3c3d", "4c4d"],
      moveHistory: ["7g7f", "3c3d", "8h2b+", "3a2b", "4c4d"],
    })).toBeNull();
  });

  it.each(["yokofudori", "yokofudori-33-bishop", "aono-ryu"])(
    "immediately stops %s when the opponent changes it into a Bishop Exchange",
    (strategyId) => {
      expect(openingPlanInterruption({
        strategyId,
        color: "black",
        playedMoves: ["7g7f", "2g2f"],
        opponentMoves: ["3c3d", "2b8h+"],
        moveHistory: ["7g7f", "3c3d", "2g2f", "2b8h+"],
      })).toMatchObject({
        requiresReselection: true,
        clearStrategy: true,
        clearCastle: true,
        message: "あっ、角換わりになっちゃった！ 横歩取りはできないから、角換わり腰掛け銀や右玉に切り替えよう！",
      });
    },
  );

  it("does not stop Yokofudori after the rook has already taken the side pawn", () => {
    expect(openingPlanInterruption({
      strategyId: "yokofudori-33-bishop",
      color: "black",
      playedMoves: ["7g7f", "2g2f", "2f2e", "2e2d", "2h2d", "2d3d"],
      opponentMoves: ["3c3d", "8c8d", "8d8e", "2c2d", "2b8h+"],
      moveHistory: ["7g7f", "3c3d", "2g2f", "8c8d", "2f2e", "8d8e", "2e2d", "2c2d", "2h2d", "2b8h+", "2d3d"],
    })).toBeNull();
  });

  it("stops Yokofudori with accurate wording after the player exchanges bishops", () => {
    expect(openingPlanInterruption({
      strategyId: "aono-ryu",
      color: "black",
      playedMoves: ["7g7f", "8h2b+"],
      opponentMoves: ["3c3d"],
      moveHistory: ["7g7f", "3c3d", "8h2b+"],
    })).toMatchObject({
      requiresReselection: true,
      clearStrategy: true,
      message: expect.stringContaining("こっちから角交換"),
    });
  });

  // 駒組みの区間は、駒が元の位置になくても完成形までの距離で続行可否を決める仕様へ変更した。
  // 飛車が1八へ動いても3八へ戻せるため中断しない。
  it("keeps a shape-building plan when its piece left the route but can still reach the target", () => {
    const currentSfen = sfenAfterMoves(["3g3f", "2h1h"]);
    expect(openingPlanInterruption({
      strategyId: "sodebisha",
      color: "black",
      playedMoves: ["3g3f", "2h1h"],
      moveHistory: ["3g3f", "2h1h"],
      currentSfen,
    })).toBeNull();
    const legalMoves = enumerateLegalMoves(
      createGameRecord(withTurn(currentSfen, "black")).position,
    ).map(({ usi }) => usi);
    expect(nextOpeningPlanMove({
      strategyId: "sodebisha",
      color: "black",
      playedMoves: ["3g3f", "2h1h"],
      legalMoves,
      currentSfen,
    })?.usi).toBe("1h3h");
  });

  it("stops a shape-building plan when the target can no longer be reached", () => {
    // 3筋の歩を3五まで突くと、袖飛車の3六歩へは戻れない。
    const playedMoves = ["3g3f", "3f3e", "2h1h"];
    const currentSfen = sfenAfterMoves(playedMoves);
    expect(openingPlanInterruption({
      strategyId: "sodebisha",
      color: "black",
      playedMoves,
      moveHistory: playedMoves,
      currentSfen,
    })).toMatchObject({
      requiresReselection: true,
      clearStrategy: true,
      reason: "unreachable",
    });
  });

  it.each([
    ["black", ["7g7f", "3c3d", "8h2b+", "3a2b", "B*6e", "4c4d"]],
    ["white", ["7g7f", "3c3d", "2g2f", "2b8h+", "7i8h", "B*4e", "6g6f"]],
  ])("does not close an exchanged bishop plan after a later bishop drop as %s", (color, line) => {
    const record = createGameRecord();
    for (const usi of line) expect(appendUsiMove(record, usi), usi).toBe(true);
    const own = line.filter((_, index) => (index % 2 === 0) === (color === "black"));
    const opponent = line.filter((_, index) => (index % 2 === 0) !== (color === "black"));
    expect(openingPlanInterruption({
      strategyId: "kakugawari-koshikake-gin", color,
      playedMoves: own, opponentMoves: opponent, moveHistory: line,
      currentSfen: record.position.sfen,
    })).toBeNull();
  });

  it.each(["black", "white"])("consumes a Bishop destination reached by another route as %s", (color) => {
    const convert = color === "white" ? mirrorUsiMove : (move) => move;
    const playedMoves = ["7g7f", "8h7g", "7g6f"].map(convert);
    const currentSfen = sfenAfterMoves(playedMoves, color);
    const next = convert("7i8h");
    expect(openingPlanInterruption({
      strategyId: "chikatetsu-bisha", color, playedMoves, currentSfen,
    })).toBeNull();
    expect(nextOpeningPlanMove({
      strategyId: "chikatetsu-bisha", color, playedMoves,
      legalMoves: [next], currentSfen,
    })?.usi).toBe(next);
  });

  it.each(["black", "white"])("guides a substitute rook when the planned rook has moved as %s", (color) => {
    const convert = color === "white" ? mirrorUsiMove : (move) => move;
    const playedMoves = ["3g3f", "2h4h"].map(convert);
    const currentSfen = sfenAfterMoves(playedMoves, color);
    const alternative = convert("4h3h");
    const legalMoves = enumerateLegalMoves(
      createGameRecord(withTurn(currentSfen, color)).position,
    ).map(({ usi }) => usi);
    expect(legalMoves).toContain(alternative);
    expect(openingPlanInterruption({
      strategyId: "sodebisha", color, playedMoves,
      legalMoves, currentSfen,
    })).toBeNull();
    expect(nextOpeningPlanMove({
      strategyId: "sodebisha", color, playedMoves,
      legalMoves, currentSfen,
    })?.usi).toBe(alternative);
    // 駒組みは距離で判定する仕様へ変更したため、合法手一覧がなくても3八へ届く限り中断しない。
    expect(openingPlanInterruption({
      strategyId: "sodebisha", color, playedMoves, legalMoves: [], currentSfen,
    })).toBeNull();
    const completed = sfenAfterMoves([...playedMoves, alternative], color);
    expect(isOpeningPlanComplete({
      strategyId: "sodebisha", color,
      playedMoves: [...playedMoves, alternative], currentSfen: completed,
    })).toBe(true);
  });

  it.each(["black", "white"])("does not guide a rook move as the Mino king step as %s", (color) => {
    const convert = color === "white" ? mirrorUsiMove : (move) => move;
    const currentSfen = sfenAfterMoves(["3g3f", "2h3h", "5i4h"].map(convert), color);
    const wrongMove = convert("3h2h");
    expect(openingPlanCandidates({
      castleId: "mino", color,
      playedMoves: ["2h6h", "5i4h", "4h3h"].map(convert),
      legalMoves: [wrongMove], currentSfen,
    })).not.toContainEqual({ usi: wrongMove, phase: "castle" });
  });

  it.each(["black", "white"])("keeps a completed castle locked after its shape changes as %s", (color) => {
    const convert = color === "white" ? mirrorUsiMove : (move) => move;
    const legalMoves = [convert("2h6h")];
    expect(openingPlanCandidates({ castleId: "mino", color, legalMoves })).toEqual([
      { usi: legalMoves[0], phase: "castle" },
    ]);
    expect(openingPlanCandidates({
      castleId: "mino", color, legalMoves,
      completedPhases: { castle: true },
    })).toEqual([]);
    expect(isOpeningPlanComplete({
      castleId: "mino", color,
      completedPhases: { castle: true },
    })).toBe(true);
  });

  it.each(["black", "white"])("keeps a completed strategy locked while guiding an unfinished castle as %s", (color) => {
    const convert = color === "white" ? mirrorUsiMove : (move) => move;
    expect(openingPlanCandidates({
      strategyId: "shiken", castleId: "mino", color,
      legalMoves: [convert("7g7f"), convert("5i4h")],
      completedPhases: { strategy: true },
    })).toEqual([{ usi: convert("5i4h"), phase: "castle" }]);
  });

  it.each(["black", "white"])("keeps Millennium's second 6h7h after the king used that move as %s", (color) => {
    const convert = color === "white" ? mirrorUsiMove : (move) => move;
    const firstTwelve = [
      "7g7f", "3i4h", "5g5f", "4i5h", "5i6h", "6h7h",
      "8h6f", "8i7g", "7i8h", "6i7i", "7h8i", "5h6h",
    ].map(convert);
    const last = convert("6h7h");
    const currentSfen = sfenAfterMoves(firstTwelve, color);
    expect(nextOpeningPlanMove({
      castleId: "millennium", color, playedMoves: firstTwelve,
      legalMoves: [last], currentSfen,
    })?.usi).toBe(last);
    expect(isOpeningPlanComplete({
      castleId: "millennium", color, playedMoves: firstTwelve, currentSfen,
    })).toBe(false);
    expect(isOpeningPlanComplete({
      castleId: "millennium", color, playedMoves: [...firstTwelve, last],
      currentSfen: sfenAfterMoves([...firstTwelve, last], color),
    })).toBe(true);
  });

  it("abandons Pacman after the offered pawn is ignored", () => {
    expect(openingPlanInterruption({
      strategyId: "pacman",
      color: "white",
      playedMoves: ["4c4d"],
      opponentMoves: ["7g7f", "2g2f"],
      moveHistory: ["7g7f", "4c4d", "2g2f"],
    })).toMatchObject({ fallbackStrategyId: "shiken" });
    expect(openingPlanInterruption({
      strategyId: "pacman",
      color: "white",
      playedMoves: ["4c4d"],
      opponentMoves: ["7g7f", "8h4d"],
      moveHistory: ["7g7f", "4c4d", "8h4d"],
    })).toBeNull();
  });

  it.each(OPENING_CASTLES)("uses a legal castle sequence for $label", ({ id }) => {
    const style = openingDefinitionRookStyle(id, "castle");
    // 四枚美濃は4六銀の道(6八・5七)を四間飛車の飛車がふさぐので、三間飛車と組む(14-5)。
    const strategyId = style === "ranging" ? (id === "right-yagura" ? "mukai" : id === "four-mino" ? "sangen" : "shiken") : "";
    expectPlanLegal(strategyId, id, "black");
    expectPlanLegal(strategyId, id, "white");
  });

  it.each(["hakoiri-musume", "nakahara", "right-yagura"])(
    "reaches the registered completion position for %s",
    (castleId) => {
      const strategyId = castleId === "right-yagura" ? "mukai" : "";
      const moves = openingPlanSteps(strategyId, castleId).map(({ usi }) => usi);
      expect(isOpeningPlanComplete({
        castleId,
        playedMoves: moves,
        currentSfen: sfenAfterMoves(moves),
      })).toBe(true);
      expect(isOpeningPlanComplete({
        castleId,
        playedMoves: moves,
        currentSfen: createGameRecord().position.sfen,
      })).toBe(false);
    },
  );

  it.each(OPENING_CASTLES.filter(({ completionSquares, completionVariants }) => (
    completionSquares?.length || completionVariants?.length
  )))("reaches the exact registered shape for $label", ({ id: castleId }) => {
    const style = openingDefinitionRookStyle(castleId, "castle");
    const strategyId = style === "ranging"
      ? (castleId === "right-yagura" ? "mukai" : castleId === "four-mino" ? "sangen" : "shiken")
      : "";
    const moves = openingPlanSteps(strategyId, castleId).map(({ usi }) => usi);
    expect(isOpeningPlanComplete({
      castleId,
      playedMoves: moves,
      currentSfen: sfenAfterMoves(moves),
    })).toBe(true);
  });

  it("skips played and currently illegal steps", () => {
    const next = nextOpeningPlanMove({
      strategyId: "shiken",
      castleId: "mino",
      playedMoves: ["7g7f"],
      legalMoves: ["2h6h", "5i4h"],
    });
    expect(next).toEqual({ usi: "2h6h", phase: "strategy" });
  });

  it("skips a phase already recognized by formation detection", () => {
    const next = nextOpeningPlanMove({
      strategyId: "shiken",
      castleId: "mino",
      legalMoves: ["7g7f", "5i4h"],
      detectedFormations: ["四間飛車"],
    });
    expect(next).toEqual({ usi: "5i4h", phase: "castle" });
  });

  it("finishes Fujii System guidance once the formation is recognized", () => {
    const next = nextOpeningPlanMove({
      strategyId: "fujii-system",
      castleId: "",
      legalMoves: ["7g7f", "6g6f", "2h6h"],
      detectedFormations: ["藤井システム"],
    });
    expect(next).toBeNull();
  });

  it("does not finish Right King guidance after only moving the king to 4h", () => {
    const next = nextOpeningPlanMove({
      strategyId: "",
      castleId: "right-king",
      playedMoves: ["5i4h"],
      legalMoves: ["7g7f", "6g6f"],
      detectedFormations: ["右玉"],
    });
    expect(next).toEqual({ usi: "7g7f", phase: "castle" });
  });

  it("guides Right King through the twin-silver shape and rook retreat", () => {
    expect(openingPlanSteps("", "right-king").map(({ usi }) => usi)).toEqual([
      "7g7f", "6g6f", "7i6h", "6h6g", "3i4h", "4g4f",
      "4h4g", "3g3f", "6i7h", "5i4h", "2i3g", "2h2i",
    ]);
  });

  it("requires the complete Right King position instead of move history alone", () => {
    const moves = openingPlanSteps("", "right-king").map(({ usi }) => usi);
    expect(isOpeningPlanComplete({
      castleId: "right-king",
      playedMoves: moves,
      currentSfen: createGameRecord().position.sfen,
    })).toBe(false);
    expect(isOpeningPlanComplete({
      castleId: "right-king",
      playedMoves: moves,
      currentSfen: sfenAfterMoves(moves),
    })).toBe(true);
  });

  it("keeps Yababozu complete after its pieces move on to the middlegame", () => {
    const moves = openingPlanSteps("yababozu", "", "white").map(({ usi }) => usi);
    const game = createGameRecord();
    const actualLine = [
      "7g7f", "3c3d", "2g2f", "2b8h+", "7i8h", "4a3b",
      "2f2e", "3a4b", "6g6f", "4c4d", "6f6e", "4b4c",
      "5g5f", "8b4b", "9g9f", "5a6b", "9f9e", "6b7b",
      "1g1f", "2a3c", "1f1e", "4b4a",
    ];
    for (const usi of actualLine) expect(appendUsiMove(game, usi), usi).toBe(true);
    const completedSfen = game.position.sfen;
    expect(isOpeningPlanComplete({
      strategyId: "yababozu",
      color: "white",
      currentSfen: completedSfen,
    })).toBe(true);
    expect(isOpeningPlanComplete({
      strategyId: "yababozu",
      color: "white",
      playedMoves: moves.slice(0, -1),
      currentSfen: createGameRecord().position.sfen,
    })).toBe(false);
    expect(isOpeningPlanComplete({
      strategyId: "yababozu",
      color: "white",
      playedMoves: moves,
      // 完成後に駒が動いた局面を想定し、現在形ではなく履歴で完成を維持する。
      currentSfen: createGameRecord().position.sfen,
    })).toBe(true);
  });

  it("does not overwrite the selected Ranging Rook while building Kinmusou", () => {
    const castleMoves = openingPlanSteps("", "kinmusou").map(({ usi }) => usi);
    expect(castleMoves).toEqual([
      "5i4h", "4h3h", "3i2h", "4i4h", "6i5h",
    ]);
    const moves = openingPlanSteps("shiken", "kinmusou").map(({ usi }) => usi);
    expect(isOpeningPlanComplete({
      castleId: "kinmusou",
      detectedFormations: ["金無双"],
      currentSfen: createGameRecord().position.sfen,
    })).toBe(false);
    expect(isOpeningPlanComplete({
      castleId: "kinmusou",
      playedMoves: moves,
      currentSfen: sfenAfterMoves(moves),
    })).toBe(true);
  });

  it("does not skip a blocked prerequisite in the Static Rook Anaguma sequence", () => {
    expect(nextOpeningPlanMove({
      castleId: "ibisha-anaguma",
      playedMoves: ["9i9h", "7g7f"],
      legalMoves: ["8i7g", "7i8h", "6i7h"],
    })).toBeNull();
  });

  it("does not accept a premature Static Rook Anaguma detection", () => {
    const moves = openingPlanSteps("", "ibisha-anaguma").map(({ usi }) => usi);
    expect(isOpeningPlanComplete({
      castleId: "ibisha-anaguma",
      detectedFormations: ["居飛車穴熊"],
      currentSfen: createGameRecord().position.sfen,
    })).toBe(false);
    expect(isOpeningPlanComplete({
      castleId: "ibisha-anaguma",
      playedMoves: moves,
      currentSfen: sfenAfterMoves(moves),
    })).toBe(true);
  });

  it("prioritizes 7h gold against the fourth-file rook-pawn push in Aigakari", () => {
    expect(openingUrgentResponse({
      strategyId: "aigakari",
      color: "black",
      moveHistory: ["2g2f", "8c8d", "2f2e", "8d8e"],
      legalMoves: ["6i7h", "7g7f"],
    })).toEqual({
      usi: "6i7h",
      reason: "相手が8五歩まで伸ばしたよ！ 先に7八金で角頭を守ろう！",
    });
  });

  it("mirrors the Aigakari gold defense for a white player", () => {
    expect(openingUrgentResponse({
      strategyId: "aigakari",
      color: "white",
      moveHistory: ["2g2f", "8c8d", "2f2e"],
      legalMoves: ["4a3b", "3c3d"],
    })?.usi).toBe("4a3b");
  });

  it("replaces a plan move that falls outside the safe top candidates", () => {
    expect(chooseSafeOpeningMove("2g2f", [
      { rank: 1, move: "6i7h", score: { type: "cp", value: 80 } },
      { rank: 2, move: "7g7f", score: { type: "cp", value: 20 } },
    ])).toEqual({ usi: "6i7h", source: "ai", scoreLoss: undefined });
  });

  it("keeps a plan move when its evaluation loss is small", () => {
    expect(chooseSafeOpeningMove("2g2f", [
      { rank: 1, move: "7g7f", score: { type: "cp", value: 90 } },
      { rank: 2, move: "2g2f", score: { type: "cp", value: -40 } },
    ])).toEqual({ usi: "2g2f", source: "plan", scoreLoss: 130 });
  });

  it("falls back to the best move when a lower-ranked plan has no comparable score", () => {
    expect(chooseSafeOpeningMove("2g2f", [
      { rank: 1, move: "7g7f" },
      { rank: 2, move: "2g2f" },
    ])).toEqual({ usi: "7g7f", source: "ai", scoreLoss: undefined });
    expect(chooseSafeOpeningMove("7g7f", [
      { rank: 1, move: "7g7f" },
    ])).toEqual({ usi: "7g7f", source: "plan", scoreLoss: 0 });
  });

  it("offers the next castle move alongside the next strategy move", () => {
    expect(openingPlanParallelCandidates({
      strategyId: "ibisha",
      castleId: "funagakoi",
      legalMoves: ["2g2f", "5i6h", "7g7f"],
    })).toEqual([
      { usi: "2g2f", phase: "strategy" },
      { usi: "5i6h", phase: "castle" },
    ]);
    expect(openingPlanParallelCandidates({
      strategyId: "ibisha",
      castleId: "funagakoi",
      color: "white",
      legalMoves: ["8c8d", "5a4b", "3c3d"],
    })).toEqual([
      { usi: "8c8d", phase: "strategy" },
      { usi: "5a4b", phase: "castle" },
    ]);
  });

  it("offers parallel castle moves from a real position in both colors", () => {
    for (const color of ["black", "white"]) {
      const record = createGameRecord(withTurn(createGameRecord().position.sfen, color));
      const candidates = openingPlanParallelCandidates({
        strategyId: "ibisha",
        castleId: "funagakoi",
        color,
        legalMoves: enumerateLegalMoves(record.position).map(({ usi }) => usi),
        currentSfen: record.position.sfen,
      });
      expect(candidates.map(({ phase }) => phase), color).toEqual(
        expect.arrayContaining(["strategy", "castle"]),
      );
      for (const { usi } of candidates) {
        const trial = createGameRecord(record.position.sfen);
        expect(appendUsiMove(trial, usi), `${color}: ${usi}`).toBe(true);
      }
    }
  });

  it("does not interleave castle moves that block a pending rook swing", () => {
    const candidates = openingPlanParallelCandidates({
      strategyId: "shiken",
      castleId: "mino",
      playedMoves: ["7g7f", "6g6f"],
      legalMoves: ["2h6h", "5i4h", "3i3h", "6i5h"],
    });
    expect(candidates).toEqual([{ usi: "2h6h", phase: "strategy" }]);
    expect(openingPlanParallelCandidates({
      strategyId: "shiken",
      castleId: "mino",
      color: "white",
      playedMoves: ["3c3d", "4c4d"],
      legalMoves: ["8b4b", "5a6b", "7a7b", "4a5b"],
    })).toEqual([{ usi: "8b4b", phase: "strategy" }]);
  });

  it("keeps the strategy alone while the Kakugawari routine is in progress", () => {
    expect(openingPlanParallelCandidates({
      strategyId: "kakugawari",
      castleId: "yagura",
      legalMoves: ["7g7f", "6g6f", "5i6h"],
    }).map(({ phase }) => phase)).toEqual(["strategy"]);
  });

  it("chooses the better-evaluated move between strategy and castle", () => {
    const planned = [
      { usi: "2g2f", phase: "strategy" },
      { usi: "5i6h", phase: "castle" },
    ];
    expect(selectBestOpeningPlan(planned, [
      { rank: 1, move: "5i6h", score: { type: "cp", value: 80 } },
      { rank: 2, move: "2g2f", score: { type: "cp", value: 40 } },
    ])).toBe("5i6h");
    expect(selectBestOpeningPlan(planned, [
      { rank: 1, move: "5i6h", score: { type: "cp", value: 60 } },
      { rank: 2, move: "2g2f", score: { type: "cp", value: 60 } },
    ])).toBe("2g2f");
    const limits = [];
    expect(chooseAdaptiveOpeningMove(planned, [
      { rank: 1, move: "7g7f", score: { type: "cp", value: 500 } },
      { rank: 2, move: "5i6h", score: { type: "cp", value: 80 } },
      { rank: 3, move: "2g2f", score: { type: "cp", value: 40 } },
    ], (usi) => {
      limits.push(usi);
      return usi === "5i6h" ? 500 : 250;
    })).toEqual({ usi: "5i6h", source: "plan", scoreLoss: 420 });
    expect(limits).toEqual(["5i6h"]);
  });

  it("marks combined strategy/castle definitions as standalone", () => {
    expect(isStandaloneOpening("ahiru", "strategy")).toBe(true);
    expect(isStandaloneOpening("right-king", "castle")).toBe(true);
    expect(isStandaloneOpening("migigyoku-habu", "castle")).toBe(true);
    expect(isStandaloneOpening("mino", "castle")).toBe(false);
    expect(isStandaloneOpening("ibisha", "strategy")).toBe(false);
    expect(isStandaloneOpening("", "strategy")).toBe(false);
  });

  it("reorders ready plan moves by evaluation without leaving the plan", () => {
    expect(chooseAdaptiveOpeningMove(
      [{ usi: "7g7f" }, { usi: "2g2f" }],
      [
        { rank: 1, move: "2g2f", score: { type: "cp", value: 90 } },
        { rank: 2, move: "7g7f", score: { type: "cp", value: 20 } },
      ],
    )).toEqual({ usi: "2g2f", source: "plan", scoreLoss: 0 });
  });

  it("shows one unsafe book move together with three AI detour candidates", () => {
    expect(openingDetourArrowCandidates("2g2f", [
      { rank: 1, move: "7g7f", score: { type: "cp", value: 120 } },
      { rank: 2, move: "2g2f", score: { type: "cp", value: -300 } },
      { rank: 3, move: "6i7h", score: { type: "cp", value: 80 } },
      { rank: 4, move: "4i5h", score: { type: "cp", value: 60 } },
      { rank: 5, move: "5i6h", score: { type: "cp", value: 40 } },
    ])).toEqual([
      { usi: "2g2f", source: "unsafe-plan" },
      { usi: "7g7f", source: "ai", score: { type: "cp", value: 120 } },
      { usi: "6i7h", source: "ai", score: { type: "cp", value: 80 } },
      { usi: "4i5h", source: "ai", score: { type: "cp", value: 60 } },
    ]);
  });

  it("rejects Yababozu detours that block the rook before it reaches the fourth file", () => {
    const candidates = [
      { rank: 1, move: "6a5b", score: { type: "cp", value: 120 } },
      { rank: 2, move: "4a5b", score: { type: "cp", value: 100 } },
      { rank: 3, move: "8b9b", score: { type: "cp", value: 90 } },
      { rank: 4, move: "9c9d", score: { type: "cp", value: 80 } },
      { rank: 5, move: "8b4b", score: { type: "cp", value: 60 } },
    ];
    expect(filterOpeningCompatibleCandidates({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["3c3d", "2b8h+", "4a3b", "3a4b", "4c4d", "4b4c"],
      plannedMoves: [{ usi: "8b4b" }],
      candidates,
    }).map(({ rank, move }) => ({ rank, move }))).toEqual([
      { rank: 1, move: "9c9d" },
      { rank: 2, move: "8b4b" },
    ]);
    expect(filterOpeningCompatibleCandidates({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["8b4b"],
      candidates,
    })).toEqual(candidates);
  });

  it("keeps the 6b and 7b king route open until Yababozu reaches the 7b king shape", () => {
    expect(filterOpeningCompatibleCandidates({
      strategyId: "yababozu",
      color: "white",
      playedMoves: ["8b4b"],
      plannedMoves: [{ usi: "5a6b" }],
      candidates: [
        { rank: 1, move: "6a6b", score: { type: "cp", value: 100 } },
        { rank: 2, move: "5a6b", score: { type: "cp", value: 80 } },
        { rank: 3, move: "9c9d", score: { type: "cp", value: 60 } },
      ],
    }).map(({ rank, move }) => ({ rank, move }))).toEqual([
      { rank: 1, move: "5a6b" },
      { rank: 2, move: "9c9d" },
    ]);
  });

  it("rejects a plan move with a large evaluation drop", () => {
    expect(chooseSafeOpeningMove("2g2f", [
      { rank: 1, move: "6i7h", score: { type: "cp", value: 120 } },
      { rank: 4, move: "2g2f", score: { type: "cp", value: -500 } },
    ])).toEqual({ usi: "6i7h", source: "ai", scoreLoss: 620 });
  });

  it("prioritizes the Yababozu book line within a wider safety margin", () => {
    expect(openingGuideScoreLossLimit("yababozu", "strategy")).toBe(600);
    expect(openingGuideScoreLossLimit("shiken", "strategy")).toBe(250);
    expect(openingGuideScoreLossLimit("yababozu", "castle")).toBe(500);

    const candidates = [
      { rank: 1, move: "8b8d", score: { type: "cp", value: 180 } },
      { rank: 4, move: "8b4b", score: { type: "cp", value: -320 } },
    ];
    expect(chooseSafeOpeningMove(
      "8b4b",
      candidates,
      openingGuideScoreLossLimit("yababozu", "strategy"),
    )).toEqual({ usi: "8b4b", source: "plan", scoreLoss: 500 });
    expect(chooseSafeOpeningMove(
      "8b4b",
      candidates,
      openingGuideScoreLossLimit("shiken", "strategy"),
    )).toEqual({ usi: "8b8d", source: "ai", scoreLoss: 500 });
  });
});
