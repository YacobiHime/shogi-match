# 描いてほしい素材の見本（2026-12-30）

ユーザーがSAI2で描く素材の、形・大きさ・置き場所の見本です。一覧と描き方は`docs/guide/ui-art-list.md`。アプリには入れていません。

- `01-ichiran.webp`（全部の一覧）・`02-kuraberu.webp`（いまの画面に背景だけをはめた写真）・`03-mieru.webp`（見える所の枠）・`04-monogatari.webp`（物語の画面に6枚を入れた写真）
- `bg-1`〜`bg-6`：背景の構図の見本。`sheet-*.webp`：題字・部品・アイコンの下敷き。
- `art/`：下敷きを作る道具。`bg/`・`bg/guide/`・`sheets/`・`psd/`の空のフォルダを作り、`rough.py`→`svg2png.cjs`→`join.py`→`guide.py`→`sheets.py`→`sheets.cjs`→`psd.py 123456tpi`→`zipit.py`の順に動かす。Playwright・pillow・numpy・psd-toolsと、題字の仮の字（Yuji Syuku、OFL。場所は`sheets.cjs`の中）が要る。
- PSDの下敷きをまとめたzip（約10MB）と、指示書のPDFは`docs/guide/ui-art/`にある。zipの中のファイル名は、Windowsで化けないように英数字だけにする。
- `art/pdf-img.py`→`pdf-build.py`→`pdf.cjs`で指示書のPDFを作る（字はZen Kaku Gothic New、OFL。アプリの画面の写真が別に要る）。
