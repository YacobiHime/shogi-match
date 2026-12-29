from PIL import Image, ImageDraw, ImageFont
from cut import N,S,C,O,L,P,K,B
FJ=ImageFont.truetype('fus.ttf',12); FL=ImageFont.truetype('fusl.ttf',12)
import functools
@functools.lru_cache(None)
def big(c,n):
    """太いゴシックをn段のドットに直す(今日の対局の札と同じ作り方)"""
    f=ImageFont.truetype('zkl.ttf' if ord(c)<127 else 'zk.ttf',n*8); top=ImageFont.truetype('zk.ttf',n*8).getbbox('国')[1]
    w=round(f.getlength(c)/8); q=Image.new('L',(w*8,(n+3)*8),0); ImageDraw.Draw(q).text((0,8-top),c,font=f,fill=255)
    return q.resize((w,n+3),Image.BOX).point(lambda v:255 if v>122 else 0)
def mask(t,f):
    if isinstance(f,int):
        g=[big(c,f) for c in t]; m=Image.new('L',(sum(q.width for q in g)+4,f+7),0); x=0
        for q in g: m.paste(q,(x,3)); x+=q.width
        return m
    fs=f; w=0; g=[]
    for c in t: u=fs[1] if ord(c)<127 else fs[0]; g.append((c,u,w)); w+=round(u.getlength(c))
    m=Image.new('L',(w+4,40),0); d=ImageDraw.Draw(m); d.fontmode='1'
    for c,u,x in g: d.text((x,4),c,font=u,fill=255)
    return m
class G:
    def __init__(s,w,h,c=N): s.i=Image.new('RGB',(w,h),c)
    def r(s,x,y,w,h,c): ImageDraw.Draw(s.i).rectangle((x,y,x+w-1,y+h-1),fill=c)
    def t(s,x,y,t,c,k=3,f=None,sp=0):
        """字。kは1ドットのpx。fを省くと12ドットの小さい字"""
        for ch in ([t] if not sp else t):
            m=mask(ch,f or (FJ,FL)); b=m.getbbox(); m=m.crop((0,b[1],m.width,b[3])) if not f and False else m; q=m.resize((m.width*k,m.height*k),0); s.i.paste(Image.new('RGB',q.size,c),(x,y-4*k),q); x+=(m.width-4)*k+sp
        return x
    def v(s,x,y,t,c,k=3,f=None,step=None):
        for ch in t:
            if ch=='、' : s.t(x+6*k,y-6*k,ch,c,k,f)
            elif ch=='。': s.t(x+6*k,y-6*k,ch,c,k,f)
            elif ch=='ー': s.r(x+5*k,y+k,2*k,10*k,c)
            else: s.t(x,y,ch,c,k,f)
            y+=step or 14*k
    def p(s,f,x,y,k,box=None):
        q=Image.open(f+'.png'); q=q.crop(box) if box else q; q=q.resize((q.width*k,q.height*k),0); s.i.paste(q,(x,y),q)
    def slab(s,x,y,w,h,c,k=10,n=2):
        """段々の角の板"""
        for i in range(n): s.r(x+(n-i)*k,y+i*k,w-2*(n-i)*k,h-2*i*k,c)
        s.r(x,y+n*k,w,h-2*n*k,c)
    def star(s,x,y,k,c,a=3,b=None):
        """基準の絵と同じ十字の星。aは腕の長さ"""
        b=b or a+1; s.r(x-k*b//1*0-a*k,y,(2*a+1)*k,k,c); s.r(x,y-b*k,k,(2*b+1)*k,c)
        if a>2: s.r(x-k,y-k,3*k,3*k,c)
    def dot(s,x,y,k,c): s.r(x,y,k,k,c)
    def arrow(s,x,y,k,c):
        for i in range(5): s.r(x+i*k,y+i*k,k,(9-2*i)*k,c)
    def cuff(s,x,y,w,k=5): s.r(x,y,w,k,C); s.r(x,y+2*k,w,k,C)
def tabs(g,y,w,cur,x0=30,k=3):
    names=['あそぶ','まなぶ','ホーム','しらべる','ノート']; ws=[len(n)*12*k for n in names]; gap=(w-2*x0-sum(ws))/4; x=x0
    for n,q in zip(names,ws):
        on=n==cur; g.t(int(x),y,n,C if on else L,k); 
        if on: g.cuff(int(x),y+17*k,q)
        x+=q+gap
def home():
    g=G(780,1688)
    g.t(36,46,'将棋日々',C,4,22); g.t(440,46,'やこび',C); g.t(440,92,'24級',O)
    for i in range(3): g.r(676,56+i*20,68,8,C)
    for x,y,c,a in((90,820,C,3),(712,250,O,1),(60,250,O,1),(230,1010,C,1)): g.star(x,y,10,c,a)
    for x,y,c in((40,640,L),(180,700,O),(730,420,C),(250,180,L),(700,640,O),(130,940,O)): g.dot(x,y,10,c)
    g.p('d-hanane',168,200,10)
    g.v(176,300,'ねえ、',C); g.v(112,342,'一局どうかな。',C)
    g.r(0,1080,780,608,N); g.slab(-20,1070,820,250,O); g.t(36,1118,'はじめての対局',N,4,25); g.t(40,1246,'24級くらいの相手と指す',N); g.arrow(680,1226,8,N)
    g.slab(20,1350,420,170,S); g.t(56,1386,'大会',C,4,24); g.t(56,1482-6,'あと2歩',O) if 0 else None
    g.t(286,1386,'あと2歩',C); g.star(306,1466,5,O,3); g.star(356,1466,5,L,1); g.star(396,1466,5,L,1)
    g.slab(460,1350,300,170,S); g.t(514,1386,'物語',L,4,24)
    tabs(g,1570,780,'ホーム'); return g.i
def match():
    g=G(780,1688); g.t(28,42,'CPU',C,4,20); g.t(190,56,'Lv.1 24級くらい',C)
    g.slab(560,24,96,96,S); g.t(590,54,'礼',C)
    for i in range(3): g.r(680,50+i*20,68,8,C)
    b=Image.open('board.png'); g.i.paste(b,(14,150))
    g.slab(-20,986,420,96,O); g.t(28,1004,'あなたの番',N,3,22); g.t(452,1016,'やこび',C); g.t(590,1016,'24級',O)
    for x,y,c,a in((716,1140,O,1),(330,1130,C,1)): g.star(x,y,10,c,a)
    g.p('d-momoka',-20,1104,7,(0,0,64,56))
    g.t(420,1190,'すぐ隣で',C); g.t(420,1238,'応援してる',C); g.t(420,1286,'からね！',C)
    g.t(420,1372,'戦法・囲いを選ぶ',L); g.r(420,1418,8*36,5,L)
    g.r(0,1490,780,200,N)
    g.slab(20,1496,280,166,S); g.t(46,1516,'閃き',C,4,20); g.t(212,1602,'3回',O)
    g.slab(316,1496,264,166,S); g.t(338,1522,'待った',C,3,22); g.t(500,1612,'3回',O)
    g.slab(596,1496,164,166,S); g.t(624,1534,'補助',C,3,18)
    return g.i
def ryuo():
    g=G(780,1688)
    for i in range(3): g.r(676,56+i*20,68,8,C)
    g.arrow(40,40,6,C) if 0 else None
    g.t(36,46,'竜王戦',C,4,24); g.t(390,48,'6組',O); g.t(390,94,'準決勝',C)
    g.r(0,190,780,300,S); g.p('d-eye-hanane',0,190,10); g.r(0,490,780,20,N)
    g.t(36,526,'天鷺羽音',C,4,20); g.t(400,560,'四段',L); 
    # 山の道: 星をたどる
    pts=[(110,1010),(240,950),(380,890),(520,810),(660,730)]
    for (a,b),(c,d) in zip(pts,pts[1:]):
        for j in range(1,5): g.dot(int(a+(c-a)*j/5)//10*10,int(b+(d-b)*j/5)//10*10,10,S)
    lab=['1回戦','2回戦','準々決勝','準決勝','決勝']
    for i,(x,y) in enumerate(pts):
        if i<3: g.star(x,y,10,C,1)
        elif i==3: g.star(x,y,10,O,3)
        else: g.star(x,y,10,L,1)
    g.t(60,1050,'1回戦',L); g.t(540,860,'いまここ',O); g.t(624,644,'決勝',L)
    g.p('d-face-momoka',10,1150,6,(0,0,40,40))
    g.t(280,1180,'大きな舞台だね！',C); g.t(280,1228,'深呼吸して、',C); g.t(280,1276,'いつもの調子でいこう！',C)
    g.r(0,1390,780,30,N)
    g.slab(0,1400,800,170,O); g.t(36,1432,'対局へ',N,4,26); g.arrow(660,1442,9,N)
    g.t(40,1606,'相手をくわしく見る',L); g.t(560,1606,'棄権する',L)
    return g.i
def pc():
    g=G(1366,768); g.t(30,34,'将棋日々',C,3,20); g.t(34,128,'やこび',C,2); g.t(120,128,'24級',O,2)
    for i in range(3): g.r(1290,40+i*13,46,6,C)
    for x,y,c,a in((250,560,C,3),(860,170,O,1),(120,360,O,1),(1180,250,C,1),(60,640,C,1),(700,480,L,1)): g.star(x,y,6,c,a)
    for x,y,c in((210,250,L),(330,140,C),(740,300,O),(900,80,L),(1100,130,O),(180,470,O),(60,520,L)): g.dot(x,y,6,c)
    g.p('d-hanane',270,60,7); g.r(0,768,1366,1,N)
    g.v(724,96,'ねえ、',C,3); g.v(664,132,'一局どうかな。',C,3)
    g.slab(790,300,600,196,O,6); g.t(826,326,'はじめての対局',N,3,24); g.t(830,440,'24級くらいの相手と指す',N,2); g.arrow(1290,420,6,N)
    g.slab(790,514,320,120,S,6); g.t(820,540,'大会',C,3,22); g.t(980,534,'あと2歩',C,2); g.star(996,590,4,O,3); g.star(1032,590,4,L,1); g.star(1060,590,4,L,1)
    g.slab(1126,514,264,120,S,6); g.t(1160,540,'物語',L,3,22)
    x=800
    for n in('あそぶ','まなぶ','ホーム','しらべる','ノート'):
        g.t(x,672,n,C if n=='ホーム' else L,2)
        if n=='ホーム': g.cuff(x,706,72,4)
        x+=len(n)*24+38
    return g.i
if __name__=='__main__':
    for n,f in(('home',home),('match',match),('ryuo',ryuo),('pc',pc)): q=f(); (q.resize((2732,1536),0) if n=='pc' else q).save(f'D-{n}.png')
    a=[Image.open(f'D-{n}.png') for n in('home','match','ryuo')]; s=Image.new('RGB',(2420,1688),'#888')
    for i,q in enumerate(a): s.paste(q,(i*820,0))
    s.save('D.png')
