import { BoardImageType, BoardLabelType, PromotionSelectorStyle } from "@/common/settings/app.js";
import { Config } from "./config.js";
import { boardParams, commonParams } from "./params.js";
import { Color, ImmutableBoard, Move, Piece, PieceType, reverseColor, Square } from "tsshogi";
import {
  Board,
  BoardBackground,
  BoardLabel,
  BoardPiece,
  BoardSquare,
  Promotion,
} from "./layout.js";
import { Point } from "@/common/assets/geometry.js";

const boardBackgroundColorMap = {
  [BoardImageType.LIGHT]: "rgba(0, 0, 0, 0)",
  [BoardImageType.LIGHT2]: "rgba(0, 0, 0, 0)",
  [BoardImageType.LIGHT3]: "rgba(0, 0, 0, 0)",
  [BoardImageType.WARM]: "rgba(0, 0, 0, 0)",
  [BoardImageType.WARM2]: "rgba(0, 0, 0, 0)",
  [BoardImageType.DARK]: "#333333",
  [BoardImageType.CUSTOM_IMAGE]: "rgba(0, 0, 0, 0)",
};

const rankCharMap: { [n: number]: string } = {
  1: "一",
  2: "二",
  3: "三",
  4: "四",
  5: "五",
  6: "六",
  7: "七",
  8: "八",
  9: "九",
};

/** 「成る」「成らない」の札の、いちばん小さい幅(px)。指で押せて、「成らない」の字が入る大きさ。 */
export const PROMOTION_MIN_WIDTH = 48;

export class BoardLayoutBuilder {
  constructor(
    private config: Config,
    private ratio: number,
  ) {}

  centerOfSquare(square: Square): Point {
    const x =
      (boardParams.leftSquarePadding +
        boardParams.squareWidth * ((this.config.flip ? square.opposite : square).x + 0.5)) *
      this.ratio;
    const y =
      (boardParams.topSquarePadding +
        boardParams.squareHeight * ((this.config.flip ? square.opposite : square).y + 0.5)) *
      this.ratio;
    return new Point(x, y);
  }

  private get background(): BoardBackground {
    const bgColor = boardBackgroundColorMap[this.config.boardImageType];
    const style = {
      "background-color": bgColor,
      left: "0px",
      top: "0px",
      height: boardParams.height * this.ratio + "px",
      width: boardParams.width * this.ratio + "px",
      opacity: this.config.boardImageOpacity.toString(),
    };
    return {
      gridColor: this.config.boardGridColor,
      textureImagePath: this.config.boardTextureImage,
      style,
    };
  }

  private get labels(): BoardLabel[] {
    if (this.config.boardLabelType == BoardLabelType.NONE) {
      return [];
    }
    const labels: BoardLabel[] = [];
    const fontSize = boardParams.label.fontSize * this.ratio;
    const shadow = fontSize * 0.1;
    const commonStyle = {
      color: "black",
      "font-size": fontSize + "px",
      "font-weight": "bold",
      "text-shadow": `${shadow}px ${shadow}px  ${shadow}px white`,
    };
    for (let rank = 1; rank <= 9; rank++) {
      // 字は縁の余白より広いので、余白の真ん中に置くと盤の外へはみ出す(スマホの縦の盤では、はみ出た分が切れる)。盤の縁にそろえる。
      const x = this.config.flip ? 0 : boardParams.width * this.ratio - fontSize;
      const y =
        (boardParams.topSquarePadding +
          ((this.config.flip ? 10 - rank : rank) - 0.5) * boardParams.squareHeight) *
          this.ratio -
        fontSize * 0.5;
      labels.push({
        id: "rank" + rank,
        character: rankCharMap[rank],
        style: {
          left: x + "px",
          top: y + "px",
          ...commonStyle,
        },
      });
    }
    for (let file = 1; file <= 9; file++) {
      const x =
        (boardParams.leftPiecePadding +
          (9.5 - (this.config.flip ? 10 - file : file)) * boardParams.squareWidth) *
          this.ratio -
        fontSize * 0.5;
      const y =
        (this.config.flip ? boardParams.height : 0) * this.ratio +
        boardParams.topSquarePadding * 0.7 * this.ratio * (this.config.flip ? -1 : 1) -
        fontSize * 0.6;
      labels.push({
        id: "file" + file,
        character: String(file),
        style: {
          left: x + "px",
          top: y + "px",
          ...commonStyle,
        },
      });
    }
    return labels;
  }

  private getPieces(
    board: ImmutableBoard,
    dragSourceSquare?: Square,
    lastMove?: Move | null,
  ): BoardPiece[] {
    const pieces: BoardPiece[] = [];
    board.listNonEmptySquares().forEach((square) => {
      if (dragSourceSquare && square.equals(dragSourceSquare)) {
        return;
      }
      const piece = board.at(square) as Piece;
      const id = piece.id + square.index;
      const displayColor = this.config.flip ? reverseColor(piece.color) : piece.color;
      const pieceType =
        piece.type == PieceType.KING && piece.color == Color.BLACK ? "king2" : piece.type;
      const imagePath = this.config.pieceImages[displayColor][pieceType];
      const x =
        (boardParams.leftPiecePadding +
          boardParams.squareWidth * (this.config.flip ? square.opposite : square).x) *
        this.ratio;
      const y =
        (boardParams.topPiecePadding +
          boardParams.squareHeight * (this.config.flip ? square.opposite : square).y) *
        this.ratio;
      const width = commonParams.piece.width * this.ratio;
      const height = commonParams.piece.height * this.ratio;
      pieces.push({
        id,
        imagePath,
        landed: !!lastMove && square.equals(lastMove.to),
        landKind: lastMove && square.equals(lastMove.to) ? landKindOf(lastMove) : undefined,
        style: {
          left: x + "px",
          top: y + "px",
          width: width + "px",
          height: height + "px",
        },
      });
    });
    return pieces;
  }

  private getSquares(
    board: ImmutableBoard,
    lastMove?: Move | null,
    pointer?: Square | Piece | null,
    legalDestinations: Square[] = [],
  ): BoardSquare[] {
    const squares: BoardSquare[] = [];
    Square.all.forEach((square) => {
      const id = square.index;
      const { file } = square;
      const { rank } = square;
      const x =
        (boardParams.leftSquarePadding +
          boardParams.squareWidth * (this.config.flip ? square.opposite : square).x) *
        this.ratio;
      const y =
        (boardParams.topSquarePadding +
          boardParams.squareHeight * (this.config.flip ? square.opposite : square).y) *
        this.ratio;
      const width = boardParams.squareWidth * this.ratio;
      const height = boardParams.squareHeight * this.ratio;
      const style = {
        left: x + "px",
        top: y + "px",
        width: width + "px",
        height: height + "px",
      };
      let backgroundStyle = style;
      if (lastMove && square.equals(lastMove.to)) {
        backgroundStyle = {
          ...backgroundStyle,
          ...boardParams.highlight.lastMoveTo,
        };
      }
      if (lastMove && lastMove.from instanceof Square && square.equals(lastMove.from)) {
        backgroundStyle = {
          ...backgroundStyle,
          ...boardParams.highlight.lastMoveFrom,
        };
      }
      const isLegalDestination = legalDestinations.some((destination) =>
        destination.equals(square),
      );
      let selectionStyle: { [key: string]: string } = { ...style, display: "none" };
      let selectionClass = "";
      if (pointer) {
        selectionStyle = {
          ...style,
          ...boardParams.highlight.selectionDimmer,
        };
        if (isLegalDestination) {
          // 相手の駒を取れる升は、ねらう駒と同じ赤で、ただの移動先と見分けられるようにする。
          const capture = !!board.at(square);
          selectionStyle = {
            ...style,
            ...(capture
              ? boardParams.highlight.captureDestination
              : boardParams.highlight.legalDestination),
          };
          selectionClass = capture ? "legal-destination legal-destination--capture" : "legal-destination";
        } else if (pointer instanceof Square && pointer.equals(square)) {
          selectionStyle = {
            ...style,
            ...boardParams.highlight.selectedSource,
          };
        }
      }
      squares.push({
        id,
        file,
        rank,
        style,
        backgroundStyle,
        selectionStyle,
        selectionClass,
      });
    });
    return squares;
  }

  private getPromotionControls(move?: Move | null): [Promotion | null, Promotion | null] {
    if (!move) {
      return [null, null];
    }
    const color = this.config.flip ? reverseColor(move.color) : move.color;
    const square = this.config.flip ? move.to.opposite : move.to;
    const piece = new Piece(color, move.pieceType);
    const promoted = piece.promoted();
    const notPromoted = piece.unpromoted();
    const promoteImagePath = this.config.pieceImages[color][promoted.type];
    const notPromoteImagePath = this.config.pieceImages[color][notPromoted.type];
    const width = boardParams.squareWidth * this.ratio;
    const height = boardParams.squareHeight * this.ratio;
    let x1, y1, x2, y2: number;
    switch (this.config.promotionSelectorStyle) {
      case PromotionSelectorStyle.HORIZONTAL:
        x1 =
          (boardParams.leftSquarePadding +
            boardParams.squareWidth * (square.x === 0 ? 0 : square.x === 8 ? 7 : square.x - 0.5)) *
          this.ratio;
        y1 = y2 = (boardParams.topSquarePadding + boardParams.squareHeight * square.y) * this.ratio;
        x2 = x1 + width;
        break;
      case PromotionSelectorStyle.VERTICAL_PREFER_BOTTOM:
        x1 = x2 = (boardParams.leftSquarePadding + boardParams.squareWidth * square.x) * this.ratio;
        y1 = (boardParams.topSquarePadding + boardParams.squareHeight * square.y) * this.ratio;
        y2 = y1 + (square.y === 8 ? -height : height);
        break;
      case PromotionSelectorStyle.HORIZONTAL_PREFER_RIGHT:
        x1 = (boardParams.leftSquarePadding + boardParams.squareWidth * square.x) * this.ratio;
        y1 = y2 = (boardParams.topSquarePadding + boardParams.squareHeight * square.y) * this.ratio;
        x2 = x1 + (square.x === 8 ? -width : width);
        break;
    }
    // 小さな盤(スマホ)では、升と同じ大きさの札だと押しにくいので、押せる大きさまで広げて盤の中に収める
    // (docs/design/stable-board-layout-design.mdの12章)。升がPROMOTION_MIN_WIDTH以上ある盤では変わらない。
    const scale = Math.max(1, PROMOTION_MIN_WIDTH / width);
    const boxWidth = width * scale;
    const boxHeight = height * scale;
    const spread = (a: number, b: number, size: number, box: number, limit: number): [number, number] => {
      if (scale === 1) return [a, b];
      const span = a === b ? box : box * 2;
      const start = Math.max(0, Math.min((a + b + size) / 2 - span / 2, limit - span));
      if (a === b) return [start, start];
      return a < b ? [start, start + box] : [start + box, start];
    };
    const [left1, left2] = spread(x1, x2, width, boxWidth, boardParams.width * this.ratio);
    const [top1, top2] = spread(y1, y2, height, boxHeight, boardParams.height * this.ratio);
    const promoteStyle = {
      left: left1 + "px",
      top: top1 + "px",
      width: boxWidth + "px",
      height: boxHeight + "px",
    };
    const doNotPromoteStyle = {
      left: left2 + "px",
      top: top2 + "px",
      width: boxWidth + "px",
      height: boxHeight + "px",
    };
    return [
      { imagePath: promoteImagePath, style: promoteStyle },
      { imagePath: notPromoteImagePath, style: doNotPromoteStyle },
    ];
  }

  build(
    board: ImmutableBoard,
    lastMove?: Move | null,
    pointer?: Square | Piece | null,
    reservedMoveForPromotion?: Move | null,
    dragSourceSquare?: Square,
    legalDestinations: Square[] = [],
  ): Board {
    const [promote, doNotPromote] = this.getPromotionControls(reservedMoveForPromotion);
    return {
      background: this.background,
      labels: this.labels,
      pieces: this.getPieces(board, dragSourceSquare, lastMove),
      squares: this.getSquares(board, lastMove, pointer, legalDestinations),
      promote,
      doNotPromote,
    };
  }
}

/** 直前の手の種類。成る → 取る → 打つ → 普通、の順に見る。 */
function landKindOf(move: Move): "move" | "capture" | "promote" | "drop" {
  if (move.promote) return "promote";
  if (move.capturedPieceType) return "capture";
  if (!(move.from instanceof Square)) return "drop";
  return "move";
}
