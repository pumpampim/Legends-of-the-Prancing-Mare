"""Generate individual transparent WebP original sprites from supplied source atlases."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
import sys
ROOT=Path(__file__).resolve().parents[2]/'img/scenes/objects'
SETS=[
 ('mare-crafting-stations.png',3,'forge anvil grindstone workbench alchemy enchanter tanning smelter cooking-pot hearth chopping-block carpenter'),
 ('mare-furniture.png',4,'bed-single bed-double table-long table-round chair bench bar counter chest barrel crates sacks bookshelf wardrobe throne rug'),
 ('mare-environment.png',3,'pine birch gildergreen shrub rocks well stall cart hay shrine sarcophagus brazier'),
 ('mare-architecture.png',3,'bridge-wood bridge-stone stairs-stone stairs-wood fence-wood wall-stone pillar-nord pillar-dwemer lantern banner window arch-door'),
 ('mare-biomes.png',3,'pine-snow rocks-snow ice-crystals tundra-grass rocks-moss swamp-roots reeds birch-red rocks-ash shrub-ash mushrooms-ash coast-grass'),
 ('mare-dungeon-details.png',3,'urns urn-broken bones web mushrooms-blue stalagmites dwemer-gear dwemer-pipes bedroll campfire ritual-altar chains'),
 ('mare-states.png',3,'door-wood-closed door-wood-open door-iron-closed door-iron-open door-dwemer-closed door-dwemer-open chest-closed chest-open chest-empty sarcophagus-closed sarcophagus-open barrel-empty'),
 ('mare-landmarks.png',2,'word-wall statue puzzle-pillar oculory ore-vein tent prison-cage lever')
]
for name,rows,names in SETS:
 path=Path(sys.argv[1])/name
 if not path.exists():continue
 im=Image.open(path).convert('RGBA');a=np.array(im);h,w=a.shape[:2]
 lab,n=ndimage.label(a[:,:,3]>85);areas=np.bincount(lab.ravel());areas[0]=0
 centers=ndimage.center_of_mass(a[:,:,3]>85,lab,range(1,n+1))
 groups=[[] for _ in names.split()]
 for i,(y,x) in enumerate(centers,1):
  if areas[i]<100 or not np.isfinite(x+y):continue
  ix=min(3,int(x*4/w));iy=min(rows-1,int(y*rows/h));groups[4*iy+ix].append(i)
 for j,(prop,ids) in enumerate(zip(names.split(),groups)):
  if not ids:raise ValueError((name,prop))
  mask=ndimage.binary_dilation(np.isin(lab,ids),iterations=5);out=a.copy();out[:,:,3]*=mask
  pic=Image.fromarray(out);bb=pic.getchannel('A').getbbox();pic=pic.crop(bb);pic.thumbnail((256,256),Image.Resampling.LANCZOS)
  pic.save(ROOT/(prop+'.webp'),'WEBP',quality=89,method=5)
 print(name,len(groups))
