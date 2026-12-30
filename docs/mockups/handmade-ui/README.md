# AIっぽさをなくす見本（2026-12-29）

いまの画面と、方向の違う3つの案を並べた見本です。考え方は`docs/design/handmade-ui-design.md`の8章。まだアプリには入れていません。

- `01-home.webp`（ホーム、スマホ）・`02-match.webp`（対局、スマホ）・`03-pc.webp`（ホーム、パソコン）：いまの画面と3案を並べた画像。
- `a-print.html`：A 部活だより（2色刷り）。`b-pixel.html`：B ドット絵の部室。`c-dojo.html`：C 道場の名札掛け。
  - 絵を重ねる処理がファイルを直接開くと止まるので、リポジトリの直下で`python3 -m http.server`を動かして開く。
- `art/`：見本の仮の絵。盤と駒はアプリの画面から切り出し、立ち絵は`public/characters/`を使う。
  - `prep.py`（立ち絵を紺と赤の2つの版に分ける）、`room.py`・`room-pc.py`（部室のドット絵）。`art/`の中で動かす。
  - 部室のドット絵・大きな駒・紙や壁の模様は、見本のためにコードで作った仮の絵。
- 字はOFLのフォント（Dela Gothic One・Zen Kaku Gothic New・Klee One・Fusion Pixel 12px・Yuji Syuku・Zen Old Mincho）。フォントのファイルはリポジトリに入れず、jsDelivrから読む。
