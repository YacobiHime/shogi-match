/**
 * 自作の定跡(docs/design/custom-opening-design.mdの3〜5章・10章)。画面に依存しない。
 *
 * - 作る盤: 平手から自分(先手)の駒だけを動かす。相手の駒は動かさず、相手の陣地(1〜3段目)へ入る手・取る手・成る手・打つ手は指せない。
 * - 定義: 公式の定跡と同じ形(先手向けの自分の手`blackMoves`・完成形`completionVariants`・分類`classification`)。後手では今と同じく反転する。
 * - 保存: `my-openings:v1`(30まで)。opening-guide.mjsの一覧へ`setCustomOpeningDefinitions`で入れ、作戦カードへ`setCustomOpeningPlans`で入れる。
 * - 確かめ: 監査(opening-audit.mjs)と同じ処理で、手順と完成形が合うか、居飛車・振り飛車の相手に最後まで案内できるか。
 */

import { Position } from "tsshogi";
import {
  OPENING_STRATEGIES,
  OPENING_CASTLES,
  composeOpeningPlan,
  openingPlanCompatibility,
  setCustomOpeningDefinitions,
  trackPlanPieces,
  playPlanSteps,
} from "./opening-guide.mjs";
import { forgetOpeningFormations } from "./opening-formation.mjs";
import { setCustomOpeningPlans } from "./opening-catalog.mjs";
import { AUDIT_OPPONENTS, blockedPlanSteps, completionMismatches, simulateOpeningGuide } from "./opening-audit.mjs";
import { COMMUNITY_OPENINGS } from "../../data/community-openings.mjs";

export const MY_OPENINGS_KEY = "yacobihime:shogi-match:my-openings:v1";
/** 持てる数(作戦カードの一覧を長くしすぎない。G:5-3)。 */
export const MY_OPENINGS_LIMIT = 30;
export const MY_OPENING_LABEL_MAX = 12;
export const MY_OPENING_NOTE_MAX = 40;
/** 手の数の上限(Firestoreのルールと同じ)。 */
export const MY_OPENING_MOVES_MAX = 60;
export const MY_OPENING_SQUARES_MAX = 40;
export const MAKER_START_SFEN = "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1";

const USI_MOVE = /^[1-9][a-i][1-9][a-i]$/;
const SQUARE = /^[1-9][a-i]$/;
const KINDS = new Set(["P", "L", "N", "S", "G", "B", "R", "K"]);
const PIECE_NAMES = { P: "歩", L: "香", N: "桂", S: "銀", G: "金", B: "角", R: "飛", K: "玉" };
const FILE_DIGITS = ["", "１", "２", "３", "４", "５", "６", "７", "８", "９"];
const RANK_KANJI = { a: "一", b: "二", c: "三", d: "四", e: "五", f: "六", g: "七", h: "八", i: "九" };

/** 画面の言葉。 */
export const MY_OPENING_TEXT = Object.freeze({
  groupLabel: "自作の定跡",
  groupDescription: "あなたが盤で指して作った定跡",
  communityLabel: "みんなの定跡",
  communityDescription: "遊んでいる人が作って、採用された定跡",
  defaultCatch: "あなたが作った定跡だよ",
  noName: "名無しの棋士",
});

/** マスの名前(「７六」)。 */
export function squareName(square) {
  return `${FILE_DIGITS[Number(square[0])]}${RANK_KANJI[/** @type {keyof typeof RANK_KANJI} */ (square[1])]}`;
}

/**
 * 手の名前(「▲７六歩」)。先手の手だけを扱う。
 * @param {string[]} moves 前の手(駒の種類を知るため)
 * @param {number} index 何手目(0から)
 */
export function makerMoveLabel(moves, index) {
  const tracked = trackPlanPieces(moves.slice(0, index + 1));
  const step = tracked[index];
  const usi = moves[index] ?? "";
  return `▲${squareName(usi.slice(2, 4))}${PIECE_NAMES[/** @type {keyof typeof PIECE_NAMES} */ (step?.kind ?? "")] ?? ""}`;
}

/** 作る盤の局面。相手は動かないので、いつも先手の手番にする。指せない手があればnull。 */
export function makerSfen(moves) {
  const position = Position.newBySFEN(MAKER_START_SFEN);
  if (!position) return null;
  for (const usi of moves) {
    const move = position.createMoveByUSI(usi);
    if (!move || !position.isValidMove(move)) return null;
    position.doMove(move);
    const parts = position.sfen.split(" ");
    parts[1] = "b";
    const next = Position.newBySFEN(parts.join(" "));
    if (!next) return null;
    position.resetBySFEN(next.sfen);
  }
  const parts = position.sfen.split(" ");
  parts[1] = "b";
  parts[3] = "1";
  return parts.join(" ");
}

/**
 * 作る盤で指してよい手か。だめなら理由の一言、よければ空。
 * @param {string[]} moves これまでの手
 * @param {string} usi
 */
export function makerMoveProblem(moves, usi) {
  if (!USI_MOVE.test(usi)) {
    if (usi.includes("*")) return "定跡では駒を打てないよ";
    if (usi.endsWith("+")) return "定跡では駒を成れないよ";
    return "その手は指せないよ";
  }
  if (["a", "b", "c"].includes(usi[3])) return "相手の陣地には入れないよ（相手の駒は動かないからね）";
  if (moves.length >= MY_OPENING_MOVES_MAX) return `手は${MY_OPENING_MOVES_MAX}手までだよ`;
  const sfen = makerSfen(moves);
  if (!sfen) return "その手は指せないよ";
  const position = Position.newBySFEN(sfen);
  const move = position?.createMoveByUSI(usi);
  if (!position || !move || !position.isValidMove(move)) return "その手は指せないよ";
  return "";
}

/** 手順のあとの盤(自分の駒だけ。先手基準)。 */
function finalBoard(moves) {
  return playPlanSteps(moves.map((usi) => ({ usi }))).board;
}

/** 動かした駒の、いまのマス(初めのマスで呼んだ駒ごと)。 */
function movedPieces(moves) {
  const where = new Map();
  for (const { usi, piece } of trackPlanPieces(moves)) {
    if (!piece || !USI_MOVE.test(usi)) continue;
    where.set(piece, usi.slice(2, 4));
  }
  return where;
}

/**
 * 種類の見立て。飛車を動かした・玉を動かさずに攻めの駒だけを動かしたら戦法、それ以外(玉を動かした)は囲い(3-2)。
 * @returns {"strategy" | "castle"}
 */
export function guessMyOpeningKind(moves) {
  const kinds = new Set(trackPlanPieces(moves).map(({ kind }) => kind).filter(Boolean));
  if (kinds.has("R")) return "strategy";
  return kinds.has("K") ? "castle" : "strategy";
}

/**
 * 居飛車か振り飛車か。戦法は飛車の筋(5筋より左へ振ったら振り飛車)、囲いは玉の筋(4筋より右なら振り飛車用、6筋より左なら居飛車用)。
 * @returns {"static" | "ranging" | "both"}
 */
export function guessMyRookStyle(moves, kind = guessMyOpeningKind(moves)) {
  const board = finalBoard(moves);
  const find = (target) => [...board].find(([, piece]) => piece === target)?.[0] ?? "";
  if (kind === "strategy") {
    const rook = find("R");
    return rook && Number(rook[0]) >= 5 ? "ranging" : "static";
  }
  const king = find("K");
  if (!king) return "both";
  const file = Number(king[0]);
  if (file <= 4) return "ranging";
  if (file >= 6) return "static";
  return "both";
}

/**
 * 完成形の候補のマス。動かした駒の最後のマスと、玉のマス(先手基準、[マス, 駒])。
 * @param {string[]} moves
 */
export function completionCandidates(moves) {
  const board = finalBoard(moves);
  const squares = new Set(movedPieces(moves).values());
  const king = [...board].find(([, piece]) => piece === "K")?.[0];
  if (king) squares.add(king);
  return [...squares]
    .filter((square) => board.has(square))
    .sort()
    .map((square) => /** @type {[string, string]} */ ([square, String(board.get(square))]));
}

/** 名前と説明を整える(長さを切る・改行を外す)。 */
export function cleanText(text, max) {
  return Array.from(String(text ?? "").replace(/[\r\n\t]+/g, " ").replace(/[<>]/g, "").trim()).slice(0, max).join("");
}

/** 新しい自作の定跡のid。 */
export function newMyOpeningId(now = Date.now(), random = Math.random) {
  return `my-${now.toString(36)}-${Math.floor(random() * 36 ** 4).toString(36).padStart(4, "0")}`;
}

/**
 * 保存の1件を整える。だめならnull。
 * @param {any} raw
 */
export function normalizeMyOpening(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && /^(my|cm)-[a-z0-9-]{3,40}$/.test(raw.id) ? raw.id : "";
  const kind = raw.kind === "castle" ? "castle" : raw.kind === "strategy" ? "strategy" : "";
  const blackMoves = Array.isArray(raw.blackMoves) ? raw.blackMoves.filter((usi) => typeof usi === "string" && USI_MOVE.test(usi)) : [];
  if (!id || !kind || !blackMoves.length || blackMoves.length > MY_OPENING_MOVES_MAX) return null;
  if (blackMoves.length !== raw.blackMoves.length) return null;
  const label = cleanText(raw.label, MY_OPENING_LABEL_MAX);
  if (!label) return null;
  const squares = Array.isArray(raw.completionSquares) ? raw.completionSquares.filter((entry) => (
    Array.isArray(entry) && SQUARE.test(entry[0]) && KINDS.has(entry[1])
  )).slice(0, MY_OPENING_SQUARES_MAX) : [];
  const rookStyle = ["static", "ranging", "both"].includes(raw.rookStyle) ? raw.rookStyle : "both";
  const base = raw.base && typeof raw.base === "object" && ["strategy", "castle"].includes(raw.base.kind) && typeof raw.base.id === "string"
    ? { kind: raw.base.kind, id: raw.base.id.slice(0, 60), label: cleanText(raw.base.label, 30), from: Math.max(0, Math.floor(Number(raw.base.from) || 0)) }
    : null;
  const branches = Array.isArray(raw.branches) ? raw.branches.map(normalizeBranch).filter((branch) => branch !== null && branch.after <= blackMoves.length).slice(0, BRANCH_MAX) : [];
  return {
    id,
    kind,
    label,
    note: cleanText(raw.note, MY_OPENING_NOTE_MAX),
    blackMoves,
    completionSquares: squares.length ? squares : completionCandidates(blackMoves),
    rookStyle,
    base,
    branches,
    author: cleanText(raw.author, 16),
    createdAt: Number(raw.createdAt) || 0,
    updatedAt: Number(raw.updatedAt) || 0,
    sent: raw.sent && typeof raw.sent === "object" ? { at: Number(raw.sent.at) || 0, hash: String(raw.sent.hash ?? "") } : null,
  };
}

/** 分かれの数の上限(保存とルール)。 */
export const BRANCH_MAX = 8;

/** 分かれの1件を整える(my-opening-branches.mjsのBranch)。 */
export function normalizeBranch(raw) {
  if (!raw || typeof raw !== "object") return null;
  const after = Math.floor(Number(raw.after));
  const reply = typeof raw.reply === "string" && /^([1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/.test(raw.reply) ? raw.reply : "";
  const usi = (list) => (Array.isArray(list) ? list.filter((move) => typeof move === "string" && /^([1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/.test(move)).slice(0, MY_OPENING_MOVES_MAX) : []);
  if (!(after >= 1) || !reply) return null;
  return {
    after,
    reply,
    share: Math.max(0, Math.min(1, Number(raw.share) || 0)),
    moves: usi(raw.moves),
    opponent: usi(raw.opponent),
    edited: Boolean(raw.edited),
  };
}

/** @typedef {NonNullable<ReturnType<typeof normalizeMyOpening>>} MyOpening */

/**
 * 対局中に案内する手順。相手の手が分かれの相手の手と合えば、その分かれの手順に替える(11章)。
 * ownMoves・opponentMovesは自分から見た先手基準(後手のときは反転した手)。後手番のときは相手の初手がある分だけずれる。
 * @param {MyOpening} opening
 * @param {{ ownMoves: string[], opponentMoves: string[], playerFirst?: boolean }} game
 * @returns {{ moves: string[], branch: number }} branchは使った分かれの番号(基本の手順なら-1)
 */
export function myOpeningLine(opening, { ownMoves, opponentMoves, playerFirst = true }) {
  const branches = opening.branches ?? [];
  for (let index = 0; index < branches.length; index += 1) {
    const branch = branches[index];
    if (ownMoves.length < branch.after) continue;
    const reply = opponentMoves[branch.after - 1 + (playerFirst ? 0 : 1)];
    if (reply !== branch.reply) continue;
    const prefix = opening.blackMoves.slice(0, branch.after);
    const played = new Set(ownMoves.slice(0, branch.after));
    if (!prefix.every((usi) => played.has(usi))) continue;
    return { moves: [...prefix, ...branch.moves], branch: index };
  }
  return { moves: [...opening.blackMoves], branch: -1 };
}

/** 保存を読む(壊れた1件は外す)。 */
export function loadMyOpenings(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(MY_OPENINGS_KEY) ?? "null");
    const list = Array.isArray(raw?.openings) ? raw.openings : [];
    return list.map(normalizeMyOpening).filter((entry) => entry !== null && entry.id.startsWith("my-")).slice(0, MY_OPENINGS_LIMIT);
  } catch {
    return [];
  }
}

/** 保存する。 */
export function saveMyOpenings(storage, openings) {
  try {
    storage?.setItem(MY_OPENINGS_KEY, JSON.stringify({ openings: openings.slice(0, MY_OPENINGS_LIMIT) }));
  } catch {
    // 保存できなくても、この開いているあいだは使える。
  }
}

/** 1件を入れる(同じidは置き換え、新しいものは先頭)。上限を超えたら入れない。 */
export function putMyOpening(openings, opening) {
  const index = openings.findIndex(({ id }) => id === opening.id);
  if (index >= 0) return openings.map((entry, at) => (at === index ? opening : entry));
  if (openings.length >= MY_OPENINGS_LIMIT) return openings;
  return [opening, ...openings];
}

export function dropMyOpening(openings, id) {
  return openings.filter((entry) => entry.id !== id);
}

/** 定跡の定義(opening-guide.mjsの形)。 */
export function buildMyOpeningDefinition(opening, line = null) {
  const classification = { rookStyle: opening.rookStyle };
  if (line && line.length && line.join(" ") !== opening.blackMoves.join(" ")) {
    // 分かれの手順は、その手順の最後の形を完成形にする(駒を取る手があっても、自分の駒の行き先で決める)。
    return {
      id: opening.id, label: opening.label, family: "special", menuGroup: "shared-other", detectionNames: [], strictOrder: true,
      guideSelectable: true, blackMoves: [...line], completionSquares: completionCandidates(line), classification, branchLine: true,
    };
  }
  return {
    id: opening.id,
    label: opening.label,
    family: "special",
    menuGroup: "shared-other",
    detectionNames: [],
    strictOrder: true,
    guideSelectable: true,
    blackMoves: [...opening.blackMoves],
    completionSquares: opening.completionSquares.map(([square, kind]) => [square, kind]),
    classification,
  };
}

/** 居飛車・振り飛車ごとの、組ませる囲いの候補(自作の戦法のカード)。合わない組は外す。 */
const STRATEGY_CASTLES = Object.freeze({
  static: ["yagura", "left-mino", "funagakoi", "ibisha-anaguma", "elmo"],
  ranging: ["mino", "high-mino", "kinmusou", "furibisha-anaguma"],
  both: [],
});

/**
 * 作戦カード(opening-catalog.mjsの形)。idは`my:<定跡のid>`。
 * @param {MyOpening} opening
 * @param {any[]} myCastles 自作の囲い(自作の戦法と組める自作の囲いも候補にする)
 */
export function myOpeningPlan(opening, myCastles = []) {
  const community = opening.id.startsWith("cm-");
  const catchLine = community
    ? `${opening.note || MY_OPENING_TEXT.communityDescription}（作: ${opening.author || MY_OPENING_TEXT.noName}）`
    : opening.note || MY_OPENING_TEXT.defaultCatch;
  const common = {
    id: `my:${opening.id}`,
    group: community ? "community" : "custom",
    tier: "custom",
    style: opening.kind === "castle" ? "defense" : "attack",
    difficulty: 2,
    catch: catchLine,
    custom: true,
  };
  if (opening.kind === "castle") return { ...common, strategyId: "", castles: [opening.id] };
  const style = opening.rookStyle === "ranging" ? "ranging" : opening.rookStyle === "static" ? "static" : "both";
  const candidates = [
    ...myCastles.filter((castle) => castle.rookStyle === style || castle.rookStyle === "both").map(({ id }) => id),
    ...STRATEGY_CASTLES[style],
  ];
  const castles = candidates.filter((castleId) => openingPlanCompatibility(opening.id, castleId).compatible);
  return { ...common, strategyId: opening.id, castles };
}

/**
 * 自作の定跡(とみんなの定跡)を、定跡補助と作戦カードに入れ直す。
 * @param {MyOpening[]} openings
 */
export function registerMyOpenings(openings, lines = {}) {
  const all = [...openings, ...communityOpenings()];
  setCustomOpeningDefinitions(all.map((opening) => ({ kind: opening.kind, definition: buildMyOpeningDefinition(opening, lines[opening.id] ?? null) })));
  forgetOpeningFormations();
  const castles = all.filter(({ kind }) => kind === "castle");
  setCustomOpeningPlans(all.map((opening) => myOpeningPlan(opening, castles)));
}

/** 採用された「みんなの定跡」(src/data/community-openings.mjs)。 */
export function communityOpenings() {
  return COMMUNITY_OPENINGS.map(normalizeMyOpening).filter((entry) => entry !== null && entry.id.startsWith("cm-"));
}

/**
 * 確かめ(3-2)。手順と完成形が合うか、手順に指せない手がないか、居飛車・振り飛車の相手に最後まで案内できるか。
 * 定義を一時的に入れて調べ、終わったら元に戻す。
 * @param {MyOpening} opening
 * @param {{ newGame: () => { sfen(): string, legalMoves(): string[], play(usi: string): boolean }, registered?: MyOpening[] }} env
 * @returns {{ ok: boolean, problems: { opponent: string, ply: number, usi: string, text: string }[], summary: string }}
 */
export function checkMyOpening(opening, { newGame, registered = [] }) {
  const definition = buildMyOpeningDefinition(opening);
  const others = registered.filter(({ id }) => id !== opening.id);
  registerMyOpenings([opening, ...others]);
  /** @type {{ opponent: string, ply: number, usi: string, text: string }[]} */
  const problems = [];
  try {
    for (const { usi } of blockedPlanSteps(definition, opening.kind)) {
      const index = opening.blackMoves.indexOf(usi);
      problems.push({ opponent: "", ply: index + 1, usi, text: `${index + 1}手目の${makerMoveLabel(opening.blackMoves, index)}が指せない` });
    }
    for (const miss of completionMismatches(definition, opening.kind)) {
      problems.push({ opponent: "", ply: 0, usi: "", text: `完成形の${squareName(miss.square)}の駒が手順と合わない` });
    }
    if (!problems.length) {
      for (const [opponent, label] of /** @type {const} */ ([["static", "居飛車"], ["ranging", "振り飛車"]])) {
        const strategyId = opening.kind === "strategy" ? opening.id : "";
        const castleId = opening.kind === "castle" ? opening.id : "";
        const { played } = simulateOpeningGuide({
          strategyId, castleId, color: "black", opponentMoves: [...AUDIT_OPPONENTS[opponent]], plies: opening.blackMoves.length * 2 + 20, game: newGame(),
        });
        const missing = opening.blackMoves.findIndex((usi) => !played.includes(usi));
        if (missing >= 0) {
          problems.push({
            opponent,
            ply: missing + 1,
            usi: opening.blackMoves[missing],
            text: `${label}の相手だと${missing + 1}手目の${makerMoveLabel(opening.blackMoves, missing)}まで案内できない`,
          });
        }
      }
    }
  } finally {
    registerMyOpenings(registered);
  }
  const summary = problems.length ? problems[0].text : "居飛車の相手にも振り飛車の相手にも組めるよ";
  return { ok: problems.length === 0, problems, summary };
}

/**
 * 「発展させる」で選べる、もとの定跡(手順が盤の手だけで、自分の駒だけで最後まで指せるもの)。
 * 相手の手で決まる定跡(角換わり・横歩取りなど)は、相手の駒が動かない作る盤では続きを作れないので外す。
 */
export function developableBases() {
  const usable = (definition, kind) => {
    const moves = definition.blackMoves ?? [];
    if (!moves.length || definition.custom || definition.integrated) return false;
    if (!moves.every((usi) => USI_MOVE.test(usi) && !["a", "b", "c"].includes(usi[3]))) return false;
    if (definition.movePositionPrerequisites || definition.moveConditionBranches) return false;
    if (blockedPlanSteps(definition, kind).length) return false;
    return Boolean(makerSfen(moves));
  };
  return [
    ...OPENING_STRATEGIES.filter((definition) => definition.guideSelectable !== false && usable(definition, "strategy"))
      .map((definition) => ({ kind: /** @type {const} */ ("strategy"), id: definition.id, label: definition.label, moves: [...definition.blackMoves] })),
    ...OPENING_CASTLES.filter((definition) => usable(definition, "castle"))
      .map((definition) => ({ kind: /** @type {const} */ ("castle"), id: definition.id, label: definition.label, moves: [...definition.blackMoves] })),
  ];
}

/** 合わせた手順(戦法＋囲い)。自作の戦法とほかの囲いが組めるかの確かめに使う。 */
export function myPlanSteps(strategy, castle) {
  return composeOpeningPlan({ strategy, castle });
}

/** 送る中身の指紋(同じ中身は1回だけ送る)。 */
export function myOpeningHash(opening) {
  const text = JSON.stringify([opening.kind, opening.label, opening.note, opening.blackMoves, opening.completionSquares, opening.rookStyle]);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(36);
}
