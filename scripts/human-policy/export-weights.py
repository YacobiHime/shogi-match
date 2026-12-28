"""学習済みの重み(shogi-human-policy v0.1.1のpolicy.safetensors)を、policy.cが読む1つのファイルにまとめる。

使い方: python -I export-weights.py <policy.safetensors> <出力先のhuman-policy.bin>
大きい行列は行(出力)ごとの倍率つきの8ビットにし、小さい表と正規化は32ビットのまま入れる。並べる順はpolicy.cのinitと同じ。
"""
import sys

import numpy as np
from safetensors.numpy import load_file

T, TP, LAYERS = 95, 96, 10


def main(source, target):
    weights = {k: v.astype(np.float32) for k, v in load_file(source).items()}
    out = bytearray()

    def put(data):
        out.extend(data.tobytes())
        out.extend(b"\0" * (-len(out) % 16))

    def quantize(w):
        scale = np.abs(w).max(1) / 127
        scale[scale == 0] = 1
        return np.clip(np.rint(w / scale[:, None]), -127, 127).astype(np.int8), scale.astype(np.float32)

    def panels(w):  # [出力][入力] を、出力16個ずつの束の [入力][16] に並べる
        return w.reshape(w.shape[0] // 16, 16, w.shape[1]).transpose(0, 2, 1)

    def linear(name, bias=True, always=False):
        w = weights.pop(name + ".weight")
        if w.size > 4000 or always:
            q, scale = quantize(w)
            put(panels(q))
            put(scale)
        else:
            put(panels(w))
        if bias:
            put(weights.pop(name + ".bias"))

    def norm(name):
        put(weights.pop(name + ".weight"))
        put(weights.pop(name + ".bias"))

    linear("rating.context")
    linear("rating.clock_context")
    linear("ip_emb_preproc")
    linear("ip_emb")
    norm("ip_emb_ln")
    put(weights.pop("ip_mult_gate"))
    put(weights.pop("ip_add_gate"))
    linear("ip_emb_ffn.fc1")
    linear("ip_emb_ffn.fc2")
    norm("ip_emb_ffn.norm")
    q, scale = quantize(weights.pop("smolgen_w"))
    put(np.pad(q.reshape(-1, T, T), ((0, 0), (0, 0), (0, TP - T))))
    put(scale)
    for i in range(LAYERS):
        p = f"encoder.{i}."
        linear(f"rating.encoder.{i}")
        for n in ("q", "k", "v", "out"):
            linear(p + n)
        norm(p + "norm1")
        norm(p + "norm2")
        linear(p + "ffn_fc1")
        linear(p + "ffn_fc2")
        linear(p + "smolgen.compress", bias=False)
        linear(p + "smolgen.dense1")
        norm(p + "smolgen.ln1")
        linear(p + "smolgen.dense2")
        norm(p + "smolgen.ln2")
    linear("ip_pol")
    linear("heads.vanilla.q")
    linear("heads.vanilla.k")
    put(weights.pop("heads.vanilla.promo_from"))
    put(weights.pop("heads.vanilla.promo_to"))
    put(weights.pop("heads.vanilla.promo_bias").reshape(1))
    if weights:
        raise SystemExit(f"使っていない重みがあります: {sorted(weights)}")
    with open(target, "wb") as file:
        file.write(out)
    print(target, len(out))


main(*sys.argv[1:3])
