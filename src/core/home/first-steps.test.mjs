import { describe, expect, it } from 'vitest';
import { isFirstTournament, isFirstTournamentGame, isFirstWinInvite, isQuietResult, schoolExit, firstWorldLevel } from './first-steps.mjs';

describe('はじめの数局(docs/design/first-play-design.mdの14章)', () => {
  it('結果の窓は、レーティングの対局の2局目までだけ静かにする', () => {
    expect(isQuietResult({ rated: true, games: 1 })).toBe(true);
    expect(isQuietResult({ rated: true, games: 2 })).toBe(true);
    expect(isQuietResult({ rated: true, games: 3 })).toBe(false);
    // 学習対局・Lv0など、数えない対局は今までどおり。
    expect(isQuietResult({ rated: false, games: 0 })).toBe(false);
  });

  it('大会の画面を減らすのは、竜王戦に1局も出ていない、始めたばかりの人だけ', () => {
    expect(isFirstTournament({ games: 0, ryuoGames: 0, seasons: 0 })).toBe(true);
    expect(isFirstTournament({ games: 2, ryuoGames: 0, seasons: 0 })).toBe(true);
    expect(isFirstTournament({ games: 1, ryuoGames: 1, seasons: 0 })).toBe(false);
    // 自由対局や名人戦を続けてきた人には、はじめから全部を見せる(後戻りさせない)。
    expect(isFirstTournament({ games: 20, ryuoGames: 0, seasons: 0 })).toBe(false);
    expect(isFirstTournament({ games: 0, ryuoGames: 0, seasons: 1 })).toBe(false);
  });

  it('ほかの対局の中継を挟まないのは、竜王戦の1局目のあとだけ', () => {
    expect(isFirstTournamentGame({ games: 1, ryuoGames: 1, seasons: 0 })).toBe(true);
    expect(isFirstTournamentGame({ games: 3, ryuoGames: 1, seasons: 0 })).toBe(true);
    expect(isFirstTournamentGame({ games: 2, ryuoGames: 2, seasons: 0 })).toBe(false);
    expect(isFirstTournamentGame({ games: 30, ryuoGames: 1, seasons: 0 })).toBe(false);
  });

  it('初めて勝った自由対局のあとは大会へ。2勝目からと、もう大会に出た人は今までどおり', () => {
    expect(isFirstWinInvite({ won: true, rated: true, wins: 1, invite: 'ryuo' })).toBe(true);
    expect(isFirstWinInvite({ won: true, rated: true, wins: 2, invite: 'ryuo' })).toBe(false);
    expect(isFirstWinInvite({ won: true, rated: true, wins: 1, invite: '' })).toBe(false);
    expect(isFirstWinInvite({ won: false, rated: true, wins: 1, invite: 'ryuo' })).toBe(false);
    expect(isFirstWinInvite({ won: true, rated: false, wins: 1, invite: 'ryuo' })).toBe(false);
  });

  it('教室の巻を終えたら、まだ指していない人は対局、大会に誘える人は竜王戦へ', () => {
    expect(schoolExit({ games: 0, invite: '' })).toBe('match');
    expect(schoolExit({ games: 1, invite: 'ryuo' })).toBe('ryuo');
    expect(schoolExit({ games: 0, invite: 'ryuo' })).toBe('ryuo');
    expect(schoolExit({ games: 4, invite: '' })).toBe('');
  });
});

describe('初めての大会の世界', () => {
  const game = (opponentLevel, outcome) => ({ opponentLevel, outcome });
  it('数局だけの見立ては、勝ったいちばん強い相手の2つ上まで', () => {
    expect(firstWorldLevel({ level: 7, history: [game(1, 'win')], measured: false })).toBe(3);
    expect(firstWorldLevel({ level: 19, history: [game(1, 'win'), game(12, 'win'), game(20, 'loss')], measured: false })).toBe(14);
    expect(firstWorldLevel({ level: 1, history: [game(1, 'win')], measured: false })).toBe(1);
  });
  it('測った人・5局以上指した人・まだ勝っていない人は、見立てのまま', () => {
    expect(firstWorldLevel({ level: 7, history: [game(1, 'win')], measured: true })).toBe(7);
    expect(firstWorldLevel({ level: 7, history: Array(5).fill(game(1, 'win')), measured: false })).toBe(7);
    expect(firstWorldLevel({ level: 3, history: [game(1, 'loss')], measured: false })).toBe(3);
    expect(firstWorldLevel({ level: 1, history: [], measured: false })).toBe(1);
  });
});
