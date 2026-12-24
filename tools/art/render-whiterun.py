#!/usr/bin/env python3
"""Build original, deterministic top-down Whiterun art from the playable map.
CC0 photo materials; no extracted Skyrim textures. Optional authoring dependencies: Pillow, NumPy.
The browser only loads the WebP files; the grid remains authoritative.
"""
import json, random, math, subprocess, hashlib, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from map_materials import paint, patch, blend_terrain_edges, soften_natural_borders
from map_objects import draw_props, stamp
from map_lighting import bake_lighting
from city_surfaces import floor_rows, masonry
from interior_surfaces import interior_floor, interior_decor, interior_walls
from exterior_detail import nature_layers,boardwalks,draw_architecture,street_detail,outdoor_grade

ROOT=Path(__file__).resolve().parents[2]
S=48
scenes=json.loads(subprocess.check_output(['node','-e',"""global.window=global;require('./grid-core.js');require('./game-scene-data.js');require('./city-maps-data.js');require('./map-props.js');console.log(JSON.stringify(MareCityMaps.scenes.filter(s=>s.art&&s.cityId==="whiterun").map(s=>({...s,props:MareMapProps.create(s)}))));"""],cwd=ROOT))
def shade(c,v): return tuple(max(0,min(255,round(a+v))) for a in c)
def render(s):
    rng=random.Random(31014+sum(map(ord,s['id'])))
    rnd=np.random.default_rng(413+int.from_bytes(hashlib.sha256(s['id'].encode()).digest()[:4],'big'))
    rows=s['rows']; w,h=len(rows[0]),len(rows); W,H=w*S,h*S
    terr=np.array([list(r) for r in rows]); floors=floor_rows(rows)
    indoor=s['interior']; stone=s['surface']=='stone'
    ground=(82,79,61) if indoor else (104,101,65)
    palette={'g':(103,108,66),'d':(139,122,87),'.':(129,125,110) if not indoor or stone else (114,79,46),
             'c':(83,83,70),'o':(91,96,59),'#':(95,93,82),'H':(93,92,69),'s':(135,130,113),
             'W':(54,91,92),'k':(127,90,54),'f':(91,82,52),'R':ground,'m':ground,'Y':ground,'F':ground,
             'Q':(100,77,51) if not stone else (117,115,103),'p':(106,110,66)}
    base=np.array([[palette.get(ch,ground) for ch in r] for r in floors], dtype=np.float32)
    distance=np.full((h,w),100,dtype=int);distance[terr!='c']=0
    for _ in range(12):
        padded=np.pad(distance,1,constant_values=100)
        distance=np.minimum.reduce([distance,padded[0:h,1:w+1]+1,padded[2:h+2,1:w+1]+1,padded[1:h+1,0:w]+1,padded[1:h+1,2:w+2]+1])
    base[(terr=='c')&(distance>3)]=[103,102,72]
    # Large-scale lighting and natural colour variations, independent of the tile boundaries.
    base=np.repeat(np.repeat(base,S,axis=0),S,axis=1)
    broad=Image.fromarray(rnd.integers(30,225,(max(3,H//90),max(3,W//90)),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC)
    medium=Image.fromarray(rnd.integers(30,225,(max(3,H//15),max(3,W//15)),dtype=np.uint8)).resize((W,H),Image.Resampling.BILINEAR)
    n=(np.asarray(broad,dtype=np.float32)-128)*.19+(np.asarray(medium,dtype=np.float32)-128)*.12+rnd.normal(0,4,(H,W))
    im=Image.fromarray(np.uint8(np.clip(base+n[:,:,None],0,255)))
    d=ImageDraw.Draw(im)
    def rect(b,c,outline=None,width=1): d.rectangle(tuple(map(int,b)),fill=c,outline=outline,width=width)
    def poly(pts,c,outline=None): d.polygon([(int(x),int(y)) for x,y in pts],fill=c,outline=outline)
    def ellipse(b,c,outline=None,width=1): d.ellipse(tuple(map(int,b)),fill=c,outline=outline,width=width)
    def line(pts,c,width=1): d.line(pts,fill=c,width=width,joint='curve')
    def rock(x,y,r,basec=(119,121,106)):
        stamp(im,'rocks',x-r,y-r,2*r,2*r,rotate=bool(rng.randrange(2)))
    def foliage(x,y,r,gold=False):
        stamp(im,'birch' if gold else 'shrub',x-r,y-r,2*r,2*r,rotate=bool(rng.randrange(2)))
    def stonework(a,b,ww,hh,wall=False):
        basec=(130,128,114) if not wall else (119,119,108)
        paint(im,'stone' if wall else 'paving',a,b,ww,hh,basec,strength=1.15)
    def planks(a,b,ww,hh,c):
        # Warm interior timbers; the source grain remains visible.
        target=(round(c[0]*.68+18),round(c[1]*.63+29),round(c[2]*.58+39))
        paint(im,'wood',a,b,ww,hh,target,strength=1.25)
    # Surrounding tundra is not a uniform rock field: expose rocky ledges
    # only along the hill itself and use varied grassy slopes farther away.
    # Texture paving in irregular rows; grass tuft detail and cliff facets.
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            a=x*S;b=y*S
            if t in '#HQFRmYpTvs':t=floors[y][x]
            if t in ('Q','F','m','R','Y','p','T','v'):
                if indoor:
                    if stone:stonework(a,b,S,S)
                    else:planks(a,b,S,S,(115,81,48))
                elif t in ('F','R','m'):stonework(a,b,S,S)
                else:paint(im,'withered',a,b,S,S,(111,114,80),strength=1.1)
            elif t=='.':
                if indoor and not stone:planks(a,b,S,S,(115,81,48))
                else:stonework(a,b,S,S)
            elif t in ('g','o'):
                paint(im,'withered',a,b,S,S,(111,114,80),strength=1.12)
                if rng.random()<.14: rock(a+rng.randrange(12,35),b+rng.randrange(12,35),rng.randrange(4,8),(126,125,102))
                if rng.random()<.06: foliage(a+24,b+24,rng.randrange(6,10))
            elif t=='c':
                dist=distance[y,x]
                if dist>3:
                    paint(im,'withered',a,b,S,S,(101,107,82),strength=1.0)
                    if rng.random()<.10:rock(a+24,b+24,rng.randrange(6,12),(111,112,92))
                else:
                    paint(im,'cave',a,b,S,S,(101,104,96),strength=1.22)
                    for _ in range(1 if dist>1 else 2):rock(a+rng.randrange(8,40),b+rng.randrange(8,40),rng.randrange(10,18),(109,107,93))
            elif t=='d':
                paint(im,'dirt',a,b,S,S,(126,114,88),strength=1.2)
            elif t=='W':
                for k in range(6):
                    xx=a+rng.randrange(2,20);yy=b+rng.randrange(2,46)
                    line([(xx,yy),(xx+8,yy-1),(xx+15,yy)],rng.choice([(83,121,118),(62,103,103),(117,145,137)]))
            elif t=='s':
                for j in range(0,S,8):
                    rect((a,b+j,a+S-1,b+j+7),shade((148,142,124),rng.randint(-9,9)))
                    line([(a,b+j),(a+S-1,b+j)],(187,181,160),2);line([(a,b+j+6),(a+S-1,b+j+6)],(72,73,66),2)
            elif t=='k':planks(a,b,S,S,(133,97,57))
            elif t=='f':
                for k in range(5,48,9):
                    line([(a+k,b),(a+k,b+S-1)],(58,54,39),4)
                    for j in range(5,48,9):foliage(a+k,b+j,3)
            elif t=='p':foliage(a+24,b+24,19)
    # continuous crenellated fortifications / masonry partition walls
    if not indoor:
        recipes={'.':('paving',(130,128,114),1.15),'g':('withered',(111,114,80),1.12),'d':('dirt',(126,114,88),1.2)}
        blend_terrain_edges(im,floors,S,recipes);soften_natural_borders(im,floors,S,recipes,palette['W'])
    if not indoor:
        nature_layers(im,s,S);boardwalks(im,s,S)
    if indoor:
        interior_floor(im,s,S,rng)
        interior_walls(im,s,S)
    else:
        masonry(im,rows,S,(119,119,108))
    # Render each house as a Nordic timber building: foundations, fascia, planks,
    # ridged shingle roof, carved gables and chimney. Footprints match collisions.
    def roof(b):
        if draw_architecture(im,s,b,S):return
        a,b0=b['x']*S,b['y']*S;ww,hh=b['w']*S,b['h']*S;kind=b['roof']; ident=b['id']
        if ident!='jorrvaskr':
            rect((a+4,b0+8,a+ww-1,b0+hh-1),(49,47,35))
            stonework(a+3,b0+3,ww-7,hh-7,True)
        x0,y0,x1,y1=a+7,b0+6,a+ww-8,b0+hh-13
        color=(116,87,50) if kind in ('hall','wood') else (93,111,103) if kind=='palace' else (100,103,90)
        if ident=='bannered-mare':color=(130,100,55)
        vertical=hh>ww
        def shingle(x0,y0,x1,y1,c,vert=False):
            name='thatch' if kind in ('wood','hall') else 'slate'
            paint(im,name,x0,y0,x1-x0+1,y1-y0+1,c,turn=vert,strength=1.25)
        if ident=='jorrvaskr':
            cx=(x0+x1)//2;cy=(y0+y1)//2
            hull=[(cx,y0),(x1-9,y0+hh*.16),(x1,cy),(x1-9,y1-hh*.16),(cx,y1),(x0+9,y1-hh*.16),(x0,cy),(x0+9,y0+hh*.16)]
            poly([(x+3,y+6) for x,y in hull],(55,51,38))
            poly(hull,(68,46,29),(38,30,22))
            for k in range(11):
                dx=(k-5)*max(2,(x1-x0)//12);line([(cx+dx,y0+abs(dx)//2+5),(cx+dx,y1-abs(dx)//2-5)],shade(color,k*4-20),5)
            for yy in range(y0+18,y1-12,9):
                half=int((x1-x0)*.47*math.sin(math.pi*(yy-y0)/(y1-y0)))
                if half>3:line([(cx-half,yy),(cx+half,yy)],shade(color,rng.randint(-23,12)),2)
            line([(cx,y0),(cx,y1)],(183,139,72),8)
            for yy in (y0+6,y1-6):ellipse((cx-9,yy-9,cx+9,yy+9),(167,129,64),(55,40,23),2)
        elif vertical:
            mid=(x0+x1)//2
            shingle(x0,y0,mid,y1,shade(color,29),True);shingle(mid,y0,x1,y1,shade(color,-29),True)
            line([(mid,y0-2),(mid,y1+2)],(61,42,27),6);line([(mid-1,y0),(mid-1,y1)],(176,132,73),2)
            for yy in (y0,y1):line([(x0,yy),(mid,yy-2),(x1,yy)],(56,40,27),5)
        else:
            mid=(y0+y1)//2
            shingle(x0,y0,x1,mid,shade(color,31));shingle(x0,mid,x1,y1,shade(color,-29))
            line([(x0-1,mid),(x1+1,mid)],(62,43,29),6);line([(x0,mid-1),(x1,mid-1)],(179,137,77),2)
            for xx in (x0,x1):line([(xx,y0),(xx-2,mid),(xx,y1)],(56,40,27),5)
        # ornate palace roof tiers and stone forecourt
        if ident=='dragonsreach':
            for k in range(3):
                ax=x0+ww*(.08+k*.04);bx=x1-ww*(.08+k*.04);ay=y0+hh*(.08+k*.07);by=ay+hh*.17
                rect((ax,ay,bx,by),(49,49,35)); shingle(int(ax+3),int(ay+3),int(bx-3),int(by-3),(88+k*8,115+k*7,105+k*7))
                line([(ax,ay),(bx,ay)],(190,157,92),3)
            for xx in (x0+18,x1-18):
                ellipse((xx-12,y0+12,xx+12,y0+36),(155,157,141),(63,67,61),3)
            rect((x0+ww*.28,y1-18,x1-ww*.28,y1+4),(156,149,130),(67,66,54),3)
        if kind!='fort':
            xx=x0+16;yy=y0+17
            rect((xx+3,yy+4,xx+17,yy+20),(51,47,39));stonework(xx,yy,13,16,True)
            rect((xx+2,yy+2,xx+11,yy+11),(45,42,36))
        # draw entrance on the corresponding edge (not on its walkable cell)
        dx,dy=(b['dx']+.5)*S,(b['dy']+.5)*S
        if dy>=b0+hh: cx=max(a+12,min(a+ww-12,dx));cy=b0+hh-7;rect((cx-10,cy-7,cx+10,cy+4),(49,31,20),(175,139,79),2)
        elif dy<b0: cx=max(a+12,min(a+ww-12,dx));cy=b0+6;rect((cx-10,cy-3,cx+10,cy+9),(49,31,20),(175,139,79),2)
        elif dx<a: cy=max(b0+12,min(b0+hh-12,dy));rect((a+2,cy-10,a+10,cy+10),(49,31,20),(175,139,79),2)
        else:cy=max(b0+12,min(b0+hh-12,dy));rect((a+ww-10,cy-10,a+ww-2,cy+10),(49,31,20),(175,139,79),2)
    for b in s['buildings']:roof(b)
    if s['id']=='whiterun-city':
        # The plaza has concentric paving around the well and continuously
        # visible stair rails; the main western gate is framed by towers.
        cx,cy=24.5*S,47.5*S
        for r in (55,69):
            d.arc((cx-r,cy-r,cx+r,cy+r),0,360,fill=(171,159,133),width=3)
        for tx,ty in [(3,44),(3,48),(23,39),(25,39),(23,41),(25,41)]:
            # At the stair side use narrow rail accents, not an obstruction.
            if (tx,ty) in [(3,44),(3,48)]:
                aa,bb=tx*S,ty*S
                ellipse((aa+2,bb+2,aa+46,bb+46),(90,86,72),(47,47,37),3)
                ellipse((aa+8,bb+8,aa+39,bb+39),(160,152,132),(66,65,56),3)
            else:
                aa,bb=tx*S,ty*S;xx=aa+4 if tx==23 else aa+S-5
                rect((xx-2,bb,xx+2,bb+S-1),(163,157,137))
        # Talos statue plinth and the Skyforge eagle are visual accents.
        for xx,yy in [(28,30),(40,25)]:
            if rows[yy][xx] not in 'g.':continue
            aa,bb=xx*S,yy*S
            ellipse((aa+13,bb+13,aa+35,bb+35),(121,117,99),(58,57,48),2)
            line([(aa+24,bb+9),(aa+24,bb+33)],(182,177,154),5)
    if indoor:interior_decor(im,s,S,rng)
    else:street_detail(im,s,S)
    draw_props(im,s,S)
    # Ambient shadow along terrain and object boundaries, but never changes collision.
    # Slight film grain restores texture after vector detail was drawn.
    # Continuous low-frequency lighting avoids a flat tiled look. Soft
    # ambient occlusion on walkable cells near architectural boundaries.
    blocked=np.isin(terr,list('#HQFRmYpfv'))
    occ=Image.fromarray(np.uint8(blocked)*255).resize((W,H),Image.Resampling.NEAREST).filter(ImageFilter.GaussianBlur(radius=12))
    oc=np.asarray(occ,dtype=np.float32)/255
    walk=np.repeat(np.repeat(~blocked,S,axis=0),S,axis=1)
    macro=(np.asarray(broad,dtype=np.float32)-128)*.10+(np.asarray(medium,dtype=np.float32)-128)*.035
    arr=np.array(im,dtype=np.float32)
    arr+=((macro-oc*23*walk)+rnd.normal(0,1.1,(H,W)))[:,:,None]
    im=Image.fromarray(np.uint8(np.clip(arr,0,255)))
    im=bake_lighting(im,s,S) if indoor else outdoor_grade(im,s)
    target=ROOT/s['art'];target.parent.mkdir(parents=True,exist_ok=True)
    im.save(target,'WEBP',quality=78,method=5)
    print(target.relative_to(ROOT),im.size,target.stat().st_size)
for s in scenes:
    if len(sys.argv)==1 or s['id'] in sys.argv[1:] or 'exteriors' in sys.argv[1:] and not s['interior'] or 'interiors' in sys.argv[1:] and s['interior']:render(s)
