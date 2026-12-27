#!/usr/bin/env python3
"""Measure existing character and garment PNG/WebP alpha silhouettes for the
runtime paperdoll rig. This writes numeric geometry only, not edited images."""
from pathlib import Path
import json,re
import numpy as np
from PIL import Image
from scipy.ndimage import label,find_objects,binary_closing,distance_transform_edt,maximum_filter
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
    # Measure each leg independently. Beast tails can join the silhouette on
    # scanlines; using both feet and limiting outboard width avoids treating
    # the tail as a third trouser leg.
    def leg_row(y,i):
        lim=old['feet'][i][0];rr=runs(a0[y]);chosen=min(rr,key=lambda v:(max(v[0]-lim,lim-v[-1],0),abs((v[0]+v[-1])/2-lim))) if rr else [];r=[int(chosen[0]),int(chosen[-1])] if len(chosen) else [lim-12,lim+12];mid=old['cx']
        if r[0]<mid<r[1]:r=[r[0],int(mid)-2] if i==0 else [int(mid)+2,r[1]]
        return r
    def pair_at(y):
        pair=[leg_row(y,i) for i in range(2)]
        for i in range(2):
            o=pair[1-i];m=max(28,o[1]-o[0]+10);r=pair[i]
            if r[1]-r[0]>m:pair[i]=[r[1]-m,r[1]] if i==0 else [r[0],r[0]+m]
        return pair
    legYs=[295,330,375,430];tracks=[[pair_at(y)[i] for y in legYs] for i in range(2)]
    boots=[];arms=[]
    for i,(fx,bottom,fw) in enumerate(old['feet']):
        y0=round(bottom-111);ya=round(bottom-30)
        boots.append({'ys':[y0,ya,bottom+1],'rows':[pair_at(y0)[i],pair_at(ya)[i],[fx-fw/2,fx+fw/2]]})
        hx,hy=old['grips'][i];ys=[hy-43,hy-8,hy+32]
        armRows=[]
        for y in ys:
            r=central(a0[min(524,round(y))],hx)
            if abs((r[0]+r[1])/2-hx)>24 or r[1]-r[0]>48:r=[hx-12,hx+12]
            armRows.append(r)
        arms.append({'ys':ys,'rows':armRows})
    headRow=central(a0[52],old['head'][0]);headTop=int(np.where(a0)[0].min())
    bodies[key]={'neck':neck,'shoulder':shoulder,'waist':waist,'hem':hem,'wrist':[full(a0[248],c)[0],full(a0[248],c)[1]],'neckY':93,'beltY':212,'hemY':296,'legYs':legYs,'legs':tracks,'boots':boots,'arms':arms,'headSpan':headRow,'headTop':headTop}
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
for p in sorted((ROOT/'img/items/gear').glob('*-helm.webp')):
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
# Numeric fitting metadata for the actual worn limb sprites. Preserve their
# original atlas art, but exclude detached components from the adjacent boot.
limbs={}
for p in sorted([*ART.glob('*-boots-left.webp'),*ART.glob('*-boots-right.webp'),*ART.glob('*-gloves-left.webp'),*ART.glob('*-gloves-right.webp')]):
    im=rgba(p);h,w=im.shape[:2];alpha=im[:,:,3]>80;comp,n=label(alpha);sizes=np.bincount(comp.ravel());sizes[0]=0
    main=comp==sizes.argmax();ys,xs=np.where(main);top,bottom=int(ys.min()),int(ys.max())+1;left,right=int(xs.min()),int(xs.max())+1;H=bottom-top
    # Old paired boot sprites sometimes carry disconnected or partially
    # cropped pixels of the other boot at a side; only the main contour is
    # kept. Metadata describes the main bounding box, not a resampled sprite.
    boot='-boots-' in p.stem
    ym=[round(top+H*.10),round(top+H*(.72 if boot else .42)),round(top+H*.90)]
    def around(y):
        y=max(top,min(bottom-1,y));bounds=full(main[y],(left+right)/2);return bounds
    a1,a2,a3=[around(y) for y in ym]
    if boot:a3=full(main[round(top+H*.76):bottom].any(axis=0),(left+right)/2)
    # Interior aperture: a low-luminance connected patch at the upper cuff.
    # Cavities that cannot be measured safely use the original uncut surface.
    hole=[]
    if boot:
        y1=round(top+H*.18);lum=im[:,:,:3].mean(axis=2);row=around(round(top+H*.065));x0=max(left,round(row[0]+(row[1]-row[0])*.13));x1=min(right,round(row[1]-(row[1]-row[0])*.13));region=np.zeros((h,w),bool)
        local=lum[top:y1,x0:x1];inside=main[top:y1,x0:x1];vals=local[inside]
        threshold=float(np.clip(np.percentile(vals,52) if vals.size else 40,30,85))
        region[top:y1,x0:x1]=(local<threshold)&inside;region=binary_closing(region,iterations=1);cc,nn=label(region);area=np.bincount(cc.ravel());area[0]=0
        if nn and area.max()>max(6,w*h*.001):
            yy,xx=np.where(cc==area.argmax());lo=[];hi=[]
            for y in range(int(yy.min()),int(yy.max())+1):
                pts=np.flatnonzero(cc[y]==area.argmax())
                if len(pts):lo.append([int(pts.min()),y]);hi.append([int(pts.max()+1),y])
            if len(lo)>1:hole=lo+hi[::-1]
    outline=[]
    if n>1 and sum(sizes)-sizes.max()>5 or p.stem in ['steel-boots-left','steel-boots-right','leather-boots-left','leather-boots-right']:
        lo=[];hi=[]
        for y in sorted(set(range(top,bottom,3))|{bottom-1}):
            row=np.flatnonzero(main[y])
            if len(row):lo.append([max(0,int(row.min())-1),y]);hi.append([min(w,int(row.max())+2),y])
        if len(lo)>1:outline=lo+hi[::-1]
    limbs[p.stem]={'size':[w,h],'bounds':[left,top,right,bottom],'ys':[top,ym[1],bottom],'rows':[a1,a2,a3],'hole':hole,**({'outline':outline} if outline else {})}
# Artist-generated six independent leg surfaces. Atlas alpha and the body
# silhouette determine the piecewise affine deformation (no baked race swap).
legAtlas={};atlas=ART/'worn-leg-materials.webp'
if atlas.exists():
    im=rgba(atlas);h,w=im.shape[:2]
    for i,name in enumerate(['steel','leather','scale','bronze','ebony','cloth']):
        x0=i%3*w//3;y0=i//3*h//2;cell=im[y0:y0+h//2,x0:x0+w//3,3]>90;yy,xx=np.where(cell);top,bottom=int(yy.min()),int(yy.max())+1;left,right=int(xx.min()),int(xx.max())+1;H=bottom-top
        marks=[top,round(top+H*.26),round(top+H*.58),bottom];measure=[round(top+H*.08),marks[1],marks[2],round(top+H*.93)];rows=[]
        for y in measure:
            lo,hi=full(cell[min(bottom-1,y)],(left+right)/2);rows.append([lo+x0,hi+x0])
        legAtlas[name]={'size':[w,h],'bounds':[left+x0,top+y0,right+x0,bottom+y0],'ys':[y+y0 for y in marks],'rows':rows}
# Match each existing nominal grip to a nearby solid centerline in the actual
# icon. A bowstring is too thin to be selected instead of the handgrip. This
# is purely numeric geometry and keeps the inventory icon unmodified.
weaponGrips={};guesses=[(.80,.20),(.18,.81),(.73,.73),(.49,.52),(.43,.55),(.36,.54),(.50,.49),(.22,.78),(.76,.22),(.43,.57),(.25,.59),(.31,.69),(.74,.73)]
for p in sorted((ROOT/'img/items/gear').glob('*.webp')):
    if not (p.stem.startswith('artifact-') or re.search(r'(?:^|-)(?:sword|axe|mace|warhammer|dagger|greatsword|battleaxe|bow|crossbow|staff|spear|pike)$',p.stem)):continue
    im=rgba(p);h,w=im.shape[:2];alpha=im[:,:,3]>115;dist=distance_transform_edt(alpha);maximum=dist.max()
    if maximum<1:continue
    # Local distance-transform ridges only. A narrow, real handle is still
    # allowed, but an antialiased edge or string is not a good grip.
    ridge=(dist>=min(2.2,max(1.0,maximum*.20)))&(dist==maximum_filter(dist,size=3))
    yy,xx=np.where(ridge)
    if not len(xx):continue
    fitted={}
    for gx,gy in guesses:
        d=np.hypot(xx-gx*w,yy-gy*h);cost=d-np.minimum(dist[yy,xx],5)*.28;j=int(cost.argmin());x,y=int(xx[j]),int(yy[j]);
        if d[j]>max(w,h)*.26:continue
        # Estimate a local shaft axis for two-handed items, only if highly
        # anisotropic; curved bows and broad hammer heads are ignored.
        rad=max(6,round(max(w,h)*.15));Y,X=np.where(alpha[max(0,y-rad):min(h,y+rad+1),max(0,x-rad):min(w,x+rad+1)]);axis=None
        if len(X)>8:
            pts=np.stack([X+max(0,x-rad)-x,Y+max(0,y-rad)-y],axis=1);pts=pts[(pts**2).sum(axis=1)<=rad*rad]
            if len(pts)>8:
                vals,vec=np.linalg.eigh(np.cov(pts.T));
                if vals[-1]>max(1,vals[0])*2.4:axis=round(float(np.degrees(np.arctan2(vec[1,-1],vec[0,-1]))),2)
        fitted[f'{gx:.2f},{gy:.2f}']=[round(x/w,4),round(y/h,4),axis]
    if fitted:weaponGrips[p.stem]=fitted
a.write_text(original+'\nwindow.MareFullActorFit='+json.dumps({'bodies':bodies,'garments':assets,'helmets':helmets,'limbs':limbs,'legAtlas':legAtlas,'weaponGrips':weaponGrips},separators=(',',':'))+';\n')
print(f'Measured {len(bodies)} bodies and {len(assets)} garments')
