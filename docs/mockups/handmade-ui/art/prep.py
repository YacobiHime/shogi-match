# 立ち絵と駒を、2色刷り(リソグラフ)の版に分ける。dpr2の実寸で作る。
import numpy as np
from PIL import Image, ImageFilter
R='../../../../public/'
def dots(shape,pitch,ang):
    h,w=shape; y,x=np.mgrid[0:h,0:w].astype(float); a=np.deg2rad(ang)
    u=(x*np.cos(a)+y*np.sin(a))/pitch; v=(-x*np.sin(a)+y*np.cos(a))/pitch
    return (np.cos(2*np.pi*u)+np.cos(2*np.pi*v))/4+.5
rng=np.random.default_rng(3)
def grain(shape,amt):
    n=rng.normal(0,1,shape); n=np.asarray(Image.fromarray(((n-n.min())/np.ptp(n)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8)),float); n=(n-n.mean())/n.std(); return n*amt
def riso(im,ink1,ink2,name,pitch=6,solid=.62,shift=(3,2)):
    a=np.asarray(im.convert('RGBA'),float)/255; rgb,al=a[...,:3],a[...,3]
    lum=(rgb*[.3,.59,.11]).sum(-1); r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    dark=np.clip((.93-lum)/.80,0,1); warm=np.clip((r-(g+b)/2)*1.55,0,1)
    # 暖かい色は2色目の版が受け持つので、1色目の版から引く
    k=np.clip(dark-warm*.55,0,1); k=np.clip(k*1.12,0,1)
    d1=dots(k.shape,pitch,45); d2=dots(k.shape,pitch,75)
    p1=np.where(k>solid,1,(k>d1*.98+.02).astype(float))*(al>.5)
    p2=np.where(warm>.75,1,(warm>d2*.98+.02).astype(float))*(al>.5)
    p1=p1*(grain(k.shape,1)>-2.1); p2=p2*(grain(k.shape,1)>-1.9)
    def lay(p,ink):
        o=np.zeros(p.shape+(4,),'uint8'); o[...,:3]=ink; o[...,3]=(p*255).astype('uint8'); return Image.fromarray(o)
    lay(p1,ink1).save(name+'-1.png'); lay(np.roll(p2,shift,(0,1)),ink2).save(name+'-2.png')
    m=np.zeros(p1.shape+(4,),'uint8'); m[...,:3]=255; m[...,3]=((al>.5)*255).astype('uint8'); Image.fromarray(m).save(name+'-m.png')
INK1=(28,44,112); INK2=(255,84,66)
def load(f,h): i=Image.open(R+f).convert('RGBA'); return i.resize((round(i.width*h/i.height),h),Image.LANCZOS)
if __name__=='__main__':
    riso(load('characters/sakurano-momoka.webp',2325),INK1,INK2,'r-momoka')
    riso(load('characters/sakurano-momoka.webp',2325).crop((120,60,560,560)).resize((352,400),Image.LANCZOS),INK1,INK2,'r-momoka-face',pitch=5)
    riso(load('characters/hanane-smile.webp',2325),INK1,INK2,'r-hanane')
