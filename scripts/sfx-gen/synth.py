#!/usr/bin/env python3
"""楽器の鳴り方を計算して効果音を作る（docs/design/sound-design.md の7・8章）。

弦・木の板・金属の器・太鼓は、いくつかの決まった高さの揺れが、それぞれの速さで消えていく音として書ける。
その揺れを1つずつ足し、当たった瞬間の雑音と小さな部屋の響きを加える。GPUも学習済みのモデルも使わない。
駒音に重ねる音だけは、ゲームで鳴っている録音（public/audio/komaoto_*.mp3）を下に敷いて、ゲームと同じ重なり方で聞く。
    python synth.py --out <置き場所>     # 全部をWAV（44.1kHz・モノラル・16bit）で書き出す。要るのはnumpyと、駒音の録音を読むffmpeg
同じ版なら、いつ流しても同じ音になる（乱数の種は音の名前から決める）。
"""

from __future__ import annotations

import argparse
import subprocess
import wave
import zlib
from pathlib import Path

import numpy as np

SR = 44100


def _t(seconds: float) -> np.ndarray:
    return np.arange(int(SR * seconds)) / SR


def modes(freqs, amps, decays, seconds, rng, attack=0.0008, glide=0.0):
    """決まった高さの揺れの足し合わせ。decaysは音が1/1000になるまでの秒数。"""
    t = _t(seconds)
    out = np.zeros_like(t)
    bend = 1 + glide * np.exp(-t / 0.03)
    for f, a, d in zip(freqs, amps, decays):
        if f >= SR * 0.45:
            continue
        phase = 2 * np.pi * np.cumsum(f * bend) / SR if glide else 2 * np.pi * f * t
        out += a * np.sin(phase + rng.uniform(0, 0.6)) * np.exp(-6.91 * t / d)
    return out * np.minimum(1, t / attack)


def band_noise(seconds, low, high, decay, rng):
    """lowからhighまでの高さだけの雑音（当たった瞬間・こする音）。"""
    t = _t(seconds)
    spec = np.fft.rfft(rng.standard_normal(len(t)))
    f = np.fft.rfftfreq(len(t), 1 / SR)
    spec *= 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4)
    n = np.fft.irfft(spec, len(t))
    return n / (np.abs(n).max() + 1e-9) * np.exp(-6.91 * t / decay)


# ── 楽器 ──────────────────────────────────────────────

def koto(f, rng, seconds=1.2, bright=1.0):
    """琴。弦の倍音（高い倍音ほど早く消え、少しだけ高めにずれる）と、爪の当たり。"""
    n = np.arange(1, 26)
    freqs = f * n * np.sqrt(1 + 0.00018 * n**2)
    amps = np.abs(np.sin(np.pi * n * 0.13)) / n**(1.15 / bright)
    decays = seconds * 1.1 / (1 + 0.16 * n + 0.012 * n**2)
    body = modes(freqs, amps, decays, seconds, rng, attack=0.0012, glide=0.006)
    # 2本の弦のようにわずかにずらして、うなりで厚みを出す
    body += 0.4 * modes(freqs * 1.0011, amps, decays * 0.8, seconds, rng, attack=0.0012)
    nail = band_noise(seconds, 1800, 6500, 0.022, rng) * 0.22
    return body / np.abs(body).max() + nail


def mokkin(f, rng, seconds=0.7):
    """木琴。木の板の3つの揺れ（1・4・約9.5倍）と、ばちの当たり。"""
    s = (880 / f) ** 0.45
    x = modes([f, f * 3.98, f * 9.4], [1, 0.32, 0.10], [0.55 * s, 0.14 * s, 0.05], seconds, rng, attack=0.0015)
    return x + band_noise(seconds, 500, 2600, 0.018, rng) * 0.14


def rin(f, rng, seconds=2.0, soft=1.0):
    """りん（お寺の鈴）。金属の器の、整数倍にならない高さ。わずかにずれた対がゆっくりうなる。"""
    ratio = np.array([1, 2.71, 5.03, 7.92, 11.2])
    amps = np.array([1, 0.42, 0.20, 0.09, 0.04]) * np.array([1, soft, soft, soft, soft])
    dec = seconds * np.array([1.25, 0.75, 0.42, 0.24, 0.13])
    x = modes(f * ratio, amps, dec, seconds, rng, attack=0.002)
    x += 0.55 * modes(f * ratio * 1.0022, amps, dec * 0.9, seconds, rng, attack=0.002)
    return x + band_noise(seconds, 2500, 9000, 0.010, rng) * 0.06


def furin(f, rng, seconds=0.9):
    """風鈴。薄いガラスの、高く細い音。"""
    ratio = np.array([1, 2.32, 4.25, 6.63])
    return modes(f * ratio, [1, 0.35, 0.16, 0.06], seconds * np.array([0.9, 0.5, 0.25, 0.12]), seconds, rng, attack=0.001)


def hyoshigi(rng, f=2150, seconds=0.35):
    """拍子木。硬い木の角棒どうし。"""
    x = modes([f, f * 1.52, f * 2.47, f * 3.6], [1, 0.62, 0.4, 0.2], [0.13, 0.09, 0.05, 0.03], seconds, rng, attack=0.0003)
    return x + band_noise(seconds, 1500, 9000, 0.008, rng) * 0.5


def koma(rng, seconds=0.25, f=1050, board=0.6):
    """駒が木の盤に当たる音。駒の高い音と、盤の低い音。"""
    # 本物の駒音の録音（public/audio/komaoto_*.mp3）は3〜6kHzが強いので、上の揺れと当たりを厚くする
    x = modes([f, f * 1.83, f * 2.9, f * 4.3, f * 5.1], [0.6, 0.55, 0.6, 0.55, 0.4], [0.05, 0.045, 0.04, 0.035, 0.03], seconds, rng, attack=0.0002)
    x += board * modes([210, 340, 520], [1, 0.7, 0.4], [0.11, 0.08, 0.05], seconds, rng, attack=0.0006)
    return x + band_noise(seconds, 2000, 10000, 0.02, rng) * 0.6


def taiko(rng, f=78, seconds=1.0, hard=1.0):
    """太鼓。張った皮の揺れ。打った瞬間だけ少し高い。"""
    f = f * 1.45
    ratio = np.array([1, 1.59, 2.14, 2.30, 2.65, 2.92, 3.5])
    x = modes(f * ratio, [1, 0.6, 0.38, 0.3, 0.22, 0.16, 0.1], seconds * np.array([0.9, 0.5, 0.35, 0.32, 0.26, 0.22, 0.18]), seconds, rng, attack=0.0015, glide=0.18)
    # 小さなスピーカーは100Hzあたりが鳴らない。軽くひずませて倍音を足すと、低い太鼓に聞こえる
    x = np.tanh(2.6 * x) + 0.8 * modes([f * 4.1, f * 5.3], [1, 0.7], [0.12, 0.08], seconds, rng, attack=0.001)
    return x + hard * band_noise(seconds, 350, 3200, 0.045, rng) * 0.6


def kane(rng, f=196, seconds=2.4):
    """低い鐘。多くの揺れがゆっくり開く。"""
    ratio = np.array([1, 1.51, 2.02, 2.66, 3.31, 4.12, 5.4, 6.8])
    return modes(f * ratio, [1, 0.7, 0.75, 0.5, 0.35, 0.25, 0.15, 0.1], seconds * np.array([1.1, 0.9, 0.8, 0.6, 0.45, 0.35, 0.22, 0.15]), seconds, rng, attack=0.012)


def kirari(f, rng, seconds=0.3, to=None):
    """いまのゲームの「きらり」と同じ、三角波の澄んだ音（倍音は奇数だけで、高いほど急に小さい）。toで高さを滑らせる。"""
    t = _t(seconds)
    line = f * (to / f) ** np.minimum(1, t / (seconds * 0.6)) if to else np.full_like(t, f)
    phase = 2 * np.pi * np.cumsum(line) / SR
    x = sum((-1) ** i * np.sin((2 * i + 1) * phase) / (2 * i + 1) ** 2 * (line * (2 * i + 1) < SR * 0.45) for i in range(4))
    return x * np.minimum(1, t / 0.004) * np.exp(-6.91 * t / (seconds * 1.1))


def komaoto(kind):
    """ゲームで鳴っている駒音の録音。頭の無音を切り、いちばん大きい所を1にそろえる。"""
    path = Path(__file__).resolve().parents[2] / "public" / "audio" / f"komaoto_{kind}.mp3"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "<f4").astype(float)
    x = x / np.abs(x).max()
    return x[max(0, np.nonzero(np.abs(x) > 0.05)[0][0] - int(SR * 0.002)):]


def ki(rng, f=1500, seconds=0.45):
    """誇張した拍子木。本物の打音に、少しずれた2本目の木と、胴の低い鳴りを重ねる。"""
    x = hyoshigi(rng, f, seconds) + 0.7 * hyoshigi(rng, f * 1.07, seconds)
    return x + 0.8 * modes([f * 0.36, f * 0.55], [1, 0.7], [0.16, 0.11], seconds, rng, attack=0.0006)


# ── 組み立て ──────────────────────────────────────────

def mix(length, *parts):
    """(始まりの秒, 大きさ, 音)を1本に重ねる。"""
    out = np.zeros(int(SR * length))
    for at, gain, x in parts:
        i = int(SR * at)
        n = min(len(x), len(out) - i)
        if n > 0:
            out[i:i + n] += gain * x[:n]
    return out


def finish(x, rng, room=0.16, size=0.35):
    """小さな和室の響きを足し、前後を整えて、いちばん大きい所をそろえる。"""
    t = _t(size)
    ir = rng.standard_normal(len(t)) * np.exp(-6.91 * t / size)
    spec = np.fft.rfft(ir)
    f = np.fft.rfftfreq(len(ir), 1 / SR)
    ir = np.fft.irfft(spec / (1 + (f / 3800) ** 2) / (1 + (180 / np.maximum(f, 1)) ** 2), len(ir))
    ir[: int(SR * 0.006)] = 0
    ir /= np.sqrt((ir**2).sum())
    n = len(x) + len(ir)
    wet = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
    y = np.concatenate([x, np.zeros(len(ir))]) + room * wet
    y -= y.mean()
    # 聞こえなくなった所で切り、最後をなめらかに閉じる
    loud = np.nonzero(np.abs(y) > np.abs(y).max() * 0.004)[0]
    y = y[: min(len(y), loud[-1] + int(SR * 0.02))]
    fade = min(len(y), int(SR * 0.04))
    y[-fade:] *= np.linspace(1, 0, fade) ** 2
    return y / np.abs(y).max() * 0.89


# 音階は、どこで止めても濁らない五音（レ・ミ・ソ・ラ・シ）でそろえる。
D4, E4, G4, A4, B4 = 293.66, 329.63, 392.00, 440.00, 493.88
D5, E5, G5, A5, B5 = 587.33, 659.26, 783.99, 880.00, 987.77
D6, E6, G6, A6, B6, D7 = 1174.66, 1318.51, 1567.98, 1760.00, 1975.53, 2349.32


def run(inst, freqs, step, r, at=0.0, gain=1.0, last=1.0, **kw):
    return [(at + i * step, gain * (last if i == len(freqs) - 1 else 0.8), inst(f, r, **kw)) for i, f in enumerate(freqs)]


# id → (A案: 琴と木, B案: 鈴とガラス)
SOUNDS = {
    "cele-notice": (lambda r: mix(1.0, *run(koto, [A4, D5], 0.11, r, seconds=0.8)),
                    lambda r: mix(1.0, *run(furin, [A5, D6], 0.11, r, seconds=0.8))),
    "cele-win": (lambda r: mix(1.4, *run(koto, [D5, G5, B5], 0.085, r, seconds=1.1), (0.17, 0.22, furin(B6, r))),
                 lambda r: mix(1.5, *run(rin, [D6, G6, B6], 0.085, r, seconds=1.0))),
    "cele-good": (lambda r: mix(1.8, (0, 0.5, taiko(r, 92, 0.6, 0.5)), *run(koto, [G4, D5, G5, B5], 0.08, r, seconds=1.4), (0.26, 0.25, rin(D6, r, 1.3))),
                  lambda r: mix(1.8, (0, 0.6, rin(G4, r, 1.6)), *run(rin, [D6, G6, B6], 0.08, r, at=0.08, gain=0.7, seconds=1.2))),
    "cele-title": (lambda r: mix(2.4, (0, 0.8, taiko(r, 80, 0.9)), *run(koto, [D4, G4, B4, D5, G5, B5], 0.075, r, seconds=1.8),
                                 (0.46, 0.5, koto(D5, r, 1.8)), (0.46, 0.45, rin(G5, r, 1.8)), (0.52, 0.2, furin(D7, r))),
                   lambda r: mix(2.4, (0, 0.55, kane(r, 196, 2.2)), *run(rin, [G5, B5, D6, G6], 0.09, r, gain=0.7, seconds=1.6), (0.42, 0.35, rin(B6, r, 1.5)))),
    "cele-legend": (lambda r: mix(3.0, (0, 1.0, taiko(r, 70, 1.1)), (0, 0.4, kane(r, 147, 2.6)), *run(koto, [D4, E4, G4, B4, D5, E5, G5, B5], 0.065, r, seconds=2.2),
                                  (0.56, 0.9, taiko(r, 70, 1.1)), (0.56, 0.6, koto(G4, r, 2.2)), (0.56, 0.6, koto(D5, r, 2.2)), (0.56, 0.5, rin(G5, r, 2.2)), (0.72, 0.2, furin(D7, r)), (0.84, 0.14, furin(D7 * 1.122, r))),
                    lambda r: mix(3.0, (0, 0.8, kane(r, 147, 2.8)), *run(rin, [D5, G5, B5, D6, G6], 0.09, r, gain=0.65, seconds=2.0), (0.5, 0.6, kane(r, 196, 2.4)), (0.5, 0.4, rin(B6, r, 1.8)), (0.68, 0.2, furin(D7, r)))),
    "ui-select": (lambda r: koma(r, 0.2, 1250, 0.35), lambda r: mokkin(D6, r, 0.3)),
    "ui-unselect": (lambda r: koma(r, 0.2, 860, 0.5), lambda r: mokkin(A5, r, 0.3)),
    "ui-decide": (lambda r: mix(0.5, (0, 0.6, hyoshigi(r, 1750)), (0.095, 1, hyoshigi(r, 1900))),
                  lambda r: mix(0.7, *run(mokkin, [G5, D6], 0.07, r))),
    "ui-miss": (lambda r: mix(0.4, (0, 1, koma(r, 0.3, 430, 1.4))), lambda r: mix(0.6, *run(mokkin, [E4, D4], 0.1, r, last=0.8))),
    "ui-grow1": (lambda r: mix(0.8, *run(mokkin, [D5, G5], 0.075, r)), lambda r: mix(0.9, *run(koto, [D5, G5], 0.075, r, seconds=0.7))),
    "ui-grow2": (lambda r: mix(1.0, *run(mokkin, [D5, G5, A5, D6], 0.065, r)), lambda r: mix(1.1, *run(koto, [D5, G5, A5, D6], 0.065, r, seconds=0.8))),
    "ui-grow3": (lambda r: mix(1.2, *run(mokkin, [D5, G5, A5, D6, G6], 0.06, r), (0.30, 0.3, furin(D7, r, 0.8))),
                 lambda r: mix(1.4, *run(koto, [D5, G5, A5, D6, G6], 0.06, r, seconds=0.9), (0.30, 0.25, furin(D7, r, 0.8)))),
    "waza-opp": (lambda r: mix(0.7, *run(koto, [D4, E4 * 0.9438], 0.09, r, seconds=0.6)), lambda r: mix(0.6, (0, 1, taiko(r, 110, 0.35, 0.6)), (0.09, 0.7, taiko(r, 98, 0.4, 0.4)))),
    "waza-normal": (lambda r: mix(0.9, *run(koto, [G5, D6], 0.07, r, seconds=0.8, bright=1.15)), lambda r: mix(0.9, (0, 0.7, hyoshigi(r)), (0.05, 0.6, rin(D6, r, 0.8)))),
    "waza-rare": (lambda r: mix(1.1, *run(koto, [D5, G5, D6], 0.07, r, seconds=1.0, bright=1.15), (0.16, 0.22, furin(B6, r))),
                  lambda r: mix(1.1, (0, 0.7, hyoshigi(r)), *run(rin, [G5, D6], 0.07, r, at=0.05, gain=0.6, seconds=1.0))),
    "waza-legend": (lambda r: mix(1.6, *run(koto, [D5, G5, B5, D6], 0.065, r, seconds=1.4, bright=1.15), (0.2, 0.9, taiko(r, 85, 0.8)), (0.22, 0.3, rin(G6, r, 1.2))),
                    lambda r: mix(1.6, (0, 0.6, hyoshigi(r)), (0.12, 0.8, hyoshigi(r)), (0.24, 1, taiko(r, 85, 0.8)), (0.24, 0.5, rin(G5, r, 1.3)), (0.26, 0.35, rin(D6, r, 1.2)))),
    "novel-impact": (lambda r: taiko(r, 68, 1.0), lambda r: mix(1.8, (0, 1, taiko(r, 62, 1.1)), (0, 0.35, kane(r, 110, 1.6)))),
    "novel-chime": (lambda r: mix(1.0, *run(furin, [G6, B6, D7], 0.07, r)), lambda r: mix(1.2, *run(rin, [G5, D6, B6], 0.07, r, seconds=1.0, soft=0.7))),
    "new-hyoshigi": (lambda r: mix(1.0, (0, 1, hyoshigi(r, 2050, 0.4)), (0.42, 1, hyoshigi(r, 2100, 0.4))),
                     lambda r: mix(1.0, (0, 1, hyoshigi(r, 1650, 0.4)), (0.42, 1, hyoshigi(r, 1700, 0.4)))),
    "new-check": (lambda r: mix(0.9, (0, 1, koto(D4, r, 0.8, 1.35)), (0.0, 0.6, koto(D4 * 1.0595, r, 0.7, 1.35))),
                  lambda r: mix(0.8, (0, 1, taiko(r, 105, 0.5)), (0, 0.5, hyoshigi(r, 1900)))),
    "new-promote": (lambda r: mix(0.9, (0, 0.7, koma(r)), *run(koto, [A5, E6], 0.055, r, at=0.03, gain=0.6, seconds=0.7, bright=1.2)),
                    lambda r: mix(0.9, (0, 0.8, koma(r)), *run(furin, [E6, B6], 0.055, r, at=0.03, gain=0.5, seconds=0.7))),
    "new-taiko-roll": (lambda r: mix(2.4, *[(a, 0.25 + 0.5 * i / 13, taiko(r, 96, 0.4, 0.7)) for i, a in enumerate(1.25 * (1 - (1 - np.arange(14) / 14) ** 1.7))], (1.4, 1.5, taiko(r, 72, 1.0))),
                       lambda r: mix(2.4, (0, 0.8, taiko(r, 80, 0.7)), (0.55, 0.8, taiko(r, 80, 0.7)), (0.95, 0.7, taiko(r, 88, 0.4)), (1.12, 0.8, taiko(r, 88, 0.4)), (1.3, 1.3, taiko(r, 70, 1.0)))),
}


# 1回目の聞き比べで全部だめだった4つの作り直し（docs/nintendo-design/Game_Sound.md の原則に沿う。C・D・E案）。
C6, C7 = 1046.50, 2093.00
_BEATS = [0, 0.42, 0.74, 0.97, 1.13, 1.24, 1.32, 1.39]
REDO = {
    "cele-notice": (lambda r: mix(0.8, (0, 1, kirari(C6, r, 0.22)), (0.09, 0.9, kirari(G6, r, 0.42))),
                    lambda r: mix(0.9, (0, 0.8, koma(r, 0.2, 700, 0.8)), (0.12, 0.8, koma(r, 0.2, 700, 0.8)), (0.27, 0.6, furin(G6, r, 0.7))),
                    lambda r: mix(0.8, *run(mokkin, [G5, D6], 0.09, r), (0.09, 0.35, furin(D7, r, 0.6)))),
    # 王手と「成る」は、ゲームでは駒音の録音と同時に鳴る。録音に重ねた形で作る。
    "new-check": (lambda r: mix(0.9, (0, 1, komaoto("strong")), (0.06, 0.7, ki(r, 1900)), (0.06, 0.35, rin(D6, r, 0.6))),
                  lambda r: mix(0.9, (0, 1, komaoto("strong")), (0.05, 0.6, kirari(G6, r, 0.14)), (0.13, 0.7, kirari(C7, r, 0.35))),
                  lambda r: mix(0.9, (0, 1, komaoto("strong")), (0, 0.35, taiko(r, 110, 0.4)), (0.03, 0.6, koto(D5, r, 0.7, 1.3)), (0.03, 0.55, koto(A5, r, 0.7, 1.3)))),
    "new-promote": (lambda r: mix(0.9, (0, 1, komaoto("normal")), (0.03, 0.45, kirari(G5, r, 0.24, to=G6)), (0.17, 0.5, kirari(C7, r, 0.4))),
                    lambda r: mix(0.9, (0, 0.6, komaoto("normal")), (0.09, 1, komaoto("normal")), (0.12, 0.45, kirari(G6, r, 0.2)), (0.19, 0.45, kirari(D7, r, 0.4))),
                    lambda r: mix(1.0, (0, 1, komaoto("normal")), *run(rin, [G5, D6], 0.07, r, at=0.03, gain=0.5, seconds=0.8))),
    "new-hyoshigi": (lambda r: mix(1.2, (0, 1, ki(r)), (0.5, 1.1, ki(r, 1560))),
                     lambda r: mix(2.4, *[(a, 0.55 + 0.05 * i, ki(r, 1500 + 12 * i)) for i, a in enumerate(_BEATS)], (1.72, 1.25, ki(r, 1500))),
                     lambda r: mix(1.5, (0, 0.9, taiko(r, 80, 0.8)), (0, 0.5, ki(r)), (0.45, 1.1, ki(r, 1560)), (0.45, 0.3, rin(G5, r, 0.9)))),
}


def render_redo(sound_id: str, variant: int) -> np.ndarray:
    rng = np.random.default_rng(zlib.crc32(f"{sound_id}:redo:{variant}".encode()))
    hall = sound_id == "new-hyoshigi"
    room = 0.42 if hall else 0.05 if sound_id in ("new-check", "new-promote") else 0.14  # 録音にはもう部屋の響きが入っている
    return finish(REDO[sound_id][variant](rng), rng, room=room, size=0.9 if hall else 0.35)


def render(sound_id: str, variant: int) -> np.ndarray:
    rng = np.random.default_rng(zlib.crc32(f"{sound_id}:{variant}".encode()))
    small = sound_id.startswith("ui-")
    return finish(SOUNDS[sound_id][variant](rng), rng, room=0.08 if small else 0.2, size=0.2 if small else 0.45)


def save(path: Path, x: np.ndarray) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, required=True)
    out = ap.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    for sid in SOUNDS:
        for i, name in enumerate("AB"):
            save(out / f"{sid}__{name}.wav", render(sid, i))
    for sid in REDO:
        for i, name in enumerate("CDE"):
            save(out / f"{sid}__{name}.wav", render_redo(sid, i))
    print(f"{len(SOUNDS)}種類 × 2案と、作り直し{len(REDO)}種類 × 3案 → {out}")


if __name__ == "__main__":
    main()
