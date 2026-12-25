// ファイルで鳴らす効果音(core/effects/sfx-files.mjs)の置き場(docs/design/sound-design.mdの9章)。
// 対局画面が開いたときに1回だけ読み、音の形(AudioBuffer)にして、どの画面の音の出口からも使う。
// 読み終わる前・読めなかったときは偽を返し、呼んだ側がこれまでの音(数字で作る音)を鳴らす。

import { SFX_FILES, sfxNameOf, soundStart } from "../core/effects/sfx-files.mjs";

type Sample = { buffer: AudioBuffer; start: number };
const samples = new Map<string, Sample>();
const loading = new Set<string>();

/** 音を読んでおく(何度呼んでも1回だけ。失敗した音は、次に呼んだときに読み直す)。人が画面を押す前でも読める。 */
export function preloadSfxSamples(assetBaseUrl: string) {
  if (typeof fetch === "undefined" || typeof OfflineAudioContext === "undefined") return;
  let decoder: OfflineAudioContext;
  try {
    decoder = new OfflineAudioContext(1, 1, 44100);
  } catch {
    return;
  }
  const base = assetBaseUrl.replace(/\/$/, "");
  for (const [id, { file }] of Object.entries(SFX_FILES)) {
    if (samples.has(id) || loading.has(id)) continue;
    loading.add(id);
    void fetch(`${base}/audio/${file}`)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
      .then((data) => decoder.decodeAudioData(data))
      .then((buffer) => { samples.set(id, { buffer, start: soundStart(buffer.getChannelData(0), buffer.sampleRate) }); })
      .catch(() => undefined)
      .finally(() => loading.delete(id));
  }
}

/** 音を鳴らす。鳴らせたら、途中で止めるための関数を返す。まだ読めていなければnull。 */
export function playSfxSample(ctx: AudioContext, name: string | undefined, delayMs = 0): (() => void) | null {
  const id = sfxNameOf(name);
  const sample = id ? samples.get(id) : undefined;
  if (!id || !sample) return null;
  try {
    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    const gain = ctx.createGain();
    gain.gain.value = SFX_FILES[id].gain;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime + delayMs / 1000, sample.start);
    // ぷつっと切れないよう、短く小さくしてから止める。
    return () => {
      try {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        source.stop(ctx.currentTime + 0.12);
      } catch {
        // もう鳴り終わっている。
      }
    };
  } catch {
    return null;
  }
}
