// ファイルで鳴らす効果音の目録(docs/design/sound-design.mdの9章)。ユーザーが聞いて選んだ音だけを載せる。
// 音は scripts/sfx-gen/synth.py の PICKS から作る(`python synth.py --picks ../../public/audio/sfx`)。鳴らすのは src/audio/sfx-samples.ts。
// 音の表(ui-sound.mjs・novel-sound.mjsなど)の計画に`sample: '名前'`を書くと、読み終わっていればファイル、まだなら表の数字の音(tones)で鳴る。

/**
 * file: public/audio/の下の場所。gain: 大きさ。
 * gainは、替える前の音と同じ大きさに聞こえるように測った値(耳の感じ方で重みを付けた、いちばん大きい50ms)。聞き比べも同じそろえ方で行った。
 * 開幕の太鼓だけは、いまのVS画面の和太鼓(road_vs.mp3)にそろえた。
 * @type {Readonly<Record<string, { file: string, gain: number }>>}
 */
export const SFX_FILES = Object.freeze({
  decide: Object.freeze({ file: 'sfx/decide.mp3', gain: 0.073 }),
  miss: Object.freeze({ file: 'sfx/miss.mp3', gain: 0.062 }),
  'waza-opp': Object.freeze({ file: 'sfx/waza-opp.mp3', gain: 0.044 }),
  'waza-normal': Object.freeze({ file: 'sfx/waza-normal.mp3', gain: 0.08 }),
  'waza-rare': Object.freeze({ file: 'sfx/waza-rare.mp3', gain: 0.084 }),
  'waza-legend': Object.freeze({ file: 'sfx/waza-legend.mp3', gain: 0.115 }),
  'novel-impact': Object.freeze({ file: 'sfx/novel-impact.mp3', gain: 0.253 }),
  'novel-chime': Object.freeze({ file: 'sfx/novel-chime.mp3', gain: 0.123 }),
  'taiko-roll': Object.freeze({ file: 'sfx/taiko-roll.mp3', gain: 0.49 }),
});

/**
 * ユーザーが作っている、まだ届いていない音。届くまではuntilの音を鳴らす(ファイルは読みに行かない)。
 * 届いたら、fileの場所に置いてSFX_FILESへ移し(gainは測って決める)、ここから消す。鳴らす側は直さなくてよい。
 * @type {Readonly<Record<string, { file: string, until: string }>>}
 */
export const SFX_WAITING = Object.freeze({
  'new-sensu': Object.freeze({ file: 'sfx/new-sensu.mp3', until: 'decide' }),
});
/** いま鳴らせる音の名前。届いていない音は、代わりの音にする。 @param {string} [id] */
export const sfxNameOf = (id) => (id && !SFX_FILES[id] ? SFX_WAITING[id]?.until ?? id : id);

/** 開幕の太鼓(taiko-roll)で、連打のあとの大きな一打が鳴る位置(ミリ秒)。VS画面の「VS」は、この瞬間に落とす。 */
export const TAIKO_ROLL_HIT_AT = 1400;

/**
 * 音の始まりの位置(秒)。MP3の頭の無音を取り除かないブラウザでも遅れて聞こえないよう、鳴り始めを探す(S:3)。
 * @param {ArrayLike<number>} data
 * @param {number} sampleRate
 */
export function soundStart(data, sampleRate) {
  const limit = Math.min(data.length, Math.floor(sampleRate * 0.1));
  for (let i = 0; i < limit; i += 1) if (Math.abs(data[i]) > 0.02) return Math.max(0, i / sampleRate - 0.001);
  return 0;
}
