// 大会の対局の舞台(docs/design/match-stage-design.md)。竜王戦・名人戦の1局を、ふつうの対局と見分けられる形にする。
// 重さは3段階: ふつうの1局(plain)は対局の札だけ、大一番(big)は開幕の札も、タイトル戦(title)は対局場・和室の背景・封じ手・肩書の名札も。
// 期の保存形式は読むだけで、書き換えない。画面には、対局を始めたときに作った舞台をそのまま持たせる(終局後に次の局へ変わらないように)。

import { USER_ID } from '../events/ryuo/ryuo.mjs';

/** 二日制のタイトル戦で、1日目を終える手数。この手数を越えて最初に指したプレイヤーの手を、封じ手にする。 */
export const STAGE_SEAL_PLY = 40;
/** 開幕の札と封じ手の札を出しておく時間。振り駒の知らせ(FURIGOMA_SHOW_MS)とそろえる。 */
export const STAGE_CARD_MS = 1800;

const EVENTS = Object.freeze({
  ryuo: { name: '竜王戦', title: '竜王' },
  meijin: { name: '名人戦', title: '名人' },
  // 奨励会(docs/design/shoreikai-design.md)。タイトル戦はない。期の番号の代わりに、いまの段階の名前(pending.eventText)を出す。
  shoreikai: { name: '奨励会', title: '四段' },
  // 研修会(docs/design/kenshukai-design.md)。奨励会と同じく、いまの段階の名前を出す。
  kenshukai: { name: '研修会', title: 'Sクラス' },
  // 団体戦(docs/design/team-battle-design.md)。大会の名前(pending.eventText)を出す。
  team: { name: '団体戦', title: '優勝' },
  // 棋士の1年(docs/design/pro-year-design.md)。棋戦ごとに名前とタイトルが変わる(pending.eventText・pending.titleName)。
  'pro-year': { name: '棋士の1年', title: 'タイトル' },
  // ペア将棋(docs/design/pair-shogi-design.md)。1局だけか、4組のペア杯(pending.eventText)。
  pair: { name: 'ペア将棋', title: '優勝' },
  // 今週のお祭り(docs/design/weekly-festival-design.md)。週替わりの決まりの1局(pending.eventText)。
  weekly: { name: '今週のお祭り', title: '優勝' },
  // 五人抜き(docs/design/gonin-nuki-design.md)。終盤だけの5連戦。
  gonin: { name: '五人抜き', title: '五人抜き' },
  // 好敵手に申し込んだ1局(docs/design/rival-design.mdの9章)。
  friendly: { name: '非公式戦', title: '非公式戦' },
});
/** 今日の対局(docs/design/today-match-design.md)は、いまの期の棋戦の舞台を使う(前の版の保存は竜王戦)。 @param {any} season @returns {'ryuo' | 'meijin'} */
const todayEvent = (season) => (season?.event === 'meijin' ? 'meijin' : 'ryuo');

/**
 * タイトル戦の対局場。タイトル戦は、全国の旅館・ホテル・お寺をまわって指す(実在の会場の名前は使わず、土地と様子だけ)。
 * 期と局の番号で決まるので、同じ局はいつも同じ対局場になる。
 */
export const STAGE_VENUES = Object.freeze([
  '東京・庭園のある料亭',
  '京都・古いお寺の大広間',
  '福岡・海の見えるホテル',
  '北海道・湖のほとりの宿',
  '山形・桜の城下町の旅館',
  '静岡・富士山の見えるホテル',
  '鹿児島・湯けむりの宿',
  '新潟・雪見の宿',
  '石川・茶室のある料亭',
  '大阪・お城の見える料亭',
  '奈良・古いお寺の書院',
  '広島・瀬戸内の島の宿',
  '宮城・松島をのぞむ宿',
  '長野・高原のホテル',
]);

function hashText(text) {
  let hash = 2166136261;
  for (const char of text) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** 今日の対局の、対局場の種(大会の本体や、もう片方の棋戦と同じ並びにしない)。 @param {{ event?: string } | null} season */
export const todayVenueEvent = (season) => (todayEvent(season) === 'meijin' ? 'today-meijin' : 'today');
/** 期と局で決まる対局場。 */
export function stageVenue(event, no, gameNo) {
  return STAGE_VENUES[hashText(`${event}:${no}:${gameNo}`) % STAGE_VENUES.length];
}

/**
 * 番勝負の、この1局に賭けているもの。tone: final(最終局) / reach(あと1勝) / kadoban(負ければ終わり) / ''。
 * @param {{ need: number, winsUser: number, winsOpponent: number, goal: string, finish: string, prize: string }} input
 *   goalは「竜王」「防衛」「挑戦者」など、あと何勝の前に付ける言葉。finishは、勝てば決まるときの言葉(「竜王」「竜王を防衛」など)。
 *   prizeは、最終局で勝ったほうが手にするもの(「竜王」「挑戦者」)。
 */
export function seriesStakes({ need, winsUser, winsOpponent, goal, finish, prize }) {
  const myLeft = Math.max(1, need - winsUser);
  const theirLeft = Math.max(1, need - winsOpponent);
  if (myLeft === 1 && theirLeft === 1 && need > 1) return { tone: 'final', text: `最終局・勝ったほうが${prize}` };
  if (myLeft === 1) return { tone: 'reach', text: `勝てば${finish}` };
  if (theirLeft === 1) return { tone: 'kadoban', text: 'カド番・負ければ終わり' };
  return { tone: '', text: `${goal}まであと${myLeft}勝` };
}

/** 研修会と奨励会の入会試験。大会の名前(pending.eventText)と回の名前の両方に「入会試験」が入る。 */
const EXAM_EVENTS = new Set(['shoreikai', 'kenshukai']);
const EXAM_NAME = '入会試験';

/**
 * 対局を始めるときの舞台。期の保存形式から、対局の札・開幕の札・名札・やこび姫の一言を作る。
 * stakesは、期の画面と同じ「この1局に賭けているもの」(竜王戦はpendingStakes、名人戦はdescribeMeijinSeasonのstakes)。
 * @param {{
 *   event: 'ryuo' | 'meijin' | 'shoreikai' | 'kenshukai' | 'team' | 'pro-year' | 'today' | 'pair' | 'weekly' | 'gonin' | 'friendly', season: any, label?: string, userName?: string,
 *   stakes?: { goal?: string, win?: string, text?: string, boss?: boolean } | null,
 * }} input
 */
export function describeMatchStage({ event, season, label = '', userName = '', stakes = null }) {
  const pending = season?.pending;
  if (!pending) return null;
  const info = event === 'pro-year'
    ? { name: pending.eventText ?? EVENTS['pro-year'].name, title: pending.titleName ?? EVENTS['pro-year'].title }
    : EVENTS[event === 'today' ? todayEvent(season) : event] ?? EVENTS.ryuo;
  const opponent = season.players?.[pending.opponentId] ?? null;
  const you = userName || 'あなた';
  const stageLabel = label || pending.label || '';
  const series = pending.kind === 'finals' ? season.finals
    : pending.kind === 'playoff' && (event === 'ryuo' || event === 'today') ? season.playoff
      : null;
  const title = pending.kind === 'finals' && Boolean(series);
  const seriesInfo = series ? (() => {
    const winsUser = series.wins?.[USER_ID] ?? 0;
    const winsOpponent = series.wins?.[pending.opponentId] ?? 0;
    const defense = title && series.a === USER_ID;
    const goal = title ? (defense ? '防衛' : info.title) : '挑戦者';
    const finish = title ? (defense ? `${info.title}を防衛` : info.title) : '挑戦者';
    return {
      need: series.need,
      winsUser,
      winsOpponent,
      defense,
      marks: (series.games ?? []).map(({ winner }) => (winner === USER_ID ? 'win' : 'loss')),
      gameNo: (series.games ?? []).length + 1,
      ...seriesStakes({ need: series.need, winsUser, winsOpponent, goal, finish, prize: title ? info.title : '挑戦者' }),
    };
  })() : null;
  const weight = title ? 'title' : series || pending.kind === 'playoff' || stakes?.boss ? 'big' : 'plain';
  // 大一番は「勝てば○○」、ふつうの1局は「目標まであと何勝」(期の画面と同じ言葉)。
  const winText = stakes?.win ? `勝てば${stakes.win.replace(/[！!]$/, '')}` : '';
  const stakesText = seriesInfo?.text ?? ((weight === 'big' && winText) || stakes?.goal || stakes?.text || '');
  const tone = seriesInfo?.tone ?? '';
  // タイトル戦では、タイトルを持っている側に肩書を付ける(竜王 ○○・挑戦者 ○○)。
  const holderIsUser = title && seriesInfo?.defense === true;
  const opponentRole = title ? (holderIsUser ? '挑戦者' : info.title) : '';
  const userRole = title ? (holderIsUser ? info.title : '挑戦者') : '';
  // ペア将棋は、相手の2人の名前を並べる。
  const opponentName = event === 'pair' && pending.opponents ? pending.opponents.map((id) => season.players?.[id]?.name ?? '').filter(Boolean).join('・') : opponent?.name ?? '';
  const sides = title
    ? [
      { role: info.title, name: holderIsUser ? you : opponentName, you: holderIsUser },
      { role: '挑戦者', name: holderIsUser ? opponentName : you, you: !holderIsUser },
    ]
    : [{ role: 'あなた', name: you, you: true }, { role: opponent?.dan ?? '', name: opponentName, you: false }];
  return {
    event,
    weight,
    eventText: event === 'shoreikai' || event === 'kenshukai' || event === 'team' || event === 'pair' || event === 'weekly' || event === 'gonin' || event === 'friendly' ? pending.eventText ?? info.name
      : event === 'pro-year' ? `${season.no}年度 ${info.name}` : `第${season.no}期 ${info.name}`,
    label: stageLabel,
    // 札では、大会の名前と重ねない(「第7期 竜王戦」の下の「七番勝負 第3局」、「研修会 入会試験（D2受験）」の下の「1局目」)。
    shortLabel: stageLabel.startsWith(info.name) ? stageLabel.slice(info.name.length).trim()
      : EXAM_EVENTS.has(event) && pending.eventText?.includes(EXAM_NAME) && stageLabel.startsWith(EXAM_NAME) ? stageLabel.slice(EXAM_NAME.length).trim()
        : stageLabel,
    venue: title ? stageVenue(event === 'today' ? todayVenueEvent(season) : event, season.no, seriesInfo?.gameNo ?? 1) : '',
    // 棋士の1年は、五番勝負のタイトル戦は1日で指す(pending.twoDay)。
    twoDay: title && (event !== 'pro-year' || Boolean(pending.twoDay)),
    marks: seriesInfo?.marks ?? [],
    need: seriesInfo?.need ?? 0,
    score: seriesInfo && seriesInfo.marks.length ? `${seriesInfo.winsUser}勝${seriesInfo.winsOpponent}敗` : '',
    stakes: stakesText,
    tone,
    sides,
    opponentRole,
    userRole,
    scenery: stageScenery(event, pending, title, season),
    longestDay: event === 'meijin' && pending.kind === 'league' && season.cls === 'A' && pending.round === season.rounds - 1,
    // 期が一言を決めている対局(棋士の1年の研究会など)は、その一言。
    coachLine: pending.coachLine
      ?? stageCoachLine({ weight, tone, title: info.title, label: stageLabel, stakesText, win: stakes?.win ?? '', first: seriesInfo ? seriesInfo.marks.length === 0 : false, defense: holderIsUser }),
  };
}

/**
 * 背景の景色(docs/design/tournament-match-presence-design.mdの5章)。
 * 竜王戦は勝ち上がるほど山の上へ(麓・中腹・雪の稜線)、名人戦は暮れていく空、タイトル戦は今の金屏風。
 * 奨励会は道場(畳と木の壁)。三段リーグだけは、名人戦と同じ暮れていく空(夕方の将棋会館。docs/design/shoreikai-design.mdの7-2)。
 * 研修会も道場。
 */
function stageScenery(event, pending, title, season) {
  if (title) return 'title';
  if (event === 'shoreikai') return pending.kind === 'league' ? 'sky' : 'dojo';
  if (event === 'kenshukai') return 'dojo';
  // 団体戦は大会の会場(名人戦と同じ暮れていく空の明かり)。
  if (event === 'team') return 'sky';
  // ペア将棋: 1局だけは道場、ペア杯は大会の会場。
  if (event === 'pair') return season.kind === 'cup' ? 'sky' : 'dojo';
  // 今週のお祭り: 人の集まる会場。
  if (event === 'weekly') return 'sky';
  // 五人抜き: 道場。
  if (event === 'gonin') return 'dojo';
  // 好敵手に申し込んだ1局: 道場。
  if (event === 'friendly') return 'dojo';
  // 棋士の1年: 予選は将棋会館の対局室(道場)、本戦・リーグ・順位戦は暮れていく空。研究会・将棋まつりの対局も道場。
  if (event === 'pro-year') return /予選/.test(pending.label ?? '') || (pending.kind !== 'game' && pending.kind !== 'finals') ? 'dojo' : 'sky';
  if (event === 'meijin' || (event === 'today' && todayEvent(season) === 'meijin')) return 'sky';
  if (pending.kind === 'playoff') return 'snow';
  if (pending.phase === 'main') return 'mid';
  return 'foot';
}

/** 名人戦の空の色の段(手数で暮れる)。昼・夕方・夜・深夜。 */
export const SKY_PHASE_PLIES = Object.freeze({ evening: 40, night: 80, midnight: 120 });
/**
 * @param {number} ply いまの手数
 * @returns {"day" | "evening" | "night" | "midnight"}
 */
export function skyPhase(ply) {
  if (ply > SKY_PHASE_PLIES.midnight) return 'midnight';
  if (ply > SKY_PHASE_PLIES.night) return 'night';
  if (ply > SKY_PHASE_PLIES.evening) return 'evening';
  return 'day';
}

/** 対局を始めたときの、やこび姫の一言。ふつうの1局は、いつもの一言のまま(null)。 */
function stageCoachLine({ weight, tone, title, label, stakesText, win, first, defense }) {
  if (weight === 'plain') return null;
  if (weight === 'title') {
    if (tone === 'final') return `いよいよ最終局！ 勝ったほうが${title}だよ、思い切りいこう！`;
    if (tone === 'reach') return defense ? `あと1勝で防衛だよ！ いつも通りに指そう！` : `あと1勝で${title}だよ！ 落ち着いていこう！`;
    if (tone === 'kadoban') return 'ここがカド番だよ！ この一局だけに集中しよう！';
    if (first) return `${label}！ ${title}をかけた大舞台、いつも通りにいこう！`;
    return `${label}！ ${stakesText}だよ！`;
  }
  if (tone === 'reach') return `${stakesText}！ ここが大一番だよ！`;
  if (tone === 'kadoban') return 'カド番だよ！ この一局に集中しよう！';
  if (win) return `大一番だよ！ ${stakesText}だね！`;
  return `ここが大一番！ ${stakesText}だよ！`;
}

/**
 * 封じ手にするプレイヤーの手の手数(指したあとの手数)。STAGE_SEAL_PLYを越えて、最初にプレイヤーが指した手。
 * 先手のプレイヤーの手は、指したあとの手数が奇数になる。
 * @param {'black' | 'white'} userColor
 */
export function stageSealPly(userColor) {
  const first = STAGE_SEAL_PLY + 1;
  const odd = first % 2 === 1;
  return (userColor === 'black') === odd ? first : first + 1;
}

/** いまの手数での、二日制の何日目か。二日制でないときは空。 */
export function stageDay(stage, ply, userColor) {
  if (!stage?.twoDay) return '';
  return ply >= stageSealPly(userColor) ? '2日目' : '1日目';
}

/** 封じ手の予告を出し始める、プレイヤーの残りの手番の数(docs/design/seal-break-design.mdの2-1)。 */
export const SEAL_COUNTDOWN_FROM = 3;

/**
 * 封じ手の予告。いまの手数plyから、封じ手まであと何回プレイヤーが指すか(封じ手の手を含む)。
 * nextは、プレイヤーの手番で次の手が封じ手のとき。封じ手のあと(とまだ遠いとき)はnull。
 * @param {number} ply いまの手数(指した手の数)
 * @param {'black' | 'white'} userColor
 * @returns {{ left: number, next: boolean } | null}
 */
export function sealCountdown(ply, userColor) {
  const sealPly = stageSealPly(userColor);
  if (!Number.isInteger(ply) || ply >= sealPly) return null;
  const left = Math.ceil((sealPly - ply) / 2);
  if (left > SEAL_COUNTDOWN_FROM) return null;
  return { left, next: ply === sealPly - 1 };
}

/** 対局の札の日付の言葉(1日目・あと2手で封じ手／次の手が封じ手／2日目)。 */
export function stageDayLabel(stage, ply, userColor) {
  const day = stageDay(stage, ply, userColor);
  if (day !== '1日目') return day;
  const countdown = sealCountdown(ply, userColor);
  if (!countdown) return day;
  return countdown.next ? '次の手が封じ手' : `1日目・あと${countdown.left}手で封じ手`;
}
