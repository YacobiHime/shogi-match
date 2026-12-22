/**
 * 自作の定跡の分かれ(docs/design/custom-opening-design.mdの11章・14章)を、対局の手の並びに合わせる。画面と定義に依存しない。
 * 手はどれも、自分から見た先手基準(後手のときは反転した手)。
 */

/** @typedef {{ after: number, reply: string, share?: number, moves: string[] }} BranchLine */

/**
 * 相手の手が分かれの相手の手と合えば、その分かれの番号。基本の手順のままなら-1。
 * 後手番のときは、相手の初手がある分だけずれる。
 * @param {string[]} mainMoves 基本の手順(自分の手だけ)
 * @param {readonly BranchLine[]} branches
 * @param {{ ownMoves: string[], opponentMoves: string[], playerFirst?: boolean }} game
 */
export function matchedBranch(mainMoves, branches, { ownMoves, opponentMoves, playerFirst = true }) {
  return branches.findIndex((branch) => {
    if (ownMoves.length < branch.after) return false;
    if (opponentMoves[branch.after - 1 + (playerFirst ? 0 : 1)] !== branch.reply) return false;
    const played = new Set(ownMoves.slice(0, branch.after));
    return mainMoves.slice(0, branch.after).every((usi) => played.has(usi));
  });
}

/**
 * 分かれに入っているときの次の手。まだ指していない分かれの手のうち、いま指せる最初の手。
 * @param {{ moves: string[], branches: readonly BranchLine[] }} line 基本の手順と、知っている分かれ
 * @param {{ ownMoves: string[], opponentMoves: string[], playerFirst?: boolean, legal: (usi: string) => boolean }} game
 * @returns {{ inBranch: boolean, move: string }} inBranchが真でmoveが空なら、分かれを指し終えたか、もう指せない(基本の手順には戻らない)
 */
export function branchStep(line, { ownMoves, opponentMoves, playerFirst = true, legal }) {
  const index = matchedBranch(line.moves, line.branches, { ownMoves, opponentMoves, playerFirst });
  if (index < 0) return { inBranch: false, move: '' };
  const branch = line.branches[index];
  const left = [...branch.moves];
  for (const usi of ownMoves.slice(branch.after)) {
    const at = left.indexOf(usi);
    if (at >= 0) left.splice(at, 1);
  }
  return { inBranch: true, move: left.find(legal) ?? '' };
}
