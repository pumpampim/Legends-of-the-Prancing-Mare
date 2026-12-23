"""Build the small runtime texture palette from vendored CC0 sources.

Unlike exact Skyrim assets these are original colour-graded materials. The
water tile is authored procedurally; Dwemer fittings are authored overlays.
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image,ImageDraw
from map_materials import tile
ROOT=Path(__file__).resolve().parents[2]/'img/scenes/materials'
ROOT.mkdir(parents=True,exist_ok=True)
S=192
pal={
 'stone':('paving',(117,120,115)),
 'crypt':('stone',(93,102,107)),
 'cave':('cave',(92,94,83)),
 'mine':('cave',(118,106,88)),
 'dwemer':('stone',(142,130,94)),
 'ice':('snow',(161,186,202)),
 'ash':('basalt',(94,91,89)),
 'grass':('withered',(98,111,75)),
 'wood':('wood',(102,87,68)),
 'dirt':('dirt',(116,107,82)),
 'wall':('stone',(107,113,113)),
 'rock':('cave',(96,100,92)),
 'snow':('snow',(185,199,209)),
 'tree':('forest',(58,86,59)),
}
for name,(source,color) in pal.items():
    im=tile(source,color,size=S,strength=1.3).copy()
    if name=='dwemer':
        d=ImageDraw.Draw(im)
        for x,y in [(48,48),(144,144)]:
            d.ellipse((x-19,y-19,x+19,y+19),outline=(174,150,99),width=3)
            d.ellipse((x-9,y-9,x+9,y+9),outline=(86,76,57),width=3)
    im.save(ROOT/(name+'.webp'),'WEBP',quality=83,method=5)
# Continuous waves with periodic coordinates; authored water, not a scan.
y,x=np.mgrid[0:S,0:S]*2*math.pi/S
n=5*np.sin(7*y+2*np.sin(2*x))+3*np.sin(3*x+4*y)+2*np.sin(11*y-3*x)
im=Image.fromarray(np.uint8(np.clip(np.array([49,78,88])[None,None,:]+n[:,:,None],0,255)))
im.save(ROOT/'water.webp','WEBP',quality=80,method=5)

# Coherent, six-cell repeat with multiple material layers.
mixed={'stone':(('paving',(117,120,115)),('dirt',(113,108,93)),('cave',(103,108,98))),
 'crypt':(('paving',(96,104,108)),('dirt',(96,91,82)),('cave',(91,101,96))),
 'cave':(('cave',(92,94,83)),('forest',(82,97,70)),('dirt',(102,99,81))),
 'mine':(('cave',(118,106,88)),('dirt',(123,107,82)),('stone',(108,108,94))),
 'dwemer':(('stone',(142,130,94)),('paving',(127,118,92)),('cave',(111,122,105))),
 'ice':(('snow',(161,186,202)),('cave',(103,135,150)),('snow',(194,206,212))),
 'ash':(('basalt',(94,91,89)),('dirt',(116,101,86)),('cave',(86,82,80))),
 'grass':(('withered',(98,111,75)),('dirt',(119,108,83)),('forest',(83,100,66))),
 'dirt':(('dirt',(122,111,86)),('withered',(102,113,80)),('cave',(111,108,95))),
 'rock':(('cave',(96,100,92)),('basalt',(78,86,86)),('forest',(85,92,76)))}
T=384;y,x=np.mgrid[0:T,0:T]*2*np.pi/T
def smooth(v):v=np.clip(v,0,1);return v*v*(3-2*v)
def noise(p):return .43*np.sin(2*x+3*y+p)+.28*np.cos(4*x-2*y-p)+.20*np.sin(7*x+y+p*.5)+.09*np.cos(8*y-5*x)
from map_materials import _match_edges
for name,materials in mixed.items():
    samples=[]
    for i,(source,color) in enumerate(materials):
        sz=(128,96,192)[i];a=np.asarray(tile(source,color,size=sz,strength=1.22),dtype=np.float32);samples.append(np.tile(a,(T//sz,T//sz,1)))
    w1=(.77*smooth((noise(.8)-.05)/.55))[:,:,None];w2=(.57*smooth((noise(2.9)-.13)/.60))[:,:,None]
    out=(samples[0]*(1-w1)+samples[1]*w1)*(1-w2)+samples[2]*w2
    out=_match_edges(_match_edges(out,1,6),0,6)
    Image.fromarray(np.uint8(np.clip(out,0,255))).save(ROOT/('mixed-'+name+'.webp'),'WEBP',quality=84,method=5)
