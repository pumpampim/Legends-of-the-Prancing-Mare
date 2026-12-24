"""Outdoor art layers. Visual enrichment preserves all grid rows, doors and paths.
The raster sprites are original author-created assets, not extracted Skyrim art.
"""
import math,random,hashlib
from pathlib import Path
from functools import lru_cache
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageChops,ImageEnhance
from scipy import ndimage
from map_materials import patch,_water_patch
from map_objects import stamp
ROOT=Path(__file__).resolve().parents[2]/'img/scenes/objects/exterior'
def seeded(text):return int.from_bytes(hashlib.sha256(text.encode()).digest()[:4],'big')
@lru_cache(maxsize=64)
def asset(name):
    p=ROOT/(name+'.webp')
    return Image.open(p).convert('RGBA') if p.exists() else None
def alpha_image(im,p,x,y,shadow_strength=.53,dx=5,dy=8,blur=4):
    p=p.convert('RGBA');x,y=int(x),int(y);pad=max(2,int(blur*3))
    shadow=Image.new('L',(p.width+2*pad,p.height+2*pad));shadow.paste(p.getchannel('A'),(pad,pad))
    shadow=shadow.filter(ImageFilter.GaussianBlur(blur)).point(lambda a:int(a*shadow_strength))
    xx=x-pad+int(dx);yy=y-pad+int(dy)
    im.paste((26,28,21),(xx,yy,xx+shadow.width,yy+shadow.height),shadow)
    im.paste(p,(x,y),p)
def choose_roof(s,b):
    ident=b['id'];theme=s['theme'];kind=b.get('kind','');roof=b['roof'];n=seeded(s['id']+ident)
    if roof=='ship':return 'ship'
    if s['id']=='winterhold-college' and ident in ('attainment','countenance','archmage'):return 'winterhold-round-tower'
    if s['id']=='dawnstar-city':return {'white-hall':'skaal-greathall','windpeak':'snow-house','rustleif':'nord-smith','mortar':'skaal-cottage-a','silus':'skaal-cottage-b','brina':'skaal-cottage-a','fruki':'skaal-cottage-b','leigelf':'snow-house','beitild':'skaal-cottage-a','irgnir':'snow-house','barracks':'stone-keep'}.get(ident,'snow-house')
    if s['id']=='winterhold-city':return {'longhouse':'skaal-greathall','birna':'skaal-cottage-a','kraldar':'skaal-cottage-b','frozen-hearth':'snow-house'}.get(ident,'snow-house')
    if ident=='windmill':return 'windmill'
    if s['id']=='falkreath-city' and ident=='deadwood':return 'falkreath-watermill'
    if s['id']=='morthal-city' and ident=='mill':return 'falkreath-watermill'
    if ident=='lighthouse':return None # custom light tower remains recognizable
    if ident=='dragonsreach':return 'dragonsreach'
    if ident=='jorrvaskr':return 'jorrvaskr'
    if ident=='blue-palace':return 'blue-palace'
    if s['id']=='darkwater-city' and ident=='verner':return 'dragon-bridge-horgeir'
    if s['id']=='kynesgrove-city' and ident=='braidwood':return 'riverwood-sleeping-giant'
    if s['id']=='rorikstead-city':
        custom={'rorik':'forest-hall','rorik-wing':'dragon-bridge-lylveve','frostfruit':'dragon-bridge-four-shields','cowflop':'riverwood-trader','lemkil':'dragon-bridge-horgeir'}
        if ident in custom:return custom[ident]
    if s['id']=='shors-stone-city':
        custom={'filnjar':'riverwood-alvor','odfel':'dragon-bridge-horgeir','sylgja':'dragon-bridge-lylveve'}
        if ident in custom:return custom[ident]
    if s['id']=='ivarstead-city':
        custom={'vilemyr':'ivarstead-vilemyr','narfi':'ivarstead-narfi-ruin','shroud-hearth':'ivarstead-shroud-barrow','mill':'riverwood-sawmill','fellstar':'riverwood-trader','klimmek':'dragon-bridge-horgeir'}
        if ident in custom:return custom[ident]
    if s['id']=='dragon-bridge-city':
        custom={'lumber-camp':'riverwood-sawmill','penitus':'dragon-bridge-penitus','four-shields':'dragon-bridge-four-shields','horgeir':'dragon-bridge-horgeir','lylveve':'dragon-bridge-lylveve'}
        if ident in custom:return custom[ident]
    if s['id']=='riverwood-city':
        custom={'sleeping-giant':'riverwood-sleeping-giant','alvor':'riverwood-alvor','riverwood-trader':'riverwood-trader','sawmill':'riverwood-sawmill'}
        if ident in custom:return custom[ident]
    if s['id']=='riften-city':
        custom={'bee-barb':'riften-bee-barb','mistveil':'riften-mistveil-keep','scorched-hammer':'riften-scorched-hammer','fishery-pier':'riften-fishery'}
        if ident in custom:return custom[ident]
    if s['id']=='solitude-city':
        custom={'castle-dour':'solitude-castle-dour','emperor-tower':'solitude-emperor-tower','temple':'solitude-temple-divines','bits-pieces':'solitude-merchant-house','proudspire':'solitude-merchant-house'}
        if ident in custom:return custom[ident]
    if s['id']=='windhelm-city' and ident=='palace':return 'windhelm-palace-kings'
    if s['id']=='windhelm-city' and ident=='candlehearth':return 'windhelm-candlehearth'
    if s['id']=='tel-mithryn-city':return {'tower':'telvanni-tower','apothecary':'telvanni-apothecary','kitchen':'telvanni-kitchen','steward':'telvanni-house'}[ident]
    if s['id']=='nightgate-city':return 'nightgate-inn' if ident=='nightgate' else 'orc-trapdoor'
    if s['id']=='loreius-farm-city':return 'loreius-farmhouse' if ident=='loreius' else 'windmill'
    if s['id']=='angas-mill-city':return 'anga-sawmill' if ident=='sawmill' else 'dragon-bridge-horgeir' if ident=='anga' else 'dragon-bridge-lylveve'
    if s['id']=='skaal-city':return 'skaal-greathall' if ident=='great-hall' else 'skaal-cottage-b' if ident in ('baldor','deor','wulf') else 'skaal-cottage-a'
    if s['id']=='raven-rock-city':
        custom={'morvayn':'raven-morvayn','temple':'raven-temple','retching-netch':'raven-netch','caerellius':'imperial-house'}
        if ident in custom:return custom[ident]
    if theme=='ash':
        return 'ash-temple' if kind in ('palace','chapel') or roof=='fort' else 'ash-house'
    if roof=='fort':
        return 'snow-palace' if theme in ('snow','windhelm','winterhold','dawnstar') and kind=='palace' else 'stone-keep'
    if theme=='orc-stronghold':
        if roof=='trapdoor':return 'orc-trapdoor'
        if b.get('kind') is None:return None
        return 'orc-longhouse' if kind=='palace' else 'nord-cottage'
    if theme=='reach-village':
        if s['id']=='left-hand-mine-city' and b.get('kind') is not None:return 'markarth-smithy' if ident=='miners-one' else 'markarth-inn' if ident=='skaggi' else 'markarth-smithy'
        if b.get('kind') is None:return None
        return 'forest-hall' if kind=='palace' else 'nord-tavern' if kind=='tavern' else 'nord-cottage'
    if s['id']=='markarth-city' and ident in ('understone','dibella','silver-blood','smith'):
        return {'understone':'markarth-keep','dibella':'markarth-temple','silver-blood':'markarth-inn','smith':'markarth-smithy'}[ident]
    if theme=='markarth':
        return 'dwemer-tower' if kind=='palace' else 'dwemer-house'
    if theme in ('snow','windhelm','winterhold','dawnstar'):
        if kind in ('palace','chapel') or roof=='blue':return 'snow-palace'
        return 'snow-house'
    if theme=='solitude':
        return 'imperial-merchant' if kind in ('shop','tavern','palace','chapel','warehouse') or n%3==0 else 'imperial-house'
    if theme=='riften':
        return 'rift-tavern' if kind in ('tavern','warehouse','palace','shop') or roof=='hall' or roof=='red' and n%2==0 else 'nord-temple' if kind=='chapel' else 'rift-house'
    if kind=='chapel':return 'nord-temple'
    if kind=='smith':return 'nord-smith'
    if 'stable' in ident or kind=='farm' and n%3==0:return 'stable'
    if kind=='palace' or roof=='hall' and theme in ('falkreath','morthal'):return 'forest-hall'
    if kind=='tavern' or roof=='hall':return 'nord-tavern'
    if kind in ('shop','alchemy','warehouse') or n%3==0:return 'nord-merchant'
    return 'nord-cottage'
def draw_architecture(im,s,b,S):
    if s['id']=='dawnstar-city' and b['id'] in ('quicksilver','iron-breaker'):
        p=asset('dawnstar-mine-mouth')
        if p is not None:
            X,Y=b['x']*S,b['y']*S;W,H=b['w']*S,b['h']*S
            # The two entrances face the accessible road on opposite sides.
            p=p.transpose(Image.Transpose.ROTATE_90 if b['dx']>=b['x']+b['w'] else Image.Transpose.ROTATE_270)
            ratio=min(W/p.width,H/p.height);p=p.resize((max(1,int(p.width*ratio)),max(1,int(p.height*ratio))),Image.Resampling.LANCZOS)
            alpha_image(im,p,X+(W-p.width)//2,Y+(H-p.height)//2,.42,S*.08,S*.10,S*.09)
            return True
    # Village mines are natural cliff openings with timber shoring,
    # not a copy of the stone housing from the capital. The mask and
    # shadow follow actual irregular silhouette within the blocked footprint.
    if b.get('kind') is None and ((s.get('theme') in ('reach-village','orc-stronghold') and b['id'] in ('left-hand','sanuarach','fenn-gulch','mine')) or (s['id']=='dawnstar-city' and b['id'] in ('quicksilver','iron-breaker')) or (s['id']=='raven-rock-city' and b['id']=='mine') or (s['id']=='shors-stone-city' and b['id']=='redbelly') or (s['id']=='darkwater-city' and b['id']=='goldenrock') or (s['id']=='kynesgrove-city' and b['id']=='steamscorch')):
        x,y=b['x']*S,b['y']*S;w,h=b['w']*S,b['h']*S
        layer=Image.new('RGBA',(w,h));mask=Image.new('L',(w,h));d=ImageDraw.Draw(mask)
        outline=[(w*.04,h*.43),(w*.12,h*.18),(w*.28,h*.10),(w*.45,h*.04),(w*.64,h*.13),(w*.83,h*.08),(w*.96,h*.32),(w*.91,h*.65),(w*.73,h*.78),(w*.59,h*.86),(w*.40,h*.93),(w*.19,h*.81),(w*.06,h*.70)]
        d.polygon(outline,fill=255)
        mask=mask.filter(ImageFilter.GaussianBlur(S*.055))
        rock=patch('cave',x,y,w,h,(124,139,145) if s['id']=='dawnstar-city' else (87,82,74) if s['id']=='raven-rock-city' else (109,105,90),strength=1.48,size=round(S*4.2)).convert('RGBA')
        rock.putalpha(mask);alpha_image(im,rock,x,y,.53,S*.12,S*.18,S*.12)
        # Discrete stone clusters are alpha-cut, never tiled rectangular
        # backgrounds. The mouth is offset toward its exact entry point.
        for cx,cy,size in ((.22,.31,.48),(.70,.27,.54),(.80,.54,.42),(.24,.57,.40)):
            ww,hh=w*size,h*.65
            stamp(im,'rocks-ash' if s['id']=='raven-rock-city' else 'rocks',x+cx*w-ww/2,y+cy*h-hh/2,ww,hh,variant=None if s['id']=='raven-rock-city' else 'exterior',contact_shadow=True)
        doorX=min(w*.76,max(w*.24,(b['dx']-b['x']+.5)*S))
        mouth=Image.new('RGBA',(w,h));md=ImageDraw.Draw(mouth)
        mw=S*1.25;depth=S*.80;dy=h*.69
        md.rounded_rectangle((doorX-mw*.53,dy-depth*.42,doorX+mw*.53,dy+depth*.62),radius=S*.18,fill=(20,17,14,255),outline=(57,48,38,255),width=max(2,round(S*.065)))
        # Wooden lintel and beams, bright upper face and dark sides.
        wood=(86,62,39,255);lit=(154,112,65,255)
        md.line([(doorX-mw*.60,dy-depth*.45),(doorX+mw*.60,dy-depth*.45)],fill=wood,width=max(4,round(S*.17)))
        md.line([(doorX-mw*.60,dy-depth*.50),(doorX+mw*.60,dy-depth*.50)],fill=lit,width=max(2,round(S*.045)))
        for xx in (doorX-mw*.53,doorX+mw*.53):
            md.line([(xx,dy-depth*.43),(xx,dy+depth*.64)],fill=wood,width=max(3,round(S*.13)))
            md.line([(xx-S*.025,dy-depth*.42),(xx-S*.025,dy+depth*.64)],fill=lit,width=max(1,round(S*.035)))
        alpha_image(im,mouth,x,y,.44,S*.05,S*.08,3)
        return True
    # The long Bulwark on Solstheim is a defensive structure, not an
    # absurdly stretched ordinary shell house. Terraformed dark masonry
    # and watchtowers cover its established footprint.
    if s['id']=='raven-rock-city' and b['id'] in ('bulwark','prison'):
        a,y=b['x']*S,b['y']*S;ww,hh=b['w']*S,b['h']*S
        # The vanilla Bulwark is one continuous massive, buttressed ash
        # wall. A continuous masonry crest and square crenels replace
        # the previous line of unrelated circular towers.
        mask=Image.new('L',(ww,hh));md=ImageDraw.Draw(mask)
        md.rounded_rectangle((ww*.08,2,ww*.92,hh-3),radius=S*.20,fill=255)
        masonry=patch('basalt',a,y,ww,hh,(85,79,71),strength=1.42).convert('RGBA');masonry.putalpha(mask)
        alpha_image(im,masonry,a,y,.65,S*.16,S*.23,5)
        crest=patch('paving',a+12,y+4,round(ww*.56),hh-8,(115,109,99),strength=1.13).convert('RGBA')
        alpha_image(im,crest,a+round(ww*.22),y+4,.28,2,3,2)
        d=ImageDraw.Draw(im)
        for sx in (a+round(ww*.10),a+round(ww*.78)):
            d.rectangle((sx,y+2,sx+round(ww*.12),y+hh-3),fill=(83,80,74),outline=(46,43,39),width=2)
            for yy in range(y+round(S*.22),y+hh-round(S*.3),round(S*.58)):
                block=patch('stone',sx,yy,round(ww*.13),round(S*.33),(113,108,99),strength=1.18)
                im.paste(block,(sx,yy))
                d.rectangle((sx,yy,sx+round(ww*.13)-1,yy+round(S*.33)-1),outline=(54,51,46),width=2)
        # Heavy exterior buttresses follow the ash-facing eastern wall.
        for yy in range(y+round(S*.45),y+hh-round(S*.55),round(S*1.14)):
            bx=a+round(ww*.79);bw=round(ww*.19);bh=round(S*.43)
            face=patch('basalt',bx,yy,bw,bh,(101,95,85),strength=1.25)
            im.paste(face,(bx,yy));d.rectangle((bx,yy,bx+bw-1,yy+bh-1),outline=(48,43,39),width=2)
        for yy in (y+round(S*.08),y+hh-round(S*.56)):
            d.rectangle((a+round(ww*.07),yy,a+round(ww*.93),yy+round(S*.48)),outline=(58,55,49),width=4)
        return True
    # Long buildings are assembled from a central block and attached wings;
    # neither high roofs nor columns are stretched threefold.
    if b['roof']!='ship' and max(b['w']/b['h'],b['h']/b['w'])>2.35:
        horizontal=b['w']>b['h'];length=b['w'] if horizontal else b['h'];depth=b['h'] if horizontal else b['w'];count=3 if b.get('kind')=='palace' and length>=3*depth else max(2,round(length/(depth*1.35)))
        a0,y0=b['x']*S,b['y']*S;W0,H0=b['w']*S,b['h']*S
        layer=Image.new('RGBA',(W0,H0));m=Image.new('L',(W0,H0));md=ImageDraw.Draw(m)
        if horizontal:md.rounded_rectangle((S*.3,H0*.30,W0-S*.3,H0*.70),radius=S*.2,fill=255)
        else:md.rounded_rectangle((W0*.30,S*.3,W0*.70,H0-S*.3),radius=S*.2,fill=255)
        roof=patch('slate',a0,y0,W0,H0,(82,88,91) if s['theme']=='windhelm' else (91,75,60),strength=1.2).convert('RGBA');roof.putalpha(m)
        alpha_image(im,roof,a0,y0,.5,4,7,3)
        for i in range(count):
            start=round(length*i/count);end=round(length*(i+1)/count);part={**b,'id':b['id']+'-wing-'+str(i)}
            if horizontal:part.update(x=b['x']+start,w=end-start)
            else:part.update(y=b['y']+start,h=end-start)
            middle=i==count//2
            if b.get('kind')=='palace' and not middle:part.update(kind='house',roof='snow' if s['theme']=='windhelm' else 'stone')
            part['noPortal']=not middle
            # Auxiliary wing door coordinates are used solely to align the
            # façade; only the real door is drawn onto the central block.
            if horizontal:part['dx']=part['x']+part['w']//2
            else:part['dy']=part['y']+part['h']//2
            draw_architecture(im,s,part,S)
        return True
    k=choose_roof(s,b)
    if not k:return False
    p=asset(k)
    if p is None:return False
    p=p.copy();a,b0,ww,hh=b['x']*S,b['y']*S,b['w']*S,b['h']*S
    # Match the authored footprint; keep silhouette and the dominant ridge
    # aligned to the long axis. Minor distortion only for wide/tall houses.
    dx,dy=(b['dx']+.5)*S,(b['dy']+.5)*S
    if (s['id']=='dragon-bridge-city' and b['id']=='lumber-camp') or (s['id']=='angas-mill-city' and b['id']=='sawmill'):
        pass # the wheel is on the waterside, not the house-door axis
    elif s['id']=='ivarstead-city' and b['id']=='mill':
        p=p.transpose(Image.Transpose.FLIP_LEFT_RIGHT) # wheel on the west river bank
    elif k in ('ship','windmill'):
        if (p.width>p.height and hh>ww) or (p.height>p.width and ww>hh):p=p.transpose(Image.Transpose.ROTATE_90)
    elif dy<b0:p=p.transpose(Image.Transpose.ROTATE_180)
    elif dx<a:p=p.transpose(Image.Transpose.ROTATE_270)
    elif dx>=a+ww:p=p.transpose(Image.Transpose.ROTATE_90)
    if s['id']=='morthal-city' and b['id']=='mill':p=p.transpose(Image.Transpose.ROTATE_180)
    n=seeded(s['id']+b['id'])
    margin=max(2,int(S*.08));W,H=max(1,ww-2*margin),max(1,hh-2*margin)
    ratio=min(W/p.width,H/p.height);tw,th=int(p.width*ratio),int(p.height*ratio)
    # Large differences in aspect are undesirable, but the collision footprint
    # must stay recognizable: gently widen height/width to 78% of it.
    if not k.startswith(('telvanni-','markarth-','solitude-','riften-','raven-','riverwood-','dragon-bridge-','ivarstead-','anga-','nightgate-','loreius-')) and k!='windhelm-palace-kings':tw,th=max(tw,int(W*.93)),max(th,int(H*.93))
    p=p.resize((max(1,tw),max(1,th)),Image.Resampling.LANCZOS)
    # Theme-toned roof variations without destroying original art.
    alpha=p.getchannel('A');rgb=p.convert('RGB')
    rgb=ImageEnhance.Brightness(rgb).enhance(.91+(n%13)*.013)
    rgb=ImageEnhance.Color(rgb).enhance(.89+(n%9)*.018)
    if b['roof']=='red':
        tint=np.asarray(rgb,np.float32).copy();tint[:,:,0]+=9;tint[:,:,1]-=3;tint[:,:,2]-=7
        rgb=Image.fromarray(np.uint8(np.clip(tint,0,255)))
    p=rgb.convert('RGBA');p.putalpha(alpha)
    x=a+(ww-p.width)//2;y=b0+(hh-p.height)//2
    if s['id']=='morthal-city' and b['id'] in ('thonnir','thaumaturgist','falion'):
        # Ground the houses on their wet shoreline footprints; unlike the
        # roof sprites, the narrow plank platform is actual architectural trim.
        deck=patch('wood',a,b0,ww,hh,(86,70,53),strength=1.15,size=(240,80))
        d=ImageDraw.Draw(deck)
        for yy in range(0,hh,14):d.line((0,yy,ww,yy),fill=(45,37,29),width=1)
        for xx in (5,ww-8):
            for yy in (5,hh-8):d.ellipse((xx-4,yy-4,xx+4,yy+4),fill=(76,56,36),outline=(36,29,25))
        im.paste(deck,(a,b0))
    if k.startswith('telvanni-'):
        # The source mushroom dwellings have sculpted root approaches.
        # Build a continuous textured root ramp leading to the real door,
        # not a stretched visual stair sprite or an additional obstacle.
        cx,cy=a+ww*.5,b0+hh*.5
        vx,vy=dx-cx,dy-cy;length=math.hypot(vx,vy) or 1
        ux,uy=vx/length,vy/length;nx,ny=-uy,ux
        X,Y=max(0,int(min(cx,dx)-S)),max(0,int(min(cy,dy)-S))
        X2,Y2=min(im.width,int(max(cx,dx)+S)),min(im.height,int(max(cy,dy)+S))
        rw,rh=X2-X,Y2-Y
        if rw>0 and rh>0:
            ramp=Image.new('L',(rw,rh));rd=ImageDraw.Draw(ramp)
            end=(dx-ux*S*.05-X,dy-uy*S*.05-Y)
            start=(cx-X,cy-Y);mid=((start[0]+end[0])*.5+nx*S*.10,(start[1]+end[1])*.5+ny*S*.10)
            rd.line([start,mid,end],fill=255,width=round(S*.64),joint='curve')
            ramp=ramp.filter(ImageFilter.GaussianBlur(S*.04))
            mat=patch('wood',X,Y,rw,rh,(105,77,50),strength=1.18,size=(round(S*4.2),round(S*2.0))).convert('RGBA')
            mat.putalpha(ramp);alpha_image(im,mat,X,Y,.48,S*.055,S*.09,S*.055)
            d=ImageDraw.Draw(im)
            # Fine carved tread noses and twin roots are small road detail.
            for j in range(1,8):
                t=.55+j*.055;xx=cx+vx*t;yy=cy+vy*t
                d.line([(xx-nx*S*.23,yy-ny*S*.23),(xx+nx*S*.23,yy+ny*S*.23)],fill=(62,43,29),width=2)
                d.line([(xx-nx*S*.23-ux*2,yy-ny*S*.23-uy*2),(xx+nx*S*.23-ux*2,yy+ny*S*.23-uy*2)],fill=(154,113,74),width=2)
    # Connect the actual portal with the structure's footprint: a narrow
    # stone/wood threshold is part of the building, never a floating marker.
    if k!='ship' and not k.startswith('telvanni-') and not b.get('noPortal'):
        d=ImageDraw.Draw(im);r=max(6,int(S*.20))
        if dy>=b0+hh or dy<b0:
            xx=max(a+r,min(a+ww-r,dx));yy=b0+hh-1 if dy>=b0+hh else b0
            py=y+p.height-S*.22 if dy>=b0+hh else y+S*.22
            d.line([(xx,yy),(xx,py)],fill=(94,78,56),width=2*r)
            d.line([(xx-r+1,yy),(xx-r+1,py)],fill=(157,134,96),width=2)
        else:
            yy=max(b0+r,min(b0+hh-r,dy));xx=a if dx<a else a+ww-1
            px=x+S*.22 if dx<a else x+p.width-S*.22
            d.line([(xx,yy),(px,yy)],fill=(94,78,56),width=2*r)
            d.line([(xx,yy-r+1),(px,yy-r+1)],fill=(157,134,96),width=2)
        er=alpha.filter(ImageFilter.MaxFilter(5));foundation=Image.new('RGBA',p.size,(84,74,55,0));foundation.putalpha(er.point(lambda v:int(v*.75)))
        im.paste(foundation,(x+2,y+4),foundation)
    height=min(ww,hh);alpha_image(im,p,x,y,.55,max(S*.12,height*.075),max(S*.18,height*.12),max(3,S*.09))
    # Keep a visible threshold indicating the real interactive door.
    if k!='ship' and not b.get('noPortal'):
        dx,dy=(b['dx']+.5)*S,(b['dy']+.5)*S
        d=ImageDraw.Draw(im);r=max(4,int(S*.14));dep=max(3,int(S*.07))
        if dy>=b0+hh or dy<b0:
            xx=max(a+r,min(a+ww-r,dx));yy=b0+hh-dep if dy>=b0+hh else b0+dep
            d.rounded_rectangle((xx-r,yy-dep,xx+r,yy+dep),radius=2,fill=(59,40,25),outline=(164,130,76),width=2)
        else:
            yy=max(b0+r,min(b0+hh-r,dy));xx=a+dep if dx<a else a+ww-dep
            d.rounded_rectangle((xx-dep,yy-r,xx+dep,yy+r),radius=2,fill=(59,40,25),outline=(164,130,76),width=2)
    return True

def terrain_mask(rows,char,S,blur=.16):
    a=np.asarray([list(r) for r in rows]);h,w=a.shape
    m=Image.fromarray(np.uint8(a==char)*255).resize((w*S,h*S),Image.Resampling.NEAREST)
    if blur:m=m.filter(ImageFilter.GaussianBlur(S*blur))
    return m

def nature_layers(im,s,S):
    rows=s['rows'];w,h=len(rows[0]),len(rows);W,H=im.size;theme=s['theme'];rng=random.Random(seeded(s['id']+'nature'))
    terr=np.array([list(r) for r in rows])
    cold=theme in ('snow','winterhold','dawnstar','windhelm')
    # Broad, distinct biome palette to avoid a wallpaper lawn. Weathered
    # soil/grass is mixed at world scale before adding authored structures.
    biome={
      'whiterun':('withered',(124,113,77),'dirt',(140,120,88)),
      'riften':('autumn',(130,110,66),'dirt',(135,113,77)),
      'falkreath':('forest',(77,95,57),'dirt',(102,87,61)),
      'morthal':('forest',(82,97,65),'dirt',(94,83,60)),
      'solitude':('withered',(100,107,74),'dirt',(128,117,91)),
      'markarth':('withered',(111,104,86),'cave',(111,109,96)),
      'reach-village':('withered',(107,113,78),'dirt',(119,106,82)),
      'orc-stronghold':('withered',(93,102,77),'cave',(98,100,88)),
      'ash':('basalt',(105,98,91),'dirt',(115,105,95)),
    }.get(theme,('snow',(178,188,190),'cave',(124,130,131)) if cold else ('forest',(103,110,75),'dirt',(127,113,85)))
    if s['id']=='raven-rock-city':biome=('dirt',(104,95,84),'cave',(85,79,72))
    if s['id']=='tel-mithryn-city':biome=('dirt',(117,103,87),'basalt',(85,78,73))
    name,col,detail,detailcol=biome
    yy,xx=np.ogrid[:H,:W]
    broad=.5*np.sin(xx*.012+yy*.008)+.28*np.sin(xx*.026-yy*.019)+.22*np.cos(xx*.055+yy*.039)
    grass=np.asarray(patch(name,0,0,W,H,col,strength=1.13,size=219),np.float32)
    soil=np.asarray(patch(detail,13,29,W,H,detailcol,strength=1.0,size=251),np.float32)
    a=np.clip((broad+.17)/.85,0,1)*.52
    grassy=grass*(1-a[:,:,None])+soil*a[:,:,None]
    gm=np.isin(terr,list('gon'))|((terr=='c')&(ndimage.distance_transform_edt(terr=='c')>3)&(s['id']!='solitude-city'))
    grassmask=Image.fromarray(np.uint8(gm)*255).resize((W,H),Image.Resampling.NEAREST).filter(ImageFilter.GaussianBlur(S*.30))
    # Keep hard architectural boundaries clean, fade only on terrain.
    im.paste(Image.fromarray(np.uint8(np.clip(grassy,0,255))),(0,0),grassmask.point(lambda x:int(x*.78)))
    # A second photographed paving layer varies in world space, never by grid.
    if not cold and theme!='ash':
        roads=(terr=='.')
        if np.any(roads):
            edge=ndimage.distance_transform_edt(roads)
            e=np.asarray(Image.fromarray(np.uint8(np.clip(edge/3,0,1)*255)).resize((W,H),Image.Resampling.BICUBIC),np.float32)/255
            rm=np.asarray(terrain_mask(rows,'.',S,.17),np.float32)/255
            amount=np.clip(.22+.34*(1-e)+broad*.19,.12,.67)*rm
            tint={'riften':(131,121,99),'solitude':(133,132,117),'markarth':(139,133,117)}.get(theme,(139,131,110))
            paving=patch('weathered-road',17,39,W,H,tint,strength=1.02,size=round(S*4.2))
            im.paste(paving,(0,0),Image.fromarray(np.uint8(amount*255)))
    if theme=='ash':
        ashmask=Image.fromarray(np.uint8(np.isin(terr,list('.g' if s['id'] in ('raven-rock-city','tel-mithryn-city') else '.gd')))*255).resize((W,H),Image.Resampling.NEAREST).filter(ImageFilter.GaussianBlur(S*.20))
        aa=np.asarray(ashmask,np.float32)/255
        drift=np.clip((.55+.28*np.sin(xx*.011+yy*.008)+.17*np.sin(xx*.035-yy*.024)),0,1)*aa
        ash=patch('dirt',37,51,W,H,(107,100,92),strength=.93,size=239)
        im.paste(ash,(0,0),Image.fromarray(np.uint8(drift*255)))
        if s['id'] in ('raven-rock-city','tel-mithryn-city'):
            # Foot-worn road surfaces interrupt the loose soot and ash.
            route=np.asarray(terrain_mask(rows,'d',S,.17),np.float32)/255
            road=patch('weathered-road',17,39,W,H,(141,118,92),strength=1.08,size=round(S*4.2))
            im.paste(road,(0,0),Image.fromarray(np.uint8(np.clip(route*(.64+.16*broad),0,1)*255)))
    if s['id'] in ('rorikstead-city','shors-stone-city','darkwater-city','kynesgrove-city'):
        # The dirt roads are worn into the ground, with continuous soft
        # margins, not almost invisible bands of differently coloured lawn.
        roadmask=np.asarray(terrain_mask(rows,'d',S,.24),np.float32)/255
        road=patch('dirt',73,19,W,H,(121,102,73) if s['id']=='rorikstead-city' else (112,95,76),strength=1.25,size=round(S*4.6))
        amount=np.clip((.78+.14*broad)*roadmask,0,1)
        im.paste(road,(0,0),Image.fromarray(np.uint8(amount*255)))
        # Weathered natural outcrops replace the appearance of an artificial
        # continuous stone wall. Keep changes inside already blocked rock.
        cliff=np.asarray(terrain_mask(rows,'c',S,.24),np.float32)/255
        clifftex=patch('cave',19,43,W,H,(102,100,81) if s['id']=='rorikstead-city' else (98,94,83),strength=1.48,size=round(S*5.1))
        camount=np.clip(cliff*(.62+.25*broad),0,1)
        im.paste(clifftex,(0,0),Image.fromarray(np.uint8(camount*255)))
        for cy in range(1,len(rows)-1):
            for cx in range(1,len(rows[0])-1):
                if rows[cy][cx]!='c' or seeded(s['id']+str(cx)+','+str(cy))%13>1:continue
                if not all(rows[ay][ax]=='c' for ay in range(cy-1,cy+2) for ax in range(cx-1,cx+2)):continue
                scale=.9+(seeded(str(cx)+str(cy))%7)*.14
                stamp(im,'rocks-moss' if s['id']=='rorikstead-city' else 'rocks',(cx+.5-scale/2)*S,(cy+.5-scale/2)*S,scale*S,scale*S,contact_shadow=True)
        if s['id']=='rorikstead-city':
            # Join the manor's two actual roof volumes. This narrow thatched
            # connector is wholly within the blocked footprint, never a path.
            rw,rh=round(S*2.35),round(S*1.35);rx,ry=round(S*14.35),round(S*6.4)
            connector=patch('withered',rx,ry,rw,rh,(131,113,73),strength=1.5,size=round(S*1.6)).convert('RGBA')
            m=Image.new('L',(rw,rh));md=ImageDraw.Draw(m);md.polygon([(0,rh*.12),(rw*.49,0),(rw-1,rh*.12),(rw-1,rh-1),(0,rh-1)],fill=255)
            connector.putalpha(m);alpha_image(im,connector,rx,ry,.48,3,7,3)
            d=ImageDraw.Draw(im);d.line([(rx+rw*.49,ry+3),(rx+rw*.49,ry+rh-4)],fill=(102,83,56),width=4)
    if s['id']=='tel-mithryn-city':
        # The mushroom outpost stands on rough volcanic slopes, not a
        # paved plane. Darken and texture the actual unwalkable cliff band.
        cliff=np.asarray(terrain_mask(rows,'c',S,.22),np.float32)/255
        clifftex=patch('cave',19,43,W,H,(73,66,61),strength=1.5,size=round(S*4.8))
        im.paste(clifftex,(0,0),Image.fromarray(np.uint8(cliff*255)))
    # Coastal and river water gets a single continuous depth/shallow shoreline
    # gradient rather than a repeating little square of ripples.
    if np.any(terr=='W'):
        # Work in world pixels rather than broadcasting a blue tile.
        # A signed distance field gives rounded, slightly irregular banks
        # while limiting shoreline displacement to less than half a square.
        hw,hh=max(1,W//2),max(1,H//2)
        mask=np.asarray(Image.fromarray(np.uint8(terr=='W')*255).resize((hw,hh),Image.Resampling.NEAREST))>127
        signedSmall=(ndimage.distance_transform_edt(mask)-ndimage.distance_transform_edt(~mask))*2
        signed=np.asarray(Image.fromarray(signedSmall.astype(np.float32)).resize((W,H),Image.Resampling.BILINEAR))
        yy,xx=np.ogrid[:H,:W]
        wobble=S*(.23*np.sin(xx*.039+yy*.028)+.13*np.sin(xx*.019-yy*.037)+.07*np.cos(xx*.093+yy*.071))
        coast=signed+wobble
        q=np.clip((coast+S*.20)/(S*.40),0,1)
        alpha=q*q*(3-2*q)
        # Exposed silty bank extends as a narrow strip on both sides of the
        # shore; this removes the original hard blue cell border.
        edge=np.clip(1-np.abs(coast)/(S*.63),0,1)
        bank=patch('cave' if cold or theme=='markarth' else 'dirt',91,67,W,H,
                   (125,130,131) if cold else (112,102,79) if theme!='morthal' else (84,91,67),strength=1.15,size=211)
        originalWater=np.asarray(Image.fromarray(np.uint8(terr=='W')*255).resize((W,H),Image.Resampling.NEAREST),np.float32)/255
        bankAmount=np.maximum(edge*(.42+.30*(1-alpha)),originalWater*(1-alpha))
        im.paste(bank,(0,0),Image.fromarray(np.uint8(bankAmount*255)))
        depth=np.clip(coast/(S*2.6),0,1)
        color=(45,76,88) if theme in ('riften','solitude') else (52,77,74) if theme=='morthal' else (54,84,91) if cold else (48,83,81)
        surface=np.asarray(_water_patch(0,0,W,H,color),np.float32)
        wave=3.0*np.sin(xx*.026+yy*.033)+2.0*np.sin(xx*.073-yy*.046)
        surface+=wave[:,:,None];shallow=(1-depth)*.50
        surface=surface*(1-shallow[:,:,None])+np.array((95,110,100),np.float32)*shallow[:,:,None]
        # Broken highlights follow the contour rather than tile centres.
        ripples=np.exp(-((coast-S*.14)/(S*.055))**2)*np.clip(.45+.56*np.sin(xx*.112+yy*.083)+.22*np.cos(yy*.19-xx*.1),0,1)*.15
        surface=surface*(1-ripples[:,:,None])+np.array((156,170,155),np.float32)*ripples[:,:,None]
        if s['id']=='darkwater-city':
            # Three broad shallow cascades across the actual river channel.
            # No extra traversable tiles or forced water movement.
            for cx,cy,width in [(13.6,17.1,4.0),(14.6,21.1,3.8),(16.0,27.0,4.2)]:
                crest=cy*S+S*(.16*np.sin(xx*.027+cx)+.11*np.sin(xx*.057+cy))
                f=np.exp(-(((xx-cx*S)/(width*S*.57))**2+((yy-crest)/(S*.38))**2)*1.1)
                veins=np.clip(.53+.27*np.sin(xx*.158+2*np.sin(yy*.04))+.23*np.sin(yy*.071-xx*.039),0,1)
                wake=np.exp(-(((xx-cx*S)/(width*S*.39))**2+((yy-crest-S*.66)/(S*.88))**2)*1.4)
                foam=np.clip((f*(.36+.36*veins)+wake*.34*veins)*alpha,0,.72)
                surface=surface*(1-foam[:,:,None])+np.array((210,224,218),np.float32)*foam[:,:,None]
        if s['id'] in ('markarth-city','dragon-bridge-city','ivarstead-city'):
            # The city's river drops through several rock terraces. Long
            # differentiated white-water filaments sit inside the river mask;
            # they never create a walkable surface or tile-sized overlay.
            for cx,cy,sx,sy,direction in (((42.5,24.5,.9,1.8,1),(23.1,28.0,1.75,1.0,0),(7.5,24.3,1.6,.65,0)) if s['id']=='markarth-city' else ((24.2,27.0,1.8,2.1,0),(28.5,28.2,2.8,1.5,0),(15.5,23.5,.9,1.1,1)) if s['id']=='dragon-bridge-city' else ((11.6,8.5,.58,1.6,1),(11.3,17.1,.62,1.35,1),(13.1,27.0,.62,1.6,1))):
                X=(xx/S-cx)/sx;Y=(yy/S-cy)/sy
                zone=np.exp(-.6*(X*X+Y*Y))*np.clip(coast/(S*.19),0,1)
                across=xx if direction else yy;along=yy if direction else xx
                lines=np.clip(.20+.46*np.sin(across*.115+1.4*np.sin(along*.023)+.75*np.cos(across*.037-along*.021))+.12*np.sin(along*.053+across*.042),0,1)
                foam=np.clip(zone*(.18+.70*lines),0,.78)
                surface=surface*(1-foam[:,:,None])+np.array((203,215,208),np.float32)*foam[:,:,None]
        water=Image.fromarray(np.uint8(np.clip(surface,0,255)))
        im.paste(water,(0,0),Image.fromarray(np.uint8(alpha*255)))
        # Reeds/coastal plants only within non-passable water cells next to
        # grassy banks, never on a bridge/landing or authored entrance.
        if theme in ('riften','morthal','solitude','falkreath','whiterun'):
            for y in range(1,h-1):
                for x in range(1,w-1):
                    if terr[y,x]!='W' or rng.random()>.23:continue
                    banks=[(dx,dy) for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)) if terr[y+dy,x+dx]=='g']
                    if not banks:continue
                    dx,dy=banks[0]
                    size=S*rng.uniform(.28,.48)
                    stamp(im,'reeds',(x+.5+dx*.33)*S-size/2,(y+.5+dy*.33)*S-size/2,size,size,variant='exterior',contact_shadow=False)
    # Rebuild the entire cliff band as continuous sloped coastline / bluff.
    # This removes the old square rock-to-sea boundary on Solitude's arch.
    if np.any(terr=='c'):
        dist=ndimage.distance_transform_edt(terr=='c')
        c=np.asarray(terrain_mask(rows,'c',S,.17),np.float32)/255
        depth=np.asarray(Image.fromarray(np.uint8(np.clip(dist/5,0,1)*255)).resize((W,H),Image.Resampling.BICUBIC),np.float32)/255*5
        yy,xx=np.ogrid[:H,:W]
        crag=.28*np.sin(xx*.032+yy*.045)+.20*np.cos(xx*.082-yy*.036)+.10*np.sin((xx+yy)*.17)
        band=np.clip((3.0-depth+crag)/1.20,0,1)*np.clip(c*1.35,0,1)
        if s['id']=='solitude-city':
            sea=np.asarray(_water_patch(0,0,W,H,(43,73,86)),np.float32)
            sea+=(2*np.sin(xx*.032+yy*.027))[:,:,None]
            # Solitude is founded on a promontory, not an island. The
            # western gate joins the rocky mainland; only the steep south
            # and east under the limestone arch descend into the river.
            mainland=(23*S-xx+(.54*H-yy)*.43+S*(.48*np.sin(yy*.014)+.24*np.cos(xx*.027+yy*.017)))
            land=np.clip((mainland+S*.40)/(S*.80),0,1)
            land=land*land*(3-2*land)
            solid=np.asarray(patch('cave',19,43,W,H,(103,104,89),strength=1.26,size=round(S*4.5)),np.float32)*.65+grassy*.35
            background=Image.fromarray(np.uint8(np.clip(sea*(1-land[:,:,None])+solid*land[:,:,None],0,255)))
        else:
            background=Image.fromarray(np.uint8(np.clip(grassy,0,255)))
        im.paste(background,(0,0),Image.fromarray(np.uint8(c*255)))
        col=(102,108,108) if cold else (89,85,79) if theme=='ash' else (109,104,89)
        rock=np.asarray(patch('cave' if theme!='ash' or s['id'] in ('raven-rock-city','tel-mithryn-city') else 'basalt',0,0,W,H,col,strength=1.35,size=231),np.float32)
        rock-=np.clip(depth/3,0,1)[:,:,None]*(34 if s['id'] in ('raven-rock-city','tel-mithryn-city') else 21)
        im.paste(Image.fromarray(np.uint8(np.clip(rock,0,255))),(0,0),Image.fromarray(np.uint8(band*255)))
    if np.any(terr=='f'):
        farm=terrain_mask(rows,'f',S,.10);ground=patch('dirt',0,0,W,H,(98,78,50),strength=1.2,size=201)
        fdraw=ImageDraw.Draw(ground)
        for x in range(10,W,16):
            fdraw.line((x,0,x,H),fill=(59,46,31),width=2)
            for y in range(5,H,14):
                rad=rng.randint(2,5);cx=x+rng.randint(-2,2);cy=y+rng.randint(-2,2)
                if s['id']=='loreius-farm-city':
                    # Distinct source crops inhabit the authored field cells,
                    # not a single repeated vegetable tile.
                    tx,ty=cx//S,cy//S
                    crop='wheat' if ty<13 and tx<28 else 'cabbage' if ty<13 else 'leek' if tx<20 else 'potato'
                    fdraw.ellipse((cx-rad,cy-rad/2+2,cx+rad,cy+rad/2+2),fill=(59,46,34))
                    if crop=='wheat':
                        for z in range(-2,3):
                            fdraw.line((cx+z,cy+3,cx+z*2,cy-5-rng.randint(0,2)),fill=rng.choice([(170,139,65),(191,158,78),(139,117,57)]),width=1)
                    elif crop=='leek':
                        for z in (-2,0,2):fdraw.line((cx,cy+4,cx+z*2,cy-4),fill=(81+z*2,121+z*3,67),width=2)
                    elif crop=='cabbage':
                        for dx,dy in ((-3,0),(2,-2),(0,3),(3,2)):
                            fdraw.ellipse((cx+dx-3,cy+dy-2,cx+dx+3,cy+dy+2),fill=rng.choice([(92,120,67),(113,139,83),(71,106,65)]))
                        fdraw.ellipse((cx-2,cy-2,cx+2,cy+2),fill=(155,167,108))
                    else:
                        for dx,dy in ((-2,-2),(2,0),(0,2)):
                            fdraw.ellipse((cx+dx-3,cy+dy-2,cx+dx+3,cy+dy+2),fill=rng.choice([(88,110,48),(107,130,54),(74,95,46)]))
                else:fdraw.ellipse((cx-rad,cy-rad/2,cx+rad,cy+rad/2),fill=rng.choice([(92,70,42),(113,85,46),(77,81,39)] if s['id']=='raven-rock-city' else [(91,111,59),(101,121,65),(80,95,46)]))
        im.paste(ground,(0,0),farm)
    # Natural rock clusters and dark foliage in already blocked terrain.
    # A canopy may overhang its trunk; it never adds a new collision.
    occupied={(x+i,y+j) for x,y,wg,hg in s.get('fungalGroves',[]) for i in range(wg) for j in range(hg)}
    for y in range(1,h-1):
        for x in range(1,w-1):
            t=terr[y,x]
            if t not in ('c','o'):continue
            if (x,y) in occupied or rng.random()>(.24 if s['id'] in ('raven-rock-city','tel-mithryn-city') else .037):continue
            if not any(terr[y+dy,x+dx] in ('.','d','g','n','W','k','#') for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))):continue
            name='rocks'
            if theme in ('falkreath','morthal','riften') and rng.random()<.45:name='birch' if theme=='riften' else 'pine'
            if theme=='ash' or cold:name='rocks'
            size=S*rng.uniform(1.05,1.85) if s['id'] in ('raven-rock-city','tel-mithryn-city') else S*rng.uniform(.9,1.65)
            stamp(im,name,(x+.5)*S-size/2,(y+.5)*S-size/2,size,size,variant='exterior',rotate=bool(rng.randrange(2)),contact_shadow=True)
            occupied.update((x+dx,y+dy) for dx in (-1,0,1) for dy in (-1,0,1))
    # Natural ground is a landscape, not a flat tiled board. Irregular
    # low grass/sedge patches are non-solid decor; palette varies by hold.
    # Place no large objects on traversable cells and keep entrances readable.
    reserved={(p['x'],p['y']) for p in s['points']}|{(p['x'],p['y']) for p in s['portals']}
    grounddist=ndimage.distance_transform_edt(terr=='c')
    if not cold and theme!='ash':
        fertile=np.isin(terr,list('g'))|((terr=='c')&(grounddist>3)&(s['id']!='solitude-city'))
        fy,fx=np.ogrid[:H,:W]
        # Muted natural patchwork, mixed with the photographed source; edges
        # are fuzzy and continuous at scales unrelated to five-foot cells.
        field=.56*np.sin(fx*.026+fy*.017)+.31*np.cos(fx*.041-fy*.032)+.19*np.sin(fx*.087+fy*.095)
        strength=np.clip((field+.17)*.40,0,.40)
        fm=np.asarray(Image.fromarray(np.uint8(fertile)*255).resize((W,H),Image.Resampling.NEAREST).filter(ImageFilter.GaussianBlur(S*.20)),np.float32)/255
        vegetated={'whiterun':(114,121,73),'riften':(130,113,63),'falkreath':(80,111,58),'morthal':(82,110,66),'solitude':(92,112,75),'markarth':(107,112,76),'reach-village':(105,119,72),'orc-stronghold':(91,106,71)}.get(theme,(99,116,75))
        fresh=patch('forest' if theme in ('falkreath','morthal') else 'withered',67,23,W,H,vegetated,strength=1.2,size=round(S*4.8))
        im.paste(fresh,(0,0),Image.fromarray(np.uint8(fm*strength*255)))
        for y in range(h):
            for x in range(w):
                if not fertile[y,x] or (x,y) in reserved:continue
                density=.08+.46*max(0,math.sin(x*.72+y*.39)*.55+math.cos(x*.29-y*.61)*.45)
                if theme in ('falkreath','morthal','riften'):density+=.12
                if rng.random()>density:continue
                count=1+(rng.random()<.54)+(rng.random()<.20)
                kind='coast-grass' if theme in ('riften','morthal','solitude') else 'tundra-grass'
                for _ in range(count):
                    size=S*rng.uniform(.20,.42)
                    stamp(im,kind,(x+rng.uniform(.18,.82))*S-size/2,(y+rng.uniform(.18,.82))*S-size/2,size,size,rotate=bool(rng.randrange(2)),contact_shadow=False)
                # Larger rock clumps solely in remote impassable terrain, not
                # on streets, the grid boundary ridge, or mapped entrances.
                if terr[y,x]=='c' and grounddist[y,x]>5 and rng.random()<.14:
                    size=S*rng.uniform(.45,.95)
                    stamp(im,'rocks',(x+.5)*S-size/2,(y+.5)*S-size/2,size,size,variant='exterior',rotate=bool(rng.randrange(2)),contact_shadow=True)
    else:
        # Snow/ash keeps the appropriate bare landscape; tiny exposed stone
        # clusters break up visually empty impassable terrain only.
        for y in range(h):
            for x in range(w):
                if terr[y,x]=='c' and grounddist[y,x]>4 and rng.random()<.085 and (x,y) not in reserved:
                    size=S*rng.uniform(.37,.69)
                    stamp(im,'rocks-ash' if theme=='ash' else 'rocks-snow',(x+.5)*S-size/2,(y+.5)*S-size/2,size,size,rotate=bool(rng.randrange(2)),contact_shadow=True)

def boardwalks(im,s,S):
    rows=s['rows'];h,w=len(rows),len(rows[0]);W,H=im.size
    if not any('k' in row for row in rows):return
    rng=random.Random(seeded(s['id']+'wharf'));mask=terrain_mask(rows,'k',S,0)
    # Dark water/contact edge beneath dock; segmented timber joints do not
    # restart from a cell boundary.
    shadow=mask.filter(ImageFilter.GaussianBlur(S*.09)).point(lambda x:int(x*.43));shift=Image.new('L',(W,H));shift.paste(shadow,(3,6))
    im.paste((24,32,31),(0,0,W,H),shift)
    deck=patch('wood',0,0,W,H,(111,82,52),strength=1.16,size=(287,95));d=ImageDraw.Draw(deck)
    y=0
    while y<H:
        bh=rng.randint(10,18);x=-rng.randint(0,170)
        while x<W:
            length=rng.randint(75,230);x0=max(0,x);x1=min(W,x+length)
            if x1>x0:
                v=rng.randint(-8,8);c=(111+v,82+v,52+v)
                pg=patch('wood',x0+rng.randrange(285),y+rng.randrange(95),x1-x0,min(bh,H-y),c,strength=.96,size=(287,95))
                deck.paste(pg,(x0,y));d.line((x0,y,x1,y),fill=(59,44,31),width=1)
                if x>0:d.line((x,y+1,x,y+bh-1),fill=(61,46,32),width=1)
            x+=length
        y+=bh
    im.paste(deck,(0,0),mask);d=ImageDraw.Draw(im)
    for y,row in enumerate(rows):
        for x,t in enumerate(row):
            if t!='k':continue
            a,b=x*S,y*S
            for dx,dy,xy in ((-1,0,[(a+2,b),(a+2,b+S)]),(1,0,[(a+S-2,b),(a+S-2,b+S)]),(0,-1,[(a,b+2),(a+S,b+2)]),(0,1,[(a,b+S-2),(a+S,b+S-2)])):
                if not(0<=x+dx<w and 0<=y+dy<h and rows[y+dy][x+dx]=='W'):continue
                d.line(xy,fill=(63,44,30),width=5);d.line([(v+1,u+1) for v,u in xy],fill=(144,108,72),width=1)
                if (x+y)%2==0:
                    xx=(xy[0][0]+xy[1][0])/2;yy=(xy[0][1]+xy[1][1])/2
                    d.ellipse((xx-5,yy-5,xx+5,yy+5),fill=(107,79,51),outline=(43,34,25),width=2)
def street_detail(im,s,S):
    rows=s['rows'];h,w=len(rows),len(rows[0]);rng=random.Random(seeded(s['id']+'street'))
    theme=s['theme'];reserved={(p['x'],p['y']) for p in s['points']}|{(p['x'],p['y']) for p in s['portals']}
    # Signs, lamp brackets, firewood and supplies under the eaves of trade
    # buildings. Positions lie inside their already impassable H footprints.
    for b in s['buildings']:
        if b.get('kind') not in ('tavern','alchemy','shop','smith','warehouse','farm'):continue
        x,y=b['dx'],b['dy'];bx,by=b['x'],b['y'];bw,bh=b['w'],b['h']
        if y>=by+bh: px=max(bx,min(bx+bw-1,x-1));py=by+bh-1
        elif y<by:px=max(bx,min(bx+bw-1,x-1));py=by
        elif x<bx:px=bx;py=max(by,min(by+bh-1,y-1))
        else:px=bx+bw-1;py=max(by,min(by+bh-1,y-1))
        if rows[py][px]!='H':continue
        name='logs' if b.get('kind') in ('smith','farm') else 'cargo'
        # Small supplies tucked to one side of the door; a 5-ft square still
        # has ample room to step around them. Never cover the entrance cell.
        sides=[(x+1,y),(x-1,y),(x,y+1),(x,y-1)]
        for ax,ay in sides:
            if not (0<=ax<w and 0<=ay<h and rows[ay][ax] in ('.','d','g','k','n')) or (ax,ay) in reserved:continue
            if min(abs(ax-(bx+i))+abs(ay-(by+j)) for i in range(bw) for j in range(bh))>1:continue
            reserved.add((ax,ay));size=S*.58
            stamp(im,name,(ax+.5)*S-size/2,(ay+.5)*S-size/2,size,size,variant='exterior',contact_shadow=True)
            break
        # small wall mounted sign near the door, no new path obstacle.
        stamp(im,'sign',(px+.5)*S-S*.18,(py+.5)*S-S*.16,S*.36,S*.32,variant='exterior',contact_shadow=True)
    # Visible supply wagons near carriage stops / stables, small sacks by
    # dock entrances. A prop is kept outside the marked interaction tile;
    # the 5-foot movement grid is not changed for this visual pass.
    for p in s['points']:
        if p['id'] not in ('carriage','stables','docks','pier','port'):continue
        x,y=p['x'],p['y'];at=None
        for dx,dy in ((2,0),(-2,0),(0,2),(0,-2),(1,1),(-1,1)):
            xx,yy=x+dx,y+dy
            if 0<=xx<w and 0<=yy<h and rows[yy][xx] in ('.','d','g','k','n') and (xx,yy) not in reserved:
                at=(xx,yy);break
        if at is None:continue
        xx,yy=at;reserved.add(at)
        if p['id'] in ('carriage','stables'):
            stamp(im,'cart',(xx+.5)*S-S*.63,(yy+.5)*S-S*.40,S*1.26,S*.80,variant='exterior',contact_shadow=True)
        else:
            stamp(im,'cargo',(xx+.5)*S-S*.39,(yy+.5)*S-S*.39,S*.78,S*.78,variant='exterior',contact_shadow=True)
    if s['id']=='kynesgrove-city':
        cx,cy=35.1*S,10.5*S;rx,ry=S*1.65,S*1.15
        layer=Image.new('RGBA',(round(rx*2.2),round(ry*2.2)));lw,lh=layer.size;m=Image.new('L',layer.size);d=ImageDraw.Draw(m)
        d.ellipse((4,4,lw-4,lh-4),fill=255);d.ellipse((lw*.19,lh*.19,lw*.81,lh*.81),fill=0);m=m.filter(ImageFilter.GaussianBlur(2))
        earth=patch('cave',round(cx-rx),round(cy-ry),lw,lh,(106,107,90),strength=1.3,size=round(S*1.6)).convert('RGBA');earth.putalpha(m)
        alpha_image(im,earth,cx-lw/2,cy-lh/2,.35,2,4,3)
    if s['id']=='morthal-city':
        stamp(im,'morthal-burned-house',6*S,24*S,5*S,3*S,variant='exterior',contact_shadow=True)
        for x,y,w,h,rot in [(23,18,3,1,False),(26,20,3,1,False),(29,23,2,1,False),(31,16,1,3,True)]:
            if all(rows[yy][xx]=='W' for yy in range(y,y+h) for xx in range(x,x+w)):
                stamp(im,'rowboat',x*S,y*S,w*S,h*S,rotate=rot,variant='exterior',contact_shadow=False)
        for x,y in [(2,8),(5,8),(10,8),(13,14),(8,15),(2,20),(25,9),(30,8),(36,9),(30,25),(37,27),(37,30)]:
            if rows[y][x]=='W':stamp(im,'reeds',(x+.16)*S,(y+.16)*S,S*.70,S*.67,variant='exterior',contact_shadow=False)
    if s['id']=='winterhold-city':
        # Real collapsed buildings on the four authored ruin footprints.
        for x,y,w,h,rot in [(22,10,5,3,False),(26,13,4,3,True),(22,15,3,3,False),(28,18,3,2,True)]:
            stamp(im,'winterhold-collapsed-house',x*S,y*S,w*S,h*S,rotate=rot,variant='exterior',contact_shadow=True)
        for cy in (4.5,9.5):
            layer=Image.new('RGBA',im.size);od=ImageDraw.Draw(layer);cx=17.5*S;yy=(cy+.5)*S
            for rr in (1.8,1.93):
                r=rr*S;od.ellipse((cx-r,yy-r,cx+r,yy+r),outline=(93,103,114,200),width=4)
            valid=Image.fromarray(np.uint8(np.array([list(r) for r in rows])=='.')*255).resize(im.size,Image.Resampling.NEAREST)
            layer.putalpha(ImageChops.multiply(layer.getchannel('A'),valid));im.paste(layer,(0,0),layer)
    if s['id']=='winterhold-college':
        # Continuous circular paved court, concentric worn blue-grey stone
        # channels and radial joinery in the floor, clipped to real pavement.
        layer=Image.new('RGBA',im.size);od=ImageDraw.Draw(layer)
        cx,cy=16.5*S,13.5*S
        for radius in (3.45,3.55,5.8,5.92,7.5):
            r=radius*S;od.ellipse((cx-r,cy-r,cx+r,cy+r),outline=(53,65,78,155),width=4)
            od.ellipse((cx-r+3,cy-r+3,cx+r-3,cy+r-3),outline=(185,190,192,110),width=2)
        for k in range(16):
            a=k*math.tau/16;ux,uy=math.cos(a),math.sin(a)
            od.line((cx+ux*5.96*S,cy+uy*5.96*S,cx+ux*7.45*S,cy+uy*7.45*S),fill=(59,67,80,132),width=3)
        mask=Image.fromarray(np.uint8(np.array([list(r) for r in s['rows']])=='.')*255).resize(im.size,Image.Resampling.NEAREST)
        alpha=ImageChops.multiply(layer.getchannel('A'),mask);layer.putalpha(alpha);im.paste(layer,(0,0),layer)
    # Individual landmarks at their established map points, no new collision.
    if s['id']=='whiterun-city':
        stamp(im,'talos',(28+.06)*S,(30+.04)*S,S*.88,S*.92,variant='exterior',contact_shadow=True)
        if s.get('geometryRevision')==2:
            # Open lean-to with four grounded timber posts and a narrow
            # shingle canopy against Warmaiden's west wall. Work surfaces
            # remain visible; shade ends before the public main road.
            overlay=Image.new('RGBA',im.size);od=ImageDraw.Draw(overlay)
            for x,y in [(6.04,48.08),(6.04,50.88),(6.92,48.08),(6.92,50.88)]:
                px,py=x*S,y*S
                od.ellipse((px-6,py-4,px+9,py+5),fill=(0,0,0,80))
                od.rectangle((px-3,py-3,px+4,py+4),fill=(67,46,29,235),outline=(150,111,72,225),width=1)
            od.rectangle((6.82*S,48.02*S,7.00*S,51.02*S),fill=(47,31,20,215))
            for y in range(int(48.10*S),int(51.0*S),9):
                od.line((6.82*S,y,7.0*S,y),fill=(130,100,61,185),width=2)
            im.paste(overlay,(0,0),overlay)
    # Existing blocked terrain beside main gates can hold actual towers or
    # carts without changing routes. No new solid furniture on floor cells.
    gates=[] if s.get('theme')=='orc-stronghold' else [p for p in s['points'] if 'ворот' in p['name'].lower() or p['id']=='entry']
    used=set()
    for p in gates:
        x,y=p['x'],p['y'];candidates=[]
        for yy in range(max(1,y-4),min(h-1,y+5)):
            for xx in range(max(1,x-4),min(w-1,x+5)):
                if rows[yy][xx]=='#' and (xx,yy) not in used:candidates.append((abs(x-xx)+abs(y-yy),xx,yy))
        for _,xx,yy in sorted(candidates)[:2]:
            if (xx,yy) in used:continue
            size=S*.96;stamp(im,'tower',(xx+.5)*S-size/2,(yy+.5)*S-size/2,size,size,variant='exterior',contact_shadow=True);used.add((xx,yy))
        # One wagon on blocked outside shoulder, not on walkable paths.
        cs=[]
        for yy in range(max(1,y-5),min(h-1,y+6)):
            for xx in range(max(1,x-5),min(w-2,x+6)):
                if rows[yy][xx] not in ('o','R') or rows[yy][xx+1] not in ('o','R'):continue
                if (xx,yy) in used or (xx+1,yy) in used:continue
                if any(rows[yy+dy][xx+dx] in ('.','d','g','k','n') for dx,dy in ((0,-1),(0,1),(-1,0),(1,0))):cs.append((abs(x-xx)+abs(y-yy),xx,yy))
        if cs:
            _,xx,yy=min(cs);stamp(im,'cart',xx*S+2,yy*S+2,2*S-4,S-4,variant='exterior',auto_rotate=True,contact_shadow=True);used.add((xx,yy));used.add((xx+1,yy))
    # Tiny surface-detail items at the sidewalk edge, only wall sconces and
    # ground clutter (not big obstacles).
    for y in range(1,h-1):
        for x in range(1,w-1):
            if rows[y][x]!='#' or (x,y) in used or rng.random()>.08:continue
            sides=[(dx,dy) for dx,dy in ((0,1),(0,-1),(1,0),(-1,0)) if rows[y+dy][x+dx] in ('.','g','d','k','n') and (x+dx,y+dy) not in reserved]
            if sides:
                dx,dy=sides[0];stamp(im,'lantern',(x+.5+dx*.20)*S-S*.18,(y+.5+dy*.20)*S-S*.18,S*.36,S*.36,variant='exterior',contact_shadow=True)

def outdoor_grade(im,s):
    W,H=im.size;a=np.asarray(im,np.float32).copy();y,x=np.ogrid[:H,:W]
    shade=4*np.sin(x*.006+y*.004)+3*np.sin(y*.014-x*.011)
    fall=np.clip(np.hypot((x-W*.46)/(W*.85),(y-H*.42)/(H*.85)),0,1)
    strength=(1-fall)*.055
    tint=np.array((8,5,-2) if s['theme'] not in ('snow','windhelm','winterhold','dawnstar','ash') else (1,3,7),np.float32)
    a+=(shade-8*fall)[:,:,None]+strength[:,:,None]*tint*4
    return Image.fromarray(np.uint8(np.clip(a,0,255)))

def fungal_groves(im,s,S):
    if s['id']!='tel-mithryn-city':return
    p=asset('telvanni-growth')
    if p is None:raise FileNotFoundError('telvanni-growth.webp')
    for i,(x,y,w,h) in enumerate(s.get('fungalGroves',[])):
        # Actual blocked footprints. No stretching, no rectangular backdrop.
        image=p.copy().rotate((i*71)%360,expand=True,resample=Image.Resampling.BICUBIC)
        bounds=image.getchannel('A').getbbox()
        if bounds:image=image.crop(bounds)
        image.thumbnail((round(w*S*.95),round(h*S*.95)),Image.Resampling.LANCZOS)
        alpha_image(im,image,x*S+(w*S-image.width)//2,y*S+(h*S-image.height)//2,.50,S*.10,S*.14,S*.065)
        # Tiny field fungi are visual ground scatter, not new collision.
    reserved={(p['x'],p['y']) for p in s['points']}|{(p['x'],p['y']) for p in s['portals']}
    for i,(x,y) in enumerate([(7,8),(10,6),(15,6),(17,7),(4,10),(7,14),(12,19),(10,21),(15,23),(17,24),(21,20),(31,16),(22,9),(16,11),(22,24),(3,20),(9,17),(14,10)]):
        if s['rows'][y][x]!='g' or (x,y) in reserved:continue
        sprite=p.copy().rotate((i*93)%360,expand=True,resample=Image.Resampling.BICUBIC)
        box=sprite.getchannel('A').getbbox()
        if box:sprite=sprite.crop(box)
        size=round(S*(.31+(i%4)*.085));sprite.thumbnail((size,size),Image.Resampling.LANCZOS)
        alpha_image(im,sprite,(x+.5)*S-sprite.width/2,(y+.5)*S-sprite.height/2,.32,2,2,2)
