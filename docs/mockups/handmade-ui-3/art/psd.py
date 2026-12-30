# 下敷き(PSD)。下から: 見本の色・見本の線・ここに描く(空)・枠。
import sys,glob,os
from PIL import Image,ImageDraw,ImageFont
from psd_tools import PSDImage
from psd_tools.constants import Compression
PAL=[('紺','#1d303f'),('灰青','#2b465b'),('白','#fffdf5'),('橙','#f1a54c'),('藤','#d8d0ff'),('薄い桃','#fed4bb'),('肌','#fff0e9'),('茶','#c8742f'),('濃い紺','#142330'),('中の青','#3d5c73'),('明るい灰青','#5f7f95'),('淡い橙','#f8d09a'),('濃い茶','#7a4a2c')]
def palette(w,h):
    o=Image.new('RGBA',(w,h));d=ImageDraw.Draw(o);k=66;x=w-k*7-20;y=20;f=ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf',13)
    for i,(n,c) in enumerate(PAL):
        a,b=x+i%7*k,y+i//7*(k+20);d.rectangle((a,b,a+k-6,b+k-6),fill=c,outline='white');d.text((a,b+k-4),n,font=f,fill='#ff2e88')
    return o
def make(path,layers):
    w,h=layers[0][1].size;p=PSDImage.new('RGB',(w,h),color=(255,255,255))
    for n,im,vis in layers:
        bb=im.getbbox() or (0,0,1,1)
        l=p.create_pixel_layer(im.crop(bb),name=n,top=bb[1],left=bb[0],compression=Compression.RLE);l.visible=vis;l.low_level.name=n
    p.save(path,encoding='cp932')  # レイヤー名の古い欄は日本のソフトに合わせる(Unicodeの欄は別に入る)
o=lambda f:Image.open(f).convert('RGBA')
# ファイル名は英数字だけにする(日本語だと、ZIPをWindowsで開いたときに化ける)
NAMES={'1':'bg1-classroom','2':'bg2-night','3':'bg3-venue','4':'bg4-washitsu','5':'bg5-street','6':'bg6-room'}
def bg(k):
    f=glob.glob(f'bg/{k}-*-color.png')[0];c=o(f);e=Image.new('RGBA',c.size)
    make(f'psd/{NAMES[k]}.psd',[('見本の色',c,1),('見本の線',o(f.replace('color','ink')),1),('ここに描く',e,1),('枠（書き出す前に消す）',o('bg/guide/bg.png'),1),('色見本（書き出す前に消す）',palette(*c.size),1)])
def sh(k):
    a={'t':('titles','titles'),'p':('parts','parts'),'i':('icons','icons')}[k];s=o(f'sheets/{a[1]}-sample.png');e=Image.new('RGBA',s.size)
    make(f'psd/{a[0]}.psd',[('台の色（書き出す前に消す）',Image.new('RGBA',s.size,'#3d5c73'),1),('見本',s,1),('ここに描く',e,1),('枠（書き出す前に消す）',o(f'sheets/{a[1]}-guide.png'),1)])
for k in sys.argv[1]:(bg if k.isdigit() else sh)(k)
