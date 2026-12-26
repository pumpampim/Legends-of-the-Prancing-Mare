#!/usr/bin/env python3
"""Render the existing native contour icon vocabulary as transparent engraved WebP.
Requires Inkscape and Pillow. No external textures or AI raster source images.
The runtime retains existing filenames; existing emoji semantics remain unchanged.
"""
from pathlib import Path
import re, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'js/17-icons.js'
DEST = ROOT / 'img/ui'
# Improved silhouettes shared by the generated atlas and the native inline fallback.
OVERRIDES = {
    'boot': '<path d="M6 3h8l-1 9 2 3 4 1 2 2v3H4v-3l1-5z"/><path d="M5 18h16M6 6h7M6 10h6M5 14l6 1M9 10v2M10 6v2"/>',
    'helm': '<path d="M5 13V9c0-4 3-6 7-6s7 2 7 6v4l-3 6h-3l-1-3-1 3H8z"/><path d="M5 13l4-2 3 2 3-2 4 2M12 3v10M8 16v3M16 16v3"/>',
    'moon': '<path d="M17 3a9 9 0 1 0 4 13A9 9 0 0 1 17 3z"/><path d="M17 6v4M15 8h4"/>',
    'hourglass': '<path d="M6 3h12M6 21h12M7 3v3c0 3 5 5 5 6s-5 3-5 6v3M17 3v3c0 3-5 5-5 6s5 3 5 6v3"/><path d="M9 8h6M9 19l3-3 3 3z"/>',
    'compass': '<circle cx="12" cy="12" r="8.5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M15.5 8.5l-2 5-5 2 2-5z"/><path d="M12 8.5v3.5h3.5"/>',
    'die': '<path d="M12 2l9 6v9l-9 5-9-5V8zM3 8l9 14 9-14zM3 17l9-15 9 15z"/>',
    'scroll': '<path d="M5 4h13a2 2 0 0 1 2 2v2h-4v12H5a2 2 0 0 1-2-2v-2h10M5 4v12M16 8V6a2 2 0 0 1 2-2M13 16v2a2 2 0 0 0 2 2"/><path d="M8 8h5M8 11h5M8 14h3"/>',
    'globe': '<circle cx="12" cy="10" r="7"/><path d="M5 10h14M12 3c-3 3-3 11 0 14M12 3c3 3 3 11 0 14M4 3a10 10 0 0 0 15 13M12 20v2M7 22h10"/>',
    'rod': '<path d="M3 21l3-4L17 4l3-1M17 4l2 11M19 15v2a2 2 0 0 0 4 0M6 17l2 2"/>',
    'paw': '<path d="M12 13c-3-3-7 1-7 4 0 3 4 4 7 2 3 2 7 1 7-2 0-3-4-7-7-4z"/><ellipse cx="5.6" cy="9" rx="1.7" ry="2.4" transform="rotate(-22 5.6 9)"/><ellipse cx="10" cy="6" rx="1.7" ry="2.4"/><ellipse cx="14" cy="6" rx="1.7" ry="2.4"/><ellipse cx="18.4" cy="9" rx="1.7" ry="2.4" transform="rotate(22 18.4 9)"/>',
    'college': '<path d="M5 21h14M7 21V10h10v11M5 10h14L12 3zM10 21v-4a2 2 0 0 1 4 0v4M12 7v3"/><path d="M3 21v-6l4-2M21 21v-6l-4-2"/>',
    'shout': '<path d="M3 8l7 3 6-5v12l-6-5-7 3zM19 8a6 6 0 0 1 0 8M21 5a10 10 0 0 1 0 14"/>',
    'eye': '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3.3"/><path d="M12 9v6"/>',
    'flame': '<path d="M12 2c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 4-7 0 3 .5 4 2 5-1-5 1-8 1-11z"/><path d="M12 14c2 2 3 3 3 5a3 3 0 0 1-6 0c0-2 1-3 3-5z"/>',
    'sun': '<circle cx="12" cy="12" r="4.3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    'skull': '<path d="M12 3a7.5 7.5 0 0 0-7.5 7.5c0 3 1.5 4 3.5 5.5v4h8v-4c2-1.5 3.5-2.5 3.5-5.5A7.5 7.5 0 0 0 12 3z"/><path d="M7.5 11h3M13.5 11h3M11 15l1-1 1 1M10 18v2M14 18v2"/>',
}
COLORS = {
    'heart': ('#f2b3a5','#ca7062'), 'blood': ('#f2b3a5','#ca7062'),
    'flame': ('#f4d0a5','#d58d54'), 'burst': ('#f4d0a5','#d58d54'),
    'sun': ('#f6df9e','#bc9353'), 'snow': ('#d8eef2','#79a9bd'),
    'drop': ('#d1e6f4','#719db8'), 'bolt': ('#dcd0f6','#a18bbf'),
    'herb': ('#dce4b5','#8da56f'), 'sparkle': ('#e6d9fc','#9c87bc'),
    'orb': ('#e6d9fc','#9c87bc'), 'eye': ('#e6d9fc','#9c87bc'),
}
def paths():
    return dict(re.findall(r"^\s+(\w+): '([^']+)'[,\n]", SRC.read_text(), re.M))

def svg(key, data):
    hi,lo = COLORS.get(key, ('#f2dfb6','#b1935f'))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24">
    <defs><linearGradient id="metal" x1="0" x2="0" y1="0" y2="24" gradientUnits="userSpaceOnUse"><stop stop-color="{hi}"/><stop offset=".46" stop-color="{hi}"/><stop offset="1" stop-color="{lo}"/></linearGradient><g id="mark">{data}</g></defs>
    <g fill="none" stroke-linejoin="round" stroke-linecap="round" transform="translate(1 1) scale(.91667)">
      <use href="#mark" xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#mark" stroke="#1b1913" stroke-width="2.4" opacity=".8" transform="translate(0 .35)"/>
      <use href="#mark" xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#mark" stroke="#765c39" stroke-width="2.05"/>
      <use href="#mark" xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#mark" stroke="url(#metal)" stroke-width="1.45"/>
    </g></svg>'''

def render(key, data):
    with tempfile.TemporaryDirectory() as td:
        s=Path(td)/'icon.svg'; p=Path(td)/'icon.png'
        s.write_text(svg(key,data))
        subprocess.run(['inkscape',str(s),'--export-filename='+str(p),'--export-width=192','--export-height=192'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        with Image.open(p) as im:
            im.convert('RGBA').resize((96,96),Image.Resampling.LANCZOS).save(DEST/(key+'.webp'),lossless=True,method=6)

if __name__ == '__main__':
    data=paths()
    keys=sorted(p.stem for p in DEST.glob('*.webp'))
    assert set(keys) <= set(data), set(keys)-set(data)
    # Keep vector fallback geometries consistent with bitmap versions.
    content=SRC.read_text()
    for key,new in OVERRIDES.items():
        content=content.replace(f"{key}: '{data[key]}'",f"{key}: '{new}'",1)
        data[key]=new
    SRC.write_text(content)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda key: render(key,data[key]),keys))
    print(f'Rendered {len(keys)} transparent interface symbols')
