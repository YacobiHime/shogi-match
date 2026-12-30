# 見本の2回目: 基準の色のまま、立ち絵から素材を作る（2026-12-29）

紺と橙の基準のドット絵の色だけを使い、`public/characters/`の立ち絵を画像処理して素材を作った見本です。考え方は`docs/design/handmade-ui-design.md`の9章。まだアプリには入れていません。

- `01-home.webp`（ホーム、スマホ。いまの画面との比較）・`02-match-ryuo.webp`（対局と竜王戦、スマホ）・`03-pc.webp`（ホーム、パソコン）
- `04-parts.webp`：立ち絵から作った素材の一覧。`05-hair.webp`：百花の髪の色の見比べ。
- `print.html`：案1 版画の画面。リポジトリの直下で`python3 -m http.server`を動かして開く。
- `art/cut.py`：立ち絵から素材を作る道具。`art/`の中で動かすと、そこにPNGを書き出す。
- `art/dot.py`：案2 ドットの画面を1枚の絵として描く道具。先に`cut.py`を動かし、同じ場所に次を置く。
  - `board.png`（`../handmade-ui/art/board.webp`をPNGにしたもの）
  - `fus.ttf`・`fusl.ttf`（Fusion Pixel 12pxの日本語と英数字）、`zk.ttf`・`zkl.ttf`（Zen Kaku Gothic New 900の日本語と英数字）
- 字はどれもOFLのフォント。フォントのファイルと、基準のドット絵はリポジトリに入れていない。
