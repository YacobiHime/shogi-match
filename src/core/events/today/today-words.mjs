// 今日の対局(docs/design/today-match-design.mdの4・6章)の言葉。ホームの札・「つぎはこれ」・終局の判子・日程のシートの文を、保存の形から作る。
// 札の字はドットの形で前もって作るので(scripts/build/build-dot-letters.mjs)、札の言葉を足したらDOT_TEXTSに載せて作り直す。

import { TODAY_EVENTS, eventOf, phaseOf } from './today-events.mjs';
import { deadlineOf, dayText, dayTextLong, upcomingDays, weekdayOf, WEEKDAYS } from './today-schedule.mjs';
import { isPlayable, seeTodayProxy, todayStatus } from './today-match.mjs';

/**
 * 終局の判子。負けたときは押さない。
 * @param {import('./today-match.mjs').TodayStep} step @param {{ event?: string } | null} [game] 終わった1局(棋戦)
 * @returns {import('../parts/shared.mjs').EventMilestone | null}
 */
export const todayMilestone = (step, game = null) => eventOf(game).milestones[step] ?? null;

/** 局の番号(第3局・1回戦・決勝・一発勝負)。 @param {import('./today-events.mjs').GameName} game */
export const gameBig = (game) => phaseOf(game).big(game);
/** 局の短い呼び名(竜王戦 第3局・ランキング戦 1回戦・決勝トーナメント)。 @param {import('./today-events.mjs').GameName} game */
export const gameShort = (game) => (phaseOf(game).games ? `${phaseOf(game).short} ${gameBig(game)}` : phaseOf(game).short);

/**
 * ホームの札。
 * - start: まだ始めていない / far: 4日以上前 / paused: しばらく休む(この3つは、ふつうのおしらせと同じ小さな札)
 * - soon・day・late・last・done・proxy: 今日の対局だけの大きな札
 *
 * topは上の行、bigは大きな字、footは下の帯、daysは残りの日数(升の数)、marksは勝ち負けの星、ariaは読み上げる文。leadは緑のホームの上の行。
 * titleとtextは、小さな札の2行。komaは、棋戦の駒(対局の日の札に付ける)。
 * @typedef {{ kind: string, top: string, big: string, foot: string, lead: string, title: string, text: string, days: number, marks: boolean[], win: boolean | null, koma: string, aria: string }} TodayBanner
 * @param {any} state @param {string} today
 * @returns {TodayBanner}
 */
export function todayBanner(state, today) {
  const { kind, days } = todayStatus(state, today);
  /** @param {string} name @param {Partial<TodayBanner>} fields @returns {TodayBanner} */
  const make = (name, fields) => {
    const { top = '', big = '', foot = '' } = fields;
    return { kind: name, top, big, foot, lead: top, title: top, text: big, days: 0, marks: [], win: null, koma: '', aria: `${top} ${big}。${foot}`, ...fields };
  };
  if (kind === 'none') return make('start', { top: '今日の対局', big: '週に1局', foot: '大会を始める', text: '週に1局の大会', aria: '今日の対局。週に1局の大会を始める' });
  if (kind === 'paused') return make('paused', { top: '今日の対局', big: 'お休み中', foot: '日程を見る', aria: '今日の対局はお休み中。日程を見る' });
  if (kind === 'proxy') {
    const { proxy } = state;
    return make('proxy', { top: gameShort(proxy), big: '分身が指した', foot: '結果を見る', aria: `${proxy.label}は、分身が代わりに指しました。結果を見る` });
  }
  if (kind === 'done') {
    const { last, run } = state;
    return make('done', {
      top: gameShort(last), big: eventOf(last).stepBig[last.step] ?? (last.win ? '勝ち' : '負け'), foot: `${run.phase === 'done' ? '次の期は' : '次は'}${dayText(state.schedule.date)}`, marks: last.marks, win: last.win,
      aria: `${last.label}は${last.win ? '勝ち' : '負け'}。${run.phase === 'done' ? '次の期は' : '次は'}${dayText(state.schedule.date)}。日程を見る`,
    });
  }
  const { pending } = state.run;
  const { date } = state.schedule;
  const short = gameShort(pending);
  const until = dayText(deadlineOf(state.schedule));
  const weekday = `${WEEKDAYS[weekdayOf(date)]}曜日`;
  switch (kind) {
    case 'far': return make('far', {
      top: `${short}まで`, big: `あと${days}日`, foot: `${weekday}に対局`, title: short, text: `あと${days}日（${weekday}）`, aria: `${pending.label}まで、あと${days}日。${dayTextLong(date)}に対局。日程を見る`,
    });
    case 'soon': return make('soon', {
      top: `${short}まで`, big: days === 1 ? 'あした' : `あと${days}日`, foot: `${weekday}に対局`, days,
      aria: `${pending.label}まで、${days === 1 ? 'あした' : `あと${days}日`}。${dayTextLong(date)}に対局。日程を見る`,
    });
    case 'day': return make('day', { top: phaseOf(pending).top, big: `${gameBig(pending)}!!`, foot: '今日が対局日', koma: eventOf(pending).koma, aria: `今日は${pending.label}の対局日。対局の準備をする` });
    case 'late': return make('late', {
      top: `${short} 延期中`, lead: `${short}（延期中）`, big: `あと${days}日`, foot: `${until}まで指せる`, days, aria: `${pending.label}を延期中。あと${days}日、${until}まで指せます。対局の準備をする`,
    });
    default: return make('last', {
      top: `${short} 延期中`, lead: `${short}（延期中）`, big: '今日まで', foot: '指せるのは今日が最後', aria: `${pending.label}を延期中。指せるのは今日が最後。対局の準備をする`,
    });
  }
}

/** ふつうのおしらせと同じ小さな札にする状態(大きな札は、今日の対局が近いときだけ)。 @param {string} kind */
export const isCalmBanner = (kind) => kind === 'start' || kind === 'far' || kind === 'paused';

/** 番勝負・ランキング戦の、いまの星(「1勝1敗」)。まだなければ空。 @param {boolean[]} marks */
export const scoreText = (marks) => (marks.length ? `${marks.filter(Boolean).length}勝${marks.filter((win) => !win).length}敗` : '');

/**
 * 「つぎはこれ」に出す文。対局の日と「今日まで」の日だけ(延期中は、急かさないように札だけに出す)。出さない日はnull。
 * @param {any} state @param {string} today
 * @returns {{ title: string, text: string } | null}
 */
export function todayNext(state, today) {
  const { kind } = todayStatus(state, today);
  if (kind !== 'day' && kind !== 'last') return null;
  const { pending, players } = state.run;
  return { title: gameShort(pending), text: `${kind === 'last' ? '指せるのは今日が最後' : '今日は対局の日'}だよ！ 相手は${players[pending.opponentId]?.name ?? '棋士'}。${pending.stakes.goal}` };
}

/** 日程のシートの、いまの対局の1行。 @param {any} state @param {string} today */
export function scheduleLine(state, today) {
  const { kind, days } = todayStatus(state, today);
  const { date } = state.schedule;
  switch (kind) {
    case 'paused': return 'お休み中。休みのあいだ、対局は進みません';
    case 'done':
    case 'far':
    case 'soon': return kind === 'soon' && days === 1 ? `あした、${dayTextLong(date)}に対局` : `次の対局は${dayTextLong(date)}`;
    case 'day': return '今日が対局の日';
    case 'late': return `延期中。${dayTextLong(deadlineOf(state.schedule))}まで指せます`;
    default: return '延期中。指せるのは今日が最後';
  }
}

/** 大会の選択の札の記録。始めていなければ空(持ち味だけを出す)。 @param {any} state @param {string} today */
export function todayCardNote(state, today) {
  const { kind, days } = todayStatus(state, today);
  switch (kind) {
    case 'none': return '';
    case 'paused': return 'お休み中';
    case 'proxy': return '分身の結果を見る';
    case 'day': return `今日が対局日・${gameShort(state.run.pending)}`;
    case 'late': return `延期中・あと${days}日`;
    case 'last': return '延期中・今日まで';
    default: return `次は${dayText(state.schedule.date)}`;
  }
}

/**
 * 準備のシートの星取り。
 * @param {ReturnType<typeof import('./today-match.mjs').describeToday>} view
 * @returns {{ label: string, state: 'win' | 'loss' | 'now' | 'later' }[]}
 */
export function gameCells(view) {
  if (!view?.pending) return [];
  const { marks } = view;
  const { games, cell } = phaseOf(view.pending);
  return Array.from({ length: games }, (_, index) => ({
    label: cell(index + 1), state: index < marks.length ? (marks[index] ? 'win' : 'loss') : index === marks.length ? 'now' : 'later',
  }));
}

/**
 * 日程のシートの、これからの対局の日。番勝負は局の番号を付ける(7局目より先は出さない)。ほかの段は、勝ち負けで次の相手が変わるので2つまで。
 * @param {ReturnType<typeof import('./today-match.mjs').describeToday>} view
 * @returns {{ label: string, day: string }[]}
 */
export function dateCells(view) {
  if (!view?.pending) return [];
  const { gameNo } = view.pending;
  const { games, cell, dated } = phaseOf(view.pending);
  if (!dated) return upcomingDays(view.schedule, 2).map((day, index) => ({ label: index ? 'その次' : '次の対局', day }));
  return upcomingDays(view.schedule, Math.min(4, games - gameNo + 1)).map((day, index) => ({ label: cell(gameNo + index), day }));
}

/** 分身の結果のシートの文。来られなかったことは責めない(D:7-1)。 @param {any} proxy */
export function proxyText(proxy) {
  const { marks, step, win } = proxy;
  const { score: name } = phaseOf(proxy);
  const score = name ? `${name}${scoreText(marks)}。` : '';
  return `お休みのあいだ、分身があなたの棋力で指してくれたよ！ ${score}${eventOf(proxy).proxyLines[step] ?? (win ? 'このまま行こう！' : 'まだ取り返せるよ！')}`;
}
/**
 * 分身の結果を見たあとの、いちばん大きなボタン。今日が次の対局の日なら、そのまま準備へ。
 * @param {any} state @param {string} today
 * @returns {{ label: string, view: 'prep' | 'detail' }}
 */
export function proxyNext(state, today) {
  const seen = seeTodayProxy(state);
  if (isPlayable(todayStatus(seen, today).kind)) return { label: `今日は${gameBig(seen.run.pending)}。準備する`, view: 'prep' };
  return { label: `次は${dayTextLong(seen.schedule.date)}。日程を見る`, view: 'detail' };
}

/** シートの見出し(紺と橙ではドットの字)。 @param {'start' | 'prep' | 'detail' | 'news' | 'proxy'} view @param {any} state */
export function sheetTitle(view, state) {
  if (view === 'prep') return gameHead(state.run.pending);
  if (view === 'proxy') return `分身が${state.proxy.win ? '勝ち' : '負け'}`;
  if (view === 'news') return 'ほかの棋士の結果';
  return view === 'start' ? '今日の対局' : '日程と道のり';
}
const gameHead = (/** @type {import('./today-events.mjs').GameName} */ game) => phaseOf(game).head?.(game) ?? gameShort(game);

/** 段の名前(札の上の行と、短い呼び名)。 */
const PHASE_TEXTS = Object.values(TODAY_EVENTS).flatMap(({ phases }) => Object.values(phases)).map(({ top, short }) => ({ top, short }));
const SHORT_TEXTS = [...new Set(PHASE_TEXTS.map(({ short }) => short))].join('');

/** 局の番号(第1局・1回戦・決勝・最終局)の字。 */
const GAME_TEXTS = [...new Set(Object.values(TODAY_EVENTS).flatMap(({ id, phases }) => Object.keys(phases).flatMap((phase) => Array.from({ length: phases[phase].games }, (_, index) => gameBig({ event: id, phase, round: index + 1, gameNo: index + 1 })))))].join('');

/**
 * ドットの字で前もって作る字(scripts/build/build-dot-letters.mjs)。smallは札の上の行と帯、big22は5字までの大きな字、big17は6字から、big20はシートの見出し(ペア将棋・今週のお祭りのシートの見出しも)。
 * 札の言葉を変えて足りない字が出たら、today-words.test.mjsが落ちる。
 */
export const DOT_TEXTS = Object.freeze({
  small: `${SHORT_TEXTS}${PHASE_TEXTS.map(({ top }) => top).join('')}${GAME_TEXTS}0123456789まで延期中${WEEKDAYS.join('')}曜日に対局今日が対局日月まで指せる指せるのは今日が最後次は次の期は結果を見る`,
  big22: `${GAME_TEXTS}!!あと日あした今日まで勝ち負け${Object.values(TODAY_EVENTS).flatMap(({ stepBig }) => Object.values(stepBig)).join('')}`,
  big17: '分身が指した一発勝負!!',
  big20: `七番勝負三番勝負 ${GAME_TEXTS}${SHORT_TEXTS}日程と道のりほかの棋士の結果分身が勝ち負け今日の対局ペア将棋杯今週のお祭り判子帳五人抜き`,
});
