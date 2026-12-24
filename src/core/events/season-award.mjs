// 大会(竜王戦・名人戦)の期の終わりの表彰式で渡す賞状と、賞状帳(これまでの賞状)の保存。
// 設計は docs/design/season-award-design.md。賞状は縦書きで見せるので、数字は漢数字にして返す。

import { partnerEntry } from '../progress/partner.mjs';

export const AWARDS_KEY = 'yacobihime:shogi-match:awards';
const MAX_AWARDS = 200;

/** 賞状の格。金(タイトル)・銀(タイトル戦に出た)・朱(優勝・昇級・進出)・敢闘(それ以外。最後まで戦ったことをたたえる)。 */
export const AWARD_GRADES = Object.freeze(['gold', 'silver', 'red', 'fight']);

const DIGITS = '〇一二三四五六七八九';

/** 整数を漢数字に(1〜9999。十・百・千の位取り。0は〇)。 */
export function kanjiNumber(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 0) return String(value);
  if (n === 0) return DIGITS[0];
  if (n >= 10000) return String(n).split('').map((digit) => DIGITS[Number(digit)]).join('');
  let text = '';
  const units = [[1000, '千'], [100, '百'], [10, '十']];
  let rest = n;
  for (const [unit, label] of units) {
    const digit = Math.floor(rest / unit);
    if (digit) text += (digit === 1 ? '' : DIGITS[digit]) + label;
    rest %= unit;
  }
  if (rest) text += DIGITS[rest];
  return text;
}

/** 文の中の数字を漢数字に。 */
export const kanjiText = (text) => String(text ?? '').replace(/\d+/g, (digits) => kanjiNumber(Number(digits)));

/** 日付を賞状の書き方に(年は一字ずつ、例: 二〇二六年十月二十二日)。 */
export function kanjiDate(at) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  const year = String(date.getFullYear()).split('').map((digit) => DIGITS[Number(digit)]).join('');
  return `${year}年${kanjiNumber(date.getMonth() + 1)}月${kanjiNumber(date.getDate())}日`;
}

const record = (wins, losses) => `${wins}勝${losses}敗`;

/**
 * 竜王戦の期の賞状。
 * @param {{ no: number, mode: string, result: { outcome: string, startGroup: number, newGroup: number, promoted?: boolean, wins: number, losses: number, path?: { stage: string, text: string }[] } }} season 終わった期
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function ryuoAward(season, { playerName = 'あなた', at = Date.now() } = {}) {
  const result = season.result;
  const group = `${result.startGroup}組`;
  const ranking = result.path?.find((step) => step.stage === 'ranking');
  const defense = season.mode === 'defense';
  /** @type {{ grade: string, prize: string }} */
  let rank;
  switch (result.outcome) {
    case 'champion': rank = { grade: 'gold', prize: defense ? '竜王防衛' : '竜王獲得' }; break;
    case 'defense-lost': rank = { grade: 'silver', prize: '竜王戦七番勝負 出場' }; break;
    case 'finals-lost': rank = { grade: 'silver', prize: '竜王挑戦' }; break;
    case 'playoff-lost': rank = { grade: 'red', prize: '挑戦者決定三番勝負 進出' }; break;
    case 'main-out': rank = { grade: 'red', prize: '決勝トーナメント 進出' }; break;
    default:
      if (ranking?.text === '優勝') rank = { grade: 'red', prize: `${group} 優勝` };
      else if (ranking?.text?.startsWith('準優勝')) rank = { grade: 'red', prize: `${group} 準優勝` };
      else if (result.promoted) rank = { grade: 'red', prize: `${group} 昇級` };
      else rank = { grade: 'fight', prize: `${group}ランキング戦 出場` };
  }
  // 昇級は、組の賞(朱・敢闘)にだけ添える(竜王・挑戦者は1組に入るので、書かなくてよい)。
  const notes = result.promoted && (rank.grade === 'red' || rank.grade === 'fight') && !rank.prize.endsWith('昇級') ? [`${result.newGroup}組へ昇級`] : [];
  return makeAward({
    tournament: 'ryuo', name: '竜王戦', seal: '竜', no: season.no, ...rank, notes,
    entry: defense ? '竜王' : `${group}ランキング戦`, wins: result.wins, losses: result.losses, playerName, at,
  });
}

/**
 * 名人戦(順位戦)の期の賞状。
 * @param {{ no: number, mode?: string, cls: string, result: { cls: string, outcome: string, wins: number, losses: number, place: number | null } }} season 終わった期
 * @param {{ playerName?: string, at?: number, classLabels: Record<string, string>, nextClass?: string | null }} options
 */
export function meijinAward(season, { playerName = 'あなた', at = Date.now(), classLabels, nextClass = null }) {
  const result = season.result;
  const cls = classLabels[result.cls] ?? '';
  /** @type {{ grade: string, prize: string }} */
  let rank;
  switch (result.outcome) {
    case 'meijin': rank = { grade: 'gold', prize: '名人獲得' }; break;
    case 'defend': rank = { grade: 'gold', prize: '名人防衛' }; break;
    case 'challenger': rank = { grade: 'silver', prize: '名人挑戦' }; break;
    case 'lost-title': rank = { grade: 'silver', prize: '名人戦七番勝負 出場' }; break;
    case 'promote': rank = { grade: 'red', prize: `${cls}順位戦 ${result.place ?? ''}位`.replace(/ 位$/, '') }; break;
    default: rank = { grade: 'fight', prize: `${cls}順位戦 出場` };
  }
  const notes = result.outcome === 'promote' && nextClass && classLabels[nextClass] ? [`${classLabels[nextClass]}へ昇級`] : [];
  return makeAward({
    tournament: 'meijin', name: '名人戦', seal: '名', no: season.no, ...rank, notes,
    entry: season.mode === 'defense' ? '名人' : `${cls}順位戦`, wins: result.wins, losses: result.losses, playerName, at,
  });
}

/**
 * 奨励会で四段になったときの免状(docs/design/shoreikai-design.mdの13章)。noは棋士番号。
 * @param {{ id: number, kishiNumber: number, entryRank: string, wins: number, losses: number, mentor?: string }} run 四段になった挑戦の要約
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function shoreikaiAward(run, { playerName = 'あなた', at = Date.now() } = {}) {
  const award = makeAward({
    tournament: 'shoreikai', name: '奨励会', seal: '奨', no: run.kishiNumber, grade: 'gold', prize: '四段',
    notes: run.mentor ? [`師匠 ${run.mentor}`] : [], entry: `${run.entryRank}`, wins: run.wins, losses: run.losses, playerName, at,
  });
  return { ...award, id: `shoreikai-${run.id}` };
}

/**
 * 研修会の賞状(docs/design/kenshukai-design.mdの4章)。A2に上がったとき(奨励会6級への編入の資格)と、Sに上がったとき(修了証)。
 * noは、上がったクラスの番号(A2は10、Sは12)。
 * @param {{ id: number, cls: number, label: string, entry: string, wins: number, losses: number }} run 上がった挑戦の要約
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function kenshukaiAward(run, { playerName = 'あなた', at = Date.now() } = {}) {
  const top = run.label === 'S';
  const award = makeAward({
    tournament: 'kenshukai', name: '研修会', seal: '研', no: run.cls, grade: top ? 'gold' : 'red',
    prize: `${run.label}クラス昇級`, notes: top ? [] : ['奨励会6級への編入の資格'], entry: `${run.entry}クラス`,
    wins: run.wins, losses: run.losses, playerName, at,
  });
  return { ...award, id: `kenshukai-${run.id}-${run.label}` };
}

/**
 * 団体戦の優勝の賞状(docs/design/team-battle-design.mdの4章の12)。チームの名前と仲間の名前を添える。
 * @param {{ id: string, name: string, team: string, members: string[], wins: number, losses: number }} run 優勝した大会の要約
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function teamAward(run, { playerName = 'あなた', at = Date.now() } = {}) {
  const award = makeAward({
    tournament: 'team', name: run.name, seal: '団', no: 1, grade: 'gold', prize: '団体優勝',
    notes: [run.team, ...run.members.map((member) => `${member}とともに`)].slice(0, 3), entry: run.team,
    wins: run.wins, losses: run.losses, playerName, at,
  });
  return { ...award, id: `team-${run.id}` };
}

/**
 * 団体戦の段階ごとの表彰式(docs/design/team-battle-design.mdの20章)で渡す賞状。団体の入賞(3位まで)と個人賞。
 * 全国優勝(プロは優勝)は、今までの団体優勝の賞状(teamAward)。
 * @param {{ id: string, kind: 'team' | 'player', name: string, stageName: string, prize: string, grade: string, team: string, seat?: string, wins: number, losses: number }} entry
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function teamStageAward(entry, { playerName = 'あなた', at = Date.now() } = {}) {
  const award = makeAward({
    tournament: entry.kind === 'player' ? 'team-player' : 'team-stage', name: entry.name, seal: '団', no: 1, grade: entry.grade,
    prize: entry.prize, notes: [entry.team, entry.seat ?? ''].filter(Boolean), entry: entry.team,
    wins: entry.wins, losses: entry.losses, playerName, at,
  });
  return { ...award, id: entry.id, stageName: entry.stageName, seat: entry.seat ?? '' };
}

/**
 * 棋士の1年(docs/design/pro-year-design.md)のタイトル獲得・防衛・奪還と棋戦優勝の賞状。期ごとに1枚。
 * kindは番勝負の結果(19章。防衛は「○○防衛（3連覇）」、永世称号に届いたら注記に足す)。
 * @param {{ cycle: string, name: string, short: string, title: boolean, fy: number, wins: number, losses: number, kind?: string, streak?: number, total?: number, eternal?: string }} win
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function proYearAward(win, { playerName = 'あなた', at = Date.now() } = {}) {
  const prize = !win.title ? '優勝'
    : win.kind === 'defend' ? `${win.short}防衛${(win.streak ?? 0) >= 2 ? `（${win.streak}連覇）` : ''}`
      : win.kind === 'retake' ? `${win.short}奪還` : `${win.short}獲得`;
  const notes = [`${win.fy}年度`, ...(win.title && (win.total ?? 0) >= 2 ? [`通算${win.total}期`] : []), ...(win.eternal ? [`${win.eternal}の資格`] : [])];
  const award = makeAward({
    tournament: 'pro-year', name: win.name, seal: win.title ? (win.kind === 'defend' ? '防' : '冠') : '優', no: win.fy, grade: 'gold',
    prize, notes, entry: win.title ? '番勝負' : '本戦',
    wins: win.wins, losses: win.losses, playerName, at,
  });
  return { ...award, id: `pro-year-${win.cycle}` };
}

/**
 * 今日の対局(docs/design/today-match-design.md)の賞状。竜王・名人の獲得と防衛(金)、七番勝負の敗退(銀)だけ。ほかの段では出さない。
 * @param {{ run: any }} state 結果を記録したあとの保存
 * @param {string} step その1局で決まったこと(today-match.mjsのTodayStep)
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function todayAward({ run }, step, { playerName = 'あなた', at = Date.now() } = {}) {
  const meijin = run.event === 'meijin';
  const title = meijin ? '名人' : '竜王';
  const rank = { crown: ['gold', `${title}獲得`], defend: ['gold', `${title}防衛`], 'finals-lost': ['silver', `${title}挑戦`], 'title-lost': ['silver', `${title}戦七番勝負 出場`] }[step];
  if (!rank) return null;
  const award = makeAward({
    tournament: 'today', name: `${title}戦`, seal: title[0], no: run.no, grade: rank[0], prize: rank[1], notes: ['今日の対局'], entry: '七番勝負',
    wins: run.result.wins, losses: run.result.losses, playerName, at,
  });
  // 竜王戦と名人戦は期の番号を別に数えるので、賞状の番号も分ける(前からの竜王戦の賞状は、そのまま)。
  return meijin ? { ...award, id: `today-meijin-${run.no}` } : award;
}

/**
 * ペア杯(docs/design/pair-shogi-design.md)の賞状。優勝だけ。相棒と2人の連名にする。
 * @param {{ run: any, records: Record<string, { cups: number }> }} state 結果を記録したあとの保存
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function pairAward({ run, records }, { playerName = 'あなた', at = Date.now() } = {}) {
  const partner = partnerEntry(run.partner).name;
  const no = Object.values(records).reduce((sum, { cups }) => sum + (cups ?? 0), 0);
  const links = run.userGames.reduce((sum, game) => sum + (game.links ?? 0), 0);
  return {
    ...makeAward({
      tournament: 'pair', name: 'ペア杯', seal: '優', no, grade: 'red', prize: '優勝', notes: [`${partner}と二人で`, ...(links ? [`連携${links}回`] : [])], entry: partner,
      wins: run.userGames.filter(({ win }) => win).length, losses: run.userGames.filter(({ win }) => !win).length, playerName, at,
    }),
    id: `pair-${run.id}`,
  };
}

/**
 * 詰将棋解答選手権(docs/design/jantama-reference-design.mdの21章)の賞状。3位まで。大会ごとに1枚(runNoで分ける)。
 * @param {{ runNo: number, division: string, divisionLabel: string, seal: string, prize: string, grade: string, total: number, solved: number, count: number }} input tsume-champ.mjsのchampAwardInput
 * @param {{ playerName?: string, at?: number }} [options]
 */
export function tsumeAward(input, { playerName = 'あなた', at = Date.now() } = {}) {
  const award = makeAward({
    tournament: 'tsume', name: '詰将棋解答選手権', seal: input.seal, no: input.runNo, grade: input.grade,
    prize: `${input.divisionLabel} ${input.prize}`, notes: [`${input.total}点`, `${input.count}問中${input.solved}問正解`], entry: input.divisionLabel,
    wins: input.solved, losses: input.count - input.solved, playerName, at,
  });
  return { ...award, id: `tsume-${input.runNo}`, division: input.division, total: input.total };
}

/** @param {{ tournament: string, name: string, seal: string, no: number, grade: string, prize: string, notes: string[], entry: string, wins: number, losses: number, playerName: string, at: number }} fields */
function makeAward(fields) {
  return {
    id: `${fields.tournament}-${fields.no}`,
    tournament: fields.tournament,
    name: fields.name,
    seal: fields.seal,
    no: fields.no,
    grade: fields.grade,
    prize: fields.prize,
    notes: fields.notes,
    entry: fields.entry,
    wins: fields.wins,
    losses: fields.losses,
    playerName: fields.playerName || 'あなた',
    at: fields.at,
  };
}

/**
 * 賞状に書く文(縦書き。数字は漢数字)。
 * @param {ReturnType<typeof makeAward>} award
 */
export function awardText(award) {
  if (award.tournament === 'shoreikai') {
    const games = record(award.wins, award.losses);
    return {
      heading: '免状',
      title: kanjiText(`棋士番号 第${award.no}号`),
      prize: '四段',
      notes: award.notes.map(kanjiText),
      name: `${award.playerName} 殿`,
      body: kanjiText(`あなたは新進棋士奨励会に${award.entry}で入会し、${games}の成績で研鑽を重ね、三段リーグを勝ち抜きました。よってここに、四段を免許します。`),
      date: kanjiDate(award.at),
    };
  }
  if (award.tournament === 'kenshukai') {
    const top = award.grade === 'gold';
    return {
      heading: top ? '修了証' : '賞状',
      title: '研修会',
      prize: award.prize,
      notes: award.notes.map(kanjiText),
      name: `${award.playerName} 殿`,
      // クラスの名前(D2・A2など)は、漢数字にしない。
      body: top
        ? `あなたは研修会に${award.entry}で入会し、${kanjiText(record(award.wins, award.losses))}の成績で研鑽を重ね、最上位のSクラスに昇級しました。その努力をたたえ、ここに修了を証します。`
        : `あなたは研修会に${award.entry}で入会し、${kanjiText(record(award.wins, award.losses))}の成績でA2クラスに昇級し、奨励会への道を開きました。よってここに、これを賞します。`,
      date: kanjiDate(award.at),
    };
  }
  if (award.tournament === 'team') {
    return {
      heading: '賞状',
      title: award.name,
      prize: award.prize,
      notes: award.notes.map(kanjiText),
      name: `${award.playerName} 殿`,
      body: kanjiText(`あなたは${award.name}に${award.entry}の一員として出場し、${record(award.wins, award.losses)}の成績で仲間とともに優勝しました。よってここに、これを賞します。`),
      date: kanjiDate(award.at),
    };
  }
  if (award.tournament === 'team-stage' || award.tournament === 'team-player') {
    const stage = award.stageName ?? '';
    const where = [award.name, stage].filter(Boolean).join(' ');
    return {
      heading: '賞状',
      title: where,
      prize: award.prize.replace(`${stage} `, ''),
      notes: award.notes.map(kanjiText),
      name: `${award.playerName} 殿`,
      body: kanjiText(award.tournament === 'team-player'
        ? `あなたは${where}において${award.entry}の${award.seat || '選手'}として出場し、${record(award.wins, award.losses)}の成績を収め、${award.prize.replace(`${stage} `, '')}に選ばれました。よってここに、これを賞します。`
        : `あなたは${where}に${award.entry}の一員として出場し、${record(award.wins, award.losses)}の成績で、仲間とともに${award.prize.replace(`${stage} `, '')}に入賞しました。よってここに、これを賞します。`),
      date: kanjiDate(award.at),
    };
  }
  if (award.tournament === 'pair') {
    return {
      heading: '賞状',
      title: award.name,
      prize: award.prize,
      notes: award.notes.map(kanjiText),
      name: `${award.playerName} 殿`,
      body: kanjiText(`あなたはペア杯において、${award.entry}と交代で指し、言葉を交わさずに息を合わせて優勝しました。よってここに、これを賞します。`),
      date: kanjiDate(award.at),
    };
  }
  if (award.tournament === 'pro-year') {
    const title = `${award.no}年度 ${award.name}`;
    return {
      heading: '賞状',
      title: kanjiText(title),
      prize: kanjiText(award.prize),
      notes: award.notes.map(kanjiText),
      name: `${award.playerName} 殿`,
      body: kanjiText(`あなたは${title}において、${record(award.wins, award.losses)}の成績を収め、${award.prize}の栄誉を得られました。よってここに、これを賞します。`),
      date: kanjiDate(award.at),
    };
  }
  if (award.tournament === 'tsume') {
    const prize = award.prize.replace(`${award.entry} `, '');
    return {
      heading: '賞状',
      title: `${award.name} ${award.entry}`,
      prize,
      notes: award.notes.map(kanjiText),
      name: `${award.playerName} 殿`,
      body: kanjiText(`あなたは${award.name}の${award.entry}において、${award.wins + award.losses}問中${award.wins}問を解き、${award.total ?? 0}点を挙げて${prize}に輝きました。よってここに、これを賞します。`),
      date: kanjiDate(award.at),
    };
  }
  const fight = award.grade === 'fight';
  const title = `第${award.no}期${award.name}`;
  const games = record(award.wins, award.losses);
  const body = fight
    ? `あなたは${title}の${award.entry}に出場し、${games}の成績で、最後まで力を尽くして戦いました。その健闘をたたえ、ここに賞します。`
    : `あなたは${title}において、${games}のすばらしい成績を収め、頭書の栄誉を得られました。よってここに、これを賞します。`;
  return {
    heading: fight ? '敢闘賞' : '賞状',
    title: kanjiText(title),
    prize: kanjiText(award.prize),
    notes: award.notes.map(kanjiText),
    name: `${award.playerName} 殿`,
    body: kanjiText(body),
    date: kanjiDate(award.at),
  };
}

/** 表彰式で、やこび姫が言うひとこと(どの格でも、まず「おつかれさま」。負けを責めない)。 */
export function awardTalk(award) {
  if (award.tournament === 'shoreikai') return '四段昇段、ほんとうにおめでとう！ 今日から、あなたはプロ棋士だよ';
  if (award.tournament === 'team') return '団体優勝、おめでとう！ 3人で取った優勝だね';
  if (award.tournament === 'pair') return 'ペア杯優勝、おめでとう！ 相談しなくても、ちゃんと伝わってたね';
  if (award.tournament === 'team-stage') return `${award.prize}、おめでとう！ 3人でつかんだ入賞だね`;
  if (award.tournament === 'team-player') return `${award.prize}、おめでとう！ あなたの白星がたくさん並んだね`;
  if (award.tournament === 'pro-year') return `${award.name.replace(/戦$/, '')}${award.prize}、ほんとうにおめでとう！`;
  if (award.tournament === 'tsume') return award.prize.endsWith('優勝') ? `${award.prize}、おめでとう！ 速くて正確な読みだったね` : `${award.prize}、おめでとう！ 最後まで読み切ったね`;
  if (award.tournament === 'kenshukai') return award.grade === 'gold'
    ? 'Sクラス、研修会のいちばん上！ ほんとうによく頑張ったね'
    : 'A2クラス昇級、おめでとう！ 奨励会への扉が開いたよ';
  const head = `第${award.no}期、おつかれさま！`;
  switch (award.grade) {
    case 'gold': return `${head} ${award.prize.replace(/ /g, '')}、ほんとうにおめでとう！`;
    case 'silver': return `${head} タイトル戦の大舞台、かっこよかったよ`;
    case 'red': return `${head} ${award.prize.replace(/ /g, '')}、よくがんばったね`;
    default: return `${head} 勝った対局も負けた対局も、ぜんぶ次の力になるよ`;
  }
}

/** 賞状帳の1行(横書き。例: 「第2期 竜王戦 5組 優勝」)。 */
export const awardLine = (award) => {
  if (award.tournament === 'shoreikai') return `奨励会 四段昇段（棋士番号${award.no}号）`;
  if (award.tournament === 'kenshukai') return `研修会 ${award.prize}`;
  if (award.tournament === 'team') return `${award.name} ${award.prize}（${award.entry}）`;
  if (award.tournament === 'team-stage' || award.tournament === 'team-player') return `${award.name} ${award.prize}（${award.entry}）`;
  if (award.tournament === 'pro-year') return `${award.no}年度 ${award.name} ${award.prize}`;
  if (award.tournament === 'tsume') return `${award.name} ${award.prize}（${award.total ?? 0}点）`;
  if (award.tournament === 'pair') return `${award.name} ${award.prize}（${award.entry}と）`;
  if (award.tournament === 'today') return `今日の対局 第${award.no}期 ${award.prize}`;
  return `第${award.no}期 ${award.name} ${award.prize}`;
};

const validAward = (award) => award && typeof award === 'object'
  && typeof award.id === 'string' && Number.isFinite(award.no) && AWARD_GRADES.includes(award.grade)
  && typeof award.prize === 'string' && typeof award.name === 'string' && Array.isArray(award.notes);

/** 賞状帳(古い順)。 */
export function loadAwards(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(AWARDS_KEY) ?? 'null');
    return Array.isArray(parsed) ? parsed.filter(validAward) : [];
  } catch {
    return [];
  }
}

/** 賞状を賞状帳に足す。同じ大会の同じ期は1枚だけ(先にあるほうを残す)。足したあとの賞状帳を返す。 */
export function addAward(storage, award) {
  const awards = loadAwards(storage);
  if (awards.some((item) => item.id === award.id)) return awards;
  const next = [...awards, award].slice(-MAX_AWARDS);
  try {
    storage?.setItem(AWARDS_KEY, JSON.stringify(next));
  } catch {
    // 保存できない環境では、その場かぎり。
  }
  return next;
}
