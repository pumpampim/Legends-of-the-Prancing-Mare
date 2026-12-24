"""Artwork only: continuous masonry and shared floor under transparent props."""
import numpy as np
from PIL import Image, ImageFilter, ImageChops, ImageDraw
from scipy import ndimage
from map_materials import patch

def floor_rows(rows):
    a=np.array([list(r) for r in rows])
    # Furniture, trees, stalls and fortifications are not floor materials.
    # Extend actual surrounding terrain beneath the silhouette instead.
    valid=np.isin(a,list('.gdnkWco'))
    if not valid.any():return rows
    near=ndimage.distance_transform_edt(~valid,return_distances=False,return_indices=True)
    b=a.copy()
    mask=np.isin(a,list('#HQFRmYpTvs'))
    b[mask]=a[tuple(near[:,mask])]
    return [''.join(r) for r in b]

def masonry(im,rows,S,color,material='stone'):
    a=np.array([list(r) for r in rows]);h,w=a.shape
    if not np.any(a=='#'):return
    W,H=w*S,h*S
    mask=Image.new('L',(W,H));d=ImageDraw.Draw(mask)
    # Construct masonry along continuous centerlines, not as union of
    # square tiles. Rounded joins and diagonal runs follow the city contour.
    r=S*.44
    for y in range(h):
        for x in range(w):
            if a[y,x]!='#':continue
            cx,cy=(x+.5)*S,(y+.5)*S
            d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=255)
            for dx,dy in ((1,0),(0,1),(-1,1),(1,1)):
                nx,ny=x+dx,y+dy
                if not(0<=nx<w and 0<=ny<h and a[ny,nx]=='#'):continue
                if dx and dy and (a[y,nx]=='#' or a[ny,x]=='#'):continue
                d.line([(cx,cy),((nx+.5)*S,(ny+.5)*S)],fill=255,width=int(r*2))
            if x+1<w and y+1<h and np.all(a[y:y+2,x:x+2]=='#'):
                d.rectangle((cx,cy,cx+S,cy+S),fill=255)
    # Continuous rounded geometry: no outline or mortar reset at cell edges.
    q=np.asarray(mask.filter(ImageFilter.GaussianBlur(S*.105)),np.float32)/255
    Y,X=np.ogrid[:H,:W]
    rough=.025*np.sin(X*.16+Y*.11)+.017*np.sin(Y*.29-X*.19)
    body=np.clip((q+rough-.43)/.13,0,1)
    # Keep a continuous impassable core, allow smooth curved visual edges.
    solid=body>.55
    edge=ndimage.distance_transform_edt(solid).astype(np.float32)
    shadow=Image.fromarray(np.uint8(body*175)).filter(ImageFilter.GaussianBlur(S*.15))
    shifted=Image.new('L',(W,H));shifted.paste(shadow,(int(S*.12),int(S*.21)))
    im.paste((27,27,23),(0,0,W,H),shifted)
    arr=np.array(patch(material,0,0,W,H,color,strength=1.35),dtype=np.float32)
    # Dark masonry side and brighter irregular parapet, with staggered stones
    # rather than rectangular outlines around every tactical square.
    lip=np.clip((edge-2)/4,0,1)*(1-np.clip((edge-S*.15)/(S*.08),0,1))
    faces=np.clip(edge/(S*.13),0,1)
    crenel=(np.sin(X*.35+Y*.32)+np.sin(X*.21-Y*.24)>.05)
    light=(faces-1)*35+lip*(23+12*crenel)
    arr+=light[:,:,None]
    im.paste(Image.fromarray(np.uint8(np.clip(arr,0,255))),(0,0),Image.fromarray(np.uint8(body*255)))


def palisade(im,rows,S):
    # The Orc reference has a continuous line of individually sharpened
    # logs, not stone merlons. Draw continuous diagonal joins with separate
    # timber caps while underlying cells retain their full collision.
    a=np.array([list(r) for r in rows]);h,w=a.shape;W,H=w*S,h*S
    if not np.any(a=='#'):return
    mask=Image.new('L',(W,H));d=ImageDraw.Draw(mask);posts=[];r=S*.25
    def add(cx,cy):
        if all((px-cx)**2+(py-cy)**2>(S*.18)**2 for px,py in posts):posts.append((cx,cy))
    for y in range(h):
        for x in range(w):
            if a[y,x]!='#':continue
            cx,cy=(x+.5)*S,(y+.5)*S
            d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=255);add(cx,cy)
            for dx,dy in ((1,0),(0,1),(-1,1),(1,1)):
                nx,ny=x+dx,y+dy
                if not(0<=nx<w and 0<=ny<h and a[ny,nx]=='#'):continue
                if dx and dy and (a[y,nx]=='#' or a[ny,x]=='#'):continue
                bx,by=(nx+.5)*S,(ny+.5)*S
                d.line([(cx,cy),(bx,by)],fill=255,width=round(r*2))
                for t in (0.25,0.5,0.75):add(cx+(bx-cx)*t,cy+(by-cy)*t)
    shadow=mask.filter(ImageFilter.GaussianBlur(S*.12)).point(lambda v:int(v*.63));shift=Image.new('L',(W,H));shift.paste(shadow,(round(S*.14),round(S*.19)))
    im.paste((23,24,17),(0,0,W,H),shift)
    grain=patch('wood',0,0,W,H,(67,60,44),strength=1.35)
    im.paste(grain,(0,0),mask.filter(ImageFilter.GaussianBlur(S*.027)))
    draw=ImageDraw.Draw(im)
    for i,(cx,cy) in enumerate(posts):
        r2=S*(.12+.016*np.sin(cx*.2+cy*.19))
        # dark trunk edge and warm freshly cut pointed tip;
        # facets and tiny grain marks make each post visibly individual.
        draw.ellipse((cx-r2,cy-r2,cx+r2,cy+r2),fill=(43,37,29),outline=(32,29,25),width=max(1,round(S*.04)))
        tip=[(cx-r2*.83,cy+r2*.28),(cx-r2*.48,cy-r2*.67),(cx+r2*.22,cy-r2*.91),(cx+r2*.78,cy-r2*.22),(cx+r2*.50,cy+r2*.58)]
        draw.polygon(tip,fill=(139,124,94))
        draw.polygon([tip[0],tip[1],tip[2],(cx,cy)],fill=(175,157,117))
        draw.polygon([tip[2],tip[3],tip[4],(cx,cy)],fill=(107,94,71))
        draw.line([(cx,cy),(cx+r2*.5,cy+r2*.58)],fill=(76,67,50),width=1)
