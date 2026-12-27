"""Pack individually painted head sprites from a generated 5x4 sheet.
The 20 largest connected alpha silhouettes are selected in documented race order.
Keep actual drawn pixels; no face recoloring or invented geometry.
"""
import argparse,json,hashlib
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import label,find_objects
p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('preset',choices=['wanderer','warpaint']);a=p.parse_args()
root=Path(__file__).resolve().parents[2];out=root/'img/scenes/actors/appearance';im=Image.open(a.source).convert('RGBA');alpha=np.array(im)[:,:,3];assert np.mean(alpha<16)>.3
lab,n=label(alpha>110,np.ones((3,3)));areas=np.bincount(lab.ravel());ids=np.argsort(areas[1:])[-20:]+1;objs=find_objects(lab);groups=[[] for _ in range(4)]
for j in ids:
 y,x=objs[j-1];groups[min(3,int((y.start+y.stop)/2/(im.height/4)))].append((x.start,y.start,x.stop,y.stop))
assert all(len(r)==5 for r in groups),groups
races=['nord','breton','imperial','bosmer','altmer','dunmer','orc','redguard','khajiit','argonian'];ratios={};records=[]
for ri,row in enumerate(groups):
 for col,(x,y,x2,y2) in enumerate(sorted(row)):
  race=races[5*(ri%2)+col];sex='male' if ri<2 else 'female';key=race+'-'+sex
  bounds=(max(0,x-3),max(0,y-3),min(im.width,x2+3),min(im.height,y2+3))
  tile=im.crop(bounds);dest=out/(key+'-'+a.preset+'.webp');tile.save(dest,quality=91,method=4)
  ratios[key]=round(tile.width/tile.height,3);records.append({'key':key,'bounds':bounds,'width':tile.width,'height':tile.height,'bytes':dest.stat().st_size})
data={'preset':a.preset,'source':Path(a.source).name,'sourceSha256':hashlib.sha256(Path(a.source).read_bytes()).hexdigest(),'sourceSize':im.size,'ratios':ratios,'heads':records}
(root/'tools/art'/('appearance-'+a.preset+'-registration.json')).write_text(json.dumps(data,indent=2)+'\n')
print(a.preset,len(records),'assets',sum(x['bytes'] for x in records),'bytes',ratios)
