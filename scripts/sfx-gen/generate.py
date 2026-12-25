#!/usr/bin/env python3
"""Stable Audio Open 1.0で効果音のテイクを手元のGPUで作る。

音の一覧（id・プロンプト・長さ・優先）は docs/guide/stable-audio-brief.md の4章の表から読む。
表をこの道具に写さないので、指示書の表を直せばそのまま反映される。

使い方（くわしくは指示書の5章）:
    python generate.py --dry-run                 # 作る予定だけを出す（GPUもtorchも要らない）
    python generate.py                           # 全部の音を6テイクずつ作る
    python generate.py --priority A --takes 3    # 優先Aの音だけ3テイクずつ
    python generate.py --shard 0/2 --device cuda:0   # 2つのGPUで半分ずつ
    python generate.py --shard 1/2 --device cuda:1

できたファイルが既にあれば作り直さないので、止めてもう一度流せば続きから作る。
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import os
import re
import sys
import time
from pathlib import Path

MODEL_ID = "stabilityai/stable-audio-open-1.0"
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BRIEF = REPO_ROOT / "docs" / "guide" / "stable-audio-brief.md"

# 指示書の3章の共通の文とネガティブプロンプト。指示書と同じ文にしておく（毎回 check_brief_text で照らし合わせる）。
PROMPT_SUFFIX = (
    ", single isolated sound effect, clean studio recording, dry, no music, no melody,"
    " no vocals, no background noise, starts immediately, short natural decay"
)
NEGATIVE = (
    "music, melody, drums loop, vocals, speech, singing, crowd chatter, reverb tail, hiss,"
    " hum, distortion, 8-bit, chiptune, synth bass, EDM"
)

# 短すぎる長さはモデルが苦手なので、少なくともこの秒数で作り、後ろに余白を足す（切り詰めは後でこちらが行う）。
MIN_GEN_SECONDS = 1.0
TAIL_SECONDS = 0.5

PROVENANCE_FIELDS = [
    "file", "id", "take", "prompt", "negative", "duration_s", "gen_seconds",
    "seed", "steps", "cfg", "model", "created_at", "plan", "note",
]

ROW_RE = re.compile(r"^\|\s*`(?P<id>[a-z0-9-]+)`\s*\|(?P<rest>.*)\|\s*$")


def parse_brief(path: Path) -> list[dict]:
    """指示書の表の行（先頭のセルが`id`の行）を読む。"""
    sounds: list[dict] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        m = ROW_RE.match(line.strip())
        if not m:
            continue
        cells = [c.strip() for c in m.group("rest").split("|")]
        # 並びは「どんなとき | プロンプト | 長さ | 優先 | (いまの音)」
        if len(cells) < 4:
            continue
        prompt_cell, length_cell, priority_cell = cells[1], cells[2], cells[3]
        pm = re.fullmatch(r"`(.+)`", prompt_cell)
        if not pm:
            raise SystemExit(f"プロンプトの欄が読めません: {line}")
        try:
            seconds = float(length_cell)
        except ValueError:
            raise SystemExit(f"長さの欄が数字ではありません: {line}")
        if priority_cell not in ("A", "B", "C"):
            raise SystemExit(f"優先の欄がA・B・Cではありません: {line}")
        sounds.append({
            "id": m.group("id"),
            "when": cells[0],
            "prompt": pm.group(1),
            "seconds": seconds,
            "priority": priority_cell,
        })
    ids = [s["id"] for s in sounds]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    if dup:
        raise SystemExit(f"idが重なっています: {', '.join(dup)}")
    if not sounds:
        raise SystemExit(f"音の表が見つかりません: {path}")
    return sounds


def check_brief_text(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    missing = [name for name, s in (("共通の文", PROMPT_SUFFIX.lstrip(", ")), ("ネガティブ", NEGATIVE)) if s not in text]
    if missing:
        raise SystemExit("指示書とこの道具の文が食い違っています: " + "・".join(missing))


def take_letter(i: int) -> str:
    return chr(ord("A") + i)


def seed_for(sound_id: str, take: int, base: int) -> int:
    """idとテイクから決まるシード。どのマシンで流しても同じテイクは同じ音になる。"""
    h = hashlib.sha256(f"{sound_id}:{take}:{base}".encode()).digest()
    return int.from_bytes(h[:4], "big")


def gen_seconds(seconds: float) -> float:
    return round(max(seconds, MIN_GEN_SECONDS) + TAIL_SECONDS, 2)


def plan_jobs(sounds, takes, priorities, only_ids, shard):
    jobs = []
    for s in sounds:
        if priorities and s["priority"] not in priorities:
            continue
        if only_ids and s["id"] not in only_ids:
            continue
        for t in range(takes):
            jobs.append((s, t))
    index, count = shard
    return [j for n, j in enumerate(jobs) if n % count == index]


def parse_shard(text: str) -> tuple[int, int]:
    m = re.fullmatch(r"(\d+)/(\d+)", text)
    if not m or int(m.group(2)) < 1 or int(m.group(1)) >= int(m.group(2)):
        raise argparse.ArgumentTypeError("--shard は 0/2 のように書きます")
    return int(m.group(1)), int(m.group(2))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--brief", type=Path, default=DEFAULT_BRIEF)
    ap.add_argument("--out", type=Path, default=Path("stable-audio-raw"))
    ap.add_argument("--takes", type=int, default=6, help="1つの音のテイクの数（既定6、最大26）")
    ap.add_argument("--priority", default="", help="作る優先（例: A、AB）。空なら全部")
    ap.add_argument("--ids", default="", help="作るidをカンマで（例: cele-win,ui-select）")
    ap.add_argument("--shard", type=parse_shard, default=(0, 1), help="何台かで分けるとき 0/2・1/2 のように")
    ap.add_argument("--device", default="cuda")
    ap.add_argument("--steps", type=int, default=100)
    ap.add_argument("--cfg", type=float, default=7.0)
    ap.add_argument("--seed-base", type=int, default=0, help="変えると全部のテイクが別の音になる")
    ap.add_argument("--cpu-offload", action="store_true", help="VRAMが足りないとき（遅くなる）")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    if not 1 <= args.takes <= 26:
        ap.error("--takes は1〜26")
    check_brief_text(args.brief)
    sounds = parse_brief(args.brief)
    only = {i.strip() for i in args.ids.split(",") if i.strip()}
    unknown = only - {s["id"] for s in sounds}
    if unknown:
        ap.error("指示書にないid: " + ", ".join(sorted(unknown)))
    jobs = plan_jobs(sounds, args.takes, set(args.priority.upper()), only, args.shard)

    out = args.out
    todo = [(s, t) for s, t in jobs if not (out / f"{s['id']}__{take_letter(t)}.wav").exists()]
    print(f"音 {len({s['id'] for s, _ in jobs})}種類・テイク {len(jobs)}個（できていないもの {len(todo)}個）"
          f" → {out}/")
    if args.dry_run:
        for s, t in todo:
            print(f"  {s['id']}__{take_letter(t)}.wav  {s['priority']}  {gen_seconds(s['seconds'])}s"
                  f"  seed={seed_for(s['id'], t, args.seed_base)}  {s['prompt']}")
        return 0
    if not todo:
        return 0

    import torch  # GPUで作るときだけ読む
    import soundfile as sf
    from diffusers import StableAudioPipeline

    out.mkdir(parents=True, exist_ok=True)
    pipe = StableAudioPipeline.from_pretrained(MODEL_ID, torch_dtype=torch.float16)
    if args.cpu_offload:
        pipe.enable_model_cpu_offload(device=args.device)
    else:
        pipe = pipe.to(args.device)
    rate = pipe.vae.sampling_rate
    gpu = torch.cuda.get_device_name(torch.device(args.device)) if torch.cuda.is_available() else "cpu"

    prov_path = out / "provenance.csv"
    new_file = not prov_path.exists()
    with prov_path.open("a", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=PROVENANCE_FIELDS)
        if new_file:
            writer.writeheader()
        for n, (s, t) in enumerate(todo, 1):
            name = f"{s['id']}__{take_letter(t)}.wav"
            seed = seed_for(s["id"], t, args.seed_base)
            seconds = gen_seconds(s["seconds"])
            prompt = s["prompt"] + PROMPT_SUFFIX
            started = time.time()
            generator = torch.Generator(device="cpu").manual_seed(seed)
            audio = pipe(
                prompt,
                negative_prompt=NEGATIVE,
                num_inference_steps=args.steps,
                guidance_scale=args.cfg,
                audio_end_in_s=seconds,
                num_waveforms_per_prompt=1,
                generator=generator,
            ).audios[0]
            wave = audio.T.float().cpu().numpy()
            tmp = out / (name + ".part")
            sf.write(tmp, wave, rate, subtype="PCM_24", format="WAV")
            os.replace(tmp, out / name)
            writer.writerow({
                "file": name, "id": s["id"], "take": take_letter(t), "prompt": prompt,
                "negative": NEGATIVE, "duration_s": s["seconds"], "gen_seconds": seconds,
                "seed": seed, "steps": args.steps, "cfg": args.cfg, "model": MODEL_ID,
                "created_at": dt.datetime.now().astimezone().isoformat(timespec="seconds"),
                "plan": "local", "note": gpu,
            })
            fh.flush()
            print(f"[{n}/{len(todo)}] {name}  {time.time() - started:.1f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
