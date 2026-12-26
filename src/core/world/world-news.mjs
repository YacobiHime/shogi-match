// 棋界ニュース(docs/design/tournament-design.mdの「決めたこと（2026-12-11）」の案A)。
// 竜王戦・名人戦の期を終えて名簿(棋界の1年・順位戦の世界)が進んだとき、進める前と後の名簿を比べて、
// 新聞の1面の見出しを最大5本作る。羽音・善彦・推しの棋士が関わる出来事を先に選ぶ(D:8-3)。
// 画面と保存の仕組みに依存しない(保存は小さな読み書きの関数だけ)。

import { HANANE, YOSHIHIKO, crownText } from '../events/ryuo/ryuo-story.mjs';
import { JUNNI_LABELS, OTHER_TITLES, awardLabel, heldTitles, titleLabel } from '../events/ryuo/ryuo-league.mjs';

export const WORLD_NEWS_KEY = 'yacobihime:shogi-match:world-news:v1';
/** 1面の見出しの数の上限。 */
export const NEWS_LIMIT = 5;
const USER = 'user';

const CLASS_ORDER = Object.freeze(['F', 'C2', 'C1', 'B2', 'B1', 'A']);
const classRank = (cls) => CLASS_ORDER.indexOf(cls);
const KANJI = ['', '一', '二', '三', '四', '五', '六', '七', '八'];
const storyId = (roster, story) => Object.values(roster?.players ?? {}).find((member) => member.story === story)?.id ?? null;
const memberOf = (roster, id) => (id ? roster?.players?.[id] ?? null : null);
const nameOf = (roster, id) => (id === USER ? 'あなた' : memberOf(roster, id)?.name ?? '');

/** 竜王を含む、いま持っているタイトルのid。 */
function heldIds(roster, id) {
  if (!roster || !id) return [];
  const others = OTHER_TITLES.filter(({ id: titleId }) => titleHolder(roster, titleId) === id).map(({ id: titleId }) => titleId);
  return roster.holder === id ? ['ryuo', ...others] : others;
}
/** タイトルの保持者。名人は順位戦の世界を先に見る。 */
function titleHolder(roster, titleId) {
  if (titleId === 'ryuo') return roster?.holder ?? null;
  if (titleId === 'meijin') return roster?.junni?.holder ?? roster?.titles?.meijin ?? null;
  return roster?.titles?.[titleId] ?? null;
}

/** 組の動きの言葉(竜王戦)。 */
function groupMove(before, after) {
  if (after < before) return `${after}組へ昇級`;
  if (after > before) return `${after}組へ降級`;
  return `${after}組に残留`;
}
/** クラスの動きの言葉(名人戦)。 */
function classMove(before, after) {
  const label = JUNNI_LABELS[after] ?? after;
  if (classRank(after) > classRank(before)) return `${label}へ昇級`;
  if (classRank(after) < classRank(before)) return `${label}へ降級`;
  return `${label}に残留`;
}

/** あなたとの対戦成績の言葉。 */
function vsText(roster, id) {
  const vs = roster?.vsUser?.[id];
  if (!vs || !(vs.wins + vs.losses)) return '';
  return `対戦成績はあなたの${vs.wins}勝${vs.losses}敗。`;
}

// ---- 竜王戦の期のあと

/**
 * 羽音の見出し(竜王戦)。組の動きと、来期のあなたとの上下。
 * @param {{ before: any, after: any, userGroup: number, userChampion: boolean }} context
 */
function ryuoRivalItem({ before, after, userGroup, userChampion }) {
  const id = storyId(after, HANANE);
  const was = memberOf(before, id);
  const now = memberOf(after, id);
  if (!was || !now) return null;
  const gained = heldIds(after, id).filter((titleId) => !heldIds(before, id).includes(titleId));
  const head = gained.includes('ryuo') ? '天鷺羽音、竜王を獲得'
    : gained.length ? `天鷺羽音、${titleLabel(gained[0])}を獲得`
      : `天鷺羽音、${groupMove(was.group, now.group)}`;
  let where;
  if (after.holder === id) where = '来期は竜王として、挑戦者を待つ。';
  else if (userChampion) where = `竜王のあなたを追って、来期は${now.group}組から。`;
  else if (now.group < userGroup) where = `あなたより${userGroup - now.group}つ上の組。来期は追いかける番。`;
  else if (now.group > userGroup) where = `あなたが${now.group - userGroup}つ上の組。来期も先を行こう。`;
  else where = `来期はあなたと同じ${userGroup}組。また当たるかもしれない。`;
  return { kind: 'rival', head, body: `${where}${vsText(after, id)}`, ids: [id], titles: gained };
}

/**
 * タイトルの見出し(竜王を含む8つ。あなたが持つ・失ったものは、自分の結果で見せるので除く)。
 * 奪取を先に、羽音・善彦・推しが関わる交代をいちばん先に。1本にまとめ、ほかの交代は本文に並べる。
 * @param {{ before: any, after: any, featured: Set<string>, skip: Set<string> }} context
 */
function titleItem({ before, after, featured, skip }) {
  const changes = [];
  const kept = [];
  for (const { id: titleId, label } of [{ id: 'ryuo', label: '竜王' }, ...OTHER_TITLES]) {
    const prev = titleHolder(before, titleId);
    const next = titleHolder(after, titleId);
    if (!next || next === USER || prev === USER || skip.has(titleId)) continue;
    if (prev && prev !== next) changes.push({ titleId, label, prev, next });
    else kept.push(label);
  }
  if (!changes.length) {
    return kept.length ? { kind: 'title', head: 'タイトルの移動なし', body: `${kept.join('・')}は、すべて防衛。`, ids: [] } : null;
  }
  const score = (change) => (featured.has(change.next) || featured.has(change.prev) ? 2 : 0) + (change.titleId === 'ryuo' ? 1 : 0);
  const [top, ...rest] = [...changes].sort((a, b) => score(b) - score(a));
  const crown = crownText(heldTitles(after, top.next));
  const headCrown = heldIds(after, top.next).length >= 2 ? `。${crown}に` : '';
  const yoshihikoId = storyId(after, YOSHIHIKO);
  const body = [
    `${nameOf(before, top.prev)}から奪った。`,
    // 善彦が奪われたなら、残った冠も伝える(善彦の見出しを重ねないため)。
    top.prev === yoshihikoId && top.next !== yoshihikoId ? crownsLeft(after, yoshihikoId, nameOf(after, yoshihikoId)) : '',
    ...rest.slice(0, 2).map((change) => `${change.label}は${nameOf(after, change.next)}が奪取。`),
    rest.length > 2 ? `ほかに${rest.length - 2}つのタイトルが動いた。` : '',
  ].join('');
  return { kind: 'title', head: `${nameOf(after, top.next)}、${top.label}を奪取${headCrown}`, body, ids: [top.next, top.prev] };
}

/** 奪われた棋士に残った冠の一文。 */
function crownsLeft(roster, id, name) {
  const held = heldTitles(roster, id);
  if (!held.length) return `${name}は無冠に。`;
  if (held.length === 1) return `${name}の冠は${held[0]}だけに。`;
  return `${name}は${crownText(held)}に。`;
}

/** 善彦の見出し。持っている冠の数が変わったときだけ。 */
function yoshihikoItem({ before, after }) {
  const id = storyId(after, YOSHIHIKO);
  if (!id) return null;
  const was = heldIds(before, id);
  const now = heldIds(after, id);
  if (was.length === now.length && was.every((titleId) => now.includes(titleId))) return null;
  const lost = was.filter((titleId) => !now.includes(titleId)).map(titleLabel);
  const gained = now.filter((titleId) => !was.includes(titleId)).map(titleLabel);
  const head = now.length ? `天鷺善彦、${now.length >= 2 ? `${KANJI[now.length] ?? now.length}冠` : titleLabel(now[0])}に` : '天鷺善彦、無冠に';
  const body = [
    lost.length ? `${lost.join('・')}を失った。` : '',
    gained.length ? `${gained.join('・')}を獲得。` : '',
  ].join('') || '持っているタイトルが入れ替わった。';
  return { kind: 'yoshihiko', head, body, ids: [id] };
}

/** 推しの見出し(竜王戦)。物語の人物が推しなら、ほかの見出しに任せる。 */
function ryuoOshiItem({ before, after, oshiId }) {
  const was = memberOf(before, oshiId);
  if (!was || was.story) return null;
  const now = memberOf(after, oshiId);
  if (!now) return { kind: 'oshi', head: `推しの${was.name}、名鑑を離れる`, body: '今期で名鑑から外れた。おつかれさまでした。', ids: [oshiId] };
  if (after.holder === oshiId && before.holder !== oshiId) return { kind: 'oshi', head: `推しの${now.name}、竜王に`, body: '応援してきたかいがあった。', ids: [oshiId] };
  return { kind: 'oshi', head: `推しの${now.name}、${groupMove(was.group, now.group)}`, body: vsText(after, oshiId) || '来期も応援しよう。', ids: [oshiId] };
}

/**
 * 好敵手の見出し(docs/design/rival-design.mdの7章)。いちばん大きく動いた1人を見出しに、もう1人を本文に。動きがなくても、来期あなたと同じ組なら伝える。
 * 推しとタイトルの見出しに出た人は重ねない。
 * @param {{ after: any, rivals: { id: string, name: string, dan: string, record: { wins: number, losses: number } | null }[], skip: (string | null | undefined)[],
 *   before: any, place: (member: any) => string, move: (was: any, now: any) => { text: string, up: number }, together: (member: any) => string }} input
 */
function foeItem({ before, after, rivals, skip, place, move, together }) {
  const rows = rivals.filter(({ id }) => !skip.includes(id)).flatMap((rival) => {
    const was = memberOf(before, rival.id);
    const now = memberOf(after, rival.id);
    if (!was || !place(was)) return [];
    const record = rival.record ? `あなたとは通算${rival.record.wins}勝${rival.record.losses}敗。` : '';
    if (!now) return [{ weight: 5, name: rival.name, text: was.kind === 'pro' ? '現役を退く' : '名鑑を離れる', body: `${record}名前は、名鑑の「注目」に残る。`, id: rival.id }];
    const gained = heldIds(after, rival.id).filter((titleId) => !heldIds(before, rival.id).includes(titleId));
    const { text, up } = move(was, now);
    const near = together(now);
    const weight = gained.length ? 4 : up > 0 ? 3 : up < 0 ? 2 : near ? 1 : 0;
    return weight ? [{ weight, name: now.name, text: gained.length ? `${titleLabel(gained[0])}を獲得` : text, body: `${near}${record}`, id: rival.id }] : [];
  }).sort((a, b) => b.weight - a.weight);
  if (!rows.length) return null;
  const [top, second] = rows;
  return { kind: 'foe', head: `好敵手の${top.name}、${top.text}`, body: `${top.body}${second ? `${second.name}は${second.text}。` : ''}`, ids: [top.id] };
}

/** 将棋大賞の見出し(棋界の1年の、いちばん新しい年)。 */
function awardItem({ after }) {
  const no = after?.lastYear?.no ?? null;
  if (no === null) return null;
  const awards = (after.awards ?? []).filter((award) => award.no === no);
  const mvp = awards.find((award) => award.id === 'mvp');
  if (!mvp) return null;
  const rookie = awards.find((award) => award.id === 'rookie');
  const others = awards.filter((award) => award.id === 'most-wins' || award.id === 'best-rate');
  const body = [
    rookie ? `新人賞は${rookie.name}。` : '',
    ...others.map((award) => `${awardLabel(award.id)}は${award.name}。`),
  ].join('');
  return { kind: 'award', head: `最優秀棋士賞は${mvp.name}`, body, ids: [mvp.holder] };
}

/** 新四段と引退の見出し。 */
function freshItem({ before, after, no }) {
  const newcomers = Object.values(after?.players ?? {}).filter((member) => member.kind === 'pro' && member.since === no && !before?.players?.[member.id]);
  const retired = Object.values(before?.players ?? {}).filter((member) => member.kind === 'pro' && !after?.players?.[member.id]);
  if (!newcomers.length && !retired.length) return null;
  const head = newcomers.length ? `新四段${newcomers.length}名がデビュー` : `${retired.length}名が引退`;
  const names = newcomers.slice(0, 3).map((member) => member.name).join('・');
  const body = [
    newcomers.length ? `${names}${newcomers.length > 3 ? 'ほか' : ''}。` : '',
    newcomers.length && retired.length ? `${retired.length}名が現役を退いた。` : '',
  ].join('');
  return { kind: 'fresh', head, body, ids: newcomers.map((member) => member.id) };
}

/** タイトルの見出しが善彦の交代(冠の数まで)を伝えていれば、善彦の見出しは重ねない。 */
const withoutRepeat = (yoshihiko, title) => (yoshihiko && (title?.ids?.length ?? 0) >= 2 && title.ids.some((id) => yoshihiko.ids.includes(id)) ? null : yoshihiko);

/** 注目の棋士(羽音・善彦・推し)。 */
function featuredIds(roster, oshiId) {
  return new Set([storyId(roster, HANANE), storyId(roster, YOSHIHIKO), oshiId].filter(Boolean));
}

/**
 * 竜王戦の期のあとの棋界ニュース。
 * @param {{ before: any, after: any, season: { no: number }, userGroup: number, userChampion?: boolean, oshiId?: string | null,
 *   goals?: { crossed: any[], next: string } | null, rivals?: Parameters<typeof foeItem>[0]['rivals'] }} input
 *   rivalsは好敵手(通算成績つき)。beforeは名簿を進める前、afterは進めた後。userGroupはあなたの来期の組、userChampionはあなたが竜王か。
 */
export function ryuoWorldNews({ before, after, season, userGroup, userChampion = false, oshiId = null, goals = null, rivals = [] }) {
  if (!before || !after || !season) return null;
  const featured = featuredIds(after, oshiId);
  const rival = ryuoRivalItem({ before, after, userGroup, userChampion });
  const title = titleItem({ before, after, featured, skip: new Set(rival?.titles ?? []) });
  const items = [
    rival,
    title,
    foeItem({
      before, after, rivals, skip: [oshiId, title?.ids[0]], place: (member) => String(member.group ?? ''),
      move: (was, now) => ({ text: groupMove(was.group, now.group), up: was.group - now.group }),
      together: (now) => (!userChampion && now.group === userGroup ? `来期はあなたと同じ${userGroup}組。また当たるかもしれない。` : ''),
    }),
    withoutRepeat(yoshihikoItem({ before, after }), title),
    ryuoOshiItem({ before, after, oshiId }),
    awardItem({ after }),
    freshItem({ before, after, no: season.no }),
  ].filter(Boolean).slice(0, NEWS_LIMIT);
  return newsOf({ event: 'ryuo', no: season.no, title: `第${season.no}期竜王戦のあとで`, items, goals });
}

// ---- 名人戦の期のあと

/** 羽音の見出し(名人戦)。クラスの動きと、来期のあなたとの上下。 */
function meijinRivalItem({ before, after, userClass }) {
  const id = storyId(after, HANANE);
  const was = memberOf(before, id);
  const now = memberOf(after, id);
  if (!was?.junni || !now?.junni) return null;
  const meijin = titleHolder(after, 'meijin') === id && titleHolder(before, 'meijin') !== id;
  const head = meijin ? '天鷺羽音、名人を獲得' : `天鷺羽音、${classMove(was.junni, now.junni)}`;
  let where = '';
  if (meijin) where = '来期は名人として、挑戦者を待つ。';
  else if (userClass === 'meijin') where = `名人のあなたを追って、来期は${JUNNI_LABELS[now.junni] ?? now.junni}から。`;
  else if (classRank(now.junni) > classRank(userClass)) where = `あなたより上のクラス。来期は追いかける番。`;
  else if (classRank(now.junni) < classRank(userClass)) where = `あなたが上のクラス。来期も先を行こう。`;
  else where = `来期はあなたと同じ${JUNNI_LABELS[userClass] ?? userClass}。`;
  return { kind: 'rival', head, body: `${where}${vsText(after, id)}`, ids: [id], titles: meijin ? ['meijin'] : [] };
}

/** 名人の見出し(あなたが関わらない番勝負)。 */
function meijinTitleItem({ before, after, skip }) {
  const prev = titleHolder(before, 'meijin');
  const next = titleHolder(after, 'meijin');
  if (!next || next === USER || prev === USER || skip) return null;
  if (prev && prev !== next) return { kind: 'title', head: `${nameOf(after, next)}、名人を奪取`, body: `${nameOf(before, prev)}から奪った。`, ids: [next, prev] };
  return { kind: 'title', head: `${nameOf(after, next)}、名人を防衛`, body: `名人${memberOf(after, next)?.titleCounts?.meijin ?? 1}期目。`, ids: [next] };
}

/** A級へ上がった棋士と、A級から落ちた棋士(あなたを除く)。 */
function aClassItem({ before, after }) {
  const players = Object.values(after?.players ?? {});
  const up = players.filter((member) => member.junni === 'A' && memberOf(before, member.id)?.junni === 'B1');
  const down = players.filter((member) => member.junni === 'B1' && memberOf(before, member.id)?.junni === 'A');
  if (!up.length && !down.length) return null;
  return {
    kind: 'junni',
    head: up.length ? `${up.map((member) => member.name).join('・')}、A級へ` : `${down.map((member) => member.name).join('・')}、A級から陥落`,
    body: up.length && down.length ? `A級から${down.map((member) => member.name).join('・')}が陥落。` : '',
    ids: [...up, ...down].map((member) => member.id),
  };
}

/** 推しの見出し(名人戦)。 */
function meijinOshiItem({ before, after, oshiId }) {
  const was = memberOf(before, oshiId);
  const now = memberOf(after, oshiId);
  if (!was?.junni || !now?.junni || was.story) return null;
  return { kind: 'oshi', head: `推しの${now.name}、${classMove(was.junni, now.junni)}`, body: vsText(after, oshiId) || '来期も応援しよう。', ids: [oshiId] };
}

/**
 * 名人戦の期のあとの棋界ニュース。
 * @param {{ before: any, after: any, season: { no: number }, userClass: string, oshiId?: string | null,
 *   goals?: { crossed: any[], next: string } | null, rivals?: Parameters<typeof foeItem>[0]['rivals'] }} input userClassはあなたの来期のクラス(名人なら'meijin')。
 */
export function meijinWorldNews({ before, after, season, userClass, oshiId = null, goals = null, rivals = [] }) {
  if (!before || !after || !season) return null;
  const rival = meijinRivalItem({ before, after, userClass });
  const title = meijinTitleItem({ before, after, skip: Boolean(rival?.titles?.length) });
  const items = [
    rival,
    title,
    foeItem({
      before, after, rivals, skip: [oshiId, title?.ids[0]], place: (member) => member.junni ?? '',
      move: (was, now) => ({ text: classMove(was.junni, now.junni), up: classRank(now.junni) - classRank(was.junni) }),
      together: (now) => (now.junni === userClass ? `来期はあなたと同じ${JUNNI_LABELS[userClass] ?? userClass}。また当たるかもしれない。` : ''),
    }),
    aClassItem({ before, after }),
    withoutRepeat(yoshihikoItem({ before, after }), title),
    meijinOshiItem({ before, after, oshiId }),
  ].filter(Boolean).slice(0, NEWS_LIMIT);
  return newsOf({ event: 'meijin', no: season.no, title: `第${season.no}期名人戦のあとで`, items, goals });
}

function newsOf({ event, no, title, items, goals }) {
  return {
    id: `${event}-${no}`, event, no, title,
    items: items.map(({ kind, head, body }) => ({ kind, head, body })),
    goals: goals ? { crossed: goals.crossed ?? [], next: goals.next ?? '' } : null,
    seen: false,
  };
}

// ---- 保存

/** 竜王戦と名人戦の、いちばん新しい棋界ニュース。 */
export function loadWorldNews(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(WORLD_NEWS_KEY) ?? 'null');
    const valid = (news) => (news && typeof news.id === 'string' && Array.isArray(news.items) ? news : null);
    return { ryuo: valid(parsed?.ryuo), meijin: valid(parsed?.meijin) };
  } catch {
    return { ryuo: null, meijin: null };
  }
}

export function saveWorldNews(storage, data) {
  try {
    storage?.setItem(WORLD_NEWS_KEY, JSON.stringify({ ryuo: data?.ryuo ?? null, meijin: data?.meijin ?? null }));
  } catch {
    // 保存できなくても遊べる。
  }
}

/**
 * 1つの大会のニュースを差し替えた形。
 * @param {{ ryuo: any, meijin: any }} data
 * @param {any} news
 */
export const withNews = (data, news) => (news ? { ...data, [news.event]: news } : data);

/** 読んだ印を付けた形。 */
export function markNewsSeen(data, event) {
  const news = data?.[event];
  return news && !news.seen ? { ...data, [event]: { ...news, seen: true } } : data;
}
