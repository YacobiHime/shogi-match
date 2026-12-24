// 詰将棋解答選手権(docs/design/jantama-reference-design.mdの21章)の部門ごとの自己ベストと優勝の回数。
// 大会の選択の札でも読むので、問題のデータを読まない軽いモジュールにする。

export const TSUME_CHAMP_KEY = 'yacobihime:shogi-match:tsume-champ:v1';
/** 部門のid(tsume-champ.mjsのCHAMP_DIVISIONSと同じ並び)。 */
export const CHAMP_DIVISION_IDS = Object.freeze(['beginner', 'general', 'champion']);

/** @returns {{ runs: number, divisions: Record<string, { best: number, wins: number, played: number }> }} */
export function loadChampRecord(storage) {
  const empty = { runs: 0, divisions: {} };
  try {
    const parsed = JSON.parse(storage?.getItem(TSUME_CHAMP_KEY) ?? 'null');
    if (!parsed || typeof parsed !== 'object') return empty;
    const divisions = {};
    for (const id of CHAMP_DIVISION_IDS) {
      const item = parsed.divisions?.[id];
      if (!item) continue;
      divisions[id] = {
        best: Number.isFinite(item.best) ? item.best : 0,
        wins: Number.isFinite(item.wins) ? item.wins : 0,
        played: Number.isFinite(item.played) ? item.played : 0,
      };
    }
    return { runs: Number.isFinite(parsed.runs) ? parsed.runs : 0, divisions };
  } catch {
    return empty;
  }
}

/**
 * 終わった大会を記録に足す。newBestは自己ベストを更新したか(前の記録がないときも真)。
 * @param {ReturnType<typeof loadChampRecord>} record
 * @param {{ division: string, total: number, rank: number }} result
 */
export function noteChampResult(record, { division, total, rank }) {
  const before = record.divisions[division] ?? { best: 0, wins: 0, played: 0 };
  const newBest = before.played === 0 || total > before.best;
  const item = { best: Math.max(before.best, total), wins: before.wins + (rank === 1 ? 1 : 0), played: before.played + 1 };
  return { record: { runs: record.runs + 1, divisions: { ...record.divisions, [division]: item } }, newBest, before };
}

export function saveChampRecord(storage, record) {
  try {
    storage?.setItem(TSUME_CHAMP_KEY, JSON.stringify(record));
  } catch {
    // 保存できない環境では、その場かぎり。
  }
}

/** 札の記録(いちばん上の部門)。まだ出ていなければ空(持ち味はplay-traits.mjs)。 */
export function champCardNote(record) {
  const labels = { beginner: '初級戦', general: '一般戦', champion: 'チャンピオン戦' };
  const top = [...CHAMP_DIVISION_IDS].reverse().find((id) => record.divisions[id]);
  if (!top) return '';
  const item = record.divisions[top];
  return item.wins ? `${labels[top]} 優勝${item.wins}回` : `${labels[top]} 最高${item.best}点`;
}

const DIVISION_LABELS = Object.freeze({ beginner: '初級戦', general: '一般戦', champion: 'チャンピオン戦' });
/** 称号の重さ(player-profile.mjsのrank)。所属を上書きしないよう、大会の優勝(団体戦8・9)より軽くする。 */
const TITLE_RANKS = Object.freeze({ beginner: 2, general: 4, champion: 7 });

/**
 * 部門の優勝の称号(21-7)。優勝したことがなければnull。
 * @param {string} division
 * @param {number} wins 通算の優勝の回数
 */
export function champTitle(division, wins) {
  const label = DIVISION_LABELS[division];
  if (!label || !(wins > 0)) return null;
  return {
    id: `tsume-champ-${division}`,
    label: `詰将棋選手権${label}優勝`,
    detail: `詰将棋解答選手権の${label}で優勝（通算${wins}回）`,
    rank: TITLE_RANKS[division],
  };
}

/** 記録にある部門の称号をすべて(記録を消したあとや、前の版で優勝していた人に渡し直す)。 */
export function champTitles(record) {
  return CHAMP_DIVISION_IDS.map((id) => champTitle(id, record?.divisions?.[id]?.wins ?? 0)).filter(Boolean);
}

/** やこびノートの「大会」の札の行。出た部門だけ、上の部門から。 */
export function champNoteRows(record) {
  return [...CHAMP_DIVISION_IDS].reverse()
    .filter((id) => record?.divisions?.[id]?.played)
    .map((id) => ({ id, label: DIVISION_LABELS[id], ...record.divisions[id] }));
}

/** 決め手の演出「雷」の解放に数える優勝(9手以上の詰将棋が出る一般戦とチャンピオン戦。finish-effects.mjs)。 */
export function longMateWins(record) {
  return (record?.divisions?.general?.wins ?? 0) + (record?.divisions?.champion?.wins ?? 0);
}
