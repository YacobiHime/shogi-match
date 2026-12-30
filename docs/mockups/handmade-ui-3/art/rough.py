# 背景の構図の見本(ラフ)。3Dの箱を1点透視で投影し、色の層と線の層をSVGで書き出す。
import math,random
W,H=2880,2560; VX,VY,F,EYE=1440,1150,1900,1.3
N,S,I,A,V,P,K,B='#1d303f','#2b465b','#fffdf5','#f1a54c','#d8d0ff','#fed4bb','#fff0e9','#c8742f'
DN,SL,PA,DB,MS='#142330','#5f7f95','#f8d09a','#7a4a2c','#3d5c73'
class C:
    def __init__(s,seed=1): s.f=[];s.l=[];s.m=[];s.r=random.Random(seed)
    def p(s,x,y,z): z=max(z,.35);return(VX+F*x/z,VY-F*(y-EYE)/z)
    def raw(s,pts,fill=None,line=True,w=5,o=1,close=True,hide=False):
        d='M'+'L'.join(f'{a:.0f} {b:.0f}' for a,b in pts)+('Z' if close else '')
        if fill: s.f.append(f'<path d="{d}" fill="{fill}" opacity="{o}"/>')
        if line: s.m.append(f'<path d="{d}" fill="{"#fff" if fill and o==1 else "none"}" stroke="#000" stroke-width="{w}"/>')
        elif fill and o==1 and hide: s.m.append(f'<path d="{d}" fill="#fff"/>')
    def q(s,pts,fill=None,**k): s.raw([s.p(*a) for a in pts],fill,**k)
    def back(s,x0,x1,y0,y1,z,fill,**k): s.q([(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)],fill,**k)
    def side(s,x,z0,z1,y0,y1,fill,**k): s.q([(x,y0,z0),(x,y0,z1),(x,y1,z1),(x,y1,z0)],fill,**k)
    def flat(s,x0,x1,z0,z1,y,fill,**k): s.q([(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)],fill,**k)
    def box(s,x0,x1,y0,y1,z0,z1,front,side,top,**k):
        if x0>0: s.side(x0,z0,z1,y0,y1,side,**k)
        if x1<0: s.side(x1,z0,z1,y0,y1,side,**k)
        if y1<EYE: s.flat(x0,x1,z0,z1,y1,top,**k)
        if y0>EYE: s.flat(x0,x1,z0,z1,y0,side,**k)
        s.back(x0,x1,y0,y1,z0,front,**k)
    def el(s,cx,cy,rx,ry,fill,line=True,w=5):
        s.f.append(f'<ellipse cx="{cx:.0f}" cy="{cy:.0f}" rx="{rx:.0f}" ry="{ry:.0f}" fill="{fill}"/>')
        if line:s.m.append(f'<ellipse cx="{cx:.0f}" cy="{cy:.0f}" rx="{rx:.0f}" ry="{ry:.0f}" fill="#fff" stroke="#000" stroke-width="{w}"/>')
    def svg(s,layer,lc=N):
        fx='<filter id="h" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".006" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="16" xChannelSelector="R" yChannelSelector="G"/></filter>'
        a=f'<g filter="url(#h)">{"".join(s.f)}</g>' if layer in('color','both') else ''
        b=f'<rect width="{W}" height="{H}" fill="#fff"/><g filter="url(#h)" stroke-linejoin="round" stroke-linecap="round">{"".join(s.m)}</g>' if layer=='line' else ''
        return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>{fx}</defs>{a}{b}</svg>'
def shell(c,w,h,z,wall,left,right,floor,ceil,near=1.1):
    c.flat(-w,w,near,z,0,floor);c.flat(-w,w,near,z,h,ceil);c.side(-w,near,z,0,h,left);c.side(w,near,z,0,h,right);c.back(-w,w,0,h,z,wall)
def books(c,x0,x1,y,h,z,cols):
    x=x0
    while x<x1-.03:
        t=c.r.uniform(.04,.1);hh=h*c.r.uniform(.65,.95);c.back(x,min(x+t,x1),y,y+hh,z,c.r.choice(cols),w=3);x+=t+(.0 if c.r.random()<.85 else .12)
def shelf(c,x0,x1,h,z,n,cols,body=DB):
    c.box(x0,x1,0,h,z-.4,z,body,DB,B)
    for i in range(n):
        y=.08+i*(h-.1)/n;hh=(h-.1)/n-.06;c.back(x0+.06,x1-.06,y,y+hh,z-.4,N,w=3);books(c,x0+.08,x1-.08,y,hh,z-.4,cols)
def stack(c,x,z,y,n,cols):
    for i in range(n):
        w=c.r.uniform(.12,.17);dx=c.r.uniform(-.03,.03);c.box(x-w+dx,x+w+dx,y,y+.05,z,z+.25,c.r.choice(cols),S,I,w=3);y+=.05
def desk(c,x,z,top=PA,front=B):
    for dx in(-.32,.28):c.back(x+dx,x+dx+.04,0,.7,z,SL,w=3);c.back(x+dx,x+dx+.04,0,.7,z+.4,SL,w=3)
    c.box(x-.35,x+.35,.6,.72,z,z+.45,front,front,top)
def chair(c,x,z):
    for dx in(-.2,.17):c.back(x+dx,x+dx+.03,0,.8,z,SL,w=3)
    c.box(x-.2,x+.2,.4,.44,z,z+.36,B,B,PA,w=4);c.back(x-.2,x+.2,.62,.82,z,B,w=4)
def classroom():
    c=C(3);w,h,z=3.9,3.0,7.2
    shell(c,w,h,z,MS,S,S,'#8a5a3a',N)
    for i in range(-7,8):c.q([(i*.55,0,1.1),(i*.55,0,z)],None,w=3,close=False)
    for x in(-2.35,-.75,.85):   # 奥の窓と夕日
        c.back(x-.68,x+.68,.95,2.6,z,A);c.back(x-.68,x+.68,.95,1.55,z,'#e58a45',line=False)
        c.q([(x-.68,1.12,z),(x-.2,1.3,z),(x+.25,1.1,z),(x+.68,1.25,z),(x+.68,.95,z),(x-.68,.95,z)],S,line=False)
        c.back(x-.03,x+.03,.95,2.6,z,I,w=3);c.back(x-.68,x+.68,1.98,2.03,z,I,w=3)
    c.el(*c.p(.55,1.5,z),46,46,I,line=False)
    for x in(-3.1,-1.55,.05,1.6):c.q([(x-.1,2.7,z-.03),(x+.2,2.7,z-.03),(x+.13,1.8,z-.03),(x+.18,.85,z-.03),(x-.1,.85,z-.03)],I)
    for x in(-2.35,-.75,.85):c.q([(x-.55,.001,6.6),(x+.55,.001,6.6),(x*1.15+.5,.001,3.6),(x*1.15-.75,.001,3.6)],A,line=False,o=.6)
    c.side(-w,3.4,6.5,.95,2.3,DB);c.side(-w,3.5,6.4,1.05,2.2,S)
    for y,e in((1.95,5.9),(1.7,5.4),(1.45,5.0)):c.side(-w,3.9,e,y,y+.045,V,line=False)
    c.back(1.95,2.25,2.6,2.92,z,I);cx,cy=c.p(2.1,2.76,z);c.raw([(cx,cy-26),(cx,cy),(cx+18,cy+8)],None,w=6,close=False)
    shelf(c,1.95,3.85,2.25,z-.1,5,[A,V,I,SL,P,B]);stack(c,2.4,z-.5,2.25,3,[V,I,A]);stack(c,3.2,z-.5,2.25,5,[I,SL,V])
    for x,zz in((-1.9,5.4),(-.5,5.7),(1.05,5.3)):chair(c,x,zz+.5);desk(c,x,zz)
    stack(c,1.05,5.45,.72,6,[V,I,A,SL]);stack(c,-1.9,5.5,.72,3,[I,A])
    desk(c,-1.95,3.0);stack(c,-2.05,3.1,.72,5,[I,V,SL]);desk(c,1.95,3.1);stack(c,2.0,3.2,.72,8,[A,I,V,SL,P])
    c.box(2.3,2.9,0,.4,2.4,2.9,PA,B,I);stack(c,2.6,2.45,.4,3,[I,V])
    return c
def spark(c,x,y,u,col,big=False):
    n=5 if big else 2
    c.raw([(x-u/2,y-n*u),(x+u/2,y-n*u),(x+u/2,y+n*u),(x-u/2,y+n*u)],col,line=False);m=3 if big else 2
    c.raw([(x-m*u,y-u/2),(x+m*u,y-u/2),(x+m*u,y+u/2),(x-m*u,y+u/2)],col,line=False)
def night():
    c=C(8);c.raw([(0,0),(W,0),(W,H),(0,H)],N,line=False)
    for i in range(70):
        x,y=c.r.uniform(0,W),c.r.uniform(0,1350);u=c.r.choice([8,10,12]);k=c.r.choice([I,I,V,V,A])
        if i%4:c.raw([(x,y),(x+u,y),(x+u,y+u),(x,y+u)],k,line=False)
        else:spark(c,x,y,u,k,i%12==0)
    c.el(820+280,640,120,120,V,w=0,line=False);c.f.append(f'<path d="M1100 520a120 120 0 0 0 0 240a150 150 0 0 1 0-240Z" fill="{I}"/>')
    c.raw([(0,1500),(380,1330),(760,1440),(1240,1290),(1700,1450),(2160,1230),(2560,1400),(W,1330),(W,2000),(0,2000)],S)
    x=0
    while x<W:   # 町
        w=c.r.uniform(110,230);h=c.r.uniform(90,300);y=1760-h
        if c.r.random()<.55:c.raw([(x,1800),(x,y),(x+w/2,y-60),(x+w,y),(x+w,1800)],DN)
        else:c.raw([(x,1800),(x,y),(x+w,y),(x+w,1800)],DN)
        for a in range(int(w//60)):
            for b in range(int(h//70)):
                if c.r.random()<.4:c.raw([(x+20+a*56,y+20+b*66),(x+46+a*56,y+20+b*66),(x+46+a*56,y+52+b*66),(x+20+a*56,y+52+b*66)],A if c.r.random()<.8 else PA,line=False)
        x+=w*.92
    c.raw([(0,1790),(W,1760),(W,H),(0,H)],DN)            # 手前の土手
    c.raw([(0,2090),(W,1960),(W,2230),(0,2420)],S)
    for i in range(15):c.raw([(i*210,1690-i*2),(i*210+18,1690-i*2),(i*210+18,2075-i*9),(i*210,2075-i*9)],MS,w=3)
    for y in(1690,1840):c.raw([(0,y),(W,y-30),(W,y-14),(0,y+18)],MS,w=3)
    c.raw([(1900,1990),(1900,900),(1928,900),(1928,1990)],SL);c.raw([(1914,900),(1720,850),(1720,872),(1914,925)],SL);c.raw([(1650,850),(1750,850),(1775,900),(1625,900)],A)
    c.raw([(1625,900),(1775,900),(2090,2180),(1310,2215)],A,line=False,o=.16);c.raw([(1310,2215),(2090,2180),(1970,2100),(1420,2130)],PA,line=False,o=.35)
    return c
def venue():
    c=C(5);w,h,z=5.2,4.0,9.5
    shell(c,w,h,z,S,N,N,MS,DN,1.2)
    for i in range(-9,10):c.back(i*.58-.22,i*.58+.22,.9,3.6,z,S if i%2 else MS,w=3)     # 幕
    c.back(-5.2,5.2,3.35,3.9,z-.05,N);c.back(-2.1,2.1,3.42,3.82,z-.1,I)
    c.box(-4.2,4.2,0,.75,7.2,z,DB,DB,B)
    for i in range(6):                                                    # 屏風
        x=-1.95+i*.65;a,b=(8.6,8.3) if i%2 else (8.3,8.6);c.q([(x,.75,a),(x+.65,.75,b),(x+.65,2.55,b),(x,2.55,a)],A if i%2 else PA)
    c.box(-.55,.55,.75,.98,7.6,8.1,B,DB,PA);c.box(-1.5,-.95,.75,.85,7.6,8.1,V,V,V);c.box(.95,1.5,.75,.85,7.6,8.1,V,V,V)
    for x in(-3.3,3.3):c.back(x-.35,x+.35,.75,1.7,8,DB);[c.el(*c.p(x+a,b,8),r,r,k) for a,b,r,k in((-.25,1.95,62,V),(.25,1.95,62,I),(0,2.25,70,V),(-.1,1.85,48,P),(.2,2.2,44,P))]
    for x,t in((-2.6,-.9),(2.6,.9),(0,0)):
        c.q([(x-.18,3.95,5.5),(x+.18,3.95,5.5),(t+1.2,.75,8),(t-1.2,.75,8)],PA,line=False,o=.18);c.box(x-.22,x+.22,3.6,3.95,5.4,5.7,SL,SL,I)
    for zz in(5.6,4.3,3.2):
        for i in range(-4,5):
            x=i*.95+(.4 if zz==4.3 else 0)
            if abs(x)<.55:continue
            for d in(-.22,.19):c.back(x+d,x+d+.03,0,.45,zz,SL,w=3)
            c.box(x-.25,x+.25,.42,.48,zz,zz+.4,N,N,S,w=4);c.back(x-.25,x+.25,.55,.98,zz,N,w=4)
    c.flat(-.5,.5,1.2,7.2,0,B)
    return c
def hall():
    c=C(6);w,h,z=3.7,2.75,7.0
    shell(c,w,h,z,'#d9b98c','#e9d3ae',PA,'#93a06b',DB)
    for i in range(-5,6):c.q([(i*.75,h,1.1),(i*.75,h,z)],None,w=8,close=False)
    zs=[1.3,2.3,3.2,4.1,5.0,5.9,7.0]                                       # 畳
    for k,zz in enumerate(zs):c.flat(-w,w,zz,zz+.06,0,N,line=False,o=.8);
    for k in range(6):
        for x in((-1.85,1.85) if k%2 else (-3.7,0,3.69)):c.q([(x-.035,.001,zs[k]),(x+.035,.001,zs[k]),(x+.035,.001,zs[k+1]),(x-.035,.001,zs[k+1])],N,line=False,o=.8)
    for a in range(4):                                                    # 左の障子
        z0=1.7+a*1.3;c.side(-w,z0,z0+1.22,.05,2.05,DB);c.side(-w,z0+.08,z0+1.14,.5,1.97,I);c.side(-w,z0+.08,z0+1.14,.12,.44,B)
        for g in range(1,4):c.side(-w,z0+.08+g*.265-.012,z0+.08+g*.265+.012,.5,1.97,DB,w=2)
        for g in range(1,5):c.side(-w,z0+.08,z0+1.14,.5+g*.294-.01,.5+g*.294+.01,DB,w=2)
        c.q([(-3.5,0,z0+.1),(-1.7,0,z0+.4),(-1.7,0,z0+1.4),(-3.5,0,z0+1.1)],PA,line=False,o=.45)
    c.back(-3.7,3.7,2.08,2.2,z,DB)
    for i in range(3):c.back(-3.4+i*1.1,-3.4+i*1.1+1.06,.03,2.05,z,I);cx,cy=c.p(-3.4+i*1.1+(.9 if i%2==0 else .16),1.0,z);c.el(cx,cy,13,13,N)
    for i in range(3):   # ふすまの模様(山)
        x=-3.4+i*1.1;c.q([(x,.5,z),(x+.35,.85,z),(x+.6,.62,z),(x+.85,.95,z),(x+1.06,.7,z),(x+1.06,.03,z),(x,.03,z)],V,line=False)
    c.back(.3,.48,0,2.75,z,DB);c.back(.5,2.7,.0,2.08,z,S);c.box(.5,2.7,0,.18,z-.35,z,DB,DB,B)   # 床の間
    c.back(1.15,1.75,.65,1.95,z,I);c.back(1.15,1.75,1.83,1.95,z,V);c.back(1.15,1.75,.65,.75,z,V);c.back(1.41,1.49,.95,1.65,z,N,line=False)
    c.back(2.1,2.35,.18,.5,z-.2,A);c.q([(2.2,.5,z-.2),(2.0,1.15,z-.2),(2.26,.8,z-.2),(2.5,1.25,z-.2),(2.28,.5,z-.2)],P)
    c.back(2.72,3.7,0,2.75,z,PA);c.back(2.85,3.6,.9,1.0,z,DB);c.back(2.85,3.6,1.5,1.6,z,DB)
    for x in(-1.35,1.35):c.box(x-.38,x+.38,0,.09,4.6,5.3,V,V,V)
    c.box(1.9,2.4,0,.28,4.9,5.3,B,DB,PA);cx,cy=c.p(0,2.35,5.2);c.raw([(cx-120,cy+50),(cx-90,cy-40),(cx+90,cy-40),(cx+120,cy+50)],I);c.raw([(cx,cy-40),(cx,cy-190)],None,close=False)
    return c
def street():
    c=C(12);c.raw([(0,0),(W,0),(W,H),(0,H)],A,line=False);c.raw([(0,620),(W,560),(W,1200),(0,1200)],PA,line=False)
    c.raw([(0,0),(W,0),(W,230),(1900,330),(900,260),(0,380)],'#e58a45',line=False)
    for x,y,s in((1180,420,1),(1760,640,.8),(700,760,.7)):c.raw([(x-260*s,y),(x-150*s,y-50*s),(x,y-34*s),(x+110*s,y-72*s),(x+280*s,y),(x+60*s,y+22*s)],P,line=False)
    c.el(1530,990,95,95,I,line=False)
    c.raw([(900,1150),(1150,1040),(1400,1110),(1640,1050),(2000,1150)],SL)
    c.flat(-9,9,1.0,60,0,MS,line=False);c.flat(-1.9,1.9,1.0,60,0,SL)
    for a in range(9):c.flat(-.06,.06,2+a*2.2,3.1+a*2.2,.001,I,line=False)
    cols=[S,DB,N,MS,B,S]
    for sgn in(-1,1):
        zz=30
        for k in range(8):
            d=c.r.uniform(3,3.6);z0=zz-d;hh=c.r.uniform(3.6,6.2);x=sgn*3.0
            if z0<1.6:break
            c.back(*sorted((x,x+sgn*6)),0,hh,z0,N)
            c.side(x,z0,zz,0,hh,cols[(k+(sgn>0)*2)%6])
            c.side(x,z0+.35,zz-.35,.05,2.1,SL if k%3 else A)
            if k%3:
                for g in range(1,7):c.q([(x,g*.3,z0+.35),(x,g*.3,zz-.35)],None,w=3,close=False)
            c.q([(x,2.7,z0+.2),(x,2.7,zz-.2),(x-sgn*.7,2.25,zz-.2),(x-sgn*.7,2.25,z0+.2)],[A,V,I][k%3]);
            for g in(.8,2.0):c.side(x,z0+g,z0+g+.7,3.0,3.55,PA if (k+int(g))%3==0 else DN)
            zz=z0
    for zz in(16,9.5,5.2):
        c.back(-2.35,-2.22,0,6.6,zz,DB);c.back(-2.95,-1.6,5.9,6.0,zz,DB)
    for dx in(-2.9,-2.3,-1.7):c.q([(dx,5.95,2.2),(dx,5.7,4),(dx,5.95,5.2),(dx,5.6,7.5),(dx,5.95,9.5),(dx,5.7,13),(dx,5.95,16)],None,w=5,close=False)
    for sgn,zz in((1,8),(1,4.6),(-1,6.5)):c.q([(sgn*2.6,.002,zz),(sgn*.2,.002,zz-1.6),(sgn*.2,.002,zz-1.2),(sgn*2.6,.002,zz+.7)],N,line=False,o=.45)
    return c
def room():
    c=C(9);w,h,z=3.3,2.6,6.4
    shell(c,w,h,z,'#e6c9a0',PA,'#d3ad7e','#9a6a44',DB)
    for i in range(-8,9):c.q([(i*.42,0,1.1),(i*.42,0,z)],None,w=3,close=False)
    c.back(-1.45,1.15,.85,2.2,z,DB);c.back(-1.37,1.07,.93,2.12,z,V);c.back(-1.37,1.07,.93,1.3,z,SL,line=False)
    c.q([(-1.37,1.2,z),(-.9,1.42,z),(-.5,1.25,z),(.1,1.5,z),(.6,1.28,z),(1.07,1.4,z),(1.07,.93,z),(-1.37,.93,z)],MS,line=False)
    c.back(-.18,-.12,.93,2.12,z,DB,w=3);c.back(-1.37,1.07,1.5,1.55,z,DB,w=3)
    c.q([(-1.85,2.3,z-.05),(-1.1,2.3,z-.05),(-1.3,1.5,z-.05),(-1.15,.6,z-.05),(-1.85,.6,z-.05)],I);c.q([(1.55,2.3,z-.05),(.8,2.3,z-.05),(1.0,1.5,z-.05),(.85,.6,z-.05),(1.55,.6,z-.05)],I)
    shelf(c,-3.25,-2.05,1.9,z-.05,4,[A,I,V,SL,B]);c.back(-2.9,-2.5,1.9,2.2,z-.4,I);c.back(-2.35,-2.2,1.9,2.15,z-.4,A)
    c.box(1.85,3.2,0,1.05,z-.5,z,B,DB,PA)
    for g in(.08,.4,.72):c.back(1.95,3.1,g,g+.27,z-.5,A,w=4);c.el(*c.p(2.52,g+.13,z-.5),12,12,N)
    c.box(2.1,2.5,1.05,1.4,z-.4,z-.1,S,S,V);c.back(2.75,3.0,1.05,1.5,z-.3,V)
    c.back(2.0,2.9,1.65,2.25,z,DB);c.back(2.07,2.83,1.72,2.18,z,I)
    c.flat(-1.9,1.9,2.7,5.3,.002,S);c.flat(-1.75,1.75,2.85,5.15,.003,MS)
    for x in(-1.45,1.45):c.box(x-.32,x+.32,0,.1,3.7,4.3,A,A,A)
    for x in(-.75,.68):c.back(x,x+.08,0,.34,3.5,DB,w=4);c.back(x,x+.08,0,.34,4.4,DB,w=4)
    c.box(-.9,.9,.32,.4,3.5,4.6,B,DB,PA)
    for x,zz in((-.45,3.8),(.4,4.1)):a=c.p(x,.4,zz);c.raw([(a[0]-34,a[1]-62),(a[0]+34,a[1]-62),(a[0]+26,a[1]),(a[0]-26,a[1])],V);c.el(a[0],a[1]-62,34,11,I)
    c.q([(-1.0,.004,5.2),(.9,.004,5.2),(.3,.004,2.9),(-1.9,.004,2.9)],PA,line=False,o=.28)
    return c
ALL={'1-kyoshitsu':(classroom,N),'2-yoru':(night,V),'3-kaijo':(venue,DN),'4-washitsu':(hall,N),'5-kaerimichi':(street,N),'6-heya':(room,N)}
if __name__=='__main__':
    for k,(f,lc) in ALL.items():
        c=f()
        for l in('color','line'):open(f'bg/{k}-{l}.svg','w').write(c.svg(l,lc))
