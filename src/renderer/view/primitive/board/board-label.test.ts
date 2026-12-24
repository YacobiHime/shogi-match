import { describe, expect, it, vi } from "vitest";
import { Color, Hand, PieceType, Position, Square } from "tsshogi";
import { BoardImageType, BoardLabelType, KingPieceType, PieceStandImageType, PromotionSelectorStyle } from "@/common/settings/app.js";
import { RectSize } from "@/common/assets/geometry.js";
import { BoardLayoutBuilder, PROMOTION_MIN_WIDTH } from "./board.js";
import { newConfig } from "./config.js";
import { CompactHandLayoutBuilder, PortraitHandLayoutBuilder } from "./hand.js";
import { boardParams, compactHandParams, portraitHandParams } from "./params.js";

// 盤の設定は駒の写真を先に読み込むので、画面のないテストでは読み込みだけ空にする。
vi.mock("@/renderer/assets/preload.js", () => ({ default: () => {} }));

const boardConfig = (flip = false, promotionSelectorStyle = PromotionSelectorStyle.HORIZONTAL) => newConfig({
  boardImageType: BoardImageType.LIGHT, pieceStandImageType: PieceStandImageType.STANDARD, pieceImageURLTemplate: "",
  kingPieceType: KingPieceType.GYOKU_AND_OSHO, boardImageOpacity: 1, pieceStandImageOpacity: 1,
  promotionSelectorStyle, boardLabelType: BoardLabelType.STANDARD, upperSizeLimit: new RectSize(400, 700), flip,
});
const px = (value: unknown) => Number.parseFloat(String(value));

describe("盤の段の字", () => {
  it.each([[0.4, false], [0.4, true], [1, false], [1, true]])("倍率%s・反転%sでも、盤の外へはみ出さない(スマホの縦の盤で半分切れていた)", (ratio, flip) => {
    const config = boardConfig(flip);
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

// スマホ縦の手当て(docs/design/stable-board-layout-design.mdの12章)。
describe("小さな盤の押せる大きさ", () => {
  // 四隅・端・まん中の、成る・成らないを選ぶ升。
  const squares = [new Square(1, 1), new Square(9, 1), new Square(1, 3), new Square(9, 3), new Square(5, 2), new Square(1, 9), new Square(9, 7)];
  const styles = Object.values(PromotionSelectorStyle);
  const selector = (ratio: number, flip: boolean, style: PromotionSelectorStyle, square: Square) => {
    const move = { to: square, color: flip ? Color.WHITE : Color.BLACK, pieceType: PieceType.PAWN };
    const layout = new BoardLayoutBuilder(boardConfig(flip, style), ratio).build(new Position().board, null, null, move as never);
    return [layout.promote, layout.doNotPromote];
  };

  it.each([0.28, 0.33])("倍率%sの盤でも、成る・成らないは48px以上で、盤の中に収まり、重ならない", (ratio) => {
    for (const flip of [false, true]) for (const style of styles) for (const square of squares) {
      const boxes = selector(ratio, flip, style, square).map((box) => ({
        left: px(box!.style.left), top: px(box!.style.top), width: px(box!.style.width), height: px(box!.style.height),
      }));
      for (const box of boxes) {
        expect(box.width).toBeGreaterThanOrEqual(PROMOTION_MIN_WIDTH - 0.01);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.left + box.width).toBeLessThanOrEqual(boardParams.width * ratio + 0.01);
        expect(box.top + box.height).toBeLessThanOrEqual(boardParams.height * ratio + 0.01);
      }
      const [yes, no] = boxes;
      const apart = Math.abs(yes.left - no.left) >= yes.width - 0.01 || Math.abs(yes.top - no.top) >= yes.height - 0.01;
      expect(apart).toBe(true);
    }
  });

  it("大きな盤では、札の大きさは升のまま", () => {
    const [yes] = selector(0.7, false, PromotionSelectorStyle.HORIZONTAL, new Square(5, 3));
    expect(px(yes!.style.width)).toBeCloseTo(boardParams.squareWidth * 0.7);
  });

  it("持ち駒の押せる所は、小さな盤でだけ盤の外側へ広げる(選んだ色は升のまま)", () => {
    const hand = new Hand();
    hand.add(PieceType.PAWN, 1);
    for (const color of [Color.BLACK, Color.WHITE]) {
      const compact = (ratio: number) => new CompactHandLayoutBuilder(boardConfig(), ratio).build(hand, color, null).pointers[0];
      expect(px(compact(0.28).style.width)).toBeGreaterThan(compactHandParams.squareWidth * 0.28 + 5);
      expect(px(compact(0.28).backgroundStyle.width)).toBeCloseTo(compactHandParams.squareWidth * 0.28);
      expect(px(compact(1).style.width)).toBeCloseTo(compactHandParams.squareWidth);
      const portrait = (ratio: number) => new PortraitHandLayoutBuilder(boardConfig(), ratio).build(hand, color, null).pointers[0];
      expect(px(portrait(0.33).style.height)).toBeGreaterThan(portraitHandParams.squareHeight * 0.33 + 5);
      expect(px(portrait(1).style.height)).toBeCloseTo(portraitHandParams.squareHeight);
    }
  });
});
