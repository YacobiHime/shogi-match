export const commonParams = {
  piece: {
    width: 88,
    height: 93,
  },
};

export const boardParams = {
  width: 878,
  height: 960,
  squareWidth: 94.85,
  squareHeight: 104,
  leftSquarePadding: 12.6,
  topSquarePadding: 12.8,
  leftPiecePadding: 16.0,
  topPiecePadding: 18.5,
  highlight: {
    selected: { "background-color": "#0088ff", opacity: "0.8" },
    selectionDimmer: {
      "background-color": "rgba(0, 0, 0, 0.34)",
    },
    selectedSource: {
      "background-color": "rgba(255, 255, 255, 0.08)",
      "box-shadow": "inset 0 0 0 4px rgba(255, 255, 255, 0.78)",
    },
    legalDestination: {
      background:
        "radial-gradient(ellipse at center, rgba(255, 248, 220, 0.01) 0%, rgba(244, 206, 112, 0.05) 60%, rgba(218, 165, 57, 0.16) 88%, rgba(135, 86, 11, 0.32) 100%)",
      "box-shadow":
        "inset 0 0 9px 1px rgba(255, 232, 158, 0.42), inset 0 0 0 2px rgba(224, 178, 70, 0.96), inset 0 0 0 3px rgba(104, 63, 8, 0.88)",
    },
    captureDestination: {
      background: "rgba(220, 38, 38, 0.18)",
      "box-shadow":
        "inset 0 0 10px 2px rgba(220, 38, 38, 0.45), inset 0 0 0 3px rgba(200, 30, 30, 0.95)",
    },
    lastMoveTo: { "background-color": "#44cc44", opacity: "0.8" },
    lastMoveFrom: { "background-color": "#44cc44", opacity: "0.4" },
  },
  label: {
    fontSize: 24,
  },
};

export const handParams = {
  width: 288,
  height: 360,
  highlight: {
    selected: { "background-color": "#ff4800", opacity: "0.7" },
  },
  // 飛角・金銀・桂香のペアは HandPieceOrder.STRONGER_TO_LEFT の配置で定義し、
  // STRONGER_TO_RIGHT の場合は HandLayoutBuilder 側で列を反転する。
  black: {
    pawn: { row: 3, column: 0, width: 2 },
    lance: { row: 2, column: 1, width: 1 },
    knight: { row: 2, column: 0, width: 1 },
    silver: { row: 1, column: 1, width: 1 },
    gold: { row: 1, column: 0, width: 1 },
    bishop: { row: 0, column: 1, width: 1 },
    rook: { row: 0, column: 0, width: 1 },
    king: { row: 0, column: 0, width: 0 },
    promPawn: { row: 0, column: 0, width: 0 },
    promLance: { row: 0, column: 0, width: 0 },
    promKnight: { row: 0, column: 0, width: 0 },
    promSilver: { row: 0, column: 0, width: 0 },
    horse: { row: 0, column: 0, width: 0 },
    dragon: { row: 0, column: 0, width: 0 },
  },
  white: {
    pawn: { row: 0, column: 0, width: 2 },
    lance: { row: 1, column: 0, width: 1 },
    knight: { row: 1, column: 1, width: 1 },
    silver: { row: 2, column: 0, width: 1 },
    gold: { row: 2, column: 1, width: 1 },
    bishop: { row: 3, column: 0, width: 1 },
    rook: { row: 3, column: 1, width: 1 },
    king: { row: 0, column: 0, width: 0 },
    promPawn: { row: 0, column: 0, width: 0 },
    promLance: { row: 0, column: 0, width: 0 },
    promKnight: { row: 0, column: 0, width: 0 },
    promSilver: { row: 0, column: 0, width: 0 },
    horse: { row: 0, column: 0, width: 0 },
    dragon: { row: 0, column: 0, width: 0 },
  },
};

export const standardViewParams = {
  frame: {
    width: 1471,
    height: 959,
  },
  board: {
    x: 296.5,
    y: 0,
  },
  hand: {
    black: {
      x: 1184,
      y: 600,
    },
    white: {
      x: 0,
      y: 0,
    },
  },
  turn: {
    black: {
      x: 1184,
      y: 425,
      y2: 490,
    },
    white: {
      x: 0,
      y: 495,
      y2: 430,
    },
    width: 288,
    height: 45,
    fontSize: 32,
  },
  playerName: {
    black: {
      x: 1184,
      y: 480,
      y2: 545,
    },
    white: {
      x: 0,
      y: 370,
      y2: 370,
    },
    width: 288,
    height: 45,
    fontSize: 25,
  },
  clock: {
    black: {
      x: 1184,
      y: 535,
    },
    white: {
      x: 0,
      y: 425,
    },
    width: 288,
    height: 55,
    fontSize: 40,
  },
  control: {
    left: {
      x: 0,
      y: 547,
      width: 288,
      height: 412,
      fontSize: 32,
    },
    right: {
      x: 1184,
      y: 0,
      width: 288,
      height: 412,
      fontSize: 32,
    },
  },
};

export const compactHandParams = {
  width: 95,
  height: 728,
  highlight: {
    selected: { "background-color": "#ff4800", opacity: "0.7" },
  },
  squareWidth: 95,
  squareHeight: 104,
  leftPiecePadding: 3.4,
  topPiecePadding: 5.7,
};

/*
 * 駒台を盤の左右に置く配置。相手（上側）の名札と手番は盤の上の行に、
 * 自分（下側）の名札と手番は盤の下の行に置き、それぞれの駒台の近くにまとめる。
 */
export const compactViewParams = {
  frame: {
    width: 1088,
    height: 1071,
  },
  board: {
    x: 105,
    y: 56,
  },
  hand: {
    black: {
      x: 993,
      y: 287,
    },
    white: {
      x: 0,
      y: 56,
    },
  },
  turn: {
    black: {
      x: 568,
      y: 1020,
    },
    white: {
      x: 304,
      y: 3,
    },
    width: 214,
    height: 50,
    fontSize: 30,
  },
  playerName: {
    black: {
      x: 788,
      y: 1019,
    },
    white: {
      x: 0,
      y: 0,
    },
    width: 300,
    height: 52,
    fontSize: 25,
  },
  clock: {
    black: {
      x: 575,
      y: 1019,
    },
    white: {
      x: 300,
      y: 0,
    },
    width: 214,
    height: 52,
    fontSize: 30,
  },
};

/**
 * 背の低いスマホ縦の、大会の対局の枠(slim。docs/design/stable-board-layout-design.mdの13章)。
 * 盤の上下に行を置かず、名札と時計(時計がなければ手番)を、駒台の列の空いた所へ入れて、高さを全部盤に使う。
 * 列の幅は、時計の「04:59:56」が10.5pxで入る、いちばん狭い幅。駒台は盤のすぐ横に付ける。
 */
export const SLIM_SIDE = 190;
const SLIM_BOARD_Y = 3;
const SLIM_HAND_Y = SLIM_BOARD_Y + 960 - compactHandParams.height;
export const slimViewParams: typeof compactViewParams = {
  frame: {
    width: 878 + SLIM_SIDE * 2,
    height: 966,
  },
  board: {
    x: SLIM_SIDE,
    y: SLIM_BOARD_Y,
  },
  hand: {
    black: {
      x: SLIM_SIDE + 878 + 4,
      y: SLIM_HAND_Y,
    },
    white: {
      x: SLIM_SIDE - compactHandParams.width - 4,
      y: SLIM_BOARD_Y,
    },
  },
  turn: {
    black: {
      x: SLIM_SIDE + 878 + 8,
      y: SLIM_HAND_Y - 70,
    },
    white: {
      x: 4,
      y: SLIM_BOARD_Y + compactHandParams.height + 78,
    },
    width: SLIM_SIDE - 12,
    height: 58,
    fontSize: 34,
  },
  playerName: {
    black: {
      x: SLIM_SIDE + 878 + 8,
      y: SLIM_HAND_Y - 142,
    },
    white: {
      x: 4,
      y: SLIM_BOARD_Y + compactHandParams.height + 8,
    },
    width: SLIM_SIDE - 12,
    height: 64,
    fontSize: 34,
  },
  clock: {
    black: {
      x: SLIM_SIDE + 878 + 8,
      y: SLIM_HAND_Y - 70,
    },
    white: {
      x: 4,
      y: SLIM_BOARD_Y + compactHandParams.height + 78,
    },
    width: SLIM_SIDE - 12,
    height: 60,
    fontSize: 38,
  },
};

/**
 * スマホ縦の盤の枠(portrait)の持ち駒の台の高さ。盤の目(104)より低くして、そのぶん盤を大きく出す
 * (docs/design/stable-board-layout-design.mdの8-2)。台の駒は盤の駒のPORTRAIT_HAND_PIECE_SCALE倍。
 */
export const PORTRAIT_HAND_ROW = 84;
export const PORTRAIT_HAND_PIECE_SCALE = 0.86;

export const portraitHandParams = {
  width: 664,
  height: PORTRAIT_HAND_ROW,
  highlight: {
    selected: { "background-color": "#ff4800", opacity: "0.7" },
  },
  squareWidth: 94.85,
  squareHeight: PORTRAIT_HAND_ROW,
  pieceScale: PORTRAIT_HAND_PIECE_SCALE,
  leftPiecePadding: (94.85 - 88 * PORTRAIT_HAND_PIECE_SCALE) / 2,
  topPiecePadding: (PORTRAIT_HAND_ROW - 93 * PORTRAIT_HAND_PIECE_SCALE) / 2,
};

export const portraitViewParams = {
  frame: {
    width: 878,
    height: 960 + PORTRAIT_HAND_ROW * 2,
  },
  board: {
    x: 0,
    y: PORTRAIT_HAND_ROW,
  },
  hand: {
    black: {
      x: 0,
      y: PORTRAIT_HAND_ROW + 960,
    },
    white: {
      x: 214,
      y: 0,
    },
  },
  turn: {
    black: {
      x: 664,
      y: PORTRAIT_HAND_ROW + 960 + 2,
    },
    white: {
      x: 0,
      y: 42,
    },
    width: 214,
    height: 40,
    fontSize: 25,
  },
  playerName: {
    black: {
      x: 664,
      y: PORTRAIT_HAND_ROW + 960 + 42,
    },
    white: {
      x: 0,
      y: 0,
    },
    width: 214,
    height: 42,
    fontSize: 21,
  },
  clock: {
    black: {
      x: 664,
      y: PORTRAIT_HAND_ROW + 960,
    },
    white: {
      x: 0,
      y: 42,
    },
    width: 214,
    height: 42,
    fontSize: 26,
  },
};
