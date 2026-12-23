#!/usr/bin/env python3
"""Original hand-directed 2D terrain plates. 5-ft grid stays authoritative.
No Bethesda textures; world-space CC0 materials, softened masonry contours,
room-specific wet rock, dirt and cut stone. Props/doors/lighting are live layers.
"""
import json, subprocess, hashlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from map_materials import patch
ROOT=Path(__file__).resolve().parents[2]; S=32
scenes=json.loads(subprocess.check_output(['node','-e',"global.window=global;require('./grid-core.js');require('./game-scene-data.js');require('./world-map-catalog.js');require('./dungeon-canonical-profiles.js');require('./dungeon-maps-data.js');console.log(JSON.stringify(['dungeon-auto-1gp7eri','dungeon-auto-14nlua8'].map(id=>MareDungeonMaps.get(id))));"],cwd=ROOT))
def smooth(a):
 a=np.clip(a,0,1);return a*a*(3-2*a)
def render(s):
 rows=np.array([list(r) for r in s['rows']]);h,w=rows.shape;W,H=w*S,h*S;Y,X=np.mgrid[0:H,0:W].astype(np.float32);gx=(X+.5)/S;gy=(Y+.5)/S
 rng=np.random.default_rng(int.from_bytes(hashlib.sha256(s['id'].encode()).digest()[:4],'big'))
 dw=s['theme']=='dwemer'; organic=np.zeros((H,W),np.float32)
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
  if room['id'] in ('spider','waterfall','exit','cavern','falmer') and (not dw or room['id']!='exit'):
   radius=np.sqrt(((gx-room['x']-.5)/(room['rx']+1.6))**2+((gy-room['y']-.5)/(room['ry']+1.5))**2)
   organic=np.maximum(organic,1-smooth((radius-.68)/.60))
 # Large paving slabs with irregular stains; raw stone merges into caves.
 floor=tex('paving',(110,104,89) if dw else (91,93,85),1.25,160)
 slab=tex('stone',(125,117,95) if dw else (109,105,90),1.05,190,True)
 floor=blend(floor,slab,smooth((ripple-.35)/.48)*.55)
 dirt=tex('dirt',(84,76,62) if dw else (73,71,57),1.12,192)
 damp=tex('cave',(79,86,75) if dw else (72,83,81),1.3,200)
 floor=blend(floor,damp,organic*(.66+.29*fine));floor=blend(floor,dirt,smooth((ripple-.58)/.32)*.45)
 # Dwemer room inlays and Nord masonry rings are not grid lines; they sit
 # within the continuous floor and distinguish major rooms from corridors.
 ground=Image.fromarray(np.uint8(np.clip(floor,0,255))); d=ImageDraw.Draw(ground,'RGBA')
 for r in s['artRooms']:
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
 # Solid mountain is dark, textured rock, not an infinite tiled hallway.
 solid=tex('cave',(22,29,30) if dw else (21,27,26),.8,235)
 solid+=((broad-.5)*17)[...,None]
 walk=mask(rows!='c',.19);rockedge=smooth((walk-.18)/.55);out=blend(solid,floor,rockedge)
 # Architectural wall band unifies neighbouring cells, rounds stepped edges,
 # then fades into natural rock in broken caverns. Continuous bevel/occlusion.
 wallq=mask(rows=='#',.105);wall=smooth((wallq-.27)/.43)
 masonry=tex('stone',(126,113,88) if dw else (108,109,96),1.35,145)
 rubble=tex('cave',(77,79,64) if dw else (78,87,78),1.35,197)
 masonry=blend(masonry,rubble,organic*.88)
 sh=smooth((wallq-.03)/.32)*(1-wall)*.55;out=out*(1-sh[...,None]);out=blend(out,masonry,wall)
 highlight=smooth((wallq-.43)/.16)*(1-smooth((wallq-.67)/.16))*.53
 out=blend(out,np.broadcast_to(np.array([175,155,111] if dw else [143,145,124],np.float32),(H,W,3)),highlight)
 # Caves glow softly near water and damp surfaces; wooden deck has a true material.
 waterq=mask(rows=='W',.22);wa=smooth((waterq-.24)/.48)
 water=np.array(Image.open(ROOT/'img/scenes/materials/water.webp').convert('RGB').resize((256,256)),np.float32);water=np.tile(water,(H//256+1,W//256+1,1))[:H,:W];water=water-water.mean((0,1))+np.array([35,68,70]);out=blend(out,water,wa)
 rim=smooth((waterq-.13)/.24)*(1-smooth((waterq-.50)/.23))*.6;out=blend(out,np.broadcast_to(np.array([89,131,117]),(H,W,3)),rim)
 deck=smooth((mask(rows=='k',0)-.44)/.16);out=blend(out,tex('wood',(110,80,48),1.15, (176,65)),deck)
 # Light gradients are independent from combat visibility. Live braziers and
 # player torches are still applied separately by the existing renderer.
 light=np.ones((H,W),np.float32)*.76
 for r in s['artRooms']:
  rad=((gx-r['x']-.5)/(r['rx']+.35))**2+((gy-r['y']-.5)/(r['ry']+.35))**2
  light+=.17*np.exp(-rad*2)
 out*=light[...,None];out+=((fine-.5)*9)[...,None]
 p=ROOT/s['detailArt'];p.parent.mkdir(parents=True,exist_ok=True);Image.fromarray(np.uint8(np.clip(out,0,255))).save(p,quality=80,method=6);print(p.name,(W,H),p.stat().st_size)
for s in scenes:render(s)
