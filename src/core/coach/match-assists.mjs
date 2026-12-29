import shogiLib from '../vendor/shogi.esm.js';

const { Shogi, kindToString } = shogiLib;
const RANK_KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DROP_KINDS = {
  P: 'FU', L: 'KY', N: 'KE', S: 'GI', G: 'KI', B: 'KA', R: 'HI',
};
const USI_MOVE_PATTERN = /^(?:[1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/;

/** エンジンの探索結果から、順位付きのヒント候補を取得する。 */
export function getHintMoves(searchResult, limit = 3) {
  if (!searchResult || typeof searchResult !== 'object') {
    throw new Error('ヒントの探索結果が不正です');
  }
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error('ヒントの候補数は1以上の整数にしてください');
  }

  const candidates = Array.isArray(searchResult.candidates)
    ? searchResult.candidates.filter((candidate) => (
      Number.isInteger(candidate?.rank)
      && candidate.rank >= 1
      && candidate.rank <= limit
      && typeof candidate.move === 'string'
      && candidate.move.length > 0
    ))
    : [];
  if (!candidates.some((candidate) => candidate.rank === 1)
    && typeof searchResult.move === 'string' && searchResult.move.length > 0) {
    candidates.push({ rank: 1, move: searchResult.move });
  }

  const seenRanks = new Set();
  const seenMoves = new Set();
  const moves = candidates
    .sort((left, right) => left.rank - right.rank)
    .filter((candidate) => {
      if (seenRanks.has(candidate.rank) || seenMoves.has(candidate.move)) return false;
      seenRanks.add(candidate.rank);
      seenMoves.add(candidate.move);
      return true;
    })
    .map(({ rank, move, score }) => ({ rank, move, score }));
  if (moves.length === 0) {
    throw new Error('ヒントの指し手を取得できませんでした');
  }
  return moves;
}

/** 3つの評価がどれも評価値(cp)なら、fromからの差をtoに足す。詰みの絡む評価はそのまま返す。 */
function shiftScore(score, from, to) {
  if (score?.type === 'cp' && from?.type === 'cp' && to?.type === 'cp') {
    return { type: 'cp', value: to.value + (score.value - from.value) };
  }
  return score;
}

/**
 * MultiPVの候補を、同じ物差しで比べられる形にそろえる。
 * 探索を止めると、エンジンは読み直した1番目だけを新しい深さで出し、2番目からは1つ浅い古い値を出し直す。
 * そのままだと、1番目(最善手)より評価値の高い候補が混じり、言葉の最善手と矢印の「最善」が食い違う。
 * - 最善手は、いちばん深く読んだ1番目のまま変えない。
 * - 浅い候補が混じったら、すべての順位を同じ深さで読み終えた組(completed)の候補に置き換え、最善手との差をその組の中で測る。
 *   その組の1番目が今の最善手と違う(深く読んで最善手が変わった)ときは、浅い候補を出さない。
 * - 最後に、最善手より評価の高い候補を外す。
 * @template {{ rank: number, move: string, depth?: number, score?: { type: string, value: number } }} T
 * @param {readonly T[]} candidates
 * @param {readonly T[]} [completed]
 * @returns {T[]}
 */
export function settleMultiPvCandidates(candidates = [], completed = []) {
  const best = candidates.find((candidate) => candidate?.rank === 1);
  if (!best) return [...candidates];
  const others = candidates.filter((candidate) => candidate !== best && candidate.move !== best.move);
  const sameDepth = (candidate) => (
    candidate.depth === undefined || best.depth === undefined || candidate.depth >= best.depth
  );
  let alternatives = others;
  if (!others.every(sameDepth)) {
    const anchor = completed.find((candidate) => candidate?.rank === 1);
    alternatives = anchor && anchor.move === best.move
      ? completed
        .filter((candidate) => candidate.rank !== 1 && candidate.move !== best.move)
        .map((candidate) => ({ ...candidate, score: shiftScore(candidate.score, anchor.score, best.score) }))
      : others.filter(sameDepth);
  }
  const bestValue = hintScoreForArrow(best.score);
  return [best, ...alternatives
    .filter((candidate) => {
      const value = hintScoreForArrow(candidate.score);
      return value === undefined || bestValue === undefined || value <= bestValue;
    })
    .sort((left, right) => left.rank - right.rank)]
    .map((candidate, index) => ({ ...candidate, rank: index + 1 }));
}

/**
 * 閃きの一言。最善手が詰みの手なら、何手で詰むかと、王手でない手なら受けが無くなることを添える。
 * 負けの詰み(どう指しても詰まされる)なら、いちばん長く粘れる手だと言って励ます。
 * @param {{ moveText: string, score?: { type: string, value: number } | null, givesCheck?: boolean, byChecks?: boolean | null }} options
 *   score: 最善手の評価(手番側=プレイヤーから見た値)。byChecks: 詰みの読み筋が王手の連続か(分からなければnull)。
 */
export function hintMoveText({ moveText, score = null, givesCheck = false, byChecks = null }) {
  const head = `一番いい手は${moveText}だよ！`;
  if (score?.type !== 'mate' || !Number.isFinite(score.value) || score.value === 0) return head;
  const plies = Math.abs(score.value);
  if (score.value < 0) return `${head} 受けはないけど一番長く粘れるよ！ 最後まで諦めないで！`;
  if (plies === 1) return `${head} これで詰みだー！`;
  if (byChecks === true) return `${head} ${plies}手詰めが見えるよ！`;
  if (!givesCheck) return `${head} 王手じゃないけど相手は受けなしだよ！ ${plies}手で詰むよ！`;
  return `${head} ${plies}手で寄せ切れるよ！`;
}

/** 従来どおり最善手だけ必要な呼び出し向け。 */
export function getHintMove(searchResult) {
  return getHintMoves(searchResult, 1)[0].move;
}

function formatDestination(square) {
  const file = square[0];
  const rank = RANK_KANJI[square.charCodeAt(1) - 'a'.charCodeAt(0)];
  return `${file}${rank}`;
}

function formatMoveInPosition(usiMove, shogi) {
  if (usiMove === 'resign') return '投了';
  if (usiMove === 'win') return '入玉宣言';
  const drop = usiMove.match(/^([PLNSGBR])\*([1-9][a-i])$/);
  if (drop) return `${formatDestination(drop[2])}${kindToString(DROP_KINDS[drop[1]])}打`;
  const move = usiMove.match(/^([1-9][a-i])([1-9][a-i])(\+)?$/);
  if (move) {
    const piece = shogi.get(Number(move[1][0]), move[1].charCodeAt(1) - 96);
    if (!piece) throw new Error(`ヒントの移動元に駒がありません: ${move[1]}`);
    return `${formatDestination(move[2])}${kindToString(piece.kind)}${move[3] ? '成' : ''}`;
  }
  return usiMove;
}

function applyUsiMove(shogi, usiMove) {
  const drop = usiMove.match(/^([PLNSGBR])\*([1-9])([a-i])$/);
  if (drop) {
    shogi.drop(Number(drop[2]), drop[3].charCodeAt(0) - 96, DROP_KINDS[drop[1]]);
    return;
  }
  const move = usiMove.match(/^([1-9])([a-i])([1-9])([a-i])(\+)?$/);
  if (!move) throw new Error(`読み筋の指し手が不正です: ${usiMove}`);
  shogi.move(
    Number(move[1]), move[2].charCodeAt(0) - 96,
    Number(move[3]), move[4].charCodeAt(0) - 96,
    Boolean(move[5])
  );
}

function positionFromSfen(sfen) {
  if (typeof sfen !== 'string' || sfen.length === 0) {
    throw new Error('ヒントの駒名を表示するには局面情報が必要です');
  }
  const shogi = new Shogi();
  shogi.initializeFromSFENString(sfen);
  return shogi;
}

/** USI形式の指し手を「5二銀」のような日本語表記にする。 */
export function formatHintMove(usiMove, sfen) {
  return formatMoveInPosition(usiMove, positionFromSfen(sfen));
}

const SPOKEN_PIECE_NAMES = {
  FU: '歩', KY: '香車', KE: '桂馬', GI: '銀', KI: '金', KA: '角', HI: '飛車', OU: '玉',
  TO: 'と金', NY: '成香', NK: '成桂', NG: '成銀', UM: '馬', RY: '龍',
};

/** 閃きで読み上げる「5三飛車成」のような、駒名を略さない表記にする。 */
export function formatSpokenMove(usiMove, sfen) {
  const drop = usiMove.match(/^([PLNSGBR])\*([1-9][a-i])$/);
  if (drop) return `${formatDestination(drop[2])}${SPOKEN_PIECE_NAMES[DROP_KINDS[drop[1]]]}打`;
  const move = usiMove.match(/^([1-9][a-i])([1-9][a-i])(\+)?$/);
  if (!move) return formatHintMove(usiMove, sfen);
  const piece = positionFromSfen(sfen).get(Number(move[1][0]), move[1].charCodeAt(1) - 96);
  if (!piece) throw new Error(`ヒントの移動元に駒がありません: ${move[1]}`);
  const name = SPOKEN_PIECE_NAMES[piece.kind] ?? kindToString(piece.kind);
  return `${formatDestination(move[2])}${name}${move[3] ? '成' : ''}`;
}

/** PVを局面へ順に適用しながら、日本語の読み筋へ変換する。 */
export function formatHintPrincipalVariation(usiMoves, sfen, limit = 6) {
  if (!Array.isArray(usiMoves) || !Number.isInteger(limit) || limit < 1) return '';
  const shogi = positionFromSfen(sfen);
  const formatted = [];
  for (const usiMove of usiMoves.slice(0, limit)) {
    if (typeof usiMove !== 'string' || !USI_MOVE_PATTERN.test(usiMove)) break;
    try {
      formatted.push(formatMoveInPosition(usiMove, shogi));
      applyUsiMove(shogi, usiMove);
    } catch {
      break;
    }
  }
  return formatted.join(' → ');
}

/** USIの評価値をプレイヤー向けに読みやすくする。 */
export function formatHintEvaluation(score) {
  if (!score || !['cp', 'mate'].includes(score.type) || !Number.isFinite(score.value)) {
    return '評価値 —';
  }
  if (score.type === 'mate') {
    if (score.value > 0) return `評価値 詰み${score.value}手`;
    if (score.value < 0) return `評価値 被詰み${Math.abs(score.value)}手`;
    return '評価値 詰み';
  }
  const value = score.value / 100;
  return `評価値 ${value >= 0 ? '+' : ''}${value.toFixed(2)}`;
}

/** エンジン評価を、矢印の比較に使う手番側視点の整数値へ変換する。 */
export function hintScoreForArrow(score) {
  if (!score || !['cp', 'mate'].includes(score.type) || !Number.isFinite(score.value)) {
    return undefined;
  }
  if (score.type === 'cp') return Math.trunc(score.value);
  // 詰みは通常評価より常に優先し、短い詰みほど高く、被詰みは長いほど高く扱う。
  if (score.value > 0) return 100000 - score.value;
  if (score.value < 0) return -100000 + Math.abs(score.value);
  return 100000;
}

/** 通常対局の強さ設定とは独立した、端末負荷を抑えた閃き専用探索設定。 */
export function getHintSearchSettings(mobile = false) {
  return mobile
    ? { nodes: 300000, maxTimeMs: 6000, multiPv: 3 }
    : { nodes: 1000000, maxTimeMs: 10000, multiPv: 3 };
}

/** 閃きと同じ探索内で、最善手との差を着手評価へ再利用する。 */
export function hintMoveAssessment(candidates = [], move = '') {
  const best = candidates.find((candidate) => candidate?.rank === 1);
  const selected = candidates.find((candidate) => candidate?.move === move);
  if (!best?.score || !selected?.score) return null;
  return {
    beforeScore: best.score,
    afterScore: selected.score,
  };
}

/**
 * 悪手・見逃しの判定に使う、着手の前後の評価値(どちらもプレイヤー視点)。
 * 閃きの候補を指したときは、閃きの1回の探索の中の評価値どうしで比べる(深さの違う読みを混ぜると、
 * 最善手でも「悪手」になる)。悪手判定の読みの最善手(着手前の読み筋の1手目)を指したときは、損は0とする。
 * 着手後の局面を同じ深さで読み直すと、最善手の続き(捨て駒の後の取り返しなど)が読みの外に出て、評価が下がって見えるため。
 * @param {{ judged?: { before: any, after: any, beforePv?: string[] } | null, hint?: { beforeScore: any, afterScore: any } | null, playedUsi?: string }} options
 * @returns {{ before: any, after: any, source: 'hint' | 'best' | 'judge' } | null}
 */
export function judgedMoveScores({ judged = null, hint = null, playedUsi = '' }) {
  if (hint?.beforeScore && hint?.afterScore) return { before: hint.beforeScore, after: hint.afterScore, source: 'hint' };
  if (!judged?.before || !judged?.after) return null;
  if (playedUsi && judged.beforePv?.[0] === playedUsi) return { before: judged.before, after: judged.before, source: 'best' };
  return { before: judged.before, after: judged.after, source: 'judge' };
}

/**
 * 長考中の助言は閃きと同じ探索条件を使う。
 * 同一局面の解析結果をキャッシュで共有し、推奨する最善手を食い違わせない。
 */
export function getIdleCoachSearchSettings(mobile = false) {
  return getHintSearchSettings(mobile);
}

/**
 * 悪手判定の読み。プレイヤーの着手の前後の局面を、同じ深さで読んで評価値を比べる。
 * 悪手(500点以上の損)と大悪手(1000点以上の損)を見分けられるよう、CPU本体の探索(低いレベルでは数十局面)
 * よりずっと深く読む。着手後の局面は、相手の思考時間としてCPUの探索の直前に読む。
 */
export function getMoveJudgeSearchSettings(mobile = false) {
  return mobile
    ? { nodes: 100000, maxTimeMs: 2000 }
    : { nodes: 200000, maxTimeMs: 2000 };
}

/**
 * 強い人がまず選ばない手を指したときだけ、人が指しそうな手と並べて読む(神の一手の判定。docs/design/magic-move-design.mdの11章)。
 * 1局に1回あるかないかなので、悪手判定と同じく、相手の思考時間として読む。
 */
export function getRareMoveSearchSettings(mobile = false) {
  return mobile
    ? { nodes: 200000, maxTimeMs: 1500 }
    : { nodes: 500000, maxTimeMs: 1500 };
}

/** 戦法完成後の自動3候補。メインスレッドを止めない短時間探索に限定する。 */
export function getOpeningFollowupSearchSettings(mobile = false) {
  return mobile
    ? { nodes: 6000, maxTimeMs: 300, multiPv: 3 }
    : { nodes: 12000, maxTimeMs: 500, multiPv: 3 };
}

/** 形作り中の予定手を毎手安全確認する、描画を妨げない短時間探索設定。 */
export function getOpeningGuideSafetySearchSettings(mobile = false) {
  return mobile
    ? {
        nodes: 4000, maxTimeMs: 250, multiPv: 4,
        forcedNodes: 2000, forcedMaxTimeMs: 150,
      }
    : {
        nodes: 8000, maxTimeMs: 400, multiPv: 4,
        forcedNodes: 4000, forcedMaxTimeMs: 200,
      };
}

/**
 * 好手・神の一手を判定する手番開始時の解析。浅い読みで見えない最善手かを比べるため、
 * 極短時間の浅い探索と、次善手との差を測る短時間探索を1回ずつ行う。
 */
export function getPraiseBaselineSearchSettings(mobile = false) {
  return mobile
    ? {
        shallow: { nodes: 600, maxTimeMs: 100, multiPv: 3 },
        deep: { nodes: 10000, maxTimeMs: 450, multiPv: 2 },
      }
    : {
        shallow: { nodes: 1200, maxTimeMs: 150, multiPv: 3 },
        deep: { nodes: 20000, maxTimeMs: 700, multiPv: 2 },
      };
}

/** 7手以内の連続王手詰みを通常探索で確認する短時間予算。 */
export function getMateCheckSearchSettings(mobile = false) {
  return mobile
    ? { nodes: 15000, maxTimeMs: 250 }
    : { nodes: 30000, maxTimeMs: 150 };
}

function validateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot.sfen !== 'string'
    || !Number.isInteger(snapshot.moveHistoryLength) || snapshot.moveHistoryLength < 0
    || !Number.isInteger(snapshot.repetitionLength) || snapshot.repetitionLength < 1) {
    throw new Error('待った用の局面履歴が不正です');
  }
  return { ...snapshot };
}

/** プレイヤーの手番開始時点の局面を保存する。 */
export class TurnHistory {
  constructor(initialSnapshot) {
    this.snapshots = [validateSnapshot(initialSnapshot)];
  }

  record(snapshot) {
    this.snapshots.push(validateSnapshot(snapshot));
  }

  canUndo() {
    return this.snapshots.length > 1;
  }

  undo() {
    if (!this.canUndo()) return null;
    this.snapshots.pop();
    return { ...this.snapshots.at(-1) };
  }
}
