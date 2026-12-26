/**
 * はじめの数局だけの、減らし方と道しるべ(docs/design/first-play-design.mdの14章)。
 * 開いてから大会で1勝するまでは、見せるものを減らし、いつも次の1つだけを大きく勧める。
 * 決めるのは保存してある記録だけで、続けて遊んでいる人には何も変わらない。画面に依存しない。
 */

/** 結果の窓と大会の画面を静かにする、レーティングの対局の数。はじめての対局と、大会の1局目がここに入る。 */
export const FIRST_GAMES = 2;

/**
 * 結果の窓を、勝ち負け・レーティング・次にすることだけにするか。
 * 隠した知らせのうち、1回しか言わないもの(読み切り・決め手の演出・新しい遊び)は、次の結果の窓まで取っておく。
 * @param {{ rated: boolean, games: number }} input ratedはこの対局がレーティングに数えられたか、gamesはこの対局も入れた数
 */
export const isQuietResult = ({ rated, games }) => rated && games <= FIRST_GAMES;

/**
 * 竜王戦に初めて出る人か。分身の出場・予想・中継・能力の表は、1局指してから出す。
 * @param {{ games: number, ryuoGames: number, seasons: number }} input
 */
export const isFirstTournament = ({ games, ryuoGames, seasons }) => seasons === 0 && ryuoGames === 0 && games <= FIRST_GAMES;

/**
 * 竜王戦の1局目のあとか。同じ回戦のほかの対局の中継を挟まず、すぐ次の相手を見せる(回戦の結果は、先に決まったものを使う)。
 * @param {{ games: number, ryuoGames: number, seasons: number }} input 数は、この対局も入れたもの
 */
export const isFirstTournamentGame = ({ games, ryuoGames, seasons }) => seasons === 0 && ryuoGames <= 1 && games <= FIRST_GAMES + 1;

/**
 * 初めて勝った自由対局の結果の窓で、大会を勧めるか。2勝目からは、今までどおり1つ上の相手を勧める。
 * @param {{ won: boolean, rated: boolean, wins: number, invite: string }} input winsはこの対局も入れた数、inviteは大会への誘い(tournamentInviteのid)
 */
export const isFirstWinInvite = ({ won, rated, wins, invite }) => won && rated && wins === 1 && invite === 'ryuo';

/**
 * 教室の巻を終えたときに勧める行き先。まだ指していない人は対局、大会に誘える人は竜王戦、どちらでもなければ次の章(空)。
 * @param {{ games: number, invite: string }} input
 * @returns {'match' | 'ryuo' | ''}
 */
export const schoolExit = ({ games, invite }) => (invite === 'ryuo' ? 'ryuo' : games === 0 ? 'match' : '');

/** 見立てがまだ粗いとみなす、勝ち負けの数。これより多ければ、見立てをそのまま使う(skill-profile.mjsのPROFILE_MIN_RESULTSと同じ)。 */
const ROUGH_GAMES = 5;
/** 見立てが粗いあいだに、勝った相手より何Lv上までを自分の力とみなすか。 */
const FIRST_WORLD_ABOVE = 2;

/**
 * 初めて大会の世界を決めるときに使う棋力。数局だけの見立ては、材料のないときの広い山(Lv15)に引っ張られて高く出る
 * (Lv1に1回勝っただけでLv7くらい)。そのままだと初戦の相手が、勝った相手よりずっと強くなるので、勝ったいちばん強い相手の少し上までにする。
 * 測定・申告をした人、5局以上指した人、まだ勝っていない人は、見立てのまま。
 * @param {{ level: number, history: readonly { opponentLevel?: number | null, outcome?: string }[], measured: boolean }} input
 */
export function firstWorldLevel({ level, history, measured }) {
  const games = (history ?? []).filter((entry) => Number.isFinite(entry?.opponentLevel));
  const won = games.filter((entry) => entry.outcome === 'win').map((entry) => Number(entry.opponentLevel));
  if (measured || games.length >= ROUGH_GAMES || !won.length) return level;
  return Math.min(level, Math.max(...won) + FIRST_WORLD_ABOVE);
}
