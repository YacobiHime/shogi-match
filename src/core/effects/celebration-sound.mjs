// お祝いの音(docs/design/sound-design.mdの2章・docs/design/pro-year-design.mdの40章)。
// 師匠の1年の昇級の場面で鳴る「きらり」(novel-sound.mjsのSFX.chime。三角波の高い音を3つ、少しずつずらして重ねる)と
// 同じ作りで、出来事の重さ(G:3-1)ごとに4段の音を作る。音のファイルは使わず、ブラウザの中で作る(読み込みを待たない)。
// 鳴らすのは src/audio/sfx-audio.ts の createSfxAudio。効果音のオン/オフに従う。

import { SFX } from '../story/novel-sound.mjs';

/**
 * @typedef {{ type: OscillatorType, freq: number, to?: number, at: number, ms: number, gain: number }} Tone
 * @typedef {{ sample?: string, tones: Tone[], noise?: { at: number, ms: number, gain: number, filter: number }[] }} SoundPlan
 */

/** きらり(師匠の1年の昇級の場面の音)。この音をもとに作る。 */
const CHIME = SFX.chime.tones;

/**
 * 高い音のきらめきを、atだけずらして重ねる。
 * @param {number} at
 * @param {number} [scale] 大きさの倍率
 * @returns {Tone[]}
 */
function sparkle(at, scale = 1) {
  return CHIME.map((tone) => ({ ...tone, at: tone.at + at, gain: Math.round(tone.gain * scale * 1000) / 1000 }));
}

/**
 * 下から上へ駆け上がる和音(ド・ミ・ソ・ド)。stepずつずらし、最後の音を長く残す。
 * @param {number[]} freqs
 * @param {{ at?: number, step?: number, ms?: number, lastMs?: number, gain?: number }} [options]
 * @returns {Tone[]}
 */
function arpeggio(freqs, { at = 0, step = 80, ms = 220, lastMs = 520, gain = 0.085 } = {}) {
  return freqs.map((freq, index) => ({
    type: /** @type {OscillatorType} */ ('triangle'),
    freq,
    at: at + index * step,
    ms: index === freqs.length - 1 ? lastMs : ms,
    gain,
  }));
}

/**
 * 重さの段(G:3-1の段階4〜6と、その上)。
 * - notice: お知らせ(防衛戦の相手が決まった、など)。祝うほどではない短い2音。
 * - win: 1局の勝ち(段階4)。きらりそのもの。
 * - good: 節目(挑戦者・昇段・昇級・棋戦優勝・目標達成。段階5)。低い音を足したきらり。
 * - title: タイトルの獲得・防衛(段階6)。駆け上がる和音のあとにきらり。
 * - legend: 永世称号・全冠制覇(段階6の上)。駆け上がる和音・長く響く和音・きらり2回。
 * 立ち上がりは速く、余韻は短く、主な部分は1.5秒以内に鳴り終える(G:3-2・G:3-3)。
 * @type {Readonly<Record<'notice' | 'win' | 'good' | 'title' | 'legend', SoundPlan>>}
 */
export const CELEBRATION_SOUNDS = Object.freeze({
  notice: Object.freeze({
    tones: [
      { type: 'sine', freq: 880, at: 0, ms: 140, gain: 0.09 },
      { type: 'sine', freq: 1175, at: 110, ms: 220, gain: 0.08 },
    ],
  }),
  win: Object.freeze({ tones: sparkle(0) }),
  good: Object.freeze({
    tones: [
      { type: 'triangle', freq: 660, at: 0, ms: 320, gain: 0.09 },
      { type: 'triangle', freq: 990, at: 40, ms: 320, gain: 0.07 },
      ...sparkle(70),
    ],
  }),
  title: Object.freeze({
    tones: [
      ...arpeggio([1046.5, 1318.5, 1568, 2093], { step: 85, lastMs: 620 }),
      { type: 'triangle', freq: 523.25, at: 255, ms: 700, gain: 0.07 },
      ...sparkle(340, 1.1),
    ],
  }),
  legend: Object.freeze({
    tones: [
      ...arpeggio([784, 1046.5, 1318.5, 1568, 2093], { step: 75, ms: 200, lastMs: 520 }),
      // 長く響く和音(ド・ミ・ソ)。
      { type: 'triangle', freq: 523.25, at: 300, ms: 1000, gain: 0.07 },
      { type: 'triangle', freq: 659.25, at: 300, ms: 1000, gain: 0.06 },
      { type: 'triangle', freq: 783.99, at: 300, ms: 1000, gain: 0.06 },
      ...sparkle(360, 1.1),
      ...sparkle(720, 0.9),
    ],
  }),
});

/** 1つの音の大きさの上限。同時に重なっても駒音より出しゃばらないように(G:3-3)。 */
export const CELEBRATION_GAIN_MAX = 0.12;
/** いちばん長い音の鳴り終わり(ミリ秒)。止め・揺れ・光りの合計は1.5秒以内(G:3-2)。 */
export const CELEBRATION_MAX_MS = 1500;

/**
 * 音の段を選ぶ(知らない名前はnull)。
 * @param {string} tier
 * @returns {SoundPlan | null}
 */
export function celebrationPlan(tier) {
  return CELEBRATION_SOUNDS[/** @type {keyof typeof CELEBRATION_SOUNDS} */ (tier)] ?? null;
}

/**
 * 棋士の1年の結果の札(pro-year-results.mjsのresultPages)の音の段。
 * 負け・失冠・届かずは鳴らさない(D:7-1 負けを強調しない)。
 * @param {{ kind?: string, tone?: string, stamp?: string } | null | undefined} page
 * @returns {'notice' | 'win' | 'good' | 'title' | 'legend' | null}
 */
export function resultPageTier(page) {
  if (!page?.stamp || page.stamp === 'loss') return null;
  if (page.kind === 'eternal' || page.kind === 'crowns') return 'legend';
  if (page.kind === 'title' && page.tone === 'gold') return 'title';
  if (page.kind === 'challenger') return 'notice';
  if (page.stamp === 'win') return 'win';
  return 'good';
}

/**
 * 大会の対局の終局の判子(match-presence.mjsのfinishStamp)の音の段。
 * 紙吹雪の出る節目(タイトル・優勝)はtitle、大きな判子はgood、ほかの勝ちはwin。
 * @param {{ size?: string, confetti?: boolean } | null | undefined} stamp
 * @returns {'win' | 'good' | 'title' | null}
 */
export function finishStampTier(stamp) {
  if (!stamp) return null;
  if (stamp.confetti) return 'title';
  if (stamp.size === 'big') return 'good';
  return 'win';
}
