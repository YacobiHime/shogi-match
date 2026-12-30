# 立ち絵から素材を作る

画面で色を直しながら作るときは、この処理をもとに作った「立ち絵工房」（https://github.com/YacobiHime/image_processing ）を使います。色の表（`colors.json`）は同じ形なので、どちらでも読めます。

立ち絵工房の「いろいろ加工」では、写真や手描きの線の加工、和柄の模様、枠（伸ばして使うCSS付き）、1枚に並べた絵と場所の表も作れます。

立ち絵を、紺と橙の基準の8色に塗り替えて、画面の素材を作る道具の使い方です。道具は`scripts/portrait/materials.py`、色の表は`scripts/portrait/colors.json`。元の絵は変えません。見本は`docs/mockups/handmade-ui-2/`、考え方は`docs/design/handmade-ui-design.md`の9章。

## 使い方

Python 3と、画像の部品を1回だけ入れます。

```sh
python3 -m pip install pillow numpy
```

リポジトリの直下で動かします（Windowsでは`python3`を`py`に読み替える）。

```sh
# 5種類を全部作る
python3 scripts/portrait/materials.py public/characters/hanane-smile.webp --crop bust --out portrait-out

# 目元の帯だけ、2倍の大きさで
python3 scripts/portrait/materials.py public/characters/hanane.webp --crop eyes --scale 2 --kind print --out portrait-out

# ドットを横40個で作り、8倍に拡大して書き出す
python3 scripts/portrait/materials.py public/characters/sakurano-momoka.webp --crop head --kind dot --cols 40 --zoom 8 --out portrait-out
```

| 指定 | 意味 |
| --- | --- |
| `--kind` | `print`（版画）・`dot`（ドット）・`line`（線画）・`silhouette`（影絵）・`sticker`（白い縁の切り抜き）。カンマで並べる。省くと全部 |
| `--crop` | `all`（全体）・`bust`（上半身）・`head`（顔）・`eyes`（目元）か、`左,上,右,下`の数字 |
| `--scale` | ドット以外の倍率。はじめは1.5 |
| `--cols`・`--zoom` | ドットの横の数と、書き出すときの拡大 |
| `--who` | 色の表の名前。省くとファイル名から選ぶ |

渡す絵は、背景が透明なwebpかpng。塗りがはっきり分かれたアニメ塗りが向きます。ぼかしの多い絵や写真は、色がまだらになります。

## 新しい人物を足す

1. `--new 名前`で、よく使われている色を拾った下書きを`colors.json`に足す。

   ```sh
   python3 scripts/portrait/materials.py 新しい絵.png --new yoshihiko
   ```

2. `colors.json`の`parts`を直す。1行が「元の色、塗る色、かげの色」で、かげの色を書いた所だけ網点になる（`["#e66464", "橙", "茶"]`）。塗る色は`palette`の名前から選ぶ。下書きはいちばん近い色を当てるだけなので、髪や肌はたいてい直しが要る。
3. もう一度動かして、絵を見ながら2をくり返す。
4. 必要なら、`crops`に切り抜きの位置、`face`に目と口を囲む四角（元の絵の座標）を足す。`face`があると、ドットで目が残りやすい。

百花の髪の色を変えるときも、`momoka`の`parts`の頭の6行の「橙」を直すだけです。基準にない色は、先に`palette`へ足します。

## 中でしていること

1. **色で部分を分ける**: 1画素ごとに、表の「元の色」のいちばん近いものを探し、髪・肌・制服などに分ける。まわりと比べて1画素だけ違う所は、多いほうにそろえる。羽音は髪と肌がどちらも白いので、赤みの強さで分ける。
2. **線を拾う**: とても暗い所と、まわりが明るいのにそこだけ暗い細い所を線とみなす。
3. **塗り替える**: 部分ごとに基準の色を塗る。元のかげの濃淡は使わない。
4. **種類ごとに仕上げる**
   - 版画: かげを45度の網点にし、色を2画素ずらし、インクのかすれを入れて、線を紺で重ねる。
   - ドット: 絵を升目に分け、1升ごとにいちばん多い色を選ぶ。ふつうの縮小のように色を混ぜないので、にじまない。
   - 線画: 線と、色の境目と、輪郭だけを白で残す。
   - 影絵: 形を1色で塗る。
   - 切り抜き: 版画の形を太らせて、白い縁にする。

## 手で直す所

ドットの顔は、口が消えたり目の形がくずれたりします。`--zoom 1`で書き出し、ドット絵のソフトで目と口だけを直すのがいちばん早いです。
