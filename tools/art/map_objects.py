from pathlib import Path
from functools import lru_cache
from PIL import Image,ImageDraw,ImageFilter
ROOT=Path(__file__).resolve().parents[2]/'img/scenes/objects'
@lru_cache(maxsize=256)
def sprite(kind,variant=None):
    path=ROOT/variant/(kind+'.webp') if variant else ROOT/(kind+'.webp')
    if not path.exists():path=ROOT/(kind+'.webp')
    return Image.open(path).convert('RGBA')
def stamp(im,kind,x,y,w,h,rotate=False,stretch=False,clip=None,variant=None,auto_rotate=False,contact_shadow=True):
    if not (ROOT/(kind+'.webp')).exists() and not (variant and (ROOT/variant/(kind+'.webp')).exists()):return
    p=sprite(kind,variant)
    if auto_rotate and (p.width>p.height*1.35 and h>w*1.35 or p.height>p.width*1.35 and w>h*1.35):rotate=not rotate
    if rotate:p=p.transpose(Image.Transpose.ROTATE_90)
    w,h=max(1,int(w)),max(1,int(h));px,py=int(x),int(y)
    if stretch:p=p.resize((w,h),Image.Resampling.LANCZOS)
    else:
        p=p.copy()
        if auto_rotate or variant:
            ratio=min(w/p.width,h/p.height);p=p.resize((max(1,int(p.width*ratio)),max(1,int(p.height*ratio))),Image.Resampling.LANCZOS)
        else:p.thumbnail((w,h),Image.Resampling.LANCZOS)
        px+=(w-p.width)//2;py+=(h-p.height)//2
    if clip:
        mask=Image.new('L',p.size);d=ImageDraw.Draw(mask)
        for cx,cy,cw,ch in clip:d.rectangle((cx-px,cy-py,cx+cw-1-px,cy+ch-1-py),fill=255)
        from PIL import ImageChops
        p.putalpha(ImageChops.multiply(p.getchannel('A'),mask))
    if contact_shadow and kind not in ('rug','bridge-wood','bridge-stone','stairs-stone','stairs-wood','web','tundra-grass','coast-grass'):
        if variant or auto_rotate:
            radius=max(1,min(w,h)*.085);pad=max(3,int(radius*3))
            shadow=Image.new('L',(p.width+2*pad,p.height+2*pad));shadow.paste(p.getchannel('A'),(pad,pad))
            shadow=shadow.filter(ImageFilter.GaussianBlur(radius)).point(lambda v:int(v*.50))
            sx=px-pad+max(1,w//25);sy=py-pad+max(1,h//17)
            im.paste((22,17,13),(sx,sy,sx+shadow.width,sy+shadow.height),shadow)
        else:
            shadow=p.getchannel('A').filter(ImageFilter.GaussianBlur(max(1,min(w,h)*.07))).point(lambda v:int(v*.34))
            im.paste((26,24,18),(px+max(1,w//20),py+max(1,h//13),px+max(1,w//20)+p.width,py+max(1,h//13)+p.height),shadow)
    im.paste(p,(px,py),p)
def draw_props(im,s,S):
    from structures import draw_structure
    for o in s.get('props',[]):
        if o.get('structure'):
            draw_structure(im,s,o,S)
            continue
        x,y,w,h=o['x']*S,o['y']*S,o['w']*S,o['h']*S;scale=o.get('scale',1);sw,sh=int(w*scale),int(h*scale)
        clip=[(c['x']*S,c['y']*S,S,S) for c in o['cells']]
        kind=o['type'];inside=bool(s.get('interior'));variant='interior' if inside else 'exterior' if not s.get('dungeon') else None
        if inside:
            if kind=='pillar-nord':
                from map_materials import patch
                cx,cy=int(x+w/2),int(y+h/2);r=int(min(w,h)*.36);d=ImageDraw.Draw(im)
                d.rounded_rectangle((cx-r+4,cy-r+5,cx+r+4,cy+r+5),radius=2,fill=(48,39,26))
                d.rectangle((cx-r,cy-r,cx+r,cy+r),fill=(83,75,60),outline=(52,44,34),width=2)
                im.paste(patch('wood',cx-r+5,cy-r+5,2*r-10,2*r-10,(98,67,44),strength=1.05),(cx-r+5,cy-r+5))
                d.rectangle((cx-r+5,cy-r+5,cx+r-5,cy+r-5),outline=(143,106,65),width=2)
                d.ellipse((cx-3,cy-3,cx+3,cy+3),outline=(59,44,31),width=1)
                continue
            if kind=='counter' and s.get('propKind')=='alchemy' and o.get('shape')=='L':kind='alchemy-counter'
            elif kind=='counter':kind='bar'
            elif kind=='bookshelf' and s.get('propKind')=='smith':kind='weapon-rack'
            elif kind=='wardrobe' and s.get('propKind')=='smith':kind='armor-stand'
            elif kind=='table-long' and (s.get('propKind')=='farm' or any(v['id']=='kitchen' and abs(v['x']-o['x'])+abs(v['y']-o['y'])<=3 for v in s.get('points',[]))):kind='pantry-table'
            elif kind=='bookshelf' and s.get('propKind')=='shop' and (ROOT/'interior'/'merchant-shelf.webp').exists():kind='merchant-shelf'
            elif kind=='barrel' and len(o['cells'])>=2:kind='barrel-stack'
            elif kind=='hearth' and len(o['cells'])==1:variant=None
        if s['id']=='skaal-city' and kind=='fence-wood':
            # Small rustic two-rail fence, assembled across the full authored
            # length with posts on each cell seam instead of stretching a PNG.
            # The actual Q footprint stays blocked; the gaps are authored.
            d=ImageDraw.Draw(im);vertical=h>w
            length=h if vertical else w
            def pos(across,along):
                return (x+w/2+across,y+along) if vertical else (x+along,y+h/2+across)
            for across in (-S*.13,S*.13):
                a,b=pos(across,3),pos(across,length-3)
                d.line([(a[0]+3,a[1]+4),(b[0]+3,b[1]+4)],fill=(65,59,51),width=7)
                d.line([a,b],fill=(81,55,34),width=6)
                d.line([pos(across-1.6,4),pos(across-1.6,length-4)],fill=(158,121,80),width=2)
                for k in range(7,length-3,13):
                    d.line([pos(across+1,k),pos(across+1,min(length-4,k+5))],fill=(108,78,49),width=1)
            for k in range(3,length,round(S*.94)):
                cx,cy=pos(0,k);r=S*.085
                d.ellipse((cx-r+3,cy-r+3,cx+r+3,cy+r+3),fill=(65,61,55))
                d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=(91,66,43),outline=(55,41,31),width=1)
                d.arc((cx-r+1,cy-r+1,cx+r-1,cy+r-1),180,350,fill=(203,201,187),width=2)
            continue
        if not inside and not s.get('dungeon'):
            basekind=kind
            kind={'birch-red':'birch','pine':'pine','rocks-moss':'rocks','bridge-stone':'bridge-wood','crates':'cargo','sacks':'cargo'}.get(kind,kind)
            if s['id']=='whiterun-city' and kind=='forge' and any(v['id']=='skyforge' and abs(v['x']-o['x'])+abs(v['y']-o['y'])<=1 for v in s.get('points',[])):
                sw,sh=int(w*1.50),int(h*1.50)
                stamp(im,'skyforge',x+(w-sw)//2,y+(h-sh)//2,sw,sh,variant='exterior',contact_shadow=True)
                continue
            if kind=='well' and s['id']=='whiterun-city':kind='fountain'
            if kind in ('birch','pine','pine-snow','gildergreen') and o['char'] in ('p','T','Y'):
                # Overhanging leaves/canopy, but the original tree trunk cell
                # remains the only movement obstacle.
                import hashlib
                n=int.from_bytes(hashlib.sha256((s['id']+o['id']).encode()).digest()[:4],'big')
                factor=(1.34+(n%13)*.058) if kind!='gildergreen' else 1.34
                # Offset only the foliage image. The visible root stays inside
                # its authored cell and the larger canopy overlaps neighbors.
                jx=(n%9-4)*S*.042 if kind!='gildergreen' else 0
                jy=((n//9)%9-4)*S*.042 if kind!='gildergreen' else 0
                sw,sh=int(w*factor),int(h*factor)
                stamp(im,kind,x+(w-sw)//2+jx,y+(h-sh)//2+jy,sw,sh,variant=variant,rotate=kind!='gildergreen' and bool(n%2),auto_rotate=False,contact_shadow=True)
                continue
            if not (ROOT/'exterior'/(kind+'.webp')).exists():kind=basekind
            if kind=='stall':sw,sh=int(w*.98),int(h*.98)
        # Long shelves and counters are assembled from separate full-size
        # modules rather than squeezed into postage stamps.
        if inside and kind in ('bar','bookshelf','merchant-shelf','weapon-rack','table-long','bench') and max(o['w'],o['h'])>=3*min(o['w'],o['h']):
            vertical=h>w;length=h if vertical else w;depth=w if vertical else h
            n=max(1,round(length/(max(S,depth)*(1.2 if kind in ('bookshelf','merchant-shelf','weapon-rack') else 2.4))))
            for i in range(n):
                a=round(length*i/n);b=round(length*(i+1)/n)
                stamp(im,kind,x if vertical else x+a,y+a if vertical else y,depth if vertical else b-a,b-a if vertical else depth,clip=clip,variant=variant,auto_rotate=True)
        else:
            stamp(im,kind,x+(w-sw)//2,y+(h-sh)//2,sw,sh,rotate=inside and kind=='table-round' and (o['x']+o['y'])%2==1,stretch=o.get('stretch',False) or kind=='alchemy-counter',clip=clip,variant=variant,auto_rotate=inside or variant=='exterior' and kind.startswith('bridge'))
