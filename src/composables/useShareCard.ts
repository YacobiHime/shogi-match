import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { Color } from "tsshogi";
import { lastMoveFromUsi, positionFromSfen } from "../board/position";
import { RectSize } from "../common/assets/geometry";
import {
  BoardImageType, BoardLabelType, HandPieceOrder, KingPieceType, PieceStandImageType, PromotionSelectorStyle,
} from "../common/settings/app";
import {
  BOARD_THEME_KEY, BOARD_THEMES, DEFAULT_BOARD_THEME, DEFAULT_PIECE_THEME, PIECE_THEME_KEY, PIECE_THEMES,
} from "../core/app/themes.mjs";
import { SHARE_SIZE, shareFileName, sharePlates, type ShareCard } from "../core/progress/share-card.mjs";
import { SHARE_TEXT } from "../data/share-card-lines.mjs";
import { BoardLayoutBuilder } from "../renderer/view/primitive/board/board";
import { newConfig } from "../renderer/view/primitive/board/config";
import { PortraitHandLayoutBuilder } from "../renderer/view/primitive/board/hand";
import { boardParams, portraitViewParams } from "../renderer/view/primitive/board/params";
import { PortraitLayoutBuilder } from "../renderer/view/primitive/board/portrait";

/** 色はベタ塗りだけ(グラデーション・光沢・影は使わない。設計の8-2)。 */
const NAVY = "#1d303f";
const PANEL = "#2b465b";
const ORANGE = "#f1a54c";
const CREAM = "#fffcf4";
const MARGIN = 56;
/** 盤と駒台の枠の幅と上端。 */
const BOARD_WIDTH = 738;
const BOARD_TOP = 190;

const px = (value: string | number | undefined) => Number.parseFloat(String(value ?? 0)) || 0;
type Style = { [key: string]: string };

function themeOf(key: string, list: readonly { id: string }[], fallback: string) {
  try {
    const saved = localStorage.getItem(key);
    return list.some(({ id }) => id === saved) ? saved! : fallback;
  } catch {
    return fallback;
  }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    // 配り元が別の所(組み込み先)のとき、許しのない画像を描くと書き出せなくなる。
    if (new URL(src, document.baseURI).origin !== location.origin) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`画像を読めない: ${src}`));
    image.src = src;
  });
}

/** 画像を1枚描く。盤と駒の並びは、対局の盤と同じ計算(renderer/view/primitive/board)から取る。 */
async function drawShareCard(card: ShareCard, { assetBaseUrl, playerName, fontFamily }: { assetBaseUrl: string; playerName: string; fontFamily: string }) {
  const base = assetBaseUrl.replace(/\/$/, "");
  const boardId = themeOf(BOARD_THEME_KEY, BOARD_THEMES, DEFAULT_BOARD_THEME);
  const pieceId = themeOf(PIECE_THEME_KEY, PIECE_THEMES, DEFAULT_PIECE_THEME);
  const frame = portraitViewParams.frame;
  const config = newConfig({
    boardImageType: BoardImageType.CUSTOM_IMAGE,
    customBoardImageURL: `${base}/board/${BOARD_THEMES.find(({ id }) => id === boardId)!.file}`,
    pieceStandImageType: PieceStandImageType.CUSTOM_IMAGE,
    customPieceStandImageURL: `${base}/stand/wood_dark.webp`,
    pieceImageURLTemplate: `${base}/piece/${pieceId}/\${piece}.webp`,
    kingPieceType: KingPieceType.GYOKU_AND_OSHO,
    handPieceOrder: HandPieceOrder.STRONGER_TO_LEFT,
    promotionSelectorStyle: PromotionSelectorStyle.HORIZONTAL,
    boardLabelType: BoardLabelType.STANDARD,
    boardImageOpacity: 1,
    pieceStandImageOpacity: 1,
    upperSizeLimit: new RectSize(BOARD_WIDTH, (BOARD_WIDTH * frame.height) / frame.width),
    flip: card.color === "white",
    hideClock: true,
  });
  const position = positionFromSfen(card.sfen);
  const main = new PortraitLayoutBuilder(config).build(position);
  const { ratio } = main;
  const board = new BoardLayoutBuilder(config, ratio).build(position.board, card.move ? lastMoveFromUsi(position, card.move) : null);
  const handBuilder = new PortraitHandLayoutBuilder(config, ratio);
  const hands = [
    { hand: handBuilder.build(position.blackHand, Color.BLACK), at: main.blackHandStyle as Style },
    { hand: handBuilder.build(position.whiteHand, Color.WHITE), at: main.whiteHandStyle as Style },
  ];
  const paths = [...new Set([board.background.textureImagePath!, ...board.pieces.map(({ imagePath }) => imagePath), ...hands.flatMap(({ hand }) => [hand.textureImagePath!, ...hand.pieces.map(({ imagePath }) => imagePath)])])];
  const images = new Map(await Promise.all(paths.map(async (path) => [path, await loadImage(path)] as const)));

  const canvas = document.createElement("canvas");
  canvas.width = SHARE_SIZE.width;
  canvas.height = SHARE_SIZE.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvasを使えない");
  const { width, height } = SHARE_SIZE;
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  };
  /** 1行の字。入りきらなければ、入る大きさまで縮める。描いた幅を返す。 */
  const line = (text: string, { x, y, size, max, color = CREAM, weight = 900, align = "left", min = 0.6 }: {
    x: number; y: number; size: number; max: number; color?: string; weight?: number; align?: CanvasTextAlign; min?: number;
  }) => {
    if (!text) return 0;
    context.textAlign = align;
    context.textBaseline = "middle";
    const font = (value: number) => { context.font = `${weight} ${value}px ${fontFamily}`; };
    font(size);
    const scale = Math.max(min, Math.min(1, max / context.measureText(text).width));
    font(size * scale);
    let shown = text;
    while (shown.length > 1 && context.measureText(shown).width > max) shown = `${shown.slice(0, -2)}…`;
    context.fillStyle = color;
    context.fillText(shown, x, y);
    return context.measureText(shown).width;
  };
  const image = (path: string, x: number, y: number, style: Style, w = px(style.width), h = px(style.height)) => {
    context.drawImage(images.get(path)!, x + px(style.left), y + px(style.top), w, h);
  };

  // ---- 題
  box(NAVY, 0, 0, width, height);
  box(ORANGE, MARGIN, 44, 12, 112);
  line(card.title, { x: MARGIN + 34, y: 84, size: 66, max: width - MARGIN * 2 - 34 });
  line(card.sub, { x: MARGIN + 34, y: 138, size: 30, max: width - MARGIN * 2 - 34, weight: 700 });

  // ---- 盤と駒台
  const left = Math.round((width - BOARD_WIDTH) / 2);
  const frameHeight = main.frame.size.height;
  box(PANEL, 0, BOARD_TOP - 14, width, frameHeight + 28);
  const boardX = left + px((main.boardStyle as Style).left);
  const boardY = BOARD_TOP + px((main.boardStyle as Style).top);
  image(board.background.textureImagePath!, boardX, boardY, board.background.style as Style);
  for (const { backgroundStyle } of board.squares) {
    const style = backgroundStyle as Style;
    if (!style["background-color"]) continue;
    context.globalAlpha = Number(style.opacity ?? 1);
    box(style["background-color"], boardX + px(style.left), boardY + px(style.top), px(style.width), px(style.height));
    context.globalAlpha = 1;
  }
  // 升の線。盤の部品(BoardGrid.vue)と同じ太さと星。
  const gridX = (index: number) => boardX + (boardParams.leftSquarePadding + boardParams.squareWidth * index) * ratio;
  const gridY = (index: number) => boardY + (boardParams.topSquarePadding + boardParams.squareHeight * index) * ratio;
  context.strokeStyle = board.background.gridColor;
  context.lineWidth = 2 * ratio;
  context.beginPath();
  for (let index = 0; index <= 9; index += 1) {
    context.moveTo(gridX(index), gridY(0));
    context.lineTo(gridX(index), gridY(9));
    context.moveTo(gridX(0), gridY(index));
    context.lineTo(gridX(9), gridY(index));
  }
  context.stroke();
  context.fillStyle = board.background.gridColor;
  for (const x of [3, 6]) {
    for (const y of [3, 6]) {
      context.beginPath();
      context.arc(gridX(x), gridY(y), 6.2 * ratio, 0, Math.PI * 2);
      context.fill();
    }
  }
  for (const piece of board.pieces) image(piece.imagePath, boardX, boardY, piece.style as Style);
  /** 盤の部品が文字に付ける縁取り。画像では、同じ太さの縁の線にする。 */
  const edged = (text: string, x: number, y: number, size: number, color: string, edge: string) => {
    context.font = `900 ${size}px ${fontFamily}`;
    context.textAlign = "left";
    context.textBaseline = "top";
    context.lineJoin = "round";
    context.lineWidth = size * 0.18;
    context.strokeStyle = edge;
    context.strokeText(text, x, y);
    context.fillStyle = color;
    context.fillText(text, x, y);
  };
  for (const label of board.labels) {
    const style = label.style as Style;
    edged(label.character, boardX + px(style.left), boardY + px(style.top), px(style["font-size"]), "#000", "#fff");
  }
  for (const { hand, at } of hands) {
    const x = left + px(at.left);
    const y = BOARD_TOP + px(at.top);
    image(hand.textureImagePath!, x, y, hand.backgroundStyle as Style);
    for (const piece of hand.pieces) image(piece.imagePath, x, y, piece.style as Style);
    for (const number of hand.numbers ?? []) {
      const style = number.style as Style;
      edged(number.character, x + px(style.left), y + px(style.top), px(style["font-size"]), "#fff", "#000");
    }
  }
  // 名札。相手は左上、自分は右下の、駒台の横。
  const plates = sharePlates(card, playerName);
  const slot = portraitViewParams.hand.white.x * ratio;
  const handHeight = portraitViewParams.board.y * ratio;
  line(plates.top, { x: left + slot - 14, y: BOARD_TOP + handHeight / 2, size: 34, max: left + slot - 34, align: "right" });
  line(plates.bottom, { x: left + BOARD_WIDTH - slot + 14, y: BOARD_TOP + frameHeight - handHeight / 2, size: 34, max: left + slot - 34 });

  // ---- その手と一言
  const below = BOARD_TOP + frameHeight + 14;
  const moveWidth = line(card.moveText, { x: MARGIN, y: below + 44, size: 40, max: 460 });
  if (card.tag) {
    const x = MARGIN + moveWidth + (moveWidth ? 24 : 0);
    context.font = `900 28px ${fontFamily}`;
    const tagWidth = Math.min(context.measureText(card.tag).width, width - MARGIN - x - 36);
    box(ORANGE, x, below + 20, tagWidth + 36, 48);
    line(card.tag, { x: x + 18, y: below + 45, size: 28, max: tagWidth, color: NAVY });
  }
  line(card.line, { x: MARGIN, y: below + 98, size: 32, max: width - MARGIN * 2, weight: 700 });
  const brandWidth = line(SHARE_TEXT.brand, { x: MARGIN, y: height - 36, size: 28, max: 300, color: ORANGE });
  line(SHARE_TEXT.url, { x: MARGIN + brandWidth + 18, y: height - 36, size: 24, max: 500, weight: 700 });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("画像に書き出せない"))), "image/png");
  });
}

/**
 * 人に見せる画像(docs/design/highlight-card-design.mdの8章)を作り、共有・保存する。画像は端末の中だけで作り、どこにも送らない。
 * 共有は押した瞬間に始めないと断られるので、画像を作り終えてから押せるようにする(8-3)。
 */
export function useShareCard(input: { card: () => ShareCard; assetBaseUrl: () => string; playerName: () => string; fontFamily: () => string }) {
  /** 自分の名前を入れるか。毎回、入れない形から始める。 */
  const withName = ref(false);
  const state = ref<"making" | "ready" | "failed">("making");
  const file = shallowRef<File | null>(null);
  const url = ref("");
  const note = ref("");
  let turn = 0;

  function release() {
    if (url.value) URL.revokeObjectURL(url.value);
    url.value = "";
    file.value = null;
  }
  async function make() {
    turn += 1;
    const current = turn;
    state.value = "making";
    note.value = "";
    file.value = null;
    try {
      const blob = await drawShareCard(input.card(), {
        assetBaseUrl: input.assetBaseUrl(), playerName: withName.value ? input.playerName() : "", fontFamily: input.fontFamily(),
      });
      if (current !== turn) return;
      release();
      file.value = new File([blob], shareFileName(input.card()), { type: "image/png" });
      url.value = URL.createObjectURL(blob);
      state.value = "ready";
    } catch (error) {
      if (current !== turn) return;
      console.warn("[shogi-match] 画像を作れなかった", error);
      release();
      state.value = "failed";
    }
  }
  watch(withName, () => { void make(); });
  onBeforeUnmount(() => {
    turn += 1;
    release();
  });

  const canShare = computed(() => {
    try {
      return Boolean(file.value && typeof navigator.share === "function" && navigator.canShare?.({ files: [file.value] }));
    } catch {
      return false;
    }
  });
  async function share() {
    if (!file.value) return;
    note.value = "";
    try {
      await navigator.share({ files: [file.value] });
    } catch (error) {
      // 閉じただけなら、失敗と言わない。
      if ((error as DOMException)?.name !== "AbortError") note.value = SHARE_TEXT.shareFailed;
    }
  }
  function save() {
    if (!file.value) return;
    const link = document.createElement("a");
    link.href = url.value;
    link.download = file.value.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    note.value = SHARE_TEXT.saved;
  }
  return { withName, state, url, note, canShare, make, share, save };
}
