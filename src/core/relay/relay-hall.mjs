// 大盤解説会(docs/design/board-commentary-event-design.md)。竜王戦・名人戦・棋士の1年・高校の団体戦の中継の「次の一手」に、会場のお客さん4人も答える。
// 解説者が選んだ次の一手を3問で1つの会にし、3問目を当てた人の中から1人に、解説の棋士の色紙が当たる(3問とも当てた人は抽選なし)。
// お客さんの選び・答え・抽選は、対局の鍵と手数から決まる(いつ開いても同じ)。画面に依存しない。
// 会の途中は、当てものの記録(relay-fun.mjsのrelay-quiz:v1)のhallに入れる(記録を2つにしない)。

import { moveFacts } from './relay-commentary.mjs';
import { relaySeed } from './relay-game.mjs';
import { SHOGI_FANS } from '../../data/shogi-fans.mjs';
import { HALL_DRAW_TEXT, HALL_GUEST_LINES } from '../../data/hall-lines.mjs';

/** 自分の席のid(お客さんのidと並べて使う)。 */
export const YOU = 'you';
/** お客さんの人数。 */
export const HALL_GUESTS = 4;
/** 会の途中・終わりを残す対局の数(古いものから消す)。 */
export const HALL_LIMIT = 80;
/** 癖に合う手があるとき、それを選ぶ割合。 */
export const STYLE_RATE = 0.85;

/** 3つの区間。ruleは問いのあいだに帯の下に出す1行({kishi}は解説の棋士)。 */
export const HALL_ROUNDS = Object.freeze([
  Object.freeze({ id: 'hit', label: '当てる', rule: '会場の4人と当て合い。3問目に、色紙の抽選があります' }),
  Object.freeze({ id: 'streak', label: '続けて当てる', rule: '3問続けて当てた人には、抽選なしで色紙' }),
  Object.freeze({ id: 'draw', label: '抽選', rule: '当てた人の中から1人に、{kishi}の色紙' }),
]);

/**
 * お客さんの癖。tagは帯に出す言葉、scoreは候補の手が癖にどれだけ合うか(0なら合わない)、insightは癖で決まらないときに実際の手を見抜く割合。
 * @type {Readonly<Record<string, { tag: string, insight: number, score: (facts: any) => number }>>}
 */
const STYLES = Object.freeze({
  'a-sora': { tag: '王手好き', insight: 0.35, score: (facts) => (facts.check ? 2 : facts.nearEnemyKing ? 1 : 0) },
  'a-riku': { tag: 'まず取る', insight: 0.35, score: (facts) => (facts.captured ? 2 : 0) },
  'a-yui': { tag: '本命読み', insight: 0.55, score: () => 0 },
  'a-takumi': { tag: '前へ前へ', insight: 0.35, score: (facts) => (facts.promote ? 2 : !facts.drop && facts.rank <= 4 ? 1 : 0) },
  'a-okajima': { tag: '大駒好き', insight: 0.4, score: (facts) => (['R', 'B', '+R', '+B'].includes(facts.kind) ? 2 : 0) },
  'a-midori': { tag: '手堅い', insight: 0.5, score: (facts) => (facts.kingMove || facts.nearOwnKing ? 2 : ['G', 'S'].includes(facts.kind) && facts.rank >= 6 ? 1 : 0) },
  'a-sugimoto': { tag: '打ちたい', insight: 0.45, score: (facts) => (facts.drop ? 2 : 0) },
  'a-noguchi': { tag: '歩が好き', insight: 0.5, score: (facts) => (facts.kind === 'P' ? 2 : 0) },
});

/** 鍵から決まる0〜1の数。 */
const chance = (text) => (relaySeed(text) % 100003) / 100003;
const pickOf = (list, text) => list[Math.min(list.length - 1, Math.floor(chance(text) * list.length))];

/** 会を開く中継と、色紙に書く棋戦の名前(9章)。師匠の1年は、弟子を見守る場なので入れない。 */
const HALL_EVENTS = Object.freeze({ ryuo: '竜王戦', meijin: '名人戦', 'pro-year': '棋士の1年', team: '団体戦' });

/**
 * この中継で会を開くか。自分の対局(手を知っている)と、大盤解説の仕事(自分が解説する側)、
 * 勝負どころから指す局の下ごしらえ(cut。これから自分が指す)では開かない。分身の対局は開く(何を指すかは自分にも分からない)。
 * @param {any} spec 中継の項目
 * @param {{ job?: any }} [options]
 */
export function hallOpens(spec, { job = null } = {}) {
  return Boolean(spec?.key) && Object.hasOwn(HALL_EVENTS, spec.event ?? '') && spec.kind !== 'cut' && !spec.tags?.mine && !job;
}

/** 色紙の「どの対局でもらったか」。対局の名前にもう棋戦の名前があれば、重ねない。 */
export function hallGameLabel(spec) {
  const event = HALL_EVENTS[spec?.event] ?? '';
  const label = String(spec?.label ?? '').trim();
  return label.includes(event) ? label : `${event} ${label}`.trim();
}

/** その対局の会場に来るお客さん4人(対局ごとに決まる)。 */
export function hallGuests(key) {
  return [...SHOGI_FANS]
    .sort((a, b) => relaySeed(`${key}:hall:${a.id}`) - relaySeed(`${key}:hall:${b.id}`))
    .slice(0, HALL_GUESTS)
    .map((fan) => ({ ...fan, tag: STYLES[fan.id]?.tag ?? '' }));
}

/**
 * お客さんの答え。癖に合う候補があればそれを選び、なければ見抜く割合で実際の手、残りはほかの候補から選ぶ。
 * ownは、癖のとおりに選んだか(一言の言い分けに使う)。
 * @param {{ key: string, ply: number, sfen: string, choices: string[], actual: string, guests: { id: string }[] }} input
 * @returns {{ id: string, usi: string, own: boolean }[]}
 */
export function hallAnswers({ key, ply, sfen, choices, actual, guests }) {
  const facts = choices.map((usi) => moveFacts(sfen, usi));
  return guests.map(({ id }) => {
    const style = STYLES[id] ?? STYLES['a-yui'];
    const seed = `${key}:hall:${ply}:${id}`;
    const reads = chance(`${seed}:read`) < style.insight;
    const from = (list) => (reads && list.includes(actual) ? actual : pickOf(list, `${seed}:pick`));
    const scores = facts.map((fact) => (fact ? style.score(fact) : 0));
    const best = Math.max(0, ...scores);
    const liked = best > 0 ? choices.filter((_, index) => scores[index] === best) : [];
    // 3つとも癖に合うなら、癖では決まらない。
    if (liked.length && liked.length < choices.length && chance(`${seed}:style`) < STYLE_RATE) return { id, usi: from(liked), own: true };
    if (reads && choices.includes(actual)) return { id, usi: actual, own: false };
    const others = choices.filter((usi) => usi !== actual);
    return { id, usi: pickOf(others.length ? others : choices, `${seed}:pick`), own: false };
  });
}

// ---- 会の途中(relay-quiz:v1のhall)

/**
 * 1局の会。roundsは答えた問い(手数と、当てた人のid)、doneは会が終わったか、winnersは色紙をもらった人のid。
 * @typedef {{ rounds: { ply: number, hits: string[] }[], done: boolean, winners: string[] }} HallState
 */
const emptyHall = () => /** @type {HallState} */ ({ rounds: [], done: false, winners: [] });

/** 保存から読む(形の合わないものは捨てる)。 */
export function readHalls(value) {
  /** @type {Record<string, HallState>} */
  const halls = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return halls;
  const names = (list) => (Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []);
  for (const [key, hall] of Object.entries(value)) {
    if (!hall || !Array.isArray(hall.rounds)) continue;
    halls[key] = {
      rounds: hall.rounds.filter((round) => Number.isInteger(round?.ply)).slice(0, HALL_ROUNDS.length).map((round) => ({ ply: round.ply, hits: names(round.hits) })),
      done: Boolean(hall.done),
      winners: names(hall.winners),
    };
  }
  return halls;
}

/** その対局の会(なければ始まっていない会)。 */
export const hallOf = (store, key) => store?.hall?.[key] ?? emptyHall();

/** いまの区間(0〜2)。会が終わっていれば-1。 */
export function hallRoundIndex(store, key) {
  const hall = hallOf(store, key);
  return hall.done || hall.rounds.length >= HALL_ROUNDS.length ? -1 : hall.rounds.length;
}

const putHall = (store, key, hall) => {
  const entries = Object.entries(store.hall ?? {}).filter(([other]) => other !== key);
  entries.push([key, hall]);
  return { ...store, hall: Object.fromEntries(entries.slice(-HALL_LIMIT)) };
};

/** 1人の、3問の印(当たり・外れ・まだ)。 */
export function hallMarks(hall, id) {
  return HALL_ROUNDS.map((_, index) => {
    const round = hall.rounds[index];
    if (!round) return null;
    return round.hits.includes(id) ? 'hit' : 'miss';
  });
}

/**
 * 色紙の行き先。3問とも当てた人は抽選なしで1枚、残りの当てた人の中から1人。終局が先に来たとき(ended)は、そこまでに1つでも当てた人の中から1人。
 * @param {{ key: string, rounds: { hits: string[] }[], ended?: boolean }} input
 * @returns {{ perfect: string[], entrants: string[], winner: string | null }}
 */
export function hallDraw({ key, rounds, ended = false }) {
  const everyone = [...new Set(rounds.flatMap((round) => round.hits))];
  const full = rounds.length >= HALL_ROUNDS.length;
  const perfect = full ? everyone.filter((id) => rounds.every((round) => round.hits.includes(id))) : [];
  const entrants = (ended && !full ? everyone : rounds.at(-1)?.hits ?? []).filter((id) => !perfect.includes(id));
  // 並びは順番によらないよう、idでそろえてから選ぶ。
  const winner = entrants.length ? pickOf([...entrants].sort(), `${key}:hall:draw`) : null;
  return { perfect, entrants, winner };
}

/**
 * 1問の答え合わせを会に足す。3問目なら色紙の行き先まで決めて、会を終える。
 * @param {any} store relay-fun.mjsの当てものの記録
 * @param {string} key
 * @param {{ ply: number, hits: string[] }} round
 * @returns {{ store: any, draw: ReturnType<typeof hallDraw> | null }}
 */
export function addHallRound(store, key, round) {
  if (hallRoundIndex(store, key) < 0) return { store, draw: null };
  const rounds = [...hallOf(store, key).rounds, { ply: round.ply, hits: [...round.hits] }];
  const draw = rounds.length >= HALL_ROUNDS.length ? hallDraw({ key, rounds }) : null;
  const winners = draw ? [...draw.perfect, ...(draw.winner ? [draw.winner] : [])] : [];
  return { store: putHall(store, key, { rounds, done: Boolean(draw), winners }), draw };
}

/**
 * 終局で会を終える。1問か2問だけ答えていて、自分が1つでも当てていれば抽選する(当てていなければ、何も見せずに終える)。
 * @returns {{ store: any, draw: ReturnType<typeof hallDraw> | null }}
 */
export function endHall(store, key) {
  const hall = hallOf(store, key);
  if (hall.done || !hall.rounds.length) return { store, draw: null };
  const mine = hall.rounds.some((round) => round.hits.includes(YOU));
  const draw = mine ? hallDraw({ key, rounds: hall.rounds, ended: true }) : null;
  return { store: putHall(store, key, { ...hall, done: true, winners: draw?.winner ? [draw.winner] : [] }), draw };
}

/**
 * 答えのあとの、お客さん1人の一言。癖のとおりに当てた人を先に選ぶ(その人らしさが見える。D:8-1)。
 * @param {{ key: string, ply: number, guests: { id: string, name: string }[], answers: { id: string, usi: string, own: boolean }[], actual: string }} input
 */
export function hallQuote({ key, ply, guests, answers, actual }) {
  const seed = `${key}:hall:${ply}:quote`;
  const rows = answers.map((answer) => ({ ...answer, hit: answer.usi === actual }));
  const own = rows.filter((row) => row.hit && row.own);
  const hits = rows.filter((row) => row.hit);
  const group = own.length ? own : hits.length ? hits : rows;
  const speaker = pickOf(group, seed);
  const guest = guests.find((item) => item.id === speaker?.id);
  if (!speaker || !guest) return null;
  const lines = HALL_GUEST_LINES[speaker.id]?.[speaker.hit ? (speaker.own ? 'own' : 'hit') : 'miss'] ?? [];
  return lines.length ? { id: guest.id, name: guest.name, text: pickOf(lines, `${seed}:line`) } : null;
}

/** 抽選の1行。revealedが偽なら、選んでいるところ。 */
export function drawText({ draw, revealed, guests, kishi }) {
  const fill = (text, values) => Object.entries(values).reduce((line, [name, value]) => line.replace(`{${name}}`, String(value)), text);
  const nameOf = (id) => (id === YOU ? 'あなた' : guests.find((guest) => guest.id === id)?.name ?? '');
  const winners = [...draw.perfect, ...(draw.winner ? [draw.winner] : [])];
  if (!winners.length) return HALL_DRAW_TEXT.nobody;
  if (!revealed) {
    return draw.entrants.length > 1 ? fill(HALL_DRAW_TEXT.drawing, { n: draw.entrants.length, kishi }) : fill(HALL_DRAW_TEXT.drawingOne, { kishi });
  }
  // 名前に「さん」を付ける(自分は「あなた」のまま)。
  return HALL_DRAW_TEXT.winner.replace('{name}さん', winners.map((id) => (id === YOU ? nameOf(id) : `${nameOf(id)}さん`)).join('と'));
}
