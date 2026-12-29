// 奨励会のやこび姫・師匠・羽音の台詞(docs/design/shoreikai-design.mdの13章)。画面に依存しない。
// やこび姫は、次にすることを短く言う。負けを責めない(D:7)。羽音は感嘆符を使わない冷静な口調(ryuo-story.mjsと同じ)。

import { SANDAN, rankLabel } from './shoreikai.mjs';

/** 入口のやこび姫の一言(吹き出しは2行まで。斜め読みで伝わる長さに。U:3-5)。 */
export function entryTalk({ pro = null, runs = 0 } = {}) {
  if (pro) return `棋士番号${pro.kishiNumber}号のあなた！ 別の師匠や受験級で、もう一回歩いてみる？`;
  if (runs > 0) return 'もう一度、入会試験から始めよう。今度こそ四段をつかむよ！';
  return 'プロへの入口、奨励会だね！ まずは入会試験。師匠と受ける級を選ぼう！';
}

/** 受験級を選んだときの一言(近道と、試験の相手の強さ)。 */
export function examRankTalk(rank, recommended) {
  const label = rankLabel(rank);
  if (rank === recommended) return `${label}からの受験がちょうどいいよ！ 今の棋力にぴったりだね`;
  if (rank > recommended) return `${label}に挑戦するんだね！ 上の級ほど四段は近いけど、試験も手ごわいよ`;
  return `${label}からコツコツ登るんだね！ そのぶん道のりは長くなるよ`;
}

const MENTOR_LINES = Object.freeze({
  static: {
    enter: '推薦状は書いておいた。まずは居飛車の本筋を、体に覚えさせなさい',
    pass: '合格だな。ここからが本番だ。一局ごとに、自分の手を問い直しなさい',
    fail: '一度落ちたくらいで折れるな。次までに、見直す手があるはずだ',
    promote: '昇級か。悪くない将棋だった。浮かれず、次の一段を見なさい',
    dan: '有段者になったな。ここからは、一手の甘さが命取りになる',
    league: '三段リーグは空気から違う。余計なことは考えず、盤だけ見なさい',
    jiten: '次点か。悔しかろうが、力はもう届いている',
    pro: 'よく抜けたな。今日から棋士だ。これを持っていきなさい、扇子だ',
    retired: 'よく指し切った。盤から離れても、お前の将棋は消えん',
  },
  ranging: {
    enter: '推薦状は用意したぞ。居飛車でも振り飛車でも、自分の武器を一つ磨きなさい',
    pass: '合格だな。例会では、駒をさばく感触を大事にしなさい',
    fail: '負けても、指した手は無駄にならん。また受ければいい',
    promote: 'いいさばきだったぞ。その手つきで上へ行きなさい',
    dan: '初段だな。軽やかさの中に、粘りを足していくといい',
    league: '三段リーグか。苦しい将棋ほど、駒を軽くして道を探しなさい',
    jiten: '次点だな。もう扉に手が掛かっている',
    pro: '四段か、見事だな。祝いの扇子だ、大事に使いなさい',
    retired: 'よく頑張ったな。ここまで積んだ将棋は、お前の宝だ',
  },
  both: {
    enter: '推薦状だ。居飛車も振り飛車も、食わず嫌いせず指してみなさい',
    pass: '合格だな。どんな戦型でも、最後に読み勝てばいい',
    fail: '負けた一局がいちばんの教材だ。次で取り返しなさい',
    promote: '昇級だな。引き出しを増やして、さらに厚みを出しなさい',
    dan: '段位か。形に縛られず、局面の急所を見る目を養いなさい',
    league: '三段リーグだ。勝ち切る一手を、最後まで探し抜きなさい',
    jiten: '次点か。本当にあと半歩だな',
    pro: '四段昇段だ。わしからは扇子を贈ろう。棋士として存分に指しなさい',
    retired: 'ここまでよく戦った。胸を張っていい',
  },
});

/**
 * 師匠の一言。
 * @param {{ name: string, dan: string, party?: string } | null} mentor
 * @param {'enter' | 'pass' | 'fail' | 'promote' | 'dan' | 'league' | 'jiten' | 'pro' | 'retired'} moment
 */
export function mentorLine(mentor, moment) {
  if (!mentor) return '';
  const lines = MENTOR_LINES[mentor.party] ?? MENTOR_LINES.static;
  return lines[moment] ?? '';
}

/** 羽音の一言(淡々として親しみのある口調。感嘆符と敬語を使わない。docs/guide/characters.md)。 */
export const HANANE_SHOREIKAI_LINES = Object.freeze({
  first: '天鷺羽音。三段リーグにいるよ。入ったばかりの人と話すの、ちょっと珍しいね',
  promoted: '四段で待ってるからね',
  league: '三段リーグって、結局は一局ずつなんだよね。私もそうやって抜けたよ',
  // 羽音がまだ三段で、同じ三段リーグを戦うとき(先に抜けた人の言葉を言わない。docs/design/pro-year-design.mdの23章)。
  leagueRival: '同じリーグだね。上がれるのは2人だけ。……手は抜かないよ',
  pro: 'やっと来たね。……じゃあ、次は公式戦の盤で会おう',
});

/**
 * 次の1局の、やこび姫の一言。
 * @param {any} view describeShoreikaiの形
 */
export function pendingTip(view) {
  const pending = view?.pending;
  if (!pending) return '';
  const opponent = pending.opponent;
  if (pending.kind === 'exam1') {
    const exam = view.exam;
    if (exam.losses === 2) return 'あと1敗で終わりだけど、勝てばつながるよ！ 深呼吸していこう！';
    return `一次試験は受験者どうし。4勝で突破だよ！（いま${exam.wins}勝${exam.losses}敗）`;
  }
  if (pending.kind === 'exam2') return '二次試験は奨励会員が相手。1勝で合格だよ！ 思い切ってぶつかろう！';
  if (pending.kind === 'league') {
    const outlook = view.league?.outlook;
    if (opponent?.story === 'hanane') return '相手は羽音さん！ 終盤の読みが鋭いから、序盤で優位に立ちたいね';
    if (pending.stakes.win === '四段') return '勝てば四段だよ！ 気負わず、いつもの将棋を指そうね！';
    if (outlook === 'self') return '残り全勝なら自力で四段！ 1局ずついこう';
    if (outlook === 'others') return '全勝して吉報を待とう！ まずは目の前の1勝からだよ！';
    if (outlook === 'clinched') return 'もう四段は確定だね！ 最後まで気持ちよく指し切ろう！';
    return '今期は厳しいけど、勝ち越せば来期の順位がよくなるよ！';
  }
  if (opponent?.peer) return `同期の${opponent.name}さんと勝負！ 負けられないね！`;
  if (pending.stakes.warning) return view.point
    ? '降級点がついてるから踏ん張りどころ。ここで勝って流れを変えよう！'
    : `${pending.stakes.warning}。でも勝てば跳ね返せるよ。落ち着いていこう！`;
  if (pending.stakes.win) return `ここを勝てば、${pending.stakes.win}だよ！`;
  if (view.progress?.streak >= 2) return `${view.progress.streak}連勝中！ この勢いのまま${view.word}を狙おう！`;
  return `${view.word}まであと${view.progress?.winsLeft ?? '?'}勝！ 1局ずついこうね`;
}

/**
 * 対局から戻ったときの判子(1局の出来事のうち、いちばん大きいもの)。
 * @param {{ kind: string, rank?: number, mark?: string, word?: string, text: string }[]} events
 * @returns {null | { seal: string, title: string, sub: string, weight: 'mid' | 'big' | 'max', tone: 'good' | 'soft' }}
 */
export function eventStamp(events = []) {
  const order = ['pro', 'league-entry', 'pass', 'transfer', 'promote', 'jiten', 'exam-first', 'extend', 'clear', 'demote', 'point', 'sandan-point', 'fail', 'retired'];
  const event = [...events].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0];
  if (!event) return null;
  switch (event.kind) {
    case 'pro': return { seal: '四段', title: '四段昇段！', sub: event.text, weight: 'max', tone: 'good' };
    case 'league-entry': return { seal: '三段', title: '三段昇段！ 三段リーグへ', sub: '上位に入れば、四段（プロ）', weight: 'big', tone: 'good' };
    case 'pass': return { seal: '合格', title: '入会試験に合格！', sub: `${event.text}。今日から奨励会員`, weight: 'big', tone: 'good' };
    case 'transfer': return { seal: '編入', title: '奨励会6級に編入！', sub: `${event.text}。今日から奨励会員`, weight: 'big', tone: 'good' };
    case 'promote': return { seal: event.word === '昇段' ? '昇段' : '昇級', title: `${rankLabel(event.rank ?? 0)}に${event.word}！`, sub: event.mark ? `${event.mark}で` : '', weight: (event.rank ?? 0) >= 6 ? 'big' : 'mid', tone: 'good' };
    case 'jiten': return { seal: '次点', title: '次点', sub: event.text, weight: 'mid', tone: 'soft' };
    case 'exam-first': return { seal: '通過', title: '一次試験通過！', sub: '次は二次試験。奨励会員に1勝で合格', weight: 'mid', tone: 'good' };
    case 'extend': return { seal: '延長', title: '勝ち越しで延長', sub: '年齢制限まで、あと1期', weight: 'mid', tone: 'good' };
    case 'clear': return { seal: '解消', title: '降級点が消えた！', sub: '流れが戻ってきたね', weight: 'mid', tone: 'good' };
    case 'demote': return { seal: '降級', title: event.text, sub: 'もう一度、上がろう', weight: 'mid', tone: 'soft' };
    case 'point': return { seal: '点', title: '降級点がついた', sub: '勝ち越せば消えるよ', weight: 'mid', tone: 'soft' };
    case 'sandan-point': return { seal: '点', title: event.text, sub: '来期で取り返そう', weight: 'mid', tone: 'soft' };
    case 'fail': return { seal: '再挑戦', title: '入会試験は不合格', sub: 'すぐに受け直せるよ', weight: 'mid', tone: 'soft' };
    case 'retired': return { seal: '退会', title: '奨励会を退会', sub: event.text, weight: 'mid', tone: 'soft' };
    default: return null;
  }
}

/** 師匠が話す場面(出来事から)。 */
export function mentorMoment(events = []) {
  const kinds = events.map(({ kind }) => kind);
  if (kinds.includes('pro')) return 'pro';
  if (kinds.includes('league-entry')) return 'league';
  if (kinds.includes('pass') || kinds.includes('transfer')) return 'pass';
  if (kinds.includes('fail')) return 'fail';
  if (kinds.includes('jiten')) return 'jiten';
  if (kinds.includes('retired')) return 'retired';
  const promote = events.find(({ kind }) => kind === 'promote');
  if (promote) return (promote.rank ?? 0) >= 6 ? 'dan' : 'promote';
  return null;
}

/** 三段の言葉(画面の見出しに使う)。 */
export const SANDAN_LABEL = rankLabel(SANDAN);
