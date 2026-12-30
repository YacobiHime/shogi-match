# 背景の枠の層(どの大きさで、どこまで見えるか)
G='#ff2e88';C='#00b7d8'
def t(x,y,s,c=G,z=40):return f'<text x="{x}" y="{y}" font-family="IPAGothic" font-size="{z}" fill="{c}" stroke="#fff" stroke-width="9" paint-order="stroke">{s}</text>'
def box(x,y,w,h,c,d=''):return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="#fff" stroke-width="13"/><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="{c}" stroke-width="7" {d}/>'
b=f'<defs><pattern id="s" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V36" stroke="{C}" stroke-width="7" opacity=".55"/></pattern><pattern id="u" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path d="M0 0V36" stroke="{G}" stroke-width="7" opacity=".5"/></pattern></defs>'
b+='<rect x="852" y="1570" width="1176" height="986" fill="url(#s)"/><rect x="4" y="1610" width="2872" height="476" fill="url(#u)"/>'
b+=box(4,470,2872,1620,G)+box(848,4,1184,2552,C)
b+=t(40,530,'ピンクの枠: パソコンで見える所')+t(880,64,'水色の枠: スマホで見える所',C)
b+=t(40,1670,'ピンクの斜線: 物語の文が重なる')+t(880,2200,'水色の斜線: 台詞とボタンが重なる',C)
b+=t(880,130,'物語では、この高さに2人の頭が来る（すきまと上だけ見える）',C,32)
b+=t(40,60,'枠の外も、タブレットでは少し見える',G,32)+t(40,104,'→ ざっくりでよいので塗る',G,32)
open('bg/guide/bg.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="2880" height="2560" viewBox="0 0 2880 2560">{b}</svg>')
