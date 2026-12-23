/**
 * 棋士の道(docs/design/pro-road-design.md)。研修会→奨励会→棋士の1年→師匠の1年の4つの駅を1枚の地図に並べ、
 * どこを歩いているか・何が次につながるかを、保存してある記録だけで決める。どの駅にも鍵はかけない(順番は勧めるだけ)。
 * 画面に依存しない。
 */
import { A2 } from '../events/kenshukai.mjs';
import { PLAY_TRAITS } from '../events/play-traits.mjs';
import { kenshukaiCardNote, shoreikaiCardNote } from '../events/tournament-cards.mjs';

/** 師匠の1年の育成の保存の名前(disciple-run.mjsのDISCIPLE_RUN_KEYと同じ。地図のために育成の処理を全部読まないよう、名前だけ持つ)。 */
export const ROAD_DISCIPLE_KEY = 'yacobihime:shogi-match:disciple:v1';

/** 駅。pieceは目印の駒(歩から始めて王まで。対局の駒の絵を使う)、leadは何をするところかの1行、linkは次の駅へのつながり(道に添える)。 */
export const ROAD_STATIONS = Object.freeze([
  Object.freeze({ id: 'kenshukai', label: '研修会', piece: 'pawn', lead: 'F2クラスから、A2を目指す', link: 'A2に上がると、奨励会6級へ' }),
  Object.freeze({ id: 'shoreikai', label: '奨励会', piece: 'silver', lead: '入会試験から、四段（プロ）へ', link: '四段になると、そのままデビュー' }),
  Object.freeze({ id: 'pro-year', label: '棋士の1年', piece: 'rook', lead: PLAY_TRAITS['pro-year'], link: '弟子がプロになると、対局で会える' }),
  Object.freeze({ id: 'disciple', label: '師匠の1年', piece: 'king', lead: '弟子を育てる。指すのが苦手でも遊べる', link: '' }),
]);

/** 札の言葉。つづきはホームの札と同じ。 */
export const ROAD_TAGS = Object.freeze({ going: 'つづき', next: 'つぎ', done: '済' });

/**
 * 師匠の1年の育成をのぞく(弟子の名前と、育成の途中か)。
 * @param {Pick<Storage, 'getItem'> | null | undefined} storage
 * @returns {{ name: string, going: boolean } | null}
 */
export function peekDisciple(storage) {
  try {
    const run = JSON.parse(storage?.getItem(ROAD_DISCIPLE_KEY) ?? 'null');
    return run?.stats ? { name: String(run.name ?? ''), going: !run.end } : null;
  } catch {
    return null;
  }
}

/**
 * @typedef {{ id: string, label: string, piece: string, lead: string, note: string, state: 'going' | 'next' | 'done' | 'open', tag: string, link: string, linked: boolean }} RoadStation
 *   leadは持ち味、noteは記録(なければ空)。linkedは、次の駅へのつながりをもう手にしたか(道を明るくする)。
 */

/**
 * 地図。
 * @param {{
 *   kenshukai?: { view?: any, career?: any },
 *   shoreikai?: { view?: any, career?: any },
 *   proYear?: { head: string } | null,
 *   disciple?: { name: string, going: boolean } | null,
 *   ichimon?: { members?: { kind?: string }[] } | null,
 * }} records
 * @returns {{ stations: RoadStation[], here: string, says: string }}  hereは、いまいる(次に行く)駅
 */
export function proRoad({ kenshukai = {}, shoreikai = {}, proYear = null, disciple = null, ichimon = null } = {}) {
  const members = ichimon?.members ?? [];
  const pros = members.filter((member) => member?.kind === 'pro').length;
  const reachedA2 = Number(kenshukai.career?.best ?? -1) >= A2 || Boolean(shoreikai.career?.transfer);
  const pro = shoreikai.career?.pro ?? null;
  const shoreikaiGoing = ['exam', 'reikai', 'league'].includes(shoreikai.view?.phase);
  /** @type {Record<string, { going: boolean, done: boolean, note: string, linked: boolean }>} */
  const facts = {
    kenshukai: {
      going: Boolean(kenshukai.view),
      done: reachedA2,
      note: kenshukai.view || kenshukai.career?.best != null ? kenshukaiCardNote(kenshukai.view ?? null, kenshukai.career ?? {}) : '',
      linked: reachedA2,
    },
    shoreikai: {
      going: shoreikaiGoing,
      done: Boolean(pro),
      note: shoreikaiGoing || pro ? shoreikaiCardNote(shoreikai.view ?? null, shoreikai.career ?? {}) : '',
      linked: Boolean(pro),
    },
    'pro-year': { going: Boolean(proYear), done: false, note: proYear?.head ?? '', linked: pros > 0 },
    disciple: {
      going: Boolean(disciple?.going),
      done: pros > 0,
      note: disciple?.going ? `${disciple.name}を育てている` : pros ? `四段になった弟子 ${pros}人` : members.length ? `育てた弟子 ${members.length}人` : '',
      linked: false,
    },
  };
  const going = ROAD_STATIONS.filter(({ id }) => facts[id].going);
  // つぎの駅は1つだけ。歩いている駅があれば、そちらを先に(同時に2つは勧めない)。
  let last = -1;
  ROAD_STATIONS.forEach(({ id }, index) => { if (facts[id].done) last = index; });
  const next = going.length ? null : ROAD_STATIONS[last + 1] ?? null;
  const stations = ROAD_STATIONS.map(({ id, label, piece, lead, link }) => {
    const fact = facts[id];
    const state = /** @type {RoadStation['state']} */ (fact.going ? 'going' : next?.id === id ? 'next' : fact.done ? 'done' : 'open');
    return { id, label, piece, lead, note: fact.note, state, tag: state === 'open' ? '' : ROAD_TAGS[state], link, linked: fact.linked };
  });
  return { stations, here: (going[0] ?? next)?.id ?? ROAD_STATIONS[ROAD_STATIONS.length - 1].id, says: roadSays({ going, next, last }) };
}

/** やこび姫のひとこと(いまの記録で変える)。 */
function roadSays({ going, next, last }) {
  if (going.length === 1) return `${going[0].label}の途中だね。つづきから行こう！`;
  if (going.length > 1) return '途中の駅が、いくつかあるね。好きなほうから進めよう！';
  if (last < 0) return 'どこから始めてもいいよ。研修会から歩くと、奨励会、プロの棋士へと続くよ！';
  if (next?.id === 'shoreikai') return '研修会でA2に上がったね。奨励会の6級から始められるよ！';
  if (next?.id === 'pro-year') return '四段になったね。このまま棋士の1年にデビューできるよ！';
  if (next?.id === 'disciple') return '次は、弟子を育ててみない？';
  return '弟子がプロになったね。棋士の1年で会えるかも！';
}
