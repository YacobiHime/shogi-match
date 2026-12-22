import { readFile } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';
import { appendUsiMove, createGameRecord } from '../../board/game-state.ts';
import {
  createFormationState,
  detectFormationSnapshot,
  formationNamesFromState,
  preferSpecificFormationNames,
  updateFormationState,
} from './formation-tracker.mjs';
import { mirrorUsiMove, OPENING_CASTLES, OPENING_STRATEGIES } from './opening-guide.mjs';

const master = JSON.parse(await readFile(
  new URL('../../data/hiragana_suisho_formations.json', import.meta.url),
  'utf8',
));

function sfenForCompletionSquares(squares, color = 'black') {
  const pieces = new Map();
  for (const [blackSquare, kind] of squares) {
    const square = color === 'white' ? mirrorUsiMove(blackSquare) : blackSquare;
    pieces.set(square, color === 'black' ? kind : kind.toLowerCase());
  }
  const ranks = [];
  for (let rank = 1; rank <= 9; rank += 1) {
    let empty = 0;
    let encoded = '';
    for (let file = 9; file >= 1; file -= 1) {
      const piece = pieces.get(`${file}${String.fromCharCode(96 + rank)}`);
      if (!piece) {
        empty += 1;
      } else {
        if (empty) encoded += empty;
        empty = 0;
        encoded += piece;
      }
    }
    ranks.push(encoded + (empty || ''));
  }
  return `${ranks.join('/')} b - 1`;
}

describe('戦型の役割別追跡', () => {
  test.each(['black', 'white'])('角交換前に角換わり腰掛け銀を完成扱いしない: %s', (color) => {
    const definition = OPENING_STRATEGIES.find(({ id }) => id === 'kakugawari-koshikake-gin');
    const sfen = sfenForCompletionSquares(definition.completionSquares, color);
    const snapshot = detectFormationSnapshot(sfen, master);
    expect(snapshot[color].tactics).not.toContain(definition.label);
  });

  test.each(['black', 'white'])('1升だけの完成形で嬉野流を検出しない: %s', (color) => {
    const definition = OPENING_STRATEGIES.find(({ id }) => id === 'ureshino');
    const sfen = sfenForCompletionSquares(definition.completionSquares, color);
    const snapshot = detectFormationSnapshot(sfen, master);
    expect(snapshot[color].tactics).not.toContain(definition.label);
  });
  test('一手損角換わりを後手側だけへ表示する', () => {
    const record = createGameRecord();
    for (const move of ['7g7f', '3c3d', '2g2f', '2b8h+', '7i8h']) {
      expect(appendUsiMove(record, move)).toBe(true);
    }
    const state = updateFormationState(
      createFormationState(),
      detectFormationSnapshot(record.position.sfen, master),
    );
    expect(formationNamesFromState(state, 'black')).not.toContain('一手損角換わり');
    expect(formationNamesFromState(state, 'white')).toContain('一手損角換わり');
  });

  test('四間飛車を指した側だけへ割り当てる', () => {
    const record = createGameRecord();
    expect(appendUsiMove(record, '2h6h')).toBe(true);
    const snapshot = detectFormationSnapshot(record.position.sfen, master);
    expect(snapshot.black.rook).toBe('四間飛車');
    expect(snapshot.white.rook).toBe('');
  });

  test('連盟美濃を先手・後手それぞれの囲いとして割り当てる', () => {
    const sente = '4k4/9/9/9/9/9/4PPPPP/5G1K1/4G1SNL b - 1';
    const gote = 'lns1g4/1k1g5/ppppp4/9/9/9/9/9/4K4 b - 1';
    expect(detectFormationSnapshot(sente, master).black.castle).toBe('連盟美濃');
    expect(detectFormationSnapshot(gote, master).white.castle).toBe('連盟美濃');
  });

  test('後手専用の2手目3二飛戦法を元盤面から判定する', () => {
    const record = createGameRecord();
    for (const move of ['7g7f', '8b3b']) expect(appendUsiMove(record, move)).toBe(true);
    const snapshot = detectFormationSnapshot(record.position.sfen, master);
    expect(snapshot.white.tactics).toContain('2手目3二飛戦法');
    expect(snapshot.black.tactics).not.toContain('2手目3二飛戦法');
  });

  test('やばボーズ流の4三銀・3二金・4二飛型を先後とも判定する', () => {
    const sente = '9/9/9/9/9/9/2GS5/3R5/4K4 b Bb 1';
    const gote = '4k4/5r3/5sg2/9/9/9/9/9/9 w bB 1';
    expect(detectFormationSnapshot(sente, master).black.tactics).toContain('やばボーズ流');
    expect(detectFormationSnapshot(gote, master).white.tactics).toContain('やばボーズ流');
  });

  test('補助の横歩取り完成形を標準局面以外でも判定する', () => {
    const sfen = '9/9/9/6R2/9/6P2/9/9/9 b - 1';
    expect(detectFormationSnapshot(sfen, master).battle).toBe('横歩取り');
  });

  test.each(OPENING_CASTLES)(
    '補助で完成扱いの囲い $label を先後とも判定する',
    (castle) => {
      const squares = castle.completionVariants?.[0] ?? castle.completionSquares;
      expect(squares, `${castle.label} の完成形`).toBeTruthy();
      expect(detectFormationSnapshot(sfenForCompletionSquares(squares), master).black.castle)
        .toBe(castle.label);
      expect(detectFormationSnapshot(sfenForCompletionSquares(squares, 'white'), master).white.castle)
        .toBe(castle.label);
    },
  );

  test('基本戦型と飛車位置系は最初の判定を保持する', () => {
    const initial = createFormationState();
    const first = updateFormationState(initial, {
      battle: '角換わり',
      black: { rook: '四間飛車', castle: '', tactics: [] },
      white: { rook: '', castle: '', tactics: [] },
    });
    const later = updateFormationState(first, {
      battle: '矢倉',
      black: { rook: '三間飛車', castle: '', tactics: [] },
      white: { rook: '', castle: '', tactics: [] },
    });
    expect(later.battle).toBe('角換わり');
    expect(later.black.rook).toBe('四間飛車');
  });

  test('囲いは現在形へ更新し、作戦は重複なく蓄積する', () => {
    const first = updateFormationState(createFormationState(), {
      battle: '',
      black: { rook: '', castle: '片美濃', tactics: ['棒銀'] },
      white: { rook: '', castle: '', tactics: [] },
    });
    const later = updateFormationState(first, {
      battle: '',
      black: { rook: '', castle: '銀冠', tactics: ['棒銀', '腰掛け銀'] },
      white: { rook: '', castle: '', tactics: [] },
    });
    expect(later.black.castle).toBe('銀冠');
    expect(later.black.tactics).toEqual(['棒銀', '腰掛け銀']);
  });

  test('件数制限は保存後の表示時だけ適用する', () => {
    const state = updateFormationState(createFormationState(), {
      battle: '角換わり',
      black: { rook: '', castle: '銀冠', tactics: ['棒銀', '早繰り銀', '腰掛け銀'] },
      white: { rook: '', castle: '', tactics: [] },
    });
    expect(state.black.tactics).toHaveLength(3);
    expect(formationNamesFromState(state, 'black', 3)).toHaveLength(3);
  });

  test.each([
    [['中飛車', 'ゴキゲン中飛車'], ['ゴキゲン中飛車']],
    [['四間飛車', 'ノーマル四間飛車'], ['ノーマル四間飛車']],
    [['四間飛車', 'ノーマル四間飛車', '藤井システム'], ['藤井システム']],
    [['三間飛車', '石田流'], ['石田流']],
    [['向かい飛車', 'ダイレクト向かい飛車'], ['ダイレクト向かい飛車']],
    [['角換わり', '角換わり29手目基本図'], ['角換わり29手目基本図']],
    [['横歩取り', '横歩取り青野流'], ['横歩取り青野流']],
    [['相掛かり', 'AlphaZero流相掛かり'], ['AlphaZero流相掛かり']],
    [['矢倉', '金矢倉'], ['金矢倉']],
    [['鬼殺し', '三間飛車', '早石田'], ['鬼殺し']],
    [['やばボーズ流', '角交換四間飛車', '四間飛車'], ['やばボーズ流']],
  ])('具体的な派生戦型があれば一般名を隠す: %j', (names, expected) => {
    expect(preferSpecificFormationNames(names)).toEqual(expected);
  });

  test('親子関係のない戦型や作戦は残す', () => {
    expect(preferSpecificFormationNames(['角換わり', '棒銀', '腰掛け銀']))
      .toEqual(['角換わり', '棒銀', '腰掛け銀']);
  });
});

describe('石田流(docs/design/formation-detect-design.mdの18章)', async () => {
  const { Position } = await import('tsshogi');
  const { formationMove } = await import('./formation-tracker.mjs');
  const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';
  /** 手順を指して、その側の名前(盤の札の並び)。 */
  function namesAfter(moves, color) {
    const position = Position.newBySFEN(START);
    let state = createFormationState();
    moves.split(' ').forEach((usi, index) => {
      position.doMove(position.createMoveByUSI(usi));
      state = updateFormationState(state, detectFormationSnapshot(position.sfen, master), formationMove(position.sfen, index + 1));
    });
    return formationNamesFromState(state, color);
  }

  test('早石田から7六飛に組むと、早石田でなく石田流と見せる', () => {
    const names = namesAfter('7g7f 3c3d 7f7e 8c8d 2h7h 8d8e 5i4h 7a6b 4h3h 5a4b 3h2h 6c6d 3i3h 4b3b 7h7f 6b6c', 'black');
    expect(names).toContain('石田流');
    expect(names).not.toContain('早石田');
    // 盤の札は3つまで。石田流が切れない。
    expect(names.slice(0, 3)).toContain('石田流');
  });

  test('7筋の歩を交換して7六に飛車を引いた升田式の形も石田流', () => {
    const names = namesAfter('7g7f 3c3d 7f7e 8c8d 2h7h 8d8e 7e7d 7c7d 7h7d 6a5b 7d7f 5a4b 5i4h 4b3b', 'black');
    expect(names).toContain('石田流');
    expect(names).not.toContain('早石田');
  });

  test('7八飛のまま(7六へ浮かない)は早石田', () => {
    expect(namesAfter('7g7f 3c3d 7f7e 8c8d 2h7h 8d8e 5i4h 7a6b', 'black')).toContain('早石田');
  });

  test('後手の石田流(3二飛から3四飛)', () => {
    const names = namesAfter('2g2f 3c3d 2f2e 3d3e 2e2d 2c2d 2h2d 8b3b 2d2h 5a6b 5i6h 6b7b 6h7h 7b8b 6i5h 7a7b 3g3f 3b3d', 'white');
    expect(names).toContain('石田流');
  });
});
