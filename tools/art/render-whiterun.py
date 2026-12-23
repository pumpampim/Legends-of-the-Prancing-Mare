#!/usr/bin/env python3
"""Build original, deterministic top-down Whiterun art from the playable map.
No extracted Skyrim textures. Optional authoring dependencies: Pillow, NumPy.
The browser only loads the WebP files; the grid remains authoritative.
"""
import json, random, math, subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT=Path(__file__).resolve().parents[2]
S=48
scenes=json.loads(subprocess.check_output(['node','-e',"""global.window=global;require('./grid-core.js');require('./game-scene-data.js');require('./city-maps-data.js');console.log(JSON.stringify(MareCityMaps.scenes.filter(s=>s.art)));"""],cwd=ROOT))
def shade(c,v): return tuple(max(0,min(255,round(a+v))) for a in c)
def render(s):
    rng=random.Random(31014+sum(map(ord,s['id'])))
    rnd=np.random.default_rng(413)
    rows=s['rows']; w,h=len(rows[0]),len(rows); W,H=w*S,h*S
    terr=np.array([list(r) for r in rows])
    indoor=s['interior']; stone=s['surface']=='stone'
    ground=(82,79,61) if indoor else (104,101,65)
    palette={'g':(103,108,66),'d':(139,122,87),'.':(129,125,110) if not indoor or stone else (114,79,46),
             'c':(83,83,70),'o':(91,96,59),'#':(95,93,82),'H':(93,92,69),'s':(135,130,113),
             'W':(54,91,92),'k':(127,90,54),'f':(91,82,52),'R':ground,'m':ground,'Y':ground,'F':ground,
             'Q':(100,77,51) if not stone else (117,115,103),'p':(106,110,66)}
    base=np.array([[palette.get(ch,ground) for ch in r] for r in rows], dtype=np.float32)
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
        pts=[(x+math.cos(a)*r*rng.uniform(.65,1.1),y+math.sin(a)*r*rng.uniform(.65,1.13)) for a in [i*math.tau/7 for i in range(7)]]
        poly([(a+4,b+5) for a,b in pts],(53,54,43))
        c=shade(basec,rng.randint(-19,18));poly(pts,c,(66,68,57))
        poly([pts[0],pts[1],(x,y),pts[-1]],shade(c,-24))
        poly([pts[3],pts[4],pts[5],(x,y)],shade(c,21))
    def foliage(x,y,r,gold=False):
        ellipse((x-r+6,y-r+8,x+r+8,y+r+8),(46,49,32))
        colors=[(76,92,46),(91,108,53),(118,126,60),(64,78,39)] if not gold else [(146,108,42),(190,150,55),(212,174,79),(129,94,38)]
        for i in range(int(r*5)):
            a=rng.random()*math.tau;rho=r*math.sqrt(rng.random());xx=x+math.cos(a)*rho; yy=y+math.sin(a)*rho
            t=rng.uniform(2,5.5);c=shade(rng.choice(colors),rng.randrange(-9,10))
            ellipse((xx-t,yy-t,xx+t,yy+t),c)
        for i in range(10):
            a=rng.random()*math.tau;rho=r*.8*rng.random()
            xx=x+math.cos(a)*rho;yy=y+math.sin(a)*rho
            d.point((xx,yy),fill=(191,178,102) if gold else (158,161,91))
    def stonework(a,b,ww,hh,wall=False):
        basec=(134,130,114) if not wall else (143,139,123)
        for j in range(0,hh,9):
            offset=0 if j%18==0 else -6
            for i in range(offset,ww,13):
                x0=max(a,a+i); x1=min(a+ww-1,a+i+12); y0=b+j;y1=min(b+hh-1,b+j+8)
                if x0>=x1 or y0>=y1:continue
                c=shade(basec,rng.randint(-25,22))
                rect((x0,y0,x1,y1),(67,65,58))
                if x1-x0>3 and y1-y0>3:
                    poly([(x0+1,y0+2),(x1-2,y0+1),(x1-1,y1-2),(x0+2,y1-1)],c)
                    line([(x0+2,y0+2),(x1-2,y0+1)],shade(c,23))
                    if rng.random()<.25:d.point((x0+3,y0+4),fill=shade(c,-24))
    def planks(a,b,ww,hh,c):
        for j in range(0,hh,7):
            col=shade(c,rng.randint(-20,17));y=b+j;y1=min(b+hh-1,y+6)
            rect((a,y,a+ww-1,y1),col)
            line([(a,y1),(a+ww-1,y1)],shade(c,-38))
            if y1>y:
                line([(a,y),(a+ww-1,y)],shade(col,12))
            for _ in range(max(1,ww//22)):
                x=a+rng.randrange(max(1,ww-3));line([(x,y+2),(min(a+ww-1,x+rng.randrange(3,19)),y+2)],shade(col,-11))
    # Surrounding tundra is not a uniform rock field: expose rocky ledges
    # only along the hill itself and use varied grassy slopes farther away.
    # Texture paving in irregular rows; grass tuft detail and cliff facets.
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            a=x*S;b=y*S
            if t=='.':
                if indoor and not stone:planks(a,b,S,S,(115,81,48))
                else:stonework(a,b,S,S)
            elif t=='g' or t=='o':
                for _ in range(30 if t=='g' else 17):
                    xx=a+rng.randrange(2,S-3);yy=b+rng.randrange(3,S-2);k=rng.randrange(2,7)
                    col=rng.choice([(116,122,71),(135,135,80),(75,87,47),(155,144,82),(94,102,57)])
                    line([(xx-2,yy),(xx,yy-k),(xx+1,yy)],col)
                if rng.random()<.25: rock(a+rng.randrange(12,35),b+rng.randrange(12,35),rng.randrange(4,10),(126,125,102))
                if rng.random()<.12: foliage(a+24,b+24,rng.randrange(6,12))
            elif t=='c':
                dist=distance[y,x]
                if dist>3:
                    c=(103,102,72)
                    for _ in range(21):
                        xx=a+rng.randrange(S);yy=b+rng.randrange(3,S);line([(xx,yy),(xx+1,yy-rng.randrange(2,5))],shade(c,rng.randint(-25,25)))
                    if rng.random()<.20:rock(a+24,b+24,rng.randrange(6,16),(111,112,92))
                else:
                    for _ in range(2 if dist>1 else 3):rock(a+rng.randrange(8,40),b+rng.randrange(8,40),rng.randrange(12,22),(109,107,93))
            elif t=='d':
                for _ in range(20):
                    xx=a+rng.randrange(S);yy=b+rng.randrange(S);d.point((xx,yy),fill=rng.choice([(96,87,62),(161,142,101),(182,163,120)]))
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
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            if t!='#':continue
            a=x*S;b=y*S
            rect((a+2,b+7,a+S-1,b+S-1),(47,47,37))
            stonework(a+3,b+2,S-6,S-9,True)
            if not indoor:
                for k in (3,21,38):
                    rect((a+k,b+2,a+k+7,b+9),(189,179,156),(100,96,81))
                    rect((a+k,b+S-14,a+k+7,b+S-7),(164,158,138),(88,82,69))
    # Render each house as a Nordic timber building: foundations, fascia, planks,
    # ridged shingle roof, carved gables and chimney. Footprints match collisions.
    def roof(b):
        a,b0=b['x']*S,b['y']*S;ww,hh=b['w']*S,b['h']*S;kind=b['roof']; ident=b['id']
        rect((a+4,b0+8,a+ww-1,b0+hh-1),(49,47,35))
        stonework(a+3,b0+3,ww-7,hh-7,True)
        x0,y0,x1,y1=a+7,b0+6,a+ww-8,b0+hh-13
        color=(116,87,50) if kind in ('hall','wood') else (93,111,103) if kind=='palace' else (100,103,90)
        if ident=='bannered-mare':color=(130,100,55)
        vertical=hh>ww
        def shingle(x0,y0,x1,y1,c,vert=False):
            if vert:
                for xx in range(x0,x1,8):
                    for yy in range(y0,y1,13):
                        col=shade(c,rng.randint(-23,23));rect((xx,yy,min(x1,xx+7),min(y1,yy+12)),col,(65,58,43))
                        line([(xx+1,yy+1),(xx+1,min(y1,yy+10))],shade(col,23))
            else:
                for yy in range(y0,y1,8):
                    for xx in range(x0-4 if (yy-y0)%16 else x0,x1,13):
                        xa=max(x0,xx);xb=min(x1,xx+12);yb=min(y1,yy+7)
                        col=shade(c,rng.randint(-25,24));rect((xa,yy,xb,yb),col,(63,54,38))
                        if xb-xa>2:line([(xa+1,yy+1),(xb-1,yy+1)],shade(col,25))
        if ident=='jorrvaskr':
            cx=(x0+x1)//2;cy=(y0+y1)//2
            hull=[(cx,y0),(x1-9,y0+hh*.16),(x1,cy),(x1-9,y1-hh*.16),(cx,y1),(x0+9,y1-hh*.16),(x0,cy),(x0+9,y0+hh*.16)]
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
    # Individual points of interest: awnings, stone well, Gildergreen, forge,
    # tables/counters with crockery. Everything stays within blocked cells.
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            a=x*S;b=y*S;cx=a+24;cy=b+24
            if t=='Y':
                if s['id']=='whiterun-city':
                    if (x,y)!=(24,33):continue
                    ellipse((cx-72,cy-72,cx+72,cy+72),(139,133,108),(59,58,47),5)
                    ellipse((cx-63,cy-63,cx+63,cy+63),(86,84,53),(175,165,136),4)
                    # sacred tree, visible above the city roofs
                    foliage(cx,cy,57,True)
                    continue
                ellipse((a+1,b+1,a+47,b+47),(140,134,106),(72,69,57),3);foliage(cx,cy,20,True)
            elif t=='R':
                ellipse((a+4,b+6,a+45,b+47),(49,47,38));ellipse((a+3,b+3,a+44,b+44),(155,150,129),(68,67,54),3)
                ellipse((a+11,b+11,a+36,b+36),(45,83,82),(113,105,82),3);line([(a+16,b+22),(a+31,b+19)],(107,145,135),2)
            elif t=='m':
                rect((a+5,b+8,a+45,b+44),(53,44,31));rect((a+5,b+5,a+43,b+30),(159,121,68),(70,53,33),2)
                for k in range(5):
                    rect((a+6+k*7,b+6,a+12+k*7,b+29), (78,105,108) if k%2==0 else (196,166,91))
                for k in range(4):ellipse((a+8+k*8,b+33,a+14+k*8,b+39),rng.choice([(145,60,37),(188,151,64),(113,131,64)]),(64,57,38))
            elif t=='F':
                ellipse((a+2,b+5,a+46,b+47),(55,48,38));ellipse((a+2,b+2,a+45,b+45),(124,119,106),(62,59,49),3);ellipse((a+9,b+9,a+38,b+38),(55,42,31),(82,64,42),2)
                for k in range(24):
                    xx=cx+rng.randint(-10,10);yy=cy+rng.randint(-10,10);ellipse((xx-2,yy-2,xx+2,yy+2),rng.choice([(218,105,33),(245,171,50),(180,65,30),(245,214,106)]))
            elif t=='Q':
                rect((a+3,b+7,a+46,b+46),(56,44,30));planks(a+3,b+3,42,38,(124,86,47))
                for _ in range(3):
                    xx=a+rng.randrange(8,38);yy=b+rng.randrange(8,34);ellipse((xx-4,yy-4,xx+4,yy+4),(166,148,106),(79,61,39))
    # Ambient shadow along terrain and object boundaries, but never changes collision.
    # Slight film grain restores texture after vector detail was drawn.
    arr=np.array(im,dtype=np.float32);arr+=rnd.normal(0,1.8,(H,W))[:,:,None]
    im=Image.fromarray(np.uint8(np.clip(arr,0,255)))
    target=ROOT/s['art'];target.parent.mkdir(parents=True,exist_ok=True)
    im.save(target,'WEBP',quality=78,method=5)
    print(target.relative_to(ROOT),im.size,target.stat().st_size)
for s in scenes:render(s)
