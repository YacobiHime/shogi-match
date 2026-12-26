/**
 * 自分の1局を人に見せる画像の中身(docs/design/highlight-card-design.mdの8章)。どの局面・どの字を入れるかを決める。
 * 1局の名前と場面の題は、終局のときに決まったものを受け取るだけ(新しい読みはしない)。描くのはcomposables/useShareCard.ts。画面に依存しない。
 */

import { SHARE_TEXT } from '../../data/share-card-lines.mjs';
import { readGameStory } from '../relay/kansenki-writer.mjs';
import { cardWeight, highlightFrame, highlightMoves, highlightView } from './highlight-cards.mjs';
import { partnerEntry } from './partner.mjs';
import { normalizePlayerName } from './player-name.mjs';

/** 画像の大きさ(4:5)。 */
export const SHARE_SIZE = Object.freeze({ width: 1080, height: 1350 });

/** @typedef {import('./highlight-cards.mjs').HighlightGame} HighlightGame */
/**
 * subは題の下の小さな字、vsは相手の名前、tagは手の横の札、lineは一言。plyが0なら、手の行は空。
 * @typedef {{
 *   title: string, sub: string, vs: string, color: 'black' | 'white', ply: number, sfen: string, move: string, moveText: string,
 *   tag: string, line: string, at: number,
 * }} ShareCard
 */

const dateText = (at) => {
  const date = new Date(at);
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
};

/** @param {HighlightGame} game @param {number} ply @param {{ title: string, name?: string, tag: string, line: string }} words @returns {ShareCard | null} */
function make(game, ply, { title, name = '', tag, line }) {
  const frame = highlightFrame(game, ply);
  if (!frame) return null;
  return {
    title, vs: game.opponent, color: game.color, ply, sfen: frame.sfen, move: frame.move, moveText: frame.ply ? `${frame.ply}手目 ${frame.text}` : '', tag, line, at: game.at,
    sub: [name, game.eventText, game.partner ? SHARE_TEXT.pair(partnerEntry(game.partner).short) : '', dateText(game.at)].filter(Boolean).join('・'),
  };
}

/** 名場面の札から。題は場面の題。 @param {ReturnType<typeof highlightView>} view */
export const shareFromHighlight = (view) => make(view.game, view.ply, { title: view.title, name: view.name, tag: '', line: view.good });

/**
 * 結果の窓から。題は1局の名前。局面は、いちばん重い名場面の札の手 → 自分がいちばん形勢をよくした手 → 終局(負けたときは、自分の最後の手)。
 * @param {{
 *   game: HighlightGame, name: { name: string, line: string }, win: boolean | null, highlights: import('./highlight-cards.mjs').HighlightState,
 *   rates?: Array<[number, number]>, reason?: string, reversal?: boolean,
 * }} input
 */
export function shareFromMatch({ game, name, win, highlights, rates = [], reason = '', reversal = false }) {
  const words = { title: name.name, line: name.line };
  // リロードのあとも同じ場面になるように、残した札は棋譜で引く。
  const kept = highlights.cards.filter((card) => highlights.games[card.game]?.moves === game.moves)
    .sort((a, b) => b.at - a.at || cardWeight(b) - cardWeight(a) || b.ply - a.ply)[0];
  if (kept) return make(game, kept.ply, { ...words, tag: highlightView(highlights, kept).title });
  const moves = highlightMoves(game);
  const { facts, story } = readGameStory({
    moves, initialSfen: game.sfen || undefined, userColor: game.color, rates, win: win === true, plies: moves.length, reason, reversal,
  });
  const mine = (ply) => facts.moves[ply - 1]?.side === 'user';
  // ペア将棋は、相棒が指した手かもしれないので、手をほめずに終局を見せる。
  const { turning } = story;
  if (!game.partner && turning?.by === 'user' && mine(turning.ply)) return make(game, turning.ply, { ...words, tag: SHARE_TEXT.turning });
  let ply = moves.length;
  // 詰まされた形は見せない。
  if (win === false && !game.partner) while (ply > 0 && !mine(ply)) ply -= 1;
  const tag = game.partner || !mine(ply) || win === null ? '' : win ? SHARE_TEXT.finish : SHARE_TEXT.lastOwn;
  return make(game, ply, { ...words, tag });
}

/** 駒台の横の名札。自分の名前は、入れると選んだときだけ。 @param {ShareCard} card @param {string} playerName 空なら入れない */
export function sharePlates(card, playerName = '') {
  const mark = { black: '☗', white: '☖' };
  const rival = card.color === 'black' ? 'white' : 'black';
  return { top: `${mark[rival]}${card.vs || SHARE_TEXT[rival]}`, bottom: `${mark[card.color]}${normalizePlayerName(playerName) || SHARE_TEXT[card.color]}` };
}

/** 保存するファイルの名前。名前や相手は入れない。 @param {ShareCard} card */
export function shareFileName(card) {
  const date = new Date(card.at);
  const two = (value) => String(value).padStart(2, '0');
  return `shogi-hibi-${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}-${card.ply}.png`;
}
