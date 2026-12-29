// 棋士の1年の物語の場面の選び方(docs/design/pro-year-design.mdの12章)。どの場面をいつ見せるか・見た印・場面に差し込む言葉。
// 台本の本文はpro-year-scenes.mjs(開いたときに読む。docs/structure-review.mdの7-1)。最初に読むJSに入るここからは、台本をimportしない。

import { HANANE, YOSHIHIKO } from '../events/ryuo/ryuo-story.mjs';
import { originSceneVars } from './pro-year-origin.mjs';
import { bondLevel } from './pro-bonds.mjs';

export const YOSHIHIKO_NAME = '天鷺善彦';
/** 羽音との公式戦の場面の、研究会で指したことがあるか(studied)・ないか(fresh)の羽音の1行(23章)。 */
export const STUDY_LINES = Object.freeze({
  pro: Object.freeze({ studied: '研究会では何度も指したけど、今日のは記録に残る1局。', fresh: '今日のは、記録に残る1局。' }),
  big: Object.freeze({ studied: '研究会の君とは何度も指した。でも、大一番の君は知らない。', fresh: '公式戦の君は知ってる。でも、大一番の君は知らない。' }),
});

/**
 * 同じ場合の中で回す台本の並び(31-3)。いちばん前が今までの台本。
 * 封じ手の夜は`proYearSealSceneId`が、星の場合(tie・lead・oute・final・kado)ごとに使う。
 */
export const SEAL_ROTATIONS = Object.freeze({
  tie: ['pro-seal-tie', 'pro-seal-tie-2', 'pro-seal-tie-3'],
  lead: ['pro-seal-lead', 'pro-seal-lead-2'],
  oute: ['pro-seal-oute', 'pro-seal-oute-2'],
  final: ['pro-seal-final'],
  kado: ['pro-seal-kado', 'pro-seal-kado-2'],
  'defense-tie': ['pro-seal-defense-tie', 'pro-seal-defense-tie-2', 'pro-seal-defense-tie-3'],
  'defense-lead': ['pro-seal-defense-lead', 'pro-seal-defense-lead-2'],
  'defense-oute': ['pro-seal-defense-oute'],
  'defense-final': ['pro-seal-defense-final'],
  'defense-kado': ['pro-seal-defense-kado', 'pro-seal-defense-kado-2'],
  // 羽音は王手の夜をリードの台本で言う(羽音の台本は「リードされてる側」の言葉で書いてある)。
  'hanane-tie': ['pro-seal-hanane-tie', 'pro-seal-hanane-tie-2'],
  'hanane-lead': ['pro-seal-hanane-lead'],
  'hanane-oute': ['pro-seal-hanane-lead'],
  'hanane-final': ['pro-seal-hanane-final'],
  'hanane-kado': ['pro-seal-hanane-kado'],
  yoshihiko: ['pro-seal-yoshihiko', 'pro-seal-yoshihiko-2', 'pro-seal-yoshihiko-3'],
});

/** 季節の夜の1行(31-3の`{scenery}`)。月から季節を決め、種で選ぶ。 */
export const SCENERY_LINES = Object.freeze({
  spring: ['宿の庭の桜は、もう葉が出始めている。', '開け放した窓から、春の夜のやわらかい風が入ってくる。', '川沿いの道に、遅い桜がまだ残っていた。'],
  summer: ['窓の外で、夜の虫が鳴いている。', '昼の熱が、まだ畳に残っている。', '遠くで、夏祭りの太鼓が鳴っていた。'],
  autumn: ['宿の裏山は、もう色づき始めている。', '窓を開けると、金木犀の香りがした。', '夜風が、思ったより冷たい。'],
  winter: ['窓の外では、細かい雪が降っている。', '宿の廊下は、足の裏が冷たい。', '吐く息が、街灯の下で白く見えた。'],
});

/**
 * 対局の相手が羽音・善彦か(docs/design/pro-year-design.mdの22-3の1)。相手ごとに場面を変える。
 * @param {{ story?: string | null } | null | undefined} opponent
 * @returns {'hanane' | 'yoshihiko' | ''}
 */
export function proYearRival(opponent) {
  if (opponent?.story === HANANE) return 'hanane';
  if (opponent?.story === YOSHIHIKO) return 'yoshihiko';
  return '';
}

/**
 * 封じ手の夜の場面(docs/design/seal-break-design.mdの2-5)。番勝負の星から、リード・タイ・カド番のどれかの場面のid。
 * defenseは保持者として指す防衛戦(防衛戦の3本。docs/design/pro-year-design.mdの20-3の3)。
 * rivalは相手が羽音・善彦のとき(22-3の3)。羽音は挑戦でも防衛でも星で3本、善彦は1本(星は`sealSeriesText`の1行で言う)。
 * 同じ場合の中では、番勝負の何局目か(星の数)と種(棋戦と年度)で台本を回す(docs/design/pro-year-design.mdの31-3)。王手(あと1勝)と最終局も分ける。
 * recentは番勝負のこれまでの局の勝ち負け(あなたが勝ったらtrue。局の順)。
 * @param {{ winsUser?: number, winsOpponent?: number, need?: number, defense?: boolean, rival?: string, seed?: string, recent?: boolean[] }} series
 */
export function proYearSealSceneId({ winsUser = 0, winsOpponent = 0, need = 0, defense = false, rival = '', seed = '', recent = [] } = {}) {
  // 番勝負の中の流れ(32-3)。2連敗・2連勝して迎えたタイ・リードの夜(羽音・善彦が相手のときは、相手ごとの夜のまま)。
  const kind = sealKind({ winsUser, winsOpponent, need });
  const lastTwo = recent.slice(-2);
  if (!rival && (kind === 'tie' || kind === 'lead') && lastTwo.length === 2) {
    if (lastTwo.every((won) => !won)) return 'pro-seal-after-losses';
    if (lastTwo.every(Boolean)) return 'pro-seal-momentum';
  }
  const rotation = SEAL_ROTATIONS[/** @type {keyof typeof SEAL_ROTATIONS} */ (rival === 'yoshihiko' ? 'yoshihiko' : `${rival || (defense ? 'defense' : '')}${rival || defense ? '-' : ''}${sealKind({ winsUser, winsOpponent, need })}`)];
  // 同じ番勝負の続く夜は、局ごとに次の台本へ(31-3)。種がなければ今までの台本(いちばん前)。
  return seed ? rotateScene(rotation, winsUser + winsOpponent, seed) : rotation[0];
}

/**
 * 番勝負の星の場合(31-3)。最終局(両者あと1勝)・王手(あなたがあと1勝)・カド番(相手があと1勝)・リード・タイ。
 * @param {{ winsUser?: number, winsOpponent?: number, need?: number }} series
 */
export function sealKind({ winsUser = 0, winsOpponent = 0, need = 0 }) {
  const userNear = need > 0 && winsUser >= need - 1;
  const opponentNear = need > 0 && winsOpponent >= need - 1;
  if (userNear && opponentNear) return need > 1 ? 'final' : 'tie';
  if (opponentNear && winsOpponent > winsUser) return 'kado';
  if (userNear && winsUser > winsOpponent) return 'oute';
  return winsUser > winsOpponent ? 'lead' : 'tie';
}

/** 文字の種を数にする(乱数を使わず、同じ局ならいつも同じ台本にする)。 */
function seedNumber(seed) {
  let hash = 0;
  for (const char of String(seed)) hash = (hash * 31 + char.charCodeAt(0)) % 100003;
  return hash;
}

/**
 * 同じ場合の中の台本を回す(31-3)。turnが1つ進むと次の台本。種がなく、turnが0ならいちばん前(今までの台本)。
 * @param {readonly string[]} ids
 * @param {number} turn
 * @param {string} [seed]
 */
export function rotateScene(ids, turn, seed = '') {
  if (!ids?.length) return '';
  return ids[(Math.max(0, Math.floor(Number(turn) || 0)) + seedNumber(seed)) % ids.length];
}

/**
 * 季節の夜の1行(31-3の`{scenery}`)。日付(YYYY-MM-DD)の月から季節を決め、種で選ぶ。日付がなければ空。
 * @param {string} date
 * @param {string} [seed]
 */
export function sceneryText(date, seed = '') {
  const month = Number(String(date ?? '').slice(5, 7));
  if (!month) return '';
  const season = month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';
  const lines = SCENERY_LINES[season];
  return lines[seedNumber(`${seed}:${date}`) % lines.length];
}

/**
 * 封じ手の夜の、番勝負の星の1行(`{series}`。善彦との封じ手の夜)。{name}はあとで差し込む。
 * @param {{ winsUser?: number, winsOpponent?: number, need?: number, title?: string }} series
 */
export function sealSeriesText({ winsUser = 0, winsOpponent = 0, need = 0, title = '' } = {}) {
  const name = title ? `${title}戦` : '番勝負';
  if (!winsUser && !winsOpponent) return `${name}の第1局。まだ、どちらにも星はない。`;
  const score = `${name}は、ここまで{name}の${winsUser}勝${winsOpponent}敗。`;
  return need > 0 && winsOpponent >= need - 1 && winsOpponent > winsUser ? `${score}この1局を落とせば、番勝負は終わる。` : score;
}

/**
 * 羽音・善彦との番勝負の結果の1行(`{result}`。22-3の4)。kindは19章の結果(take・retake・defend・lost・miss)。
 * @param {{ rival: string, kind: string, title: string }} input
 */
export function rivalResultText({ rival, kind, title }) {
  const who = rival === 'hanane' ? '羽音' : YOSHIHIKO_NAME;
  const head = `${title}戦の番勝負が終わった。`;
  if (kind === 'defend') return `${head}{name}は挑戦者の${who}を退け、${title}を守った。`;
  if (kind === 'take' || kind === 'retake') return `${head}{name}は${who}に勝ち、${title}を手にした。`;
  if (kind === 'lost') return `${head}${title}の座は、${who}に移った。`;
  return `${head}${who}は、${title}を守った。`;
}

/**
 * 羽音・善彦との番勝負で届いた記録の1行(`{record}`。永世称号か連覇。なければ空で、行ごと出さない)。
 * @param {{ eternal?: string, streak?: number }} input
 */
export function rivalRecordText({ eternal = '', streak = 0 } = {}) {
  if (eternal) return `この番勝負で、{name}は${eternal}の資格を得た。`;
  if (streak >= 2) return `これで、{name}は${streak}連覇になった。`;
  return '';
}

/** 見た場面の印(state.scenes)。タイトル戦の前夜は、タイトルごとに1回(`pro-title-eve:<棋戦>`)。 */
export const seenProYearScene = (state, key) => Array.isArray(state?.scenes) && state.scenes.includes(key);

/** 場面を見た印をつける(state.scenesに足す。保存はpro-year:v1のまま)。 */
export function markProYearScene(state, key) {
  if (!state || !key || seenProYearScene(state, key)) return state;
  return { ...state, scenes: [...(Array.isArray(state.scenes) ? state.scenes : []), key] };
}

/** 相手とプレイヤーの公式戦が、もう終わっているか(分身に任せた対局も数える。研究会の練習対局は数えない)。 */
function metInOfficialGame(state, opponentId) {
  return Object.values(state.games ?? {}).some((game) => game?.user && game.winner && (game.a === opponentId || game.b === opponentId));
}

/**
 * いま見せる場面(なければnull)。デビューの日は、まだ1局も指していない1年目に1回。羽音との場面は、公式戦ではじめて当たる対局の前に1回
 * (公式戦がもう終わっていたら出さない)。タイトル戦の前夜は、そのタイトルの番勝負の第1局の前に、タイトルごとに1回。
 * 相手が羽音・善彦のときは、相手ごとの場面(docs/design/pro-year-design.mdの22章)。羽音・善彦の番勝負の前夜は、今までの前夜の代わりに出す。
 * 研究会・指導対局の前には出さない(公式戦の場面のため)。
 * @param {any} state
 * @returns {{ key: string, id: string, vars: Record<string, string> } | null}
 */
export function proYearSceneDue(state) {
  if (!state) return null;
  const played = Object.values(state.games ?? {}).some((game) => game.user && game.winner);
  // 奨励会から四段になってデビューしたときは、奨励会からの朝の場面(18章。見た印は同じ'pro-debut')。
  if (!played && !state.pending && !(state.history?.length) && !seenProYearScene(state, 'pro-debut')) {
    return state.origin?.kind === 'shoreikai'
      ? { key: 'pro-debut', id: 'pro-debut-shoreikai', vars: originSceneVars(state.origin) }
      : { key: 'pro-debut', id: 'pro-debut', vars: {} };
  }
  const pending = state.pending;
  if (!pending || pending.kind === 'study' || pending.kind === 'shidou') return null;
  const opponent = state.players?.[pending.opponentId];
  const rival = proYearRival(opponent);
  // 研究会でその相手と指したことがあるか(羽音の「研究会では何度も指した」の1行。23章)。
  const studyRecord = state.study?.records?.[pending.opponentId];
  const studied = Boolean(studyRecord && (studyRecord.w ?? 0) + (studyRecord.l ?? 0) + (studyRecord.d ?? 0) > 0);
  const event = String(pending.gameId && state.games?.[pending.gameId]?.event || '');
  const firstGame = pending.kind === 'finals' && pending.series && (pending.series.games?.length ?? 0) === 0;
  // 場合分けを増やした台本の差し込み(31-3)。季節の1行・ほかに持っているタイトルの数・そのタイトルの通算期数。
  const fy = String(state.fy ?? '');
  const crowns = Object.entries(state.titles ?? {}).filter(([id, holder]) => holder === 'user' && id !== event).length;
  const total = state.user?.titleRecord?.[event]?.total ?? state.user?.titleCounts?.[event] ?? 0;
  // 公式戦の連勝・連敗(32-3。正は連勝、負は連敗)と、これまでの番勝負の記録(雪辱・同じ挑戦者)。
  const run = Number(state.user?.form?.run) || 0;
  /** @type {{ event: string, opponentId: string, won: boolean, shape?: string, flow?: string }[]} */
  const seriesLog = Array.isArray(state.user?.seriesLog) ? state.user.seriesLog : [];
  // 何年目かと、絆の深い人(33-2)。番勝負の相手その人は電話をかけてこない。
  const years = careerYears(state);
  const bond = deepBond(state, pending.opponentId);
  const flavor = eveFlavor({ years, bond, seed: `${event}:${fy}` });
  const vars = {
    title: pending.titleName ?? '', holder: opponent?.name ?? '', event: pending.eventText ?? '', round: pending.label ?? '',
    study: studied ? STUDY_LINES.pro.studied : STUDY_LINES.pro.fresh, studyBig: studied ? STUDY_LINES.big.studied : STUDY_LINES.big.fresh,
    scenery: sceneryText(pending.date, `${event}:${fy}`), crowns: String(crowns), total: String(total), run: String(Math.abs(run)),
    years: String(years), bondName: bond?.name ?? '',
  };
  const due = (key, id, extra = {}) => (seenProYearScene(state, key) ? null : { key, id, vars: { ...vars, ...extra } });
  if (rival) {
    // 羽音・善彦との番勝負の前夜(22-3の2)。永世称号がかかる防衛戦は、見たことがあっても記録の1行をつけて出す。
    // 見た印は棋戦と年度ごと(31-3。毎年の番勝負の前に出す)。
    if (firstGame) {
      const id = `pro-${pending.defense ? 'defense' : 'title'}-eve-${rival}`;
      const eternal = pending.defense ? pending.titleStakes?.eternal ?? null : null;
      const record = eternal && !eternal.reached && eternal.left === 1 ? `この番勝負を勝てば、${eternal.name}の資格に届く。` : '';
      return due(`${id}:${event}:${fy}${record ? ':eternal' : ''}`, id, { holder: '', record });
    }
    // 公式戦ではじめて当たる対局(番勝負の途中でも、公式戦がもう終わっていれば出さない)。
    if (!metInOfficialGame(state, pending.opponentId)) {
      const met = due(rival === 'hanane' ? 'pro-hanane' : 'pro-yoshihiko', rival === 'hanane' ? 'pro-hanane' : 'pro-yoshihiko');
      if (met) return met;
    }
    // 羽音との大一番(決勝・挑戦者決定戦など。番勝負の対局は封じ手の夜と前夜にまかせる)。棋戦ごとに1回。
    if (rival === 'hanane' && pending.kind !== 'finals' && pending.stakes?.boss) return due(`pro-hanane-big:${event}`, 'pro-hanane-big');
    return null;
  }
  if (!firstGame) return null;
  // 防衛戦は受けて立つ側の前夜(20-3の1・2)。挑戦者向けの前夜は出さない(「保持者」に挑戦者の名前が入って逆さまになるため)。
  if (pending.defense) {
    const streak = pending.titleStakes?.streak ?? 0;
    const defenseVars = { ...vars, holder: '', challenger: opponent?.name ?? '', streak: String(streak) };
    const eternal = pending.titleStakes?.eternal ?? null;
    const eternalKey = `pro-defense-eternal:${event}`;
    if (eternal && !eternal.reached && eternal.left === 1 && !seenProYearScene(state, eternalKey)) {
      return { key: eternalKey, id: 'pro-defense-eternal', vars: { ...defenseVars, eternal: eternal.name } };
    }
    const rematch = seriesLog.some((entry) => entry.event === event && entry.opponentId === pending.opponentId);
    const id = defenseEveId({ streak, crowns, rematch, run, flavor });
    const key = `${id}:${event}:${fy}`;
    return seenProYearScene(state, key) ? null : { key, id, vars: defenseVars };
  }
  const challengedHere = (state.scenes ?? []).some((mark) => mark.startsWith('pro-title-eve') && mark.split(':')[1] === event);
  const challengedAny = (state.scenes ?? []).some((mark) => /^pro-(title|defense)-eve/.test(mark));
  const lost = seriesLog.findLast((entry) => entry.event === event && entry.opponentId === pending.opponentId && !entry.won);
  const id = titleEveId({ heldBefore: total > 0, challengedHere, crowns, challengedAny, revenge: Boolean(lost), run, flavor });
  // 雪辱の夜は、前の負け方で台本を分ける(42章)。見た印はどの台本でも同じ(1つの前夜に2度出さない)。
  const key = `${id}:${event}:${fy}`;
  if (!seenProYearScene(state, key)) return { key, id: id === 'pro-title-eve-revenge' ? revengeEveId(lost) : id, vars };
  return null;
}

/** 前夜を「連敗のあと」にする連敗の数と、「連勝中」にする連勝の数(32-3)。 */
export const SLUMP_EVE_RUN = 3;
export const HOT_EVE_RUN = 6;
/** 大金星・まさかの夜にするレーティングの差と、ベテランの前夜を出す年目(33-2)。 */
export const UPSET_GAP = 150;
export const VETERAN_YEARS = 8;
/** 前夜に電話をくれる絆の深い人の段(33-2)。 */
export const BOND_CALL_LEVEL = 4;

/**
 * 番勝負の流れ(32-3)。sweep=負けた側が0勝、comeback=勝った側があと1勝と迫られてから勝ち切った、
 * collapse=負けた側が先にあと1勝としてから負けた、fullset=負けた側があと1勝まで来た、plain=そのほか。
 * @param {boolean[]} games 局の順の勝ち負け(あなたが勝ったらtrue)
 * @param {number} need 勝ち抜けに要る勝ち数
 * @returns {'sweep' | 'comeback' | 'collapse' | 'fullset' | 'plain'}
 */
export function seriesShape(games, need) {
  let user = 0;
  let opponent = 0;
  let userNearFirst = false;
  let opponentNearFirst = false;
  for (const won of games) {
    if (won) user += 1; else opponent += 1;
    // 先にあと1勝としたのは、どちらか(両者そろってあと1勝のときは数えない)。
    if (user === need - 1 && opponent < need - 1 && !opponentNearFirst) userNearFirst = true;
    if (opponent === need - 1 && user < need - 1 && !userNearFirst) opponentNearFirst = true;
  }
  const userWon = user > opponent;
  const loser = userWon ? opponent : user;
  if (loser === 0) return 'sweep';
  if (userWon && opponentNearFirst) return 'comeback';
  if (!userWon && userNearFirst) return 'collapse';
  if (need > 1 && loser === need - 1) return 'fullset';
  return 'plain';
}

/** 羽音から取った夜の、流れで決まらないときに回す台本(34章)。 */
export const HANANE_TAKE_ROTATION = Object.freeze(['pro-beat-hanane', 'pro-beat-hanane-2', 'pro-beat-hanane-take-3', 'pro-beat-hanane-take-4']);
/** 羽音の挑戦を退けた夜の、流れで決まらないときに回す台本(34章)。 */
export const HANANE_DEFEND_ROTATION = Object.freeze(['pro-beat-hanane', 'pro-beat-hanane-2', 'pro-beat-hanane-defend-3', 'pro-beat-hanane-defend-4']);
/** 羽音とのタイトル戦の番勝負が、この数を超えたら(何度目か)の夜を回しに入れる(34章)。 */
export const HANANE_LONG_SERIES = 5;

/**
 * 羽音との番勝負に勝った夜の台本のid(34章)。
 * 順：永世称号＞取り返した＞はじめて（奪取・防衛ごと）＞羽音を無冠にした＞同じ棋戦で続けて退けた＞カド番からの逆転＞ストレート＞フルセット＞回す。
 * @param {{ kind: string, shape: string, beats?: number, series?: number, retake?: boolean, eternal?: boolean, mukan?: boolean, defendRun?: number }} input
 *   kindは19章の結果(take・retake・defend)、shapeは`seriesShape`、beatsは前に羽音との番勝負に勝った回数(奪取と防衛で別に数える)、
 *   seriesは前に羽音とタイトル戦の番勝負を指した回数、retakeは羽音に取られたタイトルを取り返したか、
 *   mukanは羽音のタイトルがなくなったか、defendRunはこの棋戦で羽音を続けて退けた回数(今回を入れる)。
 * @returns {string}
 */
export function hananeBeatId({ kind, shape, beats = 0, series = 0, retake = false, eternal = false, mukan = false, defendRun = 0 }) {
  const defend = kind === 'defend';
  if (eternal) return 'pro-beat-hanane-eternal';
  if (!defend && retake) return 'pro-beat-hanane-retake';
  if (beats === 0) return defend ? 'pro-beat-hanane-defend-first' : 'pro-beat-hanane-take-first';
  if (!defend && mukan) return 'pro-beat-hanane-mukan';
  if (defend && defendRun >= 2) return 'pro-beat-hanane-defend-again';
  if (shape === 'comeback') return defend ? 'pro-beat-hanane-defend-comeback' : 'pro-beat-hanane-take-comeback';
  if (shape === 'sweep') return defend ? 'pro-beat-hanane-defend-sweep' : 'pro-beat-hanane-take-sweep';
  if (shape === 'fullset') return defend ? 'pro-beat-hanane-defend-fullset' : 'pro-beat-hanane-take-fullset';
  const pool = [...(defend ? HANANE_DEFEND_ROTATION : HANANE_TAKE_ROTATION), ...(series + 1 >= HANANE_LONG_SERIES ? ['pro-beat-hanane-long'] : [])];
  return pool[(beats - 1) % pool.length];
}

/** 羽音に取られた夜の、流れで決まらないときに回す台本(35章)。 */
export const HANANE_LOST_ROTATION = Object.freeze(['pro-lost-hanane', 'pro-lost-hanane-2', 'pro-lost-hanane-lost-3', 'pro-lost-hanane-lost-4']);
/** 羽音に挑んで届かなかった夜の、流れで決まらないときに回す台本(35章)。 */
export const HANANE_MISS_ROTATION = Object.freeze(['pro-lost-hanane', 'pro-lost-hanane-2', 'pro-lost-hanane-miss-3', 'pro-lost-hanane-miss-4']);

/**
 * 羽音との番勝負に敗れた夜の台本のid(35章)。kindは'lost'(羽音に取られた)か'miss'(羽音に挑んで届かなかった)。
 * 順：取られた…取り返された＞はじめて＞無冠になった＞長く守った＞あと1勝からの逆転＞ストレート＞フルセット＞回す。
 *     届かなかった…はじめて＞同じ棋戦で続けて届かない＞あと1勝からの逆転＞ストレート＞フルセット＞回す。
 * @param {{ kind: string, shape: string, losses?: number, series?: number, retaken?: boolean, mukan?: boolean, longHeld?: boolean, missRun?: number }} input
 *   lossesは前に羽音との番勝負に負けた回数(失冠と挑戦で別に数える)、seriesは前に羽音とタイトル戦の番勝負を指した回数、
 *   retakenは前に羽音から取ったタイトルを取り返されたか、mukanはあなたのタイトルがなくなったか、longHeldは3期以上守っていたか、
 *   missRunはこの棋戦で羽音に続けて届かなかった回数(今回を入れる)。
 * @returns {string}
 */
export function hananeLostId({ kind, shape, losses = 0, series = 0, retaken = false, mukan = false, longHeld = false, missRun = 0 }) {
  const lost = kind === 'lost';
  if (lost) {
    if (retaken) return 'pro-lost-hanane-retaken';
    if (losses === 0) return 'pro-lost-hanane-lost-first';
    if (mukan) return 'pro-lost-hanane-mukan';
    if (longHeld) return 'pro-lost-hanane-lost-long';
  } else {
    if (losses === 0) return 'pro-lost-hanane-miss-first';
    if (missRun >= 2) return 'pro-lost-hanane-miss-again';
  }
  const prefix = lost ? 'pro-lost-hanane-lost' : 'pro-lost-hanane-miss';
  if (shape === 'collapse') return `${prefix}-collapse`;
  if (shape === 'sweep') return `${prefix}-sweep`;
  if (shape === 'fullset') return `${prefix}-fullset`;
  const pool = [...(lost ? HANANE_LOST_ROTATION : HANANE_MISS_ROTATION), ...(series + 1 >= HANANE_LONG_SERIES ? ['pro-lost-hanane-long'] : [])];
  return pool[(losses - 1) % pool.length];
}

/** 善彦に勝った夜・敗れた夜の、流れで決まらないときに回す台本(36章)。 */
export const YOSHIHIKO_BEAT_ROTATION = Object.freeze(['pro-beat-yoshihiko', 'pro-beat-yoshihiko-2', 'pro-beat-yoshihiko-3']);
export const YOSHIHIKO_LOST_ROTATION = Object.freeze(['pro-lost-yoshihiko', 'pro-lost-yoshihiko-2', 'pro-lost-yoshihiko-3']);

/**
 * 善彦との番勝負に勝った夜の台本のid(36章。引数は`hananeBeatId`と同じ)。
 * 順：永世称号＞取り返した＞はじめて（奪取・防衛ごと）＞善彦を無冠にした＞同じ棋戦で続けて退けた＞カド番からの逆転＞ストレート＞フルセット＞回す。
 * @param {{ kind: string, shape: string, beats?: number, series?: number, retake?: boolean, eternal?: boolean, mukan?: boolean, defendRun?: number }} input
 * @returns {string}
 */
export function yoshihikoBeatId({ kind, shape, beats = 0, series = 0, retake = false, eternal = false, mukan = false, defendRun = 0 }) {
  const defend = kind === 'defend';
  if (eternal) return 'pro-beat-yoshihiko-eternal';
  if (!defend && retake) return 'pro-beat-yoshihiko-retake';
  if (beats === 0) return defend ? 'pro-beat-yoshihiko-defend-first' : 'pro-beat-yoshihiko-take-first';
  if (!defend && mukan) return 'pro-beat-yoshihiko-mukan';
  if (defend && defendRun >= 2) return 'pro-beat-yoshihiko-defend-again';
  if (['comeback', 'sweep', 'fullset'].includes(shape)) return `pro-beat-yoshihiko-${shape}`;
  const pool = [...YOSHIHIKO_BEAT_ROTATION, ...(series + 1 >= HANANE_LONG_SERIES ? ['pro-yoshihiko-long'] : [])];
  return pool[(beats - 1) % pool.length];
}

/**
 * 善彦との番勝負に敗れた夜の台本のid(36章。引数は`hananeLostId`と同じ。長く守ったタイトルの夜は善彦には分けない)。
 * 順：取られた…取り返された＞はじめて＞無冠になった。届かなかった…はじめて＞続けて届かない。そのあと、あと1勝からの逆転＞ストレート＞フルセット＞回す。
 * @param {{ kind: string, shape: string, losses?: number, series?: number, retaken?: boolean, mukan?: boolean, longHeld?: boolean, missRun?: number }} input
 * @returns {string}
 */
export function yoshihikoLostId({ kind, shape, losses = 0, series = 0, retaken = false, mukan = false, missRun = 0 }) {
  if (kind === 'lost') {
    if (retaken) return 'pro-lost-yoshihiko-retaken';
    if (losses === 0) return 'pro-lost-yoshihiko-lost-first';
    if (mukan) return 'pro-lost-yoshihiko-mukan';
  } else {
    if (losses === 0) return 'pro-lost-yoshihiko-miss-first';
    if (missRun >= 2) return 'pro-lost-yoshihiko-miss-again';
  }
  if (['collapse', 'sweep', 'fullset'].includes(shape)) return `pro-lost-yoshihiko-${shape}`;
  const pool = [...YOSHIHIKO_LOST_ROTATION, ...(series + 1 >= HANANE_LONG_SERIES ? ['pro-yoshihiko-long'] : [])];
  return pool[(losses - 1) % pool.length];
}

/** 相手があなたの指した手の話をする台本。心に残る手がある番勝負では、名前の後ろに-moveの付く台本に替える(43章)。 */
export const KEY_MOVE_SCENES = Object.freeze(['pro-lost-hanane-miss-3', 'pro-lost-yoshihiko-2']);
/** @param {string} id @param {{ game: number, piece: string } | null} keyMove この番勝負で心に残る手 */
export const keyMoveId = (id, keyMove) => (keyMove && KEY_MOVE_SCENES.includes(id) ? `${id}-move` : id);

/** 最終局まで行った番勝負の夜は、最終局の流れで分ける(43章)。言い切れないときは、形勢に触れない台本。 */
const WIN_FLOWS = ['close', 'turned', 'ahead'];
const LOSS_FLOWS = ['close', 'slipped', 'behind'];
const fullsetNight = (base, flows, flow) => (flows.includes(flow) ? `${base}-${flow}` : base);
/** 羽音・善彦との番勝負が最終局まで行った夜も、同じ流れで分ける(44章)。ほかの夜のidはそのまま。 @param {string} id @param {string} flow 最後の1局の流れ */
export const rivalFullsetId = (id, flow) => (id.endsWith('-fullset') ? fullsetNight(id, id.startsWith('pro-beat-') ? WIN_FLOWS : LOSS_FLOWS, flow) : id);

/**
 * 番勝負のあとの夜(羽音・善彦が相手でないとき。31-3・32-3)。取ったとき、初タイトル・永世称号・連覇の節目の夜は別に積むのでnull。
 * @param {{ kind: string, shape: string, special?: boolean, longHeld?: boolean, crownsOther?: number, gap?: number, flow?: string }} input
 *   kindは19章の結果(take・retake・defend・lost・miss)、specialは初タイトル・永世称号・連覇の節目の夜を積んだか。
 *   gapは相手のレーティングからあなたのレーティングを引いた差(33-2の大金星・まさかの夜)。flowは最後の1局の流れ(match/loss-flow.mjs)。
 * @returns {string | null}
 */
export function seriesNightId({ kind, shape, special = false, longHeld = false, crownsOther = 0, gap = 0, flow = '' }) {
  if (kind === 'take' || kind === 'retake' || kind === 'defend') {
    if (special) return null;
    if (shape === 'sweep') return 'pro-series-sweep-win';
    if (shape === 'comeback') return 'pro-series-comeback-win';
    // 格上から取った(33-2)。
    if (gap >= UPSET_GAP) return 'pro-series-upset-win';
    if (shape === 'fullset') return fullsetNight('pro-series-fullset-win', WIN_FLOWS, flow);
    return 'pro-series-win';
  }
  if (shape === 'sweep') return 'pro-series-sweep-loss';
  if (shape === 'collapse') return 'pro-series-collapse-loss';
  // 格下に取られた・届かなかった(33-2)。
  if (gap <= -UPSET_GAP) return 'pro-series-upset-loss';
  const lostFullset = fullsetNight('pro-series-close-loss', LOSS_FLOWS, flow);
  if (kind === 'lost') {
    if (longHeld) return 'pro-title-lost-long';
    if (shape === 'fullset') return lostFullset;
    return crownsOther > 0 ? 'pro-title-lost-still' : 'pro-title-lost';
  }
  return shape === 'fullset' ? lostFullset : 'pro-series-miss';
}

/**
 * 前夜の色づけ(33-2)。絆の段4以上の師匠・兄弟子・同期(いちばん深い人)の電話と、8年目からのベテランの前夜。
 * 年度と棋戦の種で、どちらか1つか、出さない年を選ぶ(毎回同じ人の電話にならないように)。
 * @param {{ years?: number, bond?: { role: string, name: string } | null, seed?: string }} input
 * @returns {string}
 */
export function eveFlavor({ years = 1, bond = null, seed = '' }) {
  const options = [];
  if (bond) options.push(`pro-eve-bond-${bond.role.startsWith('peer') ? 'peer' : bond.role}`);
  if (years >= VETERAN_YEARS) options.push('pro-eve-veteran');
  if (!options.length) return '';
  return rotateScene([...options, ''], 0, seed);
}

/**
 * 絆の段がBOND_CALL_LEVEL以上の師匠・兄弟子・同期のうち、いちばん深い人(33-2)。羽音と、番勝負の相手は除く。
 * @param {any} state
 * @param {string} [opponentId]
 * @returns {{ role: string, name: string } | null}
 */
export function deepBond(state, opponentId = '') {
  let best = null;
  for (const role of ['mentor', 'senior', 'peer1', 'peer2']) {
    const id = state?.people?.[role];
    if (!id || id === opponentId) continue;
    const level = bondLevel(state.bonds?.[id]?.points ?? 0);
    const name = state.players?.[id]?.name ?? '';
    if (level >= BOND_CALL_LEVEL && name && (!best || level > best.level)) best = { role, name, level };
  }
  return best ? { role: best.role, name: best.name } : null;
}

/**
 * 何年目か(33-2)。前の年度の数(秋のデビューの半年は数えない)＋1。
 * @param {any} state
 */
export function careerYears(state) {
  return (state?.history ?? []).filter((entry) => entry && !entry.half).length + 1;
}

/**
 * タイトル戦(挑戦)の前夜の場合分け(31-3・32-3)。奪還＞雪辱＞連敗のあと＞2度目の挑戦＞連勝中＞冠を持って挑む＞ほかのタイトルの挑戦の経験あり＞はじめて。
 * revengeは前の番勝負で負けた相手か、runは公式戦の連勝(正)・連敗(負)の数。
 * flavorは絆の電話かベテランの前夜の台本(33-2。空なら出さない)。
 * @param {{ heldBefore?: boolean, challengedHere?: boolean, crowns?: number, challengedAny?: boolean, revenge?: boolean, run?: number, flavor?: string }} input
 */
export function titleEveId({ heldBefore = false, challengedHere = false, crowns = 0, challengedAny = false, revenge = false, run = 0, flavor = '' }) {
  if (heldBefore) return 'pro-title-eve-retake';
  // 雪辱・連敗のあと・連勝中(32-3)。
  if (revenge) return 'pro-title-eve-revenge';
  if (run <= -SLUMP_EVE_RUN) return 'pro-title-eve-slump';
  if (challengedHere) return 'pro-title-eve-again';
  // 絆の深い人の電話かベテランの前夜(33-2。出ない年もある)。
  if (flavor) return flavor;
  if (run >= HOT_EVE_RUN) return 'pro-eve-hot';
  if (crowns > 0) return 'pro-title-eve-crowned';
  if (challengedAny) return 'pro-title-eve-next';
  return 'pro-title-eve';
}

/**
 * 雪辱の前夜の台本(42章)。前の番勝負の流れ＞最後の1局の流れ＞最終局まで行った、の順に、羽音が言う負け方を選ぶ。
 * 分からない・言い切れないとき(分身に任せた局・前の保存)は、負け方に触れない台本。
 * @param {{ shape?: string, flow?: string } | undefined} lost その相手に負けた、いちばん新しい番勝負の記録
 */
export function revengeEveId(lost) {
  const base = 'pro-title-eve-revenge';
  if (lost?.shape === 'collapse' || lost?.shape === 'sweep') return `${base}-${lost.shape}`;
  if (['close', 'slipped', 'behind'].includes(lost?.flow ?? '')) return `${base}-${lost?.flow}`;
  return lost?.shape === 'fullset' ? `${base}-fullset` : base;
}

/**
 * 防衛戦の前夜の場合分け(31-3・32-3。永世称号がかかる夜は先に決める)。同じ挑戦者ともう一度＞連敗のあと＞ほかに2つ以上持っている＞連勝中＞2期以上続けて守った＞はじめての防衛。
 * @param {{ streak?: number, crowns?: number, rematch?: boolean, run?: number, flavor?: string }} input streakはいままで続けて持った期数、crownsはほかに持っているタイトルの数。
 */
export function defenseEveId({ streak = 0, crowns = 0, rematch = false, run = 0, flavor = '' }) {
  // 同じ挑戦者ともう一度・連敗のあと(32-3)。
  if (rematch) return 'pro-defense-eve-rematch';
  if (run <= -SLUMP_EVE_RUN) return 'pro-defense-eve-slump';
  if (flavor) return flavor;
  if (crowns >= 2) return 'pro-defense-eve-crowns';
  if (run >= HOT_EVE_RUN) return 'pro-eve-hot';
  if (streak >= 2) return 'pro-defense-eve-again';
  return 'pro-defense-eve';
}

/**
 * 節目の夜を積む(見た場面は消し、多くて6つ)。stateを書き換える(pro-year.mjsのsettleUserTitle・noteCrownsから)。
 * @param {any} state
 * @param {{ key: string, id: string, vars?: Record<string, string> }} item
 */
export function queueProYearScene(state, item) {
  if (!state || !item?.key || seenProYearScene(state, item.key)) return;
  const queue = (Array.isArray(state.sceneQueue) ? state.sceneQueue : []).filter((entry) => entry.key !== item.key && !seenProYearScene(state, entry.key));
  state.sceneQueue = [...queue, { key: item.key, id: item.id, vars: { ...(item.vars ?? {}) } }].slice(-6);
}

/** 連覇の夜を出す連覇の数(3連覇と、5の倍数。20-3の4)。 */
export const isStreakSceneMark = (streak) => streak === 3 || (streak >= 5 && streak % 5 === 0);
