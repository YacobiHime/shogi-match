# 部室のホーム（ロビー型の2回目の見本、2026-12-22）

`docs/mockups/home-lobby/`（1回目）の色・UIの素材・すりガラスのぼかし・配置を受け継いで作り直した見本です。設計は`docs/design/home-roadmap-design.md`の9-16〜9-18。

- `index.html`：ブラウザでそのまま開ける。画面（パソコン1366×768・スマホ390×844）、色（緑・紺と橙・青・あたたかい）、背景（部室・青空の丘・星空の山・窓の廊下）、時刻（昼・夕方・夜）、場面（はじめて・竜王戦の途中・勝って戻った）を上の帯で切り替える。相棒・色・背景は画面の中の「きせかえ」からも選べる。`?dev=phone&skin=green&bg=sky&time=eve&st=win&pal=momoka`のように直接開ける（`shot`を足すと原寸）。
- `room-landscape.webp`・`room-portrait.webp`：人のいない部室。1回目の横長の絵の右側を切り出してぼかした仮の背景。
- 相棒の立ち絵は、どの色でもアプリの素材（`public/characters/`のやこび姫のドット絵・百花・羽音）だけを使う。
- 緑は`docs/mockups/home-partner/mock4.html`の案B（ウマ娘型）の配置と部品を使う。ほかの3色はロビー型の配置。
- 緑と紺橙のアイコンは`src/screens/home/HomeIcon.vue`のドット絵と同じ形（家・日・ノートなど、足りない形だけ見本で足した）。
- 青空の丘・星空の山・窓の廊下は、`index.html`の中のSVGで描いた仮の絵。
- 字はGoogle FontsのM PLUS Rounded 1c（つながらないときは端末の丸ゴシック）。
