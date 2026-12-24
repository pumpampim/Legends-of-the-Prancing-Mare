"""Continuous weathered timber floors, carved trim and grounded décor.
Art only; gameplay positions and collision remain authored in city maps.
"""
import math
import random
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageChops
from map_materials import patch
from map_objects import stamp

def interior_floor(im,s,S,rng):
    W,H=im.size; theme=s['theme'];wood=s['surface']=='wood'
    if wood:
        col=(95,73,53) if theme not in ('riften','falkreath','morthal') else (87,65,46)
        if theme=='solitude':col=(104,79,56)
        if s['id']=='windhelm-company':col=(83,72,60)
        if s['id']=='raven-rock-caerellius':col=(107,79,53)
        # Long staggered boards, sampled in world space with varying widths
        # and lengths; no repeating rectangular panel seams.
        floor=patch('wood',0,0,W,H,col,strength=1.13,size=(W if W<320 else 317,94))
        d=ImageDraw.Draw(floor);y=0
        while y<H:
            bh=rng.randint(9,17);x=-rng.randint(0,160)
            while x<W:
                length=rng.randint(85,240)
                x0=max(0,x);x1=min(W,x+length)
                if x1>x0:
                    shade=rng.randint(-9,9);c=tuple(max(0,min(255,a+shade)) for a in col)
                    pg=patch('wood',x0+rng.randrange(317),y+rng.randrange(90),x1-x0,min(bh,H-y),c,strength=.87,size=(317,94))
                    floor.paste(pg,(x0,y))
                    d.line((x0,y,x1,y),fill=(65,49,35),width=1)
                    if 0<x<W:
                        d.line((x,y+1,x,y+bh-1),fill=(64,48,35),width=1)
                        for yy in (y+3,y+bh-3):d.ellipse((x+3,yy-1,x+4,yy),fill=(41,33,26))
                x+=length
            y+=bh
        # Hand-worn footpaths and subtle ambient grain, unrelated to tile size.
    else:
        color=(111,107,94) if theme!='markarth' else (110,103,87)
        if s['id']=='windhelm-argonian':color=(94,99,90)
        color={'raven-rock-morvayn':(123,108,84),'raven-rock-temple':(101,86,68),'raven-rock-ienth':(113,99,80),'raven-rock-alor':(120,105,87),'raven-rock-glover':(92,88,83),'raven-rock-bulwark':(96,94,83),'raven-rock-abandoned':(87,87,73)}.get(s['id'],color)
        floor=patch('paving' if theme!='ash' else 'basalt',0,0,W,H,color,strength=1.13,size=173)
    if s['id'] in ('winterhold-elements','winterhold-attainment','winterhold-countenance','winterhold-archmage'):
        # Cold, circular College stonework around the actual magical feature.
        # Only carved floor inlays; walls and furniture are composited later.
        floor=patch('paving',0,0,W,H,(96,104,115),strength=1.12,size=181)
        center={'winterhold-elements':(13,8),'winterhold-attainment':(11.5,8.5),'winterhold-countenance':(11.5,7.5),'winterhold-archmage':(13,14)}[s['id']]
        cx,cy=center[0]*S,center[1]*S
        layer=Image.new('RGBA',(W,H));d=ImageDraw.Draw(layer)
        for radius in (2.65,2.77,4.1,4.23):
            rr=radius*S;d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),outline=(47,53,64,140),width=3)
            d.ellipse((cx-rr+2,cy-rr+2,cx+rr-2,cy+rr-2),outline=(161,171,174,95),width=2)
        for k in range(16):
            ang=k*math.tau/16;ux,uy=math.cos(ang),math.sin(ang)
            d.line((cx+ux*2.83*S,cy+uy*2.83*S,cx+ux*4.05*S,cy+uy*4.05*S),fill=(65,73,82,110),width=2)
        floor=Image.alpha_composite(floor.convert('RGBA'),layer).convert('RGB')
    if s['id'].startswith('tel-mithryn-'):
        # Living bark chambers: root grain and worn earth, no Nord plank
        # boards. Fungal ribs radiate gently through a continuous surface.
        earth=np.array(patch('cave',0,0,W,H,(89,69,48),strength=1.35,size=round(S*4.2)),np.float32)
        woodgrain=np.array(patch('wood',29,41,W,H,(101,78,52),strength=1.05,size=(round(S*5.2),round(S*2.7))),np.float32)
        yy,xx=np.ogrid[:H,:W];cx=W*.50;cy=H*.49;angle=np.arctan2((yy-cy)/H,(xx-cx)/W);rad=np.hypot((xx-cx)/W,(yy-cy)/H)
        grain=(.48+.52*np.cos(angle*13+rad*12+.45*np.sin(rad*54)))**2
        alpha=np.clip((grain+.15)*.47,0,.56)
        floor=Image.fromarray(np.uint8(np.clip(earth*(1-alpha[...,None])+woodgrain*alpha[...,None] + (grain-.5)[...,None]*12,0,255)))
    a=np.asarray(floor,dtype=np.float32).copy();yy,xx=np.ogrid[:H,:W]
    shade=(4*np.sin(xx*.012+yy*.008)+3*np.sin(yy*.08-xx*.06))
    if s['id'] in ('windhelm-argonian','windhelm-company'):
        # Weathered, damp dockside edges rather than a pristine warm cottage.
        edge=np.exp(-np.minimum(np.minimum(xx,W-1-xx),np.minimum(yy,H-1-yy))/(S*1.5))
        grain=(.5+.5*np.sin(xx*.023+yy*.013))*(.5+.5*np.cos(xx*.009-yy*.036))
        shade=shade-edge*(8+9*grain)
    a+=shade[:,:,None];im.paste(Image.fromarray(np.uint8(np.clip(a,0,255))))
    # Entry threshold follows the actual portal tile and architecture.
    entry=next((p for p in s['points'] if p['id']=='entry'),None)
    if entry:
        x=entry['x']*S;y=(entry['y']+1)*S
        d=ImageDraw.Draw(im);d.rectangle((x+3,y-9,x+S-3,y-1),fill=(98,72,48) if wood else (147,137,111))

def interior_water(im,s,S):
    # A true floor opening into the Riften salmon hatchery. This is a
    # built rectangular basin, so timber coping aligns to the grid's real
    # blocked water cells instead of painting a passable rug over them.
    from map_materials import _water_patch
    rows=s['rows'];w,h=len(rows[0]),len(rows);W,H=im.size
    cells=[(x,y) for y,row in enumerate(rows) for x,ch in enumerate(row) if ch=='W']
    if not cells:return
    mask=Image.new('L',(W,H));d=ImageDraw.Draw(mask)
    for x,y in cells:d.rectangle((x*S,y*S,(x+1)*S-1,(y+1)*S-1),fill=255)
    water=_water_patch(0,0,W,H,(40,70,65))
    im.paste(water,(0,0),mask)
    d=ImageDraw.Draw(im);q=set(cells)
    for x,y in cells:
        x0,y0=x*S,y*S;x1,y1=(x+1)*S-1,(y+1)*S-1
        for dx,dy,xy in [(-1,0,(x0,y0,x0,y1)),(1,0,(x1,y0,x1,y1)),(0,-1,(x0,y0,x1,y0)),(0,1,(x0,y1,x1,y1))]:
            if (x+dx,y+dy) in q:continue
            d.line(xy,fill=(32,26,19),width=10)
            d.line(xy,fill=(108,84,54),width=4)
    # Subtle silvery fish silhouettes are baked scenery, not loot or targets.
    for i,(x,y) in enumerate(cells):
        if (x*17+y*23)%11:continue
        cx=x*S+S*.53;cy=y*S+S*.49
        d.ellipse((cx-8,cy-2,cx+8,cy+2),fill=(83,108,96))
        d.polygon([(cx-6,cy),(cx-12,cy-4),(cx-12,cy+4)],fill=(72,92,83))

def interior_walls(im,s,S):
    from city_surfaces import masonry
    rows=s['rows'];w,h=len(rows[0]),len(rows);W,H=im.size
    if s['id'] in ('winterhold-elements','winterhold-attainment','winterhold-countenance','winterhold-archmage'):
        # Cold, circular College stonework around the actual magical feature.
        # Only carved floor inlays; walls and furniture are composited later.
        floor=patch('paving',0,0,W,H,(96,104,115),strength=1.12,size=181)
        center={'winterhold-elements':(13,8),'winterhold-attainment':(11.5,8.5),'winterhold-countenance':(11.5,7.5),'winterhold-archmage':(13,14)}[s['id']]
        cx,cy=center[0]*S,center[1]*S
        layer=Image.new('RGBA',(W,H));d=ImageDraw.Draw(layer)
        for radius in (2.65,2.77,4.1,4.23):
            rr=radius*S;d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),outline=(47,53,64,140),width=3)
            d.ellipse((cx-rr+2,cy-rr+2,cx+rr-2,cy+rr-2),outline=(161,171,174,95),width=2)
        for k in range(16):
            ang=k*math.tau/16;ux,uy=math.cos(ang),math.sin(ang)
            d.line((cx+ux*2.83*S,cy+uy*2.83*S,cx+ux*4.05*S,cy+uy*4.05*S),fill=(65,73,82,110),width=2)
        floor=Image.alpha_composite(floor.convert('RGBA'),layer).convert('RGB')
    if s['id'].startswith('tel-mithryn-'):
        # Fungal architecture has continuous organic ribs, not plank
        # panels. Smooth the wall silhouette below cell scale while keeping
        # the center of every blocked cell visibly solid.
        from scipy import ndimage
        grid=np.array([list(r) for r in rows]);Y,X=np.mgrid[0:H,0:W].astype(np.float32)
        gx=(X+.5)/S-.5+.13*np.sin(Y*.047+X*.028);gy=(Y+.5)/S-.5+.12*np.cos(X*.041-Y*.027)
        ix=np.floor(gx).astype(int);iy=np.floor(gy).astype(int);u=gx-ix;v=gy-iy
        def at(x,y):return (grid[np.clip(y,0,h-1),np.clip(x,0,w-1)]=='#').astype(np.float32)
        alpha=at(ix,iy)*(1-u)*(1-v)+at(ix+1,iy)*u*(1-v)+at(ix,iy+1)*(1-u)*v+at(ix+1,iy+1)*u*v
        q=np.clip((alpha-.17)/.64,0,1);q=q*q*(3-2*q)
        shadow=Image.fromarray(np.uint8(q*185)).filter(ImageFilter.GaussianBlur(radius=S*.15));shift=Image.new('L',(W,H));shift.paste(shadow,(round(S*.07),round(S*.11)));im.paste((24,17,14),(0,0,W,H),shift)
        bark=np.array(patch('cave',19,37,W,H,(89,61,40),strength=1.2,size=round(S*4.4)),np.float32)
        grain=np.array(patch('dirt',77,16,W,H,(102,71,45),strength=1.15,size=round(S*4.1)),np.float32)
        ribs=.5+.5*np.sin(X*.045+Y*.018+.85*np.sin(Y*.035)+.7*np.sin(X*.011-Y*.02))
        bark=bark*(1-ribs[...,None]*.44)+grain*ribs[...,None]*.44
        edge=ndimage.distance_transform_edt(q>.52)
        lip=np.clip((edge-1)/5,0,1)*(1-np.clip((edge-S*.15)/(S*.16),0,1))
        shade=(np.clip(edge/(S*.17),0,1)-1)*32+lip*(23+11*ribs)
        bark+=shade[...,None]
        im.paste(Image.fromarray(np.uint8(np.clip(bark,0,255))),(0,0),Image.fromarray(np.uint8(q*255)))
        return
    if s['surface']=='stone' or s['theme'] in ('markarth','solitude','ash'):
        col={'raven-rock-morvayn':(132,112,83),'raven-rock-temple':(119,101,77),'raven-rock-ienth':(122,107,86),'raven-rock-alor':(126,110,88),'raven-rock-glover':(94,90,82),'raven-rock-bulwark':(102,100,92),'raven-rock-abandoned':(90,88,79),'raven-rock-caerellius':(126,117,101)}.get(s['id'],(107,102,90))
        masonry(im,rows,S,col,'stone')
        return
    wall=Image.new('L',(W,H));wd=ImageDraw.Draw(wall)
    posts=[]
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            if t!='#':continue
            cx,cy=(x+.5)*S,(y+.5)*S;r=.36*S
            wd.rectangle((cx-r,cy-r,cx+r,cy+r),fill=255)
            dirs=[]
            for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
                if 0<=x+dx<w and 0<=y+dy<h and rows[y+dy][x+dx]=='#':
                    dirs.append((dx,dy));wd.line([(cx,cy),((x+dx+.5)*S,(y+dy+.5)*S)],fill=255,width=int(r*2))
            if len(dirs)!=2 or dirs and dirs[0][0]+dirs[1][0]!=0 or dirs and dirs[0][1]+dirs[1][1]!=0 or x%5==0 and y%5==0:posts.append((cx,cy))
    shadow=wall.filter(ImageFilter.GaussianBlur(8)).point(lambda v:int(v*.63));shift=Image.new('L',(W,H));shift.paste(shadow,(5,8));im.paste((26,19,13),(0,0,W,H),shift)
    # Solid aged oak, inner coping, narrow highlight and dark shadowed edges.
    q=wall.filter(ImageFilter.MaxFilter(5));foundation=patch('stone',0,0,W,H,(86,78,66),strength=1.1);im.paste(foundation,(0,0),q)
    timber=patch('wood',7,13,W,H,(72,51,35),strength=.90,size=(197,87))
    im.paste(timber,(0,0),wall);edge=ImageChops.subtract(wall,wall.filter(ImageFilter.MinFilter(5)));im.paste((117,87,56),(0,0,W,H),edge)
    d=ImageDraw.Draw(im)
    for cx,cy in posts:
        r=S*.31;d.rectangle((cx-r,cy-r,cx+r,cy+r),fill=(83,57,38),outline=(48,34,25),width=2)
        d.rectangle((cx-r+4,cy-r+4,cx+r-4,cy+r-4),outline=(131,98,63),width=2)
        for k in (-1,1):
            d.line((cx+k*r*.45,cy-r+7,cx+k*r*.45,cy+r-7),fill=(69,47,32),width=2)
        d.ellipse((cx-2,cy-2,cx+2,cy+2),fill=(51,47,40))

def interior_decor(im,s,S,rng):
    W,H=im.size;rows=s['rows'];w,h=len(rows[0]),len(rows);kind=s.get('propKind','')
    # Decorative runners are flush with the ground, clipped away from walls.
    rugs=list(s.get('artDecor',[]))
    if not rugs and kind in ('house','farm','palace','chapel','shop','alchemy','tavern'):
        rw=2 if w<14 else 3;rh=2 if h<11 else 3
        rugs=[('rug',max(1,w//2-rw//2),max(1,h-2-rh),rw,rh)]
    floorcells=[(x*S,y*S,S,S) for y,row in enumerate(rows) for x,ch in enumerate(row) if ch!='#']
    for type,x,y,a,b in rugs:
        stamp(im,type,x*S,y*S,a*S,b*S,stretch=False,clip=floorcells,variant='interior',auto_rotate=True,contact_shadow=False)
    # Tiny wall lamps and support trim, never placed as new navigation blockers.
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            if t!='#':continue
            if (x+y)%5 or rng.random()>.60:continue
            if y+1<h and rows[y+1][x]=='.':
                stamp(im,'candle',(x+.33)*S,(y+.56)*S,S*.34,S*.38,variant='interior',contact_shadow=True)
            elif x+1<w and rows[y][x+1]=='.' and x!=0:
                stamp(im,'candle',(x+.56)*S,(y+.33)*S,S*.38,S*.34,variant='interior',contact_shadow=True)
    if s['id']=='tel-mithryn-tower':
        lift=next((p for p in s['points'] if p['id']=='lift'),None)
        if lift:
            d=ImageDraw.Draw(im);cx=(lift['x']+.5)*S;cy=(lift['y']+.5)*S
            for radius,col in ((.72*S,(55,39,26)),(.62*S,(154,107,58)),(.38*S,(91,65,41))):
                d.ellipse((cx-radius,cy-radius,cx+radius,cy+radius),outline=col,width=3)
    # Actual doorway in the wall; its portal is still at the adjacent tile.
    entry=next((p for p in s['points'] if p['id']=='entry'),None)
    if entry:
        x=entry['x']*S;y=(entry['y']+1)*S
        d=ImageDraw.Draw(im);d.rounded_rectangle((x+S*.16,y+S*.06,x+S*.84,y+S*.30),radius=2,fill=(59,43,29),outline=(139,102,62),width=2)
        d.line((x+S*.20,y+S*.19,x+S*.80,y+S*.19),fill=(99,72,44),width=2)
        for xx in (x+S*.24,x+S*.76):d.ellipse((xx-2,y+S*.14,xx+2,y+S*.22),fill=(154,145,111))
