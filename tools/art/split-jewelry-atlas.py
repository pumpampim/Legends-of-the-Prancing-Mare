#!/usr/bin/env python3
"""Crop isolated alpha components from two approved original 4x4 jewelry atlases."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label,find_objects,binary_dilation
ROOT=Path(__file__).resolve().parents[2]
KEYS=[
 'brurid-ring black-blood-ring muiri-ring instinct-ring desert-rage-ring moon-ring lion-ring hunt-ring fugitive-ring sild-ring kadak-ring hunter-ring silver-blood-ring call-of-battle-ring agility-ring cunning-ring',
 'forgotten-runes-ring grave-cold-ring concentration-amulet rattlesnake-amulet necromancer-amulet electricity-amulet kyne-amulet mzark-puzzle-amulet gauldur-amulet knowledge-amulet rogue-amulet eye-of-war-amulet resonance-core-amulet curalmil-amulet basic-ring basic-amulet']
def split(path,keys):
    im=Image.open(path).convert('RGBA');pixels=np.array(im);components,n=label(pixels[:,:,3]>45)
    areas=np.bincount(components.ravel());objs=find_objects(components)
    selected=np.argsort(areas[1:])[-16:]+1;cells={}
    for idx in selected:
        y,x=objs[idx-1];r=int((y.start+y.stop)/2/(im.height/4));c=int((x.start+x.stop)/2/(im.width/4))
        assert (r,c) not in cells,(r,c)
        cells[r,c]=(idx,x,y)
    assert set(cells)=={(r,c) for r in range(4) for c in range(4)}
    for (r,c),(idx,x,y) in sorted(cells.items()):
        key=keys[r*4+c];x0,x1=max(0,x.start-3),min(im.width,x.stop+3);y0,y1=max(0,y.start-3),min(im.height,y.stop+3)
        p=pixels[y0:y1,x0:x1].copy();own=components[y0:y1,x0:x1]==idx
        p[:,:,3]=np.where(binary_dilation(own,iterations=2),p[:,:,3],0)
        tile=Image.fromarray(p,'RGBA');tile.thumbnail((148,148),Image.Resampling.LANCZOS)
        out=Image.new('RGBA',(160,160));out.alpha_composite(tile,((160-tile.width)//2,(160-tile.height)//2))
        dest=ROOT/'img/items/gear'/('jewel-'+key+'.webp') if not key.startswith('basic-') else ROOT/'img/items'/(key.removeprefix('basic-')+'.webp')
        out.save(dest,quality=89,method=6)
        print(dest.relative_to(ROOT))
for i,path in enumerate(sys.argv[1:]):split(path,KEYS[i].split())
