"""Extract the isolated alpha assets from the four author-generated outdoor atlases."""
import sys
from pathlib import Path
from PIL import Image
import numpy as np
from scipy import ndimage
ROOT=Path(__file__).resolve().parents[2]/'img/scenes/objects/exterior'
SPECS=[
 (3,3,'nord-cottage nord-merchant nord-tavern jorrvaskr dragonsreach nord-temple nord-smith forest-hall stable'),
 (3,3,'imperial-house imperial-merchant blue-palace rift-house rift-tavern stone-keep snow-house snow-palace dwemer-house'),
 (4,3,'cart stall logs cargo well sign lantern bridge-wood birch pine rocks reeds'),
 (3,2,'ship tower dwemer-tower ash-house mushroom-tower ash-temple'),
 (3,2,'skyforge talos gatehouse stairs-stone windmill fountain')
]
for (cols,rows,names),src in zip(SPECS,sys.argv[1:]):
 im=Image.open(src).convert('RGBA');w,h=im.size;a=np.asarray(im).copy()
 lab,n=ndimage.label(a[:,:,3]>(160 if names.startswith('skyforge') else 115));areas=np.bincount(lab.ravel());areas[0]=0
 centers=ndimage.center_of_mass(a[:,:,3]>115,lab,range(1,n+1));groups=[[] for _ in names.split()]
 for i,(y,x) in enumerate(centers,1):
  if areas[i]<100 or not np.isfinite(x+y):continue
  ix=min(cols-1,int(x*cols/w));iy=min(rows-1,int(y*rows/h));groups[cols*iy+ix].append(i)
 for j,(name,ids) in enumerate(zip(names.split(),groups)):
  if not ids:raise ValueError((src,name))
  mask=ndimage.binary_dilation(np.isin(lab,ids),iterations=4);out=a.copy();out[:,:,3]*=mask
  tile=Image.fromarray(out);bb=tile.getchannel('A').getbbox()
  tile=tile.crop(bb);tile.thumbnail((448,448),Image.Resampling.LANCZOS)
  if names.startswith('skyforge'):
   aa=np.asarray(tile).copy();solid=aa[:,:,3]>150;depth=ndimage.distance_transform_edt(solid)
   white=(aa[:,:,:3].min(axis=2)>144)&((aa[:,:,:3].max(axis=2)-aa[:,:,:3].min(axis=2))<35)
   aa[:,:,3]=np.where((depth<2.8)&white,np.uint8(aa[:,:,3]*.04),aa[:,:,3]);aa[:,:,3]=np.where(aa[:,:,3]<40,0,aa[:,:,3])
   tile=Image.fromarray(aa);tile=tile.crop(tile.getchannel('A').getbbox())
  tile.save(ROOT/(name+'.webp'),'WEBP',quality=92,method=5)
 print(src,names)
