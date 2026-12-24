"""CC0 source material sampling for deterministic top-down map rendering.

Asset surfaces remain flat; world-space repetition avoids restarting the
texture in each 5-foot cell. The theme sets the colour rather than the
source camera's lighting. All sources are vendored for offline builds.
"""
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image

SOURCE=Path(__file__).with_name('material-sources')

# Width in authoring pixels (48px = 5 feet); small stones and planks are
# distinguishable even when the scene is scaled down for a phone.
PERIOD={'stair-stone':180,'stair-wood':(216,104),'weathered-road':190,'wood':(216,104),'paving':144,'stone':126,'cave':184,'snow':192,
        'dirt':192,'slate':128,'redroof':138,'forest':208,
        'autumn':208,'basalt':157,'withered':208,'thatch':144}

def _smooth(t):return t*t*(3-2*t)
def _match_edges(a,axis,overlap):
    b=np.swapaxes(a,axis,0).copy();l=b[:overlap].copy();r=b[-overlap:][::-1].copy();avg=(l+r)*.5
    k=(1-_smooth(np.linspace(0,1,overlap,dtype=np.float32))).reshape((overlap,)+(1,)*(b.ndim-1))
    b[:overlap]=l*(1-k)+avg*k;b[-overlap:]=(r*(1-k)+avg*k)[::-1];return np.swapaxes(b,axis,0)
@lru_cache(maxsize=256)
def tile(name,color,size=None,turn=0,strength=1.0):
    base=Image.open(SOURCE/(name+'.webp')).convert('RGB');dims=size or PERIOD[name]
    if isinstance(dims,int):dims=(dims,dims)
    if turn:base=base.transpose(Image.Transpose.ROTATE_90);dims=dims[::-1]
    px=np.asarray(base.resize(dims,Image.Resampling.LANCZOS),dtype=np.float32)
    px=_match_edges(_match_edges(px,1,max(4,dims[0]//10)),0,max(4,dims[1]//10))
    return Image.fromarray(np.uint8(np.clip(np.array(color,dtype=np.float32)+(px-px.mean(axis=(0,1)))*strength,0,255)))
def patch(name,x,y,w,h,color,turn=False,strength=1.0,size=None):
    t=tile(name,tuple(color),size,int(turn),strength);tw,th=t.size;o=Image.new('RGB',(w,h))
    for yy in range(-(y%th),h,th):
        for xx in range(-(x%tw),w,tw):o.paste(t,(xx,yy))
    return o

def paint(img,name,x,y,w,h,color,turn=False,strength=1.0,size=None):
    x,y,w,h=map(int,(x,y,w,h))
    if w<=0 or h<=0:return
    img.paste(patch(name,x,y,w,h,color,turn,strength,size),(x,y))


def blend_terrain_edges(img,rows,cell,recipes):
    terrain=np.array([list(r) for r in rows]);h,w=terrain.shape
    yy,xx=np.mgrid[0:cell,0:cell].astype(np.float32)
    for y in range(h):
        for x in range(w):
            own=terrain[y,x]
            if own not in recipes:continue
            u=x*cell+xx;v=y*cell+yy
            sx=(xx+.5)/cell-.5+.16*np.sin(u*.037+v*.025)+.055*np.sin(v*.143-u*.076)
            sy=(yy+.5)/cell-.5+.16*np.sin(v*.033-u*.021)+.055*np.sin(u*.131+v*.082)
            weights={}
            for oy in (-1,0,1):
                for ox in (-1,0,1):
                    ny,nx=y+oy,x+ox
                    if not(0<=ny<h and 0<=nx<w):continue
                    ch=terrain[ny,nx]
                    if ch not in recipes:continue
                    a=_smooth(np.clip(1-np.abs(sx-ox),0,1))*_smooth(np.clip(1-np.abs(sy-oy),0,1))
                    weights[ch]=weights.get(ch,0)+a
            total=np.maximum(.00001,sum(weights.values()));X,Y=x*cell,y*cell
            base=np.asarray(img.crop((X,Y,X+cell,Y+cell)),dtype=np.float32)
            mixed=base*(weights[own]/total)[:,:,None]
            for ch,wt in weights.items():
                if ch==own or not np.any(wt>.005):continue
                name,color,strength=recipes[ch];mixed+=np.asarray(patch(name,X,Y,cell,cell,color,strength=strength),dtype=np.float32)*(wt/total)[:,:,None]
            if own in ('g','n','d'):
                accent='d' if own!='d' and 'd' in recipes else 'g'
                if accent!=own and accent in recipes:
                    n=.49*np.sin(u*.019+v*.031)+.31*np.sin(u*.047-v*.062)+.20*np.cos((u+v)*.133)
                    alpha=(.44*_smooth(np.clip((n-.16)/.65,0,1)))[:,:,None];name,color,strength=recipes[accent]
                    extra=np.asarray(patch(name,X,Y,cell,cell,color,strength=strength),dtype=np.float32);mixed=mixed*(1-alpha)+extra*alpha
            img.paste(Image.fromarray(np.uint8(np.clip(mixed,0,255))),(X,Y))
@lru_cache(maxsize=24)
def _water_tile(color):
    root=Path(__file__).resolve().parents[2]/'img/scenes/materials/water.webp'
    a=np.asarray(Image.open(root).convert('RGB').resize((144,144)),dtype=np.float32)
    return Image.fromarray(np.uint8(np.clip(a-a.mean(axis=(0,1))+np.array(color),0,255)))
def _water_patch(x,y,w,h,color):
    t=_water_tile(tuple(color));tw,th=t.size;o=Image.new('RGB',(w,h))
    for yy in range(-(y%th),h,th):
        for xx in range(-(x%tw),w,tw):o.paste(t,(xx,yy))
    return o
def soften_natural_borders(img,rows,cell,recipes,water_color):
    terrain=np.array([list(r) for r in rows]);h,w=terrain.shape;yy,xx=np.mgrid[0:cell,0:cell].astype(np.float32)
    for y in range(h):
        for x in range(w):
            own=terrain[y,x]
            if own not in recipes and own not in ('W','c'):continue
            local=[(ox,oy,terrain[y+oy,x+ox]) for oy in (-1,0,1) for ox in (-1,0,1) if 0<=x+ox<w and 0<=y+oy<h]
            for kind in ('W','c'):
                if own not in recipes and own!=kind:continue
                if not any(ch==kind for _,_,ch in local) or not any(ch in recipes for _,_,ch in local):continue
                u=x*cell+xx;v=y*cell+yy;sx=(xx+.5)/cell-.5+.13*np.sin(u*.035+v*.061)+.045*np.sin(u*.147-v*.08);sy=(yy+.5)/cell-.5+.13*np.sin(v*.04-u*.055)+.05*np.sin(v*.137+u*.077)
                q=np.zeros((cell,cell),np.float32);land={};total=np.zeros_like(q)
                for ox,oy,ch in local:
                    if ch!=kind and ch not in recipes:continue
                    a=np.clip(1-np.abs(sx-ox),0,1)*np.clip(1-np.abs(sy-oy),0,1);total+=a
                    if ch==kind:q+=a
                    else:land[ch]=land.get(ch,0)+a
                q=q/np.maximum(total,.0001);alpha=_smooth(np.clip((q-.26)/.44,0,1))[:,:,None];X,Y=x*cell,y*cell;base=np.asarray(img.crop((X,Y,X+cell,Y+cell)),dtype=np.float32)
                if own==kind:
                    lsum=np.maximum(sum(land.values()),.0001);dry=np.zeros_like(base)
                    for ch,a in land.items():
                        name,color,strength=recipes[ch];dry+=np.asarray(patch(name,X,Y,cell,cell,color,strength=strength),dtype=np.float32)*(a/lsum)[:,:,None]
                    dry=np.where((lsum>.001)[:,:,None],dry,base)
                else:dry=base
                wet=np.asarray(_water_patch(X,Y,cell,cell,water_color),dtype=np.float32) if kind=='W' else base if own==kind else np.asarray(patch('cave',X,Y,cell,cell,(100,104,96),strength=1.2),dtype=np.float32)
                out=dry*(1-alpha)+wet*alpha;rim=(.18*_smooth(np.clip((q-.37)/.18,0,1))*(1-_smooth(np.clip((q-.75)/.22,0,1))))[:,:,None]
                color=np.array((130,144,131) if kind=='W' else (117,115,103),np.float32);out=out*(1-rim)+color*rim
                img.paste(Image.fromarray(np.uint8(np.clip(out,0,255))),(X,Y))
