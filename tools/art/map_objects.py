from pathlib import Path
from functools import lru_cache
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[2]/'img/scenes/objects'
@lru_cache(maxsize=256)
def sprite(kind):return Image.open(ROOT/(kind+'.webp')).convert('RGBA')
def stamp(im,kind,x,y,w,h,rotate=False,stretch=False,clip=None):
    if not (ROOT/(kind+'.webp')).exists():return
    p=sprite(kind)
    if rotate:p=p.transpose(Image.Transpose.ROTATE_90)
    w,h=max(1,int(w)),max(1,int(h));px,py=int(x),int(y)
    if stretch:p=p.resize((w,h),Image.Resampling.LANCZOS)
    else:
        p=p.copy();p.thumbnail((w,h),Image.Resampling.LANCZOS);px+=(w-p.width)//2;py+=(h-p.height)//2
    if clip:
        mask=Image.new('L',p.size);d=ImageDraw.Draw(mask)
        for cx,cy,cw,ch in clip:d.rectangle((cx-px,cy-py,cx+cw-1-px,cy+ch-1-py),fill=255)
        from PIL import ImageChops
        p.putalpha(ImageChops.multiply(p.getchannel('A'),mask))
    im.paste(p,(px,py),p)
def draw_props(im,s,S):
    for o in s.get('props',[]):
        x,y,w,h=o['x']*S,o['y']*S,o['w']*S,o['h']*S;scale=o.get('scale',1);sw,sh=int(w*scale),int(h*scale)
        clip=[(c['x']*S,c['y']*S,S,S) for c in o['cells']]
        stamp(im,o['type'],x+(w-sw)//2,y+(h-sh)//2,sw,sh,stretch=o.get('stretch',False),clip=clip)
