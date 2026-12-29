/**
 * 1局の名前と、対局中の山場の言葉(docs/design/game-climax-design.md)。仮の言葉なので、ここで書き換える。
 * 名前は語り手の文で、負けた1局も責めない。lineは、名前に添える一言(人に見せる画像に入る)。
 */

/** @type {Readonly<Record<string, { name: string, line: string }>>} */
export const GAME_NAMES = Object.freeze({
  // 勝ち
  flash: { name: '一瞬を逃さなかった一局', line: '互角の終盤で、見えた詰みを逃さなかった' },
  'big-comeback': { name: '大逆転の一局', line: '大きく苦しい形勢から、ひっくり返した' },
  'quick-comeback': { name: '一気に逆転した一局', line: 'わずかなすきを逃さず、一気にひっくり返した' },
  comeback: { name: '逆転の一局', line: '苦しい形勢をはね返して勝った' },
  seesaw: { name: '二転三転の一局', line: '形勢が何度も入れ替わる、息の抜けない勝負だった' },
  'clock-win': { name: '秒読みを戦い抜いた一局', line: '持ち時間を使い切ってから、勝ちまで指し切った' },
  survive: { name: 'しのいで勝った一局', line: '続く王手を全部かわして、勝ちにつなげた' },
  'read-out': { name: '読み切りの一局', line: '読み切ったと合図して、そのとおりに詰ませた' },
  'long-mate': { name: '長い寄せの一局', line: '長い王手の連続を、最後まで詰め切った' },
  'long-win': { name: '長い道のりの一局', line: '長い勝負を、最後まで集中して指し切った' },
  swift: { name: '電光石火の一局', line: '攻めが決まり、短い手数で勝った' },
  solid: { name: '危なげのない一局', line: '一度もリードを渡さずに勝った' },
  'close-win': { name: '紙一重の一局', line: '最後まで互角の勝負を、わずかに制した' },
  'head-on': { name: '真っ向勝負の一局', line: '早くから駒をぶつけて、攻め合いを制した' },
  'slow-win': { name: 'じっくり組み合った一局', line: '静かに組み上げて、力をためてから勝った' },
  'steady-win': { name: '着実に勝った一局', line: '少しずつ良くして、そのまま勝った' },
  // 負け
  'one-move': { name: 'あと一手の一局', line: '最後の最後まで、勝ちが見えていた' },
  'one-step': { name: 'あと一歩の一局', line: '勝ちに手が届きかけた' },
  scene: { name: '見せ場を作った一局', line: 'はっきり良くなる場面を、自分の手で作った' },
  'clock-loss': { name: '時間と戦った一局', line: '持ち時間を使い切っても、指し続けた' },
  endure: { name: 'しのぎ続けた一局', line: '続く王手を、何手もかわし続けた' },
  'even-loss': { name: '互角に渡り合った一局', line: '最後まで、どちらが勝ってもおかしくなかった' },
  persist: { name: '最後まで粘った一局', line: '長い勝負を、最後まで投げずに指した' },
  attack: { name: '攻め抜いた一局', line: '何度も王手をかけて、最後まで攻めた' },
  foray: { name: '攻め込んだ一局', line: '相手の陣地で、大駒を成らせた' },
  brave: { name: '真っ向からぶつかった一局', line: '早くから駒をぶつけて、正面から戦った' },
  'slow-loss': { name: 'じっくり指した一局', line: '静かに組み上げて、力を比べ合った' },
  onward: { name: '次につながる一局', line: '次の1局の手がかりが残った' },
  // 引き分け
  draw: { name: '譲らなかった一局', line: 'どちらも一歩も譲らなかった' },
});

/** 対局中の帯。leadは小さな字、nameは大きな字。 */
export const CLIMAX_TEXT = Object.freeze({
  reversal: { lead: '苦しい形勢から', name: '逆転' },
  /** @param {string} label 「☗9八角」 */
  magic: (label) => ({ lead: `${label}は`, name: '羽生マジック' }),
  /** @param {number} checks */
  siege: (checks) => ({ lead: `${checks}回の王手を`, name: 'しのいだ' }),
  /** @param {number} left */
  clock: (left) => ({ lead: `残り${left}秒`, name: '間に合った' }),
});

export const GAME_NAME_TEXT = Object.freeze({
  /** 結果の窓の、名前の前の小さな札。 */
  label: 'この1局',
  share: '画像にする',
});
