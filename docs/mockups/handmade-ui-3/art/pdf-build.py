import glob,os
F=os.path.abspath('../anti/fonts/zen-kaku-gothic-new/files')
ff=''.join(f"@font-face{{font-family:Z;font-weight:{w};src:url('file://{F}/zen-kaku-gothic-new-japanese-{w}-normal.woff2')}}@font-face{{font-family:ZL;font-weight:{w};src:url('file://{F}/zen-kaku-gothic-new-latin-{w}-normal.woff2')}}" for w in(500,700,900) if os.path.exists(f'{F}/zen-kaku-gothic-new-japanese-{w}-normal.woff2'))
css=ff+'''
@page{size:A4;margin:15mm 15mm 16mm}
*{box-sizing:border-box}body{font:500 10.5pt/1.75 ZL,Z,IPAGothic;color:#1d303f;margin:0}
h1{font-size:25pt;line-height:1.3;margin:0 0 3mm;font-weight:900}h2{font-size:17pt;line-height:1.35;margin:0 0 3mm;padding-bottom:1.5mm;border-bottom:.7mm solid #1d303f;font-weight:900}
h3{font-size:12.5pt;margin:5mm 0 1.5mm;font-weight:700;line-height:1.4}p{margin:0 0 2.5mm}
.pg{break-after:page}.pg:last-child{break-after:auto}
table{border-collapse:collapse;width:100%;margin:1mm 0 3mm}th,td{text-align:left;vertical-align:top;padding:1.6mm 2.4mm;border-bottom:.25mm solid #9fb0bc}th{font-weight:700;border-bottom:.5mm solid #1d303f}td:first-child,th:first-child{white-space:nowrap}
ul,ol{margin:0 0 3mm;padding-left:6mm}li{margin-bottom:1.3mm}img{display:block;width:100%}
code{font:inherit;font-weight:700}b{font-weight:700}
.first{background:#f1a54c;padding:4mm 5mm;margin:4mm 0 5mm}.first b{font-size:13pt}.first p:last-child{margin:0}
.bg{display:grid;grid-template-columns:68mm 1fr;gap:6mm;break-inside:avoid;margin-bottom:4mm}.bg h3{font-size:15pt;margin:0 0 .5mm}.bg .f{font-weight:700;color:#8a4d14;margin-bottom:2mm}.bg dl{margin:0}.bg dt{font-weight:700;font-size:9.5pt;color:#48616f}.bg dd{margin:0 0 1.2mm;line-height:1.5}
.use{grid-column:1/3;display:grid;grid-template-columns:84mm 1fr;gap:6mm;align-items:start;break-inside:avoid}
.two{display:grid;grid-template-columns:1fr 1fr;gap:4mm 6mm}.four{display:grid;grid-template-columns:repeat(4,1fr);gap:4mm}figure{margin:0}figcaption{font-size:9pt;color:#48616f;line-height:1.5;margin-bottom:.8mm}
.sw{display:grid;grid-template-columns:repeat(5,1fr);gap:2.5mm 3mm;font-size:9pt;line-height:1.45}.sw i{display:block;height:9mm;border:.2mm solid #9fb0bc;margin-bottom:.6mm}
.k{color:#d4145f;font-weight:700}.c{color:#007c96;font-weight:700}
'''
fig=lambda c,n,st='':f'<figure style="{st}"><figcaption>{c}</figcaption><img src="img/{n}.jpg"></figure>'
B=[('1','放課後の空き教室（夕方）','bg1-classroom.psd','窓、カーテン、机と椅子、資料の山、本棚、黒板。','ホーム、物語の「教室」','窓を真ん中に。スマホでは、窓がいちばんの目印になります。'),
('2','夜の町','bg2-night.psd','広い夜空、星、月、家の明かり、街灯。','ホームの「星空の山」の代わり、物語の「夜」（99場面。出番がいちばん多い）','空を広めに。人物の頭の上に空が見えるので、星は上のほうにも散らします。'),
('3','会場の壇','bg3-venue.psd','金屏風、幕、照明、客席の椅子。','物語の「会場」（84場面）、大一番の対局','金屏風と壇を真ん中に。上の横長の札は、字を書かずに空けておきます。'),
('4','和室（将棋会館）','bg4-washitsu.psd','畳、障子、床の間、掛け軸、座布団。盤と駒は描きません。','物語の「将棋会館」（25場面）、タイトル戦の対局','床の間を真ん中寄りに。対局では、こちらで暗くして使います。'),
('5','帰り道（夕方）','bg5-street.psd','商店街、シャッター、電柱、夕日。看板に字は書きません。','物語の「帰り道」','道の奥と夕日を真ん中に。左右の店はスマホでは切れるので、ざっくりで足ります。'),
('6','居間（師匠の家・宿）','bg6-room.psd','低い机、湯のみ、窓、棚。','物語の「部屋」','窓を真ん中に。師匠の家にも宿にも見える、ふつうの部屋にします。')]
def bg(b):
    n,t,f,i,u,m=b
    return f'<section class="bg"><img src="img/bg{n}.jpg"><div><h3>背景{n}　{t}</h3><p class="f">{f}</p><dl><dt>入れる物の例</dt><dd>{i}</dd><dt>使う所</dt><dd>{u}</dd><dt>置き方</dt><dd>{m}</dd></dl></div></section>'
C=[('紺','1d303f'),('灰青','2b465b'),('白','fffdf5'),('橙','f1a54c'),('藤','d8d0ff'),('薄い桃','fed4bb'),('肌','fff0e9'),('茶','c8742f'),('濃い紺','142330'),('中の青','3d5c73'),('明るい灰青','5f7f95'),('淡い橙','f8d09a'),('濃い茶','7a4a2c')]
sw=lambda L:'<div class="sw">'+''.join(f'<div><i style="background:#{h}"></i>{n}<br>#{h}</div>' for n,h in L)+'</div>'
P=[]
P.append(f'''<h1>将棋日々　UI素材の指示書</h1><p>SAI2で描く素材の一覧と、描き方です。全部そろえる必要はありません。上から順に、描けた分だけゲームに入れられます。</p>
<div class="first"><p><b>まず「背景1　空き教室」を1枚だけ</b></p><p>描けたら会話に添付してください。ホームと物語に入れた写真を返します。塗りの細かさと明るさをそこで決めてから残りへ進むと、描き直しが減ります。</p></div>
<table><tr><th>順</th><th>描く物</th><th>数</th><th>下敷き</th><th>1つの大きさ</th><th>ページ</th></tr>
<tr><td>1</td><td><b>背景</b>（いちばん効く）</td><td>6</td><td>bg1〜bg6</td><td>2880×2560</td><td>2〜6</td></tr>
<tr><td>2</td><td>題字</td><td>3</td><td>titles.psd</td><td>1500×440</td><td>7</td></tr>
<tr><td>3</td><td>部品（ボタンと枠）</td><td>8</td><td>parts.psd</td><td>下敷きの枠のとおり</td><td>8</td></tr>
<tr><td>4</td><td>アイコン</td><td>12</td><td>icons.psd</td><td>256×256</td><td>9</td></tr>
<tr><td>5</td><td>余裕があれば</td><td>4</td><td>なし</td><td>10ページの表</td><td>10</td></tr></table>
<h3>見本の見方</h3><p>見本は、形・大きさ・置き場所を伝えるためのラフです。絵柄も小物も合わせる必要はありません。なぞっても、消して描き直してもかまいません。</p>
<h3>描かなくてよい物</h3><p>盤と駒、羽音と百花の立ち絵、文章の字、グラフ、星や紙吹雪の動き、対局中の印と矢印。</p>
<h3>どの素材にも共通すること</h3><ul><li>紺を多く使い、橙は明かりなど目を引かせたい所だけにします。</li><li>グラデーションや光沢はなくてかまいません。</li><li>題字のほかは、字を書きません。字はあとからゲームが乗せます。</li></ul>''')
P.append(f'''<h2>背景に共通する描き方</h2><p>1枚の絵を、パソコンとスマホの両方で使います。縦と横を別々に描く必要はありません。</p>{fig('下敷きの枠の見方（背景1の例）','frame','width:148mm;margin:0 auto 4mm')}
<ul><li><span class="k">ピンクの枠がパソコン</span>、<span class="c">水色の枠がスマホ</span>で見える所です。窓や床の間など、場所が分かる物は、2つの枠が重なる真ん中に置きます。</li>
<li>斜線の所には、台詞やボタンが重なります。床だけの、ざっくりした塗りで足ります。</li>
<li>枠の外も、タブレットでは少し見えます。白く残さず、色だけ塗ります。</li>
<li>パソコンのホームでは、右半分にボタンが並びます。細かい物や明るい物を右に寄せすぎないほうが、字が読みやすくなります。</li>
<li>人物と、将棋の盤・駒は描きません。ゲームの絵が上に乗ります。</li>
<li>できれば、空だけを別のレイヤーにして、2枚に分けて書き出します。朝・昼・夜の色をこちらで替えられます。分けなくても使えます。</li></ul>''')
for a in(0,2,4):P.append(f'<h2>背景{a+1}・{a+2}</h2>'+''.join(bg(B[i])+f'<div class="use" style="margin:-2mm 0 6mm">{fig("物語の画面に入れたところ（パソコン）","nv"+str(i+1),"width:84mm")}{fig("スマホ","np"+str(i+1),"width:22mm")}</div>' for i in(a,a+1)))
P.append(f'''<h2>背景だけを替えると、こう変わります</h2><p>いまの画面に見本をはめた写真です。ボタンや字は、まだ替えていません。</p><div class="two">{fig('物語　いま','now-nv')}{fig('物語　背景だけ替えた形','nv1')}{fig('ホーム　いま','now-home')}{fig('ホーム　背景だけ替えた形','new-home')}</div><div class="four" style="margin-top:5mm">{fig('スマホ　いま','now-ph')}{fig('背景だけ','new-ph')}{fig('新しい形のホーム　いま','now-ph2')}{fig('背景だけ','new-ph2')}</div><p style="margin-top:4mm">字が背景に重なって読みにくい所には、組み込むときに、こちらで無地の板を敷きます。</p>''')
P.append(f'''<h2>題字（3つ）</h2><p>「将棋日々」「竜王戦」「名人戦」の3つです。下敷きは<code>titles.psd</code>、1つ1500×440です。</p>{fig('見本（字はフォントの仮置き）','titles','width:150mm;margin:0 auto 4mm')}<ul><li>筆でも、マーカーでも、切り絵の字でもかまいません。</li><li>暗い紺の上に乗せて使います。白や橙など、明るい色で描きます。</li><li>ピンクの枠の中に収めます。右の小さな印と、下の線は、なくてもかまいません。</li></ul>''')
P.append(f'''<h2>部品（8つ）</h2><p>ボタンと枠です。同じ絵を全画面で使い回すので、8つでほとんどの画面に行き渡ります。下敷きは<code>parts.psd</code>です。</p>{fig('見本','parts','width:138mm;margin:0 auto 4mm')}
<table><tr><th>番号</th><th>部品</th><th>大きさ</th><th>使う所</th></tr><tr><td>1・2</td><td>大きいボタン（ふつう・押したとき）</td><td>790×250</td><td>「はじめる」「出場する」</td></tr><tr><td>3・4</td><td>小さい札（ふつう・押したとき）</td><td>430×240</td><td>大会・物語などの入口</td></tr><tr><td>5</td><td>名札</td><td>370×150</td><td>台詞の上の名前</td></tr><tr><td>6・7</td><td>吹き出しのしっぽ・吹き出し</td><td>7は800×340</td><td>相棒の台詞</td></tr><tr><td>8</td><td>大きい窓の枠</td><td>790×600</td><td>結果、選ぶ画面</td></tr></table>
<ul><li>言葉の長さに合わせて、こちらで伸ばします。飾りは四すみ（点線の外）だけに入れ、真ん中は無地か細かいムラにします。</li><li>押したときの絵は、ふつうの絵を少し下げて、少し暗くするくらいで伝わります。</li></ul>''')
P.append(f'''<h2>アイコン（12個）</h2><p>下敷きは<code>icons.psd</code>、1つ256×256です。</p>{fig('見本','icons','width:158mm;margin:0 auto 4mm')}<ul><li>画面では36〜48ピクセルほどに縮みます。細い線は避けて、形だけで分かるように描きます。</li><li>1個だけ替えると浮くので、12個がそろってから入れ替えます。</li><li>描く物は、見本と違ってもかまいません。</li></ul>''')
P.append(f'''<h2>余裕があれば</h2><table><tr><th>描く物</th><th>大きさ</th><th>メモ</th></tr><tr><td>やこび姫の立ち絵</td><td>高さ2000くらい、背景は透明</td><td>いまはドット絵しかなく、手描きの背景の前では絵柄の違いが目立ちます</td></tr><tr><td>竜王戦の山</td><td>2880×2560</td><td>麓から頂上まで。道と段の印はこちらで重ねます</td></tr><tr><td>名人戦の五重塔</td><td>2880×2560</td><td>5つの階の名前はこちらで重ねます</td></tr><tr><td>「勝ち」「負け」の字</td><td>1500×440</td><td>結果の画面に出します</td></tr></table>
<h2 style="margin-top:8mm">SAI2での進め方</h2><ol><li>下敷きのPSDをSAI2で開き、<code>.sai2</code>で保存します。</li><li>「ここに描く」のレイヤーに描きます。レイヤーを足してもかまいません。見本は、薄くしても、消してもかまいません。</li><li>書き出す前に、見本と、名前に「書き出す前に消す」とあるレイヤーを非表示にします。</li><li>PNGで書き出します。題字・部品・アイコンは、<b>背景を透明</b>にします。</li><li>キャンバスの大きさと、枠の位置は変えません。こちらで枠ごとに切り分けます。</li><li>PNGを会話に添付します。元の<code>.sai2</code>は手元に残しておきます。</li></ol>
<h2 style="margin-top:8mm">色見本</h2><p>下敷きにも同じ色が入っていて、スポイトで拾えます。ここにない色も、畳の緑のように、その場所に要るなら足してかまいません。</p><h3 style="margin-top:0">基準の8色</h3>{sw(C[:8])}<h3>背景のために足した5色</h3>{sw(C[8:])}''')
open('g.html','w').write(f'<!doctype html><html lang="ja"><meta charset="utf-8"><title>将棋日々 UI素材の指示書</title><style>{css}</style>'+''.join(f'<div class="pg">{p}</div>' for p in P))
