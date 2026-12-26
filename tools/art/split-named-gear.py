#!/usr/bin/env python3
"""Extract separately isolated original atlas sprites for inventory and both actor renderers.
No generative image modification: alpha-only cropping, fitting, mirroring a symmetric worn piece.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image,ImageOps
from scipy.ndimage import label,find_objects,binary_dilation
ROOT=Path(__file__).resolve().parents[2]
ARMOR='brurid dawn-deserter vigilant-deserter guardian mistwatch butcher linwe yngol silver-hand ravager penitus jaree-ra ancient-vampire inquisitor wild-hunt mourner poison-guard frost marauder blackguard deathbrand azidal morag-tong moon'.split()
HELM=ARMOR[:10]+['ravager-closed']+ARMOR[10:]
SPECS={
 'blades':(4,'b23 b24 b25 b26 b27 d23 d24 d25 d26 d27 d28 f23 f24 f25 f26 f27'.split()),
 'maces':(4,'c23 c24 c25 c26 c27 c28 g23 g24 g25 g26 g27 g28 g29 f28 e24 e26'.split()),
 'polearms':(4,'h23 a24 h24 a25 h25 a26 a27 h27 h28 a29 a30 a31 a32 a33 shield-steadfast shield-bloodlust'.split()),
 'helm':(5,HELM),
 'chest':(5,ARMOR+['robe-hermit']),
 'gloves':(5,ARMOR+['skip']),
 'boots':(5,ARMOR+['skip']),
 'relic-jewelry':(4,'zenithar-amulet stendarr-amulet julianos-amulet mara-amulet dibella-amulet kynareth-amulet arkay-amulet talos-amulet akatosh-amulet azidal-arcana-ring azidal-necro-ring khajiit-ring epidemic-ring cleansing-light-ring namira-ring seer-circlet'.split()),
 'relic-worn':((3,4),'priest-azidal priest-zahkriisos priest-dukaan nocturnal-cowl savior-hide outcast-shackles robe-repose wabbajack quandri-mirror throne-dagger fire-spectrum endless-hops'.split()),
 'shields':(3,'bastion aetherial equilibrium raider dawn-deserter pride ysgramor inquisitor basic'.split()),
}
def fit(im,size,pad=3):
    out=Image.new('RGBA',size);im=im.copy();im.thumbnail((size[0]-pad*2,size[1]-pad*2),Image.Resampling.LANCZOS)
    out.alpha_composite(im,((size[0]-im.width)//2,(size[1]-im.height)//2));return out
def save(im,path,quality=86):
    im.save(ROOT/path,quality=quality,method=4)
def cut_atlas(file,dim):
    rows,cols=dim if isinstance(dim,tuple) else (dim,dim)
    im=Image.open(file).convert('RGBA');pixels=np.array(im);components,n=label(pixels[:,:,3]>45)
    areas=np.bincount(components.ravel());objs=find_objects(components);selected=np.argsort(areas[1:])[-rows*cols:]+1;cells={}
    for idx in selected:
        y,x=objs[idx-1];r=int((y.start+y.stop)/2/(im.height/rows));c=int((x.start+x.stop)/2/(im.width/cols))
        assert (r,c) not in cells,(file,r,c);cells[r,c]=(idx,x,y)
    assert set(cells)=={(r,c) for r in range(rows) for c in range(cols)},file
    for (r,c),(idx,x,y) in sorted(cells.items()):
        x0,x1=max(0,x.start-3),min(im.width,x.stop+3);y0,y1=max(0,y.start-3),min(im.height,y.stop+3)
        p=pixels[y0:y1,x0:x1].copy();own=components[y0:y1,x0:x1]==idx
        p[:,:,3]=np.where(binary_dilation(own,iterations=2),p[:,:,3],0)
        yield Image.fromarray(p,'RGBA')
def worn_pair(piece,key):
    # Left/right orientation is aligned with the existing full-figure rig.
    pair=Image.new('RGBA',(160,160))
    for i,side in enumerate(('left','right')):
        part=piece if i==0 else ImageOps.mirror(piece)
        save(fit(part,(70,132),2),'img/scenes/actors/full/'+key+'-'+side+'.webp',87)
        save(fit(part,(70,124),2),'img/items/gear/'+key+'-'+side+'.webp',87)
        pair.alpha_composite(fit(part,(78,150),2),(i*80+1,5))
    save(pair,'img/items/gear/'+key+'.webp',88)
def split(kind,file):
    dim,keys=SPECS[kind];rows,cols=dim if isinstance(dim,tuple) else (dim,dim);assert len(keys)==rows*cols,(kind,len(keys))
    for key,piece in zip(keys,cut_atlas(file,dim)):
        if key=='skip':continue
        if kind=='relic-jewelry':
            save(fit(piece,(160,160),3),'img/items/gear/jewel-'+key+'.webp',89)
        elif kind=='relic-worn':
            if key=='savior-hide':
                save(fit(piece,(240,260),3),'img/scenes/actors/full/armor-named-savior-hide.webp',90)
                save(fit(piece,(160,160),3),'img/items/gear/named-savior-hide-chest.webp',89)
            elif key=='outcast-shackles': worn_pair(piece,'named-outcast-shackles-gloves')
            elif key=='robe-repose':
                save(fit(piece,(176,306),3),'img/scenes/actors/full/robe-repose.webp',90)
                save(fit(piece,(160,160),3),'img/items/gear/robe-repose.webp',89)
            elif key.startswith('priest-') or key=='nocturnal-cowl':
                save(fit(piece,(160,160),3),'img/items/gear/named-'+key+'-helm.webp',89)
            else: save(fit(piece,(192,192),4),'img/items/gear/artifact-relic-'+key+'.webp',89)
        elif kind in ('blades','maces','polearms'):
            name='artifact-table-'+key if not key.startswith('shield-') else 'named-'+key.removeprefix('shield-')+'-shield'
            if key in ['a29','a30','a31','a32','a33']:
                worn_pair(piece,name)
            else:save(fit(piece,(192,192),4),'img/items/gear/'+name+'.webp',89)
        elif kind in ('gloves','boots'):
            worn_pair(piece,'named-'+key+'-'+kind)
        elif kind=='chest':
            if key.startswith('robe-'):
                save(fit(piece,(176,306),3),'img/scenes/actors/full/'+key+'.webp',90)
                save(fit(piece,(160,160),4),'img/items/gear/'+key+'.webp',89)
            else:
                save(fit(piece,(240,260),3),'img/scenes/actors/full/armor-named-'+key+'.webp',90)
                save(fit(piece,(160,160),4),'img/items/gear/named-'+key+'-chest.webp',89)
        elif kind=='helm':
            save(fit(piece,(160,160),4),'img/items/gear/named-'+key+'-helm.webp',89)
        elif kind=='shields':
            name='named-'+key+'-shield'
            save(fit(piece,(192,192),4),'img/items/gear/'+name+'.webp',89)
        print(kind,key,flush=True)
if __name__=='__main__':split(*sys.argv[1:3])
