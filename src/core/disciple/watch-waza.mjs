// 弟子の対局の観戦の技の演出(docs/design/disciple-mode-design.mdの42章)。対局と同じ判定と見せ方(move-waza.mjs)を、観戦の1手ずつに当てる。
// 弟子の手は「自分の手」と同じ大きな帯(帯の頭に弟子の名前)、相手の手は小さな帯。その日の作戦の形ができたら「作戦どおり！」を添える。
// 画面に依存しない。囲い・戦法は形の追跡(formation-tracker.mjs)を1手ずつ進めて見つける。

import hiraganaFormationMaster from "../../data/hiragana_suisho_formations.json";
import { OPENING_CASTLES, OPENING_STRATEGIES } from "../opening/opening-guide.mjs";
import {
  collectionFormationNames, createFormationState, detectFormationSnapshot, formationMove, formedNamesFromState, updateFormationState,
} from "../opening/formation-tracker.mjs";
import { evolvedFrom, formationCatalog, formationGlowSquares, formationShapes } from "../opening/formation-catalog.mjs";
import { collectionCatalog } from "../progress/collection.mjs";
import { detectWazaTesuji, formationWaza, pickWaza, wazaPresentation, wazaRepeatKey } from "../effects/move-waza.mjs";
import { parseSfenBoard } from "../rules/sfen-board.mjs";

const CATALOG = formationCatalog(collectionCatalog({ strategies: OPENING_STRATEGIES, castles: OPENING_CASTLES }));
const CASTLE_LABELS = new Set(CATALOG.filter(({ kind }) => kind === "castle").map(({ label }) => label));
const STRATEGY_LABELS = new Set(CATALOG.filter(({ kind }) => kind === "strategy").map(({ label }) => label));
const FORMATION_LABELS = new Set(CATALOG.map(({ label }) => label));
let shapes = null;
const shapesOf = () => (shapes ??= formationShapes(hiraganaFormationMaster, [...OPENING_CASTLES, ...OPENING_STRATEGIES]));

/** 観戦の1局の演出の記録(形の追跡と、出した技)。 */
export function createWatchWaza() {
  return { formation: createFormationState(), shown: new Set() };
}

/** 「作戦どおり！」の札。 */
export const WATCH_PLAN_BADGE = "作戦どおり！";

/**
 * その日の作戦の名前(「ノーマル四間飛車＋本美濃」)を、戦法と囲いの名前に分ける。
 * @param {string | null | undefined} label
 */
export function planNames(label) {
  return String(label ?? "").split(/[＋+]/).map((part) => part.trim()).filter(Boolean);
}

/**
 * 観戦の1手を進め、出す技があれば帯と盤の光の形を返す。
 * @param {{ formation: any, shown: Set<string> }} tracker createWatchWazaの記録(この関数の中で進める)
 * @param {{ before: string, usi: string, after: string, ply: number, side: 'black' | 'white', name?: string, plan?: string[], simple?: boolean }} move
 *   before・afterは指す前とあとの局面、plyは指したあとの手数、sideは弟子の側、nameは弟子の名前、planはその日の作戦の名前
 * @returns {{ cutin: ReturnType<typeof wazaPresentation> & { mover: 'black' | 'white' }, glow: { square: string, tier: string, mine: boolean, targets: string[], pieces: string[], edge: boolean, look: string } } | null}
 */
export function watchWazaStep(tracker, { before, usi, after, ply, side, name = "", plan = [], simple = false }) {
  const mover = String(before).split(" ")[1] === "w" ? "white" : "black";
  const namesBefore = collectionFormationNames(formedNamesFromState(tracker.formation, mover), FORMATION_LABELS);
  tracker.formation = updateFormationState(tracker.formation, detectFormationSnapshot(after, hiraganaFormationMaster), formationMove(after, ply));
  const namesAfter = collectionFormationNames(formedNamesFromState(tracker.formation, mover), FORMATION_LABELS);
  const formations = formationWaza({ before: namesBefore, after: namesAfter, castles: CASTLE_LABELS, strategies: STRATEGY_LABELS });
  let waza = null;
  try {
    waza = pickWaza([...detectWazaTesuji({ sfenBefore: before, usi }), ...formations]);
  } catch {
    waza = pickWaza(formations);
  }
  if (!waza) return null;
  const mine = mover === side;
  const key = wazaRepeatKey(mine ? "player" : "cpu", waza);
  const repeat = tracker.shown.has(key);
  tracker.shown.add(key);
  const evolved = waza.kind === "tesuji" ? "" : evolvedFrom(waza.name, namesBefore);
  const view = wazaPresentation(waza, { mine, repeat, first: false, tip: false, evolved, simple });
  // 弟子の手は、帯の頭に弟子の名前を出す(自分で指していないので「あなたの」ではない)。
  const kindLabel = mine && name ? `${name}の${view.kindLabel}` : view.kindLabel;
  const onPlan = mine && waza.kind !== "tesuji" && plan.some((part) => part === waza.name || part.includes(waza.name) || waza.name.includes(part));
  const badge = onPlan && !view.badge ? WATCH_PLAN_BADGE : view.badge;
  const pieces = view.glow && waza.kind !== "tesuji"
    ? formationGlowSquares(shapesOf().get(waza.name) ?? [], parseSfenBoard(after), mover, { kind: waza.kind, moved: usi.slice(2, 4) })
    : [];
  return {
    cutin: { ...view, kindLabel, badge, mover },
    glow: { square: usi.slice(2, 4), tier: waza.tier, mine, targets: waza.targets ?? [], pieces, edge: Boolean(view.edge), look: view.look },
  };
}

/** 研究ノートの手の帯の札(49章)。 */
export const WATCH_MEMO_BADGE = "研究どおり！";
/** 研究ノートの手の帯の名前(1局ではじめての研究の手だけ大きな帯にする)。 */
export const WATCH_MEMO_NAME = "研究が当たった";

/**
 * 弟子が研究ノートの手を指したときの帯(49章)。ノートの局面に来ることは少ないので、来たときは大きな帯で知らせる(D:2-2)。
 * 技の帯が出る手は技の帯を先にする(呼ぶ側で、技の帯がないときだけ使う)。1局の2手目からは小さな帯。
 * @param {{ shown: Set<string> }} tracker
 * @param {{ usi: string, name?: string, simple?: boolean }} input
 */
export function watchMemoStep(tracker, { usi, name = "", simple = false }) {
  const repeat = tracker.shown.has("memo");
  tracker.shown.add("memo");
  const view = wazaPresentation({ kind: "tesuji", name: WATCH_MEMO_NAME, tier: "rare" }, { mine: true, repeat, first: false, tip: false, evolved: "", simple });
  return {
    cutin: { ...view, kindLabel: name ? `${name}の研究` : "研究", badge: WATCH_MEMO_BADGE, mover: "" },
    glow: { square: usi.slice(2, 4), tier: "rare", mine: true, targets: [], pieces: [], edge: false, look: view.look },
  };
}

export const WATCH_ADVICE_NAME = "師匠の教え";
export const WATCH_ADVICE_BADGE = "教えどおり！";

/**
 * 弟子が師匠の教えの手を指したときの帯(51章)。研究どおり！と同じ形。1局の2手目からは小さな帯。
 * @param {{ shown: Set<string> }} tracker
 * @param {{ usi: string, name?: string, simple?: boolean }} input
 */
export function watchAdviceStep(tracker, { usi, name = "", simple = false }) {
  const repeat = tracker.shown.has("advice");
  tracker.shown.add("advice");
  const view = wazaPresentation({ kind: "tesuji", name: WATCH_ADVICE_NAME, tier: "rare" }, { mine: true, repeat, first: false, tip: false, evolved: "", simple });
  return {
    cutin: { ...view, kindLabel: name ? `${name}の一手` : "一手", badge: WATCH_ADVICE_BADGE, mover: "" },
    glow: { square: usi.slice(2, 4), tier: "rare", mine: true, targets: [], pieces: [], edge: false, look: view.look },
  };
}

export const WATCH_MAGIC_NAME = "妙手";
export const WATCH_MAGIC_BADGE = "妙手！";

/**
 * 弟子が妙手のスキルで、駒を捨てる見えにくい手を指したときの帯(docs/design/magic-move-design.mdの5章)。
 * 技の帯より先に出す。珍しい手なので、いつも大きな帯(★4の見せ方)。
 * @param {{ shown: Set<string> }} tracker
 * @param {{ usi: string, name?: string, simple?: boolean }} input
 */
export function watchMagicStep(tracker, { usi, name = "", simple = false }) {
  tracker.shown.add("magic");
  const view = wazaPresentation({ kind: "tesuji", name: WATCH_MAGIC_NAME, tier: "legend" }, { mine: true, repeat: false, first: false, tip: false, evolved: "", simple });
  return {
    cutin: { ...view, kindLabel: name ? `${name}の一手` : "一手", badge: WATCH_MAGIC_BADGE, mover: "" },
    glow: { square: usi.slice(2, 4), tier: "legend", mine: true, targets: [], pieces: [], edge: false, look: view.look },
  };
}

export const WATCH_RULE_NAME = "心得";
export const WATCH_RULE_BADGE = "心得どおり！";

/**
 * 弟子が心得帳の心得で手を選んだときの帯(52-3のK4)。教えどおり！と同じ形。1局の2手目からは小さな帯。
 * goodはいい手の心得に合う手を指したか(false ならよくない手の心得に当たる手を避けた)。
 * @param {{ shown: Set<string> }} tracker
 * @param {{ usi: string, name?: string, good?: boolean, simple?: boolean }} input
 */
export function watchRuleStep(tracker, { usi, name = "", good = true, simple = false }) {
  const repeat = tracker.shown.has("rule");
  tracker.shown.add("rule");
  const view = wazaPresentation({ kind: "tesuji", name: WATCH_RULE_NAME, tier: "rare" }, { mine: true, repeat, first: false, tip: false, evolved: "", simple });
  const label = good ? "心得" : "心得で避けた";
  return {
    cutin: { ...view, kindLabel: name ? `${name}の${label}` : label, badge: WATCH_RULE_BADGE, mover: "" },
    glow: { square: usi.slice(2, 4), tier: "rare", mine: true, targets: [], pieces: [], edge: false, look: view.look },
  };
}
