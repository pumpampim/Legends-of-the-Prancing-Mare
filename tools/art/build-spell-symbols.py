#!/usr/bin/env python3
"""Original icon symbols from the game's canonical spell list. No rule/data changes."""
from pathlib import Path
import json,re,subprocess,tempfile,importlib.util
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('ui',Path(__file__).with_name('build-ui-icons.py'))
ui=importlib.util.module_from_spec(spec);spec.loader.exec_module(ui)
data=ui.paths()
data.update({
 'ghost':'<path d="M5 20V10a7 7 0 0 1 14 0v10l-4-3-3 4-3-4z"/><path d="M9 10h.2M15 10h.2"/>',
 'wing':'<path d="M3 5c2 1 7 2 9 10 2-8 7-9 9-10-1 8-4 12-9 15C7 17 4 13 3 5zM6 9l5 8M18 9l-5 8"/>',
 'feather':data['quill'],
 'corpse':'<path d="M2 19h20M4 16h16M6 16l2-5 5 1 5 4M10 12l1-5"/><circle cx="12" cy="5" r="2"/>',
 'horn':'<path d="M5 4l4 4 3-2 3 2 4-4v9l-3 5-4 3-4-3-3-5zM8 12l2 1M16 12l-2 1M10 17h4"/>',
 'crack':'<path d="M3 4l6 4-3 4 7 1-3 4 8 4M9 8l5-3 5 1M13 13l6-3"/>',
 'ice':'<path d="M12 2l6 14-6 6-6-6zM12 2v20M6 16h12"/>',
 'candle':'<path d="M8 20h8V9H8zM6 21h12M12 2c2 3 3 5 0 6-3-1-2-3 0-6z"/>',
 'tree':'<path d="M12 21V10M8 21h8M12 2 5 11h4l-6 6h9M12 2l7 9h-4l6 6h-9"/>',
 'rock':'<path d="M3 17l3-10 8-4 6 6 2 9-9 3zM6 7l7 5 7-3M13 12v9"/>',
 'muscle':'<path d="M3 19V9l3-4 4 1 1 3-3 3 3 2c3-4 7-4 10-1v6zM6 9h2"/>',
 'person':'<circle cx="12" cy="4" r="2.5"/><path d="M12 7v7M4 10l8 3 8-3M12 14l-5 7M12 14l5 7"/>',
 'cube':'<path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
 'thread':'<path d="M12 2c-14 8 14 12 0 20M12 2c14 8-14 12 0 20M7 6h10M7 12h10M7 18h10"/>',
})
colors={'gold':('#f5e1ab','#b99753','#393123'),'green':('#dce9b0','#8baa65','#243428'),
'blue':('#dbeaf2','#8baec1','#24343c'),'violet':('#e9d8f8','#ac91c7','#34283e'),
'fire':('#ffe2bb','#c77750','#422b22'),'frost':('#d7f0fa','#75a9c5','#233843'),
'lightning':('#ece0fd','#a29bce','#302b41')}
# All these treatments encode the represented effect. Related rank upgrades retain a silhouette.
treatments={
 'plain':'','flash':'<path d="M12 1v2M12 21v2M1 12h2M21 12h2M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2"/>',
 'halo':'<circle cx="12" cy="12" r="10.5" stroke-dasharray="3 1.5"/>',
 'mend':'<path d="M4 4l3 3M5 7V4h3M20 20l-3-3M16 20h3v-3"/>',
 'group':'<circle cx="3" cy="18" r="1.5"/><circle cx="12" cy="21" r="1.5"/><circle cx="21" cy="18" r="1.5"/>',
 'beam':'<path d="M2 19l5-4M2 13l3-2M17 7l5-4"/>',
 'projectile':'<path d="M2 20l5-5M2 15l3-3M17 7l5-5M18 2h4v4"/>',
 'rune':'<path d="M12 1 23 12 12 23 1 12z"/><path d="M12 1v3M23 12h-3M12 23v-3M1 12h3"/>',
 'nova':'<circle cx="12" cy="12" r="10.5" stroke-dasharray="1 2"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
 'release':'<path d="M4 17v4h5M20 7V3h-5M4 21l4-4M20 3l-4 4"/>',
 'repel':'<path d="M5 5 1 9l4 4M1 9h5M19 11l4 4-4 4M23 15h-5"/>',
 'push':'<path d="M17 4l4 4-4 4M17 12l4 4-4 4M3 6v12"/>',
 'summon':'<path d="M2 18c5 5 15 5 20 0M5 21l3-2M19 21l-3-2M12 2v3"/>',
 'swarm':'<circle cx="3" cy="4" r="1.2"/><circle cx="20" cy="6" r="1.3"/><circle cx="20" cy="20" r="1.2"/><circle cx="4" cy="18" r="1.2"/>',
 'raise':'<path d="M3 17V7l-2 3M3 7l3 3M21 17V7l-3 3M21 7l2 3"/>',
 'absorb':'<path d="M2 4l5 5M3 9h4V5M22 20l-5-5M17 19v-4h4"/>',
 'transform':'<path d="M4 10a8 8 0 0 1 12-7M16 1l2 3-4 1M20 14a8 8 0 0 1-12 7M8 23l-2-3 4-1"/>',
 'debuff':'<path d="M3 3v6l-2-2M3 9l2-2M21 15v6l-2-2M21 21l2-2"/>',
 'command':'<path d="M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3"/>',
 'chain':'<path d="M3 20l3-3M18 7l3-3M3 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2M21 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2"/>',
 'meteor':'<path d="M3 3l5 5M2 8l4 4M8 2l4 4"/>',
 'ball':'<circle cx="12" cy="12" r="10" stroke-dasharray="15 3"/>',
 'swirl':'<path d="M1 10c1-5 4-8 9-9M23 14c-1 5-4 8-9 9M4 19l-2-4 4 1M20 5l2 4-4-1"/>',
 'cloak':'<path d="M2 20 5 6l3-3M22 20 19 6l-3-3M2 20l10 2 10-2"/>',
 'ray':'<path d="M2 21 21 2M13 2h8v8M2 13v8h8"/>',
 'wall':'<path d="M1 5v14M23 5v14M1 5l4-3M23 5l-4-3M1 19l4 3M23 19l-4 3"/>',
 'cancel':'<path d="M3 21 21 3" stroke-width="2.1"/>',
 'calm':'<path d="M3 19c4-3 6-3 9 0 3-3 5-3 9 0"/>',
 'eclipse':'<path d="M3 17a10 10 0 0 1 14-14M7 21a10 10 0 0 0 14-14" stroke-dasharray="2 2"/>',
 'lift':'<path d="M3 10V3l-2 3M3 3l3 3M21 10V3l-3 3M21 3l2 3"/>',
}
def svg(row,motif,treatment,palette,variant):
    hi,low,bg=colors[palette]
    # Motif or secondary symbol; secondary is set in lower-right medallion.
    secondary=treatment if treatment in data else None
    outer=treatments.get(treatment,'')
    main_scale=.65 if (outer or secondary) else .83
    translate=(24-24*main_scale)/2
    # Render precise rank dots at bottom; grouping is rank, not a balance change.
    r=row['rank']; dots=''.join(f'<path d="M{12+(i-(r-1)/2)*2.1:.2f} 22.1l.65 .65-.65 .65-.65-.65z" fill="{low}" stroke="none"/>' for i in range(r))
    # Variant only used for spells sharing a literal same key/rank, still semantically related.
    extra = '' if variant==0 else f'<path d="M{3+variant} 2.7h{3+variant}" stroke="{hi}" stroke-width=".75"/>'
    detail=''
    if secondary:
        detail=f'<g transform="translate(15.1 15.1) scale(.31)"><circle cx="12" cy="12" r="12" fill="{bg}" stroke="{low}" stroke-width="2"/><g stroke="{hi}" stroke-width="2.2">{data[secondary]}</g></g>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24">
    <defs><radialGradient id="stone"><stop stop-color="{bg}"/><stop offset="1" stop-color="#131a17"/></radialGradient><linearGradient id="metal" x1="0" x2="0" y1="0" y2="24" gradientUnits="userSpaceOnUse"><stop stop-color="{hi}"/><stop offset=".55" stop-color="{hi}"/><stop offset="1" stop-color="{low}"/></linearGradient></defs>
    <rect x=".5" y=".5" width="23" height="23" rx="2" fill="url(#stone)" stroke="{low}" stroke-opacity=".5" stroke-width=".65"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6V2h4M18 2h4v4M2 18v4h4M18 22h4v-4" stroke="{low}" stroke-opacity=".6" stroke-width=".55"/>
    <g stroke="{low}" stroke-width=".9" opacity=".8" transform="translate(1.05 1.05) scale(.91)">{outer}</g>
    <g transform="translate({translate} {translate-0.4}) scale({main_scale})"><g stroke="#0f1311" stroke-width="3">{data[motif]}</g><g stroke="{low}" stroke-width="2.65">{data[motif]}</g><g stroke="url(#metal)" stroke-width="1.65">{data[motif]}</g></g>
    {detail}{dots}{extra}</g></svg>'''

def render(row,motif,treatment,palette,variant):
    svgtext=svg(row,motif,treatment,palette,variant)
    with tempfile.TemporaryDirectory() as td:
        s=Path(td)/'icon.svg';p=Path(td)/'icon.png'
        s.write_text(svgtext)
        subprocess.run(['inkscape',str(s),'--export-filename='+str(p),'--export-width=192','--export-height=192'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        with Image.open(p) as im: im.convert('RGBA').resize((96,96),Image.Resampling.LANCZOS).save(ROOT/'img/spells'/(row['slug']+'.webp'),quality=87,method=6)

if __name__=='__main__':
    source="global.window={};require('./art-data.js');require('./spell-data.js');console.log(JSON.stringify(Object.entries(window.spellsData).flatMap(([school,ranks])=>Object.entries(ranks).flatMap(([rank,spells])=>spells.map(s=>({school,rank:+rank,slug:window.spellArtUrl(s.name).split('/').pop().split('.')[0],name:s.name}))))));"
    rows=json.loads(subprocess.check_output(['node','-e',source],cwd=ROOT))
    lookup={}
    for line in Path(__file__).with_name('spell-symbols.tsv').read_text().splitlines():
        if not line or line.startswith('#'):continue
        motif,treatment,palette,*slugs=line.split()
        assert motif in data and (treatment in data or treatment in treatments) and palette in colors,(motif,treatment,palette)
        for slug in slugs:
            assert slug not in lookup,slug
            lookup[slug]=(motif,treatment,palette)
    assert set(lookup)=={r['slug'] for r in rows},(set(lookup)-{r['slug'] for r in rows},{r['slug'] for r in rows}-set(lookup))
    variants=defaultdict(int);jobs=[]
    for row in rows:
        meta=lookup[row['slug']];k=(*meta,row['rank']);jobs.append((row,*meta,variants[k]));variants[k]+=1
    with ThreadPoolExecutor(max_workers=5) as pool:list(pool.map(lambda job:render(*job),jobs))
    print(f'Rendered {len(rows)} spell symbols with {len(variants)} semantic/rank combinations')
