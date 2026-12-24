// 今日の対局の名人戦(docs/design/today-match-design.mdの11章)。6人の順位戦の1位が名人に挑戦し、七番勝負で決める。期の始め方・次の一局・1局の記録のしかた。
// 順位表・見通し・ほかの棋士の結果はtoday-junni.mjs。日程・分身・保存など、棋戦に共通のところはtoday-match.mjs。画面に依存しない。

import { pick } from '../ryuo/ryuo-random.mjs';
import { USER_ID, createSeries, recordSeriesGame } from '../ryuo/ryuo.mjs';
import { HANANE, YOSHIHIKO, storyMemberId } from '../ryuo/ryuo-story.mjs';
import { TODAY_WORLD_SPREAD, newsName } from './today-draw.mjs';
import { JUNNI_ROUNDS, JUNNI_SIZE, createJunni, gamesUntil, junniClosing, junniFirst, junniMarks, junniOutlook, junniRng, junniTable, roundName } from './today-junni.mjs';
import { FINALS_NEED, finalsRow, finishTitle, nextInSeries, scoreOf, seriesMarks, seriesStakes } from './today-ryuo.mjs';

/** 羽音が必ず当たる回戦(期の後半。D:2-1)。 */
const HANANE_ROUND = 4;
/**
 * 回戦ごとの相手のクラス(羽音の回戦のほか)。上のクラスほどあとの回戦に置き、最終局はいちばん上のクラスと指す。
 * クラスの中では、強さが下の3分の1から選ぶ。全体から選ぶと、挑戦者になれるのが期の2割ほどだった(today-event-sim.mjsで数えた結果は、設計の11-9)。
 */
const RIVAL_CLASSES = Object.freeze([['B2'], ['B2'], ['B1'], ['B1'], ['A']]);
const RIVAL_SHARE = 1 / 3;
/** 名簿の順位戦のクラス。上から。 */
const CLASSES = Object.freeze(['A', 'B1', 'B2', 'C1', 'C2', 'F']);
const SERIES_NAME = '名人戦七番勝負';

/**
 * 名人戦の、期をまたいで残るもの。rankは次の期の始めの順位、holderIdはいまの名人(プレイヤーが名人のときは使わない)。壊れた値は、はじめの値に戻す。
 * @param {any} state @returns {{ no: number, rank: number, champion: boolean, reigns: number, holderId: string | null }}
 */
export function meijinCareer(state) {
  const { no, rank, champion, reigns, holderId } = state?.meijin ?? {};
  const count = (/** @type {unknown} */ value) => (Number.isInteger(value) && Number(value) > 0 ? Number(value) : 0);
  return {
    no: count(no), rank: count(rank) && rank <= JUNNI_SIZE ? rank : JUNNI_SIZE, champion: champion === true, reigns: count(reigns), holderId: typeof holderId === 'string' ? holderId : null,
  };
}

/** そのクラスの棋士から1人。shareは、強さが下から何割までの人か。usedと物語の人物は選ばない。いなければ、ほかのクラスから。 @param {any} roster @param {{ next(): number }} rng @param {string[]} classes @param {Set<string>} used @param {number} [share] @returns {string} */
function pickRival(roster, rng, classes, used, share = 1) {
  /** @type {any[]} */
  const all = Object.values(roster.players);
  const free = all.filter((member) => !used.has(member.id) && !member.story && member.kind === 'pro' && member.id !== USER_ID).sort((a, b) => (a.id < b.id ? -1 : 1));
  const pool = free.filter(({ junni }) => classes.includes(junni)).sort((a, b) => a.rating - b.rating);
  const { id } = pick(rng, pool.length ? pool.slice(0, Math.ceil(pool.length * share)) : free);
  used.add(id);
  return id;
}

/** 名人。前の期から決まっていればその人、なければ棋士の世界の名人。その名人がプレイヤーか、いなければ、いちばん上のクラスでいちばん強い棋士。 @param {any} roster @param {string | null} holderId @returns {string} */
function holderOf(roster, holderId) {
  const known = [holderId, roster.titles?.meijin].find((id) => id && id !== USER_ID && roster.players[id]);
  if (known) return known;
  /** @type {any[]} */
  const pros = Object.values(roster.players).filter((/** @type {any} */ member) => member.id !== USER_ID && member.kind === 'pro' && member.story !== HANANE);
  const top = pros.filter(({ junni }) => junni === 'A');
  return (top.length ? top : pros).reduce((best, member) => (member.rating > best.rating ? member : best)).id;
}

/** 新しい期。名人なら防衛戦の七番勝負(挑戦者は、棋士だけの順位戦の1位)、ほかは順位戦から。 @type {import('./today-events.mjs').EventRules['begin']} */
function begin(state, { roster, rng, seed }) {
  const career = meijinCareer(state);
  const hanane = storyMemberId(roster, HANANE);
  const story = [hanane, storyMemberId(roster, YOSHIHIKO)].filter(Boolean);
  const holder = career.champion ? null : holderOf(roster, career.holderId);
  const used = new Set([...story, ...(holder ? [holder] : [])]);
  const table = junniRng(seed);
  // 期の始めの順位は、クラスと強さの順。
  const byRank = (/** @type {string[]} */ ids) => [...ids].sort((a, b) => CLASSES.indexOf(roster.players[a].junni) - CLASSES.indexOf(roster.players[b].junni) || roster.players[b].rating - roster.players[a].rating);
  // ほかの棋士どうしの差も、あなたの相手と同じだけ縮める(強い1人が毎期1位になると、追いつける余地がない)。
  const ratingsOf = (/** @type {string[]} */ ids) => Object.fromEntries(ids.map((id) => [id, roster.players[id].rating * TODAY_WORLD_SPREAD]));
  if (!holder) {
    // 防衛戦の期の順位戦は、自分のいないあいだに棋士だけで指す。羽音は挑戦者にならないので入れない(10-6)。
    const members = byRank(Array.from({ length: JUNNI_SIZE }, (_, index) => pickRival(roster, rng, index < 4 ? ['A'] : ['B1'], used)));
    const league = createJunni({ order: members, ratings: ratingsOf(members), rng: table });
    const finals = junniFirst(league, []);
    return {
      mode: 'defense', roster, opponents: { finals }, holder: null, members,
      stage: { phase: 'finals', league, finals: createSeries(SERIES_NAME, USER_ID, finals, FINALS_NEED) }, keep: {},
    };
  }
  const rivals = RIVAL_CLASSES.map((classes, index) => (index === HANANE_ROUND - 1 && hanane && hanane !== holder ? hanane : pickRival(roster, rng, classes, used, RIVAL_SHARE)));
  const order = byRank(rivals);
  order.splice(career.rank - 1, 0, USER_ID);
  return {
    mode: 'challenge', roster, opponents: { finals: holder }, holder, members: [...rivals, holder],
    stage: { phase: 'junni', league: createJunni({ order, rivals, ratings: ratingsOf(rivals), rng: table, notFirst: hanane }), finals: null },
    // 名人は、ここで決めたら替えない(前の期のそのあとの知らせと食い違わないように)。
    keep: { meijin: { ...career, holderId: holder } },
  };
}

/** 次の一局。 @type {import('./today-events.mjs').EventRules['next']} */
function next(run) {
  if (run.phase !== 'junni') return nextInSeries(run, SERIES_NAME);
  const round = junniMarks(run).length + 1;
  return { kind: 'game', phase: 'junni', round, gameNo: round, opponentId: run.league.rivals[round - 1], label: `順位戦 ${roundName(round)}`, last: run.userGames.at(-1)?.color ?? null };
}

/** この1局に賭けているもの。前の回戦までの結果が全部出たところで、勝ったとき・負けたときの見通しを言う。 @type {import('./today-events.mjs').EventRules['stakes']} */
function stakes(run) {
  if (run.phase !== 'junni') return seriesStakes(run, '名人', '');
  const { league, players } = run;
  const marks = junniMarks(run);
  const games = gamesUntil(league, marks.length);
  const now = junniOutlook(league, marks, games);
  const name = (/** @type {string} */ id) => newsName(players[id], Object.values(players));
  const after = (/** @type {boolean} */ win) => {
    const { kind, best, worst, wait } = junniOutlook(league, [...marks, win], games);
    switch (kind) {
      case 'sure': return '名人への挑戦者';
      case 'next': return 'あと1勝で挑戦';
      case 'own': return '残り全勝で挑戦';
      case 'wait': return wait ? `${wait.ids.map(name).join(wait.how === 'any' ? 'か' : 'と')}の結果待ち` : 'ほかの結果しだい';
      default: return now.kind !== 'none' ? '挑戦はなし' : best === worst ? `${best}位が決まり` : `${best}位から${worst}位`;
    }
  };
  const goals = {
    sure: '名人への挑戦は決まり', next: '勝てば名人への挑戦者', own: marks.length ? '残り全勝で名人への挑戦者' : '1位になれば名人に挑戦', wait: now.left === 1 ? '勝って、ほかの結果を待つ' : '挑戦はほかの結果しだい', none: '次の期の順位をかけた1局',
  };
  return { goal: goals[now.kind], win: after(true), lose: after(false), boss: now.left === 1 && now.kind !== 'none', final: false, crown: false };
}

/** @type {import('./today-events.mjs').EventRules['marks']} */
const marks = (run, phase) => (phase === 'junni' ? junniMarks(run) : seriesMarks(run[phase]));

/** 1局の結果で、次の段を決める。 @type {import('./today-events.mjs').EventRules['record']} */
function record(state, { win, game, finish }) {
  const { run } = state;
  const career = meijinCareer(state);
  if (run.phase === 'junni') {
    const played = junniMarks(run);
    if (played.length < JUNNI_ROUNDS) return '';
    // 期の終わりの順番が、次の期の順位になる(挑戦できなくても残る。D:7-3)。
    const place = /** @type {import('./today-junni.mjs').JunniRow} */ (junniTable(run.league, played).find(({ you }) => you)).place;
    state.meijin = { ...career, rank: place };
    if (place > 1) {
      finish('junni-out');
      return 'out';
    }
    run.phase = 'finals';
    run.finals = createSeries(SERIES_NAME, run.opponents.finals, USER_ID, FINALS_NEED);
    return 'challenger';
  }
  recordSeriesGame(run.finals, win ? USER_ID : run.pending.opponentId, game);
  if (run.finals.winner === null) return '';
  state.meijin = { ...career, rank: 1, champion: win, reigns: career.reigns + (win ? 1 : 0), holderId: win ? career.holderId : run.pending.opponentId };
  return finishTitle(run, win, finish);
}

/** 名人への道(段ごとの結果)。 @type {import('./today-events.mjs').EventRules['road']} */
function road(run) {
  const played = junniMarks(run);
  return [
    { id: 'junni', label: '順位戦', note: '6人の総当たり。1位が名人に挑戦', text: played.length ? scoreOf(played) : '' },
    finalsRow(run, SERIES_NAME),
  ];
}

/** 読み込んだ期が最後まで進められる形か。壊れていたら、その期だけを捨てる。 @param {any} run */
function usable({ league, players, userGames, phase, finals, mode, opponents }) {
  const list = (/** @type {unknown} */ value, /** @type {number} */ length) => Array.isArray(value) && value.length === length;
  const defense = mode === 'defense';
  return Boolean(league && list(league.order, JUNNI_SIZE) && list(league.rivals, defense ? 0 : JUNNI_ROUNDS) && list(league.games, defense ? 15 : 10) && Array.isArray(userGames)
    && players?.[opponents?.finals] && league.order.every((/** @type {string} */ id) => id === USER_ID || players[id])
    && (phase === 'done' || (phase === 'junni' && userGames.length < JUNNI_ROUNDS) || (phase === 'finals' && Array.isArray(finals?.games) && finals.winner === null)));
}

/** @type {import('./today-events.mjs').EventRules} */
export const MEIJIN_RULES = Object.freeze({
  career: (state) => { const { no, champion, reigns } = meijinCareer(state); return { no, champion, reigns }; },
  setNo: (state, no) => ({ ...state, meijin: { ...meijinCareer(state), no } }),
  begin, next, stakes, marks, record, road, usable,
  // 順位戦の最終局は一斉に終わるので、最後の表と結果を終局の窓に出す。
  closing: (run, phase) => (phase === 'junni' && junniMarks(run).length === JUNNI_ROUNDS ? junniClosing(run) : null),
});
