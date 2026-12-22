import { OPENING_GUIDE_OVERRIDES } from "../../data/opening-guide-overrides.mjs";
import { parseSfenBoard } from "../rules/sfen-board.mjs";
import {
  formationDistance,
  formationProgressMoves,
  formationVariantsForColor,
  mirrorSquare,
  OPENING_GUIDE_MAX_DISTANCE,
} from "./opening-distance.mjs";

export { OPENING_GUIDE_MAX_DISTANCE };

// The built-in catalogue remains the stable fixture for the core unit tests. The
// generated editor data is configuration, and is enabled in browser/production builds.
// 本番と同じデータで確かめるテスト(opening-guide-integrity.test.mjs)は、OPENING_GUIDE_EDITOR_OVERRIDES=1で読む。
const EDITOR_OVERRIDES_ENABLED = typeof process === "undefined"
  || process.env.VITEST !== "true"
  || process.env.OPENING_GUIDE_EDITOR_OVERRIDES === "1";

const YOKOFUDORI_MOVE_POSITION_PREREQUISITES = Object.freeze({
  // ▲同飛・▲同歩は、相手の歩がその地点へ来たときだけ案内する。
  "2h2d": [{ square: "2d", owner: "opponent", kind: "P" }],
  "8g8f": [{ square: "8f", owner: "opponent", kind: "P" }],
  // 標準形の▲3四飛は、△同飛まで8筋を交換し、3四歩が残る局面で案内する。
  "2d3d": [
    { square: "8f", owner: "opponent", kind: "R" },
    { square: "3d", owner: "opponent", kind: "P" },
  ],
});

export const OPENING_GUIDE_ROUTINES = Object.freeze([
  Object.freeze({
    id: "kakugawari",
    token: "@kakugawari",
    label: "角換わり手順",
    description: "7六歩で角道を開け、2二角成を狙います。待つ間は2六歩・2五歩・7八金、8五歩には7七角・8八銀で備えます。",
    previewMoves: Object.freeze(["7g7f", "3c3d", "8h2b+", "3a2b"]),
  }),
]);

function applyEditorOverride(definition, kind) {
  if (!EDITOR_OVERRIDES_ENABLED) return definition;
  const saved = OPENING_GUIDE_OVERRIDES[`${kind}:${definition.id}`];
  if (!saved) return definition;
  const completion = saved.completionVariants?.length === 1
    ? { completionSquares: saved.completionVariants[0], completionVariants: undefined }
    : { completionSquares: undefined, completionVariants: saved.completionVariants ?? [] };
  return {
    ...definition,
    label: saved.label,
    family: saved.classification?.family || definition.family,
    // エディターの定跡一覧に並んでいる以上、内部補助ではなく選択可能な戦法として扱う。
    ...(kind === "strategy" ? { guideSelectable: true } : {}),
    ...(kind === "castle" ? {
      menuGroup: saved.classification?.menuGroup || definition.menuGroup,
      contexts: saved.classification?.contexts?.length ? saved.classification.contexts : definition.contexts,
    } : {}),
    // エディターで未設定なら組み込みのほぼ完成形を残す。
    nearCompletions: Array.isArray(saved.nearCompletions)
      ? saved.nearCompletions
      : definition.nearCompletions,
    blackMoves: saved.guideMoves,
    movePositionPrerequisites: saved.movePositionPrerequisites,
    moveConditionBranches: saved.moveConditionBranches,
    completionChoices: saved.completionChoices?.enabled ? {
      prompt: saved.completionChoices.prompt,
      strategyIds: saved.completionChoices.strategyIds,
    } : undefined,
    ...completion,
  };
}

function definitionsWithEditorOverrides(definitions, kind) {
  if (!EDITOR_OVERRIDES_ENABLED) return definitions;
  const byId = new Map(definitions.map((definition) => [definition.id, definition]));
  const result = definitions.map((definition) => applyEditorOverride(definition, kind));
  for (const saved of Object.values(OPENING_GUIDE_OVERRIDES)) {
    if (saved.kind !== kind || byId.has(saved.id)) continue;
    result.push(applyEditorOverride({
      id: saved.id,
      label: saved.label,
      family: saved.classification?.family,
      detectionNames: [saved.label],
      strictOrder: true,
      historyCompletes: true,
      blackMoves: [],
    }, kind));
  }
  return result;
}

const OPENING_STRATEGY_DEFINITIONS = [
  {
    id: "ibisha",
    label: "居飛車",
    family: "ibisha",
    guideSelectable: true,
    // 大きな方針を完成させてから、銀の使い方を派生戦法として選ばせる。
    completionChoices: {
      prompt: "居飛車の形ができたよ。次に目指す攻め方を選んでね",
      strategyIds: ["bougin", "hayaguri-gin", "koshikake-gin"],
    },
    detectionNames: [],
    blackMoves: ["2g2f", "2f2e"],
  },
  {
    id: "aigakari",
    label: "相掛かり",
    family: "aigakari",
    guideSelectable: false,
    detectionNames: ["相掛かり", "AlphaZero流相掛かり"],
    blackMoves: ["2g2f", "2f2e"],
  },
  {
    id: "yokofudori",
    label: "横歩取り",
    family: "yokofudori",
    guideSelectable: false,
    detectionNames: ["横歩取り"],
    strictOrder: true,
    historyCompletes: true,
    // 3四の横歩を取った飛車を基準に盤面からも判定する。
    completionSquares: [["3d", "R"]],
    movePositionPrerequisites: YOKOFUDORI_MOVE_POSITION_PREREQUISITES,
    blackMoves: ["7g7f", "2g2f", "2f2e", "6i7h", "2e2d", "2h2d", "8g8f", "2d3d"],
  },
  {
    id: "yokofudori-33-bishop",
    label: "横歩取り3三角型",
    family: "yokofudori",
    detectionNames: ["横歩取り3三角戦法", "横歩取り3三角型"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["2f", "R"], ["7h", "G"], ["7f", "P"]],
    movePositionPrerequisites: {
      ...YOKOFUDORI_MOVE_POSITION_PREREQUISITES,
      // 青野流へ進まず、△3三角には3六飛、△8四飛には2六飛と引く従来型。
      "3d3f": [{ square: "3c", owner: "opponent", kind: "B" }],
      "3f2f": [{ square: "8d", owner: "opponent", kind: "R" }],
    },
    blackMoves: [
      "7g7f", "2g2f", "2f2e", "6i7h", "2e2d", "2h2d", "8g8f", "2d3d",
      "3d3f", "3f2f",
    ],
  },
  {
    id: "hineribisha",
    label: "ひねり飛車",
    family: "aigakari",
    detectionNames: ["ひねり飛車"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["3f", "R"], ["7g", "N"], ["7h", "G"]],
    movePositionPrerequisites: YOKOFUDORI_MOVE_POSITION_PREREQUISITES,
    blackMoves: [
      "2g2f", "2f2e", "6i7h", "2e2d", "2h2d", "8g8f", "2d2f", "2f3f",
      "7g7f", "8i7g",
    ],
  },
  {
    id: "gangi-strategy",
    label: "雁木戦法",
    family: "gangi",
    guideSelectable: false,
    detectionNames: ["雁木"],
    strictOrder: true,
    completionSquares: [
      ["6g", "S"], ["7h", "G"], ["5h", "G"], ["6i", "K"],
    ],
    blackMoves: ["7g7f", "6g6f", "7i6h", "6h6g", "6i7h", "4i5h", "5i6i"],
  },
  {
    id: "kakugawari",
    label: "角換わり",
    family: "kakugawari",
    guideSelectable: false,
    detectionNames: ["角換わり", "一手損角換わり"],
    completionRequiresBishopExchange: true,
    blackMoves: ["@kakugawari", "2g2f", "2f2e"],
  },
  {
    id: "kakugawari-koshikake-gin",
    label: "角換わり腰掛け銀",
    family: "kakugawari",
    detectionNames: ["角換わり腰掛け銀"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["5f", "S"]],
    completionRequiredMoves: ["7i8h"],
    completionRequiresBishopExchange: true,
    // 待機中に指した2六歩・2五歩・7八金・8八銀は、後続手順では着手履歴により消化済みになる。
    // 角交換がすぐ成立した場合には、定型の完了後に未着手のものだけを案内する。
    blackMoves: [
      "@kakugawari", "2g2f", "2f2e", "6i7h", "7i8h",
      "4g4f", "3i4h", "4h4g", "4g5f",
    ],
  },
  {
    id: "yagura-strategy",
    label: "矢倉戦法",
    family: "yagura",
    guideSelectable: false,
    detectionNames: ["矢倉", "金矢倉"],
    blackMoves: ["7g7f", "6g6f", "7i6h", "6h7g"],
  },
  {
    id: "suzume-zashi",
    label: "雀刺し",
    family: "yagura",
    detectionNames: ["雀刺し"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["7g", "S"], ["1g", "L"], ["1h", "R"]],
    blackMoves: [
      "7g7f", "6g6f", "7i6h", "6h7g", "1g1f", "1f1e", "1i1g", "2h1h",
    ],
  },
  {
    id: "yagura-37-silver",
    label: "矢倉3七銀",
    family: "yagura",
    detectionNames: ["矢倉3七銀", "矢倉３七銀"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["7g", "S"], ["3g", "S"]],
    blackMoves: ["7g7f", "6g6f", "7i6h", "6h7g", "3g3f", "3i4h", "4h3g"],
  },
  {
    id: "morishita-system",
    label: "森下システム",
    family: "yagura",
    detectionNames: ["森下システム"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["7g", "S"], ["3g", "S"], ["6i", "K"], ["7h", "G"]],
    // 編集データと同じ手順。角を7九から6八へ引き、玉の入城路を空ける。
    blackMoves: [
      "7g7f", "6g6f", "7i7h", "7h7g", "4i5h", "6i7h", "5h6g", "8h7i",
      "3i4h", "3g3f", "5i6i", "7i6h", "2g2f", "2f2e",
    ],
  },
  {
    id: "kakugawari-45-knight",
    label: "角換わり4五桂速攻",
    family: "kakugawari",
    detectionNames: ["角換わり4五桂速攻", "角換わり４五桂速攻"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["4e", "N"]],
    completionRequiredMoves: ["7i8h"],
    completionRequiresBishopExchange: true,
    blackMoves: [
      "@kakugawari", "2g2f", "2f2e", "7i8h",
      "4g4f", "3g3f", "2i3g", "3g4e",
    ],
  },
  {
    id: "aono-ryu",
    label: "横歩取り青野流",
    family: "yokofudori",
    detectionNames: ["横歩取り青野流", "青野流"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["3d", "R"], ["5h", "K"], ["3f", "P"], ["3g", "N"]],
    movePositionPrerequisites: {
      ...YOKOFUDORI_MOVE_POSITION_PREREQUISITES,
      // 青野流は△3三角に対して5八玉と上がり、右桂を3七へ活用する。
      "5i5h": [{ square: "3c", owner: "opponent", kind: "B" }],
    },
    blackMoves: [
      "7g7f", "2g2f", "2f2e", "6i7h", "2e2d", "2h2d", "8g8f", "2d3d",
      "5i5h", "3g3f", "2i3g",
    ],
  },
  {
    id: "gangi-right-shiken",
    label: "雁木右四間",
    family: "gangi",
    detectionNames: ["雁木右四間", "右四間飛車"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["6g", "S"], ["5g", "S"], ["4h", "R"]],
    blackMoves: [
      "7g7f", "6g6f", "7i6h", "6h6g", "5g5f", "4g4f", "3i4h", "4h5g", "2h4h",
    ],
  },
  {
    id: "shiken",
    label: "ノーマル四間飛車",
    family: "shiken",
    detectionNames: ["四間飛車", "ノーマル四間飛車"],
    blackMoves: ["7g7f", "6g6f", "2h6h"],
  },
  {
    id: "yababozu",
    label: "やばボーズ流",
    family: "special",
    detectionNames: ["やばボーズ流"],
    strictOrder: true,
    adaptiveOrder: true,
    // 角交換後の金・銀・右玉型を一度組めば、その後に攻めへ転じても完成扱いを保つ。
    historyCompletes: true,
    // 通常形（6九飛・7七桂）と、腰掛け銀へ5六銀で対抗する形のどちらも完成形とする。
    completionVariants: [
      [["6i", "R"], ["6g", "S"], ["7h", "G"], ["7g", "N"], ["3h", "K"]],
      [["2h", "R"], ["5f", "S"], ["7h", "G"], ["3h", "K"]],
    ],
    // 相手が角道を開けた後に角を交換し、相手が銀で取り返してから金銀を上がる。
    availability: {
      byColor: {
        black: {
          requiredHistory: ["3c3d"],
          requiredHistoryBeforeMoves: [
            { move: "6i7h", required: "3a2b" },
            { move: "7i6h", required: "3a2b" },
          ],
        },
        white: {
          requiredHistory: ["7g7f"],
          requiredHistoryBeforeMoves: [
            { move: "4a3b", required: "7i8h" },
            { move: "3a4b", required: "7i8h" },
          ],
        },
      },
    },
    // 先手側へ正規化した通常形。後手では左右反転して案内する。
    blackMoves: [
      "7g7f", "8h2b+", "6i7h", "7i6h", "6g6f", "6h6g",
      "2h6h", "5i4h", "4h3h", "8i7g", "6h6i",
    ],
    planVariants: {
      // 相手の腰掛け銀が6筋へ歩を進めた場合は、飛車を振らず5六銀で争点を受ける。
      koshikakeSixthFile: [
        "7g7f", "8h2b+", "6i7h", "7i6h", "6g6f", "6h6g",
        "6g5f", "5i4h", "4h3h", "8i7g",
      ],
    },
    movePrerequisites: {
      "8h2b+": ["7g7f"],
      "6i7h": ["8h2b+"],
      // やばボーズ流の土台は「角交換→7八金」。銀より先に必ず金を上がる。
      "7i6h": ["6i7h"],
      "6g6f": ["6i7h", "7i6h"],
      "6h6g": ["6g6f", "7i6h"],
      "2h6h": ["6h6g"],
      "5i4h": ["2h6h"],
      "4h3h": ["5i4h"],
      "8i7g": ["4h3h"],
      "6h6i": ["8i7g"],
    },
    movePrerequisitesByVariant: {
      koshikakeSixthFile: {
        "6g5f": ["6h6g"],
        "5i4h": ["6g5f"],
        "4h3h": ["5i4h"],
        "8i7g": ["4h3h"],
      },
    },
    // 飛車を四間へ振るまでは、金などが横移動の経路を塞がないようにする。
    planReservations: [
      {
        until: "2h6h",
        squares: ["3h", "4h", "5h", "6h"],
        fromSquares: ["2h", "6i", "7i", "6g", "6h", "7h"],
      },
      {
        until: "4h3h",
        squares: ["4h", "3h"],
        fromSquares: ["5i", "4h"],
      },
      {
        until: "6h6i",
        squares: ["6i"],
        fromSquares: ["6h"],
      },
    ],
  },
  {
    id: "fujii-system",
    label: "藤井システム",
    family: "shiken",
    detectionNames: ["藤井システム"],
    blackMoves: ["7g7f", "6g6f", "2h6h", "1g1f", "8h7g", "3i3h", "6i5h", "7i7h"],
  },
  {
    id: "sangen",
    label: "ノーマル三間飛車",
    family: "sangen",
    detectionNames: ["三間飛車", "ノーマル三間飛車"],
    blackMoves: ["7g7f", "6g6f", "2h7h"],
  },
  {
    id: "nakabisha",
    label: "原始中飛車",
    family: "nakabisha",
    detectionNames: ["中飛車", "ゴキゲン中飛車"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["5h", "R"], ["5e", "P"], ["5g", "S"]],
    blackMoves: ["5g5f", "2h5h", "5f5e", "7i6h", "6h5g"],
  },
  {
    id: "gokigen",
    label: "ゴキゲン中飛車",
    family: "nakabisha",
    detectionNames: ["ゴキゲン中飛車"],
    strictOrder: true,
    adaptiveOrder: true,
    historyCompletes: true,
    completionVariants: [
      [["5h", "R"], ["5e", "P"], ["5g", "S"], ["3h", "K"]],
      [["5h", "R"], ["5e", "P"], ["6f", "S"], ["3h", "K"]],
      [["8h", "R"], ["7g", "S"], ["3h", "K"]],
      [["5h", "R"], ["2h", "K"], ["3h", "S"]],
    ],
    blackMoves: [
      "7g7f", "5g5f", "2h5h", "5f5e", "7i6h", "6h5g", "5i4h", "4h3h",
    ],
    planVariants: {
      superSpeedSilver: [
        "7g7f", "5g5f", "2h5h", "5f5e", "7i6h", "6h5g", "5g6f", "5i4h", "4h3h",
      ],
      maruyamaVaccine: [
        "7g7f", "5g5f", "2h5h", "7i8h", "8h7g", "5h8h", "5i4h", "4h3h",
      ],
      avoidUltraRapid: [
        "7g7f", "5g5f", "2h5h", "5i4h", "4h3h", "3h2h", "3i3h",
      ],
    },
    movePrerequisites: {
      "5g5f": ["7g7f"],
      "2h5h": ["5g5f"],
      "5f5e": ["2h5h"],
      "7i6h": ["2h5h"],
      "6h5g": ["7i6h"],
      "5i4h": ["2h5h"],
      "4h3h": ["5i4h"],
    },
    movePrerequisitesByVariant: {
      superSpeedSilver: {
        "5g6f": ["6h5g"],
        "5i4h": ["5g6f"],
      },
      maruyamaVaccine: {
        "7i8h": ["2h5h"],
        "8h7g": ["7i8h"],
        "5h8h": ["8h7g"],
        "5i4h": ["5h8h"],
      },
      avoidUltraRapid: {
        "5i4h": ["2h5h"],
        "4h3h": ["5i4h"],
        "3h2h": ["4h3h"],
        "3i3h": ["3h2h"],
      },
    },
    planReservations: [
      {
        until: "2h5h",
        squares: ["3h", "4h", "5h"],
        fromSquares: ["2h"],
      },
    ],
  },
  {
    id: "mukai",
    label: "ノーマル向かい飛車",
    family: "mukai",
    detectionNames: ["向かい飛車", "ダイレクト向かい飛車"],
    blackMoves: ["7g7f", "8h7g", "2h8h"],
  },
  {
    id: "ishida",
    label: "早石田",
    family: "sangen",
    detectionNames: ["石田流", "早石田"],
    blackMoves: ["7g7f", "7f7e", "2h7h", "7h7f"],
  },
  {
    id: "bougin",
    label: "棒銀",
    // 相掛かり・角換わり・矢倉・対振り飛車などで使われる戦型横断の作戦。
    family: "ibisha",
    detectionNames: ["棒銀"],
    // 2七銀はまだ途中。盤面検出が「棒銀」を返しても、2六銀までは定跡手として案内する。
    completionSquares: [["2f", "S"]],
    // 最初の2六歩と同じUSIになるため、現在の駒種を見て最後の2六銀を区別する。
    completionAdvance: { from: "2g", kind: "S", move: "2g2f" },
    // 2六銀から攻撃へ出た後も、2六歩・2六銀の2回を指した履歴で完成状態を保つ。
    completionMoveCounts: { "2g2f": 2 },
    blackMoves: ["2g2f", "2f2e", "3i3h", "3h2g", "2g2f"],
  },
  {
    id: "right-shiken",
    label: "右四間飛車",
    family: "anti-ranging",
    detectionNames: ["右四間飛車"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["4h", "R"], ["5f", "S"], ["4f", "P"]],
    blackMoves: ["7g7f", "4g4f", "3i4h", "4h4g", "4g5f", "2h4h"],
  },
  {
    id: "right-shiken-elmo",
    label: "右四間飛車エルモ囲い",
    family: "anti-ranging",
    // 右四間飛車の完成だけで囲いまで完成扱いにしないよう、戦型名では判定しない。
    detectionNames: [],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [
      ["7h", "K"], ["6h", "S"], ["7i", "G"], ["5i", "G"],
      ["4h", "R"], ["5f", "S"], ["4f", "P"],
    ],
    // 先にエルモ囲いへ玉を入れてから、4筋へ銀・飛車を集める。
    blackMoves: [
      "7g7f", "5i6h", "6h7h", "7i6h", "6i7i", "4i5i",
      "3i4h", "4g4f", "4h4g", "4g5f", "2h4h",
    ],
    planReservations: [
      // 飛車が4八へ回るまで、通り道の3八・4八を寄り道で塞がない。
      { until: "2h4h", squares: ["3h", "4h"], fromSquares: ["2h"] },
    ],
  },
  {
    id: "hayaguri-gin",
    label: "早繰り銀",
    family: "ibisha",
    guideSelectable: false,
    detectionNames: ["早繰り銀"],
    blackMoves: ["3g3f", "3i4h", "4h3g", "3g4f"],
  },
  {
    id: "koshikake-gin",
    label: "腰掛け銀",
    family: "ibisha",
    guideSelectable: false,
    detectionNames: ["腰掛け銀"],
    blackMoves: ["4g4f", "3i4h", "4h4g", "4g5f"],
  },
  {
    id: "sodebisha",
    label: "袖飛車",
    family: "anti-ranging",
    detectionNames: ["袖飛車"],
    strictOrder: true,
    completionSquares: [["3h", "R"], ["3f", "P"]],
    blackMoves: ["3g3f", "2h3h"],
  },
  {
    id: "chikatetsu-bisha",
    label: "地下鉄飛車",
    family: "anti-ranging",
    detectionNames: ["地下鉄飛車"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [
      ["9i", "R"], ["9h", "L"], ["6f", "B"], ["7g", "N"],
      ["8h", "S"], ["7h", "K"], ["3g", "N"], ["4h", "S"],
    ],
    blackMoves: [
      "7g7f", "8h6f", "7i8h", "8i7g",
      "6i6h", "5i6i", "6i7h", "4i5h", "5g5f",
      "9i9h", "3g3f", "2i3g", "3i4h", "2h2i", "2i9i",
    ],
    // 一段目の線路と、端攻めに使う角・桂・香を寄り道で壊さない。
    planReservations: [
      {
        until: "2i9i",
        squares: [
          "2i", "3i", "4i", "5i", "6i", "7i", "8i", "9i",
          "6f", "7g", "8h", "6h", "7h", "5h", "9h", "3g", "4h",
        ],
        fromSquares: ["2h", "2i", "3i", "4i", "5i", "6i", "7i", "8i", "9i"],
      },
    ],
  },
  {
    id: "onigoroshi",
    label: "鬼殺し",
    family: "special",
    detectionNames: ["鬼殺し"],
    blackMoves: ["7g7f", "7f7e", "8i7g"],
  },
  {
    id: "sujichigai-kaku",
    label: "筋違い角",
    family: "special",
    detectionNames: ["筋違い角"],
    strictOrder: true,
    availability: {
      colors: ["black"],
      requiredHistory: ["3c3d"],
      requiredHistoryBeforeMoves: [
        { move: "8h2b+", required: "3c3d" },
        { move: "B*4e", required: "3a2b" },
      ],
    },
    blackMoves: ["7g7f", "8h2b+", "B*4e", "4e3d", "6g6f"],
  },
  {
    id: "kakuto-fu",
    label: "角頭歩戦法",
    family: "special",
    detectionNames: ["角頭歩"],
    strictOrder: true,
    availability: {
      colors: ["black"],
      requiredHistory: ["3c3d"],
    },
    blackMoves: ["7g7f", "8g8f", "8f8e", "8h7g"],
  },
  {
    id: "hashikaku-nakabisha",
    label: "端角中飛車",
    family: "nakabisha",
    detectionNames: ["端角中飛車"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [["9g", "B"], ["5h", "R"], ["5g", "S"]],
    blackMoves: ["9g9f", "8h9g", "5g5f", "2h5h", "7i6h", "6h5g"],
    planReservations: [
      { until: "8h9g", squares: ["9g"], fromSquares: ["8h"] },
      { until: "2h5h", squares: ["5h"], fromSquares: ["2h"] },
      { until: "6h5g", squares: ["6h", "5g"], fromSquares: ["7i", "6h"] },
    ],
  },
  {
    id: "shin-onigoroshi",
    label: "新鬼殺し",
    family: "sangen",
    detectionNames: ["新鬼殺し"],
    strictOrder: true,
    availability: { colors: ["black"] },
    blackMoves: ["7g7f", "7f7e", "2h7h", "7h7f", "8i7g", "7i6h"],
  },
  {
    id: "first-78-rook",
    label: "7八飛戦法",
    family: "sangen",
    detectionNames: ["7八飛戦法"],
    strictOrder: true,
    availability: { colors: ["black"], maxHistoryLength: 0 },
    blackMoves: ["2h7h", "7g7f", "7f7e", "7h7f"],
  },
  {
    id: "second-32-rook",
    label: "2手目3二飛戦法",
    family: "sangen",
    detectionNames: ["2手目3二飛戦法"],
    strictOrder: true,
    availability: {
      colors: ["white"],
      opponentFirstMove: "7g7f",
      maxHistoryLength: 1,
    },
    // 先手側の7八飛を180度反転すると、後手の3二飛になる。
    blackMoves: ["2h7h", "7g7f", "7f7e", "7h7f"],
  },
  {
    id: "torizashi",
    label: "鳥刺し",
    family: "anti-ranging",
    detectionNames: ["鳥刺し"],
    strictOrder: true,
    completionSquares: [["7i", "B"], ["4f", "S"]],
    blackMoves: ["5g5f", "7i6h", "6h5g", "8h7i", "5g4f"],
  },
  {
    id: "ahiru",
    label: "アヒル囲い",
    family: "special",
    detectionNames: ["アヒル囲い", "アヒル戦法"],
    strictOrder: true,
    historyCompletes: true,
    completionSquares: [
      ["5h", "K"], ["3i", "G"], ["7i", "G"], ["2f", "R"],
      ["4h", "S"], ["6h", "S"], ["9g", "B"],
    ],
    blackMoves: [
      "2g2f", "2f2e", "3i4h", "9g9f", "2h2f", "7i6h",
      "6i7i", "8h9g", "4i3i", "5i5h", "1g1f",
    ],
    planVariants: {
      bishopHeadAttack: ["2g2f", "2f2e", "3i4h", "2h2f", "2f3f"],
    },
  },
  {
    id: "pacman",
    label: "パックマン",
    family: "special",
    detectionNames: ["パックマン", "シン・パックマン"],
    // 後手が初手7六歩へ4四歩と誘い、角で取られた場合だけ成立する。
    availability: {
      colors: ["white"],
      opponentFirstMove: "7g7f",
      requiredHistoryBeforeMoves: [{ move: "8b4b", required: "8h4d" }],
    },
    blackMoves: ["6g6f", "2h6h"],
  },
  {
    id: "ureshino",
    label: "嬉野流",
    family: "special",
    detectionNames: ["嬉野流"],
    strictOrder: true,
    completionSquares: [["5g", "S"]],
    blackMoves: ["7i6h", "5g5f", "6h5g"],
  },
];

const YAGURA_INTEGRATED_CASTLE = Object.freeze({
  label: "金矢倉",
  completionSquares: [["8h", "K"], ["7g", "S"], ["7h", "G"], ["6g", "G"]],
  blackMoves: ["8h7i", "4i5h", "5h6g", "5i6h", "6h7h", "7h8h", "6i7h"],
});

/**
 * 戦法の手順に囲いまで含める一体型。囲い欄は選ばせず、ここで定めた手順を囲いの段階として扱う。
 * 手順は戦法の完成後に続けて指す前提で、編集データの戦法手順と重なる手は一度だけ案内する。
 * blackMovesを持たない項目は、戦法の手順そのものが囲いを含む。
 */
const INTEGRATED_STRATEGY_CASTLES = Object.freeze({
  "suzume-zashi": YAGURA_INTEGRATED_CASTLE,
  "yagura-37-silver": YAGURA_INTEGRATED_CASTLE,
  "morishita-system": {
    label: "金矢倉",
    completionSquares: YAGURA_INTEGRATED_CASTLE.completionSquares,
    // 6九玉型から、角を6八へ引いて空いた7九を経由して8八へ入城する。
    blackMoves: ["6i7i", "7i8h"],
  },
  "kakugawari-koshikake-gin": {
    label: "6八玉・4八金・2九飛",
    completionSquares: [["6h", "K"], ["4h", "G"], ["2i", "R"]],
    blackMoves: ["3g3f", "2i3g", "2h2i", "4i4h", "5i6h"],
  },
  "gangi-right-shiken": {
    label: "雁木",
    completionSquares: [["6i", "K"], ["7h", "G"], ["5h", "G"], ["6g", "S"], ["5g", "S"]],
    blackMoves: ["6i7h", "4i5h", "5i6i"],
  },
  "chikatetsu-bisha": { label: "7八玉型" },
  "right-shiken-elmo": { label: "エルモ囲い" },
  "fujii-system": { label: "居玉" },
});

/** 囲いの手順に戦法まで含める一体型。戦法欄は選ばせない。 */
const INTEGRATED_CASTLE_IDS = new Set(["right-king", "migigyoku-habu"]);

function withIntegratedCastle(strategy) {
  const integrated = INTEGRATED_STRATEGY_CASTLES[strategy.id];
  return {
    ...strategy,
    integrated: Boolean(integrated),
    integratedCastleLabel: integrated?.label ?? "",
    integratedCastle: integrated?.blackMoves ? Object.freeze({
      id: `${strategy.id}:castle`,
      label: integrated.label,
      detectionNames: [],
      strictOrder: true,
      completionSquares: integrated.completionSquares,
      blackMoves: integrated.blackMoves,
    }) : undefined,
  };
}

// 戦法の「ほぼ完成形」。達したら完全形まで続けるか選ばせる。升は先手基準。
const STRATEGY_NEAR_COMPLETIONS = {
  "right-shiken": [{
    id: "before-rook-swing", label: "右四間飛車（飛車を回る前）", squares: [["5f", "S"], ["4f", "P"]],
  }],
  "morishita-system": [{
    id: "yagura-37-silver", label: "矢倉3七銀の形", squares: [["7g", "S"], ["3g", "S"], ["7h", "G"]],
  }],
  "chikatetsu-bisha": [{
    id: "before-rook-swing",
    label: "地下鉄飛車（飛車を回す前）",
    squares: [["9h", "L"], ["6f", "B"], ["7g", "N"], ["8h", "S"], ["7h", "K"], ["3g", "N"], ["4h", "S"]],
  }],
  ahiru: [{
    id: "before-edge-bishop",
    label: "アヒル囲い（端角の前）",
    squares: [["5h", "K"], ["3i", "G"], ["7i", "G"], ["2f", "R"], ["4h", "S"], ["6h", "S"]],
  }],
};

/**
 * 戦法・囲いの定義。項目が多く定義ごとに異なるため、よく使う項目だけ型を書く。
 * @typedef {{ id: string, label: string, family?: string, menuGroup?: string, [key: string]: any }} OpeningDefinition
 */

/** @type {OpeningDefinition[]} */
export const OPENING_STRATEGIES = definitionsWithEditorOverrides(
  OPENING_STRATEGY_DEFINITIONS.map((strategy) => (STRATEGY_NEAR_COMPLETIONS[strategy.id]
    ? { ...strategy, nearCompletions: STRATEGY_NEAR_COMPLETIONS[strategy.id] }
    : strategy)),
  "strategy",
).map(withIntegratedCastle);

const OPENING_CASTLE_DEFINITIONS = [
  {
    id: "half-mino",
    label: "片美濃",
    detectionNames: ["片美濃"],
    strictOrder: true,
    completionSquares: [["2h", "K"], ["3h", "S"], ["4i", "G"]],
    blackMoves: ["5i4h", "4h3h", "3h2h", "3i3h"],
  },
  {
    id: "mino",
    label: "本美濃",
    detectionNames: ["美濃囲い", "本美濃", "高美濃囲い", "銀冠"],
    completionSquares: [["2h", "K"], ["3h", "S"], ["5h", "G"]],
    blackMoves: ["2h6h", "5i4h", "4h3h", "3h2h", "3i3h", "6i5h"],
  },
  {
    id: "high-mino",
    label: "高美濃",
    detectionNames: ["高美濃", "高美濃囲い"],
    completionSquares: [["2h", "K"], ["3h", "S"], ["4g", "G"], ["4i", "G"]],
    blackMoves: ["2h6h", "5i4h", "4h3h", "3h2h", "3i3h", "6i5h", "4g4f", "5h4g"],
  },
  {
    id: "diamond-mino",
    label: "ダイヤモンド美濃",
    detectionNames: ["ダイヤモンド美濃"],
    strictOrder: true,
    completionSquares: [
      ["2h", "K"], ["3h", "S"], ["4g", "S"], ["4i", "G"], ["5h", "G"],
    ],
    blackMoves: [
      "5g5f", "5f5e", "4g4f", "7i7h", "7h6g", "6g5f", "5f4g",
      "2h6h", "5i4h", "4h3h", "3h2h", "3i3h", "6i5h",
    ],
  },
  {
    id: "renmei-mino",
    label: "連盟美濃",
    detectionNames: ["連盟美濃"],
    strictOrder: true,
    completionSquares: [["2h", "K"], ["3i", "S"], ["4h", "G"], ["5i", "G"]],
    blackMoves: ["7g7f", "6g6f", "2h6h", "5i4h", "4h3h", "3h2h", "4i4h", "6i5i"],
  },
  {
    id: "silver-crown",
    label: "振り飛車銀冠",
    detectionNames: ["銀冠", "端玉銀冠"],
    completionSquares: [["2h", "K"], ["2g", "S"], ["3h", "G"], ["4g", "G"]],
    blackMoves: ["2h6h", "5i4h", "4h3h", "3h2h", "3i3h", "6i5h", "4g4f", "5h4g", "2g2f", "3h2g", "4i3h"],
  },
  {
    id: "furibisha-anaguma",
    label: "振り飛車穴熊",
    detectionNames: ["振り飛車穴熊", "四枚穴熊"],
    strictOrder: true,
    completionSquares: [["1i", "K"], ["2h", "S"], ["3i", "G"], ["3h", "G"]],
    blackMoves: [
      "5i4h", "4h3h", "3h2h", "1i1h", "2h1i", "3i2h",
      "4i3i", "6i5h", "5h4h", "4h3h",
    ],
  },
  {
    id: "furibisha-elmo",
    label: "振り飛車エルモ",
    detectionNames: ["振り飛車エルモ"],
    strictOrder: true,
    completionSquares: [["3h", "K"], ["4h", "S"], ["3i", "G"]],
    blackMoves: ["5i4h", "4h3h", "3i4h", "4i3i"],
  },
  {
    id: "funagakoi",
    label: "舟囲い",
    detectionNames: ["舟囲い", "箱入り娘"],
    completionSquares: [["7h", "K"], ["5h", "G"], ["7i", "S"], ["8h", "B"]],
    blackMoves: ["5i6h", "6h7h", "4i5h"],
  },
  {
    id: "hakoiri-musume",
    label: "箱入り娘",
    detectionNames: ["箱入り娘"],
    strictOrder: true,
    completionSquares: [["7h", "K"], ["6h", "G"], ["6i", "G"], ["8h", "B"]],
    blackMoves: ["5i6h", "6h7h", "4i5h", "5h6h"],
  },
  {
    id: "early-castle",
    label: "早囲い",
    detectionNames: ["早囲い"],
    strictOrder: true,
    // 早囲いは7九の角が形の一部(角を先に引いて玉を入れる)。金矢倉と見分けるため、角を完成の条件に残す。
    completionSquares: [
      ["8h", "K"], ["7g", "S"], ["7h", "G"], ["6g", "G"], ["7i", "B"],
    ],
    blackMoves: [
      "7g7f", "7i6h", "6h7g", "4i5h", "6g6f", "5h6g",
      "8h7i", "5i6h", "6h7h", "7h8h", "6i7h",
    ],
  },
  {
    id: "yagura",
    label: "金矢倉",
    detectionNames: ["矢倉", "金矢倉", "銀矢倉", "総矢倉"],
    strictOrder: true,
    // 矢倉は7七銀・7八金・6七金の3枚と入城した8八の玉で完成(角・桂は入れない。docs/design/opening-guide-ux-design.mdの14-2)。
    completionSquares: [["8h", "K"], ["7g", "S"], ["7h", "G"], ["6g", "G"]],
    // よくある手順(14-8)。角道を開け、7八銀→7七銀、7八金・5八金→6七金(6六歩を先に)、5六歩、6九玉、
    // 角を7九から6八へ引いて玉の通り道を空け、7九玉→8八玉で入城。角換わりで角がいなければ角の手は飛ばす。
    blackMoves: [
      "7g7f", "7i7h", "7h7g", "6i7h", "4i5h", "6g6f", "5h6g",
      "5g5f", "5i6i", "8h7i", "7i6h", "6i7i", "7i8h",
    ],
    // 相手が角道を開けていたら(3四歩・3五歩)、7八銀のあとすぐ6六歩で角道を閉じる。
    earlyMoves: { "6g6f": [{ alternatives: [{ square: "3d", owner: "opponent", kind: "P" }, { square: "3e", owner: "opponent", kind: "P" }] }] },
  },
  {
    id: "doi-yagura",
    label: "土居矢倉",
    detectionNames: ["土居矢倉"],
    strictOrder: true,
    completionSquares: [["7h", "K"], ["7g", "S"], ["6g", "G"], ["5h", "G"]],
    blackMoves: [
      "7g7f", "8h6f", "6f5e", "6g6f", "7i6h", "6h7g", "5i6h", "6h7h",
      "6i6h", "6h6g", "4i5h",
    ],
  },
  {
    id: "kikusui-yagura",
    label: "菊水矢倉",
    detectionNames: ["菊水矢倉"],
    strictOrder: true,
    completionSquares: [["8i", "K"], ["8h", "S"], ["7h", "G"], ["7g", "N"], ["6g", "G"]],
    blackMoves: [
      "7g7f", "8h6f", "6f5e", "6g6f", "7i6h", "6h7g", "7g8h", "8i7g",
      "5i6h", "6h7h", "7h8i", "6i7h", "4i5h", "5h6h", "6h6g",
    ],
  },
  {
    id: "elmo",
    label: "エルモ囲い",
    detectionNames: ["エルモ囲い"],
    strictOrder: true,
    completionSquares: [["7h", "K"], ["6h", "S"], ["7i", "G"], ["5i", "G"]],
    blackMoves: ["5i6h", "6h7h", "7i6h", "6i7i", "4i5i"],
  },
  {
    id: "gangi",
    label: "雁木",
    detectionNames: ["雁木"],
    strictOrder: true,
    completionSquares: [
      ["6i", "K"], ["7h", "G"], ["5h", "G"], ["6g", "S"], ["5g", "S"],
    ],
    blackMoves: [
      "7g7f", "6g6f", "7i6h", "6h6g", "6i7h", "4i5h",
      "5i6i", "3i4h", "5g5f", "4h5g",
    ],
  },
  {
    id: "left-mino",
    label: "左美濃",
    detectionNames: ["左美濃", "居角左美濃", "天守閣美濃"],
    strictOrder: true,
    // 角は7七に上がり、4九の金を5八へ寄せて完成。6九の金は動かさない。
    // 完成の条件に角は入れない(角換わりのあとも組める。14-2)。角の手は角がいるときだけ指す。
    completionSquares: [["8h", "K"], ["7h", "S"], ["6i", "G"], ["5h", "G"]],
    blackMoves: ["7g7f", "8h7g", "7i7h", "5i6h", "6h7i", "7i8h", "4i5h"],
  },
  {
    id: "tenshukaku-mino",
    label: "天守閣美濃",
    detectionNames: ["天守閣美濃"],
    strictOrder: true,
    completionSquares: [["8g", "K"], ["7h", "S"], ["6i", "G"]],
    blackMoves: ["7g7f", "8g8f", "8h6f", "7i7h", "5i6h", "6h7i", "7i8h", "8h8g"],
  },
  {
    id: "ibisha-anaguma",
    label: "居飛車穴熊",
    detectionNames: ["居飛車穴熊", "松尾流穴熊"],
    strictOrder: true,
    completionSquares: [
      ["9i", "K"], ["9h", "L"], ["8h", "S"], ["7h", "G"], ["7g", "N"],
    ],
    blackMoves: [
      "7g7f", "8h6f", "8i7g", "7i8h", "6i7h", "9i9h",
      "5i6i", "6i7i", "7i8i", "8i9i",
    ],
  },
  {
    id: "matsuo-anaguma",
    label: "松尾流穴熊",
    detectionNames: ["松尾流穴熊"],
    strictOrder: true,
    completionSquares: [
      ["9i", "K"], ["9h", "L"], ["8i", "N"], ["8h", "S"],
      ["7i", "S"], ["7h", "G"], ["6g", "G"],
    ],
    blackMoves: [
      "7g7f", "8h6f", "6f5e", "6g6f", "5g5f",
      "5i6h", "6h7h", "7h8h", "9i9h", "8h9i",
      "7i8h", "6i7h", "4i5h", "5h6g",
      "3i4h", "4h5g", "5g6h", "6h7i",
    ],
  },
  {
    id: "millennium",
    label: "ミレニアム",
    detectionNames: ["ミレニアム", "振り飛車ミレニアム"],
    strictOrder: true,
    completionSquares: [
      ["8i", "K"], ["8h", "S"], ["7h", "G"], ["7i", "G"], ["7g", "N"],
    ],
    blackMoves: [
      "7g7f", "3i4h", "5g5f", "4i5h", "5i6h", "6h7h",
      "8h6f", "8i7g", "7i8h", "6i7i", "7h8i", "5h6h", "6h7h",
    ],
  },
  {
    id: "right-king",
    label: "右玉",
    // 戦型判定は4八玉だけでも成立するため、補助では完成形を直接確認する。
    detectionNames: [],
    strictOrder: true,
    completionSquares: [
      ["4h", "K"], ["7h", "G"], ["6g", "S"],
      ["4g", "S"], ["3g", "N"], ["2i", "R"],
    ],
    blackMoves: [
      "7g7f", "6g6f", "7i6h", "6h6g", "3i4h", "4g4f",
      "4h4g", "3g3f", "6i7h", "5i4h", "2i3g", "2h2i",
    ],
  },
  {
    id: "kinmusou",
    label: "金無双",
    detectionNames: ["金無双", "離れ金無双", "銀冠金無双"],
    strictOrder: true,
    completionSquares: [
      ["3h", "K"], ["2h", "S"], ["4h", "G"], ["5h", "G"],
    ],
    blackMoves: [
      "5i4h", "4h3h", "3i2h", "4i4h", "6i5h",
    ],
  },
  {
    id: "half-kinmusou",
    label: "片金無双",
    detectionNames: ["片金無双"],
    strictOrder: true,
    completionSquares: [["3h", "K"], ["2h", "S"], ["4h", "G"]],
    blackMoves: ["5i4h", "4h3h", "3i2h", "4i4h"],
  },
  {
    id: "right-yagura",
    label: "右矢倉",
    detectionNames: ["右矢倉"],
    strictOrder: true,
    completionSquares: [["2h", "K"], ["3g", "S"], ["3h", "G"], ["8h", "R"]],
    blackMoves: [
      "3g3f", "3i4h", "4h3g",
      "5i4h", "4h3h", "3h2h", "4i3h",
    ],
  },
  {
    id: "osumi",
    label: "大隅囲い",
    detectionNames: ["大隅囲い"],
    strictOrder: true,
    completionSquares: [["3h", "K"], ["4h", "G"]],
    blackMoves: ["5i4h", "4h3h", "4i4h"],
  },
  {
    id: "nakazumai",
    label: "中住まい",
    detectionNames: ["中住まい", "中原囲い"],
    strictOrder: true,
    completionSquares: [["5h", "K"], ["3h", "G"], ["7h", "G"], ["4h", "S"]],
    blackMoves: ["5i5h", "6i7h", "4i3h", "3i4h"],
  },
  {
    id: "nakahara",
    label: "中原囲い",
    detectionNames: ["中原囲い"],
    strictOrder: true,
    completionSquares: [["6i", "K"], ["7h", "G"], ["5i", "G"], ["4h", "S"]],
    blackMoves: ["6i7h", "3i4h", "5i6i", "4i5i"],
  },
  {
    id: "kanigakoi",
    label: "カニ囲い",
    detectionNames: ["カニ囲い"],
    strictOrder: true,
    completionSquares: [["6i", "K"], ["7h", "G"], ["6h", "S"], ["5h", "G"]],
    blackMoves: ["6i7h", "7i6h", "5i6i", "4i5h"],
  },
  // ---- 上の囲い(docs/design/opening-guide-ux-design.mdの14-5)。完成の条件は形の判定の規則(formation-rules.mjs・ひらがなすいしょう)と同じ駒の位置。
  // evolvesFromは進化のもと(もとの囲いを1回完成させると使え、もとの囲いの完成のあとに「この先」で続けられる)。
  {
    id: "silver-crown-anaguma",
    label: "銀冠穴熊",
    detectionNames: ["銀冠穴熊"],
    strictOrder: true,
    evolvesFrom: "ibisha-anaguma",
    completionSquares: [["9i", "K"], ["9h", "L"], ["8i", "N"], ["8h", "G"], ["8g", "S"], ["7h", "G"]],
    blackMoves: [
      "7g7f", "8h6f", "9i9h", "5i6h", "6h7h", "7h8h", "8h9i",
      "8g8f", "7i8h", "8h8g", "6i7h", "7h8h", "4i5h", "5h6h", "6h7h",
    ],
  },
  {
    id: "big4",
    label: "ビッグ4",
    detectionNames: ["ビッグ4"],
    strictOrder: true,
    evolvesFrom: "silver-crown-anaguma",
    completionSquares: [["9i", "K"], ["9h", "L"], ["8i", "N"], ["8h", "G"], ["7h", "G"], ["8g", "S"], ["7g", "S"]],
    blackMoves: [
      "7g7f", "8h6f", "9i9h", "5i6h", "6h7h", "7h8h", "8h9i",
      "8g8f", "7i8h", "8h8g", "6i7h", "7h8h", "4i5h", "5h6h", "6h7h",
      "3i4h", "5g5f", "4h5g", "5g6h", "6h7g",
    ],
  },
  {
    id: "yagura-anaguma",
    label: "矢倉穴熊",
    distanceLimit: 18,
    detectionNames: ["矢倉穴熊"],
    strictOrder: true,
    evolvesFrom: "yagura",
    completionSquares: [["9i", "K"], ["9h", "L"], ["8i", "N"], ["8h", "S"], ["7h", "G"], ["7g", "S"], ["6g", "G"], ["7f", "P"]],
    blackMoves: [
      "7g7f", "7i7h", "7h7g", "6i7h", "4i5h", "6g6f", "5h6g",
      "5g5f", "5i6i", "8h7i", "7i6h", "6i7i", "7i8h",
      "9i9h", "8h9i", "6h4f", "3i4h", "4h5g", "5g6h", "6h7i", "7i8h",
    ],
  },
  {
    id: "ibisha-silver-crown",
    label: "居飛車銀冠",
    detectionNames: ["居飛車銀冠"],
    strictOrder: true,
    evolvesFrom: "left-mino",
    completionSquares: [["8h", "K"], ["8g", "S"], ["7h", "G"], ["6g", "G"]],
    blackMoves: ["7g7f", "8h7g", "7i7h", "5i6h", "6h7i", "7i8h", "4i5h", "8g8f", "7h8g", "6i7h", "6g6f", "5h6g"],
  },
  {
    id: "half-silver-crown",
    label: "片銀冠",
    detectionNames: ["片銀冠"],
    strictOrder: true,
    evolvesFrom: "half-mino",
    completionSquares: [["2h", "K"], ["2g", "S"], ["3h", "G"], ["2f", "P"]],
    blackMoves: ["2h6h", "5i4h", "4h3h", "3h2h", "3i3h", "2g2f", "3h2g", "4i3h"],
  },
  {
    id: "four-mino",
    label: "四枚美濃",
    detectionNames: ["四枚美濃"],
    strictOrder: true,
    evolvesFrom: "high-mino",
    completionSquares: [["2h", "K"], ["3h", "S"], ["4i", "G"], ["4g", "G"], ["4f", "S"]],
    blackMoves: [
      "2h7h", "5i4h", "4h3h", "3h2h", "3i3h", "6i5h", "4g4f", "5h4g",
      "4f4e", "5g5f", "7i6h", "6h5g", "5g4f",
    ],
  },
  {
    id: "hishi-yagura",
    label: "菱矢倉",
    detectionNames: ["菱矢倉"],
    strictOrder: true,
    evolvesFrom: "yagura",
    completionSquares: [["8h", "K"], ["7g", "S"], ["7h", "G"], ["6g", "G"], ["6f", "S"], ["6e", "P"]],
    blackMoves: [
      "7g7f", "7i7h", "7h7g", "6i7h", "4i5h", "6g6f", "5h6g",
      "5g5f", "5i6i", "8h7i", "7i6h", "6i7i", "7i8h",
      "6f6e", "3i4h", "4h5g", "5g6f",
    ],
    earlyMoves: { "6g6f": [{ alternatives: [{ square: "3d", owner: "opponent", kind: "P" }, { square: "3e", owner: "opponent", kind: "P" }] }] },
  },
  {
    id: "gintachi-yagura",
    label: "銀立ち矢倉",
    detectionNames: ["銀立ち矢倉"],
    strictOrder: true,
    evolvesFrom: "yagura",
    completionSquares: [["8h", "K"], ["7f", "S"], ["7e", "P"], ["7h", "G"], ["6g", "G"]],
    blackMoves: [
      "7g7f", "7i7h", "7h7g", "6i7h", "4i5h", "6g6f", "5h6g",
      "5g5f", "5i6i", "8h7i", "7i6h", "6i7i", "7i8h",
      "7f7e", "7g7f",
    ],
    earlyMoves: { "6g6f": [{ alternatives: [{ square: "3d", owner: "opponent", kind: "P" }, { square: "3e", owner: "opponent", kind: "P" }] }] },
  },
  {
    id: "hayamino",
    label: "早美濃",
    detectionNames: ["早美濃"],
    strictOrder: true,
    completionSquares: [["3h", "K"], ["4h", "S"], ["4i", "G"]],
    blackMoves: ["5i4h", "4h3h", "3i4h"],
  },
  {
    id: "kimura-mino",
    label: "木村美濃",
    detectionNames: ["木村美濃"],
    strictOrder: true,
    completionSquares: [["2h", "K"], ["3h", "G"], ["4g", "S"], ["2g", "P"]],
    blackMoves: ["2h6h", "5i4h", "4h3h", "3h2h", "3i4h", "4g4f", "4h4g", "4i3h"],
  },
  {
    id: "amano-yagura",
    label: "天野矢倉",
    detectionNames: ["天野矢倉"],
    strictOrder: true,
    completionSquares: [["7h", "K"], ["6h", "G"], ["6g", "G"], ["7g", "S"]],
    blackMoves: ["7g7f", "6g6f", "7i7h", "7h7g", "4i5h", "5h6g", "6i6h", "5i6i", "6i7h"],
  },
  {
    id: "bonanza",
    label: "ボナンザ囲い",
    detectionNames: ["ボナンザ囲い"],
    completionSquares: [["6f", "B"], ["7g", "S"], ["7h", "K"], ["6h", "G"], ["5h", "G"]],
    blackMoves: ["7g7f", "8h6f", "7i7h", "7h7g", "5i6h", "6h7h", "6i6h", "4i5h"],
  },
];

export const OPENING_CASTLE_GROUPS = [
  { id: "static-quick", label: "対振り飛車（居飛車側）／急戦囲い" },
  { id: "static-left-mino", label: "対振り飛車（居飛車側）／左美濃系" },
  { id: "static-anaguma", label: "対振り飛車（居飛車側）／穴熊系" },
  { id: "aibisha-yagura", label: "対居飛車／矢倉系" },
  { id: "aibisha-gangi", label: "対居飛車／雁木系" },
  { id: "aibisha-nakazumai", label: "対居飛車／中住まい系" },
  { id: "aibisha-balance", label: "対居飛車／バランス型・その他" },
  { id: "ranging-mino", label: "振り飛車側／美濃囲い系" },
  { id: "ranging-anaguma", label: "振り飛車側／穴熊系" },
  { id: "ranging-elmo", label: "振り飛車側／エルモ系" },
  { id: "double-ranging", label: "相振り飛車／金無双・矢倉系" },
  { id: "shared-other", label: "複数戦型／その他" },
];

const CASTLE_CLASSIFICATION = {
  "half-mino": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  mino: { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "high-mino": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "diamond-mino": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "renmei-mino": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "silver-crown": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "furibisha-anaguma": { family: "anaguma", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-anaguma" },
  "furibisha-elmo": { family: "elmo", contexts: ["anti-static-ranging"], menuGroup: "ranging-elmo" },
  funagakoi: { family: "funagakoi", contexts: ["anti-ranging-static"], menuGroup: "static-quick" },
  "hakoiri-musume": { family: "funagakoi", contexts: ["anti-ranging-static"], menuGroup: "static-quick" },
  "early-castle": { family: "yagura", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
  elmo: { family: "elmo", contexts: ["anti-ranging-static"], menuGroup: "static-quick" },
  yagura: { family: "yagura", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
  "doi-yagura": { family: "yagura", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
  "kikusui-yagura": { family: "yagura", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
  gangi: { family: "gangi", contexts: ["aibisha"], menuGroup: "aibisha-gangi" },
  "left-mino": { family: "left-mino", contexts: ["anti-ranging-static"], menuGroup: "static-left-mino" },
  "tenshukaku-mino": { family: "left-mino", contexts: ["anti-ranging-static"], menuGroup: "static-left-mino" },
  "ibisha-anaguma": { family: "anaguma", contexts: ["anti-ranging-static"], menuGroup: "static-anaguma" },
  "matsuo-anaguma": { family: "anaguma", contexts: ["anti-ranging-static"], menuGroup: "static-anaguma" },
  millennium: { family: "millennium", contexts: ["anti-ranging-static", "anti-static-ranging"], menuGroup: "shared-other" },
  "right-king": { family: "balance", contexts: ["aibisha", "anti-ranging-static"], menuGroup: "aibisha-balance" },
  kinmusou: { family: "kinmusou", contexts: ["double-ranging"], menuGroup: "double-ranging" },
  "half-kinmusou": { family: "kinmusou", contexts: ["double-ranging"], menuGroup: "double-ranging" },
  "right-yagura": { family: "yagura", contexts: ["double-ranging"], menuGroup: "double-ranging" },
  osumi: { family: "funagakoi", contexts: ["anti-ranging-static"], menuGroup: "static-quick" },
  nakazumai: { family: "nakazumai", contexts: ["aibisha"], menuGroup: "aibisha-nakazumai" },
  nakahara: { family: "nakazumai", contexts: ["aibisha"], menuGroup: "aibisha-nakazumai" },
  kanigakoi: { family: "balance", contexts: ["aibisha"], menuGroup: "aibisha-balance" },
  bonanza: { family: "balance", contexts: ["aibisha"], menuGroup: "aibisha-balance" },
  "silver-crown-anaguma": { family: "anaguma", contexts: ["anti-ranging-static"], menuGroup: "static-anaguma" },
  big4: { family: "anaguma", contexts: ["anti-ranging-static"], menuGroup: "static-anaguma" },
  "yagura-anaguma": { family: "anaguma", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
  "ibisha-silver-crown": { family: "left-mino", contexts: ["anti-ranging-static"], menuGroup: "static-left-mino" },
  "half-silver-crown": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "four-mino": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "hishi-yagura": { family: "yagura", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
  "gintachi-yagura": { family: "yagura", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
  hayamino: { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "kimura-mino": { family: "mino", contexts: ["anti-static-ranging", "double-ranging"], menuGroup: "ranging-mino" },
  "amano-yagura": { family: "yagura", contexts: ["aibisha"], menuGroup: "aibisha-yagura" },
};

// 実戦でよく止まる「ほぼ完成形」。達したら完全形まで続けるか選ばせる。升は先手基準。
const CASTLE_NEAR_COMPLETIONS = {
  mino: [{ id: "kata-mino", label: "片美濃", squares: [["2h", "K"], ["3h", "S"], ["4i", "G"]] }],
  "high-mino": [{ id: "kata-mino", label: "片美濃", squares: [["2h", "K"], ["3h", "S"], ["4i", "G"]] }],
  "silver-crown": [{
    id: "taka-mino", label: "高美濃", squares: [["2h", "K"], ["3h", "S"], ["4g", "G"], ["4i", "G"]],
  }],
  "diamond-mino": [{
    id: "hon-mino", label: "本美濃", squares: [["2h", "K"], ["3h", "S"], ["4i", "G"], ["5h", "G"]],
  }],
  "furibisha-anaguma": [{
    id: "kin-ichimai-anaguma", label: "穴熊（金1枚）", squares: [["1i", "K"], ["2h", "S"], ["3i", "G"]],
  }],
  yagura: [{
    id: "nyujo-mae-yagura", label: "入城前の矢倉", squares: [["7i", "K"], ["7g", "S"], ["7h", "G"], ["6g", "G"]],
  }],
  "ibisha-anaguma": [{
    id: "gin-anaguma", label: "銀穴熊（金寄り前）", squares: [["9i", "K"], ["9h", "L"], ["8h", "S"]],
  }],
  "matsuo-anaguma": [{
    id: "ibisha-anaguma", label: "居飛車穴熊", squares: [["9i", "K"], ["9h", "L"], ["8h", "S"], ["7h", "G"]],
  }],
  kinmusou: [{ id: "kata-kinmusou", label: "片金無双", squares: [["3h", "K"], ["2h", "S"], ["4h", "G"]] }],
  "left-mino": [{
    id: "kinagari-mae-left-mino", label: "金上がり前の左美濃", squares: [["8h", "K"], ["7h", "S"], ["6i", "G"], ["7g", "B"]],
  }],
  elmo: [{
    id: "kinyose-mae-elmo", label: "金寄り前のエルモ", squares: [["7h", "K"], ["6h", "S"], ["7i", "G"]],
  }],
  gangi: [{
    id: "migigin-mae-gangi", label: "右銀上がり前の雁木", squares: [["6i", "K"], ["7h", "G"], ["5h", "G"], ["6g", "S"]],
  }],
  funagakoi: [{
    id: "kin-mae-funagakoi", label: "金上がり前の舟囲い", squares: [["7h", "K"], ["7i", "S"], ["8h", "B"]],
  }],
};

/** @type {OpeningDefinition[]} */
export const OPENING_CASTLES = definitionsWithEditorOverrides(OPENING_CASTLE_DEFINITIONS.map((castle) => ({
  ...castle,
  ...CASTLE_CLASSIFICATION[castle.id],
  ...(CASTLE_NEAR_COMPLETIONS[castle.id] ? { nearCompletions: CASTLE_NEAR_COMPLETIONS[castle.id] } : {}),
})), "castle").map((castle) => ({ ...castle, integrated: INTEGRATED_CASTLE_IDS.has(castle.id) }));

/** 自作の定跡(docs/design/custom-opening-design.md)のidの頭。公式の定義・上書きデータとは混ぜない。 */
export const CUSTOM_OPENING_PREFIX = "my-";
/** 採用した「みんなの定跡」のidの頭。 */
export const COMMUNITY_OPENING_PREFIX = "cm-";

/** 自作の定跡か。 */
export function isCustomOpeningId(id) {
  // 自作(my-)と、採用した「みんなの定跡」(cm-)。
  return typeof id === "string" && (id.startsWith(CUSTOM_OPENING_PREFIX) || id.startsWith(COMMUNITY_OPENING_PREFIX));
}

/**
 * 自作の定跡の定義を、戦法・囲いの一覧に入れ直す(前に入れた自作は外す)。my-openings.mjsのbuildMyOpeningDefinitionの形。
 * 一覧そのものを書き換えるので、idで引くすべての処理(案内・完成判定・作戦カード)がそのまま自作を扱える。
 * @param {{ kind: "strategy" | "castle", definition: OpeningDefinition }[]} entries
 */
export function setCustomOpeningDefinitions(entries = []) {
  for (const list of [OPENING_STRATEGIES, OPENING_CASTLES]) {
    for (let index = list.length - 1; index >= 0; index -= 1) {
      if (isCustomOpeningId(list[index].id)) list.splice(index, 1);
    }
  }
  for (const id of [...castleDistanceLimits.keys()]) if (isCustomOpeningId(id)) castleDistanceLimits.delete(id);
  for (const key of [...strategySuggestionTargets.keys()]) if (isCustomOpeningId(key)) strategySuggestionTargets.delete(key);
  for (const { kind, definition } of entries) {
    if (!isCustomOpeningId(definition?.id)) continue;
    if (kind === "strategy") OPENING_STRATEGIES.push({ ...definition, integrated: false, custom: true });
    else OPENING_CASTLES.push({ ...definition, integrated: false, custom: true });
  }
}

/**
 * 選択中の戦法・囲いから、実際に案内する2つの段階の定義を決める。
 * 一体型の戦法では囲い欄を無視して内蔵の囲い手順を使い、一体型の囲いでは戦法欄を無視する。
 */
export function resolveOpeningPlanDefinitions(strategyId, castleId) {
  const strategy = OPENING_STRATEGIES.find(({ id }) => id === strategyId);
  if (strategy?.integrated) return { strategy, castle: strategy.integratedCastle };
  const castle = OPENING_CASTLES.find(({ id }) => id === castleId);
  if (castle?.integrated) return { strategy: undefined, castle };
  return { strategy, castle };
}

/** 戦法欄・囲い欄の一方だけで作戦が決まる一体型かを返す。 */
export function isIntegratedOpening(id, kind) {
  const definitions = kind === "strategy" ? OPENING_STRATEGIES : OPENING_CASTLES;
  return Boolean(id && definitions.find((definition) => definition.id === id)?.integrated);
}

const STATIC_ROOK_STRATEGIES = new Set([
  "ibisha", "aigakari", "yokofudori", "yokofudori-33-bishop", "hineribisha", "gangi-strategy",
  "kakugawari", "yagura-strategy", "suzume-zashi", "yagura-37-silver",
  "kakugawari-koshikake-gin",
  "morishita-system", "kakugawari-45-knight", "aono-ryu", "gangi-right-shiken", "bougin",
  "right-shiken", "right-shiken-elmo", "hayaguri-gin", "koshikake-gin", "ureshino",
  "sujichigai-kaku", "kakuto-fu", "torizashi", "ahiru", "sodebisha", "chikatetsu-bisha",
]);
const RANGING_ROOK_STRATEGIES = new Set([
  "shiken", "yababozu", "fujii-system", "sangen", "nakabisha", "gokigen",
  "mukai", "ishida", "hashikaku-nakabisha", "shin-onigoroshi",
  "first-78-rook", "second-32-rook",
]);
const STATIC_ROOK_CASTLES = new Set([
  "funagakoi", "hakoiri-musume", "early-castle", "yagura", "doi-yagura", "kikusui-yagura", "elmo",
  "gangi", "left-mino", "tenshukaku-mino", "ibisha-anaguma", "matsuo-anaguma",
  "right-king", "osumi", "nakazumai", "nakahara", "kanigakoi", "bonanza",
  "silver-crown-anaguma", "big4", "yagura-anaguma", "ibisha-silver-crown", "hishi-yagura", "gintachi-yagura", "amano-yagura",
]);
const RANGING_ROOK_CASTLES = new Set([
  "half-mino", "mino", "high-mino", "diamond-mino", "renmei-mino", "silver-crown",
  "furibisha-anaguma", "furibisha-elmo", "kinmusou", "half-kinmusou", "right-yagura",
  "half-silver-crown", "four-mino", "hayamino", "kimura-mino",
]);

export function openingDefinitionRookStyle(id, kind) {
  if (isCustomOpeningId(id)) {
    const custom = (kind === "strategy" ? OPENING_STRATEGIES : OPENING_CASTLES).find((definition) => definition.id === id);
    const style = custom?.classification?.rookStyle;
    return ["static", "ranging"].includes(style) ? style : undefined;
  }
  const configured = EDITOR_OVERRIDES_ENABLED
    ? OPENING_GUIDE_OVERRIDES[`${kind}:${id}`]?.classification?.rookStyle
    : undefined;
  if (["static", "ranging", "both"].includes(configured)) return configured;
  const staticIds = kind === "strategy" ? STATIC_ROOK_STRATEGIES : STATIC_ROOK_CASTLES;
  const rangingIds = kind === "strategy" ? RANGING_ROOK_STRATEGIES : RANGING_ROOK_CASTLES;
  if (staticIds.has(id)) return "static";
  if (rangingIds.has(id)) return "ranging";
  return undefined;
}

/** 先後で成立条件が異なる戦法の、手番側に適用する利用条件。 */
export function openingAvailabilityForColor(definition, color = "black") {
  const availability = definition?.availability;
  if (!availability) return undefined;
  const { byColor, ...shared } = availability;
  return byColor?.[color] ? { ...shared, ...byColor[color] } : shared;
}

// 戦法と囲いが一体になっており、もう片方と組み合わせられない定義。
const STANDALONE_OPENING_IDS = Object.freeze({
  strategy: new Set(["ahiru"]),
  castle: new Set(["right-king", "migigyoku-habu"]),
});

/** 選ぶと相方(戦法なら囲い、囲いなら戦法)を選べなくなる定義か。 */
export function isStandaloneOpening(id, kind) {
  // 戦法と囲いの一体型（雀刺し・右玉など）も、相方と組み合わせない。
  return Boolean(id) && ((STANDALONE_OPENING_IDS[kind]?.has(id) ?? false) || isIntegratedOpening(id, kind));
}

const BASIC_RANGING_ROOK_CHOICES = Object.freeze([
  { id: "shiken", label: "四間飛車（基本）" },
  { id: "sangen", label: "三間飛車" },
  { id: "nakabisha", label: "中飛車" },
  { id: "mukai", label: "向かい飛車" },
]);

/** 振り飛車専用の囲いを選んだとき、先に選ばせる基本的な振り先。 */
export function rangingRookStrategyChoices(castleId, availableStrategyIds) {
  if (openingDefinitionRookStyle(castleId, "castle") !== "ranging") return [];
  const incompatible = new Set(
    castleId === "diamond-mino" ? ["sangen", "nakabisha", "mukai"]
      : ["mino", "high-mino", "silver-crown", "furibisha-anaguma", "kinmusou"].includes(castleId)
        ? ["nakabisha"] : [],
  );
  // 四枚美濃は4六銀の道(6八・5七)を四間飛車・中飛車の飛車がふさぐ(docs/design/opening-guide-ux-design.mdの14-5)。
  const compatibleIds = castleId === "right-yagura"
    ? new Set(["mukai"])
    : castleId === "four-mino" ? new Set(["sangen", "mukai"]) : null;
  const available = Array.isArray(availableStrategyIds)
    ? new Set(availableStrategyIds)
    : null;
  return BASIC_RANGING_ROOK_CHOICES.filter(({ id }) => (
    !incompatible.has(id)
    &&
    (!compatibleIds || compatibleIds.has(id))
    && (!available || available.has(id))
  ));
}

/** 大分類の戦法が完成したあと、続けて選べる派生戦法を返す。 */
export function openingStrategyCompletionChoices(strategyId, availableStrategyIds) {
  const definition = OPENING_STRATEGIES.find(({ id }) => id === strategyId);
  const configuredIds = definition?.completionChoices?.strategyIds;
  if (!Array.isArray(configuredIds) || !configuredIds.length) return [];
  const available = Array.isArray(availableStrategyIds) ? new Set(availableStrategyIds) : null;
  return configuredIds.map((id) => OPENING_STRATEGIES.find((strategy) => strategy.id === id))
    .filter((strategy) => strategy && strategy.id !== strategyId && (!available || available.has(strategy.id)));
}

export function mirrorUsiMove(usi) {
  return usi.replace(/([1-9])([a-i])/g, (_, file, rank) => (
    `${10 - Number(file)}${String.fromCharCode(
      "a".charCodeAt(0) + "i".charCodeAt(0) - rank.charCodeAt(0),
    )}`
  ));
}

/** 現在の飛車位置と序盤の着手から、居飛車／振り飛車への確定を判定する。 */
export function inferOpeningRookStyle({ color = "black", playedMoves = [], currentSfen = "" }) {
  const canonicalMoves = color === "white" ? playedMoves.map(mirrorUsiMove) : playedMoves;
  const board = parseSfenBoard(currentSfen);
  const rook = [...board.entries()].find(([, piece]) => (
    piece.color === color && piece.kind === "R"
  ));
  if (rook) {
    const square = color === "white" ? mirrorUsiMove(rook[0]) : rook[0];
    // 初期筋以外へ飛車を振っていれば、他の手順より強い確定材料とする。
    // 4筋へ出す右四間飛車だけは、飛車を横へ動かしても居飛車として扱う。
    if (square[0] !== "2") return square[0] === "4" ? "static" : "ranging";
  }
  if (canonicalMoves.some((move) => /^2h4[a-i]/.test(move))) return "static";
  if (canonicalMoves.some((move) => /^2h[3-9][a-i]/.test(move))) return "ranging";
  // 飛車先、4八銀、角交換はいずれも居飛車側へ進んだ明確な手掛かり。
  if (canonicalMoves.some((move) => (
    move === "2g2f" || move === "2f2e" || move === "3i4h" || move === "8h2b+"
  ))) return "static";
  return undefined;
}

function canonicalMovesForColor(moves, color) {
  return color === "white" ? moves.map(mirrorUsiMove) : moves;
}

function openingStrategyPlan(strategy, {
  color = "black",
  playedMoves = [],
  opponentMoves = [],
  opponentFormations = [],
} = {}) {
  if (!strategy) return { moves: [], variant: "default" };
  if (strategy.id === "gokigen") {
    const played = new Set(canonicalMovesForColor(playedMoves, color));
    const opponent = new Set(canonicalMovesForColor(
      opponentMoves,
      color === "black" ? "white" : "black",
    ));
    const vaccineLocked = played.has("5h8h");
    const superSpeedLocked = played.has("5g6f");
    const ultraAvoidanceLocked = played.has("3h2h") || played.has("3i3h");
    const opponentExchangedBishop = opponent.has("8h2b+");
    const opponentShowsUltraRapid = opponent.has("4i5h") && !played.has("5f5e");
    const opponentShowsSuperSpeed = ["3g3f", "3i3h", "3h3g", "3g4f"]
      .some((move) => opponent.has(move));
    if (vaccineLocked || opponentExchangedBishop) {
      return {
        moves: strategy.planVariants?.maruyamaVaccine ?? strategy.blackMoves,
        variant: "maruyamaVaccine",
      };
    }
    if (ultraAvoidanceLocked || opponentShowsUltraRapid) {
      return {
        moves: strategy.planVariants?.avoidUltraRapid ?? strategy.blackMoves,
        variant: "avoidUltraRapid",
      };
    }
    if (superSpeedLocked || opponentShowsSuperSpeed) {
      return {
        moves: strategy.planVariants?.superSpeedSilver ?? strategy.blackMoves,
        variant: "superSpeedSilver",
      };
    }
    return { moves: strategy.blackMoves ?? [], variant: "default" };
  }
  if (strategy.id === "ahiru") {
    const opponent = new Set(canonicalMovesForColor(
      opponentMoves,
      color === "black" ? "white" : "black",
    ));
    const played = new Set(canonicalMovesForColor(playedMoves, color));
    const attackLocked = played.has("2f3f");
    const fullCastleLocked = ["9g9f", "7i6h", "6i7i", "8h9g", "4i3i", "5i5h"]
      .some((move) => played.has(move));
    // 相手側へ正規化すると、こちらから見た3四歩・3三角は7六歩・7七角になる。
    const opponentHasBishopWall = opponent.has("7g7f") && opponent.has("8h7g");
    return attackLocked || (!fullCastleLocked && opponentHasBishopWall)
      ? { moves: strategy.planVariants?.bishopHeadAttack ?? strategy.blackMoves, variant: "bishopHeadAttack" }
      : { moves: strategy.blackMoves ?? [], variant: "default" };
  }
  if (strategy.id !== "yababozu") {
    return { moves: strategy.blackMoves ?? [], variant: "default" };
  }
  const played = new Set(canonicalMovesForColor(playedMoves, color));
  const opponent = new Set(canonicalMovesForColor(
    opponentMoves,
    color === "black" ? "white" : "black",
  ));
  // 一度飛車を振った後で別枝へ切り替えたり、5六銀型から飛車を振ったりしない。
  const normalLocked = played.has("2h6h") || played.has("6h6i");
  const counterLocked = played.has("6g5f");
  const koshikakeDetected = opponentFormations.includes("腰掛け銀");
  const sixthFilePressure = opponent.has("6g6f") || opponent.has("6f6e");
  const useCounter = counterLocked || (!normalLocked && koshikakeDetected && sixthFilePressure);
  return useCounter
    ? { moves: strategy.planVariants?.koshikakeSixthFile ?? strategy.blackMoves, variant: "koshikakeSixthFile" }
    : { moves: strategy.blackMoves ?? [], variant: "default" };
}

const INITIAL_BLACK_PIECES = Object.freeze([
  ["9i", "L"], ["8i", "N"], ["7i", "S"], ["6i", "G"], ["5i", "K"], ["4i", "G"], ["3i", "S"], ["2i", "N"], ["1i", "L"],
  ["8h", "B"], ["2h", "R"],
  ...[9, 8, 7, 6, 5, 4, 3, 2, 1].map((file) => [`${file}g`, "P"]),
]);

/**
 * 手順(先手基準)を、初めの配置から自分の駒だけで指して、1手ごとに「どの駒の手か」を決める。
 * 駒は初めにいたマスで呼ぶ(打った駒は「drop:マス」)。自分の駒がいるマスへ動く手は、そこで駒を交換したとして、いた駒を外す
 * (opening-formation.mjsと同じ)。角換わりの手順(@kakugawari)は7六歩と角の交換として扱う。
 * @param {string[]} moves
 * @returns {{ usi: string, piece: string | null, kind: string | null }[]}
 */
export function trackPlanPieces(moves) {
  const board = new Map(INITIAL_BLACK_PIECES.map(([square, kind]) => [square, { id: square, kind }]));
  return moves.map((usi) => {
    if (usi === "@kakugawari") {
      const pawn = board.get("7g");
      if (pawn) {
        board.delete("7g");
        board.set("7f", pawn);
      }
      board.delete("8h");
      return { usi, piece: "8h", kind: "B" };
    }
    if (usi.startsWith("@")) return { usi, piece: null, kind: null };
    const drop = /^([PLNSGBR])\*([1-9][a-i])$/.exec(usi);
    if (drop) {
      const id = `drop:${drop[2]}`;
      board.set(drop[2], { id, kind: drop[1] });
      return { usi, piece: id, kind: drop[1] };
    }
    const from = usi.slice(0, 2);
    const to = usi.slice(2, 4);
    const piece = board.get(from);
    if (!piece) return { usi, piece: null, kind: null };
    board.delete(from);
    const kind = usi.endsWith("+") && !piece.kind.startsWith("+") ? `+${piece.kind}` : piece.kind;
    board.set(to, { id: piece.id, kind });
    return { usi, piece: piece.id, kind: piece.kind };
  });
}

/**
 * 戦法と囲いの手順を、駒ごとに合わせる(docs/design/opening-guide-integrity-design.mdの5章)。先手基準。
 * - 戦法の手を先に、囲いの手を後ろに並べる。同じ手は一度だけ。
 * - 囲いの手は、囲いだけで指したときに動かす駒が、戦法の手のあとでも同じマスにいるときだけ残す。
 *   戦法が先に動かした駒(戦法の銀、振った飛車)を、囲いが初めの配置のつもりで動かす手は外す。
 *   戦法の手の途中まで同じ道を通る駒(ゴキゲン中飛車の玉の▲4八玉▲3八玉のあとの美濃の▲2八玉)は、そこから続ける。
 * 合わせた手順を自分の駒だけで指して、指せない手があるか、最後の形が戦法・囲いの完成形を満たさないなら、合わない組(conflicts)。
 * @param {{ strategy?: any, castle?: any, strategyMoves?: string[] }} input strategyMovesは戦法の手順(分岐を選んだもの)。省くと戦法の手順
 * @returns {{ steps: { usi: string, phase: "strategy" | "castle" }[], conflicts: string[] }}
 */
export function composeOpeningPlan({ strategy, castle, strategyMoves = strategy?.blackMoves ?? [] }) {
  // 同じ手は一度だけ。ただし同じ升の手でも動かす駒が違えば別の手(戦法の銀の7九→6八と、矢倉の角の7九→6八。14-8)。
  const strategyUsis = new Set(trackPlanPieces(strategyMoves).map(({ usi, piece }) => `${usi}:${piece ?? ""}`));
  const continuation = Boolean(castle) && strategy?.integratedCastle === castle;
  // 戦法の手のあとの、駒ごとのいる場所(初めのマスで呼ぶ)。
  const where = new Map(INITIAL_BLACK_PIECES.map(([square]) => [square, square]));
  for (const { usi, piece } of trackPlanPieces(strategyMoves)) {
    if (!piece || usi.startsWith("@") || usi.includes("*")) {
      if (usi === "@kakugawari") {
        where.set("7g", "7f");
        where.delete("8h");
      }
      continue;
    }
    where.set(piece, usi.slice(2, 4));
  }
  const castleSteps = [];
  // 戦法が動かした駒の行き先。囲いの歩の手(矢倉の5六歩)の行き先を戦法の駒(腰掛け銀の5六銀)がふさぐなら、その歩の手は外す
  // (歩は囲いの完成の条件に入らない。14-8)。
  const strategySquares = new Set([...where].filter(([piece, square]) => piece !== square).map(([, square]) => square));
  const castleKinds = new Map(INITIAL_BLACK_PIECES);
  for (const { usi, piece } of trackPlanPieces(castle?.blackMoves ?? [])) {
    if (piece && !continuation && castleKinds.get(piece) === "P" && strategySquares.has(usi.slice(2, 4))) continue;
    const sameUsi = [...strategyUsis].some((key) => key.startsWith(`${usi}:`));
    if (strategyUsis.has(`${usi}:${piece ?? ""}`) || ((continuation || !piece) && sameUsi)) continue;
    // 囲いの駒が、戦法の手のあとでもこの手の移動元にいるときだけ指す。
    // 戦法に組み込みの囲い(森下システムの金矢倉など)は、戦法の手のあとから続けて書いてあるので、そのまま続ける。
    if (piece && !continuation && !usi.includes("*") && !usi.startsWith("@")) {
      if (where.get(piece) !== usi.slice(0, 2)) continue;
      where.set(piece, usi.slice(2, 4));
    }
    castleSteps.push({ usi, phase: /** @type {const} */ ("castle") });
  }
  const steps = [
    ...strategyMoves.map((usi) => ({ usi, phase: /** @type {const} */ ("strategy") })),
    ...castleSteps,
  ];
  return { steps, conflicts: strategy && castle ? planConflicts(steps, [strategy, castle]) : [] };
}

/**
 * 手順(先手基準)を、初めの配置から自分の駒だけで指した最後の形と、指せなかった手。
 * 歩の交換(歩か飛車が自分の歩のマスへ)以外で、自分の駒がいるマスや通り道をふさがれている手は指せない。
 * @param {{ usi: string, phase?: string }[]} steps
 * @returns {{ board: Map<string, string>, blocked: { usi: string, phase?: string, reason: "no-piece" | "blocked" }[] }}
 */
export function playPlanSteps(steps) {
  const blocked = [];
  const board = new Map(INITIAL_BLACK_PIECES.map(([square, kind]) => [square, kind]));
  for (const { usi, phase } of steps) {
    if (usi === "@kakugawari") {
      board.delete("7g");
      board.set("7f", "P");
      board.delete("8h");
      continue;
    }
    const drop = /^([PLNSGBR])\*([1-9][a-i])$/.exec(usi);
    if (drop) {
      board.set(drop[2], drop[1]);
      continue;
    }
    if (usi.startsWith("@")) continue;
    const from = usi.slice(0, 2);
    const to = usi.slice(2, 4);
    const kind = board.get(from);
    if (!kind) {
      blocked.push({ usi, phase, reason: "no-piece" });
      continue;
    }
    const occupied = board.get(to);
    const exchange = occupied === "P" && (kind === "P" || kind === "R");
    if ((occupied && !exchange) || squaresBetween(usi).some((square) => board.has(square))) {
      blocked.push({ usi, phase, reason: "blocked" });
      continue;
    }
    board.delete(from);
    board.set(to, usi.endsWith("+") && !kind.startsWith("+") ? `+${kind}` : kind);
  }
  return { board, blocked };
}

/** 合わせた手順を自分の駒だけで指して、指せない手と、満たさない完成形を言葉で返す。 */
function planConflicts(steps, definitions) {
  const { board, blocked } = playPlanSteps(steps);
  const conflicts = blocked.map(({ usi, phase, reason }) => (
    `${phase === "castle" ? "囲い" : "戦法"}の${usi}: ${reason === "no-piece" ? "動かす駒がいない" : "自分の駒にふさがれている"}`
  ));
  for (const definition of definitions) {
    const variants = completionVariantsOf(definition);
    if (!variants.length) continue;
    if (!variants.some((squares) => squares.every(([square, kind]) => board.get(square) === kind))) {
      conflicts.push(`${definition.label}の完成形にならない`);
    }
  }
  return conflicts;
}

/** 完成形の候補(先手基準)。 */
export function openingCompletionVariants(definition) {
  return completionVariantsOf(definition);
}

/** 戦法と囲いの組が、駒ごとに合わせて組めるか(合わない組は作戦カードに出さない)。 */
export function openingPlanCompatibility(strategyId, castleId) {
  const { strategy, castle } = resolveOpeningPlanDefinitions(strategyId, castleId);
  if (!strategy || !castle || strategy.integrated) return { compatible: true, conflicts: [] };
  const { conflicts } = composeOpeningPlan({ strategy, castle });
  return { compatible: conflicts.length === 0, conflicts };
}

export function openingPlanSteps(strategyId, castleId, color = "black", context = {}) {
  const { strategy, castle } = resolveOpeningPlanDefinitions(strategyId, castleId);
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  const strategyPlan = openingStrategyPlan(strategy, { ...context, color });
  // 戦法と囲いを駒ごとに合わせる。同じ表記の手を別の駒で後から指す手順があるため、同一フェーズ内は重複を残す。
  const { steps } = composeOpeningPlan({ strategy, castle, strategyMoves: strategyPlan.moves });
  return steps
    .filter(({ usi }) => !usi.startsWith("@"))
    .map(({ usi, phase }) => ({ usi: convert(usi), phase }));
}

const INITIAL_PLAN_SFEN = "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1";

function planStepsWithKinds(steps, color) {
  const pieces = new Map([...parseSfenBoard(INITIAL_PLAN_SFEN)]
    .filter(([, piece]) => piece.color === color)
    .map(([square, piece]) => [square, piece.kind]));
  return steps.map((entry) => {
    const drop = /^([PLNSGBR])\*([1-9][a-i])$/.exec(entry.usi);
    if (drop) {
      pieces.set(drop[2], drop[1]);
      return { ...entry, expectedKind: drop[1] };
    }
    const from = entry.usi.slice(0, 2);
    const to = entry.usi.slice(2, 4);
    const kind = pieces.get(from);
    const resultingKind = kind && entry.usi.endsWith("+") && !kind.startsWith("+")
      ? `+${kind}` : kind;
    if (kind) {
      pieces.delete(from);
      pieces.set(to, resultingKind);
    }
    // 成る手では、移動元にある駒(成る前)と到達後の駒種が異なる。
    return { ...entry, expectedKind: resultingKind, sourceKind: kind };
  });
}

/** 履歴の出現回数を優先し、残りは現在の駒種と到達先で消化する。 */
function pendingPlanSteps(steps, phase, playedMoves, currentSfen, color) {
  // indexはフェーズ内の手順番号。同じUSIが複数回出る手順でも区間を特定できるようにする。
  const entries = planStepsWithKinds(steps, color)
    .filter((entry) => entry.phase === phase)
    .map((entry, index) => ({ ...entry, index }));
  const counts = new Map();
  for (const move of playedMoves) counts.set(move, (counts.get(move) ?? 0) + 1);
  // 手順で先に並ぶほかの段の同じ升の手(別の駒の手)が使った分は数えない(戦法の銀の7i6hと矢倉の角の7i6h。14-8)。
  const all = planStepsWithKinds(steps, color);
  const firstOwn = all.findIndex((entry) => entry.phase === phase);
  all.slice(0, Math.max(0, firstOwn)).forEach((entry) => {
    if (entry.phase !== phase && counts.get(entry.usi)) counts.set(entry.usi, counts.get(entry.usi) - 1);
  });
  const consumed = new Set();
  entries.forEach((entry, index) => {
    const remaining = counts.get(entry.usi) ?? 0;
    if (remaining > 0) {
      consumed.add(index);
      counts.set(entry.usi, remaining - 1);
    }
  });
  if (currentSfen) {
    const board = parseSfenBoard(currentSfen);
    const reached = new Map();
    entries.forEach((entry, index) => {
      if (consumed.has(index) || !entry.expectedKind) return;
      const to = entry.usi.slice(2, 4);
      const piece = board.get(to);
      if (piece?.color === color && piece.kind === entry.expectedKind) {
        reached.set(`${to}:${entry.expectedKind}`, index);
      }
    });
    // 同じ駒が別経路で後の升へ達した場合、そこまでの連続した手順も消化する。
    for (const index of reached.values()) {
      let cursor = index;
      while (!consumed.has(cursor)) {
        consumed.add(cursor);
        const entry = entries[cursor];
        const from = entry.usi.slice(0, 2);
        const previous = entries.findLastIndex((candidate, candidateIndex) => (
          candidateIndex < cursor && candidate.usi.slice(2, 4) === from
          && candidate.expectedKind === (entry.sourceKind ?? entry.expectedKind)
        ));
        if (previous < 0) break;
        cursor = previous;
      }
    }
  }
  // 角換わりなどで自分の角が盤にないときは、囲いの角の手(矢倉の7九角・6八角など)を指したことにする(14-2)。
  // 角は囲いの完成の条件に入れないので、飛ばしても囲いは組める。
  if (currentSfen && !ownBishopOnBoard(currentSfen, color)) {
    entries.forEach((entry, index) => {
      if (entry.phase === "castle" && (entry.sourceKind ?? entry.expectedKind) === "B") consumed.add(index);
    });
  }
  return entries.filter((_, index) => !consumed.has(index));
}

function ownBishopOnBoard(currentSfen, color) {
  return [...parseSfenBoard(currentSfen).values()].some(({ color: owner, kind }) => owner === color && (kind === "B" || kind === "+B"));
}

function alternativePlanMove(entry, legalMoves, board, color) {
  const sourceKind = entry.sourceKind ?? entry.expectedKind;
  if (!sourceKind || !Array.isArray(legalMoves)) return null;
  if (board.get(entry.usi.slice(0, 2))?.color === color
    && board.get(entry.usi.slice(0, 2))?.kind === sourceKind) return null;
  const destination = entry.usi.slice(2, 4);
  const promotes = entry.usi.endsWith("+");
  const move = legalMoves.find((usi) => (
    usi.slice(2, 4) === destination
    && usi.endsWith("+") === promotes
    && usi.slice(0, 2) !== entry.usi.slice(0, 2)
    && board.get(usi.slice(0, 2))?.color === color
    && board.get(usi.slice(0, 2))?.kind === sourceKind
  ));
  return move ? { usi: move, phase: entry.phase } : null;
}

/** 角の所在で交換を判定する。着手者や手順前後には依存しない。 */
const BISHOP_EXCHANGE_MOVES = Object.freeze(["8h2b+", "7g2b+", "8h3c+", "7g3c+"]);

export function bishopExchangeState(currentSfen, color = "black") {
  if (!currentSfen) return "none";
  const board = parseSfenBoard(currentSfen);
  const ownCamp = color === "white" ? ["2b", "3c"] : ["8h", "7g"];
  const hands = String(currentSfen).trim().split(/\s+/)[2] ?? "";
  const opponentHasBishop = hands.includes(color === "white" ? "B" : "b");
  const ownBishopOnBoard = [...board.values()].some(
    ({ color: owner, kind }) => owner === color && (kind === "B" || kind === "+B"),
  );
  if (opponentHasBishop && !ownBishopOnBoard && ownCamp.some((square) => (
    board.get(square)?.color !== color && ["B", "+B"].includes(board.get(square)?.kind)
  ))) return "awaiting-recapture";
  if ([...board.values()].some(({ kind }) => kind === "B" || kind === "+B")) return "none";
  return hands.includes("B") && hands.includes("b") ? "exchanged" : "none";
}

function completedBishopExchange(currentSfen, color, playedMoves) {
  if (currentSfen && bishopExchangeState(currentSfen, color) === "exchanged") return true;
  const own = new Set(canonicalMovesForColor(playedMoves, color));
  return BISHOP_EXCHANGE_MOVES.some((move) => own.has(move));
}

function matchesCompletionSquares(definition, currentSfen, color) {
  const variants = definition?.completionVariants?.length
    ? definition.completionVariants
    : definition?.completionSquares?.length
      ? [definition.completionSquares]
      : [];
  if (!variants.length || !currentSfen) return undefined;
  const board = parseSfenBoard(currentSfen);
  return variants.some((squares) => squares.every(([blackSquare, kind]) => {
    const square = color === "white" ? mirrorUsiMove(blackSquare) : blackSquare;
    const piece = board.get(square);
    return piece?.color === color && piece.kind === kind;
  }));
}

function completionVariantsOf(definition) {
  if (definition?.completionVariants?.length) return definition.completionVariants;
  return definition?.completionSquares?.length ? [definition.completionSquares] : [];
}

const INITIAL_BOARD = parseSfenBoard(INITIAL_PLAN_SFEN);
const castleDistanceLimits = new Map();

function castleDistanceLimit(castle) {
  // 大きな囲いは初期局面から既に8手を超えるため、その手数までは中断しない。
  if (!castleDistanceLimits.has(castle.id)) {
    const initial = formationDistance(INITIAL_BOARD, "black", completionVariantsOf(castle));
    castleDistanceLimits.set(
      castle.id,
      // 手順が遠回りして初めの距離より遠くなる囲い(矢倉穴熊は7八銀で1手遠くなる)は、定義のdistanceLimitまで中断しない。
      Math.max(OPENING_GUIDE_MAX_DISTANCE, initial.unreachable ? 0 : initial.distance, castle.distanceLimit ?? 0),
    );
  }
  return castleDistanceLimits.get(castle.id);
}

/** 囲いの完成形までの距離。完成形が未定義ならnullを返す。 */
export function openingCastleDistance({ castleId, castle: definition = null, color = "black", currentSfen = "" }) {
  // 一体型の戦法に内蔵した囲いは一覧にないため、定義を直接受け取る。
  const castle = definition ?? OPENING_CASTLES.find(({ id }) => id === castleId);
  const variants = completionVariantsOf(castle);
  if (!castle || !variants.length || !currentSfen) return null;
  const result = formationDistance(
    parseSfenBoard(currentSfen),
    color,
    formationVariantsForColor(variants, color),
  );
  return { ...result, limit: castleDistanceLimit(castle) };
}

/**
 * 現在局面から近い囲いを、残り手数の少ない順に返す。
 * @param {{ color?: string, currentSfen?: string, excludeIds?: string[], rookStyle?: string, limit?: number }} [options]
 */
export function nearestOpeningCastles({
  color = "black",
  currentSfen = "",
  excludeIds = [],
  rookStyle,
  limit = 3,
} = {}) {
  const excluded = new Set(excludeIds);
  return OPENING_CASTLES
    .map((castle, order) => ({ castle, order }))
    .filter(({ castle }) => {
      if (excluded.has(castle.id)) return false;
      const style = openingDefinitionRookStyle(castle.id, "castle");
      return !rookStyle || !style || style === "both" || style === rookStyle;
    })
    .map((entry) => ({
      ...entry,
      result: openingCastleDistance({ castleId: entry.castle.id, color, currentSfen }),
    }))
    .filter(({ result }) => result && !result.unreachable
      && result.distance > 0 && result.distance <= result.limit)
    .sort((left, right) => left.result.distance - right.result.distance || left.order - right.order)
    .slice(0, limit)
    .map(({ castle, result }) => ({ id: castle.id, label: castle.label, distance: result.distance }));
}

/** 囲いに届かなくなったときのやこび姫の台詞。 */
export function openingCastleReselectionMessage(castleLabel, suggestions = []) {
  if (!suggestions.length) {
    return `${castleLabel}の形にはもう届かないみたい。今の局面からできる別の囲いを選ぼう！`;
  }
  const [first, ...rest] = suggestions;
  const others = rest.map(({ label, distance }) => `${label}（あと${distance}手）`).join("、");
  return `${castleLabel}は難しくなったけど、${first.label}ならあと${first.distance}手だよ！`
    + (others ? `${others}も選べるよ。` : "");
}

/** 距離の縮まない手番が続いたときの、囲いの補助の打ち切り基準。 */
export const OPENING_GUIDE_MAX_UNSAFE_TURNS = 3;

/**
 * 今の囲いを諦めるときに、飛車の方針に合う近い囲いと台詞をまとめて返す。
 * @param {{ castleId: string, strategyId?: string, color?: string, playedMoves?: string[], currentSfen?: string }} options
 */
export function openingCastleReselection({
  castleId,
  strategyId = "",
  color = "black",
  playedMoves = [],
  currentSfen = "",
}) {
  const castle = OPENING_CASTLES.find(({ id }) => id === castleId);
  const castleSuggestions = nearestOpeningCastles({
    color,
    currentSfen,
    excludeIds: [castleId],
    rookStyle: inferOpeningRookStyle({ color, playedMoves, currentSfen })
      ?? openingDefinitionRookStyle(strategyId, "strategy")
      ?? openingDefinitionRookStyle(castleId, "castle"),
  });
  return {
    castleSuggestions,
    message: openingCastleReselectionMessage(castle?.label ?? "この囲い", castleSuggestions),
  };
}

/** 完全形の手前の「ほぼ完成形」に達していれば、その形と残り手数を返す。 */
export function openingCastleNearCompletion({ castleId, color = "black", currentSfen = "" }) {
  const near = openingNearCompletion({ kind: "castle", id: castleId, color, currentSfen });
  return near && {
    id: near.id,
    label: near.label,
    castleId,
    castleLabel: near.definitionLabel,
    remaining: near.remaining,
  };
}

const OFF_ROUTE_CANDIDATES = 3;

/**
 * 完成形までの距離を縮める手を囲いの候補にする。
 * 従来の手順に残っている手を優先し、手順から外れたら距離の縮む手を案内する。
 */
function castleProgressCandidates(castle, steps, playedMoves, currentSfen, color, legalMoves) {
  const board = parseSfenBoard(currentSfen);
  const variants = formationVariantsForColor(completionVariantsOf(castle), color);
  const { moves } = formationProgressMoves(board, color, variants, legalMoves ?? []);
  if (!moves.length) return [];
  const pending = pendingPlanSteps(steps, "castle", playedMoves, currentSfen, color);
  const pendingOrder = new Map();
  pending.forEach(({ usi }, index) => {
    if (!pendingOrder.has(usi)) pendingOrder.set(usi, index);
  });
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  const planMoves = (castle.blackMoves ?? []).filter((move) => !move.startsWith("@")).map(convert);
  const unranked = Number.MAX_SAFE_INTEGER;
  const ranked = moves.map((move) => {
    const destinationIndex = planMoves.findIndex((plan) => plan.slice(2, 4) === move.usi.slice(2, 4));
    return {
      ...move,
      planIndex: pendingOrder.get(move.usi) ?? unranked,
      destinationIndex: destinationIndex < 0 ? unranked : destinationIndex,
    };
  }).sort((left, right) => (
    left.planIndex - right.planIndex
    || left.distance - right.distance
    || left.destinationIndex - right.destinationIndex
    || (left.usi < right.usi ? -1 : 1)
  ));
  const onRoute = ranked.filter(({ planIndex }) => planIndex !== unranked);
  const chosen = onRoute.length
    ? (castle.strictOrder && !castle.adaptiveOrder ? onRoute.slice(0, 1) : onRoute)
    : ranked.slice(0, OFF_ROUTE_CANDIDATES);
  return chosen.map(({ usi, distance }) => ({ usi, phase: "castle", distance }));
}

/** これより相手陣寄りへの着手は、歩の突き捨てや駒交換など順番が重要な手として扱う。 */
const ORDER_SENSITIVE_MAX_RANK = 4;
/** 歩以外の駒がこの段まで出る手(桂跳ね・銀の進出など)も攻めの開始として順番を守る。 */
const ORDER_SENSITIVE_PIECE_MAX_RANK = 5;

function orderSensitiveMoveSet(definition, variant) {
  const moves = new Set([
    ...Object.keys(definition?.movePrerequisites ?? {}),
    ...Object.keys(definition?.movePrerequisitesByVariant?.[variant] ?? {}),
    ...Object.keys(definition?.movePositionPrerequisites ?? {}),
    ...["black", "white"].flatMap((color) => (
      openingAvailabilityForColor(definition, color)?.requiredHistoryBeforeMoves ?? []
    )).map(({ move }) => move),
  ]);
  for (const [move, branchMoves] of Object.entries(definition?.moveConditionBranches ?? {})) {
    moves.add(move);
    for (const branchMove of branchMoves) moves.add(branchMove);
  }
  return moves;
}

/**
 * 戦法の手順の1手を分類する。先手基準のUSIと、動かす駒の種類で判定する。
 * "order": 定型手順・駒打ち・成り・相手陣寄りの手・前提条件つきの手。従来どおり手順に従う。
 * "shape": 形を作るだけの駒組み。完成形までの距離で案内する。
 */
export function classifyStrategyStep(blackUsi, definition, variant, pieceKind) {
  if (blackUsi.startsWith("@") || blackUsi.includes("*") || blackUsi.endsWith("+")) return "order";
  const rank = blackUsi.charCodeAt(3) - 96;
  if (rank <= ORDER_SENSITIVE_MAX_RANK) return "order";
  if (rank <= ORDER_SENSITIVE_PIECE_MAX_RANK && pieceKind && pieceKind !== "P") return "order";
  return orderSensitiveMoveSet(definition, variant).has(blackUsi) ? "order" : "shape";
}

/** 戦法ごとの手順分類の一覧(先手基準)。 */
export function openingStrategyStepClassification(strategyId) {
  const strategy = OPENING_STRATEGIES.find(({ id }) => id === strategyId);
  if (!strategy) return [];
  const { moves, variant } = openingStrategyPlan(strategy, { color: "black" });
  const kinds = new Map([...INITIAL_BOARD]
    .filter(([, piece]) => piece.color === "black")
    .map(([square, piece]) => [square, piece.kind]));
  return moves.map((usi) => {
    const kind = classifyStrategyStep(usi, strategy, variant, kinds.get(usi.slice(0, 2)));
    const move = /^([1-9][a-i])([1-9][a-i])/.exec(usi);
    if (move && kinds.has(move[1])) {
      kinds.set(move[2], kinds.get(move[1]));
      kinds.delete(move[1]);
    }
    return { usi, kind };
  });
}

/**
 * 戦法の手順を初期局面から再現し、連続する駒組みの手を区間にまとめる。
 * 区間ごとに、その区間で動かした駒の最終位置を目標形とする。
 */
const strategyShapeBlockCache = new Map();

function strategyShapeBlocks(strategy, steps, color, variant) {
  const strategySteps = steps.filter(({ phase }) => phase === "strategy").map(({ usi }) => usi);
  const cacheKey = `${strategy.id}:${color}:${variant}:${strategySteps.join(",")}`;
  if (!strategyShapeBlockCache.has(cacheKey)) {
    strategyShapeBlockCache.set(cacheKey, buildStrategyShapeBlocks(strategy, strategySteps, color, variant));
  }
  return strategyShapeBlockCache.get(cacheKey);
}

function buildStrategyShapeBlocks(strategy, strategySteps, color, variant) {
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  // 手順は手番側の座標なので、先手の初期配置を手番側へ写して再現する。
  const pieces = new Map([...INITIAL_BOARD]
    .filter(([, piece]) => piece.color === "black")
    .map(([square, piece], id) => [
      color === "white" ? mirrorSquare(square) : square,
      { id, kind: piece.kind },
    ]));
  const boardOf = () => new Map([...pieces].map(([square, { kind }]) => [square, { color, kind }]));
  let nextId = 100;
  const blocks = [];
  let current = null;
  const close = () => {
    if (!current) return;
    current.target = [...pieces]
      .filter(([, { id }]) => current.ids.has(id))
      .map(([square, { kind }]) => [square, kind]);
    const planned = formationDistance(current.startBoard, color, [current.target]);
    current.plannedDistance = planned.unreachable ? 0 : planned.distance;
    current = null;
  };
  strategySteps.forEach((usi, index) => {
    const parsed = /^([PLNSGBR])\*([1-9][a-i])$/.exec(usi)
      ?? /^([1-9][a-i])([1-9][a-i])(\+?)$/.exec(usi);
    const movingKind = parsed && !usi.includes("*") ? pieces.get(parsed[1])?.kind : undefined;
    const kind = classifyStrategyStep(convert(usi), strategy, variant, movingKind);
    if (kind === "shape" && !current) {
      current = { indices: [], ids: new Set(), startBoard: boardOf() };
      blocks.push(current);
    }
    if (kind === "order") close();
    if (!parsed) return;
    let id;
    if (usi.includes("*")) {
      id = nextId++;
      pieces.set(parsed[2], { id, kind: parsed[1] });
    } else {
      const piece = pieces.get(parsed[1]);
      if (!piece) return;
      pieces.delete(parsed[1]);
      id = piece.id;
      pieces.set(parsed[2], {
        id,
        kind: parsed[3] && !piece.kind.startsWith("+") ? `+${piece.kind}` : piece.kind,
      });
    }
    if (kind === "shape") {
      current.indices.push(index);
      current.ids.add(id);
    }
  });
  close();
  return blocks;
}

/** 保留中の最初の手が駒組みなら、その区間の目標形と現在の距離を返す。 */
function strategyShapeState({ strategy, steps, pending, board, color, variant }) {
  const first = pending[0];
  if (!first || !Number.isInteger(first.index)) return null;
  const block = strategyShapeBlocks(strategy, steps, color, variant)
    .find(({ indices }) => indices.includes(first.index));
  if (!block?.target.length) return null;
  const distance = formationDistance(board, color, [block.target]);
  return {
    block,
    distance,
    limit: Math.max(OPENING_GUIDE_MAX_DISTANCE, block.plannedDistance),
  };
}

/**
 * 近い戦法の提案に使う目標形。完成形があればそれを使い、なければ手順全体で動かす駒の最終位置を使う。
 * 駒組みだけを数えると、順番が重要な手の多い戦法が実際より近く見えるため。
 */
const strategySuggestionTargets = new Map();

function strategySuggestionTarget(strategy, color) {
  const key = `${strategy.id}:${color}`;
  if (!strategySuggestionTargets.has(key)) {
    let variants = formationVariantsForColor(completionVariantsOf(strategy), color);
    if (!variants.length) {
      const pieces = new Map([...INITIAL_BOARD]
        .filter(([, piece]) => piece.color === "black")
        .map(([square, piece], id) => [square, { id, kind: piece.kind }]));
      const moved = new Set();
      for (const usi of openingStrategyPlan(strategy, { color: "black" }).moves) {
        const move = /^([1-9][a-i])([1-9][a-i])(\+?)$/.exec(usi);
        const piece = move && pieces.get(move[1]);
        if (!piece) continue;
        pieces.delete(move[1]);
        pieces.set(move[2], { id: piece.id, kind: move[3] && !piece.kind.startsWith("+") ? `+${piece.kind}` : piece.kind });
        moved.add(piece.id);
      }
      const squares = [...pieces].filter(([, { id }]) => moved.has(id)).map(([square, { kind }]) => [square, kind]);
      variants = squares.length ? formationVariantsForColor([squares], color) : [];
    }
    const startBoard = new Map([...INITIAL_BOARD]
      .filter(([, piece]) => piece.color === "black")
      .map(([square, piece]) => [
        color === "white" ? mirrorSquare(square) : square,
        { color, kind: piece.kind },
      ]));
    const planned = variants.length ? formationDistance(startBoard, color, variants) : null;
    strategySuggestionTargets.set(key, {
      variants,
      limit: Math.max(OPENING_GUIDE_MAX_DISTANCE, planned && !planned.unreachable ? planned.distance : 0),
    });
  }
  return strategySuggestionTargets.get(key);
}

/**
 * 現在局面から近い戦法を、残り手数の少ない順に返す。
 * @param {{ color?: string, currentSfen?: string, moveHistory?: string[], excludeIds?: string[], rookStyle?: string, limit?: number }} [options]
 */
export function nearestOpeningStrategies({
  color = "black",
  currentSfen = "",
  moveHistory = [],
  excludeIds = [],
  rookStyle,
  limit = 3,
} = {}) {
  if (!currentSfen) return [];
  const board = parseSfenBoard(currentSfen);
  const excluded = new Set(excludeIds);
  const exchanged = bishopExchangeState(currentSfen, color) === "exchanged";
  return OPENING_STRATEGIES
    .map((strategy, order) => ({ strategy, order }))
    .filter(({ strategy }) => {
      if (excluded.has(strategy.id) || strategy.guideSelectable === false) return false;
      const style = openingDefinitionRookStyle(strategy.id, "strategy");
      if (rookStyle && style && style !== "both" && style !== rookStyle) return false;
      const availability = openingAvailabilityForColor(strategy, color);
      if (availability?.colors && !availability.colors.includes(color)) return false;
      if (Number.isInteger(availability?.maxHistoryLength)
        && moveHistory.length > availability.maxHistoryLength) return false;
      if (availability?.requiredHistory?.some((move) => !moveHistory.includes(move))) return false;
      if (availability?.opponentFirstMove && moveHistory[0] !== availability.opponentFirstMove) return false;
      return !strategy.completionRequiresBishopExchange || exchanged;
    })
    .map((entry) => {
      const target = strategySuggestionTarget(entry.strategy, color);
      const result = target.variants.length
        ? formationDistance(board, color, target.variants)
        : { unreachable: true };
      return { ...entry, result, targetLimit: target.limit };
    })
    .filter(({ result, targetLimit }) => !result.unreachable
      && result.distance > 0 && result.distance <= targetLimit)
    .sort((left, right) => left.result.distance - right.result.distance || left.order - right.order)
    .slice(0, limit)
    .map(({ strategy, result }) => ({ id: strategy.id, label: strategy.label, distance: result.distance }));
}

/** 相手の駒を除いても完成形へ届かない(必要な駒を失った、歩が行き過ぎた)なら、待っても戻れない。 */
function strategyCompletionUnreachable(strategy, currentSfen, color) {
  const variants = completionVariantsOf(strategy);
  if (!variants.length || !currentSfen) return false;
  const ownBoard = new Map([...parseSfenBoard(currentSfen)].filter(([, piece]) => piece.color === color));
  return formationDistance(ownBoard, color, formationVariantsForColor(variants, color)).unreachable;
}

/** 戦法に届かなくなったときの近い戦法と台詞。 */
export function openingStrategyReselection({
  strategyId,
  color = "black",
  playedMoves = [],
  moveHistory = [],
  currentSfen = "",
  fallbackMessage = "",
}) {
  const strategy = OPENING_STRATEGIES.find(({ id }) => id === strategyId);
  const strategySuggestions = nearestOpeningStrategies({
    color,
    currentSfen,
    moveHistory,
    excludeIds: [strategyId],
    rookStyle: inferOpeningRookStyle({ color, playedMoves, currentSfen })
      ?? openingDefinitionRookStyle(strategyId, "strategy"),
  });
  if (!strategySuggestions.length) return { strategySuggestions, message: fallbackMessage };
  const [first, ...rest] = strategySuggestions;
  const others = rest.map(({ label, distance }) => `${label}（あと${distance}手）`).join("、");
  return {
    strategySuggestions,
    message: `${strategy?.label ?? "この戦法"}は難しくなったけど、${first.label}ならあと${first.distance}手だよ！`
      + (others ? `${others}も選べるよ。` : ""),
  };
}

/** 戦法・囲い共通の「ほぼ完成形」判定。 */
export function openingNearCompletion({ kind, id, color = "black", currentSfen = "" }) {
  const definitions = kind === "strategy" ? OPENING_STRATEGIES : OPENING_CASTLES;
  const definition = definitions.find((entry) => entry.id === id);
  if (!definition?.nearCompletions?.length || !currentSfen) return null;
  if (matchesCompletionSquares(definition, currentSfen, color)) return null;
  const board = parseSfenBoard(currentSfen);
  const near = definition.nearCompletions.find(({ squares }) => squares?.length && squares.every(
    ([blackSquare, pieceKind]) => {
      const piece = board.get(color === "white" ? mirrorSquare(blackSquare) : blackSquare);
      return piece?.color === color && piece.kind === pieceKind;
    },
  ));
  if (!near) return null;
  const variants = formationVariantsForColor(completionVariantsOf(definition), color);
  const distance = variants.length ? formationDistance(board, color, variants) : null;
  return {
    id: near.id,
    label: near.label,
    kind,
    definitionId: id,
    definitionLabel: definition.label,
    remaining: distance && !distance.unreachable ? distance.distance : undefined,
  };
}

function matchesCompletionMoveCounts(definition, playedMoves, color) {
  const required = Object.entries(definition?.completionMoveCounts ?? {});
  if (!required.length) return false;
  const counts = new Map();
  for (const move of playedMoves) counts.set(move, (counts.get(move) ?? 0) + 1);
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  return required.every(([move, count]) => (counts.get(convert(move)) ?? 0) >= count);
}

function definitionDetectedComplete(definition, detected, currentSfen, color, playedMoves = []) {
  if (definition?.completionRequiresBishopExchange
    && !completedBishopExchange(currentSfen, color, playedMoves)) return false;
  if (matchesCompletionMoveCounts(definition, playedMoves, color)) return true;
  const exact = matchesCompletionSquares(definition, currentSfen, color);
  if (exact !== undefined) return exact;
  return definition?.detectionNames.some((name) => detected.has(name)) ?? false;
}

/** 現在の局面から着手可能な手順が残っている戦法・囲いだけを返す。 */
export function availableOpeningDefinitions({
  definitions,
  kind,
  color = "black",
  playedMoves = [],
  moveHistory = [],
  legalMoves = [],
  detectedFormations = [],
  currentSfen = "",
  rookStyle,
}) {
  const played = new Set(playedMoves);
  const history = new Set(moveHistory);
  const detected = new Set(detectedFormations);
  return definitions.filter((definition) => {
    const definitionStyle = openingDefinitionRookStyle(definition.id, kind);
    if (rookStyle && definitionStyle && rookStyle !== definitionStyle) return false;
    const steps = openingPlanSteps(
      kind === "strategy" ? definition.id : "",
      kind === "castle" ? definition.id : "",
      color,
    );
    // 共通の歩突きだけでは奇襲が始まったとはみなさない。
    const distinctive = steps.filter(({ usi }) => !["7g7f", "3c3d", "2g2f", "8c8d"].includes(usi));
    const started = distinctive.some(({ usi }) => played.has(usi));
    const availability = openingAvailabilityForColor(definition, color);
    if (availability?.colors && !availability.colors.includes(color)) return false;
    if (!started && availability) {
      if (
        Number.isInteger(availability.maxHistoryLength)
        && moveHistory.length > availability.maxHistoryLength
      ) return false;
      if (
        availability.requiredHistory
        && !availability.requiredHistory.every((move) => history.has(move))
      ) return false;
      if (
        availability.opponentFirstMove
        && moveHistory[0] !== availability.opponentFirstMove
      ) return false;
    }
    if (definitionDetectedComplete(definition, detected, currentSfen, color, playedMoves)) return true;
    if (kind === "castle" && currentSfen && completionVariantsOf(definition).length) {
      const distance = openingCastleDistance({ castleId: definition.id, color, currentSfen });
      return !distance.unreachable && distance.distance <= distance.limit;
    }
    if (kind === "strategy" && currentSfen && strategyCompletionUnreachable(definition, currentSfen, color)) {
      return false;
    }
    if (steps.length > 0 && pendingPlanSteps(
      steps, kind, playedMoves, currentSfen, color,
    ).length === 0) return true;

    const next = nextOpeningPlanMove({
      strategyId: kind === "strategy" ? definition.id : "",
      castleId: kind === "castle" ? definition.id : "",
      color,
      playedMoves,
      moveHistory,
      legalMoves,
      detectedFormations,
      currentSfen,
    });
    if (!next) return false;
    const requirement = availability?.requiredHistoryBeforeMoves?.find(
      ({ move }) => move === next.usi,
    );
    return !requirement || history.has(requirement.required);
  });
}

/**
 * 相手の応手によって奇襲の成立条件が失われたかを判定する。
 * 一時的に予定手が指せないだけの局面とは分け、確実に不成立になった場合だけ返す。
 * @param {{
 *   strategyId?: string, castleId?: string, color?: string, playedMoves?: string[], opponentMoves?: string[],
 *   moveHistory?: string[], detectedFormations?: string[], opponentFormations?: string[], currentSfen?: string,
 *   legalMoves?: string[], completedPhases?: { strategy?: boolean, castle?: boolean },
 * }} [options]
 */
export function openingPlanInterruption({
  strategyId,
  castleId,
  color = "black",
  playedMoves = [],
  opponentMoves = [],
  moveHistory = [],
  detectedFormations = [],
  opponentFormations = [],
  currentSfen = "",
  legalMoves,
  completedPhases = {},
} = {}) {
  const own = new Set(canonicalMovesForColor(playedMoves, color));
  const opponent = new Set(canonicalMovesForColor(
    opponentMoves,
    color === "black" ? "white" : "black",
  ));
  const lastMove = moveHistory.at(-1);
  const { strategy, castle } = resolveOpeningPlanDefinitions(strategyId, castleId);
  // 一体型の戦法に内蔵した囲いが崩れた場合は、作戦全体を選び直す。
  const castleBelongsToStrategy = Boolean(castle && castle === strategy?.integratedCastle);

  // 角換わり手順は、手順を含む側（戦法または囲い）が未完成の間だけ判定する。
  const routineStatus = openingGuideRoutineStatus({
    strategyId,
    castleId,
    color,
    playedMoves,
    currentSfen,
  });
  const routineFailure = (phase) => {
    if (routineStatus.status !== "failed" || routineStatus.phase !== phase || completedPhases[phase]) {
      return null;
    }
    const routineInCastle = phase === "castle";
    return {
      requiresReselection: true,
      clearStrategy: !routineInCastle || castleBelongsToStrategy,
      clearCastle: routineInCastle,
      message: `角換わり手順はここで失敗だね。${routineStatus.reason} 今の局面からできる別の${routineInCastle ? "囲い" : "戦法"}を選ぼう！`,
    };
  };

  if (!completedPhases.strategy) {
  if (
    strategy?.family === "yokofudori"
    && opponent.has("8h2b+")
    && !own.has("2d3d")
  ) {
    return {
      requiresReselection: true,
      clearStrategy: true,
      clearCastle: true,
      message: "あー！角換わりされちゃった。横歩取りできないから、角換わり腰掛け銀や右玉に切り替えよう！",
    };
  }

  if (
    strategy?.family === "yokofudori"
    && own.has("8h2b+")
    && !own.has("2d3d")
  ) {
    return {
      requiresReselection: true,
      clearStrategy: true,
      clearCastle: true,
      message: "あっ、こちらから角交換したので横歩取りの定跡には進めないね。ここで中断して、角換わり腰掛け銀や右玉に切り替えよう！",
    };
  }

  if (
    strategy?.family === "kakugawari"
    && opponent.has("6g6f")
    && bishopExchangeState(currentSfen, color) === "none"
    && !BISHOP_EXCHANGE_MOVES.some((move) => own.has(move) || opponent.has(move))
  ) {
    const closingMove = color === "black" ? "△4四歩" : "▲6六歩";
    return {
      fallbackStrategyId: "right-shiken",
      requiresReselection: true,
      clearStrategy: true,
      message: `${closingMove}で相手が角道を閉じたね。角交換ができないから角換わりはここで中断して、閉じた角道を狙いやすい右四間飛車へ切り替えよう！`,
    };
  }

  const strategyRoutineFailure = routineFailure("strategy");
  if (strategyRoutineFailure) return strategyRoutineFailure;

  if (
    strategyId === "yababozu"
    && own.has("7g7f") && !own.has("8h2b+")
    && opponent.has("6g6f")
  ) {
    return {
      fallbackStrategyId: "shiken",
      requiresReselection: true,
      clearStrategy: true,
      message: "うわー！相手が角道を閉じちゃった。うぅ～やばボーズ流はできないね。普通の四間飛車で攻めよっか。",
    };
  }

  if (strategyId === "pacman" && own.has("6g6f") && moveHistory.length >= 3) {
    const requiredCapture = color === "white" ? "8h4d" : "2b6f";
    if (!moveHistory.includes(requiredCapture)) {
      return {
        fallbackStrategyId: "shiken",
        requiresReselection: true,
        clearStrategy: true,
        message: "あっ、相手は歩を取らなかったね。パックマンは不成立だから、普通の四間飛車に切り替えよっか。",
      };
    }
  }

  if (
    strategyId === "sujichigai-kaku"
    && own.has("8h2b+") && !own.has("B*4e")
    && lastMove && !["3a2b", "3c2b", "4a2b"].includes(lastMove)
  ) {
    return {
      fallbackStrategyId: "ibisha",
      requiresReselection: true,
      clearStrategy: true,
      message: "角交換の受け方が想定と違うね。筋違い角を無理に続けず、角の打ち込みに気を付けて居飛車で戦おう。",
    };
  }
  }

  const castleRoutineFailure = routineFailure("castle");
  if (castleRoutineFailure) return castleRoutineFailure;

  // 次の定跡手に使う駒が元の升から消えていれば、待っても固定手順には戻れない。
  // 相手の応手待ちや王手回避など、駒が所定位置に残る一時的な停止はここでは中断しない。
  if (currentSfen) {
    const board = parseSfenBoard(currentSfen);
    const detected = new Set(detectedFormations);
    const steps = openingPlanSteps(strategyId, castleId, color, {
      playedMoves, opponentMoves, opponentFormations,
    });
    // 先の段階の残り手で駒が入る升は、後の段階の移動元として空でも中断しない。
    const upcomingSquares = new Set();
    for (const phase of ["strategy", "castle"]) {
      const definition = phase === "strategy" ? strategy : castle;
      if (!definition || completedPhases[phase] || definitionDetectedComplete(
        definition, detected, currentSfen, color, playedMoves,
      )) continue;
      // 囲いは駒の元位置ではなく、完成形までの距離で続行可否を決める。
      if (phase === "castle" && completionVariantsOf(definition).length) {
        const distance = openingCastleDistance({ castleId: definition.id, castle: definition, color, currentSfen });
        if (!distance || (!distance.unreachable && distance.distance <= distance.limit)) continue;
        if (castleBelongsToStrategy) {
          return {
            requiresReselection: true,
            clearStrategy: true,
            clearCastle: true,
            reason: distance.unreachable ? "unreachable" : "too-far",
            message: `${strategy.label}の${castle.label}にはもう届かないみたい。今の局面からできる別の戦法を選ぼう！`,
          };
        }
        return {
          requiresReselection: true,
          clearCastle: true,
          reason: distance.unreachable ? "unreachable" : "too-far",
          ...openingCastleReselection({
            castleId: definition.id, strategyId, color, playedMoves, currentSfen,
          }),
        };
      }
      if (phase === "strategy" && strategyCompletionUnreachable(definition, currentSfen, color)) {
        return {
          requiresReselection: true,
          clearStrategy: true,
          reason: "unreachable",
          ...openingStrategyReselection({
            strategyId,
            color,
            playedMoves,
            moveHistory,
            currentSfen,
            fallbackMessage: `${strategy.label}の形にはもう届かないみたい。今の局面からできる別の戦法を選ぼう！`,
          }),
        };
      }
      const pending = pendingPlanSteps(steps, phase, playedMoves, currentSfen, color);
      const candidates = definition.strictOrder && !definition.adaptiveOrder
        ? pending.slice(0, 1)
        : pending;
      const boardMoves = candidates.filter(({ usi }) => /^[1-9][a-i][1-9][a-i]\+?$/.test(usi));
      const phaseUpcomingSquares = new Set(upcomingSquares);
      for (const { usi } of pending) upcomingSquares.add(usi.replace("+", "").slice(-2));
      if (
        boardMoves.length > 0
        && boardMoves.every(({ usi }) => (
          board.get(usi.slice(0, 2))?.color !== color && !phaseUpcomingSquares.has(usi.slice(0, 2))
        ))
        && !boardMoves.some((entry) => alternativePlanMove(entry, legalMoves, board, color))
      ) {
        if (phase === "castle") {
          return {
            requiresReselection: true,
            clearStrategy: castleBelongsToStrategy,
            clearCastle: true,
            message: castleBelongsToStrategy
              ? `${strategy.label}の${castle.label}へ戻るための駒が元の位置にないね。寄り道はせずここで中断して、今の局面からできる別の戦法を選ぼう！`
              : `${castle.label}の形へ戻るための駒が元の位置にないね。寄り道はせずここで中断して、今の局面からできる別の囲いを選ぼう！`,
          };
        }
        // 駒組みの区間なら、駒が元の位置になくても目標形まで届く限り続ける。
        const shape = strategyShapeState({
          strategy,
          steps,
          pending,
          board,
          color,
          variant: openingStrategyPlan(strategy, {
            playedMoves, opponentMoves, opponentFormations, color,
          }).variant,
        });
        if (shape && !shape.distance.unreachable && shape.distance.distance <= shape.limit) continue;
        return {
          requiresReselection: true,
          clearStrategy: true,
          reason: shape ? "unreachable" : "order-broken",
          ...openingStrategyReselection({
            strategyId,
            color,
            playedMoves,
            moveHistory,
            currentSfen,
            fallbackMessage: `${strategy.label}の定跡へ戻るための駒が元の位置にないね。寄り道はせずここで中断して、今の局面からできる別の戦法を選ぼう！`,
          }),
        };
      }
    }
  }

  return null;
}

/**
 * 相手の対策に応じて選ばれたゴキゲン中飛車の分岐を、やこび姫の台詞にする。
 * @param {{ strategyId?: string, color?: string, playedMoves?: string[], opponentMoves?: string[] }} [options]
 */
export function openingPlanBranchMessage({
  strategyId,
  color = "black",
  playedMoves = [],
  opponentMoves = [],
} = {}) {
  if (strategyId !== "gokigen") return "";
  const strategy = OPENING_STRATEGIES.find(({ id }) => id === strategyId);
  const { variant } = openingStrategyPlan(strategy, { color, playedMoves, opponentMoves });
  if (variant === "superSpeedSilver") {
    return color === "white"
      ? "相手は超速3七銀を狙っているね。4二銀から5三銀、4四銀へ進めて銀対抗で受けよう！"
      : "相手は超速7三銀を狙っているね。6八銀から5七銀、6六銀へ進めて銀対抗で受けよう！";
  }
  if (variant === "maruyamaVaccine") {
    return "丸山ワクチンだね。同銀から銀を一つ進め、向かい飛車へ切り替えてゆっくり囲おう！";
  }
  if (variant === "avoidUltraRapid") {
    return "5八金右は超急戦の合図だよ。今回は5五歩を急がず、先に美濃囲いへ入って乱戦を避けよう。";
  }
  return "";
}

export function matchesMovePositionPrerequisites(conditions, {
  pieceAt,
  convertSquare = (square) => square,
  color = "black",
  opponentColor = color === "black" ? "white" : "black",
}) {
  return (conditions ?? []).every((group) => {
    const alternatives = Array.isArray(group?.alternatives) ? group.alternatives : [group];
    return alternatives.some(({ square, owner, kind }) => {
      const piece = pieceAt(convertSquare(square));
      const requiredColor = owner === "opponent" ? opponentColor : color;
      return piece?.color === requiredColor && piece.kind === kind;
    });
  });
}

export function openingGuideRoutineStatus({
  strategyId,
  castleId,
  color = "black",
  playedMoves = [],
  legalMoves = [],
  currentSfen = "",
} = {}) {
  return routineStatusForDefinitions({
    ...resolveOpeningPlanDefinitions(strategyId, castleId),
    color,
    playedMoves,
    legalMoves,
    currentSfen,
  });
}

function routineStatusForDefinitions({
  strategy,
  castle,
  color,
  playedMoves,
  legalMoves,
  currentSfen,
}) {
  const definition = [strategy, castle].find((candidate) => candidate?.blackMoves?.includes("@kakugawari"));
  // 角換わり手順を含む側。完成判定や中断時の選び直しは、この段階を基準にする。
  const phase = definition && definition === castle ? "castle" : "strategy";
  const routineIndex = definition?.blackMoves?.indexOf("@kakugawari") ?? -1;
  if (routineIndex < 0) return { status: "inactive", candidates: [], phase };
  const withPhase = (result) => ({ ...result, phase });
  return withPhase(activeRoutineStatus({
    definition, phase, color, playedMoves, legalMoves, currentSfen, routineIndex,
  }));
}

function activeRoutineStatus({
  definition, phase, color, playedMoves, legalMoves, currentSfen, routineIndex,
}) {

  const own = new Set(canonicalMovesForColor(playedMoves, color));
  const prefix = definition.blackMoves.slice(0, routineIndex).filter((move) => !move.startsWith("@"));
  if (!prefix.every((move) => own.has(move))) return { status: "inactive", candidates: [] };

  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  const legal = new Set(legalMoves);
  const board = parseSfenBoard(currentSfen);
  const opponentColor = color === "black" ? "white" : "black";
  const pieceAt = (square) => board.get(convert(square));
  const ownPiece = (square, kind) => {
    const piece = pieceAt(square);
    return piece?.color === color && piece.kind === kind;
  };
  const opponentPiece = (square, kind) => {
    const piece = pieceAt(square);
    return piece?.color === opponentColor && piece.kind === kind;
  };
  const candidate = (usi) => {
    const converted = convert(usi);
    return legal.has(converted) ? { usi: converted, phase } : null;
  };

  const exchangeState = bishopExchangeState(currentSfen, color);
  if (exchangeState === "awaiting-recapture") {
    const horseSquare = ["8h", "7g"].find((square) => (
      opponentPiece(square, "+B") || opponentPiece(square, "B")
    ));
    const destination = horseSquare && convert(horseSquare);
    const recaptures = [...legal]
      .filter((usi) => destination && usi.slice(2, 4) === destination)
      .map((usi) => ({ usi, kind: board.get(usi.slice(0, 2))?.kind }))
      .filter(({ kind }) => kind)
      .sort((left, right) => {
        const priority = (entry) => entry.usi === convert("7i8h")
          ? -1 : ["S", "G", "N"].includes(entry.kind)
            ? ["S", "G", "N"].indexOf(entry.kind) : 3;
        return priority(left) - priority(right);
      });
    return recaptures.length
      ? { status: "active", candidates: [{ usi: recaptures[0].usi, phase }] }
      : { status: "blocked", candidates: [], reason: "相手の馬の取り返しを待っています。" };
  }

  if (!own.has("7g7f")) {
    const openDiagonal = candidate("7g7f");
    return openDiagonal
      ? { status: "active", candidates: [openDiagonal] }
      : { status: "blocked", candidates: [], reason: "角換わりを始める7六歩を待っています。" };
  }

  const exchanged = exchangeState === "exchanged"
    || BISHOP_EXCHANGE_MOVES.some((usi) => own.has(usi));
  const silverReady = own.has("7i8h") || ownPiece("8h", "S");
  if (exchanged) {
    if (silverReady) return { status: "complete", candidates: [] };
    const silver = candidate("7i8h", "角交換後に8八銀で角の打ち込みへ備える");
    return silver
      ? { status: "active", candidates: [silver] }
      : { status: "blocked", candidates: [], reason: "角交換後の8八銀を待っています。" };
  }
  if (!currentSfen) return { status: "blocked", candidates: [] };

  if (!opponentPiece("2b", "B") && !opponentPiece("3c", "B")) {
    return { status: "failed", candidates: [], reason: "相手の角が2二から移動しました。" };
  }

  const eighthFilePressure = opponentPiece("8e", "P");
  if (eighthFilePressure && ownPiece("8h", "B")) {
    const defend = candidate("8h7g", "8五歩には7七角と上がって角頭を受ける");
    return defend
      ? { status: "active", candidates: [defend] }
      : { status: "blocked", candidates: [], reason: "8五歩への7七角を待っています。" };
  }
  if (ownPiece("7g", "B") && !silverReady) {
    const prepare = candidate("7i8h", "7七角の後は8八銀で角換わりへ備える");
    return prepare
      ? { status: "active", candidates: [prepare] }
      : { status: "blocked", candidates: [], reason: "7七角の後の8八銀を待っています。" };
  }
  if (!ownPiece("8h", "B") && !ownPiece("7g", "B")) {
    return { status: "failed", candidates: [], reason: "角が角換わり手順の位置から外れました。" };
  }

  if (opponentPiece("3c", "B")) {
    const exchange = ownPiece("7g", "B")
      ? candidate("7g3c+") : candidate("8h3c+");
    if (exchange) return { status: "active", candidates: [exchange] };
    return { status: "blocked", candidates: [], reason: "3三角を取れる局面を待っています。" };
  }

  if (opponentPiece("3d", "P")) {
    const exchange = ownPiece("7g", "B")
      ? candidate("7g2b+", "角道が開いたので7七角から2二角成")
      : candidate("8h2b+", "角道が開いたので8八角から2二角成");
    if (exchange) return { status: "active", candidates: [exchange] };
    // 中断判定からは合法手一覧を渡さないため、ここで交換手が候補にならなくても
    // 「角道が開いていない」とはみなさない。実際の合法手が得られるまで待つ。
    return {
      status: "blocked",
      candidates: [],
      reason: "角道は開いています。2二角成が指せる局面を待っています。",
    };
  }

  let hasRemainingWaitingMove = false;
  for (const [usi, reason] of [
    ["2g2f", "角道が開くまで2六歩で待つ"],
    ["2f2e", "角道が開くまで2五歩で待つ"],
    ["6i7h", "角道が開くまで7八金で待つ"],
  ]) {
    if (own.has(usi)) continue;
    hasRemainingWaitingMove = true;
    const waitingMove = candidate(usi, reason);
    if (waitingMove) return { status: "active", candidates: [waitingMove] };
  }

  // 合法手一覧がない中断判定や、王手対応などで待機手を一時的に指せない局面を、
  // 待機手を使い切った状態と区別する。
  if (hasRemainingWaitingMove) {
    return { status: "blocked", candidates: [], reason: "角道が開くまで待機手を進めます。" };
  }

  return {
    status: "failed",
    candidates: [],
    reason: "2六歩・2五歩・7八金で待っても角道が開きませんでした。",
  };
}

export function openingPlanCandidates({
  strategyId,
  castleId,
  color = "black",
  playedMoves = [],
  moveHistory = [],
  legalMoves = [],
  detectedFormations = [],
  opponentFormations = [],
  opponentMoves = [],
  currentSfen = "",
  completedPhases = {},
}) {
  const { strategy, castle } = resolveOpeningPlanDefinitions(strategyId, castleId);
  const detected = new Set(detectedFormations);
  const strategyComplete = completedPhases.strategy || definitionDetectedComplete(
    strategy, detected, currentSfen, color, playedMoves,
  );
  const castleComplete = completedPhases.castle || definitionDetectedComplete(
    castle, detected, currentSfen, color, playedMoves,
  );
  const played = new Set(playedMoves);
  const history = new Set(moveHistory);
  const legal = new Set(legalMoves);
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  const board = parseSfenBoard(currentSfen);
  const opponentColor = color === "black" ? "white" : "black";

  const completionAdvance = strategy?.completionAdvance;
  if (strategy && !strategyComplete && completionAdvance && currentSfen) {
    const source = convert(completionAdvance.from);
    const move = convert(completionAdvance.move);
    const piece = parseSfenBoard(currentSfen).get(source);
    if (piece?.color === color && piece.kind === completionAdvance.kind && legal.has(move)) {
      return [{ usi: move, phase: "strategy" }];
    }
  }

  const routineStatus = openingGuideRoutineStatus({
    strategyId,
    castleId,
    color,
    playedMoves,
    legalMoves,
    currentSfen,
  });
  // 囲いに角換わり手順を含む場合も、戦法の有無や完成状態に関係なく手順を案内する。
  const routinePhaseComplete = routineStatus.phase === "castle" ? castleComplete : strategyComplete;
  if (
    !routinePhaseComplete
    && !["inactive", "complete"].includes(routineStatus.status)
  ) return routineStatus.candidates;

  const planContext = { playedMoves, opponentMoves, opponentFormations };
  const steps = openingPlanSteps(strategyId, castleId, color, planContext);
  const strategyVariant = openingStrategyPlan(strategy, { ...planContext, color }).variant;
  for (const phase of ["strategy", "castle"]) {
    const definition = phase === "strategy" ? strategy : castle;
    const complete = phase === "strategy" ? strategyComplete : castleComplete;
    if (!definition || complete) continue;
    // 囲いは、手順の手が指せるうちは手順どおりに案内し、指せないときだけ完成形までの距離を縮める手(完成形の駒の手だけ)を出す
    // (docs/design/opening-guide-integrity-design.mdの4章。前は距離を先にしていて、手順にない道を選んで詰まることがあった)。
    const castleProgress = () => (
      phase === "castle" && currentSfen && completionVariantsOf(definition).length
        ? castleProgressCandidates(definition, steps, playedMoves, currentSfen, color, legalMoves)
        : []
    );
    const pending = pendingPlanSteps(steps, phase, playedMoves, currentSfen, color);
    const combinedPrerequisites = {
      ...(definition.movePrerequisites ?? {}),
      ...(phase === "strategy"
        ? definition.movePrerequisitesByVariant?.[strategyVariant] ?? {}
        : {}),
    };
    const prerequisites = new Map(Object.entries(combinedPrerequisites).map(
      ([move, required]) => [convert(move), required.map(convert)],
    ));
    const positionPrerequisites = new Map(Object.entries(
      definition.movePositionPrerequisites ?? {},
    ).map(([move, required]) => [convert(move), required]));
    const conditionBranches = new Map(Object.entries(
      definition.moveConditionBranches ?? {},
    ).map(([move, branchMoves]) => [convert(move), branchMoves.map(convert)]));
    const isReady = (entry) => {
      if (!(prerequisites.get(entry.usi) ?? []).every((move) => played.has(move))) return false;
      if (!matchesMovePositionPrerequisites(positionPrerequisites.get(entry.usi), {
        pieceAt: (square) => board.get(square),
        convertSquare: convert,
        color,
        opponentColor,
      })) return false;
      const historyRequirement = openingAvailabilityForColor(definition, color)?.requiredHistoryBeforeMoves?.find(
        ({ move }) => move === entry.usi,
      );
      return !historyRequirement || history.size === 0 || history.has(historyRequirement.required);
    };
    const availableMove = (entry) => {
      if (!isReady(entry)) return null;
      const source = board.get(entry.usi.slice(0, 2));
      // 駒打ちは盤上に移動元がないため、合法手であることだけを確認する。
      const sourceKind = entry.usi.includes("*") ? undefined : entry.sourceKind ?? entry.expectedKind;
      if (legal.has(entry.usi) && (!currentSfen || !sourceKind
        || (source?.color === color && source.kind === sourceKind))) {
        return { usi: entry.usi, phase: entry.phase };
      }
      return alternativePlanMove(entry, legalMoves, board, color);
    };
    // 駒組みの区間で予定手が指せないときだけ、区間の目標形までの距離を縮める手を案内する。
    // 順番が重要な手は代わりを探さず、従来どおり手順に従う。
    const shapeFallback = () => {
      if (phase !== "strategy" || !currentSfen) return [];
      const shape = strategyShapeState({
        strategy: definition, steps, pending, board, color, variant: strategyVariant,
      });
      if (!shape || shape.distance.unreachable || shape.distance.distance > shape.limit) return [];
      const lastIndex = Math.max(...shape.block.indices);
      if (shape.distance.distance === 0) {
        const after = pending.find(({ index }) => index > lastIndex);
        const candidate = after && availableMove(after);
        return candidate ? [candidate] : [];
      }
      const { moves } = formationProgressMoves(board, color, [shape.block.target], legalMoves ?? []);
      const blockOrder = new Map(pending
        .filter(({ index }) => shape.block.indices.includes(index))
        .map(({ usi }, order) => [usi, order]));
      const unranked = Number.MAX_SAFE_INTEGER;
      return moves
        .map((move) => ({ ...move, order: blockOrder.get(move.usi) ?? unranked }))
        .sort((left, right) => (
          left.order - right.order || left.distance - right.distance || (left.usi < right.usi ? -1 : 1)
        ))
        .slice(0, OFF_ROUTE_CANDIDATES)
        .map(({ usi, distance }) => ({ usi, phase: "strategy", distance }));
    };
    if (definition.strictOrder && !definition.adaptiveOrder) {
      // 局面の条件がそろったら先に指す手(矢倉の、相手が角道を開けたときの6六歩。docs/design/opening-guide-ux-design.mdの14-8)。
      for (const [move, condition] of Object.entries(definition.earlyMoves ?? {})) {
        const entry = pending.find((item) => item.usi === convert(move));
        if (!entry || entry === pending[0]) continue;
        if (!matchesMovePositionPrerequisites(condition, { pieceAt: (square) => board.get(square), convertSquare: convert, color, opponentColor })) continue;
        const early = availableMove(entry);
        if (early) return [early];
      }
      const next = pending[0];
      // 条件手より前にある準備手を待機分岐にすると、準備手を進めながら
      // 毎手条件を再確認できる。成立した時点で条件手を優先して本線へ合流する。
      for (const [conditionMove, branchMoves] of conditionBranches) {
        const conditionEntry = pending.find((entry) => entry.usi === conditionMove);
        if (!conditionEntry || (next?.usi !== conditionMove && !branchMoves.includes(next?.usi))) continue;
        const conditionCandidate = availableMove(conditionEntry);
        if (conditionCandidate) return [conditionCandidate];
        for (const branchMove of branchMoves) {
          const branchEntry = pending.find((entry) => entry.usi === branchMove);
          const branchCandidate = branchEntry && availableMove(branchEntry);
          if (branchCandidate) return [branchCandidate];
        }
        return [];
      }
      if (next) {
        const candidate = availableMove(next);
        if (candidate) return [candidate];
        const progress = castleProgress();
        if (progress.length) return progress;
        // 進化の続きの囲い(銀冠穴熊など)は、もとの囲いを組んだ形から始まる。手順の前の方の手(もとの囲いの手)が
        // 別の形で済んでいて指せないときは、後ろの手で指せるものへ進む(道をあける8八の歩など。docs/design/disciple-mode-design.mdの35-10)。
        if (phase === "castle" && definition.evolvesFrom) {
          const later = pending.slice(1).map(availableMove).find(Boolean);
          if (later) return [later];
        }
        return shapeFallback();
      }
      // 手順を指し終えたのに完成していない(金が1マスずれたなど)ときは、完成形の駒を戻す手を出す。
      const progress = castleProgress();
      if (progress.length) return progress;
      continue;
    }
    const candidates = pending.map(availableMove).filter(Boolean);
    if (candidates.length) return candidates;
    const progress = castleProgress();
    if (progress.length) return progress;
    const fallback = shapeFallback();
    if (fallback.length) return fallback;
  }
  return [];
}

export function nextOpeningPlanMove(options) {
  return openingPlanCandidates(options)[0] ?? null;
}

/** 盤上の移動で、移動元と移動先の間に挟まる升。縦・横・斜め以外の移動は空。 */
function squaresBetween(usi) {
  if (!/^[1-9][a-i][1-9][a-i]/.test(usi)) return [];
  const fromFile = Number(usi[0]);
  const fromRank = usi.charCodeAt(1) - 96;
  const fileDistance = Math.abs(Number(usi[2]) - fromFile);
  const rankDistance = Math.abs(usi.charCodeAt(3) - 96 - fromRank);
  if (fileDistance && rankDistance && fileDistance !== rankDistance) return [];
  const fileStep = Math.sign(Number(usi[2]) - fromFile);
  const rankStep = Math.sign(usi.charCodeAt(3) - 96 - fromRank);
  return Array.from({ length: Math.max(fileDistance, rankDistance) - 1 }, (_, index) => (
    `${fromFile + fileStep * (index + 1)}${String.fromCharCode(96 + fromRank + rankStep * (index + 1))}`
  ));
}

/** 残りの戦法手が使う駒の元位置と、着地点・通り道。囲いの手でここを塞がない。 */
function pendingStrategyReservations(strategy, steps, playedMoves, currentSfen, color) {
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  const played = new Set(playedMoves);
  const origins = new Set();
  const squares = new Set();
  for (const entry of pendingPlanSteps(steps, "strategy", playedMoves, currentSfen, color)) {
    const drop = /^[PLNSGBR]\*([1-9][a-i])$/.exec(entry.usi);
    if (drop) {
      squares.add(drop[1]);
      continue;
    }
    if (!/^[1-9][a-i][1-9][a-i]/.test(entry.usi)) continue;
    origins.add(entry.usi.slice(0, 2));
    squares.add(entry.usi.slice(2, 4));
    for (const square of squaresBetween(entry.usi)) squares.add(square);
  }
  for (const { until, squares: reserved, fromSquares = [] } of strategy?.planReservations ?? []) {
    if (played.has(convert(until))) continue;
    for (const square of reserved) squares.add(convert(square));
    for (const square of fromSquares) origins.add(convert(square));
  }
  return { origins, squares };
}

/**
 * 戦法の次の一手に、戦法の駒組みを邪魔しない囲いの次の一手を加えて返す。
 * 実戦のように攻めと囲いを並行して進めるため、どちらを先に指すかは呼び出し側が
 * エンジン評価で決める。戦法手を先頭に置き、評価が並んだ場合は戦法を優先させる。
 */
export function openingPlanParallelCandidates(options = {}) {
  const {
    strategyId,
    castleId,
    color = "black",
    playedMoves = [],
    opponentMoves = [],
    opponentFormations = [],
    legalMoves = [],
    currentSfen = "",
    completedPhases = {},
  } = options;
  const candidates = openingPlanCandidates(options);
  if (!strategyId || !castleId || completedPhases.castle) return candidates;
  if (!candidates.length || candidates.some(({ phase }) => phase !== "strategy")) return candidates;
  const strategy = OPENING_STRATEGIES.find(({ id }) => id === strategyId);
  // 角換わり手順や完成直前の前進は順番そのものが手順なので、囲いを割り込ませない。
  const routine = openingGuideRoutineStatus({
    strategyId, castleId, color, playedMoves, legalMoves, currentSfen,
  });
  if (!["inactive", "complete"].includes(routine.status)) return candidates;
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  if (strategy?.completionAdvance && candidates.some(({ usi }) => (
    usi === convert(strategy.completionAdvance.move)
  ))) return candidates;

  const castleCandidates = openingPlanCandidates({
    ...options,
    completedPhases: { ...completedPhases, strategy: true },
  }).filter(({ phase }) => phase === "castle");
  if (!castleCandidates.length) return candidates;
  const steps = openingPlanSteps(strategyId, castleId, color, {
    playedMoves, opponentMoves, opponentFormations,
  });
  const reserved = pendingStrategyReservations(strategy, steps, playedMoves, currentSfen, color);
  const strategyMoves = new Set(candidates.map(({ usi }) => usi));
  return [
    ...candidates,
    ...castleCandidates.filter(({ usi }) => (
      !strategyMoves.has(usi)
      && !reserved.origins.has(usi.slice(0, 2))
      && !reserved.squares.has(usi.slice(2, 4))
    )),
  ];
}

export function isOpeningPlanComplete({
  strategyId,
  castleId,
  color = "black",
  playedMoves = [],
  detectedFormations = [],
  opponentFormations = [],
  opponentMoves = [],
  currentSfen = "",
  completedPhases = {},
}) {
  if (!strategyId && !castleId) return false;
  const detected = new Set(detectedFormations);
  const played = new Set(playedMoves);
  const steps = openingPlanSteps(strategyId, castleId, color, {
    playedMoves, opponentMoves, opponentFormations,
  });
  const resolved = resolveOpeningPlanDefinitions(strategyId, castleId);
  const phaseComplete = (id, phase, entries) => {
    if (completedPhases[phase]) return true;
    const definition = resolved[phase];
    // 一体型では相方の欄の選択を無視し、内蔵の囲いがなければその段階は不要とする。
    const ignored = phase === "strategy"
      ? resolved.castle?.integrated
      : resolved.strategy?.integrated;
    if (!definition && (!id || ignored)) return true;
    if (!definition) return false;
    if (definition.completionRequiresBishopExchange
      && !completedBishopExchange(currentSfen, color, playedMoves)) return false;
    const pending = pendingPlanSteps(steps, phase, playedMoves, currentSfen, color);
    const satisfied = (move) => played.has(move)
      || (entries.some((entry) => entry.usi === move)
        && !pending.some((entry) => entry.usi === move));
    const requiredMoves = (definition.completionRequiredMoves ?? []).map(
      color === "white" ? mirrorUsiMove : (move) => move,
    );
    if (!requiredMoves.every(satisfied)) return false;
    const requiredMoveGroups = (definition.completionRequiredMoveGroups ?? []).map(
      (moves) => moves.map(color === "white" ? mirrorUsiMove : (move) => move),
    );
    if (!requiredMoveGroups.every((moves) => moves.some(satisfied))) return false;
    if (matchesCompletionMoveCounts(definition, playedMoves, color)) return true;
    const exact = matchesCompletionSquares(definition, currentSfen, color);
    if (exact === true) return true;
    if (exact === false && !definition?.historyCompletes) return false;
    if (definition.detectionNames.some((name) => detected.has(name))) return true;
    return (entries.length > 0 || definition.completionRequiresBishopExchange)
      && pending.length === 0;
  };
  return phaseComplete(
    strategyId,
    "strategy",
    steps.filter(({ phase }) => phase === "strategy"),
  ) && phaseComplete(
    castleId,
    "castle",
    steps.filter(({ phase }) => phase === "castle"),
  );
}

export function openingFollowupCount(random = Math.random) {
  const value = Number(random());
  const normalized = Number.isFinite(value) ? Math.max(0, Math.min(0.999999, value)) : 0;
  return 3 + Math.floor(normalized * 3);
}

/** 原始棒銀の完成後、AI候補より先に飛車先の歩交換まで案内する定跡手。 */
export function openingCanonicalFollowupCandidates({
  strategyId = "",
  color = "black",
  currentSfen = "",
  legalMoves = [],
} = {}) {
  if (strategyId !== "bougin" || !currentSfen) return [];
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  const board = parseSfenBoard(currentSfen);
  const legal = new Set(legalMoves);
  const ownPiece = (square, kind) => {
    const piece = board.get(convert(square));
    return piece?.color === color && piece.kind === kind;
  };
  const opponentColor = color === "black" ? "white" : "black";
  const opponentPiece = (square, kind) => {
    const piece = board.get(convert(square));
    return piece?.color === opponentColor && piece.kind === kind;
  };
  const candidates = (moves, kind) => moves
    .map(convert)
    .filter((usi) => legal.has(usi))
    .map((usi) => ({ usi, kind }));

  // 2六銀で原始棒銀は完成。中央へ逃げず、端側の1五銀か3五銀へ出る。
  if (ownPiece("2f", "S")) {
    return candidates(["2f1e", "2f3e"], "silver-advance");
  }

  const silverAdvanced = ownPiece("1e", "S") || ownPiece("3e", "S");
  if (!silverAdvanced) return [];
  if (ownPiece("2e", "P")) {
    return candidates(["2e2d"], "pawn-exchange");
  }
  if (ownPiece("2h", "R") && opponentPiece("2d", "P")) {
    return candidates(["2h2d"], "pawn-exchange");
  }
  return [];
}

/** 戦法だけを選び、その戦法が完成した場合に限り完成後の候補手を表示する。 */
export function shouldShowOpeningFollowup({
  strategyId = "",
  castleId = "",
  planComplete = false,
  planExpired = false,
} = {}) {
  return Boolean(strategyId && !castleId && planComplete && !planExpired);
}

/** 相手の定跡進行に対し、形作りより先に必要となる応手を返す。 */
export function openingUrgentResponse({
  strategyId,
  color = "black",
  moveHistory = [],
  legalMoves = [],
}) {
  if (strategyId !== "aigakari") return null;
  const played = new Set(moveHistory);
  const legal = new Set(legalMoves);
  const lastMove = moveHistory.at(-1);
  if (
    color === "black"
    && lastMove === "8d8e"
    && played.has("2g2f") && played.has("2f2e")
    && legal.has("6i7h")
  ) {
    return {
      usi: "6i7h",
      reason: "相手が8五歩まで伸ばしたから、先に7八金で角頭を守ろう！",
    };
  }
  if (
    color === "white"
    && lastMove === "2f2e"
    && played.has("8c8d")
    && legal.has("4a3b")
  ) {
    return {
      usi: "4a3b",
      reason: "相手が2五歩まで伸ばしたから、先に3二金で角頭を守ろう！",
    };
  }
  return null;
}

function comparableOpeningScore(score) {
  if (score?.type === "cp" && Number.isFinite(score.value)) return score.value;
  if (score?.type === "mate" && Number.isFinite(score.value)) {
    if (score.value > 0) return 100000 - score.value;
    if (score.value < 0) return -100000 + Math.abs(score.value);
  }
  return undefined;
}

/**
 * 序盤補助の期限を判定する。
 *
 * 選択時点からの猶予だけでなく対局全体の手数にも上限を設ける。これにより、
 * 戦法や囲いを選んだ時点から、形作りを長時間続けないための期限を設ける。
 * 対局全体の手数では打ち切らない。途中局面からでも到達可能な囲いを選び直せるようにする。
 */
export function isOpeningGuideExpired(currentPly, startedAtPly = 0, maxPlies = 40) {
  const current = Math.max(0, Math.trunc(Number(currentPly) || 0));
  const started = Math.max(0, Math.trunc(Number(startedAtPly) || 0));
  const limit = Math.max(0, Math.trunc(Number(maxPlies) || 0));
  return current - started >= limit;
}

/** 予定手へ戻れないまま許容する「安全な寄り道」の手数。 */
// やこび姫が安全策として案内した寄り道だけで、補助が早々に終了しないようにする。
// 形作り全体には isOpeningGuideExpired の期限が別にある。
export const OPENING_GUIDE_MAX_DETOURS = 3;

export function shouldAbandonOpeningGuide(
  detourCount,
  maxDetours = OPENING_GUIDE_MAX_DETOURS,
) {
  const count = Math.max(0, Math.trunc(Number(detourCount) || 0));
  const limit = Math.max(1, Math.trunc(Number(maxDetours) || 1));
  return count >= limit;
}

/**
 * 固定手順がAI上位候補から外れる、または大きく評価を落とす場合は安全な手へ差し替える。
 * @returns {{ usi: string, source: "plan" | "ai", scoreLoss?: number } | null}
 */
export function chooseSafeOpeningMove(plannedMove, candidates = [], maxScoreLoss = 250) {
  const ranked = [...candidates]
    .filter(({ rank, move }) => Number.isInteger(rank) && rank >= 1 && typeof move === "string")
    .sort((left, right) => left.rank - right.rank);
  const best = ranked.find(({ rank }) => rank === 1);
  if (!plannedMove || !best?.move) return plannedMove
    ? { usi: plannedMove, source: "plan", scoreLoss: 0 }
    : null;
  const planned = ranked.find(({ move }) => move === plannedMove);
  if (!planned) return { usi: best.move, source: "ai", scoreLoss: undefined };
  const bestScore = comparableOpeningScore(best.score);
  const plannedScore = comparableOpeningScore(planned.score);
  if (bestScore === undefined || plannedScore === undefined) {
    return planned.rank === 1
      ? { usi: plannedMove, source: "plan", scoreLoss: 0 }
      : { usi: best.move, source: "ai", scoreLoss: undefined };
  }
  const scoreLoss = bestScore - plannedScore;
  return scoreLoss >= maxScoreLoss
    ? { usi: best.move, source: "ai", scoreLoss }
    : { usi: plannedMove, source: "plan", scoreLoss };
}

/**
 * 評価値が最も良い予定手を返す。評価が並んだ、または評価できない場合は並び順を優先する。
 * 戦法手と囲い手が混在する場合も、同じ基準で先に指す手を決める。
 */
export function selectBestOpeningPlan(plannedMoves = [], candidates = []) {
  const plans = plannedMoves.map((entry) => typeof entry === "string" ? entry : entry?.usi).filter(Boolean);
  if (!plans.length) return null;
  const ranked = [...candidates]
    .filter(({ rank, move }) => Number.isInteger(rank) && rank >= 1 && typeof move === "string")
    .sort((left, right) => left.rank - right.rank);
  const availablePlans = plans
    .map((move, order) => ({ move, order, candidate: ranked.find((entry) => entry.move === move) }))
    .filter(({ candidate }) => candidate);
  if (!availablePlans.length) return plans[0];
  const scoredPlans = availablePlans
    .map((entry) => ({ ...entry, value: comparableOpeningScore(entry.candidate.score) }))
    .filter(({ value }) => value !== undefined)
    .sort((left, right) => right.value - left.value || left.order - right.order);
  return (scoredPlans[0] ?? availablePlans[0]).move;
}

/**
 * 前提条件を満たす複数の予定手から評価値の良い手を選び、危険ならAI最善手へ退避する。
 * maxScoreLossは数値、または選んだ予定手ごとに上限を返す関数。
 * @param {Array<string | { usi: string }>} [plannedMoves]
 * @param {Array<{ rank: number, move: string, score?: { type: string, value: number } }>} [candidates]
 * @param {number | ((plannedMove: string | null) => number)} [maxScoreLoss]
 * @returns {{ usi: string, source: "plan" | "ai", scoreLoss?: number } | null}
 */
export function chooseAdaptiveOpeningMove(plannedMoves = [], candidates = [], maxScoreLoss = 250) {
  const selectedPlan = selectBestOpeningPlan(plannedMoves, candidates);
  const limit = typeof maxScoreLoss === "function" ? maxScoreLoss(selectedPlan) : maxScoreLoss;
  return chooseSafeOpeningMove(selectedPlan, candidates, limit);
}

/**
 * 危険な定跡手1手と、代わりに選べるAI上位3候補を矢印用にまとめる。
 * @returns {{ usi: string, source: "unsafe-plan" | "ai", score?: { type: string, value: number } }[]}
 */
export function openingDetourArrowCandidates(plannedMove, candidates = [], limit = 3) {
  if (typeof plannedMove !== "string" || !plannedMove) return [];
  const count = Math.max(1, Math.trunc(Number(limit) || 1));
  const aiMoves = [...candidates]
    .filter(({ rank, move }) => (
      Number.isInteger(rank) && rank >= 1 && typeof move === "string"
      && move && move !== plannedMove
    ))
    .sort((left, right) => left.rank - right.rank)
    .slice(0, count)
    .map(({ move, score }) => ({ usi: move, source: "ai", score }));
  return [
    { usi: plannedMove, source: "unsafe-plan" },
    ...aiMoves,
  ];
}

/** 残りの駒組みを不可能にする「安全な寄り道」を候補から外す。 */
export function filterOpeningCompatibleCandidates({
  strategyId,
  color = "black",
  playedMoves = [],
  plannedMoves = [],
  candidates = [],
}) {
  const definition = OPENING_STRATEGIES.find(({ id }) => id === strategyId);
  const convert = color === "white" ? mirrorUsiMove : (move) => move;
  const played = new Set(playedMoves);
  const planned = new Set(plannedMoves.map((entry) => typeof entry === "string" ? entry : entry?.usi));
  const plannedOrigins = new Set([...planned].map((move) => move?.slice(0, 2)).filter(Boolean));
  const plannedDestinations = new Set(
    [...planned].map((move) => move?.replace("+", "").slice(-2)).filter(Boolean),
  );
  const activeReservations = (definition?.planReservations ?? [])
    .map(({ until, squares, fromSquares = [] }) => ({
      until: convert(until),
      squares: new Set(squares.map((square) => color === "white" ? mirrorUsiMove(square) : square)),
      fromSquares: new Set(fromSquares.map(
        (square) => color === "white" ? mirrorUsiMove(square) : square,
      )),
    }))
    .filter(({ until }) => !played.has(until));
  return candidates
    .filter(({ move }) => {
      if (planned.has(move)) return true;
      const normalizedMove = typeof move === "string" ? move.replace("+", "") : "";
      const origin = normalizedMove.slice(0, 2);
      const destination = normalizedMove.slice(-2);
      // 次の囲い手・戦法手に使う駒や着地点を、AIの寄り道で先に壊さない。
      if (plannedOrigins.has(origin) || plannedDestinations.has(destination)) return false;
      return !activeReservations.some(({ squares, fromSquares }) => (
        squares.has(destination) || fromSquares.has(origin)
      ));
    })
    .sort((left, right) => left.rank - right.rank)
    .map((candidate, index) => ({ ...candidate, rank: index + 1 }));
}

/** 戦法固有の予定手をどこまで評価値より優先するか。 */
export function openingGuideScoreLossLimit(strategyId, phase = "strategy") {
  // やばボーズ流は角交換・4三銀・4二飛の骨格を作ること自体が練習目的。
  // 駒損級の悪化は避けつつ、通常より広い評価値差まで定跡手を維持する。
  if (strategyId === "yababozu" && phase === "strategy") return 600;
  // 囲い補助では完成を優先する。ただし駒損級の悪化では従来どおり安全な寄り道へ切り替える。
  if (phase === "castle") return 500;
  return 250;
}
