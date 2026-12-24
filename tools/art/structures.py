"""Plan-view structural architecture, built in world units, not scaled sprites."""
import math,random,hashlib
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageChops
from scipy.ndimage import gaussian_filter1d
from map_materials import patch

def draw_structure(im,s,o,S):
    z=o['structure'];horizontal=z['axis']=='x';wood=z['material']=='wood';bridge=z['kind']=='bridge'
    X,Y=o['x']*S,o['y']*S;W,H=o['w']*S,o['h']*S
    mask=Image.new('L',(W,H));d=ImageDraw.Draw(mask)
    for c in o['cells']:
        x,y=c['x']*S-X,c['y']*S-Y;d.rectangle((x,y,x+S-1,y+S-1),fill=255)
    if horizontal:mask=mask.transpose(Image.Transpose.ROTATE_270)
    C,L=mask.size;scale=S/48;rail=max(3,round(min(C*.14,S*(.12 if wood else .18))))
    rng=random.Random(int.from_bytes(hashlib.sha256((s['id']+o['id']).encode()).digest()[:8],'big'))
    # Every tread shares the same world-sized material grain. Dark contact
    # joints, irregular slab ends and pale nosings describe actual depth.
    name='stair-wood' if wood else 'stair-stone'
    base=(124,93,61) if wood else (147,143,128)
    if s.get('theme') in ('snow','windhelm','winterhold','dawnstar') and not wood:base=(143,151,154)
    if s.get('theme')=='markarth' and not wood:base=(139,131,112)
    p=patch(name,X,Y,C,L,base,strength=1.16,size=(round(200*scale),round(104*scale)) if wood else round(170*scale)).convert('RGB')
    d=ImageDraw.Draw(p)
    n=z['treads'];depth=L/n;rows=[]
    # Rail geometry follows irregular crossing edges; preserve underlying cells.
    a=np.asarray(mask)>0;left=np.argmax(a,axis=1).astype(float);right=(C-1-np.argmax(a[:,::-1],axis=1)).astype(float)
    left=gaussian_filter1d(left,max(0.7,S*.045));right=gaussian_filter1d(right,max(0.7,S*.045))
    def shade(col,k):return tuple(max(0,min(255,round(v*k))) for v in col)
    offset=0
    for i in range(n):
        y0=round(i*depth);y1=round((i+1)*depth);h=max(1,y1-y0);rows.append(y0)
        # Repeated world-scale treads, with individual wear and alternating joints.
        col=shade(base,rng.uniform(.93,1.07)*(1 if bridge else 1.12-.24*(i/(max(1,n-1)))))
        seg=patch(name,X+rng.randrange(200),Y+y0,C,h,col,strength=1.15,size=(round(200*scale),round(104*scale)) if wood else round(170*scale))
        p.paste(seg,(0,y0))
        d=ImageDraw.Draw(p)
        lip=max(1,round(scale*1.35));riser=max(1,round(scale*(1.0 if bridge else 3.5)))
        if not wood:
            x=rail+round((34 if i%2 else 58)*scale)+rng.randint(-2,2)
            while x<C-rail:
                d.line((x,y0+1,x+rng.choice([-1,0,1]),y1-1),fill=shade(col,.63),width=max(1,round(scale)))
                if x+1<C:d.line((x+1,y0+1,x+1,y1-1),fill=shade(col,1.15),width=1)
                x+=max(8,round(rng.uniform(42,65)*scale))
        # Nosings and risers are independent of total stair dimensions.
        # A tread has a sunlit lip, a textured sloping face and a deep
        # occluded riser; preserve the rock grain across all three.
        if bridge:
            d.line((0,y1-1,C-1,y1-1),fill=shade(col,.74),width=1)
        else:
            arr=np.asarray(p.crop((0,y0,C,y1)),dtype=np.float32).copy()
            ramp=np.ones(h,np.float32)
            for k in range(h):
                t=k/max(1,h-1)
                ramp[k]=.75+.32*math.sin(math.pi*min(1,t*1.35)) if t<.77 else .50-.21*((t-.77)/.23)
            ramp[0]=1.34
            if h>2:ramp[1]=1.16
            p.paste(Image.fromarray(np.uint8(np.clip(arr*ramp[:,None,None],0,255))),(0,y0))
            d=ImageDraw.Draw(p)
        d.line((0,y0,C-1,y0),fill=shade(col,1.31 if not bridge else 1.10),width=lip)
        if wood:
            mid=(y0+y1)//2
            for x in (rail+round(3*scale),C-rail-round(3*scale)):
                if 0<x<C:d.point((x,mid),fill=(43,35,27))
    # Stone coping or wooden handrails, with repeated blocks/posts. No rails
    # on the landing openings; subtle contact darkening beneath side walls.
    railmask=Image.new('L',(C,L));rd=ImageDraw.Draw(railmask)
    edges=[]
    for side in (-1,1):
        ed=left if side==-1 else right;line=[(float(v+side*-rail*.56),i) for i,v in enumerate(ed)]
        edges.append(line);rd.line(line,fill=255,width=rail)
    shadows=railmask.filter(ImageFilter.GaussianBlur(max(1,rail*.58))).point(lambda q:int(q*.62))
    p.paste(shade(base,.34),(0,0),shadows)
    coping=patch(name,X+21,Y+81,C,L,shade(base,.92 if wood else 1.07),strength=1.2,size=round(135*scale))
    p.paste(coping,(0,0),railmask);d=ImageDraw.Draw(p)
    for side,line in zip((-1,1),edges):
        d.line([(x-rail*.29,y) for x,y in line],fill=shade(base,1.27),width=max(1,round(scale*1.4)))
        d.line([(x+rail*.31,y) for x,y in line],fill=shade(base,.52),width=max(1,round(scale*1.4)))
        interval=max(8,round(S*(.65 if wood else .55)))
        for y in range(interval//2,L,interval):
            x=line[y][0];q=max(2,round(rail*.48))
            if wood:
                d.rounded_rectangle((x-q,y-q,x+q,y+q),radius=1,fill=shade(base,.78),outline=shade(base,.42),width=1)
                d.line((x-q+1,y-q+1,x+q-1,y-q+1),fill=shade(base,1.35),width=1)
            else:
                d.line((x-q,y,x+q,y),fill=shade(base,.53),width=1)
                d.line((x-q,y+1,x+q,y+1),fill=shade(base,1.35),width=1)
    # End posts and individually textured capstones anchor the stairs in
    # the surrounding architecture. The post shadow falls onto the tread.
    for side,line in zip((-1,1),edges):
        for yy in (rail, L-rail-1):
            cx=line[yy][0];r=max(3,round(rail*.65))
            sx=int(cx-r);sy=int(yy-r);ww=2*r+1
            d.rounded_rectangle((sx+2,sy+3,sx+ww+2,sy+ww+3),radius=2,fill=shade(base,.36))
            cap=patch(name,X+sx,Y+sy,ww,ww,shade(base,1.09),strength=1.16,size=round(135*scale))
            p.paste(cap,(sx,sy));d=ImageDraw.Draw(p)
            d.rounded_rectangle((sx,sy,sx+ww-1,sy+ww-1),radius=2,outline=shade(base,.59),width=1)
            d.line((sx+1,sy+1,sx+ww-2,sy+1),fill=shade(base,1.43),width=1)
            d.line((sx+1,sy+1,sx+1,sy+ww-2),fill=shade(base,1.27),width=1)
    # Winterhold's approach has a long flight followed by flanking
    # retaining parapets. Its three-by-three open centre is road, not
    # a hole in a stretched stair picture. Preserve the existing U-shaped
    # tactical footprint but draw the side extensions as solid masonry.
    if s['id']=='winterhold-city' and not horizontal and not bridge and L>=12*S:
        split=9*S
        for x0 in (0,C-S):
            masonry=patch('stair-stone',X+x0,Y+split,S,L-split,shade(base,.92),strength=1.28,size=round(151*scale))
            p.paste(masonry,(x0,split));d=ImageDraw.Draw(p)
            d.rectangle((x0,split,x0+S-1,L-1),outline=shade(base,.51),width=max(1,round(scale*2)))
            d.line((x0+2,split+1,x0+2,L-1),fill=shade(base,1.30),width=max(1,round(scale*2)))
            for yy in range(split+S//2,L,S//2):
                d.line((x0+3,yy,x0+S-3,yy),fill=shade(base,.66),width=1)
            q=int(S*.15);d.rectangle((x0+q,L-S+q,x0+S-q,L-q),fill=shade(base,1.04),outline=shade(base,.57),width=2)
            d.line((x0+q+1,L-S+q+1,x0+S-q-1,L-S+q+1),fill=shade(base,1.36),width=2)
    p=p.convert('RGBA');p.putalpha(mask)
    if horizontal:p=p.transpose(Image.Transpose.ROTATE_90)
    # Shadows follow the actual cut silhouette rather than the sprite rectangle.
    pad=max(5,round(S*.28));shadow=Image.new('L',(W+pad*2,H+pad*2));shadow.paste(p.getchannel('A'),(pad,pad))
    shadow=shadow.filter(ImageFilter.GaussianBlur(max(1,S*.07))).point(lambda v:int(v*.43))
    xx=X-pad+round(S*.055);yy=Y-pad+round(S*.095)
    im.paste((32,29,25),(xx,yy,xx+shadow.width,yy+shadow.height),shadow)
    im.paste(p,(X,Y),p)
