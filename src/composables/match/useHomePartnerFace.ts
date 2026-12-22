import { computed, onBeforeUnmount, ref, watch } from "vue";
import { HOME_FACE_MS, homeFacesOf } from "../../core/home/home-partner.mjs";
import { homeFaceShift } from "../../core/home/portrait-height.mjs";

/** 表情の絵。版は、ノベルの場面と同じ(同じ絵を2回読まない)。 */
const FACE_FILES: { [partner: string]: { [face: string]: string } } = {
  hanane: { neutral: "hanane.webp?v=1", gentle: "hanane-gentle.webp?v=1", worried: "hanane-worried.webp?v=1" },
  momoka: { worried: "sakurano-momoka-worried.webp?v=3", wry: "sakurano-momoka-wry.webp?v=3" },
};

/**
 * ホームの大きな相棒の表情(docs/design/home-roadmap-design.mdの9-22の5)。
 * 押して話したら話題に合う絵に替え、次に押すかHOME_FACE_MSたつと、いつもの絵に戻す。
 */
export function useHomePartnerFace(options: {
  assetBaseUrl: () => string;
  partner: () => string;
  /** 大きな相棒が立っているか(表情の絵を先に読む合図)。 */
  shown: () => boolean;
  /** ホームを開いたときの一言の表情。まだ押していないあいだだけ使う。 */
  greeting: () => string;
}) {
  /** 押して替わった表情。nullはまだ押していない(開いたときの一言のまま)。 */
  const talked = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  function show(face: string) {
    clearTimeout(timer);
    talked.value = face;
    if (face) timer = setTimeout(() => { talked.value = ""; }, HOME_FACE_MS);
  }
  /** 開き直したとき・相棒を替えたとき。 */
  function reset() {
    clearTimeout(timer);
    talked.value = null;
  }
  const url = (partner: string, face: string) => {
    const file = FACE_FILES[partner]?.[face];
    return file ? `${options.assetBaseUrl()}/characters/${file}` : "";
  };
  /** 替える絵と、いつもの絵と体を重ねる位置。いつもの顔ならnull。 */
  const art = computed(() => {
    const partner = options.partner();
    const face = talked.value ?? options.greeting();
    const src = url(partner, face);
    if (!src) return null;
    const shift = homeFaceShift(partner, face);
    return {
      src,
      style: shift ? { height: `${(shift.height * 100).toFixed(3)}%`, translate: `${(shift.x * 100).toFixed(3)}% ${(shift.y * 100).toFixed(3)}%` } : undefined,
    };
  });

  // 表情の絵は、相棒が立ってから空いた時間に読んでおく(押してから替わるのが遅れないように)。
  const kept = new Map<string, HTMLImageElement>();
  let idle: ReturnType<typeof setTimeout> | undefined;
  watch(() => (options.shown() ? options.partner() : ""), (partner) => {
    clearTimeout(idle);
    if (!partner || typeof Image === "undefined") return;
    idle = setTimeout(() => {
      for (const face of homeFacesOf(partner)) {
        const src = url(partner, face);
        if (!src || kept.has(src)) continue;
        const image = new Image();
        image.src = src;
        kept.set(src, image);
      }
    }, 1500);
  }, { immediate: true });
  onBeforeUnmount(() => {
    clearTimeout(timer);
    clearTimeout(idle);
  });
  return { art, show, reset };
}
