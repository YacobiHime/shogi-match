import { COUNTER_STRATEGY_TIPS, counterStrategyText } from './counter-strategy.mjs';
import shogiLib from '../vendor/shogi.esm.js';

const { Shogi } = shogiLib;

export const CASTLE_TIPS = [
  {
    key: 'elmo',
    names: ['エルモ囲い', '振り飛車エルモ'],
    text: '相手はエルモ囲いだよ！ 横に堅いから、金の頭を上から攻めるのが効くよ！',
  },
  {
    key: 'renmei-mino',
    names: ['連盟美濃'],
    text: '相手は連盟美濃だよ！ ネタ囲いで本美濃より金銀の連携が低いんだ。飛車を横から利かせて守りをはがそう！',
  },
  {
    key: 'muteki',
    names: ['無敵囲い'],
    text: '相手は無敵囲いだよ！ 名前は強そうだけどネタ囲いなんだ。居玉のままだから、5筋や角道から攻めよう！',
  },
  {
    key: 'mino',
    names: ['銀冠', '高美濃', 'ダイヤモンド美濃', '四枚美濃', '大山美濃', 'ちょんまげ美濃', '坊主美濃', '本美濃', '木村美濃', '金美濃', '銀美濃', '片美濃', '金立美濃', 'ずれ美濃', '早美濃'],
    text: '相手は美濃囲い系だよ！ 横に強いから、端攻めや玉頭からの攻めが急所だよ！',
  },
  {
    key: 'ibisha-anaguma',
    names: ['居飛車穴熊', '松尾流穴熊', 'ビッグ4', '銀冠穴熊'],
    text: '相手は居飛車穴熊だよ！ 玉が遠いから、端を絡めて外側の金銀を1枚ずつはがそう！',
    furibisha: '相手は居飛車穴熊だよ！ 組まれる前に藤井システムのように端や玉頭から仕掛けよう！ 完成したら外側の金銀から1枚ずつはがしてね！',
  },
  {
    key: 'anaguma',
    names: ['振り飛車穴熊', '四枚穴熊'],
    text: '相手は穴熊系だよ！ 玉が遠いから、端を絡めて外側の金銀を1枚ずつはがしていこう！',
  },
  {
    key: 'yagura',
    names: ['菱矢倉', '総矢倉', '金矢倉', '銀矢倉', '菊水矢倉', '土居矢倉', '天野矢倉', '銀立ち矢倉', '矢倉', '右矢倉'],
    text: '相手は矢倉系だよ！ 上から厚いから、端攻めや右四間飛車で角筋を生かすのが狙い目だよ！',
  },
  {
    key: 'funagakoi',
    names: ['舟囲い', '箱入り娘'],
    text: '相手は舟囲い系だよ！ 組み上がりが速いぶん薄めだから、玉頭や横から大駒を近づけよう！',
  },
  {
    key: 'king-head',
    names: ['左美濃', '天守閣美濃', '端玉銀冠', '銀冠金無双', '金無双', '片金無双', '離れ金無双', '居飛車金無双'],
    text: '横からの攻めに強い囲いだよ！ 端と玉頭に歩や桂を集めて攻めるのが急所だね！',
    furibisha: '横からの攻めに強い囲いだよ！ 振り飛車なら端歩を突き越して端攻めや、玉頭に銀と桂を集める攻めが効くよ！',
  },
  {
    key: 'right-king',
    names: ['右玉'],
    text: '相手は右玉だよ！ 広いけど戦場に近いから、端攻めと飛車交換で逃げ道を狭めよう！',
  },
  {
    key: 'gangi',
    names: ['雁木'],
    text: '相手は雁木だよ！ 中央が厚いから、飛車角で端や玉側から攻めるのが狙い目だよ！',
  },
  {
    key: 'central-king',
    names: ['中住まい', '中原囲い', 'カニ囲い', 'イチゴ囲い'],
    text: '相手玉は中央寄りで広いけど薄めだよ！ 大駒交換のあとに飛車や角を打ち込もう！',
  },
];

const FURIBISHA_NAMES = [
  '四間飛車', '藤井システム', '三間飛車', '向かい飛車', '中飛車', 'ゴキゲン中飛車',
  'ノーマル四間飛車', 'ノーマル三間飛車', 'ノーマル向かい飛車', '角交換四間飛車', '角交換三間飛車',
  '立石流四間飛車', '石田流', '早石田', '端角中飛車', '原始中飛車', 'ダイレクト向かい飛車',
  'メリケン向かい飛車', '阪田流向かい飛車', '菜々河流向かい飛車', '天彦流向かい飛車',
  '7八飛戦法', '2手目3二飛戦法', '鬼殺し', '新鬼殺し', 'やばボーズ流', '相振り飛車', '相中飛車',
];

function includesAny(names, candidates) {
  return candidates.some((name) => names.includes(name));
}

function formationAdvice(opponentFormations, playerFormations, advisedTopics) {
  const seen = new Set(advisedTopics);
  const playerUsesFuribisha = includesAny(playerFormations, FURIBISHA_NAMES);
  for (const tip of COUNTER_STRATEGY_TIPS) {
    if (seen.has(`strategy-${tip.key}`) || !includesAny(opponentFormations, tip.names)) continue;
    const text = counterStrategyText(tip, playerUsesFuribisha);
    return {
      key: `strategy-${tip.key}`,
      topic: `strategy-${tip.key}`,
      text,
    };
  }
  for (const tip of CASTLE_TIPS) {
    if (!seen.has(`castle-${tip.key}`) && includesAny(opponentFormations, tip.names)) {
      const text = playerUsesFuribisha ? tip.furibisha ?? tip.text : tip.text;
      return { key: `castle-${tip.key}`, topic: `castle-${tip.key}`, text };
    }
  }
  return null;
}

/** CPU着手前のCPU視点評価を、着手後のプレイヤー視点へ変換する。 */
export function scoreAfterOpponentMove(score) {
  if (!score || !['cp', 'mate'].includes(score.type) || !Number.isFinite(score.value)) {
    return undefined;
  }
  if (score.type === 'cp') return { type: 'cp', value: -score.value };
  if (score.value === 0) return { type: 'mate', value: 0 };
  const remaining = Math.max(1, Math.abs(score.value) - 1);
  return { type: 'mate', value: score.value > 0 ? -remaining : remaining };
}

/** 現局面の相手視点評価をプレイヤー視点へ反転する。 */
export function scoreFromOpponentPerspective(score) {
  if (!score || !['cp', 'mate'].includes(score.type) || !Number.isFinite(score.value)) {
    return undefined;
  }
  return { type: score.type, value: -score.value };
}

/** USIの手番側評価を、指定したプレイヤー側の評価へ正規化する。 */
export function scoreForPlayer(score, sideToMove, playerColor, pliesElapsed = 0) {
  if (
    !score || !['cp', 'mate'].includes(score.type) || !Number.isFinite(score.value)
    || !['black', 'white'].includes(sideToMove) || !['black', 'white'].includes(playerColor)
  ) {
    return undefined;
  }
  let value = score.value;
  if (score.type === 'mate' && value !== 0 && pliesElapsed > 0) {
    value = Math.sign(value) * Math.max(1, Math.abs(value) - Math.trunc(pliesElapsed));
  }
  return { type: score.type, value: sideToMove === playerColor ? value : -value };
}

function comparableScore(score) {
  if (score?.type === 'cp' && Number.isFinite(score.value)) return score.value;
  if (score?.type === 'mate' && Number.isFinite(score.value)) {
    if (score.value > 0) return 100000 - score.value;
    if (score.value < 0) return -100000 + Math.abs(score.value);
  }
  return undefined;
}

/**
 * 勝ちの詰み(手番側からplies手で詰む)の一言。エンジンの「N手で詰む」は、王手でない手(必至)を含むことがある。
 * 詰将棋の「N手詰め」と言うのは、読み筋が王手の連続のときだけにする。
 * @param {number} plies
 * @param {{ byChecks?: boolean | null }} [options]
 */
export function mateWinAdvice(plies, { byChecks = null } = {}) {
  const key = `mate-win-${plies}`;
  if (byChecks === true) return { key, text: `${plies}手詰めだよ！ 決めちゃおう！` };
  if (byChecks === false) return { key, text: `${plies}手で勝ち切れるよ！ 王手以外から迫る形だよ！` };
  return { key, text: `${plies}手で詰ませられるよ！ 決めよう！` };
}

/**
 * 負けの詰み(どう受けても詰まされる)の一言。受けが無いことを伝えたうえで、最後まで指すよう励ます。
 * @param {number} value 手番側から見た詰みの値(負)
 * @param {{ inCheck?: boolean }} [options]
 */
export function noDefenseAdvice(value, { inCheck = false } = {}) {
  return {
    key: `forced-mate-loss-${Math.abs(value)}`,
    text: inCheck
      ? '王手だ…受けはないけど、一番長く逃げよう！ 最後まで諦めないよ！'
      : '受けがないね…でも最後まで指し続けよう！ 相手が間違うこともあるよ！',
  };
}

/** 最善手が2番目よりこれだけ良いとき、最善手の種類を言う(N1。docs/design/coach-advice-expansion-design.md)。 */
export const INSIGHT_MARGIN = 300;

/** 王手を掛けられても、プレイヤーがこれ以上の評価(詰みを含む)なら「思い出王手」とみなす。 */
export const MEMORIAL_CHECK_SCORE = 2000;

/**
 * 上位候補の評価差から、一手の選択が勝敗へ直結する局面を知らせる。
 * bestMoveInsight: 最善手の種類の一言(coach-insight.mjsのmeaningAdvice)。最善手が2番目よりINSIGHT_MARGIN以上良いとき、
 *   「何かあるよ」の代わりに言う。insightAllowed: 種類を言ってよいか(教える助言の間隔。INSIGHT_INTERVAL_PLIES)。
 */
export function getCandidateRiskAdvice(candidates = [], {
  inCheck = false,
  mateThreat = false,
  mateThreatChecked = false,
  bestMoveIsKingMove = false,
  bestMoveGivesCheck = false,
  bestMoveIsDefensive = false,
  bestMoveIsAttacking = false,
  rookUnderThreat = false,
  bestMoveSavesRook = false,
  opponentHasCheckingMove = false,
  moveCount = 0,
  bestMoveInsight = null,
  insightAllowed = false,
} = {}) {
  const ranked = [...candidates]
    .filter((candidate) => Number.isInteger(candidate?.rank) && candidate.rank >= 1)
    .sort((left, right) => left.rank - right.rank);
  const best = ranked.find((candidate) => candidate.rank === 1);
  if (best?.score?.type === 'mate' && best.score.value < 0) {
    return noDefenseAdvice(best.score.value, { inCheck });
  }
  if (inCheck) {
    // 大差で負けている相手が、投了の前に記念に掛ける王手。
    const bestValue = comparableScore(best?.score);
    if (bestValue !== undefined && bestValue >= MEMORIAL_CHECK_SCORE) {
      return { key: 'king-in-check-memorial', text: '思い出王手がきたよ～！' };
    }
    return bestMoveIsKingMove
      ? { key: 'king-in-check-escape', text: 'うーん、王手だね…ここは玉を逃がそう！' }
      : { key: 'king-in-check', text: '王手がきたーっ！！' };
  }
  if (mateThreat) {
    return { key: 'mate-risk-top3', text: '間違えると詰みだよ！ 慎重に受けよう！' };
  }
  if (ranked.some((candidate) => (
    candidate.rank >= 4 && candidate.rank <= 5
    && candidate.score?.type === 'mate' && candidate.score.value < 0
  ))) {
    return { key: 'mate-risk-top5', text: '手によっては詰まされちゃうよ！ 玉のまわりに注意！' };
  }
  const bestValue = comparableScore(best?.score);
  // 最善手が2番目よりはっきり良い(ほかに良い手がない)とき、最善手の種類を、答えを言わずに言う(N1)。
  // 教える助言は何手かに1回まで(insightAllowed)。
  const secondValue = comparableScore(ranked.find((candidate) => candidate.rank === 2)?.score);
  if (insightAllowed && bestMoveInsight && bestValue !== undefined && secondValue !== undefined
    && bestValue - secondValue >= INSIGHT_MARGIN && Math.abs(bestValue) < 50000) {
    return bestMoveInsight;
  }
  // 評価の崖(上位の中に、大きく悪くなる手がある)。
  if (bestValue !== undefined && ranked.some((candidate) => {
    if (candidate.rank < 2 || candidate.rank > 5) return false;
    const value = comparableScore(candidate.score);
    return value !== undefined && bestValue - value >= 700;
  })) {
    return { key: 'candidate-evaluation-cliff', text: 'ここ勝負どころだよ、気を付けて！' };
  }
  if (rookUnderThreat && bestMoveSavesRook) {
    return {
      key: 'save-threatened-rook',
      text: '次で飛車が取られそうだよ……先に逃がそう！',
    };
  }
  if (bestValue !== undefined && bestValue <= -1200 && bestMoveGivesCheck) {
    return {
      key: 'countercheck-while-losing',
      text: '受け切るのは大変だから、王手で手番を奪おう！',
    };
  }
  if (bestValue !== undefined && bestValue <= 200 && bestMoveIsDefensive) {
    return { key: 'prefer-defense', text: '今は攻めるより守っておくのが安心だよ！' };
  }
  if (
    mateThreatChecked && bestValue !== undefined && bestValue >= -600 && moveCount >= 35
    && opponentHasCheckingMove && bestMoveIsAttacking
  ) {
    return {
      key: 'not-mate-threat-keep-attacking',
      text: '詰めろじゃないから大丈夫！ 受けずに攻めていけるよ！',
    };
  }
  if (bestValue !== undefined && bestValue >= -3000 && bestValue <= -700) {
    return { key: 'still-resilient', text: 'まだまだ粘れるよ！ 踏ん張ろう！' };
  }
  return null;
}

function formatEvaluation(value) {
  const integer = Math.trunc(value);
  return `${integer >= 0 ? '+' : ''}${integer}`;
}

/** 着手前後のプレイヤー視点評価から、大きな評価低下だけを指摘する。 */
/**
 * @param {{
 *   level?: string, beforeScore?: { type: string, value: number } | null, afterScore?: { type: string, value: number } | null,
 *   wasPromotion?: boolean, wasEnemyCampDrop?: boolean,
 * }} [options]
 */
export function getMoveFeedback({
  level = 'encourage',
  beforeScore,
  afterScore,
  wasPromotion = false,
  wasEnemyCampDrop = false,
} = {}) {
  if (level !== 'detailed') return null;
  const before = comparableScore(beforeScore);
  const after = comparableScore(afterScore);
  if (before === undefined || after === undefined) return null;
  const change = after - before;
  const loss = -change;

  if (loss >= 1000 && afterScore?.type === 'cp') {
    return {
      key: `move-blunder-${Math.trunc(change)}`,
      text: `あちゃー…今の私たち、やっちゃったね。評価値変動${formatEvaluation(change)}だよ。`,
    };
  }
  if (loss >= 500 && afterScore?.type === 'cp') {
    return {
      key: `move-mistake-${Math.trunc(change)}`,
      text: `今の私たち、ちょっと悪手だったね…評価値変動${formatEvaluation(change)}だよ。`,
    };
  }
  if ((wasPromotion || wasEnemyCampDrop) && after >= -500 && change >= -300) {
    return { key: 'enter-enemy-camp', text: '敵陣へかち込みだー！' };
  }
  return null;
}

export function isSideToMoveInCheck(sfen) {
  try {
    const shogi = new Shogi();
    shogi.initializeFromSFENString(sfen);
    return shogi.isCheck(shogi.turn);
  } catch {
    return false;
  }
}

/** 駒の損得を「駒得」「駒損」と言う差(歩=90で、歩3枚とすこし)。 */
export const POLICY_MATERIAL_MARGIN = 300;

/** 形勢と駒の損得の組み合わせごとの、次にすること(勝っていれば単純に、負けていれば複雑に、の定跡の考え方)。 */
const SITUATION_POLICIES = Object.freeze({
  middle: {
    'ahead-up': '駒得してるよ！ 駒を交換して局面をさっぱりさせよう！',
    'ahead-down': '駒損でも攻めの勢いが上だよ！ 手を緩めずいこう！',
    'behind-down': '駒損してるね…。駒交換を避けて、複雑にして粘ろう！',
    'behind-up': '駒得はあるよ！ 玉をしっかり固めて攻めをしのぼう！',
  },
  endgame: {
    'ahead-up': '駒得を生かして堅実に寄せよう！ 慌てなくて大丈夫だよ！',
    'ahead-down': '駒損でも寄せはこっちが速いよ！ 一気に決めよう！',
    'behind-down': '駒損だけど、相手玉に迫る勝負手を探そう！',
    'behind-up': '駒得してるから、まず自玉の安全を確かめよう！',
  },
});

/** 形勢がはっきりしていて、駒の損得もはっきりしているときだけ、方針の一言を返す。 */
function situationPolicy(phase, value, materialBalance, threshold) {
  if (!Number.isFinite(materialBalance) || Math.abs(value) < threshold) return null;
  if (Math.abs(materialBalance) < POLICY_MATERIAL_MARGIN) return null;
  const situation = `${value > 0 ? 'ahead' : 'behind'}-${materialBalance > 0 ? 'up' : 'down'}`;
  return { key: `${phase}-${situation}`, text: SITUATION_POLICIES[phase][situation] };
}

/**
 * 表示すべき助言を優先度順に1件だけ返す。
 * level: off / encourage / detailed
 */
/**
 * @param {{
 *   level?: string, score?: { type: string, value: number } | null, moveCount?: number, inCheck?: boolean,
 *   opponentFormations?: string[], playerFormations?: string[], advisedTopics?: Iterable<string>,
 *   materialBalance?: number | null, mateByChecks?: boolean | null,
 * }} [options]
 *   materialBalance: プレイヤーから見た駒の損得(図鑑のAI用の駒の値段の合計の差。歩=90)。形勢の一言を、何をすればよいかの方針にする。
 *   mateByChecks: 詰みの読み筋が王手の連続か(true)、王手でない手を含むか(false)、読み筋が短くて分からないか(null)。
 */
export function getCoachAdvice({
  level = 'encourage',
  score,
  moveCount = 0,
  inCheck = false,
  opponentFormations = [],
  playerFormations = [],
  advisedTopics = [],
  materialBalance = null,
  mateByChecks = null,
} = {}) {
  if (level === 'off') return null;

  if (level === 'detailed' && score?.type === 'mate' && Number.isFinite(score.value)) {
    if (score.value > 0) return mateWinAdvice(score.value, { byChecks: mateByChecks });
    if (score.value < 0) return noDefenseAdvice(score.value, { inCheck });
  }

  if (level === 'detailed') {
    const advice = formationAdvice(opponentFormations, playerFormations, advisedTopics);
    if (advice) return advice;
  }

  if (score?.type !== 'cp' || !Number.isFinite(score.value)) return null;
  if (moveCount <= 30) {
    if (score.value >= 180) return { key: 'opening-good', text: '最高の出だしだよ！' };
    if (score.value <= -180) {
      return { key: 'opening-behind', text: '少し押され気味だけど、ここから巻き返せるよ！' };
    }
    return { key: 'opening-even', text: '互角の出だしだね！ じっくり組んでいこう！' };
  } else if (moveCount <= 80) {
    const policy = situationPolicy('middle', score.value, materialBalance, 300);
    if (policy) return policy;
    if (score.value >= 300) return { key: 'middle-good', text: 'いい流れだよ！' };
    if (score.value <= -300) return { key: 'middle-behind', text: 'まだまだこれからだよ！' };
    return { key: 'middle-even', text: 'まだ互角だよ！ 焦らずいこう！' };
  }
  const policy = situationPolicy('endgame', score.value, materialBalance, 500);
  if (policy) return policy;
  if (score.value >= 500) return { key: 'endgame-good', text: '終盤は私たちのペースだよ！' };
  if (score.value <= -500) return { key: 'endgame-behind', text: '苦しい終盤だけど、最後まで諦めず探そう！' };
  return { key: 'endgame-even', text: 'ここが勝負どころ！ 慎重に読もう！' };
}
