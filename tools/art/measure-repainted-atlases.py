"""Measure geometry of a pose-preserving repaint of an existing atlas.

Measure whole visible figure bounds and lower-leg/foot anchors. Unlike a face
texture correlation, this remains meaningful when a veil conceals the face.
No pixels are painted here. Original art and resulting mixed renders require
visual review; this tool only records registration and exact per-pose crops.
"""
import json, argparse, subprocess, hashlib
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import label, find_objects
p=argparse.ArgumentParser()
p.add_argument('race');p.add_argument('material');p.add_argument('target');p.add_argument('alternate');p.add_argument('--out',required=True)
a=p.parse_args()
frames=json.loads(subprocess.check_output(['node','-e',"global.window={};require('./actor-worn-rig.js');console.log(JSON.stringify(window.MareWornActorVisual.frames))"],text=True))
def parts(path):
 im=Image.open(path).convert('RGBA');alpha=np.array(im)[:,:,3];lab,n=label(alpha>110,np.ones((3,3)));areas=np.bincount(lab.ravel());objects=find_objects(lab);groups=[[],[]]
 for i in np.argsort(areas[1:])[-8:]+1:
  y,x=objects[i-1];idx=int((y.start+y.stop)/2>=im.height/2)
  groups[idx].append((x.start,y.start,x.stop,y.stop,lab==i))
 if any(len(g)!=4 for g in groups):raise ValueError(f'not eight complete separate figures: {path}')
 return im, [sorted(g,key=lambda b:b[0]) for g in groups]
target,tparts=parts(a.target);source,sparts=parts(a.alternate)
sw,sh=source.size;tw,th=target.size
reg={};rects={};audit={};headCutlines={}
def centroid(part,y):
 x0,y0,x1,y1,m=part
 if not y0<=y<y1:return None
 xs=np.where(m[y])[0]
 return float(np.mean(xs)) if len(xs)>2 else None
for r,sex in enumerate(['male','female']):
 k=a.race+'-'+sex
 aa,bb=tparts[r],sparts[r];t0,s0=aa[0],bb[0]
 scale=float(np.clip((t0[3]-t0[1])/(s0[3]-s0[1]),.94,1.05))
 reg[k]=[];rects[k]=[];audit[k]=[];headCutlines[k]={}
 for c,(t,s) in enumerate(zip(aa,bb)):
  tx0=c*tw//4;sx0=c*sw//4;ty0=r*th//2;sy0=r*sh//2
  dy=(t[3]-ty0)-(s[3]-sy0)*scale
  deltas=[]
  for y in range(int(t[3]-(t[3]-t[1])*.26),t[3]-10,3):
   sy=round((y-ty0-dy)/scale+sy0);tx=centroid(t,y);sx=centroid(s,sy)
   if tx is not None and sx is not None:deltas.append((tx-tx0)-(sx-sx0)*scale)
  dx=float(np.median(deltas)) if deltas else (t[0]+t[2])/2-tx0-((s[0]+s[2])/2-sx0)*scale
  transform=[round(scale,4),round(dx,2),round(dy,2)];reg[k].append(transform)
  x,y,x1,y1=s[:4];pad=3
  rects[k].append(dict(x=max(0,x-pad),y=max(0,y-pad),width=min(sw,x1+pad)-max(0,x-pad),height=min(sh,y1+pad)-max(0,y-pad)))
  audit[k].append(dict(targetBounds=list(t[:4]),sourceBounds=list(s[:4]),footSamples=len(deltas),verticalScale=scale))
  f=frames[k][c];cx=f['head'];hy=f.get('headY',98);hw=f.get('headW',52)
  # A veil/hood ends near the collar; the broader cap tapers into the
  # recorded neckline while shoulders stay with the torso. This cutline
  # also keeps ears/horns in the helmet surface for beast anatomy.
  nw=hw+7;wide=hw+13;neck=hy+4
  if a.race=='argonian':wide+=7;nw+=3
  if a.race=='khajiit':wide+=4
  headCutlines[k][str(c)]=f"M {cx-wide} -8 H {cx+wide} V 52 L {cx+nw} {neck-19} Q {cx+32} {neck-12} {cx+22} {neck-2} Q {cx+4} {neck+4} {cx-19} {neck} Q {cx-34} {neck-10} {cx-nw} {neck-18} L {cx-wide} 52 Z"
out={'race':a.race,'material':a.material,'armorType':'Лёгкая','armor':{'href':'img/scenes/actors/worn/'+Path(a.alternate).name,'width':sw,'height':sh},'targetAtlas':{'href':'img/scenes/actors/worn/'+Path(a.target).name,'width':tw,'height':th},'register':reg,'cropRects':rects,'headCutlines':headCutlines,'audit':audit,'webpSha256':hashlib.sha256(Path(a.alternate).read_bytes()).hexdigest()}
Path(a.out).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(a.race,json.dumps(reg))
