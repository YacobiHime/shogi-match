/**
 * 人間の指し手の予測。「この棋力の人は、この局面でどの手をどれくらい指すか」を返す(docs/design/cpu-human-model-design.mdの17章)。
 *
 * 学習済みの重みは shogi-human-policy v0.1.1(MIT。NOTICE.md)。推論の核は scripts/human-policy/policy.c を
 * WASMにした vendor/human-policy.wasm、重みは vendor/human-policy.bin。ここは画面にもWorkerにも依存しない。
 */
import { playLight, stateFromSfen } from "./logic-position.mjs";

/** 学習のときの駒の並び。手番側は1〜14、相手は15〜28。 */
const PIECE_IDS = Object.freeze({
  P: 1, L: 2, N: 3, S: 4, B: 5, R: 6, G: 7, K: 8, "+P": 9, "+L": 10, "+N": 11, "+S": 12, "+B": 13, "+R": 14,
});
const HAND_ORDER = Object.freeze(["P", "L", "N", "S", "B", "R", "G"]);
/** 入力に使う局面の数(今の局面と、その前の7手)。 */
export const HISTORY_POSITIONS = 8;
/** 渡せる棋力(将棋倶楽部24のレーティング)の範囲。学習の資料があるのは0〜2900で、それより下は同じ向きに伸ばした値。 */
export const HUMAN_RATING_RANGE = Object.freeze({ min: -3000, max: 2900 });
const STANDARD_SFEN = "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1";

/** USIの升("7g")を、手番側から見た番号(筋ごとに上から。0〜80)にする。 */
function squareIndex(square, color) {
  const index = (square.charCodeAt(0) - 49) * 9 + square.charCodeAt(1) - 97;
  return color === "black" ? index : 80 - index;
}

/** 同じ局面が何度目かを数えるための鍵。 */
function positionKey(state) {
  const cells = [...state.board].map(([square, piece]) => `${square}${piece.color[0]}${piece.kind}`).sort().join("");
  const hands = ["black", "white"].map((color) => HAND_ORDER.map((kind) => state.hands[color][kind] ?? 0).join(",")).join("/");
  return `${cells}|${hands}|${state.turn}`;
}

/**
 * 対局の頭からの手順を、入力の表にする。
 * @param {{ initialSfen?: string, moves?: string[], rating: number, opponentRating?: number }} input
 * @returns {{ frames: Uint8Array, hands: Uint8Array, cond: Float32Array, turn: "black"|"white" } | null} 手順が追えないときはnull
 */
export function encodeHumanInput({ initialSfen = STANDARD_SFEN, moves = [], rating, opponentRating = rating }) {
  let state = stateFromSfen(initialSfen);
  const first = Number(initialSfen.replace(/^sfen\s+/, "").trim().split(/\s+/)[3]) || 1;
  const seen = new Map();
  const history = [];
  for (let i = 0; i <= moves.length; i += 1) {
    const key = positionKey(state);
    const times = seen.get(key) ?? 0;
    seen.set(key, times + 1);
    if (i >= moves.length + 1 - HISTORY_POSITIONS) history.unshift({ state, repeat: Math.min(times, 3) / 3 });
    if (i < moves.length) {
      const next = playLight(state, moves[i]);
      if (!next) return null;
      state = next;
    }
  }
  const turn = state.turn;
  const frames = new Uint8Array(HISTORY_POSITIONS * 81);
  const hands = new Uint8Array(HISTORY_POSITIONS * 14);
  const cond = new Float32Array(16);
  history.forEach((entry, h) => {
    for (const [square, piece] of entry.state.board) {
      frames[h * 81 + squareIndex(square, turn)] = PIECE_IDS[piece.kind] + (piece.color === turn ? 0 : 14);
    }
    HAND_ORDER.forEach((kind, k) => {
      hands[h * 14 + k] = Math.min(18, entry.state.hands[turn][kind] ?? 0);
      hands[h * 14 + 7 + k] = Math.min(18, entry.state.hands[turn === "black" ? "white" : "black"][kind] ?? 0);
    });
    cond[h] = entry.repeat;
  });
  const clamp = (value) => Math.min(HUMAN_RATING_RANGE.max, Math.max(HUMAN_RATING_RANGE.min, value));
  cond[8] = first + moves.length;
  cond[9] = clamp(rating);
  cond[10] = clamp(opponentRating);
  cond[11] = 1;
  return { frames, hands, cond, turn };
}

/** 手を、推論の核が読む[元の升か持ち駒, 行き先, 成るか]にする。 */
export function moveIndices(usi, turn) {
  const drop = usi[1] === "*";
  return [
    drop ? 81 + HAND_ORDER.indexOf(usi[0]) : squareIndex(usi.slice(0, 2), turn),
    squareIndex(usi.slice(2, 4), turn),
    usi.endsWith("+") ? 1 : 0,
  ];
}

function logSoftmax(logits) {
  const top = Math.max(...logits);
  const total = Math.log(logits.reduce((sum, z) => sum + Math.exp(z - top), 0)) + top;
  return logits.map((z) => z - total);
}

/**
 * 推論の核と重みから、予測する関数を作る。
 * @param {{ wasm: BufferSource, weights: ArrayBuffer }} sources
 * @returns {Promise<(input: { initialSfen?: string, moves?: string[], rating: number, opponentRating?: number, legalMoves: string[] }) => { usi: string, probability: number }[] | null>}
 */
export async function createHumanPolicy({ wasm, weights }) {
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const core = /** @type {any} */ (instance.exports);
  const at = core.alloc(weights.byteLength);
  if (!at) throw new Error("人間の指し手の予測: メモリが足りません");
  new Uint8Array(core.memory.buffer, at, weights.byteLength).set(new Uint8Array(weights));
  const used = core.init(at);
  if (used !== weights.byteLength) throw new Error(`人間の指し手の予測: 重みの長さが合いません(${used}/${weights.byteLength})`);
  /** 1つの棋力での、合法手ごとの点(対数の確率)。 */
  const logitsFor = (input, legalMoves) => {
    const encoded = encodeHumanInput(input);
    if (!encoded) return null;
    const { buffer } = core.memory;
    new Uint8Array(buffer, core.framesPtr(), encoded.frames.length).set(encoded.frames);
    new Uint8Array(buffer, core.handsPtr(), encoded.hands.length).set(encoded.hands);
    new Float32Array(buffer, core.condPtr(), encoded.cond.length).set(encoded.cond);
    core.forward();
    const logits = legalMoves.map((usi) => core.logit(...moveIndices(usi, encoded.turn)));
    return logits.every(Number.isFinite) ? logSoftmax(logits) : null;
  };
  return function predict({ legalMoves, ...input }) {
    if (!legalMoves?.length) return null;
    const logs = logitsFor(input, legalMoves);
    if (!logs) return null;
    return legalMoves.map((usi, i) => ({ usi, probability: Math.exp(logs[i]) })).sort((a, b) => b.probability - a.probability);
  };
}
