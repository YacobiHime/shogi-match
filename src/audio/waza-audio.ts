// 技の演出の音(docs/design/move-waza-design.mdの4-4)。段階ごとの上がる音を、その場で作って鳴らす。
// 技の音は選ばれた音のファイル(core/effects/move-waza.mjsのwazaSample。sfx-samples.ts)で鳴らし、まだ読めていなければwazaChimeの高さで作る。
// 効果音のオン/オフ(対局画面のメニューの「効果音」。core/effects/move-sound.tsのSOUND_ENABLED_KEY)がOFFなら鳴らさない。

import { loadSoundEnabled } from "../core/effects/move-sound";
import { playSfxSample } from "./sfx-samples";

export type WazaNote = { freq: number; at: number; ms: number; gain: number; wave: "sine" | "triangle" };
export type WazaAudio = { play: (plan: WazaNote[], delayMs?: number, sample?: string) => void; close: () => void; unlock: () => void };

function soundOn() {
  try {
    return loadSoundEnabled(typeof localStorage === "undefined" ? null : localStorage);
  } catch {
    return true;
  }
}

/** AudioContextは最初に鳴らすときに作る(人が画面を押したあとでないと音は出ない)。鳴らせない環境では何もしない。 */
export function createWazaAudio(): WazaAudio {
  let context: AudioContext | null = null;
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
  return {
    /** 人が画面を押した瞬間に音の出口を開く(手を触らずに進む観戦で、あとから鳴らせるように。47章)。 */
    unlock() {
      ready();
    },
    play(plan, delayMs = 0, sample = undefined) {
      const ctx = ready();
      if (!ctx) return;
      if (playSfxSample(ctx, sample, delayMs)) return;
      try {
        for (const note of plan) {
          // 立ち上がりを速く、余韻を短く(G:3-3)。
          const start = ctx.currentTime + (delayMs + note.at) / 1000;
          const end = start + note.ms / 1000;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(note.gain, start + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, end);
          gain.connect(ctx.destination);
          const osc = ctx.createOscillator();
          osc.type = note.wave;
          osc.frequency.setValueAtTime(note.freq, start);
          osc.connect(gain);
          osc.start(start);
          osc.stop(end + 0.02);
        }
      } catch {
        // 鳴らせなくても演出は続ける(音だけで意味を伝えない)。
      }
    },
    close() {
      void context?.close().catch(() => undefined);
      context = null;
    },
  };
}
