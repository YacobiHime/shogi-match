#!/bin/sh
# 人間の指し手の予測の推論の核(policy.c)を vendor/human-policy.wasm にする。clang(wasm32)とwasm-ldが要る。
set -e
cd "$(dirname "$0")"
clang --target=wasm32 -O3 -ffast-math -fno-math-errno -msimd128 -mbulk-memory -nostdlib -ffreestanding -fvisibility=hidden \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,--strip-all -Wl,-z,stack-size=65536 -Wl,--max-memory=268435456 -Wall \
  -o ../../vendor/human-policy.wasm policy.c
ls -l ../../vendor/human-policy.wasm
