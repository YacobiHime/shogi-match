// 今日の対局(docs/design/today-match-design.mdの4・6章)の言葉。ホームの札・「つぎはこれ」・終局の判子・日程のシートの文を、保存の形から作る。
// 札の字はドットの形で前もって作るので(scripts/build/build-dot-letters.mjs)、札の言葉を足したらDOT_TEXTSに載せて作り直す。

import { deadlineOf, dayText, dayTextLong, upcomingDays, weekdayOf, WEEKDAYS } from './today-schedule.mjs';
import { isPlayable, seeTodayProxy, todayStatus } from './today-match.mjs';

/** 対局の日の札の上の行(段の名前)。 */
const PHASE_NAMES = Object.freeze({
  ranking: '竜王戦 ランキング戦', revival: '竜王戦 敗者復活戦', main: '決勝トーナメント', playoff: '挑戦者決定三番勝負', finals: '竜王戦七番勝負',
});
/** 局の短い呼び名に付ける段の名前(「竜王戦 第3局」)。 */
const SHORT_NAMES = Object.freeze({ ranking: 'ランキング戦', revival: '敗者復活戦', main: '決勝トーナメント', playoff: '挑戦者決定戦', finals: '竜王戦' });

/** 終わった1局の、札の大きな字。 */
const STEP_BIG = Object.freeze({ pass: '通過!!', main: '突破!!', challenger: '挑戦者!!', crown: '竜王!!', defend: '防衛!!' });

/**
 * 終局の判子。負けたときは押さない。言葉は今の竜王戦(ryuo-milestone.mjs)にそろえる。
 * @param {import('./today-match.mjs').TodayStep} step
 * @returns {import('../parts/shared.mjs').EventMilestone | null}
 */
export function todayMilestone(step) {
  switch (step) {
    case 'pass': return { kind: 'main', weight: 'mid', seal: '通過', title: 'ランキング戦を通過！', sub: '決勝トーナメントへ', line: '通過おめでとう！ この通過は、次の期にも残るよ。' };
    case 'main': return { kind: 'main', weight: 'mid', seal: '突破', title: '決勝トーナメントを勝ち抜いた！', sub: '挑戦者決定三番勝負へ', line: 'あと2勝で、竜王への挑戦者だよ！' };
    case 'challenger': return { kind: 'challenger', weight: 'big', seal: '挑戦', title: '竜王への挑戦権を獲得！', sub: '七番勝負へ', line: '挑戦者だよ！ 来週から、竜王との七番勝負が始まるね。' };
    case 'crown': return { kind: 'crown', weight: 'max', seal: '竜王', title: '竜王になった！', sub: '七番勝負を制した', line: '竜王だよ！ 1週ずつ積み重ねて、ここまで来たね……！' };
    case 'defend': return { kind: 'crown', weight: 'max', seal: '防衛', title: '竜王を防衛！', sub: '七番勝負を制した', line: '防衛おめでとう！ 竜王の座を守りきったね。' };
    default: return null;
  }
}

/** 局の番号(第3局・1回戦・決勝・一発勝負)。 @param {{ phase: string, round: number, gameNo: number }} pending */
export const gameBig = ({ phase, round, gameNo }) => (phase === 'main' ? '一発勝負' : phase === 'ranking' || phase === 'revival' ? (round === 2 ? '決勝' : `${round}回戦`) : `第${gameNo}局`);
/** 局の短い呼び名(竜王戦 第3局・ランキング戦 1回戦・決勝トーナメント)。 @param {{ phase: string, round: number, gameNo: number }} pending */
export const gameShort = (pending) => (pending.phase === 'main' ? SHORT_NAMES.main : `${SHORT_NAMES[pending.phase]} ${gameBig(pending)}`);

/**
 * ホームの札。
 * - start: まだ始めていない / far: 4日以上前 / paused: しばらく休む(この3つは、ふつうのおしらせと同じ小さな札)
 * - soon・day・late・last・done・proxy: 今日の対局だけの大きな札
 *
 * topは上の行、bigは大きな字、footは下の帯、daysは残りの日数(升の数)、marksは勝ち負けの星、ariaは読み上げる文。leadは緑のホームの上の行。
 * titleとtextは、小さな札の2行。
 * @typedef {{ kind: string, top: string, big: string, foot: string, lead: string, title: string, text: string, days: number, marks: boolean[], win: boolean | null, aria: string }} TodayBanner
 * @param {any} state @param {string} today
 * @returns {TodayBanner}
 */
export function todayBanner(state, today) {
  const { kind, days } = todayStatus(state, today);
  /** @param {string} name @param {Partial<TodayBanner>} fields @returns {TodayBanner} */
  const make = (name, fields) => {
    const { top = '', big = '', foot = '' } = fields;
    return { kind: name, top, big, foot, lead: top, title: top, text: big, days: 0, marks: [], win: null, aria: `${top} ${big}。${foot}`, ...fields };
  };
  if (kind === 'none') return make('start', { top: '今日の対局', big: '週に1局', foot: '竜王戦を始める', text: '週に1局の竜王戦', aria: '今日の対局。週に1局の竜王戦を始める' });
  if (kind === 'paused') return make('paused', { top: '今日の対局', big: 'お休み中', foot: '日程を見る', aria: '今日の対局はお休み中。日程を見る' });
  if (kind === 'proxy') {
    const { proxy } = state;
    return make('proxy', { top: gameShort(proxy), big: '分身が指した', foot: '結果を見る', aria: `${proxy.label}は、分身が代わりに指しました。結果を見る` });
  }
  if (kind === 'done') {
    const { last, run } = state;
    return make('done', {
      top: gameShort(last), big: STEP_BIG[last.step] ?? (last.win ? '勝ち' : '負け'), foot: `${run.phase === 'done' ? '次の期は' : '次は'}${dayText(state.schedule.date)}`, marks: last.marks, win: last.win,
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
    case 'day': return make('day', { top: PHASE_NAMES[pending.phase], big: `${gameBig(pending)}!!`, foot: '今日が対局日', aria: `今日は${pending.label}の対局日。対局の準備をする` });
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
  return { title: gameShort(pending), text: `${kind === 'last' ? '指せるのは今日が最後' : '今日は対局の日'}。相手は${players[pending.opponentId]?.name ?? '棋士'}。${pending.stakes.goal}` };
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

/** 段ごとの、いちばん多い局の数(決勝トーナメントは1局なので、星取りを出さない)。 */
const PHASE_GAMES = Object.freeze({ ranking: 3, revival: 3, main: 0, playoff: 3, finals: 7 });
/**
 * 準備のシートの星取り。
 * @param {ReturnType<typeof import('./today-match.mjs').describeToday>} view
 * @returns {{ label: string, state: 'win' | 'loss' | 'now' | 'later' }[]}
 */
export function gameCells(view) {
  if (!view?.pending) return [];
  const { marks } = view;
  const { phase } = view.pending;
  // ランキング戦は「1回戦・決勝」と呼ぶので、星取りは局の数で言う。
  const label = (/** @type {number} */ no) => (phase === 'finals' || phase === 'playoff' ? `第${no}局` : `${no}局目`);
  return Array.from({ length: PHASE_GAMES[phase] ?? 0 }, (_, index) => ({
    label: label(index + 1), state: index < marks.length ? (marks[index] ? 'win' : 'loss') : index === marks.length ? 'now' : 'later',
  }));
}

/**
 * 日程のシートの、これからの対局の日。番勝負は局の番号を付ける(7局目より先は出さない)。ほかの段は、勝ち負けで次の相手が変わるので2つまで。
 * @param {ReturnType<typeof import('./today-match.mjs').describeToday>} view
 * @returns {{ label: string, day: string }[]}
 */
export function dateCells(view) {
  if (!view?.pending) return [];
  const { phase, gameNo } = view.pending;
  if (phase !== 'finals' && phase !== 'playoff') return upcomingDays(view.schedule, 2).map((day, index) => ({ label: index ? 'その次' : '次の対局', day }));
  return upcomingDays(view.schedule, Math.min(4, PHASE_GAMES[phase] - gameNo + 1)).map((day, index) => ({ label: `第${gameNo + index}局`, day }));
}

const PROXY_LINES = Object.freeze({
  pass: 'ランキング戦を通過したよ。次は決勝トーナメント！', main: '決勝トーナメントを勝ち抜いたよ。次は挑戦者決定三番勝負！', challenger: '竜王への挑戦者になったよ。次は七番勝負！',
  crown: '竜王になったよ！', defend: '竜王を防衛したよ！', out: '今期はここまで。次の期が、もう始まるよ', 'finals-lost': '今期はここまで。次の期で、また挑戦できるよ', 'title-lost': '竜王は失ったけれど、次の期でまた挑戦できるよ',
});
const PROXY_SCORES = Object.freeze({ ranking: 'ランキング戦は', revival: 'ランキング戦は', playoff: '三番勝負は', finals: '七番勝負は' });
/** 分身の結果のシートの文。来られなかったことは責めない(D:7-1)。 @param {any} proxy */
export function proxyText({ phase, marks, step, win }) {
  const score = PROXY_SCORES[phase] ? `${PROXY_SCORES[phase]}${scoreText(marks)}。` : '';
  return `来られなかったあいだに、分身があなたの強さで指したよ。${score}${PROXY_LINES[step] ?? (win ? 'このまま行こう！' : 'まだ取り返せるよ！')}`;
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
const gameHead = ({ phase, round, gameNo }) => (phase === 'finals' ? `七番勝負 第${gameNo}局` : phase === 'playoff' ? `三番勝負 第${gameNo}局` : gameShort({ phase, round, gameNo }));

/**
 * ドットの字で前もって作る字(scripts/build/build-dot-letters.mjs)。smallは札の上の行と帯、big22は5字までの大きな字、big17は6字から、big20はシートの見出し(ペア将棋・今週のお祭りのシートの見出しも)。
 * 札の言葉を変えて足りない字が出たら、today-words.test.mjsが落ちる。
 */
export const DOT_TEXTS = Object.freeze({
  small: `${Object.values(SHORT_NAMES).join('')}${Object.values(PHASE_NAMES).join('')}第局回戦決勝0123456789まで延期中${WEEKDAYS.join('')}曜日に対局今日が対局日月まで指せる指せるのは今日が最後次は次の期は結果を見る`,
  big22: '第1234567局!!12回戦決勝あと日あした今日まで勝ち負け通過突破挑戦者竜王防衛',
  big17: '分身が指した一発勝負!!',
  big20: `七番勝負三番勝負 第1234567局${Object.values(SHORT_NAMES).join('')}12回戦決勝日程と道のりほかの棋士の結果分身が勝ち負け今日の対局ペア将棋杯今週のお祭り判子帳`,
});
