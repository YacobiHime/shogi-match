// このファイルはscripts/build/build-kifu-dex.mjsが書く。手で書き換えない(docs/design/kifu-dex-design.md)。
// 棋譜は将棋DB2(https://shogidb2.com/)の棋譜をもとにした。usiは初めの局面からの手の並び。

/** 棋譜図鑑の対局。 */
export const KIFU_DEX_GAMES = Object.freeze([
  {
    "id": "kifu-838c7106a0",
    "group": "江戸の名手",
    "label": "伊藤看寿の御城将棋",
    "kifuTitle": "宝暦3年（1753年）11月17日 御城将棋",
    "overview": "『将棋図巧』の作者、伊藤看寿が江戸城で指した一局だよ。",
    "rows": [
      [
        "御城将棋",
        "毎年11月17日に、江戸城で将軍の前で指した将棋だよ。家元の棋士にとっていちばんの舞台だったんだ。"
      ],
      [
        "伊藤看寿",
        "詰将棋の名作集『将棋図巧』の作者。将棋界図鑑の「詰将棋の名作」でも解けるよ。"
      ],
      [
        "見どころ",
        "先手の看寿は矢倉。囲いを組んでから攻める流れを、1手ずつ追ってみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 4c4d 2f2e 2b3c 3i4h 3a3b 5g5f 5c5d 3g3f 8c8d 4i5h 8d8e 8h7g 3b4c 7i8h 7a6b 6i7h 4a3b 5i6i 5a4a 7g6h 6a5b 8h7g 7c7d 6g6f 5d5e 5f5e 4d4e 2i3g 3c5e 5h6g 6b5c 6i7i 5c4d 2e2d 2c2d 2h2d P*2c 2d2f 4a3a 7i8h 5b4b 1g1f 8b5b P*5f 5e7c 1f1e 3d3e 1i1g 4c3d 1e1d 1c1d P*1c 1a1c 3g2e 3b2b 2e1c+ 2b1c 3f3e 4d3e 1g1d 3e2f 1d1c+ R*1h L*4d 2a1c 4d4b+ 3a4b G*4d L*3a P*2d P*3e P*3b 3a3b 2d2c+ 4b5a 2c3b 5b3b 4d3d 3b3d S*4c 5a6a 4c3d+ 1h4h+ R*2b G*6b 2b2f+ S*6i G*5i 6i7h+ 8h7h 4h4g S*5h 4g3h 2f2a P*5a 6h3e 8e8f 7g8f N*4f S*8c 4f5h+ 3e6b+ 6a6b 2a3b 5a5b G*5c",
    "ending": "投了",
    "black": "伊藤看寿",
    "white": "八代大橋宗桂"
  },
  {
    "id": "kifu-7a8e5fd8cd",
    "group": "江戸の名手",
    "label": "三代伊藤宗看の御城将棋",
    "kifuTitle": "宝暦3年（1753年）11月17日 御城将棋",
    "flip": true,
    "overview": "七世名人、三代伊藤宗看が後手で指した御城将棋だよ。",
    "rows": [
      [
        "三代伊藤宗看",
        "七世名人。詰将棋集『将棋無双』の作者で、伊藤看寿の兄だよ。"
      ],
      [
        "見どころ",
        "先手の四代大橋宗与は三間飛車。振り飛車に名人がどう指すかを見てみよう。盤は宗看の側を下にしているよ。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 7f7e 8c8d 2h7h 8d8e 5i4h 2b8h+ 7i8h B*4e B*7f 5a4b 4h3h 6c6d 6i6h 7a6b 4g4f 4e7b 3i4h 6b6c 6g6f 3a3b 7f6g 3b3c 3h2h 2c2d 4i3h 4b3b 6g5h 4c4d 5g5f 6c5d 7e7d 7c7d 7h7d 6d6e 7d7e 4d4e 5f5e 5d4c P*7d 6a6b 8i7g 7b6c 7g6e P*7b 7e8e 8b8e 5h8e 4e4f 7d7c+ 8a7c 8e6c+ 6b6c 6e7c+ 6c7c R*6a B*5f 6h5g 5f3h+ 2h3h R*6h B*7f P*6e N*5h 6h8h+ 7f6e S*5b B*7f N*5a 6a9a+ 8h9i P*4d 3c4d P*4b 3b4b 5h4f P*4g 5g4g L*7e 7f6g P*4e 4f3d 4c3d P*4i 5a4c 6g8e P*6c L*5i 9i8h 6e9b+ 7e7g+ 5e5d 5c5d 9b6e 4c3e 4g3f 7c6d 6e8c 7g6h 6f6e 6d7e 6e6d 7e8e 8c7d 3e2g+ 3h2g N*1e",
    "ending": "投了",
    "black": "四代大橋宗与",
    "white": "三代伊藤宗看"
  },
  {
    "id": "kifu-951eec5fbb",
    "group": "江戸の名手",
    "label": "大橋宗英の四間飛車",
    "kifuTitle": "安永6年（1777年）12月4日",
    "overview": "のちの九世名人、六代大橋宗英が先手で四間飛車を指した一局だよ。",
    "rows": [
      [
        "六代大橋宗英",
        "九世名人。江戸時代でいちばん強かった棋士のひとりといわれているよ。"
      ],
      [
        "見どころ",
        "相手の井出主税とはこの年に何局も指していて、この局は宗英の四間飛車。振り飛車の組み方のお手本として並べてみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 4c4d 2f2e 2b3c 3i4h 3a3b 5g5f 5c5d 3g3f 8b4b 4i5h 5a6b 5i6h 6b7b 6h7h 9c9d 9g9f 7a6b 1g1f 1c1d 4h5g 4d4e 2h2f 4b5b 2e2d 2c2d 3f3e 5d5e 5f5e 5b5e 9f9e 5e5d 9e9d P*9f 9i9f P*9e 9f9e 9a9d P*5e 5d8d 8h6f 8d7d 9e9d 7d9d P*9c L*8d 7i8h 9d9h+ L*9i 8d8g+ 7h7i 8g8h 6f8h 9h8g 6i7h 8g8e L*8g 8e7d 9c9b+ 2d2e 2f2e P*9g P*8b 7d9d 8b8a+ 9d9b P*9c 9b9c 8h6f 9c9d 8i9g P*9h 9i9h S*6e P*8d 8c8d P*9e 9d9b P*8c 7b8c 6f8d 8c7d 3e3d 3c5a N*6f 7d6d 8a8b",
    "ending": "投了",
    "black": "六代大橋宗英",
    "white": "井出主税"
  },
  {
    "id": "kifu-8195f10f18",
    "group": "江戸の名手",
    "label": "大橋宗英の御城将棋",
    "kifuTitle": "寛政2年（1790年）11月17日 御城将棋",
    "overview": "六代大橋宗英が九代大橋宗桂と江戸城で指した一局だよ。",
    "rows": [
      [
        "大橋家どうし",
        "大橋本家の九代宗桂と、分家の宗英の対局。どちらも家元の棋士だよ。"
      ],
      [
        "見どころ",
        "121手の長い勝負。中盤のねじり合いから、どこで形勢が動いたかを解析のグラフで探してみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 4c4d 3i4h 3a3b 5g5f 5c5d 3g3f 3b4c 2f2e 2b3c 7i7h 7a6b 4i5h 6b5c 2i3g 4a3b 6g6f 8b5b 7h6g 5d5e 5f5e 5c6d 5e5d 5b5d 8h7i 5a4a P*5f P*5e 5h5g 5e5f 5g5f 6d5e 5f5e 5d5e P*5f 5e5b 6i5h 8c8d 5i6i 8d8e 6i7h 5b8b S*7g 6a5b 1g1f 3c4b 1f1e 7c7d 2e2d 2c2d 7i2d 4b2d 2h2d P*2c 2d2f 6c6d 4g4f 8b8d 3f3e 8a7c 4f4e 4d4e 5f5e P*5c 3e3d 8e8f 7g8f B*4d 2f2i 6d6e 6f6e P*3f B*6f 8d8a 3g4e G*4f 3d3c+ 2a3c 4e3c+ 4d3c 4h5g 4f5g 5h5g 7d7e N*4e 3c2d P*3c 3b2b 5e5d 4c5d 2i2d 2c2d B*3b 4a5a 3b5d+ 5c5d P*5c R*4h 6g5h B*5f 7h8h 5f4e 5c5b+ 5a5b P*5c 5b6b S*6d S*7d 5c5b+ 6b7b 6d7c+ 7b7c G*6d 7c8c 6d7d 8c7d 8f7e 7d6c 7e6d",
    "ending": "投了",
    "black": "六代大橋宗英",
    "white": "九代大橋宗桂"
  },
  {
    "id": "kifu-709671c68f",
    "group": "江戸の名手",
    "label": "宗看と宗英の御城将棋",
    "kifuTitle": "寛政10年（1798年）11月17日 御城将棋",
    "flip": true,
    "overview": "六代伊藤宗看と六代大橋宗英、ふたりの家元の御城将棋だよ。",
    "rows": [
      [
        "対局者",
        "先手は伊藤家の六代宗看、後手は大橋分家の六代宗英。盤は宗英の側を下にしているよ。"
      ],
      [
        "見どころ",
        "92手で決着した一局。後手がどう攻めを組み立てたかを追ってみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 3i4h 8c8d 5g5f 8d8e 4h5g 8e8f 8g8f 8b8f 6i7h 8f8b P*8g 2b8h+ 7i8h 3a2b 8h7g 2b3c 6g6f 2c2d 6f6e 8b2b 5g4f 2d2e 5i6i 6a7b 3g3f 3c4d 7f7e 7a6b 6i7i 1c1d 9g9f 1d1e 7i8h 4a3b 5f5e 9c9d 8g8f 5a5b 8f8e 7b8c 7g7f 1e1f 1g1f P*1h 1i1h B*1i 2h6h 2e2f 6e6d 6c6d 8e8d 8c8b 2g2f 2b2f P*2h 1i2h+ 4f3g 2h3g 2i3g 2f2i+ B*3h 2i2f 8d8c+ 8b8c 4g4f P*8g 7h8g 7c7d 6h6g P*8f 8g8f 2f2h 3g4e S*2i 6g2g 2h2g 3h2g R*2h B*3h 2i3h 4i3h 2h2i+ P*6c 5b6c 4e5c+ 6c5c R*4a B*7i 8h7g 2i6i",
    "ending": "投了",
    "black": "六代伊藤宗看",
    "white": "六代大橋宗英"
  },
  {
    "id": "kifu-8186f117fb",
    "group": "江戸の名手",
    "label": "大橋柳雪の矢倉",
    "kifuTitle": "文化14年（1817年）8月1日",
    "overview": "大橋柳雪が先手で矢倉を組んだ一局だよ。",
    "rows": [
      [
        "大橋柳雪",
        "江戸時代の後期に活躍した、大橋家の棋士だよ。"
      ],
      [
        "見どころ",
        "先手の矢倉。駒を組み上げる順番を、今の矢倉と見くらべながら並べてみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 4c4d 2f2e 2b3c 3i4h 3a3b 5g5f 5c5d 3g3f 8c8d 7i7h 8d8e 7h7g 6a5b 8h7i 5a4b 2e2d 2c2d 7i2d P*2c 2d6h 5b4c 6i7h 4b3a 4i5h 7a6b 5i6i 6b5c 6g6f 4d4e 5h6g 5c4d 6i7i 3c4b 7i8h 7c7d 4g4f 4b6d 4h3g 4e4f 6h4f 5d5e 6f6e 6d7c 3g4h P*4e 4f3g 8b5b 6e6d 7c6d 4h4g 6d7c 7g6f 5e5f P*6d 7c6d 4g5f 8e8f 8g8f P*8g 7h8g 6d3g+ 2i3g P*8e P*6d 6c6d B*6c 8e8f 8g7g B*4f 2h3h 6d6e 6f5g 6e6f 5g6f 5b5f 6g5f S*4g 5f4f 4g3h+ 3g4e R*6h R*7h P*6g 7h6h 6g6h+ R*8b R*5h P*5i 5h5i+ 8b8f+ P*4b 8f8a 1c1d P*6i 5i6i N*2d 2c2d P*2c",
    "ending": "投了",
    "black": "大橋柳雪",
    "white": "深野孫兵衛"
  },
  {
    "id": "kifu-758f915f5e",
    "group": "江戸の名手",
    "label": "天野宗歩の矢倉",
    "kifuTitle": "天保7年（1836年）11月24日",
    "overview": "「棋聖」とたたえられた天野宗歩が、20歳のころに指した矢倉だよ。",
    "rows": [
      [
        "天野宗歩",
        "江戸時代の後期（1816〜1859年）の棋士。名人にはならなかったけれど、のちに「棋聖」とよばれたんだ。"
      ],
      [
        "見どころ",
        "香川栄松とは数日のあいだに続けて何局も指していて、これはそのうちの1局。先手の宗歩の矢倉を追ってみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 8c8d 2g2f 8d8e 2f2e 4a3b 8h7g 3c3d 7i8h 7a6b 5g5f 5c5d 6i7h 6b5c 7g6h 5a4a 8h7g 5c6d 4i5h 5d5e 5f5e 6d5e 3i4h 8b5b 7f7e 7c7d 7e7d 5b5d 2e2d 2c2d 2h2d P*5f 5i6i P*2c 2d2f 2b4d 2f1f 2a3c P*5g 1c1d 5g5f 5e5f 7g6f 1d1e P*5e 1e1f 5e5d R*2g 5d5c+ 4d5c R*8c 2g2i+ P*5i 6a7a 7d7c+ 8a7c 8c7c+ 3b4b N*5d 3c4e P*7b 7a6a 7c6c 6a5b 6c6a 4a3b 5d4b+ 5b4b G*5e N*7f 5e5f 7f6h+ 5h6h N*3f 3g3f 5c2f 6h5h B*4i 5f4e P*5g 6f5g P*5f 4e3d 4i5h+ 6i5h 5f5g+ 5h5g S*3c 3d3c 4b3c N*4e",
    "ending": "投了",
    "black": "天野宗歩",
    "white": "香川栄松"
  },
  {
    "id": "kifu-4c9011bfcc",
    "group": "江戸の名手",
    "label": "天野宗歩の御城将棋",
    "kifuTitle": "嘉永5年（1852年）11月17日 御城将棋",
    "overview": "天野宗歩が江戸城で八代大橋宗珉と指した一局だよ。",
    "rows": [
      [
        "御城将棋",
        "家元の棋士でない宗歩も、強さを認められて御城将棋に出たんだ。"
      ],
      [
        "見どころ",
        "相掛かりの一局。飛車先の歩を伸ばし合うところから、どう戦いが始まるかを見てみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 5c5d 5g5f 7a6b 3i4h 6b5c 2f2e 4a3b 6i7h 8c8d 2e2d 2c2d 2h2d 8d8e 2d2h P*2c 8h2b+ 3a2b 7i8h 5a4a 4h5g 2b3c 8h7g 5c6d 6g6f 3c4d 4i5h 5d5e 5f5e 6d5e P*5f 5e6d 4g4f 7c7d 4f4e 4d3c 5i6i 6a5b 3g3f 8b8d 6i7i 9c9d 7i8h 8a7c 5g6h 8e8f 7g8f B*3i 2h2f 3i6f+ 8f7g 6f5f 3f3e 5f4e 2i3g 4e3e B*5g 8d8e 5g3e 8e3e P*5c 5b5c 5h4g 3e8e 4g5f 5c5b 7f7e 4a3a P*5c 6d5c 7e7d 7c6e 7g6f P*7g 8i7g 6e7g+ 6h7g N*6d 7d7c+ P*7f 7g8f 8e8f 8g8f B*4d R*7a P*5a 7c6c S*7g 7h7g 7f7g+ 8h7g P*7f 7g6g 4d2f 6c5b R*8g P*7g 7f7g+ 6f7g P*7f 6g6f 8g7g+ 6f7e 6d5f 7a5a+ 3a2b 5b5c S*6d",
    "ending": "投了",
    "black": "天野宗歩",
    "white": "八代大橋宗珉"
  },
  {
    "id": "kifu-95a071f687",
    "group": "江戸の名手",
    "label": "宗歩と宗印の御城将棋",
    "kifuTitle": "安政3年（1856年）11月17日 御城将棋",
    "overview": "天野宗歩と、のちの十一世名人、八代伊藤宗印の御城将棋だよ。",
    "rows": [
      [
        "八代伊藤宗印",
        "江戸から明治にかけての棋士で、のちに十一世名人になったよ。"
      ],
      [
        "見どころ",
        "宗歩が亡くなる3年前の一局。111手の勝負を最後まで並べてみよう。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 5c5d 5g5f 7a6b 3i4h 4a3b 6i7h 6b5c 2f2e 5c6d 2e2d 2c2d 2h2d 8b5b 5i6i 5a4a 2d2h P*2c 8h2b+ 3a2b 7i6h 5d5e 5f5e 6d5e P*5d 7c7d B*5c B*4d 5c4d+ 5e4d B*1h 3b4b 4h5g 4a3b 5g5f 6a6b 2h5h 2b3c 6g6f 1c1d 6i7i 8c8d 4i5i 8d8e 1h2g 5b5a 5f4e P*5e 6h6g 8e8f 8g8f 7d7e 7f7e 4d4e 2g4e 3c4d 4e1h S*5f 6g5f 5e5f 5h5f S*5e 5f5h 5e6f P*6g P*7g 8i7g 6f7e 5i6h P*7f 7g6e 7e6d S*5c 6b5c 5d5c+ 4d5c 6e5c+ 6d5c 1h6c+ S*7g P*2d 2c2d P*2e B*3c P*5e 7g7h+ 6h7h G*7g S*4e 5a6a 6c7d 2d2e 4e3d 3c2d S*4f 4b3c 3d3c+ 3b3c S*3e N*8g 7h8g 7g8g 3e2d 3c2d 4f3e 2d3e B*4f 3e4d G*3d",
    "ending": "投了",
    "black": "天野宗歩",
    "white": "八代伊藤宗印"
  },
  {
    "id": "kifu-6c0fc03c52",
    "group": "藤井聡太の奨励会時代",
    "label": "13歳・二段のころ",
    "kifuTitle": "2015年10月18日 奨励会",
    "flip": true,
    "overview": "藤井聡太が13歳、奨励会の二段だったころの一局だよ。",
    "rows": [
      [
        "奨励会",
        "プロの棋士を目指す人の養成機関。四段になるとプロの棋士だよ。"
      ],
      [
        "見どころ",
        "後手の藤井二段が100手で勝った一局。盤は藤井の側を下にしているよ。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 2b8h+ 7i8h 3a2b 3i4h 7a6b 3g3f 6c6d 8h7g 6a5b 5i6h 6b6c 6h7h 6c5d 4h3g 2b3c 2f2e 4c4d 6i6h 5a4b 3g4f 5d4c 3f3e 4b3b 5g5f 4a4b 3e3d 4c3d P*3f 8c8d 4f3e 3d3e 3f3e 8d8e 5f5e 7c7d 9g9f 9c9d 1g1f 8a7c B*5f S*4e 5f7d 9d9e 4g4f 4e4f 3e3d 3c2b 2h4h B*5g 6h5g 4f5g+ 4h3h 7c6e B*7c P*3g 2i3g 8b7b 7c6d+ 6e7g+ 7h7g S*5f 7d8e 5g6g 7g8f P*8d 8e7d 9e9f 9i9f 9a9f S*7c 7b7a P*4c 5b4c N*3e L*7b 3e4c+ 4b4c 7c7b+ 7a7b G*7c 7b4b 8i7g P*7b 7c6c S*9d 6c5b N*8c 5b4b 4c4b 8f9f 9d9e 9f9g 6g7g P*9f N*7e L*8i G*8f",
    "ending": "投了",
    "black": "麻生喜久",
    "white": "藤井聡太"
  },
  {
    "id": "kifu-7198119847",
    "group": "藤井聡太の奨励会時代",
    "label": "三段リーグの初戦",
    "kifuTitle": "2016年4月2日 第59回奨励会三段リーグ 1回戦",
    "overview": "13歳の藤井三段が、はじめての三段リーグで指した最初の一局だよ。",
    "rows": [
      [
        "三段リーグ",
        "半年で18局を指し、上位2人だけが四段（プロ）になれるリーグだよ。"
      ],
      [
        "見どころ",
        "先手の藤井三段が107手で勝った一局だよ。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 8c8d 7i6h 3c3d 6g6f 7a6b 5g5f 5c5d 3i4h 3a4b 4i5h 4a3b 6i7h 5a4a 5i6i 7c7d 5h6g 6a5b 6h7g 4b3c 8h7i 2b3a 3g3f 4c4d 4h3g 3a6d 2g2f 4a3a 6f6e 6d4b 3f3e 3d3e 7i3e 8a7c 3e4f 4d4e 4f6h 6c6d 6e6d 4b6d 2h1h P*6e 4g4f 4e4f 3g4f 6b5c 5f5e 7c8e P*6f 8e7g+ 8i7g P*4e 4f4e 6e6f 6g6f P*6g 7h6g 5b4c 7g6e 5c4d 4e4d 3c4d S*7c 6d7c 6e7c+ 8b4b 6h8f 8d8e 8f4b+ 3b4b 6i7h B*4g P*3b 3a3b P*4e 4d5e P*3c 3b3c 6f5e 5d5e S*4d 4c4d 4e4d S*6i 7h7g S*6f 6g6f G*7h 1h7h 6i7h+ 7g7h R*2h P*6h S*8i 7h8i 2h2i+ 8i8h 4g6i+ R*3e S*3d S*4e 6i7i 8h7g 2i2g N*3g 3d3e G*4c",
    "ending": "投了",
    "black": "藤井聡太",
    "white": "関矢寛之"
  },
  {
    "id": "kifu-8987718607",
    "group": "藤井聡太の奨励会時代",
    "label": "三段リーグの三間飛車戦",
    "kifuTitle": "2016年6月5日 第59回奨励会三段リーグ",
    "flip": true,
    "overview": "三段リーグで、藤井三段が後手で三間飛車を相手にした一局だよ。",
    "rows": [
      [
        "見どころ",
        "先手の山本三段の三間飛車に、藤井三段が挑んだ一局。盤は藤井の側を下にしているよ。"
      ],
      [
        "結果",
        "103手で先手の山本三段が勝ったよ。強い人でも負けることがある、三段リーグの厳しさが分かる一局だね。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 8c8d 2h7h 8d8e 8h7g 3c3d 6g6f 7a6b 7i6h 5a4b 5i4h 4b3b 3i3h 2b3c 6h6g 3b2b 1g1f 1a1b 1f1e 2b1a 6g5f 3a2b 5f4e 8b8d 2i1g 4a3b 1g2e 3c2d 6f6e 6a5a 6i5h 5a4a 7g6f 8d9d 9g9f 4a3a 9f9e 9d7d 2e1c+ 2d1c 1e1d 1c2d 1d1c+ 1b1c P*1d 1c1d 1i1d P*1c 7f7e 7d8d 7e7d 8d7d 7h7d 7c7d L*2f R*6i R*6h 6i7i+ 2f2d 1c1d 4e3d P*3c 3d2c+ 2b2c 2d2c+ 3b2c B*6g S*2b 6h7h 7i6i 5h6h 6i8i 7h7d 8i8g 7d7b+ N*5d 7b6b 5d6f 6g2c+ 2b2c S*2d B*8i 2d2c+ 8i2c+ S*2d S*2b 2d2c+ 2b2c S*2d S*2b P*1c 2a1c B*4b 3a4b 2d2c 2b2c 6b4b S*2a G*3a B*2b 3a2a 1a2a S*3a",
    "ending": "投了",
    "black": "山本博志",
    "white": "藤井聡太"
  },
  {
    "id": "kifu-8324f30ec6",
    "group": "藤井聡太の奨励会時代",
    "label": "14歳・四段昇段の一局",
    "kifuTitle": "2016年9月3日 第59回奨励会三段リーグ 最終日",
    "overview": "三段リーグの最終日、14歳の藤井三段が西山朋佳三段と指した一局だよ。",
    "rows": [
      [
        "四段昇段",
        "この第59回三段リーグで藤井三段は四段に上がり、14歳2か月でプロの棋士になったよ。"
      ],
      [
        "見どころ",
        "先手の藤井三段が111手で勝った一局だよ。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 3c3d 2g2f 5c5d 2f2e 8b5b 3i4h 5d5e 5i6h 2b3c 3g3f 3a4b 4h3g 4b5c 3g4f 5c4d 7i7h 5a6b 7h7g 6b7b 7g6f 7b8b 6h7h 9a9b 4i5h 8b9a 2e2d 2c2d 2i3g 7a8b 4f4e 3d3e 3f3e 3c5a 4e4d 4c4d 2h2f 7c7d 2f4f 5a6b 6f6e 5e5f 5g5f 4a5a 6e7d 6a7b 5f5e P*5g 5h5g 6b8d S*7e 8d6b 4f5f 5b3b 5e5d 5a5b 5g4f 2a3c 3e3d 3c4e 3g4e 4d4e 4f4e 3b4b N*5g S*4h 4e4f N*6d 7e6d 6c6d 5g4e 6b8d N*7e S*4d 8h4d 4b4d 5d5c+ 6d6e P*5d 8d7e 7f7e N*6d 5f8f 4h5g+ B*6a 7b7a 7d8c 8b8c 6a8c+ 5g6g 7h6g B*8e 8f8e S*7f 6g7h 7f8e B*5e 5b5c 4e5c+ P*8b 5e6d P*7c 8c9b 9a9b N*8d 9b8c S*9b 8c8d S*9e 8d9e 9g9f",
    "ending": "投了",
    "black": "藤井聡太",
    "white": "西山朋佳"
  },
  {
    "id": "kifu-9385112f46",
    "group": "タイトル戦",
    "label": "升田幸三の名人奪取",
    "kifuTitle": "1957年7月10日 第16期名人戦 第6局",
    "overview": "升田幸三が大山康晴名人に勝ち、名人を奪った一局だよ。",
    "rows": [
      [
        "三冠",
        "この名人戦に勝って、升田は九段・王将とあわせて当時のタイトルを3つとも持ったんだ。"
      ],
      [
        "見どころ",
        "矢倉の戦いを95手で決めた一局。この七番勝負は升田の4勝2敗だったよ。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "7g7f 8c8d 7i6h 3c3d 6h7g 3a4b 2g2f 7a6b 3i4h 4a3b 6i7h 5a4a 5i6i 7c7d 3g3f 5c5d 4g4f 6c6d 2f2e 4b3c 4h3g 2b3a 3g2f 6d6e 3f3e 3d3e 2f3e 3a5c 2h3h 3c4d 7g6h P*3c 3e4d 5c4d 8h4d 4c4d 3h4h 6a5b 6i7i 8d8e 4f4e 4d4e 4h4e P*4c 4i5i 8e8f 8g8f 8a7c 2e2d 2c2d P*2b 3b2b P*2c 2b2c B*6a 6b5a S*6d B*3d 6d7c 8b8a 4e6e P*6d 6e6d P*6c 6d5d P*5c 5d3d 3c3d 7c7b+ 8a8f N*1e 2c3c P*8g 8f8e P*2b S*3b 2b2a+ 3b2a 7f7e 5b4b P*4d 2a3b 4d4c+ 3b4c N*4e P*8h 4e3c 4b3c B*7f 8h8i+ 7i8i 8e7e 6a4c+ 3c4c 7f4c+",
    "ending": "投了",
    "black": "升田幸三",
    "white": "大山康晴"
  },
  {
    "id": "kifu-818e710600",
    "group": "タイトル戦",
    "label": "羽生善治の名人防衛",
    "kifuTitle": "1996年6月3日 第54期名人戦 第5局",
    "overview": "七冠を持っていた羽生善治名人が、森内俊之八段の挑戦を退けた一局だよ。",
    "rows": [
      [
        "七冠",
        "この年の羽生は、当時の7つのタイトルをすべて持っていたんだ。"
      ],
      [
        "見どころ",
        "相掛かりの一局。先手の羽生名人が107手で勝ち、4勝1敗で名人を守ったよ。"
      ]
    ],
    "sfen": "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
    "usi": "2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 2e2d 2c2d 2h2d P*2c 2d2f 7a7b 9g9f 1c1d 3i3h 6c6d 7g7f 3c3d 2f3f 2b8h+ 7i8h B*2h 3f3d 2a3c 1i1h 7b6c 1g1f 6c5d 1f1e 2h1i+ 1h1g 1i1h B*7g 3a2b 1e1d 1h4e 3d3f 4e3f 3g3f 3c2e 1d1c+ 1a1c 1g1c+ 2b1c L*5f L*4d 5i6i P*3g 2i3g 2e3g+ B*1e 5a5b 1e3g 5d4e 7g6f 6a6b 6i7i 6b6c 8h7g 1c2d 3g2f 6d6e 6f4d 4c4d N*7e 6c6d 2f4d 3b4c 4d2b+ 2d3c 2b2a N*2f 4g4f 2f3h+ 4f4e R*1i L*3i 3h4i 7e8c+ 8b6b S*4a 5b4a 2a4c 1i3i+ 4c3c S*6i 5f5c+ 6i7h+ 7i7h 3i4h G*6h S*6i 7h6i G*5h 6i7h 5h6h 7h8h 6h6g P*6h 6g7g 3c7g S*6f S*4b 6b4b 5c4b 4a4b R*1b",
    "ending": "投了",
    "black": "羽生善治",
    "white": "森内俊之"
  }
]);
