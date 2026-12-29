// 大会の部品(docs/design/tournament-parts-design.md)が共通で使う形。画面と保存に依存しない。

/** 大会の種類。保存(中断した対局・記録・レーティング)に書く名前なので変えない。 */
export const TOURNAMENT_EVENTS = Object.freeze(['ryuo', 'meijin', 'shoreikai', 'kenshukai', 'team', 'pro-year', 'today', 'pair', 'weekly', 'gonin', 'friendly']);

/**
 * 記録に使う、画面が知っていること。
 * plyは自分の局が終わった手数(団体戦の仲間の局の順番・申し込んだ1局の「受けて立った」)、wayは棋士の1年の指し方(fullは最初から、cutは勝負どころから)、flowとkeyPieceは棋士の1年の1局の流れと心に残る自分の手の駒、todayは指し終えた日(今日の対局の日程)、pairはペア将棋の連携の数。
 * @typedef {{ playerName?: string, userLevel?: number, ply?: number, way?: 'full' | 'cut', flow?: import('../../match/loss-flow.mjs').LossFlow | import('../../match/loss-flow.mjs').WinFlow, keyPiece?: string, today?: string, pair?: { links: number, minds: number } }} EventContext
 *
 * 1局を記録した結果。milestoneは終局の判子(なければnull)、lineは終局の窓に添える1行、awardsは賞状帳に足す賞状。
 * replayは千日手の指し直し(同じ相手ともう一度)、outcomeは終局の札の勝ち負け(公式戦でない対局の引き分けは空)。
 * @typedef {{ kind: string, weight: 'mid' | 'big' | 'max', seal: string, title: string, sub: string, line: string }} EventMilestone
 * @typedef {{ state: any, replay?: boolean, milestone?: EventMilestone | null, line?: string, awards?: any[], crowned?: boolean }} EventRecord
 *
 * 大会の部品。stateは、その大会の保存(竜王戦・名人戦は期、研修会・奨励会・団体戦は経歴、棋士の1年は1年の記録、今日の対局は日程と経歴、ペア将棋は組と記録、今週のお祭りは今週の3人と判子、五人抜きは5連戦と記録、申し込んだ1局は非公式の記録)。
 * @typedef {{
 *   id: string,
 *   back: string,
 *   practice?: (pending: any) => boolean,
 *   season: (state: any) => any,
 *   holder: (state: any) => any,
 *   record: (state: any, outcome: 'win' | 'loss' | 'draw', context?: EventContext) => EventRecord,
 *   ending: (view: any, state: any) => { done: boolean, doneText: string, next: string, back?: string, table?: any[] | null },
 *   retune: (state: any, change: { difficulty: number, world: any, userLevel?: number }) => any,
 *   withdraw: (state: any) => any,
 * }} TournamentPart
 *   season: 相手の表(players)・設定・次の一局(pending)を持つもの。holder: 難易度を途中で変えられるもの(終わっていればnull)。
 *   practice: 公式戦でない対局か(なければ、いつも公式戦)。ending: 終局の窓の文(viewはその大会の画面が読む形)。tableは、今日の対局の順位戦の最後の表。
 */

/**
 * 保存の写し。画面が持つ状態は監視のための入れ物(Proxy)に入っていることがあり、structuredCloneは使えない。
 * @template T @param {T} state @returns {T}
 */
export const cloneState = (state) => JSON.parse(JSON.stringify(state));

/** 千日手の指し直し。先後を入れ替える。 @param {{ color: string }} pending */
export const flipColor = (pending) => ({ ...pending, color: pending.color === 'black' ? 'white' : 'black' });

/**
 * 研修会・奨励会の判子(勝って、よい出来事があったときだけ。負けたときは押さない)。
 * @param {string} kind @param {string} outcome @param {{ tone?: string, weight: 'mid' | 'big' | 'max', seal: string, title: string, sub: string } | null | undefined} stamp
 * @returns {EventMilestone | null}
 */
export const goodStamp = (kind, outcome, stamp) => (outcome === 'win' && stamp?.tone === 'good'
  ? { kind, weight: stamp.weight, seal: stamp.seal, title: stamp.title, sub: stamp.sub, line: '' }
  : null);

/** 勝った局の数。 @param {readonly { win?: boolean }[]} games */
export const winCount = (games) => games.filter(({ win }) => win).length;
