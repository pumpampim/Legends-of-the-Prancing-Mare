#!/usr/bin/env python3
"""Pack original transparent generated atlas sprites into game WebP assets.
No generative transformation; crop separate alpha components and preserve edge alpha.
Usage: python tools/art/split-equipment-atlas.py <gloves|boots|helm|chest> <atlas.png>
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps
import numpy as np
from scipy.ndimage import label, find_objects, binary_dilation
kind, source=sys.argv[1:3]
root=Path(__file__).resolve().parents[2]
im=Image.open(source).convert('RGBA'); pixels=np.array(im); alpha=pixels[:,:,3]
components,n=label(alpha>45); areas=np.bincount(components.ravel()); objs=find_objects(components)
if kind in ('gloves','boots'):
    rows=cols=4; keys=['iron','hide','fur','cloth','nordic','lamellar','bonemold','chitin','imperial','stormcloak','ancient-nord','falmer','forsworn','nightingale','dragonscale','neutral'];pairs=2
elif kind=='helm':
    rows,cols,pairs=3,4,1;keys=['ancient-nord','imperial','nordic','nightingale','lamellar','bonemold','chitin','dragonscale','falmer','forsworn','stormcloak','fur']
elif kind=='weapons':
    rows=cols=4;pairs=1;keys=['dragonbane','chillrend','windshear','mehrunes','nightingale-blade','umbra','bloodskal','miraak','wuuthrad','volendrung','nightingale-bow','auriel','froki','zephyr','gauldur-drain','gauldur-frost']
elif kind=='chest':
    rows,cols,pairs=2,4,1;keys=['azidal','morag-tong','moon','mistwatch','butcher','ancient-vampire','inquisitor','brurid']
else: raise SystemExit('Unknown kind')
selected=np.argsort(areas[1:])[-len(keys)*pairs:][::-1]+1
units={}
for index in selected:
    y,x=objs[index-1];r=int((y.start+y.stop)/2/(im.height/rows));c=int((x.start+x.stop)/2/(im.width/cols));units.setdefault((r,c),[]).append((index,x.start,y.start,x.stop,y.stop))
assert set(units)=={(r,c) for r in range(rows) for c in range(cols)} and all(len(v)==pairs for v in units.values()),'The generated atlas is not cleanly isolated; reject it instead of guessing.'
def cut(entry):
    idx,x0,y0,x1,y1=entry;x0=max(0,x0-3);y0=max(0,y0-3);x1=min(im.width,x1+3);y1=min(im.height,y1+3)
    arr=pixels[y0:y1,x0:x1].copy();own=components[y0:y1,x0:x1]==idx;keep=binary_dilation(own,iterations=2)
    arr[:,:,3]=np.where(keep,arr[:,:,3],0);return Image.fromarray(arr,'RGBA')
def fit(piece,size,padding=2):
    out=Image.new('RGBA',size);piece=piece.copy();piece.thumbnail((size[0]-padding*2,size[1]-padding*2),Image.Resampling.LANCZOS);out.alpha_composite(piece,((size[0]-piece.width)//2,(size[1]-piece.height)//2));return out
for (r,c),entries in sorted(units.items()):
    key=keys[r*cols+c]; parts=[cut(e) for e in sorted(entries,key=lambda e:e[1])]
    if key=='neutral': continue
    if kind in ('gloves','boots'):
        if kind=='boots':parts[1]=ImageOps.mirror(parts[1]) # match existing right-foot pose
        # native pair icon and separate worn assets, both views use same artwork
        pair=Image.new('RGBA',(192,192))
        for i,side in enumerate(('left','right')):
            part=parts[i];full=fit(part,(70,132));full.save(root/f'img/scenes/actors/full/{key}-{kind}-{side}.webp',quality=90,method=4)
            small=fit(part,(70,124));small.save(root/f'img/items/gear/{key}-{kind}-{side}.webp',quality=90,method=4)
            tile=fit(part,(93,180),3);pair.alpha_composite(tile,(i*95+1,6))
        pair.save(root/f'img/items/gear/{key}-{kind}.webp',quality=91,method=4)
    elif kind=='helm': fit(parts[0],(192,192),5).save(root/f'img/items/gear/{key}-helm.webp',quality=92,method=4)
    elif kind=='weapons': fit(parts[0],(192,192),4).save(root/f'img/items/gear/artifact-{key}.webp',quality=92,method=4)
    else:
        # full overlay keeps native silhouette ratio and uses same source in the inventory.
        full=fit(parts[0],(280,300),3);full.save(root/f'img/scenes/actors/full/armor-{key}.webp',quality=92,method=4)
        fit(parts[0],(192,192),4).save(root/f'img/items/gear/{key}-chest.webp',quality=92,method=4)
    print(kind,key)
