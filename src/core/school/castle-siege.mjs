/**
 * 囲いで凌ぐ(docs/design/nyumon-mode-design.mdの23章)。自分は囲いの駒だけ、相手は玉がなく持ち駒ばかり。
 * 強い相手の攻めを、詰まされずに何手凌げるかを数える。画面に依存しない。局面はSFENの文字で受け渡す。
 *
 * - 囲いの駒は、定跡補助の囲いの完成形(openingFormation。作戦カードの小さな盤と同じ形)から、玉のまわりの駒だけを残す。
 * - 攻め手の選び方と、指す・詰みを見る処理はcastle-siege-ai.mjs(教室のカリキュラムから読まないよう分けた)。
 */

import { openingFormation } from "../opening/opening-formation.mjs";

/** 攻める側の駒(持ち駒)。どの囲いでも同じにして、囲いの強さを比べられるようにする。 */
export const SIEGE_ATTACKER_HAND = "rbgsnl4p";

/**
 * 練習する囲い。goalsは★1〜3の目標(凌いだ攻めの手数)。★3の目標まで凌いだら「凌ぎきった」で終わる。
 * 目標の数は、攻め手と同じ形の点で読む受け手で測った手数から決めた(23-4。scripts/calibrate/castle-siege-report.mjs)。
 */
export const SIEGE_CASTLES = Object.freeze([
  { id: "funagakoi", castleId: "funagakoi", label: "舟囲い", icon: "舟", goals: [5, 10, 15] },
  { id: "mino", castleId: "mino", label: "美濃囲い", icon: "美", goals: [6, 12, 18] },
  { id: "yagura", castleId: "yagura", label: "矢倉", icon: "矢", goals: [5, 10, 15] },
  { id: "silver-crown", castleId: "silver-crown", label: "銀冠", icon: "冠", goals: [4, 8, 12] },
  { id: "anaguma", castleId: "ibisha-anaguma", label: "穴熊", icon: "穴", goals: [7, 14, 20] },
  { id: "big4", castleId: "big4", label: "ビッグ4", icon: "4", goals: [10, 20, 30] },
].map((entry) => Object.freeze({ ...entry, goals: Object.freeze(entry.goals) })));

export function siegeCastle(id) {
  return SIEGE_CASTLES.find((entry) => entry.id === id) ?? null;
}

const KIND_LETTER = Object.freeze({ K: "K", R: "R", B: "B", G: "G", S: "S", N: "N", L: "L", P: "P" });

/**
 * 囲いの駒(先手)。玉と、玉から3升以内の金銀、玉の側の4筋(玉の筋±3)の自陣の桂・香・歩。飛車・角は入れない。
 * @param {string} castleId 空なら居玉(初めの形)
 * @returns {{ square: string, kind: string }[]}
 */
export function siegePieces(castleId) {
  const { pieces } = openingFormation("", castleId);
  const king = pieces.find((piece) => piece.kind === "K");
  if (!king) return [];
  const kf = Number(king.square[0]);
  const kr = king.square.charCodeAt(1) - 97;
  return pieces.filter((piece) => {
    if (piece.promoted || !KIND_LETTER[piece.kind]) return false;
    const f = Number(piece.square[0]);
    const r = piece.square.charCodeAt(1) - 97;
    const near = Math.max(Math.abs(f - kf), Math.abs(r - kr));
    if (piece.kind === "K") return true;
    if (piece.kind === "G" || piece.kind === "S") return near <= 3;
    if (piece.kind === "N" || piece.kind === "L" || piece.kind === "P") return Math.abs(f - kf) <= 3 && r >= 5;
    return false;
  }).map(({ square, kind }) => ({ square, kind }));
}

/** はじめの局面(後手の手番。攻める側から指す)。 */
export function siegeStartSfen(castleId, hand = SIEGE_ATTACKER_HAND) {
  const grid = Array.from({ length: 9 }, () => Array(9).fill(""));
  for (const { square, kind } of siegePieces(castleId)) {
    const file = Number(square[0]);
    const rank = square.charCodeAt(1) - 97;
    grid[rank][9 - file] = kind;
  }
  const rows = grid.map((row) => {
    let text = "";
    let empty = 0;
    for (const cell of row) {
      if (!cell) { empty += 1; continue; }
      if (empty) { text += empty; empty = 0; }
      text += cell;
    }
    return text + (empty ? empty : "");
  });
  return `${rows.join("/")} w ${hand || "-"} 1`;
}

/**
 * 凌いだ手数から★の数(0〜3)。goalsは★1〜3の目標。
 * @param {number} held 凌いだ攻めの手数(詰まされずに応じた攻めの手の数)
 * @param {readonly number[]} goals
 */
export function siegeStars(held, goals) {
  return goals.reduce((stars, goal) => (held >= goal ? stars + 1 : stars), 0);
}

/** 次に目指す目標(まだ届いていないいちばん近い目標)。全部届いていればnull。 */
export function nextSiegeGoal(held, goals) {
  const goal = goals.find((value) => held < value);
  return goal === undefined ? null : goal;
}
