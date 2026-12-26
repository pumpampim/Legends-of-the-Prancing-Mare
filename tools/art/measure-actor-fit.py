#!/usr/bin/env python3
"""Measure existing character and garment PNG/WebP alpha silhouettes for the
runtime paperdoll rig. This writes numeric geometry only, not edited images."""
from pathlib import Path
import json,re
import numpy as np
from PIL import Image
from scipy.ndimage import label,find_objects,binary_closing
ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'img/scenes/actors/full'; a=ROOT/'actor-full-anchors.js'
original=a.read_text().split('window.MareFullActorFit=')[0].rstrip()
keys=json.loads(re.search(r'window.MareFullActorAnchors=(\{.*\});',original).group(1))
def rgba(p):return np.array(Image.open(p).convert('RGBA'))
def runs(mask):
    x=np.flatnonzero(mask)
    return [q for q in np.split(x,np.where(np.diff(x)>1)[0]+1) if len(q)>1]
def central(mask,c):
    q=runs(mask)
    if not q:return [c-10,c+10]
    v=min(q,key=lambda r:abs((r[0]+r[-1])/2-c))
    return [int(v[0]),int(v[-1])]
def full(mask,c):
    x=np.flatnonzero(mask)
    return [int(x[0]),int(x[-1])] if len(x) else [c-10,c+10]
bodies={}
for key,old in keys.items():
    img=rgba(ART/(key+'.webp'));a0=img[:,:,3]>90;c=old['cx']
    neck=central(a0[94],c);shoulder=full(a0[134],c)
    waist=central(a0[211],c);hem=central(a0[287],c)
    # The robe sleeves fall around the wrists, not inside the body.
    bodies[key]={'neck':neck,'shoulder':shoulder,'waist':waist,'hem':hem,'wrist':[full(a0[248],c)[0],full(a0[248],c)[1]],'neckY':93,'beltY':212,'hemY':296}
assets={}
for p in sorted([*ART.glob('armor-*.webp'),*ART.glob('robe-*.webp')]):
    im=rgba(p);h,w=im.shape[:2];alpha=im[:,:,3]>90;yy,xx=np.where(alpha)
    top,bottom=int(yy.min()),int(yy.max())+1;left,right=int(xx.min()),int(xx.max())+1;H=bottom-top
    robe=p.stem.startswith('robe-')
    # Source waist above skirt. Same actual belt level arranged across the atlas.
    waist=round(top+H*(.39 if robe else .58))
    shoulder=round(top+H*(.20 if robe else .25))
    # Stable shoulder breadth from the upper armor, not a long decorative hem.
    yy2,xx2=np.where(alpha[top:round(top+H*(.47 if robe else .48))])
    upperL,upperR=int(xx2.min()),int(xx2.max())+1
    # Measure dark central collar interior, restricted to the top of the garment.
    # This is a geometric hole in the SVG, not an edited texture. Use the actual
    # opening, which varies considerably across old asymmetric and new sets.
    region=np.zeros((h,w),dtype=bool)
    y1=min(h,round(top+H*.155));x0=round(w*.32);x1=round(w*.69)
    lum=im[:,:,:3].mean(axis=2)
    region[top:y1,x0:x1]=(lum[top:y1,x0:x1]<48)&(im[top:y1,x0:x1,3]>140)
    region=binary_closing(region,iterations=1)
    comp,n=label(region);area=np.bincount(comp.ravel());area[0]=0
    hole=[]
    if n and area.max()>10:
        idx=int(area.argmax());ys,xs=np.where(comp==idx)
        if ys.min()<top+H*.065:
            lo=[];hi=[]
            for y in range(int(ys.min()),int(ys.max())+1,2):
                v=np.flatnonzero(comp[y]==idx)
                if len(v):lo.append([int(v.min()),y]);hi.append([int(v.max())+1,y])
            hole=lo+hi[::-1]
    # Muted material color for the attached undergarment, sampled from the
    # actual chest texture; it never changes the inventory artwork.
    y0=round(top+H*.22);y2=round(top+H*.50);x0p=round(w*.38);x2p=round(w*.62)
    patch=im[y0:y2,x0p:x2p];sel=patch[:,:,3]>150
    rgb=np.median(patch[:,:,:3][sel],axis=0) if sel.any() else np.array([75,72,65])
    palette=[int(np.clip(v*.75,37,96)) for v in rgb]
    assets[p.stem]={'size':[w,h],'bounds':[left,top,right,bottom],'upper':[upperL,upperR],'shoulder':shoulder,'waist':waist,'hole':hole,'palette':palette}
    if robe:
        # The robe sleeves open at the wrist line, not at chest width.
        # Locate their widest cross-section and the skirt's own breadth.
        shY=round(top+H*.17);beltY=round(top+H*.33)
        cuffStart=round(top+H*.37);cuffEnd=round(top+H*.56)
        widths=[(np.ptp(np.flatnonzero(alpha[y])) if alpha[y].any() else 0,y) for y in range(cuffStart,cuffEnd)]
        cuffY=max(widths)[1]
        cuff=full(alpha[cuffY],w/2);shoulderRow=full(alpha[shY],w/2)
        skirtW=max(np.ptp(np.flatnonzero(alpha[y])) if alpha[y].any() else 0 for y in range(round(top+H*.75),bottom))
        assets[p.stem].update({'robeFit':{'shoulderY':shY,'shoulder':shoulderRow,'beltY':beltY,'cuffY':cuffY,'cuff':cuff,'skirtWidth':int(skirtW)}})
helmets={}
for p in sorted((ROOT/'img/items/gear').glob('named-*-helm.webp')):
    if 'closed' in p.stem or p.stem.startswith('named-priest-'):continue
    im=rgba(p);h,w=im.shape[:2];lum=im[:,:,:3].mean(axis=2)
    region=np.zeros((h,w),dtype=bool)
    # Interior shade in the visible face opening. Preserve real nose bars,
    # cheek armor and closed masks. Alpha-transparent holes need no mask.
    y0,y1=round(h*.43),round(h*.85);x0,x1=round(w*.27),round(w*.77)
    region[y0:y1,x0:x1]=(lum[y0:y1,x0:x1]<39)&(im[y0:y1,x0:x1,3]>140)
    comp,n=label(region);area=np.bincount(comp.ravel());area[0]=0
    holes=[]
    for idx in np.argsort(area)[::-1][:4]:
        if area[idx]<25:continue
        ys,xs=np.where(comp==idx)
        if ys.min()>h*.65 or xs.max()<w*.30 or xs.min()>w*.74:continue
        lo=[];hi=[]
        for y in range(int(ys.min()),int(ys.max())+1,2):
            v=np.flatnonzero(comp[y]==idx)
            if len(v):lo.append([round(v.min()/w,4),round(y/h,4)]);hi.append([round((v.max()+1)/w,4),round(y/h,4)])
        if len(lo)>1:holes.append(lo+hi[::-1])
    helmets[p.stem]=holes
a.write_text(original+'\nwindow.MareFullActorFit='+json.dumps({'bodies':bodies,'garments':assets,'helmets':helmets},separators=(',',':'))+';\n')
print(f'Measured {len(bodies)} bodies and {len(assets)} garments')
