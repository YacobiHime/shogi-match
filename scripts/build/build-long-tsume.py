#!/usr/bin/env python3
"""詰将棋解答選手権の一般戦の9〜15手詰め(src/data/long-tsume-problems.mjs)を作る。

docs/design/jantama-reference-design.mdの21-7。元データは問題集の詰将棋と同じ Generated Tsume-Shogi(CC BY 4.0)。
使い方(pyarrowが要る。リポジトリの依存には入れない):
  python3 -m venv <一時の置き場所>/venv && <一時の置き場所>/venv/bin/pip install pyarrow
  curl -L -o <一時の置き場所>/test.parquet \
    https://huggingface.co/datasets/tokoroten-jp/generated-tsume-shogi/resolve/v6/data/default/test-00000-of-00001.parquet
  <一時の置き場所>/venv/bin/python -I scripts/build/build-long-tsume.py <一時の置き場所>/test.parquet > src/data/long-tsume-problems.mjs
"""
import json
import sys

import pyarrow.parquet as pq

PLIES = (9, 11, 13, 15)
PER_PLY = 15
MAX_BOARD = 12
MAX_HAND = 3


def board_pieces(sfen):
    board = sfen.split(' ')[0]
    return sum(1 for ch in board if ch.isalpha())


def attacker_hand(sfen):
    hand = sfen.split(' ')[2]
    if hand == '-':
        return 0
    total, number = 0, ''
    for ch in hand:
        if ch.isdigit():
            number += ch
            continue
        if ch.isupper():
            total += int(number or '1')
        number = ''
    return total


def king_square(sfen):
    rows = sfen.split(' ')[0].split('/')
    for r, row in enumerate(rows):
        f = 9
        for ch in row:
            if ch.isdigit():
                f -= int(ch)
                continue
            if ch == '+':
                continue
            if ch == 'k':
                return (f, r + 1)
            f -= 1
    return None


def first_piece(sfen, move):
    if '*' in move:
        return 'drop-' + move[0]
    file, rank = int(move[0]), ord(move[1]) - ord('a') + 1
    rows = sfen.split(' ')[0].split('/')
    f = 9
    promoted = False
    for ch in rows[rank - 1]:
        if ch.isdigit():
            f -= int(ch)
            continue
        if ch == '+':
            promoted = True
            continue
        if f == file:
            return ('+' if promoted else '') + ch.upper()
        promoted = False
        f -= 1
    return '?'


def main(path):
    columns = ['id', 'sfen', 'mate_ply', 'main_line', 'is_representative', 'origin_class',
               'final_move_alternatives', 'has_futile_interposition', 'solver_nodes']
    rows = pq.read_table(path, columns=columns).to_pylist()
    chosen = []
    for plies in PLIES:
        pool = [r for r in rows
                if r['mate_ply'] == plies and r['is_representative'] and r['origin_class'] == 'own_generated'
                and r['final_move_alternatives'] is False and r['has_futile_interposition'] is False
                and len(r['main_line'].split(' ')) == plies
                and board_pieces(r['sfen']) <= MAX_BOARD and attacker_hand(r['sfen']) <= MAX_HAND]
        pool.sort(key=lambda r: (r['solver_nodes'] if r['solver_nodes'] is not None else 10 ** 12, board_pieces(r['sfen']), r['id']))
        picked, firsts, kings = [], {}, {}
        for r in pool:
            first = first_piece(r['sfen'], r['main_line'].split(' ')[0])
            king = king_square(r['sfen'])
            if firsts.get(first, 0) >= 3 or kings.get(king, 0) >= 2:
                continue
            picked.append(r)
            firsts[first] = firsts.get(first, 0) + 1
            kings[king] = kings.get(king, 0) + 1
            if len(picked) == PER_PLY:
                break
        chosen.extend(picked)
    out = sys.stdout
    out.write('// 詰将棋解答選手権の一般戦の9〜15手詰め。元データから選んで生成したもので、手で書き換えない(scripts/build/build-long-tsume.py)。\n')
    out.write('//\n')
    out.write('// 出典: Shinta Nakayama, "Generated Tsume-Shogi" v6 (2026), Hugging Face, https://huggingface.co/datasets/tokoroten-jp/generated-tsume-shogi\n')
    out.write('// ライセンス: CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）。局面と手順はそのまま使っている。\n')
    out.write('//\n')
    out.write('// 選び方（2026-12-19）: v6のtestの完全作(default)の代表問題(is_representative)のうち、生成器が作った問題(own_generated)で、\n')
    out.write(f'// 最後の手にも別解がなく、無駄合いのない問題を候補にした。盤上の駒が{MAX_BOARD}枚以下・攻め方の持ち駒が{MAX_HAND}枚以下に絞り、\n')
    out.write(f'// 探索の手間(solver_nodes)の少ない順に、初手の駒と玉の位置が偏らないように手数ごとに{PER_PLY}問選んだ。\n')
    out.write('// v6は別の長さの詰みも余詰と数える規約で判定してあり、攻め方の正解は最後の手を除く各手で1つだけ。\n')
    out.write('// idは元データのidの先頭12文字。lineは作意手順（USI、空白区切り）。\n\n')
    out.write('export const LONG_TSUME_PROBLEMS = Object.freeze([\n')
    for r in chosen:
        out.write('  { id: %s, sfen: %s, line: %s },\n' % (
            json.dumps('gtl-' + r['id'][:12]), json.dumps(r['sfen']), json.dumps(r['main_line'])))
    out.write(']);\n')


if __name__ == '__main__':
    main(sys.argv[1])
