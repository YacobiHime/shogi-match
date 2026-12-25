import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from "vue";

export type BoardLayout = "standard" | "compact" | "portrait" | "slim";
export type UiLayout = "wide" | "side" | "stack";

type ResponsiveLayoutOptions = {
  analysisVisible: Ref<boolean>;
};

// 盤描画の外枠寸法（src/renderer/view/primitive/board/params.ts）。どれも9x9の盤は878x960。
// compactは、自分の名札と手番を盤の下の行に置くため、盤の上下に1行ずつある。
// slimは、名札と時計を駒台の列に入れて、盤の上下に行を置かない(スマホ縦だけ。stable-board-layout-design.mdの13章)。
const BOARD_FRAMES = {
  standard: { width: 1471, height: 959 },
  compact: { width: 1088, height: 1071 },
  portrait: { width: 878, height: 1128 },
  slim: { width: 1258, height: 966 },
} as const;
type BoardFrameName = keyof typeof BOARD_FRAMES;

// 縦積みで盤以外に要る高さと、横並びの情報欄に要る幅の見積もり。
const STACK_RESERVED_EM = 17;
const STACK_ANALYSIS_RESERVED_EM = 26;
const SIDE_COLUMN_MIN_EM = 17;
const WIDE_COLUMNS_MIN_EM = 33;
const PHONE_ASPECT_RATIO = 1.5;
// 駒台を上下に置く枠(portrait)を選ぶのは、盤がほかの枠とほぼ同じか大きいときだけ。アドレスバーで背の低いスマホ縦は
// 高さが足りず横が余るので、駒台を左右に置くcompactのほうが盤も持ち駒も大きい(stable-board-layout-design.mdの12章)。
const PHONE_PORTRAIT_TOLERANCE = 0.97;
// 縦長の画面(高さ÷幅がこれ以上)は、盤の右に欄を並べず、いつも縦積みにする。iPadの縦画面のChromeで、
// 解析を開くと縦積みの盤の見積もりがわずかに小さくなり、横並びに切り替わって欄が詰まったため(stable-board-layout-design.mdの11章)。
export const PORTRAIT_STACK_RATIO = 1.15;
// タブレットの縦積み(幅600px以上)では、解析のグラフを盤の下に大きく出す分、盤以外の高さを多めに見積もる。
const STACK_ANALYSIS_WIDE_EXTRA_EM = 5;
const STACK_WIDE_MIN_PX = 600;
// slimの枠は名札が狭く、長い名前が切れる。盤がほかの枠よりこれ以上大きくなるときだけ使う(13章)。
const SLIM_MIN_GAIN = 1.04;
// 駒台の広い枠(standard)と比べるときは、盤がほぼ同じなら持ち駒の大きいslimを選ぶ。
const SLIM_OVER_STANDARD = 0.97;

export function fitBoardFrame(
  names: BoardFrameName[],
  width: number,
  height: number,
  preferred: { name: BoardFrameName; tolerance: number } = { name: "compact", tolerance: 0.9 },
) {
  const fits = names.map((name) => {
    const frame = BOARD_FRAMES[name];
    const scale = Math.max(0, Math.min(width / frame.width, height / frame.height));
    return { name, scale, width: frame.width * scale, height: frame.height * scale };
  });
  const best = fits.reduce((a, b) => (b.scale > a.scale ? b : a));
  const favored = fits.find(({ name }) => name === preferred.name);
  return favored && favored.scale >= best.scale * preferred.tolerance ? favored : best;
}

/**
 * 縦積みの盤の枠を選ぶ。根の大きさ(rootWidth・rootHeight)で候補と優先を決め、width・heightに収める。
 * スマホの縦長の画面だけ、slimの枠も候補に入れる。
 */
export function fitStackFrame(rootWidth: number, rootHeight: number, width: number, height: number) {
  const usual = fitBoardFrame(["portrait", "compact", "standard"], width, height, stackPreferredFrame(rootWidth, rootHeight));
  if (rootWidth >= STACK_WIDE_MIN_PX || rootHeight / rootWidth < PORTRAIT_STACK_RATIO) return usual;
  const slim = fitBoardFrame(["slim"], width, height);
  return slim.scale >= usual.scale * (usual.name === "standard" ? SLIM_OVER_STANDARD : SLIM_MIN_GAIN) ? slim : usual;
}

/** 縦積みで優先する駒台配置。スマホの縦長画面では上下、それ以外はcompact。 */
export function stackPreferredFrame(width: number, height: number) {
  return height / width >= PHONE_ASPECT_RATIO
    ? { name: "portrait" as const, tolerance: PHONE_PORTRAIT_TOLERANCE }
    : { name: "compact" as const, tolerance: 0.9 };
}

/**
 * 画面の大きさから、横並び(side・wide)と縦積み(stack)のどちらにするかと、それぞれの盤の大きさを決める。
 * @param {number} width
 * @param {number} height
 * @param {boolean} analysis 解析の欄を出しているか
 */
export function layoutPlan(width: number, height: number, analysis: boolean) {
  const sideFont = clampNumber(Math.min(height / 50, width / 70), 13, 20);
  const sidePad = sideFont * 0.6;
  const sideBoard = fitBoardFrame(
    ["compact", "standard"],
    width - sideFont * SIDE_COLUMN_MIN_EM - sidePad * 3,
    height - sidePad * 2,
  );
  const stackFont = clampNumber(Math.min(width / 26, height / 46), 13, 18);
  const stackPad = stackFont * 0.45;
  const reserved = analysis
    ? STACK_ANALYSIS_RESERVED_EM + (width >= STACK_WIDE_MIN_PX ? STACK_ANALYSIS_WIDE_EXTRA_EM : 0)
    : STACK_RESERVED_EM;
  const stackBoard = fitStackFrame(width, height, width - stackPad * 2, height - stackPad * 2 - stackFont * reserved);
  const portrait = height / width >= PORTRAIT_STACK_RATIO;
  const side = !portrait && sideBoard.scale > stackBoard.scale;
  return { side, sideFont, sidePad, sideBoard, stackFont, stackPad, stackBoard };
}

export function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function useResponsiveLayout({ analysisVisible }: ResponsiveLayoutOptions) {
  const boardLayout = ref<BoardLayout>("standard");
  const boardShell = ref<HTMLElement | null>(null);
  const gameRoot = ref<HTMLElement | null>(null);
  const uiLayout = ref<UiLayout>("stack");
  const uiFontPx = ref(15);
  const uiBoardSize = ref({ width: 0, height: 0 });
  // 縦積みで、盤を画面の幅いっぱいにしたときの高さ。盤の段はここまでしか伸びず、残りはやこび姫の欄へ回す
  // (docs/design/stable-board-layout-design.md)。画面の大きさだけで決まり、台詞や札の出入りでは変わらない。
  const uiStackBoardMax = ref(0);
  const uiShort = ref(false);
  const uiNarrow = ref(false);
  const menuCollapsed = computed(() => uiLayout.value !== "wide");
  const uiLayoutStyle = computed(() => ({
    "--ui-font": `${uiFontPx.value}px`,
    "--board-w": `${Math.floor(uiBoardSize.value.width)}px`,
    "--board-h": `${Math.floor(uiBoardSize.value.height)}px`,
    ...(uiStackBoardMax.value ? { "--stack-board-max": `${Math.floor(uiStackBoardMax.value)}px` } : {}),
  }));
  let boardResizeObserver: ResizeObserver | undefined;

  function updateStackBoardFrame() {
    const shell = boardShell.value;
    if (uiLayout.value !== "stack" || !shell) return;
    const { clientWidth, clientHeight } = shell;
    const root = gameRoot.value;
    if (!clientWidth || !clientHeight || !root) return;
    boardLayout.value = fitStackFrame(root.clientWidth, root.clientHeight, clientWidth, clientHeight).name;
  }

  function updateUiLayout() {
    const root = gameRoot.value;
    if (!root) return;
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!width || !height) return;

    const { side, sideFont, sidePad, sideBoard, stackFont, stackPad, stackBoard } = layoutPlan(width, height, analysisVisible.value);

    if (side) {
      const sideSpace = width - sideBoard.width - sidePad * 3;
      uiLayout.value = sideSpace >= sideFont * WIDE_COLUMNS_MIN_EM ? "wide" : "side";
      uiFontPx.value = Math.round(sideFont * 10) / 10;
      uiBoardSize.value = { width: sideBoard.width, height: sideBoard.height };
      boardLayout.value = sideBoard.name;
      uiShort.value = height < 560;
      uiNarrow.value = false;
    } else {
      uiLayout.value = "stack";
      uiFontPx.value = Math.round(stackFont * 10) / 10;
      uiBoardSize.value = { width: stackBoard.width, height: stackBoard.height };
      const preferred = BOARD_FRAMES[stackPreferredFrame(width, height).name];
      uiStackBoardMax.value = ((width - stackPad * 2) * preferred.height) / preferred.width;
      uiShort.value = height < 700;
      uiNarrow.value = width < 600;
      updateStackBoardFrame();
    }
  }

  // 大きさが変わったら、1コマに1回だけ計算し直す(回している途中の何度もの変化で、盤が行ったり来たりしないように)。
  // 配置は根の大きさから毎回はじめから決め、前の配置の値を使わない(docs/design/stable-board-layout-design.mdの8-1)。
  let frame = 0;
  let rootChanged = false;
  function schedule(root: boolean) {
    rootChanged ||= root;
    if (frame) return;
    const run = () => {
      frame = 0;
      const wasRoot = rootChanged;
      rootChanged = false;
      if (wasRoot) updateUiLayout();
      else updateStackBoardFrame();
    };
    frame = typeof requestAnimationFrame === "function" ? requestAnimationFrame(run) : (setTimeout(run, 16) as unknown as number);
  }

  watch(analysisVisible, () => nextTick(updateUiLayout));

  onMounted(() => {
    updateUiLayout();
    boardResizeObserver = new ResizeObserver((entries) => schedule(entries.some(({ target }) => target === gameRoot.value)));
    if (gameRoot.value) boardResizeObserver.observe(gameRoot.value);
    // 盤の段はホームのあとに出る(対局を始めたとき・解析の欄の出入り)。出るたびに見張りを付け直す。
    watch(boardShell, (shell, previous) => {
      if (previous) boardResizeObserver?.unobserve(previous);
      if (shell) {
        boardResizeObserver?.observe(shell);
        schedule(true);
      }
    }, { immediate: true });
  });

  onBeforeUnmount(() => {
    boardResizeObserver?.disconnect();
    if (frame && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
  });

  return {
    boardLayout,
    boardShell,
    gameRoot,
    menuCollapsed,
    uiBoardSize,
    uiFontPx,
    uiStackBoardMax,
    uiLayout,
    uiLayoutStyle,
    uiNarrow,
    uiShort,
    updateStackBoardFrame,
    updateUiLayout,
  };
}
