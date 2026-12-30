# 題字・部品・アイコンの下敷き。見本の層と枠の層を別々のSVGで書き出す。
import random
N,S,I,A,V,P,B,SL='#1d303f','#2b465b','#fffdf5','#f1a54c','#d8d0ff','#fed4bb','#c8742f','#5f7f95'
G='#ff9ec4'; r=random.Random(7)
def cut(x,y,w,h,f,j=9,**k):  # 手で切った紙: 辺を少し曲げる
    pts=[(x,y),(x+w*.3,y),(x+w*.7,y),(x+w,y),(x+w,y+h),(x+w*.6,y+h),(x+w*.25,y+h),(x,y+h)]
    d='M'+'L'.join(f'{a+r.uniform(-j,j)*.6:.0f} {b+r.uniform(-j,j):.0f}' for a,b in pts)+'Z';return f'<path d="{d}" fill="{f}"/>'
FX='<filter id="h" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="9" xChannelSelector="R" yChannelSelector="G"/></filter>'
def out(name,w,h,sample,guide):
    for k,b in(('sample',f'<g filter="url(#h)">{sample}</g>'),('guide',guide)):
        open(f'sheets/{name}-{k}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{FX}</defs>{b}</svg>')
def slot(x,y,w,h,label,corner=0):
    s=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="{G}" stroke-width="3"/><text x="{x}" y="{y-14}" font-family="IPAGothic" font-size="30" fill="{G}">{label}</text>'
    if corner:
        for a in(x+corner,x+w-corner):s+=f'<path d="M{a} {y}V{y+h}" stroke="{G}" stroke-width="2" stroke-dasharray="10 9"/>'
        for a in(y+corner,y+h-corner):s+=f'<path d="M{x} {a}H{x+w}" stroke="{G}" stroke-width="2" stroke-dasharray="10 9"/>'
    return s
def parts():
    s=g=''
    s+=cut(80,110,750,190,B)+cut(80,90,750,190,A);g+=slot(60,70,790,250,'1 大きいボタン・ふつう（790×250）',70)
    s+=cut(950,120,750,186,'#dc8f38');g+=slot(930,70,790,250,'2 大きいボタン・押したとき（790×250）',70)
    s+=cut(80,420,390,180,N)+cut(80,400,390,180,S);g+=slot(60,385,430,240,'3 小さい札・ふつう（430×240）',60)
    s+=cut(580,426,390,176,'#233a4c');g+=slot(560,385,430,240,'4 小さい札・押したとき',60)
    s+=cut(1080,430,330,96,A,6);g+=slot(1060,400,370,150,'5 名札（370×150）',46)
    s+=f'<path d="M1530 440L1640 436L1590 548Z" fill="{I}"/>';g+=slot(1500,400,190,170,'6 吹き出しのしっぽ')
    s+=cut(80,720,760,300,I);g+=slot(60,700,800,340,'7 吹き出し・紙の札（800×340）',70)
    x,y=950,720;s+=cut(x,y,750,560,S)+cut(x+24,y+24,702,512,I,7)
    for a,b in((x+58,y+58),(x+692,y+58),(x+58,y+502),(x+692,y+502)):s+=f'<circle cx="{a}" cy="{b}" r="13" fill="{A}"/>'
    g+=slot(930,700,790,600,'8 大きい窓の枠（790×600）',110)
    g+=f'<text x="60" y="1130" font-family="IPAGothic" font-size="30" fill="{G}">四すみ（点線の外）は伸びない。飾りはここだけ。</text><text x="60" y="1180" font-family="IPAGothic" font-size="30" fill="{G}">まん中は伸びるので、無地か細かいムラだけ。</text><text x="60" y="1230" font-family="IPAGothic" font-size="30" fill="{G}">字は書かない（あとからゲームの字が乗る）。</text>'
    out('parts',1780,1360,s,g)
ICON=[('大会','優勝カップ',f'<path d="M70 48H186V104Q186 156 128 160Q70 156 70 104Z" fill="{A}"/><path d="M70 64H36Q36 120 82 126M186 64H220Q220 120 174 126" fill="none" stroke="{A}" stroke-width="14"/><path d="M116 158H140V188H116Z" fill="{B}"/><path d="M84 188H172V214H84Z" fill="{I}"/>'),
('棋士の道','旗のある坂道',f'<path d="M28 214H92V172H140V130H188V92H230V214Z" fill="{A}"/><path d="M200 92V30" stroke="{I}" stroke-width="10"/><path d="M204 32L160 48L204 66Z" fill="{I}"/>'),
('物語','開いた本',f'<path d="M128 70Q80 40 26 58V196Q80 178 128 206Z" fill="{I}"/><path d="M128 70Q176 40 230 58V196Q176 178 128 206Z" fill="{V}"/><path d="M50 92Q82 84 108 98M50 124Q82 116 108 130M150 98Q176 84 206 92" fill="none" stroke="{N}" stroke-width="8"/>'),
('自由対局','向かい合う駒2つ',f'<path d="M76 60L118 84L128 176H24L34 84Z" fill="{A}"/><path d="M180 200L138 176L128 84H232L222 176Z" fill="{I}"/>'),
('将棋教室','黒板とチョーク',f'<path d="M26 50H230V178H26Z" fill="{B}"/><path d="M42 66H214V162H42Z" fill="{S}"/><path d="M62 94H150M62 124H120" stroke="{I}" stroke-width="10"/><path d="M152 186H206V204H152Z" fill="{I}"/>'),
('問題集','はてなの付いた紙',f'<path d="M56 28H176L206 60V226H56Z" fill="{I}"/><path d="M98 100Q100 68 132 70Q166 74 160 104Q156 124 132 134V154" fill="none" stroke="{B}" stroke-width="16"/><circle cx="132" cy="184" r="11" fill="{B}"/>'),
('終盤戦','対局時計',f'<path d="M22 84H234V206H22Z" fill="{A}"/><circle cx="78" cy="146" r="42" fill="{I}"/><circle cx="178" cy="146" r="42" fill="{I}"/><path d="M78 146V116M178 146L200 128" stroke="{N}" stroke-width="9"/><path d="M58 60H98V84H58Z" fill="{I}"/><path d="M158 72H198V84H158Z" fill="{I}"/>'),
('脳トレ','ひらめきの電球',f'<path d="M128 26Q200 30 200 100Q198 138 162 164V184H94V164Q58 138 56 100Q56 30 128 26Z" fill="{A}"/><path d="M96 192H160V206H96ZM106 214H150V228H106Z" fill="{I}"/><path d="M102 108L128 128L154 108" fill="none" stroke="{N}" stroke-width="9"/>'),
('図鑑','しおりの付いた厚い本',f'<path d="M52 36H196V216H52Z" fill="{A}"/><path d="M52 190H196V216H52Z" fill="{I}"/><path d="M52 36H76V216H52Z" fill="{B}"/><path d="M146 36H176V110L161 94L146 110Z" fill="{V}"/>'),
('研究','虫めがね',f'<circle cx="108" cy="106" r="66" fill="{V}"/><circle cx="108" cy="106" r="66" fill="none" stroke="{I}" stroke-width="18"/><path d="M158 156L216 214" stroke="{A}" stroke-width="30"/>'),
('ノート','リングノートと鉛筆',f'<path d="M50 40H182V218H50Z" fill="{I}"/><path d="M34 64H66M34 100H66M34 136H66M34 172H66" stroke="{SL}" stroke-width="11"/><path d="M204 36L228 60L150 158L120 170L128 138Z" fill="{A}"/>'),
('ホーム','家か校舎',f'<path d="M128 30L228 116H28Z" fill="{A}"/><path d="M52 116H204V216H52Z" fill="{I}"/><path d="M106 150H150V216H106Z" fill="{B}"/>')]
def icons():
    s=g=''
    for i,(n,d,b) in enumerate(ICON):
        x,y=60+(i%4)*330,90+(i//4)*380;s+=f'<g transform="translate({x} {y})">{b}</g>';g+=slot(x,y,256,256,f'{i+1} {n}')+f'<text x="{x}" y="{y+290}" font-family="IPAGothic" font-size="24" fill="{G}">{d}</text>'
    out('icons',1366,1200,s,g)
def titles():
    def t(x,y,size,fam,body,sp=0):return f'<text x="{x}" y="{y}" font-family="{fam}" font-size="{size}" letter-spacing="{sp}" fill="{I}">{body}</text>'
    s=t(120,420,330,'Yuji',f'将棋<tspan fill="{A}">日々</tspan>',8)+f'<path d="M140 486Q700 446 1440 474L1436 488Q700 466 142 500Z" fill="{A}"/>'
    s+=t(110,960,330,'Yuji','竜王戦',14)+f'<path d="M1190 700h150v150h-150z" fill="{B}"/>'+f'<text x="1210" y="812" font-family="Yuji" font-size="110" fill="{I}">竜</text>'
    s+=t(110,1500,330,'Yuji','名人戦',14)+f'<path d="M1190 1240h150v150h-150z" fill="{SL}"/>'+f'<text x="1210" y="1352" font-family="Yuji" font-size="110" fill="{I}">名</text>'
    g=slot(60,90,1500,440,'1 将棋日々（1500×440）')+slot(60,630,1500,440,'2 竜王戦（1500×440）')+slot(60,1170,1500,440,'3 名人戦（1500×440）')
    out('titles',1620,1670,s,g)
parts();icons();titles()
