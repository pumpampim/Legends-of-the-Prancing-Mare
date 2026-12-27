"""Measure registered, independently painted pose atlas alignment.
This script reads artwork for pixel/alpha geometry only and emits JSON.
Final garment and glove seams must still be inspected in the browser.
"""
import argparse,json,subprocess
from PIL import Image
import numpy as np
from scipy.ndimage import label,find_objects
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('race');p.add_argument('material');p.add_argument('target');p.add_argument('alternate');p.add_argument('--out',required=True);p.add_argument('--frames-json');p.add_argument('--pose-offset',type=int,default=0)
a=p.parse_args()
data=json.load(open(a.frames_json)) if a.frames_json else json.loads(subprocess.check_output(['node','-e',"global.window={};require('./actor-worn-rig.js');console.log(JSON.stringify(window.MareWornActorVisual.frames))"],text=True))
target=Image.open(a.target).convert('RGBA');source=Image.open(a.alternate).convert('RGBA')
tw,th=target.size;sw,sh=source.size
def cell(im,c,r):
    w,h=im.size
    return im.crop((int(c*w/4),r*h//2,int((c+1)*w/4),(r+1)*h//2))
def gray(i):return np.array(i,dtype=np.float32)[:,:,:3]@np.array([.299,.587,.114],dtype=np.float32)
def bounds(i):
    y,x=np.where(np.asarray(i)[:,:,3]>150)
    return (int(x.min()),int(y.min()),int(x.max()),int(y.max()))
def fit(t,s,frame):
    ta=np.array(t);tg=gray(t);bx,by,bx2,by2=bounds(t);sx,sy,sx2,sy2=bounds(s)
    cx=int(frame['head']);hy=int(frame.get('headY',98))
    # Central face patch avoids helmet ornament, horns, ears and weapon.
    x0=max(0,cx-18);y0=max(0,hy-61);x1=min(t.width,cx+20);y1=min(t.height,hy-19)
    shape=tg[y0:y1,x0:x1].shape;mask=ta[y0:y1,x0:x1,3]>170
    patch=tg[y0:y1,x0:x1][mask];patch-=patch.mean();norm=np.linalg.norm(patch)
    if norm<1 or mask.sum()<100: raise ValueError('Insufficient face pixels')
    ratio=(by2-by+1)/(sy2-sy+1)
    best=None
    for scale in np.clip(np.array([.98,.99,1.,1.01,1.02])*ratio,.92,1.08):
        resized=s.resize((round(s.width*scale),round(s.height*scale)),Image.Resampling.BILINEAR);ga=gray(resized);aa=np.asarray(resized)[:,:,3]
        minx=max(0,x0-90);maxx=min(ga.shape[1]-shape[1],x0+90)
        miny=max(0,y0-20);maxy=min(ga.shape[0]-shape[0],y0+20)
        region=ga[miny:maxy+shape[0],minx:maxx+shape[1]]
        windows=np.lib.stride_tricks.sliding_window_view(region,shape)[...,mask]
        means=windows.mean(-1,keepdims=True);centered=windows-means
        corr=(centered@patch)/(np.linalg.norm(centered,axis=-1)*norm+1e-5)
        aw=np.lib.stride_tricks.sliding_window_view(aa[miny:maxy+shape[0],minx:maxx+shape[1]],shape)[...,mask]
        corr-=2*(1-(aw>150).mean(-1))
        ys=np.arange(miny,maxy+1); penalty=np.abs(sy2*scale+(y0-ys)-by2)*.012
        corr-=penalty[:,None]
        y,x=np.unravel_index(corr.argmax(),corr.shape);score=float(corr[y,x]);dx=x0-(x+minx);dy=y0-(y+miny)
        if best is None or score>best[0]:best=(score,round(float(scale),3),int(dx),int(dy))
    return {'registration':list(best[1:]),'score':round(best[0],3),'targetBounds':bounds(t),'sourceBounds':bounds(s)}
register={};audit={}
for r,sex in enumerate(['male','female']):
    k=a.race+'-'+sex;fits=[fit(cell(target,c,r),cell(source,c,r),data[k][c+a.pose_offset]) for c in range(4)]
    register[k]=[f['registration'] for f in fits];audit[k]=fits
assert np.mean(np.asarray(source)[:,:,3]<16)>.4,'nontransparent source'
# A few image models shift a pose across the nominal column/row edge.
# Measure the eight connected opaque figures so the renderer can clip only
# that pose, including weapon tips/tails, rather than a neighboring body.
def source_rects(im):
    alpha=np.asarray(im)[:,:,3];labels,n=label(alpha>110,np.ones((3,3)));areas=np.bincount(labels.ravel());objects=find_objects(labels)
    ids=np.argsort(areas[1:])[-8:]+1;groups=[[],[]]
    for i in ids:
        y,x=objects[i-1];groups[int((y.start+y.stop)/2>=im.height/2)].append((x.start,y.start,x.stop,y.stop))
    if any(len(g)!=4 for g in groups):return {}
    result={}
    for sex,group in zip(['male','female'],groups):
        result[a.race+'-'+sex]=[{'x':max(0,x-3),'y':max(0,y-3),'width':min(im.width,x2+3)-max(0,x-3),'height':min(im.height,y2+3)-max(0,y-3)} for x,y,x2,y2 in sorted(group)]
    return result
out={'material':a.material,'armor':{'href':'img/scenes/actors/worn/'+Path(a.alternate).name,'width':sw,'height':sh},'targetAtlas':{'href':'img/scenes/actors/worn/'+Path(a.target).name,'width':tw,'height':th},'register':register,'audit':audit,'cropRects':source_rects(source)}
Path(a.out).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(register), 'scores', {k:[x['score'] for x in v] for k,v in audit.items()})
