// 効果音を、その場で作って鳴らす部品(docs/design/sound-design.md)。計画にsampleがあれば、選ばれた音のファイルを鳴らす(sfx-samples.ts)。
// 音の形(どの高さを、いつ、どれだけ)は core/ の数字の表(celebration-sound.mjs・ui-sound.mjsなど)で決め、ここは鳴らすだけ。
// 鳴らし方はノベルの場面の効果音(novel-audio.tsのsfx)と同じ。効果音のオン/オフ(core/effects/move-sound.tsのSOUND_ENABLED_KEY)がOFFなら鳴らさない。

import { loadSoundEnabled } from "../core/effects/move-sound";
import { playSfxSample } from "./sfx-samples";

export type SfxTone = { type: OscillatorType; freq: number; to?: number; at: number; ms: number; gain: number };
export type SfxNoise = { at: number; ms: number; gain: number; filter: number };
/** sample: 音のファイルの名前(core/effects/sfx-files.mjs)。まだ読めていなければ、tones・noiseの音で鳴らす。 */
export type SfxPlan = { sample?: string; tones?: readonly SfxTone[]; noise?: readonly SfxNoise[] };
export type SfxAudio = {
  play: (plan: SfxPlan | null | undefined, delayMs?: number) => void;
  /** 音のファイルだけを鳴らし、途中で止める関数を返す。まだ読めていない・効果音がOFFならnull(呼んだ側が別の音を鳴らす)。 */
  sample: (id: string) => (() => void) | null;
  unlock: () => void;
  close: () => void;
};

function soundOn() {
  try {
    return loadSoundEnabled(typeof localStorage === "undefined" ? null : localStorage);
  } catch {
    return true;
  }
}

/** AudioContextは最初に鳴らすときに作る(人が画面を押したあとでないと音は出ない)。鳴らせない環境では何もしない。 */
export function createSfxAudio(): SfxAudio {
  let context: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  const ready = () => {
    if (!soundOn()) return null;
    try {
      if (!context) {
        const Ctor = typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
        if (!Ctor) return null;
        context = new Ctor();
      }
      if (context.state === "suspended") void context.resume().catch(() => undefined);
      return context;
    } catch {
      return null;
    }
  };
  const noiseBuffer = (ctx: AudioContext) => {
    if (noise && noise.sampleRate === ctx.sampleRate) return noise;
    const length = Math.floor(ctx.sampleRate * 0.5);
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return noise;
  };
  /** 鳴り始めをずらした包み(立ち上がり4ms・指数で消える。G:3-3 アタック強め・残響ほどほど)。 */
  const envelopeAt = (ctx: AudioContext, gain: number, atMs: number, ms: number) => {
    const node = ctx.createGain();
    const start = ctx.currentTime + atMs / 1000;
    const end = start + ms / 1000;
    node.gain.setValueAtTime(0.0001, ctx.currentTime);
    node.gain.setValueAtTime(0.0001, start);
    node.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.004);
    node.gain.exponentialRampToValueAtTime(0.0001, end);
    node.connect(ctx.destination);
    return { node, start, end };
  };
  return {
    /** 人が画面を押した瞬間に音の出口を開く(あとから自動で鳴らす音のため)。 */
    unlock() {
      ready();
    },
    sample(id) {
      const ctx = ready();
      return ctx ? playSfxSample(ctx, id) : null;
    },
    play(plan, delayMs = 0) {
      if (!plan) return;
      const ctx = ready();
      if (!ctx) return;
      try {
        if (playSfxSample(ctx, plan.sample, delayMs)) return;
        for (const tone of plan.tones ?? []) {
          const { node, start, end } = envelopeAt(ctx, tone.gain, delayMs + tone.at, tone.ms);
          const osc = ctx.createOscillator();
          osc.type = tone.type;
          osc.frequency.setValueAtTime(tone.freq, start);
          if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, end);
          osc.connect(node);
          osc.start(start);
          osc.stop(end + 0.02);
        }
        for (const burst of plan.noise ?? []) {
          const { node, start, end } = envelopeAt(ctx, burst.gain, delayMs + burst.at, burst.ms);
          const source = ctx.createBufferSource();
          source.buffer = noiseBuffer(ctx);
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(burst.filter, start);
          source.connect(filter);
          filter.connect(node);
          source.start(start);
          source.stop(end + 0.02);
        }
      } catch {
        // 鳴らせなくても遊ぶのは止めない。
      }
    },
    /** 閉じる。鳴っている途中の音を切らないよう、少し待ってから閉じる。 */
    close() {
      const ctx = context;
      context = null;
      if (ctx) setTimeout(() => void ctx.close().catch(() => undefined), 1600);
    },
  };
}
