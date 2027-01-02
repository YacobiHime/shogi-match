from PIL import Image,ImageDraw
A='../art/';o=lambda p:Image.open(A+p).convert('RGB')
def s(i,w,n):i.resize((w,round(i.height*w/i.width)),Image.LANCZOS).save(f'img/{n}.jpg',quality=90)
K=['1-kyoshitsu','2-yoru','3-kaijo','4-washitsu','5-kaerimichi','6-heya']
for k in K:
    i=o(f'bg/{k}-both.png');s(i,1000,f'bg{k[0]}-plain');d=ImageDraw.Draw(i)
    for b,c in(((8,474,2871,2086),'#ff2e88'),((852,8,2028,2551),'#00b7d8')):
        d.rectangle(b,outline='#fff',width=22);d.rectangle([b[0]+5,b[1]+5,b[2]-5,b[3]-5],outline=c,width=12)
    s(i,1100,f'bg{k[0]}');s(o(f'ctx/novel-{k}-pc.png'),1100,f'nv{k[0]}');s(o(f'ctx/novel-{k}-ph.png'),420,f'np{k[0]}')
s(o('bg/guide/on1.png'),1700,'frame')
for a,b,w in(('ctx/novel-now-pc','now-nv',1000),('now/classic-pc','now-home',1000),('ctx/classic-pc','new-home',1000),('now/classic-ph','now-ph',460),('ctx/classic-ph','new-ph',460),('now/home-star-ph','now-ph2',460),('ctx/home-2-yoru-ph','new-ph2',460)):s(o(a+'.png'),w,b)
for k in('titles','parts','icons'):s(o(f'sheets/{k}.png'),1400,k)
