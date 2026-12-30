import glob,numpy as np
from PIL import Image
LC={'2':(0xd8,0xd0,0xff),'3':(0x14,0x23,0x30)}
for p in sorted(glob.glob('bg/*-line.png')):
    k=p[3];g=255-np.asarray(Image.open(p).convert('L'));c=LC.get(k,(0x1d,0x30,0x3f))
    a=np.zeros(g.shape+(4,),'u1');a[...,:3]=c;a[...,3]=(g*(.6 if k=='2' else .95)).astype('u1');l=Image.fromarray(a);l.save(p.replace('line','ink'))
    o=Image.open(p.replace('line','color')).convert('RGBA');o.alpha_composite(l);o.convert('RGB').save(p.replace('line','both'))
