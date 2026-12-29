/**
 * 大会(竜王戦・名人戦)の対局の始めに、やこび姫が相手の棋風と特殊能力から「どう戦うか」を1行で言う。
 * 設計は docs/design/coach-plan-advice-design.md の9章(案C)。名鑑と同じ特殊能力の札(player-character.mjs)を元にする。
 */
import { attackStyleLabel, traitById } from '../world/player-character.mjs';

/** 特殊能力ごとの、相手の特徴と、こちらの戦い方。 */
const TRAIT_ADVICE = Object.freeze({
  'grand-view': '「大局観」の持ち主だよ！ 目先の駒得より、全体の流れを大事にいこう！',
  'demon-reading': '「鬼の読み」の持ち主だよ！ 無理攻めは読まれるから、手堅く指そう！',
  comeback: '「逆転の名手」だよ！ リードしても最後まで気を抜かないでね！',
  'research-demon': '「研究の鬼」だよ！ 序盤で定跡を外れても慌てず、自分の形を作ろう！',
  'defense-master': '「受けの達人」だよ！ 焦らず駒をしっかり集めてから仕掛けよう！',
  'endgame-collapse': '終盤で頓死があるタイプだよ！ 苦しくても終盤まで粘ればチャンスが来るよ！',
  'weak-defense': '受けが苦手なタイプだよ！ 先に攻めの形を作ってどんどん攻めよう！',
  'loose-when-ahead': '優勢になると緩むタイプだよ！ 押されても諦めずに粘ろう！',
  'big-stage-weak': '大舞台で硬くなるタイプだよ！ のびのび指せばこっちのペースだよ！',
  'time-trouble': '終盤で時間に追われやすいタイプだよ！ 終盤の入り口まで互角ならチャンス！',
  'endgame-defense': '終盤の受けが正確な相手だよ！ 早めに駒得してリードを広げよう！',
  'fast-attack': '寄せが速い相手だよ！ 玉をしっかり囲ってから戦おう！',
  tsume: '詰将棋が得意な相手だよ！ 連続王手にならないよう玉を固めよう！',
  'deep-reading': '読みが深い相手だよ！ 焦らずじっくり戦おう！',
  'middle-strong': '中盤が強い相手だよ！ 序盤でいい形を作っておこう！',
  'opening-study': '序盤の研究が深い相手だよ！ 定跡を外れても慌てないでね！',
  'vs-ranging': '振り飛車キラーだよ！ 作戦選びから勝負だね！',
  'vs-static': '居飛車キラーだよ！ 作戦選びから勝負だね！',
  tenacious: '劣勢でも粘る相手だよ！ リードしても最後まで丁寧に決めよう！',
  'late-bloom': '指すほど強くなる相手だよ！ 序盤からリードを奪いにいこう！',
  'big-stage': '大舞台に強い相手だよ！ こっちも気持ちで負けないよ！',
  // 視野・発想の特殊能力(docs/design/player-abilities-design.mdの13-7)。低い相手には、突ける場所を言う(D:4-9)。
  clairvoyance: '「千里眼」の持ち主だよ！ 見落としはまず期待できないから、地道に良くしていこう！',
  myoshu: '「妙手」の持ち主だよ！ 意外な捨て駒が飛んでくるから、玉まわりに隙を作らないでね！',
  'wide-vision': '視野が広い相手だよ！ 小さな見落としは期待せず、手堅く指そう！',
  careless: 'うっかりが多めの相手だよ！ 遠くからの利きや打つ両取りを狙おう！',
  creative: '発想が豊かな相手だよ！ 捨て駒や手筋に注意、取る前に一呼吸おこう！',
});

/** 棋風ごとの、こちらの戦い方。 */
const STYLE_ADVICE = Object.freeze({
  '激しい攻め将棋': '激しい攻め将棋だよ！ 先に玉を固めて攻めを受け止めよう！',
  '攻め将棋': '攻め将棋の相手だよ！ 玉の守りも忘れずにね！',
  '手厚い受け将棋': '手厚い受け将棋だよ！ 攻め駒を集めてじっくり仕掛けよう！',
  '受け将棋': '受け将棋の相手だよ！ 焦らず形を整えてから仕掛けよう！',
});

/**
 * 相手の特徴から1行。金の特殊能力 → 苦手(こちらのチャンス) → 得意 → 棋風 の順で、最初に言えるもの。
 * @param {{ attack?: number, traits?: { id: string, degree?: number }[] } | null | undefined} character
 * @param {string} name 相手の名前
 */
export function opponentStyleAdvice(character, name) {
  if (!character || !name) return null;
  const traits = character.traits ?? [];
  const rank = (id) => {
    const trait = traitById(id);
    if (!trait) return 9;
    if (trait.tier === 'gold') return 0;
    return trait.kind === 'weakness' ? 1 : 2;
  };
  const picked = [...traits].filter(({ id }) => TRAIT_ADVICE[id]).sort((a, b) => rank(a.id) - rank(b.id))[0];
  const line = picked ? TRAIT_ADVICE[picked.id] : STYLE_ADVICE[attackStyleLabel(character.attack)];
  if (!line) return null;
  return { key: `opponent-style-${picked?.id ?? 'style'}`, text: `${name}さんは、${line}` };
}

/**
 * 相手が師匠の1年で育てた弟子なら、やこび姫の始めの一言(docs/design/disciple-mode-design.mdの32章)。棋風の一言より先に言う。
 * 羽音の弟子(師匠の1年で弟子と競った同期)にも一言。
 * @param {{ name?: string, disciple?: object | null, rivalDisciple?: object | null } | null | undefined} opponent
 */
export function discipleMatchAdvice(opponent) {
  if (!opponent?.name) return null;
  if (opponent.rivalDisciple) return { key: 'opponent-rival-disciple', text: `${opponent.name}さんは羽音さんの弟子だよ！ あなたの弟子と競ってきた子だね、師匠として立ちはだかろう！` };
  if (!opponent.disciple) return null;
  return { key: 'opponent-disciple', text: `${opponent.name}さんはあなたが育てた弟子だよ！ 教えたことが向こうから飛んでくるね、手加減なしで受けて立とう！` };
}
