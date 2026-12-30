"""立ち絵(public/characters/)を基準のドット絵の色に塗り替え、画面の素材を作る。元の絵は変えない。"""
import sys
import numpy as np
from PIL import Image, ImageFilter
SRC=sys.argv[1] if len(sys.argv)>1 else '../../../../public/characters/'
N,S,C,O,L,P,K,B=[tuple(int(h[i:i+2],16) for i in(0,2,4)) for h in('1d303f','2b465b','fffdf5','f1a54c','d8d0ff','fed4bb','fff0e9','c8742f')]
# 部分: (元の色, 塗る色, かげの色か)。かげは網点で刷る
MOMOKA=[((250,170,170),O,0),((240,150,150),O,0),((230,100,100),O,B),((225,130,135),O,B),((235,190,205),O,P),((215,190,210),O,P),
 ((250,240,230),K,0),((250,250,245),C,0),((230,190,188),K,P),((235,205,200),K,P),((205,150,165),L,0),((165,120,140),S,0)]
HANANE=[((230,240,220),C,0),((250,250,240),C,0),((230,230,220),C,0),((210,220,210),C,L),((190,200,190),C,L),((220,230,220),C,0),
 ((250,240,240),K,0),((250,250,250),K,0),((230,200,190),K,P),((235,205,200),K,P),((215,200,140),O,0),((165,145,95),O,B),((245,225,170),O,0)]
WEAR=[((50,80,110),S,0),((50,80,100),S,0),((30,70,90),S,0),((40,70,90),S,0),((40,60,90),S,0),((40,60,80),S,0),((20,40,60),N,0),((30,50,70),N,0),((90,90,90),N,0),((80,80,80),N,0),((60,60,60),N,0),
 ((130,130,130),S,0),((220,220,220),C,0),((235,235,235),C,0),((150,140,70),O,0),((180,160,70),O,0),((120,110,60),O,B),((40,120,180),L,0)]
SC=[((90,110,110),),((80,100,100),),((70,90,90),),((100,120,115),)]
def dots(h,w,p,a=45):
    y,x=np.mgrid[0:h,0:w].astype(float); a=np.deg2rad(a); u=(x*np.cos(a)+y*np.sin(a))/p; v=(-x*np.sin(a)+y*np.cos(a))/p
    return (np.cos(2*np.pi*u)+np.cos(2*np.pi*v))/4+.5
def classes(im,who,smooth=5):
    """色を5bitに丸めた表で一番近い部分を引く。明るい所は、肌(赤が強い)と髪を赤と緑の差で分ける"""
    t=(MOMOKA if who=='momoka' else HANANE)+WEAR+[(q[0],L if who=='momoka' else O,0) for q in SC]
    src=np.array([x[0] for x in t],float); g=np.arange(32)*8+4.; lut=np.stack(np.meshgrid(g,g,g,indexing='ij'),-1).reshape(-1,3)
    lk=(((lut[:,None]-src)**2)*np.array([1.1,1,1.2])).sum(-1).argmin(-1).astype('uint8')
    rgb=np.asarray(im.convert('RGB').filter(ImageFilter.MedianFilter(3))); q=rgb.astype(int)>>3; k=lk[q[...,0]*1024+q[...,1]*32+q[...,2]]
    if who!='momoka':
        b=np.asarray(im.convert('RGB').filter(ImageFilter.GaussianBlur(3)),int); lum=rgb.mean(-1); hi=lum>222; skin=b[...,0]-b[...,1]>=3
        gold=b[...,0]-b[...,2]>=34; k[hi&skin&~gold]=6; k[hi&~skin&~gold]=0; k[hi&gold]=10
    k=np.asarray(Image.fromarray(k).filter(ImageFilter.ModeFilter(smooth))) if smooth else k
    raw=np.asarray(im.convert('RGB'),float); rl=(raw*[.3,.59,.11]).sum(-1)
    near=np.asarray(Image.fromarray(np.uint8(rl)).filter(ImageFilter.MaxFilter(9)),int)   # まわりが明るい所の細い線は、薄めでも線とみなす
    return t,k,(rl<52)|((near>165)&(rl<near*.62)&(rl<125))
def alpha(im): return np.asarray(im.getchannel('A'))>128
def flat(im,who,shade=True):
    t,k,line=classes(im,who); base=np.array([x[1] for x in t],'uint8')[k]
    if shade:
        sh=np.array([x[2] if x[2] else x[1] for x in t],'uint8')[k]; return base,sh,line,alpha(im)
    return base,None,line,alpha(im)
def grain(h,w,seed=2):
    n=np.random.default_rng(seed).normal(0,1,(h,w)); f=np.asarray(Image.fromarray(np.uint8(np.clip(n*40+128,0,255))).filter(ImageFilter.GaussianBlur(1.0)),float); return (f-f.mean())/f.std()
def rgba(rgb,a): return Image.fromarray(np.dstack([rgb,np.uint8(a)*255 if a.dtype==bool else a]).astype('uint8'),'RGBA')
def prnt(im,who,pitch=7,rough=True):
    """版画: 平らな色 + かげは網点。色の版を2pxだけずらす"""
    b,s,line,al=flat(im,who); h,w=al.shape; dn=dots(h,w,pitch)
    m=(b!=s).any(-1)&(dn>.42); o=b.copy(); o[m]=s[m]
    o=np.roll(o,(2,2),(0,1)); al2=al
    if rough: g=grain(h,w); o[(g>2.25)&(o==np.array(S)).all(-1)]=N; o[(g>2.4)&(o==np.array(O)).all(-1)]=P
    o[line&al]=N
    return rgba(o,al2)
def pix(im,who,cols,line_t=.36,face=None,legs=False):
    """ドット: 1升ごとに一番多い色。faceの中(目と口)は、瞳の色と線を優先する"""
    b,s,line,al=flat(im,who); h,w=al.shape; c=w/cols; rows=int(h/c); out=np.zeros((rows,cols,4),'uint8')
    pal=[N,S,C,O,L,P,K,B]; idx=np.zeros((h,w),int)
    for i,q in enumerate(pal): idx[(s==np.array(q)).all(-1)]=i
    hl=(b==np.array(O)).all(-1)&(s==np.array(P)).all(-1)&(who=='momoka')
    ed=[int(i*c) for i in range(max(rows,cols)+1)]
    for y in range(rows):
        for x in range(cols):
            sl=np.s_[ed[y]:ed[y+1],ed[x]:ed[x+1]]; A=al[sl]
            if A.mean()<.5: continue
            I=idx[sl][A]; Lk=line[sl][A]; n=np.bincount(I[~Lk],minlength=8).astype(float); f=face and face[0]<=x<face[2] and face[1]<=y<face[3]
            if f:
                e=(hl[sl][A]&~Lk).sum(); n[5]-=e; n[4]+=e; n[[3,7,4,1]]*=2.2
            v=N if Lk.mean()>(.24 if f else line_t) else pal[n.argmax()]
            if legs and y>rows*.6 and v==N: v=S
            out[y,x,:3]=v; out[y,x,3]=255
    # 1つだけ浮いた点を、まわりの色で消す(目のまわりは残す)
    for y in range(1,rows-1):
        for x in range(1,cols-1):
            if face and face[0]<=x<face[2] and face[1]<=y<face[3] or not out[y,x,3]: continue
            v=[tuple(out[y+a,x+b]) for a,b in((-1,0),(1,0),(0,-1),(0,1))]
            if tuple(out[y,x]) not in v and max(v.count(q) for q in v)>=3: out[y,x]=max(v,key=v.count)
    return Image.fromarray(out,'RGBA')
def lines(im,who,col=C):
    b,s,line,al=flat(im,who); e=np.zeros_like(line);
    for ax in(0,1): e|=(np.roll(b,1,ax)!=b).any(-1)
    ed=al&~np.asarray(Image.fromarray(np.uint8(al)*255).filter(ImageFilter.MinFilter(5)),bool)
    m=(line&al)|ed; o=np.zeros(b.shape,'uint8')+np.array(col,'uint8'); return rgba(o,m)
def sil(im,col=S): al=alpha(im); return rgba(np.zeros(al.shape+(3,),'uint8')+np.array(col,'uint8'),al)
def sticker(im,r=9,col=C):
    """切り抜き: まわりに厚い縁"""
    w,h=im.size; q=Image.new('RGBA',(w+4*r,h+4*r)); q.paste(im,(2*r,2*r)); a=q.getchannel('A')
    for _ in range(r//2): a=a.filter(ImageFilter.MaxFilter(5))
    a=a.filter(ImageFilter.GaussianBlur(3)).point(lambda v:255 if v>127 else 0); o=Image.new('RGBA',q.size,col+(255,)); o.putalpha(a); o.alpha_composite(q); return o
def load(f,box=None,scale=1):
    i=Image.open(SRC+f+'.webp').convert('RGBA'); i=i.crop(box) if box else i
    return i.resize((round(i.width*scale),round(i.height*scale)),Image.LANCZOS) if scale!=1 else i
if __name__=='__main__':
    import os; from concurrent.futures import ProcessPoolExecutor as X
    M='sakurano-momoka'; F=(20,26,52,43); FM=(26,28,44,44)
    J=[('p-hanane',lambda:prnt(load('hanane-smile',(0,0,662,1500),1.5),'hanane',10)),('p-momoka',lambda:prnt(load(M,(0,0,800,1600),1.5),'momoka',10)),
     ('p-eye-hanane',lambda:prnt(load('hanane',(105,150,565,330),2),'hanane',10)),('p-eye-momoka',lambda:prnt(load(M,(125,215,585,395),2),'momoka',10)),
     ('p-line-hanane',lambda:lines(load('hanane-smile',(0,0,662,1500),1.5),'hanane')),('p-line-momoka',lambda:lines(load(M,(0,0,800,1600),1.5),'momoka')),
     ('p-sil-hanane',lambda:sil(load('hanane-smile',(0,0,662,1500)))),('p-sil-momoka',lambda:sil(load(M,(0,0,800,1600)))),
     ('p-stick-momoka',lambda:sticker(prnt(load(M,(60,20,640,560),1.2),'momoka',9),12)),('p-stick-hanane',lambda:sticker(prnt(load('hanane-smile',(90,0,570,480),1.2),'hanane',9),12)),
     ('p-scarf',lambda:prnt(load('hanane-smile',(190,440,480,800),2),'hanane',10)),('p-button',lambda:prnt(load(M,(328,601,378,651),4),'momoka',10,False)),
     ('p-fist',lambda:prnt(load(M,(360,500,560,680),2),'momoka',10)),('p-worried',lambda:prnt(load(M+'-worried',(60,20,640,560),1.2),'momoka',9)),
     ('d-hanane',lambda:pix(load('hanane-smile',(60,0,600,1100)),'hanane',64,face=F)),('d-momoka',lambda:pix(load(M,(80,0,720,1300)),'momoka',64,face=FM)),
     ('d-eye-hanane',lambda:pix(load('hanane',(105,150,565,330),2),'hanane',78,.62,face=(14,14,56,21))),('d-eye-momoka',lambda:pix(load(M,(125,215,585,395),2),'momoka',78,.62,face=(12,16,64,23))),
     ('d-mini-hanane',lambda:pix(load('hanane-smile'),'hanane',46,face=(16,12,31,26),legs=True)),('d-mini-momoka',lambda:pix(load(M),'momoka',56,face=(20,16,36,28),legs=True)),
     ('d-face-hanane',lambda:pix(load('hanane-smile',(90,0,570,480)),'hanane',40,face=(8,16,34,30))),('d-face-momoka',lambda:pix(load(M,(110,30,590,510)),'momoka',40,face=(16,20,29,30)))]
    def run(i): J[i][1]().save(J[i][0]+'.png')
    import multiprocessing as mp; mp.set_start_method("fork",force=True)
    with X(4) as x: list(x.map(run,range(len(J))))
    # 背景の網点の駒と、版のかすれ
    from PIL import ImageDraw
    w,h=900,1300; i=Image.new('L',(w,h),0); ImageDraw.Draw(i).polygon([(w*.46,0),(w*.82,h*.13),(w,h),(0,h),(w*.12,h*.15)],fill=255)
    m=(np.asarray(i)>128)&(dots(h,w,16)<np.linspace(.62,.2,h)[:,None]+.05); rgba(np.zeros((h,w,3),'uint8')+np.array(S,'uint8'),m).save('koma.png')
    g=grain(600,600,7); q=np.zeros((600,600,4),'uint8'); q[...,3]=np.where(g>2.2,60,np.where(g>1.8,180,255)); Image.fromarray(q).save('ink.png')
    # 百花の髪の色ちがい
    for n,(a,b,c) in {'peach':(P,O,C),'pink':((250,170,170),(230,110,110),P)}.items():
        keep=MOMOKA[:6]; MOMOKA[:6]=[(q[0],a,(c if i>3 else b if q[2]==B else 0)) for i,q in enumerate(keep)]
        prnt(load(M,(60,20,640,700),1.2),'momoka',9).save(f'hair-{n}.png'); MOMOKA[:6]=keep
    prnt(load(M,(60,20,640,700),1.2),'momoka',9).save('hair-orange.png')
    # 手直し: 羽音の口(細い線なので自動では消える)
    q=Image.open('d-hanane.png'); [q.putpixel((x,38),B+(255,)) for x in range(31,35)]; q.save('d-hanane.png')
