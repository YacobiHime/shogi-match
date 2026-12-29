// 今日の対局(docs/design/today-match-design.mdの11-7)の、棋戦ごとの違いの表。段の名前・札の言葉・判子・期の決まりを、棋戦ごとにここへ置く。
// today-match.mjs(日程と保存)・today-words.mjs(札とシートの言葉)・today-news.mjs(知らせ)は、棋戦の名前で分けず、この表を読む。画面に依存しない。

import { JUNNI_NEWS, JUNNI_ROUNDS, roundName } from './today-junni.mjs';
import { MEIJIN_RULES } from './today-meijin.mjs';
import { RYUO_NEWS } from './today-ryuo-news.mjs';
import { RYUO_RULES } from './today-ryuo.mjs';

/** @typedef {import('./today-match.mjs').TodayStep} TodayStep */
/** @typedef {{ phase: string, round: number, gameNo: number, event?: string }} GameName */
/**
 * 段の言葉。topは対局の日の札の上の行、shortは局の短い呼び名に付ける名前、gamesはいちばん多い局の数(0なら星取りを出さない)、cellは星取りの升の名前、
 * bigは札の大きな字、headは準備のシートの見出し(なければ短い呼び名)、datedは先の対局の日にも局の名前を付けるか、scoreは分身の結果の文。
 * @typedef {{ top: string, short: string, games: number, cell: (no: number) => string, big: (game: GameName) => string, head?: (game: GameName) => string, dated?: boolean, score?: string }} EventPhase
 *
 * 期の決まり。beginは新しい期(保存は書き換えない)、nextは次の一局、recordは1局の結果で次の段を決める(写しを書き換える)、roadは道のりの行。
 * lastは前の局の自分の手番(先後を入れ替える)。keepは、期の始めに直す保存の値。usableは読み込んだ期が最後まで進められる形か、closingはその局のあとに出す最後の表と1文。
 * @typedef {{
 *   career: (state: any) => { no: number, champion: boolean, reigns: number },
 *   setNo: (state: any, no: number) => any,
 *   begin: (state: any, options: { roster: any, rng: { next(): number }, seed: number }) => { mode: string, roster: any, opponents: any, members: string[], holder: string | null, ahead?: any, stage: any, keep: any },
 *   next: (run: any) => { kind: string, phase: string, round: number, gameNo: number, opponentId: string, label: string, last: string | null },
 *   stakes: (run: any) => { goal: string, win: string, lose: string, boss: boolean, final: boolean, crown: boolean },
 *   marks: (run: any, phase: string) => boolean[],
 *   record: (state: any, result: { win: boolean, game: any, finish: (outcome: string) => void }) => TodayStep,
 *   road: (run: any) => { id: string, label: string, note: string, text: string }[],
 *   usable?: (run: any) => boolean,
 *   closing?: (run: any, phase: string) => { text: string, rows: any[] } | null,
 * }} EventRules
 *
 * 棋戦。komaは札に付ける駒(public/piece/hitomoji)、floorは難易度の札でいちばん下の強さを言う組。
 * @typedef {{
 *   id: string, name: string, title: string, koma: string, floor: string, phases: Record<string, EventPhase>, stepBig: Partial<Record<TodayStep, string>>,
 *   milestones: Partial<Record<TodayStep, import('../parts/shared.mjs').EventMilestone>>, proxyLines: Partial<Record<TodayStep, string>>,
 *   scenes: { challenge: string, defense: string }, rules: EventRules, news: import('./today-news.mjs').NewsRules,
 * }} TodayEvent
 */

/** 番勝負の段。 @param {{ top: string, short: string, games: number, name: string }} options @returns {EventPhase} */
const series = ({ top, short, games, name }) => ({
  top, short, games, dated: true, score: `${name}は`, cell: (no) => `第${no}局`, big: ({ gameNo }) => `第${gameNo}局`, head: ({ gameNo }) => `${name} 第${gameNo}局`,
});
/** ランキング戦は「1回戦・決勝」と呼ぶので、星取りは局の数で言う。 @param {string} top @param {string} short @returns {EventPhase} */
const ranking = (top, short) => ({ top, short, games: 3, score: 'ランキング戦は', cell: (no) => `${no}局目`, big: ({ round }) => (round === 2 ? '決勝' : `${round}回戦`) });

/** @type {TodayEvent} */
const RYUO = Object.freeze({
  id: 'ryuo', name: '竜王戦', title: '竜王', koma: 'dragon', floor: '6組',
  phases: Object.freeze({
    ranking: ranking('竜王戦 ランキング戦', 'ランキング戦'),
    revival: ranking('竜王戦 敗者復活戦', '敗者復活戦'),
    main: { top: '決勝トーナメント', short: '決勝トーナメント', games: 0, cell: () => '', big: () => '一発勝負' },
    playoff: series({ top: '挑戦者決定三番勝負', short: '挑戦者決定戦', games: 3, name: '三番勝負' }),
    finals: series({ top: '竜王戦七番勝負', short: '竜王戦', games: 7, name: '七番勝負' }),
  }),
  stepBig: Object.freeze({ pass: '通過!!', main: '突破!!', challenger: '挑戦者!!', crown: '竜王!!', defend: '防衛!!' }),
  // 言葉は今の竜王戦(ryuo-milestone.mjs)にそろえる。
  milestones: Object.freeze({
    pass: { kind: 'main', weight: 'mid', seal: '通過', title: 'ランキング戦を通過！', sub: '決勝トーナメントへ', line: '通過おめでとう！ この通過は次の期にも引き継げるよ！' },
    main: { kind: 'main', weight: 'mid', seal: '突破', title: '決勝トーナメントを勝ち抜いた！', sub: '挑戦者決定三番勝負へ', line: 'あと2勝すれば竜王への挑戦者だよ！' },
    challenger: { kind: 'challenger', weight: 'big', seal: '挑戦', title: '竜王への挑戦権を獲得！', sub: '七番勝負へ', line: '挑戦権ゲットだよ！ 来週から竜王との七番勝負だね！' },
    crown: { kind: 'crown', weight: 'max', seal: '竜王', title: '竜王になった！', sub: '七番勝負を制した', line: 'やった、竜王だよ！ 1週ずつ積み重ねて届いたね……！' },
    defend: { kind: 'crown', weight: 'max', seal: '防衛', title: '竜王を防衛！', sub: '七番勝負を制した', line: '防衛おめでとう！ 竜王の座、しっかり守り抜いたね！' },
  }),
  proxyLines: Object.freeze({
    pass: 'ランキング戦を通過したよ！ 次は決勝トーナメントだよ！', main: '決勝トーナメント突破だよ！ 次は挑戦者決定三番勝負！', challenger: '竜王への挑戦者になったよ！ 次はいよいよ七番勝負！',
    crown: 'やった、竜王になったよ！', defend: '見事、竜王を防衛したよ！', out: '今期はここまでだね。もう次の期が始まるよ！', 'finals-lost': '今期はここまでだね。次の期でまた挑戦できるよ！', 'title-lost': '竜王は手放したけど、次の期でまた挑戦できるよ！',
  }),
  scenes: Object.freeze({ challenge: 'today-finals', defense: 'today-defense' }),
  rules: RYUO_RULES, news: RYUO_NEWS,
});

/** @type {TodayEvent} */
const MEIJIN = Object.freeze({
  id: 'meijin', name: '名人戦', title: '名人', koma: 'king', floor: 'C級2組',
  phases: Object.freeze({
    junni: { top: '名人戦 順位戦', short: '順位戦', games: JUNNI_ROUNDS, dated: true, score: '順位戦は', cell: roundName, big: ({ round }) => roundName(round) },
    finals: series({ top: '名人戦七番勝負', short: '名人戦', games: 7, name: '七番勝負' }),
  }),
  stepBig: Object.freeze({ challenger: '挑戦者!!', crown: '名人!!', defend: '防衛!!' }),
  milestones: Object.freeze({
    challenger: { kind: 'challenger', weight: 'mid', seal: '挑戦', title: '名人への挑戦権を獲得！', sub: '七番勝負へ', line: '順位戦1位おめでとう！ 来週から名人との七番勝負だよ！' },
    crown: { kind: 'crown', weight: 'max', seal: '名人', title: '名人になった！', sub: '七番勝負を制した', line: 'やった、名人だよ！ 1週ずつ積み重ねて届いたね……！' },
    defend: { kind: 'crown', weight: 'max', seal: '防衛', title: '名人を防衛！', sub: '七番勝負を制した', line: '防衛おめでとう！ 名人の座、しっかり守り抜いたね！' },
  }),
  proxyLines: Object.freeze({
    challenger: '名人への挑戦者になったよ！ 次はいよいよ七番勝負！', crown: 'やった、名人になったよ！', defend: '見事、名人を防衛したよ！',
    out: '今期の順位戦はここまでだね。もう次の期が始まるよ！', 'finals-lost': '今期はここまでだね。次の名人戦は1位から始められるよ！', 'title-lost': '名人は手放したけど、次の名人戦は1位から始められるよ！',
  }),
  scenes: Object.freeze({ challenge: 'today-meijin', defense: 'today-meijin-defense' }),
  rules: MEIJIN_RULES, news: JUNNI_NEWS,
});

/** 棋戦の表。期が終わるごとに、この順に回る。 @type {Readonly<Record<string, TodayEvent>>} */
export const TODAY_EVENTS = Object.freeze({ ryuo: RYUO, meijin: MEIJIN });
/** 期・次の一局・終わった1局・分身の1局の棋戦(前の版の保存は竜王戦)。 @param {{ event?: string } | null | undefined} item @returns {TodayEvent} */
export const eventOf = (item) => TODAY_EVENTS[item?.event ?? 'ryuo'] ?? RYUO;
/** その次の期の棋戦。1つ終わるごとに、別の棋戦になる(D:4-4)。 @param {{ event?: string } | null | undefined} item */
export const eventAfter = (item) => {
  const ids = Object.keys(TODAY_EVENTS);
  return ids[(ids.indexOf(eventOf(item).id) + 1) % ids.length];
};
/** その局の段。 @param {GameName} game @returns {EventPhase} */
export const phaseOf = (game) => eventOf(game).phases[game.phase] ?? eventOf(game).phases.finals;
