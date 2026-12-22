// 自分の駒の往復(手損)の判定。将棋AI(論理)の手の選び方と、悪く見える手の物差し(ugly-move.mjs)で使う(docs/design/magic-move-design.mdの3章・6章の1)。

/** 往復を見る自分の手の数(docs/design/magic-move-design.mdの6章の1)。 */
export const SHUFFLE_OWN_MOVES = 4;

/**
 * 同じ駒が、直近の自分の手で元にいた升へ戻る手か(手損の往復。docs/design/magic-move-design.mdの6章の1)。
 * historyは初めからの手(USI。最後は相手の手)。自分の手はうしろから2つ目・4つ目…。駒を打つ手と成る手は往復にしない。
 * @param {readonly string[] | null | undefined} history
 * @param {string} usi
 */
export function isOwnShuffle(history, usi) {
  if (!history?.length || !/^[1-9][a-i][1-9][a-i]$/.test(usi)) return false;
  const from = usi.slice(0, 2);
  const to = usi.slice(2, 4);
  let square = from;
  for (let k = 0, i = history.length - 2; k < SHUFFLE_OWN_MOVES && i >= 0; k += 1, i -= 2) {
    const own = history[i];
    if (own.slice(2, 4) !== square) continue;
    if (own[1] === '*') return false;
    const before = own.slice(0, 2);
    if (before === to) return true;
    square = before;
  }
  return false;
}
