#!/usr/bin/env python3
"""立ち絵を紺と橙の基準の色に塗り替え、画面の素材(版画・ドット・線画・影絵・切り抜き)を作る。

使い方は docs/guide/portrait-materials.md。元の絵は変えない。
  python3 scripts/portrait/materials.py 立ち絵.webp --out 出力先
"""
import argparse, json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

COLORS = Path(__file__).with_name('colors.json')
KINDS = ('print', 'dot', 'line', 'silhouette', 'sticker')


def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def rgba(color, mask):
    return Image.fromarray(np.dstack([color, np.uint8(mask) * 255]).astype('uint8'), 'RGBA')


def alpha(im): return np.asarray(im.getchannel('A')) > 128


class Recolor:
    """絵の画素を、色の表のどの部分かに分けて、基準の色と、かげの色を決める。"""

    def __init__(self, im, who, pal):
        self.pal, self.al = pal, alpha(im)
        # 透明な所の色が縁ににじまないよう、白に重ねずそのままの色を使う
        flat = im.convert('RGB'); parts = who['parts']; src = np.array([rgb(p[0]) for p in parts], float)
        g = np.arange(32) * 8 + 4.
        grid = np.stack(np.meshgrid(g, g, g, indexing='ij'), -1).reshape(-1, 3)
        table = (((grid[:, None] - src) ** 2) * [1.1, 1, 1.2]).sum(-1).argmin(-1).astype('uint8')
        px = np.asarray(flat.filter(ImageFilter.MedianFilter(3))); q = px.astype(int) >> 3
        k = table[q[..., 0] * 1024 + q[..., 1] * 32 + q[..., 2]]
        if 'whiteHair' in who:  # 白い髪と白い肌は色が近いので、赤みで分ける
            at = {n: next(i for i, p in enumerate(parts) if p[0] == c) for n, c in who['whiteHair'].items()}
            b = np.asarray(flat.filter(ImageFilter.GaussianBlur(3)), int)
            hi, skin, gold = px.mean(-1) > 222, b[..., 0] - b[..., 1] >= 3, b[..., 0] - b[..., 2] >= 34
            k[hi & skin & ~gold] = at['skin']; k[hi & ~skin & ~gold] = at['hair']; k[hi & gold] = at['gold']
        k = np.asarray(Image.fromarray(k).filter(ImageFilter.ModeFilter(5)))
        self.base = np.array([rgb(pal[p[1]]) for p in parts], 'uint8')[k]
        self.shade = np.array([rgb(pal[p[-1]]) for p in parts], 'uint8')[k]
        lum = (np.asarray(flat, float) * [.3, .59, .11]).sum(-1)
        near = np.asarray(Image.fromarray(np.uint8(lum)).filter(ImageFilter.MaxFilter(9)), int)
        self.line = (lum < 52) | ((near > 165) & (lum < near * .62) & (lum < 125))

    def c(self, name): return np.array(rgb(self.pal[name]), 'uint8')


def halftone(h, w, pitch):
    y, x = np.mgrid[0:h, 0:w] / (pitch * 2 ** .5)
    return (np.cos(2 * np.pi * (x + y)) + np.cos(2 * np.pi * (y - x))) / 4 + .5


def grain(h, w):
    n = np.random.default_rng(2).normal(0, 1, (h, w))
    f = np.asarray(Image.fromarray(np.uint8(np.clip(n * 40 + 128, 0, 255))).filter(ImageFilter.GaussianBlur(1.0)), float)
    return (f - f.mean()) / f.std()


def make_print(r, pitch=10):
    """版画: 平らな色。かげは網点で刷り、色を2pxずらし、インクのかすれを入れる。"""
    h, w = r.al.shape; o = r.base.copy()
    m = (r.base != r.shade).any(-1) & (halftone(h, w, pitch) > .42); o[m] = r.shade[m]
    o = np.roll(o, (2, 2), (0, 1)); g = grain(h, w)
    o[(g > 2.25) & (o == r.c('灰青')).all(-1)] = r.c('紺')
    o[(g > 2.4) & (o == r.c('橙')).all(-1)] = r.c('薄桃')
    o[r.line & r.al] = r.c('紺')
    return rgba(o, r.al)


def make_dot(r, cols, face=None, eye=None):
    """ドット: 1升ごとに一番多い色。face(目と口のある升)では、瞳の色と線を優先する。"""
    names = list(r.pal); ink, eyes = names.index('紺'), [names.index(n) for n in ('橙', '茶', '藤', '灰青')]
    h, w = r.al.shape; c = w / cols; n_rows = int(h / c); out = np.zeros((n_rows, cols, 4), 'uint8')
    idx = np.zeros((h, w), int)
    for i, n in enumerate(names): idx[(r.shade == r.c(n)).all(-1)] = i
    shine = (r.base == r.c('橙')).all(-1) & (r.shade == r.c('薄桃')).all(-1) if eye else np.zeros((h, w), bool)
    ed = [int(i * c) for i in range(max(n_rows, cols) + 1)]
    inside = lambda x, y: bool(face) and face[0] <= x < face[2] and face[1] <= y < face[3]
    for y in range(n_rows):
        for x in range(cols):
            sl = np.s_[ed[y]:ed[y + 1], ed[x]:ed[x + 1]]; a = r.al[sl]
            if a.mean() < .5: continue
            ln = r.line[sl][a]; n = np.bincount(idx[sl][a][~ln], minlength=len(names)).astype(float); f = inside(x, y)
            if f:
                if eye: e = (shine[sl][a] & ~ln).sum(); n[names.index('薄桃')] -= e; n[names.index(eye)] += e
                n[eyes] *= 2.2
            out[y, x, :3] = r.c(names[ink if ln.mean() > (.24 if f else .36) else n.argmax()]); out[y, x, 3] = 255
    for y in range(1, n_rows - 1):  # 1つだけ浮いた点を消す
        for x in range(1, cols - 1):
            if inside(x, y) or not out[y, x, 3]: continue
            v = [tuple(out[y + a, x + b]) for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1))]
            if tuple(out[y, x]) not in v and max(map(v.count, v)) >= 3: out[y, x] = max(v, key=v.count)
    return Image.fromarray(out, 'RGBA')


def make_line(r):
    e = np.zeros_like(r.line)
    for ax in (0, 1): e |= (np.roll(r.base, 1, ax) != r.base).any(-1)
    rim = r.al & ~(np.asarray(Image.fromarray(np.uint8(r.al) * 255).filter(ImageFilter.MinFilter(5))) > 0)
    return rgba(np.zeros_like(r.base) + r.c('白'), (r.line & r.al) | rim)


def make_silhouette(r): return rgba(np.zeros_like(r.base) + r.c('灰青'), r.al)


def make_sticker(im, color, n=12):
    q = Image.new('RGBA', (im.width + 4 * n, im.height + 4 * n)); q.paste(im, (2 * n, 2 * n)); a = q.getchannel('A')
    for _ in range(n // 2): a = a.filter(ImageFilter.MaxFilter(5))
    a = a.filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 127 else 0)
    o = Image.new('RGBA', q.size, tuple(int(v) for v in color) + (255,)); o.putalpha(a); o.alpha_composite(q)
    return o


def draft(im, pal):
    """新しい人物の色の表の下書き。よく使う色を拾い、いちばん近い基準の色を当てる。"""
    px = np.asarray(im.convert('RGB'))[alpha(im)]
    q = Image.fromarray(px[None]).quantize(20, method=Image.Quantize.MAXCOVERAGE, dither=0)
    p = np.array(q.getpalette()[:60]).reshape(-1, 3); parts = []
    for n, i in sorted(q.getcolors(), reverse=True):
        near = min(pal, key=lambda k: sum((int(a) - b) ** 2 for a, b in zip(p[i], rgb(pal[k]))))
        parts.append(['#%02x%02x%02x' % tuple(int(v) for v in p[i]), near])
    return parts


def dump(data):
    import re
    s = json.dumps(data, ensure_ascii=False, indent=1)
    s = re.sub(r'\[\s+([^\[\]]*?)\s+\]', lambda m: '[' + re.sub(r'\s*\n\s*', ' ', m[1]) + ']', s)
    COLORS.write_text(s + '\n', encoding='utf-8')


def main():
    p = argparse.ArgumentParser(description='立ち絵から、基準の色の素材を作る')
    p.add_argument('image', type=Path, help='背景が透明な立ち絵(webp・png)')
    p.add_argument('--out', type=Path, default=Path('portrait-out'), help='出力先のフォルダ')
    p.add_argument('--who', help='色の表の名前。省くとファイル名から選ぶ')
    p.add_argument('--kind', default=','.join(KINDS), help='作る物をカンマ区切りで: ' + ','.join(KINDS))
    p.add_argument('--crop', default='all', help='all・bust・head・eyes か、左,上,右,下')
    p.add_argument('--scale', type=float, default=1.5, help='版画・線画・切り抜きの倍率')
    p.add_argument('--cols', type=int, default=64, help='ドットの横の数')
    p.add_argument('--zoom', type=int, default=1, help='ドットを何倍に拡大して書き出すか')
    p.add_argument('--new', metavar='名前', help='この絵から色の表の下書きを作り、colors.jsonに足す')
    a = p.parse_args(); data = json.loads(COLORS.read_text(encoding='utf-8')); pal, chars = data['palette'], data['characters']
    im = Image.open(a.image).convert('RGBA')
    if im.getchannel('A').getextrema()[0] > 128: sys.exit('背景が透明ではありません。背景を消した絵を渡してください。')
    if a.new:
        if a.new in chars: sys.exit(f'{a.new}の色の表はもうあります。')
        chars[a.new] = {'files': [a.image.stem], 'parts': draft(im, pal)}; dump(data)
        print(f'{COLORS} に {a.new} の下書きを足しました。色の割り当てを直してから、もう一度動かしてください。'); return
    name = a.who or next((n for n, c in chars.items() if any(a.image.stem.startswith(f) for f in c['files'])), None)
    if name not in chars: sys.exit(f'色の表がありません。--who {"・".join(chars)} か、--new 名前 で下書きを作ってください。')
    kinds = a.kind.split(',')
    if set(kinds) - set(KINDS): sys.exit('--kind は ' + ','.join(KINDS) + ' から選んでください。')
    who = chars[name]; box = (0, 0, *im.size)
    if a.crop != 'all':
        box = who.get('crops', {}).get(a.crop) or [int(v) for v in a.crop.split(',') if v.isdigit()]
        if len(box) != 4: sys.exit(f'{name}に切り抜き「{a.crop}」はありません。左,上,右,下 の数字で渡してください。')
    im = im.crop(box); big = im.resize((round(im.width * a.scale), round(im.height * a.scale)), Image.LANCZOS)
    a.out.mkdir(parents=True, exist_ok=True); made = {}
    if set(kinds) - {'dot'}:
        r = Recolor(big, who, pal)
        if 'print' in kinds or 'sticker' in kinds: made['print'] = make_print(r)
        if 'line' in kinds: made['line'] = make_line(r)
        if 'silhouette' in kinds: made['silhouette'] = make_silhouette(r)
        if 'sticker' in kinds: made['sticker'] = make_sticker(made['print'], r.c('白'))
    if 'dot' in kinds:
        face = who.get('face'); c = im.width / a.cols
        if face: face = [round((v - box[i % 2]) / c) for i, v in enumerate(face)]
        d = make_dot(Recolor(im, who, pal), a.cols, face, who.get('eyeColor'))
        made['dot'] = d.resize((d.width * a.zoom, d.height * a.zoom), Image.NEAREST)
    for k in kinds:
        f = a.out / f'{a.image.stem}-{a.crop.replace(",", "_")}-{k}.png'; made[k].save(f); print(f, *made[k].size)


if __name__ == '__main__': main()
