// 操作と育成の音(docs/design/sound-design.mdの3章)。
// お祝いの音(celebration-sound.mjs)と同じ三角波・正弦波の家族で、押した・選んだ・決めた・閉じた・伸びた・休んだを鳴らし分ける。
// 操作の音はお祝いの音より短く小さく(G:3-1 出来事の重さ)、どれも0.6秒以内に鳴り終える(G:3-2)。
// 鳴らすのは src/audio/sfx-audio.ts の createSfxAudio。効果音のオン/オフに従う。

/**
 * @typedef {import('./celebration-sound.mjs').Tone} Tone
 * @typedef {import('./celebration-sound.mjs').SoundPlan} SoundPlan
 */

/** 能力が伸びたときの音階(ド・レ・ミ・ソ・ラ・ド。五音音階なので、どこで止めても濁らない)。 */
const GROW_SCALE = [784, 880, 987.77, 1174.66, 1318.51, 1567.98];

/**
 * 伸びた分だけ駆け上がる音(1〜6音)。
 * @param {number} count
 * @returns {Tone[]}
 */
function climb(count) {
  return GROW_SCALE.slice(0, count).map((freq, index) => ({
    type: /** @type {OscillatorType} */ ('triangle'),
    freq,
    at: index * 55,
    ms: index === count - 1 ? 260 : 120,
    gain: 0.07,
  }));
}

/**
 * 操作の音の段。
 * - select: 札・稽古・カードを選んだ(いちばん小さなこつん)。
 * - unselect: 選んだ札を外した(selectより低い)。
 * - open: シートを開いた(上がる2音)。
 * - close: シートを閉じた・戻った(下がる2音、openより小さい)。
 * - decide: 決めた・週を過ごす(木琴の上がる2音。sampleのファイル。読めるまでは上がる3音)。
 * - readOut: 読み切りの構え(扇子。届くまではdecideの音)。
 * - rest: 休んで体力が戻った(柔らかく下りる和音)。
 * - miss: 稽古に身が入らなかった(木琴の少し下がる2音。sampleのファイル。読めるまでは低く短い1音。負けを強調しない。D:7-1)。
 * - grow1〜grow3: 能力が伸びた(伸びた量で音の数が増える)。
 * @type {Readonly<Record<string, SoundPlan>>}
 */
export const UI_SOUNDS = Object.freeze({
  select: Object.freeze({ tones: [{ type: 'triangle', freq: 1318.51, at: 0, ms: 60, gain: 0.05 }] }),
  unselect: Object.freeze({ tones: [{ type: 'triangle', freq: 880, at: 0, ms: 60, gain: 0.045 }] }),
  open: Object.freeze({
    tones: [
      { type: 'sine', freq: 987.77, at: 0, ms: 70, gain: 0.05 },
      { type: 'sine', freq: 1318.51, at: 50, ms: 110, gain: 0.05 },
    ],
  }),
  close: Object.freeze({
    tones: [
      { type: 'sine', freq: 1174.66, at: 0, ms: 60, gain: 0.04 },
      { type: 'sine', freq: 880, at: 45, ms: 100, gain: 0.04 },
    ],
  }),
  decide: Object.freeze({
    sample: 'decide',
    tones: [
      { type: 'triangle', freq: 1046.5, at: 0, ms: 80, gain: 0.06 },
      { type: 'triangle', freq: 1318.51, at: 55, ms: 80, gain: 0.06 },
      { type: 'triangle', freq: 1567.98, at: 110, ms: 200, gain: 0.065 },
    ],
  }),
  // 読み切りの構え(docs/design/read-out-design.md)。扇子の音が届くまでは、決める音(sfx-files.mjsのSFX_WAITING)。
  readOut: Object.freeze({
    sample: 'new-sensu',
    tones: [
      { type: 'triangle', freq: 1046.5, at: 0, ms: 80, gain: 0.06 },
      { type: 'triangle', freq: 1567.98, at: 55, ms: 160, gain: 0.065 },
    ],
  }),
  rest: Object.freeze({
    tones: [
      { type: 'sine', freq: 783.99, at: 0, ms: 380, gain: 0.06 },
      { type: 'sine', freq: 659.25, at: 120, ms: 380, gain: 0.055 },
      { type: 'sine', freq: 523.25, at: 240, ms: 340, gain: 0.05 },
    ],
  }),
  miss: Object.freeze({ sample: 'miss', tones: [{ type: 'sine', freq: 330, to: 262, at: 0, ms: 220, gain: 0.05 }] }),
  grow1: Object.freeze({ tones: climb(2) }),
  grow2: Object.freeze({ tones: climb(4) }),
  grow3: Object.freeze({ tones: climb(6) }),
});

/** 1つの音の大きさの上限(お祝いの音より小さく。G:3-3)。 */
export const UI_GAIN_MAX = 0.07;
/** いちばん長い音の鳴り終わり(ミリ秒)。 */
export const UI_MAX_MS = 600;

/**
 * 音の段を選ぶ(知らない名前はnull)。
 * @param {string} name
 * @returns {SoundPlan | null}
 */
export function uiSoundPlan(name) {
  return UI_SOUNDS[name] ?? null;
}

/**
 * 伸びた能力の合計から、伸びの音の段を選ぶ(0以下はnull)。
 * 1回の稽古で伸びるのはおよそ5〜30なので、10未満・20未満・それ以上で分ける。
 * @param {Record<string, number> | null | undefined} gains
 * @returns {'grow1' | 'grow2' | 'grow3' | null}
 */
export function growTier(gains) {
  const total = Object.values(gains ?? {}).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
  if (total <= 0) return null;
  if (total < 10) return 'grow1';
  if (total < 20) return 'grow2';
  return 'grow3';
}

/**
 * 師匠の1年の行動の結果(disciple-run.mjsのchooseAction・playEvent)の音。
 * 重い知らせ(スキル・壁を越えた)はお祝いの音の段を返す(kind: 'celebration')。負けだけの日は鳴らさない(D:7-1)。
 * @param {{ kind?: string, failed?: boolean, gains?: Record<string, number>, newSkills?: string[], newCards?: string[], newCharms?: string[], overcome?: boolean, wins?: number, losses?: number } | null | undefined} result
 * @returns {{ kind: 'ui' | 'celebration', name: string } | null}
 */
export function discipleResultSound(result) {
  if (!result || result.kind === 'none') return null;
  if (result.overcome || result.newSkills?.length) return { kind: 'celebration', name: 'good' };
  if (result.newCards?.length || result.newCharms?.length) return { kind: 'celebration', name: 'notice' };
  if (result.kind === 'exam' || result.kind === 'reikai') {
    if (!result.wins) return null;
    return result.losses ? { kind: 'ui', name: 'grow1' } : { kind: 'celebration', name: 'win' };
  }
  if (result.kind === 'rest') return { kind: 'ui', name: 'rest' };
  if (result.failed) return { kind: 'ui', name: 'miss' };
  const tier = growTier(result.gains);
  return tier ? { kind: 'ui', name: tier } : { kind: 'ui', name: 'decide' };
}
