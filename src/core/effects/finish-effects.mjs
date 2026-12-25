// 決め手の演出(docs/design/jantama-reference-design.mdの6・10章)。プレイヤーがCPUに詰ませて勝った一手に、選んだ演出を盤の上で流す。
// 目録・解放の条件・重さ・長さ・音の形をここで決める。画面と保存の仕組みに依存しない(盤の上の見た目はBoardView.vue)。
// 解放の条件はすべて将棋の行為にする(G:6-1の2)。まだ使えない演出も名前と条件を見せる(D:5-1)。

export const FINISH_EFFECT_KEY = 'yacobihime:shogi-match:finish-effect:v1';

/** 詰ませて勝った回数で解放する数(墨の一筆)。 */
export const SUMI_MATES = 3;
/** 解放する寄せの手数(雷)。 */
export const KAMINARI_PLIES = 9;
/** 今週のお祭りの判子で開く種類の数(docs/design/weekly-festival-design.mdの5章)。前からの条件とは別の、もう1つの道。 */
export const WEEKLY_EFFECTS = Object.freeze({ sakura: 2, momiji: 4, kaminari: 6 });

/**
 * 演出の目録(10章の表)。lookは見た目の一言、unlockはまだ使えないときに出す条件。
 * @type {readonly { id: string, label: string, look: string, unlock: string }[]}
 */
export const FINISH_EFFECTS = Object.freeze([
  { id: 'plain', label: 'いつもの', look: '盤の縁が光る', unlock: 'はじめから' },
  { id: 'sumi', label: '墨の一筆', look: '墨の線と筆の「詰」', unlock: `CPUに詰ませて勝つ（${SUMI_MATES}回）` },
  { id: 'sakura', label: '桜吹雪', look: '詰ませた升から花びらが舞う', unlock: `珍しい出来事を1つか、お祭りの判子を${WEEKLY_EFFECTS.sakura}種類集める` },
  { id: 'kaminari', label: '雷', look: '詰ませた升へ稲妻が落ちる', unlock: `${KAMINARI_PLIES}手以上の寄せで詰ませるか、詰将棋選手権の一般戦以上で優勝するか、五人抜きをやりとげるか、お祭りの判子を${WEEKLY_EFFECTS.kaminari}種類集める` },
  { id: 'momiji', label: '紅葉', look: '詰ませた升から紅葉が散る', unlock: `竜王戦で5組か順位戦でC級1組へ昇級するか、お祭りの判子を${WEEKLY_EFFECTS.momiji}種類集める` },
  { id: 'kin', label: '金の光', look: '金の光の筋と盤の縁の光', unlock: '竜王か名人になる' },
]);

const EFFECT_IDS = new Set(FINISH_EFFECTS.map(({ id }) => id));
/** 演出のidから演出。知らないidはnull。 */
export const finishEffect = (id) => FINISH_EFFECTS.find((effect) => effect.id === id) ?? null;

/** 空の記録。selectedは選んだ演出、matesは詰ませて勝った回数、bestMateはいちばん長い寄せ、knownは知らせ済みの解放。 */
export const emptyFinishEffects = () => ({ selected: 'plain', mates: 0, bestMate: 0, known: ['plain'] });

/**
 * 解放の様子。ctxはこの記録の外の数(珍しい出来事の種類の数・大会の目標の判子のid・
 * 詰将棋選手権の一般戦とチャンピオン戦の優勝の回数(tsume-champ-record.mjsのlongMateWins)・今週のお祭りの判子の種類の数・五人抜きで全員を抜いた回数)。
 * @param {ReturnType<typeof emptyFinishEffects>} state
 * @param {{ feats?: number, goalMarks?: readonly string[], tsumeWins?: number, weekly?: number, gonin?: number }} [ctx]
 * @returns {Set<string>}
 */
export function unlockedEffects(state, { feats = 0, goalMarks = [], tsumeWins = 0, weekly = 0, gonin = 0 } = {}) {
  const marks = new Set(goalMarks);
  const done = new Set(['plain']);
  if ((state?.mates ?? 0) >= SUMI_MATES) done.add('sumi');
  if (feats >= 1 || weekly >= WEEKLY_EFFECTS.sakura) done.add('sakura');
  if ((state?.bestMate ?? 0) >= KAMINARI_PLIES || tsumeWins > 0 || gonin > 0 || weekly >= WEEKLY_EFFECTS.kaminari) done.add('kaminari');
  if (marks.has('ryuo-g5') || marks.has('meijin-C1') || weekly >= WEEKLY_EFFECTS.momiji) done.add('momiji');
  if (marks.has('ryuo-title') || marks.has('meijin-title')) done.add('kin');
  return done;
}

/**
 * ノートの着せ替えに並べる札。progressは数で進む条件の残り(「あと2回」)。
 * @param {ReturnType<typeof emptyFinishEffects>} state
 * @param {{ feats?: number, goalMarks?: readonly string[], tsumeWins?: number, weekly?: number, gonin?: number }} [ctx]
 */
export function finishEffectCards(state, ctx = {}) {
  const unlocked = unlockedEffects(state, ctx);
  const selected = selectedEffect(state, ctx);
  return FINISH_EFFECTS.map((effect) => {
    let progress = '';
    if (!unlocked.has(effect.id) && effect.id === 'sumi') progress = `あと${SUMI_MATES - (state?.mates ?? 0)}回`;
    return { ...effect, unlocked: unlocked.has(effect.id), selected: selected === effect.id, progress };
  });
}

/** いま流す演出。選んだ演出がまだ使えないとき(記録を消したときなど)は「いつもの」。 */
export function selectedEffect(state, ctx = {}) {
  const id = state?.selected ?? 'plain';
  return unlockedEffects(state, ctx).has(id) ? id : 'plain';
}

/** 演出を選ぶ。使えない演出は選べない(同じ記録を返す)。 */
export function chooseEffect(state, id, ctx = {}) {
  if (!unlockedEffects(state, ctx).has(id)) return state;
  return { ...state, selected: id };
}

/**
 * 詰ませて勝った1局を数える。pliesは最後の寄せの手数(mate-finish.mjsのfinishingMate)。
 * @param {ReturnType<typeof emptyFinishEffects>} state
 * @param {number} plies
 */
export function recordMateWin(state, plies) {
  const base = state ?? emptyFinishEffects();
  return {
    ...base,
    mates: (base.mates ?? 0) + 1,
    bestMate: Math.max(base.bestMate ?? 0, Number.isFinite(plies) ? Math.max(0, Math.floor(plies)) : 0),
  };
}

/**
 * まだ知らせていない解放(結果の窓で「決め手の演出『桜吹雪』が使えるようになった」と1回だけ言う)。
 * @returns {{ state: ReturnType<typeof emptyFinishEffects>, fresh: string[] }}
 */
export function announceUnlocks(state, ctx = {}) {
  const known = new Set(state?.known ?? ['plain']);
  const fresh = [...unlockedEffects(state, ctx)].filter((id) => !known.has(id));
  if (!fresh.length) return { state, fresh };
  return { state: { ...state, known: [...known, ...fresh] }, fresh: FINISH_EFFECTS.map(({ id }) => id).filter((id) => fresh.includes(id)) };
}

/** 重さごとの長さ(ミリ秒)。止め・揺れ・光りの合計は1.5秒以内(G:4)。 */
export const FINISH_EFFECT_MS = Object.freeze({ normal: 900, big: 1100, grand: 1400 });

/**
 * 演出の重さ。見返りは行為に見合う(D:4-8)。
 * 特大：9手以上の寄せ・この対局で神の一手を指した・格上に勝った。大：5手以上の寄せ・大会の大一番とタイトル戦。
 * @param {{ plies?: number, godMove?: boolean, upset?: boolean, bigStage?: boolean }} finish
 * @returns {'normal' | 'big' | 'grand'}
 */
export function finishEffectTier({ plies = 1, godMove = false, upset = false, bigStage = false } = {}) {
  if (plies >= KAMINARI_PLIES || godMove || upset) return 'grand';
  if (plies >= 5 || bigStage) return 'big';
  return 'normal';
}

/**
 * 演出の音(ファイルを使わずに作る。sfx-audio.tsのSfxPlanの形)。0.6秒以内、駒音より出しゃばらない大きさ(docs/design/sound-design.md)。
 * 重さが上がるほど、終わりに高い音を1つ足す。
 * @param {string} id
 * @param {'normal' | 'big' | 'grand'} [tier]
 */
export function finishEffectSound(id, tier = 'normal') {
  const top = tier === 'grand' ? [{ type: /** @type {OscillatorType} */ ('triangle'), freq: 1568, at: 360, ms: 220, gain: 0.06 }] : [];
  switch (id) {
    case 'sumi':
      // 筆が紙をこする音(雑音を低めに絞る)と、置いた筆の低い音。
      return { noise: [{ at: 0, ms: 260, gain: 0.08, filter: 900 }], tones: [{ type: /** @type {OscillatorType} */ ('sine'), freq: 196, at: 220, ms: 280, gain: 0.08 }, ...top] };
    case 'sakura':
      // 五音音階を下る鈴の音。
      return { tones: [1318.5, 1174.7, 987.8, 880].map((freq, index) => ({ type: /** @type {OscillatorType} */ ('sine'), freq, at: index * 70, ms: 220, gain: 0.06 })).concat(top) };
    case 'kaminari':
      // 鋭い雑音と、遅れて鳴る低い響き。
      return { noise: [{ at: 0, ms: 140, gain: 0.1, filter: 3200 }], tones: [{ type: /** @type {OscillatorType} */ ('triangle'), freq: 110, to: 70, at: 90, ms: 420, gain: 0.09 }, ...top] };
    case 'momiji':
      // 風の雑音と、低い鈴。
      return { noise: [{ at: 0, ms: 360, gain: 0.05, filter: 1400 }], tones: [{ type: /** @type {OscillatorType} */ ('sine'), freq: 659.3, at: 120, ms: 260, gain: 0.06 }, { type: /** @type {OscillatorType} */ ('sine'), freq: 880, at: 220, ms: 300, gain: 0.05 }, ...top] };
    case 'kin':
      // 明るい和音(ド・ミ・ソ)を重ねる。
      return { tones: [1046.5, 1318.5, 1568].map((freq, index) => ({ type: /** @type {OscillatorType} */ ('triangle'), freq, at: index * 45, ms: 480, gain: 0.06 })).concat(top) };
    default:
      return null;
  }
}

export function loadFinishEffects(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(FINISH_EFFECT_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return emptyFinishEffects();
    const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
    const known = Array.isArray(parsed.known) ? parsed.known.filter((id) => EFFECT_IDS.has(id)) : [];
    return {
      selected: EFFECT_IDS.has(parsed.selected) ? parsed.selected : 'plain',
      mates: count(parsed.mates),
      bestMate: count(parsed.bestMate),
      known: known.includes('plain') ? known : ['plain', ...known],
    };
  } catch {
    return emptyFinishEffects();
  }
}

export function saveFinishEffects(storage, state) {
  try {
    storage?.setItem(FINISH_EFFECT_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
