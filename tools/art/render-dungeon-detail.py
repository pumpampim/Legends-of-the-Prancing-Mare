#!/usr/bin/env python3
"""Original hand-directed 2D terrain plates. 5-ft grid stays authoritative.
No Bethesda textures; world-space CC0 materials, softened masonry contours,
room-specific wet rock, dirt and cut stone. Props/doors/lighting are live layers.
"""
import json, subprocess, hashlib, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from map_materials import patch
ROOT=Path(__file__).resolve().parents[2]; S=32
scenes=json.loads(subprocess.check_output(['node','-e',"global.window=global;require('./grid-core.js');require('./game-scene-data.js');require('./world-map-catalog.js');require('./dungeon-canonical-profiles.js');require('./dungeon-maps-data.js');console.log(JSON.stringify(Object.keys(MareDungeonCanonicalProfiles).map(id=>MareDungeonMaps.get('dungeon-'+id)).filter(Boolean)));"],cwd=ROOT))
def smooth(a):
 a=np.clip(a,0,1);return a*a*(3-2*a)
def render(s):
 if s.get('pairOf'):
  # Adjacent views are a genuine coordinate transform of one authored
  # crossing, including the terrain plate. The simulation remains unchanged.
  source=next(q for q in scenes if q['id']==s['pairOf'])
  f=ROOT/source['detailArt']
  if not f.exists():render(source)
  image=Image.open(f).convert('RGB').transpose(Image.Transpose.ROTATE_180)
  p=ROOT/s['detailArt'];p.parent.mkdir(parents=True,exist_ok=True)
  image.save(p,quality=86,method=6);print(p.name,image.size,p.stat().st_size);return
 rows=np.array([list(r) for r in s['rows']]);h,w=rows.shape;W,H=w*S,h*S;Y,X=np.mgrid[0:H,0:W].astype(np.float32);gx=(X+.5)/S;gy=(Y+.5)/S
 rng=np.random.default_rng(int.from_bytes(hashlib.sha256(s['id'].encode()).digest()[:4],'big'))
 theme=s['theme'];dw=theme=='dwemer';natural=theme in ('cave','mine','ice');ice=theme=='ice';fort=theme=='fort';organic=np.zeros((H,W),np.float32)
 def tex(name,color,strength=1.1,size=None,turn=False):return np.array(patch(name,0,0,W,H,color,turn=turn,strength=strength,size=size),np.float32)
 def blend(base,layer,alpha):return base*(1-alpha[...,None])+layer*alpha[...,None]
 def noise(scale):return np.array(Image.fromarray(rng.integers(0,255,(max(3,H//scale),max(3,W//scale)),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC),np.float32)/255
 broad=noise(165);fine=noise(43);ripple=.58*broad+.42*fine
 # Smooth masks at subcell resolution, preserving the center and ownership
 # of each cell. Curved/jagged transitions are graphic only.
 def mask(a,warp=.13):
  x=gx-.5+warp*np.sin(gx*1.83+gy*2.15)+warp*.35*np.sin(gx*7.4-gy*4.6);y=gy-.5+warp*np.sin(gy*1.75-gx*2.32)+warp*.32*np.cos(gy*6.8+gx*4.5)
  ix=np.floor(x).astype(int);iy=np.floor(y).astype(int);u=x-ix;v=y-iy
  def at(x,y):return a[np.clip(y,0,h-1),np.clip(x,0,w-1)].astype(np.float32)
  return at(ix,iy)*(1-u)*(1-v)+at(ix+1,iy)*u*(1-v)+at(ix,iy+1)*(1-u)*v+at(ix+1,iy+1)*u*v
 for room in s['artRooms']:
  if 'natural' in room['tags'] or (natural and room['shape']=='oval') or (room['id'] in ('spider','waterfall','exit','cavern','falmer') and (not dw or room['id']!='exit')):
   radius=np.sqrt(((gx-room['x']-.5)/(room['rx']+1.6))**2+((gy-room['y']-.5)/(room['ry']+1.5))**2)
   organic=np.maximum(organic,1-smooth((radius-.68)/.60))
 # Material palette: cold blue ice, iron-rich earth, mossy rock, damp
 # Riften masonry and Dwemer bronze preserve each location's own atmosphere.
 palettes={
  'crypt':((91,93,85),(109,105,90),(73,71,57),(72,83,81),(21,27,26),(108,109,96),(78,87,78)),
  'dwemer':((110,104,89),(125,117,95),(84,76,62),(79,86,75),(22,29,30),(126,113,88),(77,79,64)),
  'cave':((78,83,70),(88,89,75),(77,71,51),(72,86,76),(20,28,24),(90,94,77),(64,78,67)),
  'mine':((91,84,68),(105,91,67),(91,75,54),(84,79,63),(26,24,20),(112,96,75),(78,69,55)),
  'ice':((112,133,145),(135,155,161),(91,112,123),(94,127,148),(20,35,46),(126,152,165),(93,128,150)),
  'fort':((102,98,87),(119,111,91),(79,72,57),(78,84,74),(22,26,23),(121,115,98),(85,93,76)),
 }
 paving,slabc,earth,dampc,solidc,wallc,rubblec=palettes[theme]
 dunmer=s['id'] in ('dungeon-local-raven-rock-city-morvayn-tomb','dungeon-local-raven-rock-city-ulen-tomb')
 if dunmer:paving,slabc,earth,dampc,solidc,wallc,rubblec=((82,76,80),(100,87,86),(86,72,65),(75,69,76),(22,18,24),(96,78,79),(76,61,65))
 floor=tex('paving',paving,1.25,160)
 slab=tex('stone',slabc,1.05,190,True)
 floor=blend(floor,slab,smooth((ripple-.35)/.48)*.55)
 dirt=tex('dirt',earth,1.12,192)
 damp=tex('cave',dampc,1.3,200)
 if natural:
  rough=smooth((ripple-.22)/.67)
  floor=blend(dirt,damp,.25+.65*rough)
  # Only occupied built rooms get cut stone, never the main cave floor.
  floor=blend(floor,slab,(1-organic)*.18*(1-rough))
  if ice:
   frost=tex('snow',(161,183,195),1.05,230);floor=blend(floor,frost,smooth((ripple-.38)/.52)*.64)
 else:
  floor=blend(floor,damp,organic*(.66+.29*fine));floor=blend(floor,dirt,smooth((ripple-.58)/.32)*.45)
 # The moss cavern is a naturally lit grove. Keep the effect contained
 # within authored room boundaries: it is not a change to fog/vision rules.
 green=np.zeros((H,W),np.float32)
 sunlight=np.zeros((H,W),np.float32)
 for room in s['artRooms']:
  if not any(t in room['tags'] for t in ('moss','sunlight')):continue
  dist=((gx-room['x']-.5)/(room['rx']+.35))**2+((gy-room['y']-.5)/(room['ry']+.35))**2
  if 'moss' in room['tags']:green=np.maximum(green,(1-smooth((dist-.42)/.73))*(.24+.52*fine))
  if 'sunlight' in room['tags']:sunlight=np.maximum(sunlight,.25*np.exp(-dist*2.7))
 if np.any(green):floor=blend(floor,tex('forest',(85,102,61),1.2,178),green)
 # Damp stone and oxidized mineral staining, applied to individually tagged rooms.
 damp_rooms=np.zeros((H,W),np.float32)
 for room in s['artRooms']:
  if 'damp' not in room['tags']:continue
  dist=((gx-room['x']-.5)/(room['rx']+.35))**2+((gy-room['y']-.5)/(room['ry']+.35))**2
  damp_rooms=np.maximum(damp_rooms,(1-smooth((dist-.42)/.73))*(.28+.5*fine))
 if np.any(damp_rooms):floor=blend(floor,tex('cave',(61,91,88),1.25,200),damp_rooms)
 if s['id']=='dungeon-auto-12yn4me':
  stain=np.zeros((H,W),np.float32)
  for prop in s['featureProps']:
   if prop['type']!='ore-vein':continue
   for c in prop['cells']:
    dist=(gx-c['x']-.5)**2+(gy-c['y']-.5)**2
    stain=np.maximum(stain,.8*np.exp(-dist/3))
  floor=blend(floor,tex('cave',(83,106,65),1.3,145),stain)
 if s['id'] in ('dungeon-local-dawnstar-city-quicksilver','dungeon-local-dawnstar-city-iron-breaker'):
  stain=np.zeros((H,W),np.float32)
  for prop in s['featureProps']:
   if prop['type']!='ore-vein':continue
   for c in prop['cells']:
    dist=(gx-c['x']-.5)**2+(gy-c['y']-.5)**2
    stain=np.maximum(stain,.74*np.exp(-dist/3))
  color=(115,132,142) if 'quicksilver' in s['id'] else (132,83,60)
  floor=blend(floor,tex('cave',color,1.3,178),stain)
 # Explicit room materials for occupied cave scaffolds and carved shrine.
 # Applied only to individually tagged new rooms, never the older plates.
 for room in s['artRooms']:
  if not any(t in room['tags'] for t in ('wooden','built','dwemer-chamber')):continue
  dist=((gx-room['x']-.5)/(room['rx']+.35))**2+((gy-room['y']-.5)/(room['ry']+.35))**2
  if room['shape']=='box':
   weight=1-smooth((np.maximum(np.abs(gx-room['x']-.5)/(room['rx']+.5),np.abs(gy-room['y']-.5)/(room['ry']+.5))-.78)/.28)
  else:weight=1-smooth((dist-.7)/.40)
  newmat=tex('wood',(102,79,56),1.25,(205,90)) if 'wooden' in room['tags'] else tex('paving',(123,113,89),1.27,160) if 'dwemer-chamber' in room['tags'] else tex('paving',(98,100,103),1.27,160)
  floor=blend(floor,newmat,weight*.92)
 frost_mask=np.zeros((H,W),np.float32)
 for room in s['artRooms']:
  if 'frost' not in room['tags']:continue
  dist=((gx-room['x']-.5)/(room['rx']+.35))**2+((gy-room['y']-.5)/(room['ry']+.35))**2
  frost_mask=np.maximum(frost_mask,(1-smooth((dist-.42)/.73))*(.25+.48*fine))
 if np.any(frost_mask):floor=blend(floor,tex('snow',(139,155,168),1.15,214),frost_mask)
 # Ash trapped in old burial rooms and natural Solstheim tunnels.
 # This shading is purely cosmetic: it never changes the collision map.
 ash_mask=np.zeros((H,W),np.float32)
 for room in s['artRooms']:
  if 'ashfall' not in room['tags']:continue
  dist=((gx-room['x']-.5)/(room['rx']+.35))**2+((gy-room['y']-.5)/(room['ry']+.35))**2
  ash_mask=np.maximum(ash_mask,(1-smooth((dist-.42)/.73))*(.30+.55*fine))
 if np.any(ash_mask):floor=blend(floor,tex('dirt',(113,100,88),1.05,208),ash_mask)
 # In the lighthouse, inhabited rooms use weathered wood; the ice
 # palette begins at the underground stair and natural grotto. The Flagon
 # has a timber side gallery distinct from its damp stone circular hall.
 warm_rooms={'dungeon-auto-qrcrxp':{'entry','store','tower'},'dungeon-local-riften-canal-flagon':{'side','guild'}}.get(s['id'],set())
 if warm_rooms:
  wood=tex('wood',(102,79,56),1.25,(205,90))
  warm=np.zeros((H,W),np.float32)
  for room in s['artRooms']:
   if room['id'] not in warm_rooms:continue
   edge=np.maximum(np.abs(gx-room['x']-.5)/(room['rx']+.35),np.abs(gy-room['y']-.5)/(room['ry']+.35))
   warm=np.maximum(warm,1-smooth((edge-.80)/.33))
  floor=blend(floor,wood,warm*.96)
 # Dwemer room inlays and Nord masonry rings are not grid lines; they sit
 # within the continuous floor and distinguish major rooms from corridors.
 ground=Image.fromarray(np.uint8(np.clip(floor,0,255))); d=ImageDraw.Draw(ground,'RGBA')
 for r in s['artRooms']:
  if 'pressure-tiles' in r['tags']:
   # Decorative raised stone tiles only. The GM retains all trap checks.
   for yy in range(r['y']-2,r['y']+3):
    for xx in range(r['x']-3,r['x']+4):
     if rows[yy,xx]!='.':continue
     x,y=xx*S+4,yy*S+4
     d.rounded_rectangle((x,y,x+S-8,y+S-8),radius=3,fill=(100,96,81,75),outline=(53,52,46,130),width=2)
     d.line((x+3,y+3,x+S-12,y+3),fill=(156,143,118,100),width=1)
  if s['id'] in ('dungeon-auto-tfenjq','dungeon-auto-fh21mg','dungeon-auto-390cjc','dungeon-auto-3ug4aa','dungeon-auto-1ol0hmr','dungeon-auto-6fglwv','dungeon-auto-coikof','dungeon-auto-mkcq7g') and 'oil-pool' in r['tags']:
   # Irregular dark spill under the established light; no automatic damage.
   cx,cy=(r['x']+.5)*S,(r['y']+.5)*S
   for dx,dy,rx,ry in ((-1.0,.4,1.3,.85),(.6,.15,1.15,.9),(0,-.7,.85,.7)):
    x,y=cx+dx*S,cy+dy*S
    d.ellipse((x-rx*S,y-ry*S,x+rx*S,y+ry*S),fill=(34,27,19,108),outline=(111,89,61,72),width=2)
  if s['id']=='dungeon-auto-y6gkkq' and r['id']=='tonal':
   # Five original concentric bronze inlays identify the tonal devices.
   for dx,dy in ((-5,-2),(0,-2),(5,-2),(-3,1),(3,1)):
    cx,cy=(r['x']+dx+.5)*S,(r['y']+dy+.5)*S
    for radius in (.80,1.10):
     rr=radius*S;d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),outline=(172,133,64,160),width=3)
  if 'cold-fire' in r['tags']:
   # This source camp's hearth is extinguished: no lantern or F cell.
   cx,cy=(r['x']+.5)*S,(r['y']-1.0)*S
   rr=1.3*S;d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),fill=(43,42,37,170),outline=(98,91,77,215),width=5)
   for i in range(12):
    a=i*2*np.pi/12;x,y=cx+rr*np.cos(a),cy+rr*np.sin(a)
    d.ellipse((x-5,y-4,x+5,y+4),fill=(99,98,90,220),outline=(45,46,43,220),width=1)
   for dx,dy in ((-.4,-.25),(.2,.25),(.5,-.4)):
    x,y=cx+dx*S,cy+dy*S;d.line((x-14,y-6,x+16,y+5),fill=(26,24,21,220),width=6)
  if 'trapdoor-mark' in r['tags']:
   # Weathered hatch at the island, not a clickable quest trigger.
   x,y=r['x']*S,r['y']*S
   d.rectangle((x+1,y+1,x+S-2,y+S-2),fill=(75,54,34,235),outline=(150,116,76,230),width=3)
   for k in (8,16,24):d.line((x+3,y+k,x+S-4,y+k),fill=(44,36,25,220),width=2)
   d.arc((x+9,y+8,x+22,y+22),0,330,fill=(178,160,119,255),width=3)
  # Small ash-filled ancestor cremation pits, separate from Nord tombs.
  if dunmer and r['id']=='encounter':
   cx=(r['x']+.5)*S;cy=(r['y']-1.5)*S
   for rr,col in ((1.85*S,(50,39,41,180)),(1.35*S,(118,101,92,155)),(.91*S,(57,42,38,190))):
    d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),fill=col,outline=(151,116,91,180),width=3)
  # Kagrumez's arena gets a bespoke resonance pattern rather than
  # another plain Dwemer chamber. This decorative inlay is not a puzzle.
  if s['id']=='dungeon-auto-1uvmr2v' and r['id']=='arena':
   cx=(r['x']+.5)*S;cy=(r['y']+.5)*S
   for radius in (2.1,3.8,5.5,7.1):
    rr=radius*S;d.ellipse((cx-rr,cy-rr,cx+rr,cy+rr),outline=(177,139,79,155),width=4)
    d.ellipse((cx-rr+5,cy-rr+5,cx+rr-5,cy+rr-5),outline=(42,36,26,145),width=3)
   for yy in (-1,0,1):
    for xx in (-1,0,1):
     px=cx+xx*19;py=cy+yy*19;d.ellipse((px-6,py-6,px+6,py+6),fill=(34,33,27,235),outline=(180,146,91,220),width=2)
  if natural:continue
  if r['id'] not in (['aedrome','encounter','boilery','pistons','entry'] if dw else ['encounter','pillars','sanctum','embalming']):continue
  cx=(r['x']+.5)*S;cy=(r['y']+.5)*S;rx=(r['rx']-.65)*S;ry=(r['ry']-.65)*S
  if r['shape']=='oval' or r['id']=='encounter':
   for off in (0,5,11):d.ellipse((cx-rx+off,cy-ry+off,cx+rx-off,cy+ry-off),outline=(160,134,85,112) if dw else (132,126,102,100),width=2)
   if dw:
    for i in range(12):
     theta=i*np.pi/6;d.line((cx+.55*rx*np.cos(theta),cy+.55*ry*np.sin(theta),cx+rx*np.cos(theta),cy+ry*np.sin(theta)),fill=(163,126,59,105),width=3)
  else:
   d.rounded_rectangle((cx-rx,cy-ry,cx+rx,cy+ry),radius=S*.5,outline=(153,132,89,145) if dw else (136,128,102,105),width=3)
   d.rounded_rectangle((cx-rx+7,cy-ry+7,cx+rx-7,cy+ry-7),radius=S*.4,outline=(38,38,32,115),width=2)
 floor=np.array(ground,np.float32)
 if s.get('authorRooms'):
  lived=np.zeros((H,W),np.float32);ruins=np.zeros((H,W),np.float32)
  for r in s['artRooms']:
   d=np.maximum(np.abs(gx-r['x']-.5)/(r['rx']+.5),np.abs(gy-r['y']-.5)/(r['ry']+.5)) if r['shape']=='box' else np.sqrt(((gx-r['x']-.5)/(r['rx']+.5))**2+((gy-r['y']-.5)/(r['ry']+.5))**2)
   if 'habitable' in r['tags']:lived=np.maximum(lived,1-smooth((d-.81)/.26))
   if 'ruined' in r['tags']:ruins=np.maximum(ruins,1-smooth((d-.60)/.49))
  lived*=mask(np.isin(rows,['.','Q','F','s']),.08)
  floor=blend(floor,tex('wood',(102,78,52),1.14,(170,75)),lived*.78)
  floor=blend(floor,tex('cave',(67,75,69),1.18,190),ruins*smooth((ripple-.35)/.48)*.52)
 if s.get('scenicGround'):
  # Exterior floor and trail are separate world-space materials; the forest
  # no longer looks like a paved dungeon surrounded by black rock.
  grass=tex('forest',(82,104,61),1.35,188);weathered=tex('cave',(92,104,76),1.15,217)
  terrain=blend(weathered,grass,smooth((ripple-.15)/.70)*.87)
  if s.get('solBiome')=='snow':
   frost=tex('snow',(176,188,192),1.0,212);rock=tex('cave',(91,105,109),1.14,193)
   terrain=blend(rock,frost,.24+.73*smooth((ripple+.26*broad-.28)/.65))
  if s.get('solBiome')=='ash':
   ash=tex('dirt',(113,108,99),1.22,214);basalt=tex('cave',(75,72,69),1.11,190)
   terrain=blend(basalt,ash,.36+.60*smooth((ripple-.28)/.58))
   if s['id']=='dungeon-auto-1wyl513':terrain=blend(terrain,grass,smooth((broad-.28)/.58)*.55)

  if s['id']=='dungeon-auto-z7t73p':
   terrain=blend(terrain,tex('snow',(161,176,174),.85,205),np.full((H,W),.66,np.float32))
  if s['id'] in ('dungeon-auto-yrc03y','dungeon-auto-15rmd37','dungeon-auto-vahz3x','dungeon-auto-1f62r37','dungeon-auto-k2mbwe','dungeon-auto-1x13ord','dungeon-auto-1101lt8','dungeon-auto-gduhfw','dungeon-auto-18my29l','dungeon-auto-aa5hv1','dungeon-auto-15bn73g','dungeon-auto-1pchlt3','dungeon-auto-13156bd','dungeon-auto-sdtr4d','dungeon-auto-nb33cd','dungeon-auto-13igsfw','dungeon-auto-1pcwm1o','dungeon-auto-1vlwrrd','dungeon-auto-reoo28','dungeon-auto-1tgcmi8','dungeon-auto-4ek11j','dungeon-auto-1yc1bp','dungeon-auto-t0wmli','dungeon-auto-onmoyx','dungeon-auto-str39w','dungeon-auto-mb1swv'):
   snow=tex('snow',(161,176,174),.85,205)
   # Wind leaves drifts between exposed rocky patches, never a tile border.
   drift=smooth((ripple+.28*broad-.38)/.58)*.83+.08
   terrain=blend(terrain,snow,drift)
  if s['id'] in ('dungeon-auto-mpoh1g','dungeon-auto-ithr28','dungeon-auto-1nyv518','dungeon-auto-j2wi5x'):
   mud=tex('dirt',(77,84,66),1.25,220)
   terrain=blend(terrain,mud,smooth((ripple+.21*broad-.36)/.64)*.67)
  exterior=smooth((mask(np.isin(rows,['g','p','R','o']),.15)-.12)/.65)
  floor=blend(floor,terrain,exterior)
  trail=smooth((mask(rows=='d',.13)-.15)/.60);floor=blend(floor,tex('dirt',(113,105,75),1.12,192),trail)
  if s.get('solBiome')=='snow':floor=blend(floor,tex('snow',(147,161,167),1.03,160),trail*.72)
  if s.get('solBiome')=='ash':floor=blend(floor,tex('dirt',(85,79,72),1.10,182),trail*.74)
  clear=np.zeros((H,W),np.float32)
  for room in s['artRooms']:
   if any(t in room['tags'] for t in ('cabin-room','tower-room','ruin-room','cave-room')):continue
   d=((gx-room['x']-.5)/(room['rx']+.35))**2+((gy-room['y']-.5)/(room['ry']+.35))**2
   clear=np.maximum(clear,(1-smooth((d-.55)/.60))*.84)
  floor=blend(floor,terrain,clear)

 # Exterior ruin sectors in the Labyrinthian are visually distinct from underground rooms.
 exterior_ruins=np.zeros((H,W),np.float32)
 if s['id'] in ('dungeon-auto-1iuglcq','dungeon-auto-wg8onk'):
  for room in s['artRooms']:
   if 'open-ruins' not in room['tags']:continue
   dist=((gx-room['x']-.5)/(room['rx']+2.6))**2+((gy-room['y']-.5)/(room['ry']+2.4))**2
   exterior_ruins=np.maximum(exterior_ruins,1-smooth((dist-.62)/.55))
  snow=tex('snow',(151,161,157),1.0,210);tundra=tex('forest',(82,97,63),1.15,190)
  surface=blend(tundra,snow,smooth((ripple+.22*broad-.40)/.55)*.76)
  floor=blend(floor,surface,exterior_ruins*.86)
 # Solid mountain is dark, textured rock, not an infinite tiled hallway.
 solid=tex('cave',solidc,.8,235)
 solid+=((broad-.5)*17)[...,None]
 if s.get('ridgeTerrain'):
  # Snow-covered mountain slopes with exposed strata and an actual traversable ridge.
  slope=tex('cave',(97,108,114),1.25,200);frost=tex('snow',(170,180,185),.95,215)
  directional=.5+.5*np.sin(gx*.62+gy*.8+broad*4)
  solid=blend(slope,frost,smooth((ripple+.18*directional-.38)/.58)*.78)
  solid*=((.73+.24*directional)[...,None]);trail=smooth((mask(np.isin(rows,['.','d','s']),.17)-.16)/.65)
  floor=blend(floor,blend(slope,frost,.50+.32*fine),trail*.95)
 if s['id'] in ('dungeon-auto-1iuglcq','dungeon-auto-wg8onk'):solid=blend(solid,surface*.63,exterior_ruins*.85)
 if s['id'] in ('dungeon-auto-udoyf8','dungeon-auto-yjsad1'):
  marsh=tex('forest',(76,98,63),1.2,170);land=smooth((mask(rows=='g',.18)-.15)/.60);floor=blend(floor,marsh,land)
 if s['id'] in ('dungeon-auto-1qbjkzo','dungeon-auto-1rfeieo'):
  snow=tex('snow',(161,176,174),.85,205);stone=tex('cave',(92,104,101),1.15,190);land=smooth((mask(rows=='g',.18)-.15)/.60);floor=blend(floor,blend(stone,snow,smooth((ripple+.27*broad-.38)/.58)*.84),land)
 if s['id']=='dungeon-auto-1xif3qq':
  # River canyon, unlike underground mountain: weathered cliffs and moss.
  cliff=tex('cave',(93,103,88),1.25,210);forest=tex('forest',(68,89,48),1.35,190)
  solid=blend(cliff,forest,smooth((ripple-.35)/.48)*.84)
  solid*=((.72+.35*broad)[...,None])
 # The surface camps fade into natural exterior hills rather than cave walls.
 camp_mask=np.zeros((H,W),np.float32)
 for room in s['artRooms']:
  if 'camp-yard' not in room['tags']:continue
  dist=((gx-room['x']-.5)/(room['rx']+5))**2+((gy-room['y']-.5)/(room['ry']+5))**2
  camp_mask=np.maximum(camp_mask,(1-smooth((dist-.35)/.8))*.91)
 if np.any(camp_mask):
  grass=tex('forest',(72,91,50),1.25,175);cliff=tex('cave',(86,86,67),1.1,220)
  solid=blend(solid,blend(cliff,grass,smooth((ripple-.27)/.54)*.82),camp_mask)
 walk=mask(rows!='c',.19);rockedge=smooth((walk-.18)/.55);out=blend(solid,floor,rockedge)
 # Architectural wall band unifies neighbouring cells, rounds stepped edges,
 # then fades into natural rock in broken caverns. Continuous bevel/occlusion.
 wallq=mask(rows=='#',.105);wall=smooth((wallq-.27)/.43)
 masonry=tex('stone',wallc,1.35,145)
 rubble=tex('cave',rubblec,1.35,197)
 masonry=blend(masonry,rubble,organic*.88)
 if s.get('breaches'):
  broken=np.zeros((H,W),np.float32)
  for g in s['breaches']:
   d=np.sqrt(((gx-g['x']-.5)/(g['rx']+1.6))**2+((gy-g['y']-.5)/(g['ry']+1.3))**2)
   broken=np.maximum(broken,1-smooth((d-.55)/.65))
  # Exposed rough stone at the actual jagged break, not a drawn doorframe.
  masonry=blend(masonry,rubble,broken*.97)
  out=blend(out,tex('cave',(83,82,72),1.25,145),broken*walk*.81)

 # Timber wall of a small outdoor cabin, confined to its actual footprint.
 if s.get('scenicGround'):
  cabin=np.zeros((H,W),np.float32)
  for room in s['artRooms']:
   if 'cabin-room' not in room['tags']:continue
   dist=np.maximum(np.abs(gx-room['x']-.5)/(room['rx']+.5),np.abs(gy-room['y']-.5)/(room['ry']+.5))
   cabin=np.maximum(cabin,1-smooth((dist-.85)/.32))
  if np.any(cabin):masonry=blend(masonry,tex('wood',(106,75,47),1.25,(165,62)),cabin*.90)

 sh=smooth((wallq-.03)/.32)*(1-wall)*.55;out=out*(1-sh[...,None]);out=blend(out,masonry,wall)
 # A narrow, irregular rock shoulder at the edge of natural caverns.
 if natural:
  shoulder=smooth((walk-.05)/.21)*(1-smooth((walk-.36)/.33))*.69
  out=blend(out,rubble,shoulder)
 highlight=smooth((wallq-.43)/.16)*(1-smooth((wallq-.67)/.16))*.53
 out=blend(out,np.broadcast_to(np.array([175,155,111] if dw else [180,204,215] if ice else [143,145,124],np.float32),(H,W,3)),highlight)
 # Bloodlet's hanging crossing passes over a dark, fissured drop.
 if s['id'] in ('dungeon-auto-1qbjkzo','dungeon-auto-1rfeieo'):
  # Hull decks are real surviving planks, not one stretched bridge image.
  hull=Image.fromarray(np.uint8(np.clip(out,0,255)));hd=ImageDraw.Draw(hull,'RGBA')
  for yy,xx in zip(*np.where(rows=='k')):
   x,y=xx*S,yy*S
   for off in (7,16,25):hd.line((x+1,y+off,x+S-2,y+off),fill=(43,31,20,110),width=1)
   for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
    if not (0<=yy+dy<h and 0<=xx+dx<w) or rows[yy+dy,xx+dx]!='W':continue
    if dx:
     edge=x+(S-2 if dx>0 else 2);hd.line((edge,y,edge,y+S),fill=(48,31,19,225),width=5);hd.line((edge+(1 if dx<0 else -1),y,edge+(1 if dx<0 else -1),y+S),fill=(151,113,73,210),width=2)
    else:
     edge=y+(S-2 if dy>0 else 2);hd.line((x,edge,x+S,edge),fill=(48,31,19,225),width=5);hd.line((x,edge+(1 if dy<0 else -1),x+S,edge+(1 if dy<0 else -1)),fill=(151,113,73,210),width=2)
  out=np.array(hull,np.float32)
 if s['id']=='dungeon-auto-1c7v5kz':
  gap=(gx>=26)&(gx<43)&(gy>=28)&(gy<35)
  depth=mask(rows=='c',.16)*gap
  shadow=np.broadcast_to(np.array([10,16,19],np.float32),(H,W,3))
  out=blend(out,shadow,depth*(.65+.30*broad))
 # An open shaft uses actual blocked cells, visually recessed below the surrounding floor.
 for hole in s.get('voids',[]):
  r=np.sqrt(((gx-hole['x']-.5)/hole['rx'])**2+((gy-hole['y']-.5)/hole['ry'])**2)
  shaded=mask(rows=='c',.12)*smooth((1.06-r)/.55)
  out=blend(out,np.broadcast_to(np.array([7,13,16],dtype=np.float32),(H,W,3)),shaded*.96)
 if s.get('breaches'):
  # Individual fractured stones hug the opening. The clear center stays
  # traversable; the older masonry visually falls away from the living room.
  rubbleimg=Image.fromarray(np.uint8(np.clip(out,0,255)));rd=ImageDraw.Draw(rubbleimg,'RGBA')
  for g in s['breaches']:
   for j in range(g['y']-g['ry']-1,g['y']+g['ry']+2):
    for i in range(g['x']-g['rx']-1,g['x']+g['rx']+2):
     if not(1<=i<w-1 and 1<=j<h-1):continue
     edge=rows[j,i] in '#c' and any(rows[j+dy,i+dx] in '.d' for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)))
     if not edge:continue
     x=(i+.5)*S;y=(j+.5)*S
     for k in range(3):
      px=x+float(rng.uniform(-8,8));py=y+float(rng.uniform(-10,10));rr=float(rng.uniform(3,8))
      poly=[(px+rr*np.cos(a),py+rr*.74*np.sin(a)) for a in np.linspace(0,2*np.pi,6,endpoint=False)]
      rd.polygon(poly,fill=(60,58,51,185),outline=(139,129,109,170))
  out=np.array(rubbleimg,np.float32)
 # Caves glow softly near water and damp surfaces; wooden deck has a true material.
 water_cells=rows=='W'
 if s.get('shipVisual') or s['id'] in ('dungeon-auto-1jmndyy','dungeon-auto-1cnxvyi','dungeon-auto-yfnkf7','dungeon-auto-1g35hob','dungeon-auto-k2mbwe','dungeon-auto-1x13ord','dungeon-auto-udoyf8','dungeon-auto-yjsad1','dungeon-auto-onmoyx','dungeon-auto-priiml'):
  # Clear pixels of boats expose the water underneath, never a rectangular
  # patch of cave ground. The hull collision still uses its authored cells.
  for prop in s['featureProps']:
   if prop['type'] in ('wrecked-ship','moored-ship','rowboat-dungeon'):
    for cell in prop['cells']:water_cells[cell['y'],cell['x']]=True
 waterq=mask(water_cells,.22);wa=smooth((waterq-.24)/.48)
 water=np.array(Image.open(ROOT/'img/scenes/materials/water.webp').convert('RGB').resize((256,256)),np.float32);water=np.tile(water,(H//256+1,W//256+1,1))[:H,:W];water=water-water.mean((0,1))+np.array([41,84,105] if ice else [35,68,70]);out=blend(out,water,wa)
 rim=smooth((waterq-.13)/.24)*(1-smooth((waterq-.50)/.23))*(.28+.19*fine);out=blend(out,np.broadcast_to(np.array([100,145,153] if ice else [68,91,78]),(H,W,3)),rim)
 # Lava pools use their actual blocked terrain footprint with incandescent seams.
 for pool in s.get('lavaPools',[]):
  r=np.sqrt(((gx-pool['x']-.5)/pool['rx'])**2+((gy-pool['y']-.5)/pool['ry'])**2)
  molten=wa*smooth((1.12-r)/.14)
  field=.60*broad+.40*fine
  vein=np.exp(-((field-.48)/.046)**2)
  crust=smooth((field-.48)/.30)
  heat=smooth((.51-field)/.25)
  lava=np.stack([100+130*vein+65*heat-46*crust,26+116*vein+40*heat-13*crust,9+36*vein+8*heat],axis=-1)
  out=blend(out,lava,molten)
  out=blend(out,np.broadcast_to(np.array([145,57,20]),(H,W,3)),smooth((1.27-r)/.25)*(1-molten)*.18)
 if s['id']=='dungeon-auto-6fglwv':
  spring=water-water.mean((0,1))+np.array([105,27,34])
  out=blend(out,spring,wa*.95)
  out=blend(out,np.broadcast_to(np.array([119,36,37]),(H,W,3)),rim*.45)
 if s['id']=='dungeon-auto-1x73rm':
  # The steamy pond is purple, the tree is a separate alpha sprite.
  violet=water-water.mean((0,1))+np.array([105,70,126])
  out=blend(out,violet,wa*.85)
  halo=smooth((waterq-.10)/.30)*(1-smooth((waterq-.55)/.30))*.32
  out=blend(out,np.broadcast_to(np.array([158,131,184]),(H,W,3)),halo)
 if s['id']=='dungeon-auto-9mvjd7':
  spring=water-water.mean((0,1))+np.array([49,100,92]);out=blend(out,spring,wa*.85)
 if s['id']=='dungeon-auto-vpos0m':
  turquoise=water-water.mean((0,1))+np.array([58,130,132])
  out=blend(out,turquoise,wa*.93)
 if s.get('shipVisual') or s['id'] in ('dungeon-auto-1jmndyy','dungeon-auto-12x60g9','dungeon-auto-tlcrsa','dungeon-auto-1xif3qq','dungeon-auto-15fxh3x','dungeon-auto-k2mbwe','dungeon-auto-1x13ord','dungeon-auto-1lxainm','dungeon-auto-76zbfl','dungeon-auto-udoyf8','dungeon-auto-ruzjtj','dungeon-auto-yjsad1','dungeon-auto-onmoyx','dungeon-auto-1qbjkzo','dungeon-auto-1rfeieo','dungeon-auto-t0wmli'):
  foam=smooth((waterq-.28)/.24)*(1-smooth((waterq-.62)/.28))*(.36+.24*np.sin(gy*8+gx*4)**2)
  out=blend(out,np.broadcast_to(np.array([163,193,186]),(H,W,3)),foam)
 if s.get('submergedProps'):
  submerged=Image.fromarray(np.uint8(np.clip(out,0,255)));sd=ImageDraw.Draw(submerged,'RGBA')
  for obj in s['submergedProps']:
   x,y=obj['x']*S,obj['y']*S
   if rows[obj['y'],obj['x']]!='W':continue
   # Deliberately softened bronze chest silhouette under moving blue water.
   sd.rounded_rectangle((x+3,y+8,x+S-3,y+S-5),radius=4,fill=(73,88,79,165),outline=(121,135,105,155),width=2)
   for xx in (x+8,x+S-9):sd.line((xx,y+9,xx,y+S-6),fill=(160,160,119,135),width=2)
   sd.line((x+5,y+18,x+S-5,y+18),fill=(28,62,60,150),width=2)
   sd.rectangle((x+14,y+16,x+18,y+21),fill=(151,148,103,145))
  out=np.array(submerged,np.float32)
 if s.get('shallowCauseway'):
  f=s['shallowCauseway'];region=(gx>=f['x'])&(gx<f['x']+f['w'])&(gy>=f['y'])&(gy<f['y']+f['h'])
  shallow=region*mask(rows=='d',.12)*.72
  out=blend(out,water*.76+np.array([17,30,17]),shallow)
 if s.get('subsurface'):
  f=s['subsurface'];region=(gx>=f['x'])&(gx<f['x']+f['w'])&(gy>=f['y'])&(gy<f['y']+f['h'])
  out=blend(out,tex('stone',(91,87,72),1.1,125),region*mask(rows=='.',0)*.95)
 if s.get('solBiome'):
  circle=np.zeros((H,W),np.float32)
  for room in s['artRooms']:
   if not any(t in room['tags'] for t in ('maker-stone','brodir-ring','stalhrim-ring')):continue
   radius=np.sqrt(((gx-room['x']-.5)/min(10,room['rx']-1))**2+((gy-room['y']-.5)/min(6,room['ry']-1))**2)
   circle=np.maximum(circle,smooth((radius-.68)/.16)*(1-smooth((radius-1.08)/.21)))
  circle*=mask(np.isin(rows,['.','g','Q','R','d']),.11)
  stone=tex('paving',(106,111,105),1.0,192)
  out=blend(out,stone,circle*.75)
 deck=smooth((mask(rows=='k',0)-.44)/.16)
 if s.get('shipVisual'):
  q=s['shipVisual'];radius=np.sqrt(((gx-q['x']-.5)/q['rx'])**2+((gy-q['y']-.5)/q['ry'])**2)
  # Smooth the stepped polygon at subcell scale without changing the map's
  # cells. Only the hull perimeter is softened; its pier keeps its own deck.
  ellipse=1-smooth((radius-.965)/.075)
  zone=smooth((1.22-radius)/.13)
  sea=mask(np.isin(rows,['W','k']),.1)*zone
  out=blend(out,water,sea*.96)
  pier=np.zeros((H,W),np.float32)
  for p in q.get('piers',[]):
   a=smooth((gx-p['x']+.045)/.09)*(1-smooth((gx-p['x']-p['w']+.045)/.09))
   b=smooth((gy-p['y']+.045)/.09)*(1-smooth((gy-p['y']-p['h']+.045)/.09))
   pier=np.maximum(pier,a*b)
  deck=np.maximum(np.maximum(deck*(1-zone),ellipse*mask(np.isin(rows,['k','W']),.08)),pier*mask(rows=='k',0))

 if s['id'] in ('dungeon-auto-1uvmr2v','dungeon-auto-1y64a6m'):
  # Metal-lined catwalks, with continuous bronze rails and grating.
  # Render only bridge cells, never widen the actual traversable route.
  metal=Image.fromarray(np.uint8(np.clip(tex('stone',(117,94,58),.48,155),0,255)));md=ImageDraw.Draw(metal,'RGBA')
  for yy,xx in zip(*np.where(rows=='k')):
   x,y=xx*S,yy*S
   vertical=(yy>0 and rows[yy-1,xx]=='k') or (yy<h-1 and rows[yy+1,xx]=='k')
   for k in range(5,S,7):
    if vertical:md.line((x+4,y+k,x+S-4,y+k),fill=(45,37,29,170),width=2)
    else:md.line((x+k,y+4,x+k,y+S-4),fill=(45,37,29,170),width=2)
   for k in (3,S-4):
    if vertical:md.line((x+k,y,x+k,y+S),fill=(203,166,100,230),width=3)
    else:md.line((x,y+k,x+S,y+k),fill=(203,166,100,230),width=3)
  out=blend(out,np.array(metal,np.float32),deck)
 elif s['id'] in ('dungeon-auto-1fqoc4u','dungeon-local-winterhold-college-midden'):
  # The upper cave has a natural rock bridge, not a timber deck.
  out=blend(out,tex('cave',(116,133,141),1.1,210),deck)
 elif s.get('stoneBridge'):out=blend(out,tex('paving',(119,115,98),1.15,168),deck)
 else:out=blend(out,tex('wood',(110,80,48),1.15,(176,65)),deck)
 if s.get('shipVisual') or s['id'] in ('dungeon-auto-1qbjkzo','dungeon-auto-1rfeieo'):
  # Hull decks are real surviving planks, not one stretched bridge image.
  hull=Image.fromarray(np.uint8(np.clip(out,0,255)));hd=ImageDraw.Draw(hull,'RGBA')
  for yy,xx in zip(*np.where(rows=='k')):
   x,y=xx*S,yy*S
   if s.get('shipVisual'):
    q=s['shipVisual'];rr=((xx-q['x'])/q['rx'])**2+((yy-q['y'])/q['ry'])**2
    if rr<=1.12:continue
   for off in (7,16,25):hd.line((x+1,y+off,x+S-2,y+off),fill=(43,31,20,110),width=1)
   for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
    if not (0<=yy+dy<h and 0<=xx+dx<w) or rows[yy+dy,xx+dx]!='W':continue
    if dx:
     edge=x+(S-2 if dx>0 else 2);hd.line((edge,y,edge,y+S),fill=(48,31,19,225),width=5);hd.line((edge+(1 if dx<0 else -1),y,edge+(1 if dx<0 else -1),y+S),fill=(151,113,73,210),width=2)
    else:
     edge=y+(S-2 if dy>0 else 2);hd.line((x,edge,x+S,edge),fill=(48,31,19,225),width=5);hd.line((x,edge+(1 if dy<0 else -1),x+S,edge+(1 if dy<0 else -1)),fill=(151,113,73,210),width=2)
  # Distinct hull, deck fittings, and lightly incised planking. Drawing is clipped
  # to the traversable hull; the pier remains its own object/terrain.
  if s.get('shipVisual'):
   q=s['shipVisual'];cx=(q['x']+.5)*S;cy=(q['y']+.5)*S;rx=q['rx']*S;ry=q['ry']*S
   extra=hull.copy();ed=ImageDraw.Draw(extra,'RGBA')
   # Longitudinal planks and smooth curved gunwale, sized to actual hull.
   for xpos in np.arange(cx-rx,cx+rx,12):
    ed.line((xpos,cy-ry,xpos,cy+ry),fill=(43,31,20,94),width=1)
   ed.ellipse((cx-rx+3,cy-ry+3,cx+rx-3,cy+ry-3),outline=(53,35,22,235),width=9)
   ed.ellipse((cx-rx+7,cy-ry+7,cx+rx-7,cy+ry-7),outline=(169,127,82,215),width=3)

   for f in (-.43,.34):
    py=cy+ry*f
    ed.ellipse((cx-13,py-13,cx+13,py+13),fill=(34,23,15,230),outline=(169,135,86,220),width=4)
    ed.ellipse((cx-5,py-5,cx+5,py+5),fill=(123,88,52,240))
    ed.line((cx-rx*.82,py-10,cx+rx*.82,py-10),fill=(42,29,20,190),width=3)
    for k in (-1,1):
     ed.line((cx,py,cx+k*rx*.84,py+ry*.20),fill=(163,140,100,154),width=2)
   # Aft hatch and its raised coaming give an actual ship silhouette a readable deck.
   py=cy+ry*.57;ed.rounded_rectangle((cx-rx*.26,py-ry*.075,cx+rx*.26,py+ry*.075),radius=4,fill=(56,39,26,230),outline=(164,125,83,225),width=4)
   for off in range(-int(rx*.22),int(rx*.23),8):ed.line((cx+off,py-ry*.065,cx+off,py+ry*.065),fill=(114,83,52,170),width=2)
   for f in (-.78,.78):
    py=cy+ry*f
    ed.line((cx-rx*.58,py,cx+rx*.58,py),fill=(41,26,17,210),width=7)
    ed.line((cx-rx*.58,py-3,cx+rx*.58,py-3),fill=(171,132,81,210),width=2)
   region=((gx-q['x']-.5)/q['rx'])**2+((gy-q['y']-.5)/q['ry'])**2<1.10
   out=blend(np.array(hull,np.float32),np.array(extra,np.float32),region*deck)
  else:out=np.array(hull,np.float32)
 if s['id']=='dungeon-auto-1c7v5kz':
  # Traverse the actual cells only: timber planks, rope rails, deck shadows.
  rope=Image.fromarray(np.uint8(np.clip(out,0,255)));rd=ImageDraw.Draw(rope,'RGBA')
  for yy in range(28,35):
   # Whole planks cross both cells, not a grid-aligned fake railing.
   for offset in range(4,S,8):rd.line((34*S+4,yy*S+offset,36*S-4,yy*S+offset),fill=(34,27,19,156),width=2)
  for xx in (34*S+4,36*S-5):
   rd.line((xx,28*S,xx,35*S),fill=(40,27,15,230),width=4)
   rd.line((xx+1,28*S,xx+1,35*S),fill=(161,129,75,220),width=2)
  out=np.array(rope,np.float32)
 # Pinned palisade staves follow blocked edges of the two source camps.
 if np.any(camp_mask):
  img=Image.fromarray(np.uint8(np.clip(out,0,255)));pd=ImageDraw.Draw(img,'RGBA')
  for room in s['artRooms']:
   if 'camp-yard' not in room['tags']:continue
   for yy in range(max(1,room['y']-room['ry']-1),min(h-1,room['y']+room['ry']+2)):
    for xx in range(max(1,room['x']-room['rx']-1),min(w-1,room['x']+room['rx']+2)):
     if rows[yy,xx]!='c':continue
     for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
      if rows[yy+dy,xx+dx] not in '.FQRks':continue
      # Keep the entire timber artwork on the blocked side of the border.
      x=(xx+.5+dx*.32)*S;y=(yy+.5+dy*.32)*S
      a,b=(-dy,dx)
      for along in (-.34,0,.34):
       px=x+a*along*S;py=y+b*along*S
       pd.ellipse((px-4,py-4,px+4,py+4),fill=(45,30,18,225),outline=(109,80,48,220),width=2)
      pd.line((x-a*.42*S,y-b*.42*S,x+a*.42*S,y+b*.42*S),fill=(86,58,32,220),width=4)
  out=np.array(img,np.float32)
 if s['id'] in ('dungeon-auto-tkluue','dungeon-auto-vpos0m'):
  log=Image.fromarray(np.uint8(np.clip(out,0,255)));ld=ImageDraw.Draw(log,'RGBA')
  # Rough parallel bark streaks within the actual two-cell deck.
  base_y=20 if s['id']=='dungeon-auto-tkluue' else 37
  for y in range(base_y*S+5,(base_y+2)*S-4,9):
   ld.line((21*S,y,26*S-1,y+int(3*np.sin(y*.2))),fill=(48,35,22,145),width=3)
  ld.line((21*S,base_y*S+4,26*S-1,base_y*S+4),fill=(83,104,55,210),width=5)
  out=np.array(log,np.float32)
 # Light gradients are independent from combat visibility. Live braziers and
 # player torches are still applied separately by the existing renderer.
 light=np.ones((H,W),np.float32)*(.95 if s['id']=='dungeon-auto-1xif3qq' or s.get('scenicGround') else .76)
 for r in s['artRooms']:
  rad=((gx-r['x']-.5)/(r['rx']+.35))**2+((gy-r['y']-.5)/(r['ry']+.35))**2
  light+=.17*np.exp(-rad*2)
 out*=(light+sunlight)[...,None];out+=((fine-.5)*9)[...,None]
 # Eldergleam's ancient canopy sits in an unusually luminous underground
 # grove. The warm shaft of daylight falls only on open terrain, not through
 # rock, and never modifies the existing player visibility calculation.
 if s['id']=='dungeon-auto-18hltvq':
  open_floor=mask(np.isin(rows,['.','g','d','s','Q','R','W']),.18)
  for cx,cy,rx,ry,power in ((38,9,10,6,.58),(26,35,16,10,.37),(13,31,7,5,.25)):
   beam=np.exp(-(((gx-cx)/rx)**2+((gy-cy)/ry)**2)*1.30)*open_floor
   out=blend(out,np.broadcast_to(np.array([190,186,118],np.float32),(H,W,3)),power*beam*(.78+.22*fine))
  # Small light flecks in the moss under the canopy, composited within cell geometry.
  bloom=(np.sin(gx*4.3+gy*5.2)*.5+.5)*(np.cos(gx*6.7-gy*3.1)*.5+.5)
  fleck=smooth((bloom-.83)/.17)*np.exp(-(((gx-38)/10)**2+((gy-10)/6)**2))*open_floor*.22
  out=blend(out,np.broadcast_to(np.array([218,210,151],np.float32),(H,W,3)),fleck)
 # The second trial has clearly painted light pools, the final chamber
 # a separate dark sacred inlay. Both are map art, not damage or triggers.
 if s['id']=='dungeon-auto-n016u':
  for room in s['artRooms']:
   cx,cy=room['x']+.5,room['y']+.5
   if 'light-trial' in room['tags']:
    for dx,dy in ((-6,-3),(1,3),(6,-3)):
     dist=((gx-cx-dx)/2.6)**2+((gy-cy-dy)/2.1)**2
     beam=np.exp(-dist*1.12)
     out=blend(out,np.broadcast_to(np.array([225,215,154],np.float32),(H,W,3)),beam*.76)
   if 'ebonmere' in room['tags']:
    r=np.sqrt(((gx-cx)/3.5)**2+((gy-cy)/3.1)**2)
    inner=1-smooth((r-.78)/.18);ring=smooth((r-.81)/.10)*(1-smooth((r-.99)/.13))
    out=blend(out,np.broadcast_to(np.array([19,26,38],np.float32),(H,W,3)),inner*.90)
    out=blend(out,np.broadcast_to(np.array([137,143,153],np.float32),(H,W,3)),ring*.62)
 # Halldir's ghostly blue cairn glow, painted around the actual stone prop.
 if s['id']=='dungeon-auto-1w6xym9':
  for room in s['artRooms']:
   if 'spectral-cairn' not in room['tags']:continue
   dist=((gx-room['x']-1.6)/2.8)**2+((gy-room['y']-1.6)/2.8)**2
   halo=np.exp(-dist*1.6)*.8
   out=blend(out,np.broadcast_to(np.array([105,196,219]),(H,W,3)),halo*.56)
   out+=np.exp(-dist*8)[...,None]*np.array([46,85,96])
 p=ROOT/s['detailArt'];p.parent.mkdir(parents=True,exist_ok=True);Image.fromarray(np.uint8(np.clip(out,0,255))).save(p,quality=80,method=6);print(p.name,(W,H),p.stat().st_size)
for s in scenes:
 if len(sys.argv)>1 and s['id'] not in sys.argv[1:] and 'all' not in sys.argv[1:] and 'new' not in sys.argv[1:]:continue
 if 'new' in sys.argv[1:] and s['id'] in ('dungeon-auto-1gp7eri','dungeon-auto-14nlua8'):continue
 render(s)
