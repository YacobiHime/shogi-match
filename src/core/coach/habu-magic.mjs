/**
 * 羽生マジックの判定(docs/design/magic-move-design.mdの9-5・10章)。画面には依存しない。
 *
 * 「普通に考えて悪手や疑問手なのに、なぜか形勢が良くなる妙手」を選ぶ。すべてを満たす手だけ。
 * 1. 強い人でもほとんど選ばない(MAGIC_PROBABILITY未満)。
 * 2. AIの読みでは疑問手か悪手(評価値の損がMAGIC_MIN_LOSS以上)。ただし大きく負けにする手は除く。
 * 3. そのあと11手以内に、相手が大きく間違えて、指す前よりも良い「勝ち」の形勢になる。
 * 4. 相手のその間違いは、強い人でも自然に選ぶ手(MAGIC_SLIP_PROBABILITY以上)。相手のただのうっかりは数えない。
 * 5. そのあいだに、自分がもう一度大きく間違えていない(お互いに悪手を返し合っただけの手を除く)。
 *
 * 名前は、指した手ではなく、形勢が良くなった手(revealPly)のところで明かす(D:2-2 溜めと解放)。
 */
export const HABU_MAGIC_NAME = "羽生マジック";
export const MAGIC_PROBABILITY = 0.05;
/** 棋譜解析の「疑問手」と同じ損。 */
export const MAGIC_MIN_LOSS = 300;
/** 指した手で落とす勝率の上限(ポイント)。これより大きい損は、ただの大悪手とする。 */
export const MAGIC_MAX_DROP = 40;
export const MAGIC_SLIP_PROBABILITY = 0.1;
/** 相手の間違いで上がる勝率の下限(ポイント)。 */
export const MAGIC_MIN_SWING = 15;
/** 形勢が良くなったあとの勝率の下限と、指す前からの上がり幅の下限。 */
export const MAGIC_WINNING_RATE = 65;
export const MAGIC_MIN_RISE = 10;
/** 自分の間違いと数える、勝率の下がり方の下限(ポイント)。負けの局面では評価値が大きく揺れるので、勝率も見る。 */
export const MAGIC_OWN_SLIP_DROP = 5;
/**
 * 浅い読みで候補を選ぶときの、ゆるめた条件。読みのぶれで漏らさず、深く読み直してから上の条件で決める。
 * lateは、相手が間違えたことに浅い読みが気づかず、次の自分の手のあとで初めて気づく形も拾う(長い詰みが生まれた手)。
 */
export const MAGIC_LOOSE = Object.freeze({ minLoss: 150, maxDrop: 55, minSwing: 8, winningRate: 55, minRise: 3, ownSlipDrop: 15, late: true });
const MAGIC_STRICT = Object.freeze({
  minLoss: MAGIC_MIN_LOSS, maxDrop: MAGIC_MAX_DROP, minSwing: MAGIC_MIN_SWING,
  winningRate: MAGIC_WINNING_RATE, minRise: MAGIC_MIN_RISE, ownSlipDrop: MAGIC_OWN_SLIP_DROP, late: false,
});
/** 指したあと、相手の間違いを待つ手数。 */
export const MAGIC_WINDOW = 11;
/** 棋譜解析で羽生マジックと表示する1局あたりの上限。 */
export const HABU_MAGIC_LIMIT = 1;

/**
 * 形だけの下調べ(条件2・3・5)。人の確率は見ない。
 * @param {number} ply 調べる手の手数
 * @param {(ply: number) => { loss: number, beforeRate: number, afterRate: number } | null | undefined} factsAt
 *   その手を指した側から見た、評価値の損と、指す前と後の勝率(0〜100)
 * @param {typeof MAGIC_STRICT} [limits] 条件の値。候補を選ぶときはMAGIC_LOOSE
 * @returns {{ drop: number, slips: { ply: number, swing: number, rate: number }[] } | null} slipsは相手の間違いの候補(早い順)
 */
export function magicShape(ply, factsAt, limits = MAGIC_STRICT) {
  const own = factsAt(ply);
  if (!own || own.loss < limits.minLoss) return null;
  const drop = own.beforeRate - own.afterRate;
  if (drop > limits.maxDrop) return null;
  const slips = [];
  for (let at = ply + 1; at <= ply + MAGIC_WINDOW; at += 2) {
    // 相手の手の前に、自分がまた大きく間違えていたら、そこまで。
    const again = at > ply + 1 ? factsAt(at - 1) : null;
    if (again && again.loss >= limits.minLoss && again.beforeRate - again.afterRate >= limits.ownSlipDrop) break;
    const reply = factsAt(at);
    if (!reply) continue;
    const seen = 100 - reply.afterRate;
    const next = limits.late ? factsAt(at + 1)?.afterRate ?? seen : seen;
    const rate = Math.max(seen, next);
    const swing = rate - (100 - reply.beforeRate);
    if ((reply.loss >= limits.minLoss || next > seen) && swing >= limits.minSwing
      && rate >= limits.winningRate && rate >= own.beforeRate + limits.minRise) slips.push({ ply: at, swing, rate });
  }
  return slips.length ? { drop, slips } : null;
}

/**
 * 羽生マジックか。probabilityAtは、強い人がその手数の手を選ぶ確率(分からなければundefined)。
 * @param {number} ply
 * @param {(ply: number) => { loss: number, beforeRate: number, afterRate: number } | null | undefined} factsAt
 * @param {(ply: number) => number | undefined} probabilityAt
 * @param {typeof MAGIC_STRICT} [limits]
 */
export function judgeHabuMagic(ply, factsAt, probabilityAt, limits = MAGIC_STRICT) {
  const probability = probabilityAt(ply);
  if (!(probability < MAGIC_PROBABILITY)) return null;
  const slip = magicShape(ply, factsAt, limits)?.slips.find(({ ply: at }) => probabilityAt(at) >= MAGIC_SLIP_PROBABILITY);
  if (!slip) return null;
  return { probability, revealPly: slip.ply, slipProbability: probabilityAt(slip.ply), swing: slip.swing, rate: slip.rate };
}

/**
 * 予測で決めた神の一手と羽生マジックの、なぜそう呼ぶかの短い説明。ほかの手では空文字。
 * @param {{ kind?: string, probability?: number, unseen?: boolean, revealPly?: number } | null | undefined} annotation
 */
export function humanMoveNote(annotation) {
  if (!Number.isFinite(annotation?.probability)) return "";
  const rarity = `強い人でも、選ぶ人は${rarityText(annotation.probability)}手`;
  if (annotation.kind === "magic") return `${rarity}。AIの読みでは損なのに、${annotation.revealPly}手目で形勢が良くなった`;
  if (annotation.kind === "brilliant") return annotation.unseen ? `${rarity}。AIも、軽く読んだだけでは見落とした` : rarity;
  return "";
}

/** 「100人に1人未満」のような、選ぶ人の少なさの言い方。予測は目安なので、細かい数字は出さない。 */
export function rarityText(probability) {
  if (!Number.isFinite(probability)) return "";
  if (probability < 0.0001) return "1万人に1人もいない";
  if (probability < 0.001) return "1000人に1人もいない";
  if (probability < 0.01) return "100人に1人もいない";
  return `100人に${Math.max(1, Math.round(probability * 100))}人くらいの`;
}
