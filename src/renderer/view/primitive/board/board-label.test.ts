import { describe, expect, it, vi } from "vitest";
import { Position } from "tsshogi";
import { BoardImageType, BoardLabelType, KingPieceType, PieceStandImageType, PromotionSelectorStyle } from "@/common/settings/app.js";
import { RectSize } from "@/common/assets/geometry.js";
import { BoardLayoutBuilder } from "./board.js";
import { newConfig } from "./config.js";
import { boardParams } from "./params.js";

// 盤の設定は駒の写真を先に読み込むので、画面のないテストでは読み込みだけ空にする。
vi.mock("@/renderer/assets/preload.js", () => ({ default: () => {} }));

describe("盤の段の字", () => {
  it.each([[0.4, false], [0.4, true], [1, false], [1, true]])("倍率%s・反転%sでも、盤の外へはみ出さない(スマホの縦の盤で半分切れていた)", (ratio, flip) => {
    const config = newConfig({
      boardImageType: BoardImageType.LIGHT, pieceStandImageType: PieceStandImageType.STANDARD, pieceImageURLTemplate: "",
      kingPieceType: KingPieceType.GYOKU_AND_OSHO, boardImageOpacity: 1, pieceStandImageOpacity: 1,
      promotionSelectorStyle: PromotionSelectorStyle.HORIZONTAL, boardLabelType: BoardLabelType.STANDARD, upperSizeLimit: new RectSize(400, 700), flip,
    });
    const board = new BoardLayoutBuilder(config, ratio).build(new Position().board, null, null, null);
    const ranks = board.labels.filter(({ id }) => id.startsWith("rank"));
    expect(ranks).toHaveLength(9);
    for (const { style } of ranks) {
      const left = Number.parseFloat(String(style.left));
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + Number.parseFloat(String((style as Record<string, string>)["font-size"]))).toBeLessThanOrEqual(boardParams.width * ratio + 0.01);
    }
  });
});
