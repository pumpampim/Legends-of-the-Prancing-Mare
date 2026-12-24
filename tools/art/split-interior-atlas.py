"""Extract independently authored furniture slots from alpha sprite atlases."""
import sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]/'img/scenes/objects/interior'
NAMES=[
 'hearth bar table-round table-long bench chair bed-single bookshelf barrel-stack rug alchemy-counter alchemy',
 'forge anvil grindstone workbench weapon-rack armor-stand merchant-shelf pantry-table timber-pillars bed-double chest candle'
]
for i,src in enumerate(sys.argv[1:]):
 im=Image.open(src).convert('RGBA');w,h=im.size
 for j,name in enumerate(NAMES[i].split()):
  x,y=j%4,j//4;tile=im.crop((round(x*w/4),round(y*h/3),round((x+1)*w/4),round((y+1)*h/3)))
  alpha=tile.getchannel('A');bb=alpha.point(lambda x:255 if x>35 else 0).getbbox()
  if not bb:raise ValueError(name)
  tile=tile.crop(bb);tile.thumbnail((320,320),Image.Resampling.LANCZOS)
  tile.save(ROOT/(name+'.webp'),'WEBP',quality=92,method=5)
 print(src, '12 props')
