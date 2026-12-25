/**
 * 1局のあいだに数えている物(組んだ囲いと戦法・手筋・神の一手・使えた教室のコツ・相棒の王手の一言・相手の特徴が出た手・相手の研究の当たり外れ)の控え。
 * 対局の保存に入れ、リロードや中断のあとも続きから数える。画面に依存しない。
 */

/**
 * @typedef {{ ply: number, kind: string, traits: string[] }} CpuMoveNote
 * @typedef {{ formations: string[], tesuji: string[], godMoves: number, tips: { id: string, short: string }[], partnerCheck: boolean, cpuMoves: CpuMoveNote[], study: any }} MatchTally
 */

const names = (value) => (Array.isArray(value) ? [...new Set(value.filter((item) => typeof item === 'string' && item && item.length <= 40))].slice(0, 100) : []);

/**
 * 保存に入れる形。
 * @param {{ formations: Iterable<string>, tesuji: Iterable<string>, godMoves: number, tips: readonly { id: string, short: string }[], partnerCheck: boolean, cpuMoves?: readonly CpuMoveNote[], study?: any }} now
 * @returns {MatchTally}
 */
export function tallySnapshot({ formations, tesuji, godMoves, tips, partnerCheck, cpuMoves = [], study = null }) {
  return { formations: [...formations], tesuji: [...tesuji], godMoves, tips: tips.map(({ id, short }) => ({ id, short })), partnerCheck, cpuMoves: [...cpuMoves], study };
}

/**
 * 保存した対局から戻す。控えのない古い保存や壊れた値は、まだ数えていない対局として扱う。
 * @param {unknown} value
 * @param {number} plies 戻した手数(神の一手の数は、これより多くならない)
 * @returns {MatchTally}
 */
export function restoreTally(value, plies) {
  const saved = value && typeof value === 'object' ? /** @type {Record<string, any>} */ (value) : {};
  /** @type {Map<string, { id: string, short: string }>} */
  const tips = new Map();
  for (const tip of Array.isArray(saved.tips) ? saved.tips : []) {
    if (typeof tip?.id === 'string' && typeof tip.short === 'string') tips.set(tip.id, { id: tip.id, short: tip.short });
  }
  return {
    formations: names(saved.formations),
    tesuji: names(saved.tesuji),
    godMoves: Number.isInteger(saved.godMoves) && saved.godMoves > 0 ? Math.min(saved.godMoves, plies) : 0,
    tips: [...tips.values()],
    partnerCheck: saved.partnerCheck === true,
    cpuMoves: (Array.isArray(saved.cpuMoves) ? saved.cpuMoves : [])
      .filter((move) => Number.isInteger(move?.ply) && move.ply >= 0 && move.ply < plies && typeof move.kind === 'string')
      .map(({ ply, kind, traits }) => ({ ply, kind, traits: names(traits) })),
    // 中身の形は、読むところ(events/opponent-memory.mjsのrepairStudy)で確かめる。
    study: saved.study && typeof saved.study === 'object' ? saved.study : null,
  };
}
