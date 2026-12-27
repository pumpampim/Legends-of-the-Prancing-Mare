"""Lossless sprite packaging for the most common cold model: clothed idle.
The atlas remains the editable source and all held/mixed poses still use its
registered surfaces. This extracts exact cell pixels, not new artwork.
"""
from pathlib import Path
from PIL import Image
import numpy as np
root=Path(__file__).resolve().parents[2]/'img/scenes/actors/worn'
sources=sorted(root.glob('*-cloth-poses.webp'))
assert len(sources)>=10
source_bytes=tile_bytes=0
for path in sources:
    im=Image.open(path).convert('RGBA');w,h=im.size
    for row,sex in enumerate(('male','female')):
        source=im.crop((0,row*h//2,w//4,(row+1)*h//2))
        dest=path.with_name(path.name.replace('-cloth-poses.webp',f'-cloth-idle-{sex}.webp'))
        source.save(dest,format='WEBP',lossless=True,method=4)
        actual=np.asarray(Image.open(dest).convert('RGBA'));expected=np.asarray(source)
        # WebP may canonicalize invisible RGB, but never a visible pixel.
        assert np.array_equal(actual[:,:,3],expected[:,:,3]) and np.array_equal(actual[expected[:,:,3]>0],expected[expected[:,:,3]>0]),dest
        source_bytes+=path.stat().st_size;tile_bytes+=dest.stat().st_size
print(f'{2*len(sources)} lossless idle tiles: cold source bytes {source_bytes} -> {tile_bytes}, {100*(1-tile_bytes/source_bytes):.1f}% reduction')
