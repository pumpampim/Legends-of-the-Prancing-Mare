#!/usr/bin/env python3
"""Build original, deterministic top-down city art from the playable map.
Usage: python tools/art/render-city.py [cityId ...] (default: solitude falkreath).
CC0 photo materials; no extracted Skyrim textures. Optional authoring dependencies: Pillow, NumPy.
The browser only loads the WebP files; the grid remains authoritative.
"""
import json, random, math, subprocess, sys, hashlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from map_materials import paint, patch, blend_terrain_edges, soften_natural_borders
from map_objects import draw_props, stamp
from map_lighting import bake_lighting

ROOT=Path(__file__).resolve().parents[2]
S=48
scenes=json.loads(subprocess.check_output(['node','-e',"""global.window=global;require('./grid-core.js');require('./game-scene-data.js');require('./city-maps-data.js');require('./map-props.js');console.log(JSON.stringify(MareCityMaps.scenes.filter(s=>s.art&&s.cityId!=="whiterun").map(s=>({...s,props:MareMapProps.create(s)}))));"""],cwd=ROOT))
def shade(c,v): return tuple(max(0,min(255,round(a+v))) for a in c)
def render(s):
    rng=random.Random(31014+sum(map(ord,s['id'])))
    rnd=np.random.default_rng(413+int.from_bytes(hashlib.sha256(s['id'].encode()).digest()[:4],'big'))
    rows=s['rows']; w,h=len(rows[0]),len(rows); W,H=w*S,h*S
    terr=np.array([list(r) for r in rows])
    indoor=s['interior']; stone=s['surface']=='stone'; theme=s['theme']; cold=theme in ('snow','dawnstar','windhelm','winterhold'); ash=theme=='ash'; dwemer=theme=='markarth'; swamp=theme=='morthal'; autumn=theme=='riften'; capital=theme=='solitude'; forest=theme=='falkreath'; harbor=s['id']=='solitude-harbor'; citycliff=s['id']=='solitude-city'
    ground=(82,79,61) if indoor else (104,101,65)
    palette={'g':(103,108,66),'d':(139,122,87),'.':(129,125,110) if not indoor or stone else (114,79,46),
             'c':(83,83,70),'o':(91,96,59),'#':(95,93,82),'H':(93,92,69),'s':(135,130,113),
             'W':(54,91,92),'k':(127,90,54),'f':(91,82,52),'R':ground,'m':ground,'Y':ground,'F':ground,
             'Q':(100,77,51) if not stone else (117,115,103),'p':(106,110,66)}
    if capital:
        palette.update({'.':(142,140,130) if not indoor or stone else (108,79,56),'g':(93,100,66),'d':(126,115,91),'c':(92,94,93),'W':(46,83,99),'#':(116,116,111),'s':(139,137,129)})
    if forest:
        palette.update({'g':(81,94,58),'d':(119,103,71),'.':(124,119,100) if not indoor or stone else (106,74,46),'p':(73,95,53),'v':(94,90,66),'#':(96,84,66)})
    if cold:palette.update({'n':(177,190,195),'g':(162,174,178),'d':(134,137,133),'c':(96,110,117),'o':(168,181,186),'q':(154,167,173),'.':(144,148,149) if not indoor or stone else (104,83,60),'W':(61,95,111)})
    if ash:palette.update({'g':(109,102,92),'d':(120,107,94),'c':(83,78,78),'o':(92,88,84),'p':(106,97,82),'W':(61,77,87)})
    if swamp:palette.update({'g':(88,108,76),'W':(53,78,72),'d':(107,99,70)})
    if autumn:palette.update({'g':(120,119,61),'d':(143,118,78),'W':(49,83,92)})
    if dwemer:palette.update({'g':(116,109,91),'c':(108,105,98),'#':(132,125,108),'d':(127,122,103),'W':(50,93,105)})
    base=np.array([[palette.get(ch,ground) for ch in r] for r in rows], dtype=np.float32)
    distance=np.full((h,w),100,dtype=int);distance[terr!='c']=0
    for _ in range(12):
        padded=np.pad(distance,1,constant_values=100)
        distance=np.minimum.reduce([distance,padded[0:h,1:w+1]+1,padded[2:h+2,1:w+1]+1,padded[1:h+1,0:w]+1,padded[1:h+1,2:w+2]+1])
    base[(terr=='c')&(distance>3)]=[47,72,81] if citycliff else [96,98,84] if capital else [103,102,72]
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
        basec=((145,145,140) if not wall else (135,137,135)) if capital else ((119,116,104) if not wall else (111,106,94)) if forest else ((127,128,121) if not wall else (112,115,113))
        if cold:basec=(137,144,148) if not wall else (112,123,128)
        if dwemer:basec=(132,126,108) if not wall else (130,123,103)
        if ash:basec=(114,109,106) if not wall else (106,101,98)
        paint(im,'basalt' if ash else 'stone' if wall else 'paving',a,b,ww,hh,basec,strength=1.15)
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
            if t in ('Q','F','m','R','Y','p','T','v'):
                if indoor:
                    if stone:stonework(a,b,S,S)
                    else:planks(a,b,S,S,(115,81,48))
                elif t in ('F','R','m'):stonework(a,b,S,S)
                else:paint(im,'snow' if cold else 'basalt' if ash else 'forest' if swamp or forest else 'autumn' if autumn else 'withered',a,b,S,S,(180,193,201) if cold else (106,100,95) if ash else (91,108,76) if forest or swamp else (127,111,73) if autumn else (111,114,80),strength=1.1)
            elif t=='.':
                if indoor and not stone:planks(a,b,S,S,(115,81,48))
                else:stonework(a,b,S,S)
            elif t in ('g','o'):
                name='snow' if cold else 'basalt' if ash else 'forest' if forest or swamp else 'autumn' if autumn else 'withered'
                target=(180,193,201) if cold else (106,100,95) if ash else (91,108,76) if forest or swamp else (127,111,73) if autumn else (111,114,80)
                paint(im,name,a,b,S,S,target,strength=1.10)
                if not cold and not ash:
                    if rng.random()<.14: rock(a+rng.randrange(12,35),b+rng.randrange(12,35),rng.randrange(4,8),(126,125,102))
                    if rng.random()<.06: foliage(a+24,b+24,rng.randrange(6,10))
            elif t=='n':
                paint(im,'snow',a,b,S,S,(185,198,207),strength=1.15)
            elif t=='q':
                paint(im,'cave',a,b,S,S,(130,132,127),strength=1.24)
                if rng.random()<.3:rock(a+24,b+24,rng.randrange(8,15),(143,143,134))
            elif t=='c':
                dist=distance[y,x]
                if dist>3 and citycliff:
                    if rng.random()<.30:
                        yy=b+rng.randrange(4,S-5);line([(a+5,yy),(a+15,yy-2),(a+25,yy-1)],(60,89,98))
                elif dist>3:
                    paint(im,'forest' if forest else 'snow' if cold else 'basalt' if ash else 'withered',a,b,S,S,(94,101,84) if capital else (101,107,82),strength=1.0)
                    if rng.random()<.10:rock(a+24,b+24,rng.randrange(6,12),(111,112,92))
                else:
                    paint(im,'cave',a,b,S,S,(100,103,94),strength=1.20)
                    for _ in range(1 if dist>1 else 2):rock(a+rng.randrange(8,40),b+rng.randrange(8,40),rng.randrange(10,18),(109,107,93))
            elif t=='d':
                paint(im,'dirt',a,b,S,S,(141,141,137) if cold else (119,108,91) if ash else (126,114,88),strength=1.2)
            elif t=='W':
                for k in range(6):
                    xx=a+rng.randrange(2,20);yy=b+rng.randrange(2,46)
                    line([(xx,yy),(xx+8,yy-1),(xx+15,yy)],rng.choice([(83,121,118),(62,103,103),(117,145,137)]))
            elif t=='s':
                for j in range(0,S,8):
                    rect((a,b+j,a+S-1,b+j+7),shade((148,142,124),rng.randint(-9,9)))
                    line([(a,b+j),(a+S-1,b+j)],(187,181,160),2);line([(a,b+j+6),(a+S-1,b+j+6)],(72,73,66),2)
            elif t=='k':
                planks(a,b,S,S,(133,97,57))
                # Pier edges have dark timbers and mooring posts.
                if x>0 and row[x-1]=='W':
                    rect((a,b,a+5,b+S-1),(77,57,38))
                    ellipse((a+2,b+20,a+11,b+29),(106,74,45),(42,35,27),2)
                if y>0 and rows[y-1][x]=='W':
                    rect((a,b,a+S-1,b+5),(77,57,38))
                    ellipse((a+20,b+2,a+29,b+11),(106,74,45),(42,35,27),2)
            elif t=='f':
                for k in range(5,48,9):
                    line([(a+k,b),(a+k,b+S-1)],(58,54,39),4)
                    for j in range(5,48,9):foliage(a+k,b+j,3)
            elif t=='p':
                if forest or cold:
                    # Layered needle canopy viewed from above, contained within its blocked cell.
                    ellipse((a+4,b+8,a+47,b+47),(39,47,30))
                    for layer in range(3):
                        rad=20-layer*5;cy=b+23-layer*2;cx=a+24
                        pts=[]
                        for i in range(24):
                            angle=i*math.tau/24; r=rad*(1 if i%2==0 else .60)+rng.uniform(-1,1)
                            pts.append((cx+math.cos(angle)*r,cy+math.sin(angle)*r))
                        poly(pts,shade((42,77,49),layer*13),(38,56,36))
                        for i in range(12):
                            angle=i*math.tau/12
                            line([(cx,cy),(cx+math.cos(angle)*rad*.9,cy+math.sin(angle)*rad*.9)],shade((46,78,43),layer*13))
                    ellipse((a+22,b+17,a+26,b+21),(129,118,69))
                else:foliage(a+24,b+24,19)
            elif t=='v':
                ellipse((a+5,b+8,a+43,b+44),(70,67,48))
                rect((a+10,b+7,a+37,b+37),(109,104,86),(60,60,48),2)
                poly([(a+16,b+12),(a+16,b+4),(a+25,b+1),(a+33,b+4),(a+33,b+12)],(151,149,130),(79,76,61))
                line([(a+24,b+4),(a+24,b+13)],(93,92,76),2)
                if rng.random()<.3:foliage(a+31,b+33,4)
    # City-specific architecture: weathered stone plazas and walkable
    # courtyards, rather than uniform background tiling. These accents are
    # still aligned to cells and never imply a new collision obstacle.
    if s['art'].endswith('-v2.webp') and not indoor:
        for pt in s['points']:
            x,y=pt['x'],pt['y'];a=x*S;b=y*S
            if pt['id'] in ('market','port','harbor','highside','court','palace-court','entry','stone-quarter','gray-quarter'):
                # Small circular paver medallions around civic landmarks.
                cx,cy=a+24,b+24
                for r in (12,19):
                    d.arc((cx-r,cy-r,cx+r,cy+r),0,360,fill=(169,157,129) if not cold else (174,187,190),width=2)
        if autumn or swamp:
            # ponds/boardwalk borders retain impassable water cells but
            # have organically mottled shorelines and autumn reeds.
            for y,row in enumerate(rows):
                for x,t in enumerate(row):
                    if t not in ('g','n','.') or not any(0<=x+dx<w and 0<=y+dy<h and rows[y+dy][x+dx]=='W' for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))):continue
                    a=x*S;b=y*S
                    for i in range(14):
                        xx=a+rng.randrange(3,44);yy=b+rng.randrange(7,44)
                        line([(xx-2,yy),(xx,yy-rng.randrange(3,8)),(xx+2,yy)],(133,124,80) if autumn else (88,113,70))
    # continuous crenellated fortifications / masonry partition walls
    if not indoor:
        grassname='snow' if cold else 'basalt' if ash else 'forest' if forest or swamp else 'autumn' if autumn else 'withered'
        grasstone=(180,193,201) if cold else (106,100,95) if ash else (91,108,76) if forest or swamp else (127,111,73) if autumn else (111,114,80)
        pavetone=(137,144,148) if cold else (132,126,108) if dwemer else (114,109,106) if ash else (145,145,140) if capital else (119,116,104) if forest else (127,128,121)
        dirttone=(141,141,137) if cold else (119,108,91) if ash else (126,114,88)
        recipes={'.':('basalt' if ash else 'paving',pavetone,1.15),'g':(grassname,grasstone,1.1),'n':('snow',(185,198,207),1.15),'d':('dirt',dirttone,1.2)}
        blend_terrain_edges(im,rows,S,recipes);soften_natural_borders(im,rows,S,recipes,palette['W'])
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            if t!='#':continue
            a=x*S;b=y*S;stonework(a,b,S,S,True)
            for dx,dy,pts in [(0,-1,[(a,b),(a+S,b)]),(-1,0,[(a,b),(a,b+S)]),(0,1,[(a,b+S-1),(a+S,b+S-1)]),(1,0,[(a+S-1,b),(a+S-1,b+S)])]:
                if not(0<=x+dx<w and 0<=y+dy<h and rows[y+dy][x+dx]=='#'):line(pts,(62,58,51),3)
    # Render each house as a Nordic timber building: foundations, fascia, planks,
    # ridged shingle roof, carved gables and chimney. Footprints match collisions.
    def roof(b):
        a,b0=b['x']*S,b['y']*S;ww,hh=b['w']*S,b['h']*S;kind=b['roof']; ident=b['id']
        if kind=='ship':
            rect((a,b0,a+ww-1,b0+hh-1),(46,83,99))
        else:
            rect((a+4,b0+8,a+ww-1,b0+hh-1),(49,47,35))
            stonework(a+3,b0+3,ww-7,hh-7,True)
        x0,y0,x1,y1=a+7,b0+6,a+ww-8,b0+hh-13
        color={'wood':(111,83,49),'hall':(123,97,54),'palace':(93,111,103),'red':(116,65,57),'blue':(58,91,125),'stone':(103,105,98),'fort':(110,110,106),'ship':(128,91,51)}.get(kind,(100,103,90))
        if forest and kind in ('wood','hall'):color=(93,76,48)
        if cold or kind=='snow':color=(130,149,154) if kind!='fort' else (104,123,136)
        if kind=='dwemer':color=(151,132,88)
        if ident=='bannered-mare':color=(130,100,55)
        vertical=hh>ww
        def shingle(x0,y0,x1,y1,c,vert=False):
            name='redroof' if kind=='red' else 'thatch' if kind in ('wood','hall') and not (capital or cold or dwemer or ash) else 'slate'
            if kind=='snow' or cold: name='slate'
            paint(im,name,x0,y0,x1-x0+1,y1-y0+1,c,turn=vert,strength=1.25)
        if s['id']=='tel-mithryn-city' and ident=='tower':
            cx=(x0+x1)//2;cy=(y0+y1)//2;rx=(x1-x0)//2-4;ry=(y1-y0)//2-4
            ellipse((cx-rx+4,cy-ry+8,cx+rx+4,cy+ry+8),(54,45,43))
            for i in range(9,0,-1):
                r1=max(3,rx*i//9);r2=max(3,ry*i//9)
                ellipse((cx-r1,cy-r2,cx+r1,cy+r2),shade((143,99,82),int((9-i)*3)),(89,61,55))
            for k in range(23):
                a0=rng.random()*math.tau;r=rng.uniform(.25,.95)
                xx=cx+math.cos(a0)*rx*r;yy=cy+math.sin(a0)*ry*r
                ellipse((xx-4,yy-3,xx+4,yy+3),shade((167,120,98),rng.randrange(-14,15)))
            ellipse((cx-9,cy-7,cx+9,cy+7),(182,137,109),(94,66,50),2)
        elif ash and kind in ('stone','hall'):
            # Dunmeri ashlands: curved shell-shaped roofs, dark basalt ribbing.
            cx=(x0+x1)//2;cy=(y0+y1)//2;rx=(x1-x0)//2;ry=(y1-y0)//2
            ellipse((cx-rx,cy-ry,cx+rx,cy+ry),(96,78,59),(58,48,42),4)
            for i in range(8,0,-1):
                ellipse((cx-rx*i/8,cy-ry*i/8,cx+rx*i/8,cy+ry*i/8),shade((139,113,84),(8-i)*2),(91,76,57))
            line([(cx-rx+5,cy),(cx+rx-5,cy)],(79,60,45),4)
        elif dwemer and kind in ('dwemer','stone','fort'):
            # Flat Dwemer masonry and bronze circular architectural insets.
            stonework(x0,y0,x1-x0,y1-y0,True)
            cx=(x0+x1)//2;cy=(y0+y1)//2;r=min(x1-x0,y1-y0)//3
            rect((x0+7,y0+7,x1-7,y1-7),(136,125,94),(78,73,55),3)
            for i in range(3):rect((x0+10+i*5,y0+10+i*5,x1-10-i*5,y1-10-i*5),shade((146,134,103),i*7),(95,83,59),2)
            ellipse((cx-r,cy-r,cx+r,cy+r),(139,117,72),(91,79,51),4)
            ellipse((cx-r//2,cy-r//2,cx+r//2,cy+r//2),(165,144,82),(84,75,52),3)
        elif ident in ('windmill','lighthouse'):
            cx=(x0+x1)//2;cy=(y0+y1)//2;r=min(x1-x0,y1-y0)//2-3
            ellipse((cx-r+5,cy-r+7,cx+r+5,cy+r+7),(52,54,46))
            ellipse((cx-r,cy-r,cx+r,cy+r),(139,136,119),(63,61,51),4)
            for i in range(r-4,2,-6):ellipse((cx-i,cy-i,cx+i,cy+i),shade((111,112,102),(r-i)//2),(75,76,68))
            if ident=='windmill':
                for angle in [math.pi/4,3*math.pi/4,5*math.pi/4,7*math.pi/4]:
                    dx,dy=math.cos(angle),math.sin(angle);hx,hy=-dy,dx
                    poly([(cx+dx*4+hx*4,cy+dy*4+hy*4),(cx+dx*r+hx*10,cy+dy*r+hy*10),(cx+dx*r-hx*7,cy+dy*r-hy*7),(cx+dx*4-hx*4,cy+dy*4-hy*4)],(182,170,133),(83,66,46))
                ellipse((cx-8,cy-8,cx+8,cy+8),(137,95,58),(51,43,32),2)
            else:
                ellipse((cx-r//2,cy-r//2,cx+r//2,cy+r//2),(66,67,61),(177,173,144),3)
                for k in range(10):
                    xx=cx+rng.randint(-8,8);yy=cy+rng.randint(-8,8);ellipse((xx-2,yy-2,xx+2,yy+2),rng.choice([(218,105,33),(245,171,50),(245,214,106)]))
        elif kind=='ship':
            cx=(x0+x1)//2;cy=(y0+y1)//2
            poly([(x0,cy),(x0+ww*.15,y0),(x1-ww*.15,y0),(x1,cy),(x1-ww*.15,y1),(x0+ww*.15,y1)],(57,42,29),(43,33,23))
            planks(int(x0+ww*.16),y0+6,int(ww*.66),max(10,y1-y0-12),(128,94,59))
            for xx in (x0+ww*.3,x0+ww*.65):
                ellipse((xx-5,cy-5,xx+5,cy+5),(181,147,93),(49,39,26),2)
                line([(xx,cy),(xx,cy-hh*.35)],(210,190,144),3)
            line([(x0+8,cy),(x1-8,cy)],(86,57,32),3)
        elif kind=='fort':
            # Castles are stone keeps with parapet walks and round corner towers.
            stonework(x0,y0,x1-x0,y1-y0,True)
            ax,ay,bx,by=x0+11,y0+11,x1-11,y1-11
            if bx>ax and by>ay:
                shingle(ax,ay,bx,by,(96,98,95))
            for tx,ty in [(x0+13,y0+13),(x1-13,y0+13),(x0+13,y1-13),(x1-13,y1-13)]:
                ellipse((tx-12,ty-12,tx+12,ty+12),(167,164,157),(70,72,70),3)
                ellipse((tx-6,ty-6,tx+6,ty+6),(100,103,100),(79,80,74))
            for xx in range(x0+10,x1-10,15):
                for yy in (y0+3,y1-4):rect((xx,yy-3,xx+8,yy+3),(180,176,168),(89,88,84))
        elif ident=='jorrvaskr':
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
        if kind not in ('fort','ship','blue') and ident!='windmill':
            xx=x0+16;yy=y0+17
            rect((xx+3,yy+4,xx+17,yy+20),(51,47,39));stonework(xx,yy,13,16,True)
            rect((xx+2,yy+2,xx+11,yy+11),(45,42,36))
        if kind=='blue':
            # Blue Palace's blue domed roof and ornate central wings.
            cx=(x0+x1)//2;cy=(y0+y1)//2;rad=min(x1-x0,y1-y0)//3
            ellipse((cx-rad+5,cy-rad+8,cx+rad+5,cy+rad+8),(44,46,53))
            for i in range(rad,2,-3):
                c=shade((66,100,138),int((rad-i)*.30))
                ellipse((cx-i,cy-i,cx+i,cy+i),c)
            for k in range(12):
                a=k*math.tau/12;line([(cx,cy),(cx+math.cos(a)*rad,cy+math.sin(a)*rad)],(52,68,85),2)
            ellipse((cx-7,cy-7,cx+7,cy+7),(180,159,99),(79,78,65),2)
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
    if s['id']=='solitude-city':
        # The market's timber platform and well plaza, ornamental palace court.
        cx,cy=16.5*S,28.5*S
        for rad in (31,40):d.arc((cx-rad,cy-rad,cx+rad,cy+rad),0,360,fill=(168,164,153),width=3)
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
    im=bake_lighting(im,s,S)
    target=ROOT/s['art'];target.parent.mkdir(parents=True,exist_ok=True)
    if target.name.endswith('-v2.webp'):
        im=im.resize((w*36,h*36),Image.Resampling.LANCZOS);im.save(target,'WEBP',quality=67,method=5)
    else:im.save(target,'WEBP',quality=78,method=5)
    print(target.relative_to(ROOT),im.size,target.stat().st_size)
for s in scenes:
    if len(sys.argv)==1 or s['cityId'] in sys.argv[1:] or 'new' in sys.argv[1:] and s['art'].endswith('-v2.webp') or 'new-exterior' in sys.argv[1:] and s['art'].endswith('-v2.webp') and not s['interior']:render(s)
