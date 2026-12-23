import { computed, ref, shallowRef } from "vue";
import {
  coverHighlight, coverView, HIGHLIGHT_LIMIT, HIGHLIGHT_PIN_LIMIT, HIGHLIGHT_WARN_LEFT, highlightViews, openHighlights, pinHighlight, removeHighlight,
  saveHighlights,
} from "../core/progress/highlight-cards.mjs";

/**
 * やこびノートの「名場面」(docs/design/highlight-card-design.mdの4章)。札の一覧・開いている札・表紙と留める操作。
 * 開いたときに端末の保存から読み、変えるたびに保存する。
 */
export function useNoteHighlights(storage: () => Storage | null) {
  const state = shallowRef(openHighlights(storage()));
  const openId = ref("");
  /** ページを開く前に見ていなかった札(開いているあいだはNEWのまま)。 */
  const freshIds = ref(new Set(highlightViews(state.value).filter(({ fresh }) => fresh).map(({ id }) => id)));
  const seen = ref(false);

  function save(next: ReturnType<typeof openHighlights>) {
    state.value = next;
    saveHighlights(storage(), next);
  }
  const views = computed(() => highlightViews(state.value).map((view) => ({ ...view, fresh: freshIds.value.has(view.id) })));
  const cover = computed(() => coverView(state.value));
  const opened = computed(() => views.value.find(({ id }) => id === openId.value) ?? null);
  const almostFull = computed(() => HIGHLIGHT_LIMIT - state.value.cards.length < HIGHLIGHT_WARN_LEFT);
  const pinFull = computed(() => state.value.cards.filter(({ pinned }) => pinned).length >= HIGHLIGHT_PIN_LIMIT);
  /** 切り替えのボタンの点。ページを開いたら消す。 */
  const hasFresh = computed(() => !seen.value && freshIds.value.size > 0);

  /** ページを見た(次に開いたときは、NEWを付けない)。 */
  function markSeen() {
    if (seen.value) return;
    seen.value = true;
    if (freshIds.value.size) save({ ...state.value, seenAt: Math.max(...state.value.cards.map(({ at }) => at)) });
  }
  function open(id: string) {
    openId.value = id;
  }
  /** 開いている札を閉じる。閉じたら真。 */
  function close() {
    if (!openId.value) return false;
    openId.value = "";
    return true;
  }
  const setCover = (id: string) => save(coverHighlight(state.value, id));
  const setPinned = (id: string, on: boolean) => save(pinHighlight(state.value, id, on));
  function remove(id: string) {
    openId.value = "";
    save(removeHighlight(state.value, id));
  }
  return { views, cover, opened, almostFull, pinFull, hasFresh, markSeen, open, close, setCover, setPinned, remove };
}
