#!/usr/bin/env python3
"""Build a tiny deterministic decoration index from the actual building art.
Positions are visual-only and use the exact authored silhouette transforms."""
import json,subprocess
from pathlib import Path
from exterior_detail import choose_roof,asset

ROOT=Path(__file__).resolve().parents[2];S=48
# Authored marks measured on the exterior asset contact sheet at preview size.
# Keep source dimensions and transformation identical to draw_architecture.
names=['nord-cottage','nord-merchant','nord-tavern','nord-smith','forest-hall','imperial-house','imperial-merchant','rift-house','rift-tavern','snow-house','snow-palace','stone-keep','ash-house','ash-temple','stable','dwemer-house']
smoke={'nord-cottage':(85,37),'nord-merchant':(303,39),'nord-tavern':(522,34),'nord-smith':(775,35),'imperial-house':(327,263),'imperial-merchant':(540,249),'rift-house':(790,239),'snow-house':(314,452)}
windows={'nord-smith':[(884,178)],'imperial-house':[(351,386),(367,386)],'imperial-merchant':[(554,363),(593,369),(606,369),(649,363)],'rift-house':[(837,376),(851,376)],'snow-house':[(329,602),(383,602)],'rift-tavern':[(60,601),(83,601),(171,601)],'stable':[(543,816)]}
# New original architectural art, measured on the 4-column 240x200
# contact sheet (228x165 thumbnail). Each coordinate is on an identifiable
# chimney or lit opening; the transformation below exactly follows rendering.
extra_order=[
 'solitude-castle-dour','solitude-emperor-tower','solitude-temple-divines','stone-keep',
 'imperial-house','imperial-merchant','solitude-merchant-house','blue-palace',
 'windmill','ship','forest-hall','nord-cottage','nord-merchant','nord-smith','stable','nord-temple',
 'falkreath-watermill','dragonsreach','jorrvaskr','nord-tavern','riften-bee-barb','rift-tavern','riften-scorched-hammer','riften-mistveil-keep',
 'rift-house','riften-fishery','windhelm-palace-kings','windhelm-candlehearth','snow-house','snow-palace','markarth-keep','markarth-inn',
 'dwemer-house','markarth-smithy','markarth-temple','skaal-greathall','skaal-cottage-a','skaal-cottage-b','winterhold-round-tower','riverwood-sleeping-giant',
 'riverwood-trader','riverwood-alvor','riverwood-sawmill','dragon-bridge-four-shields',
 'dragon-bridge-lylveve','dragon-bridge-horgeir','ivarstead-vilemyr','ivarstead-narfi-ruin',
 'ivarstead-shroud-barrow','dragon-bridge-penitus','orc-longhouse','orc-trapdoor','raven-morvayn','ash-house','raven-netch','raven-temple',
 'ash-temple','telvanni-tower','telvanni-apothecary','telvanni-house','telvanni-kitchen']
extra_smoke={'solitude-merchant-house':[(543,247),(647,242)],'riften-bee-barb':[(68,1033)],'riften-scorched-hammer':[(595,1035)],
 'markarth-inn':[(790,241),(915,267)],'markarth-smithy':[(416,434)],'skaal-cottage-a':[(178,634)],'skaal-cottage-b':[(389,664)],
 'riverwood-sleeping-giant':[(923,632)],'riverwood-alvor':[(334,836)],'dragon-bridge-four-shields':[(782,833)],'dragon-bridge-horgeir':[(315,1033)],'ivarstead-vilemyr':[(631,1035)]}
extra_windows={'solitude-temple-divines':[(600,141)],'solitude-merchant-house':[(558,337),(574,312),(606,337),(646,313),(644,348)],
 'riften-bee-barb':[(70,1142),(112,1121),(125,1121),(165,1142)],'riften-scorched-hammer':[(662,1143)],
 'riften-mistveil-keep':[(768,1126),(792,1126),(879,1126),(903,1126)],
 'riften-fishery':[(278,101)],'windhelm-candlehearth':[(840,140)],
 'riverwood-sleeping-giant':[(782,744),(798,744),(868,746),(885,746),(841,760)],
 'riverwood-trader':[(104,912),(127,912),(132,960)],'riverwood-alvor':[(307,954),(316,954)],
 'ivarstead-vilemyr':[(520,1141),(536,1141),(665,1140)],
 'telvanni-tower':[(273,505),(330,440),(439,510),(390,573)],'telvanni-house':[(785,486),(886,479)]}
direct_smoke={'nightgate-inn':[(.743,.04)],'loreius-farmhouse':[(.50,.08)]}
direct_windows={'nightgate-inn':[(.207,.715),(.82,.715)]}
def extra_normalized(k,pos):
 i=extra_order.index(k)%24;p=asset(k);q=p.copy();q.thumbnail((228,165))
 x=i%4*240+(240-q.width)//2;y=i//4*200+25
 return ((pos[0]-x)/q.width,(pos[1]-y)/q.height)
def normalized(k,point):
 i=names.index(k);p=asset(k);q=p.copy();q.thumbnail((218,178))
 x=i%4*240+(240-q.width)//2;y=i//4*210+24
 return ((point[0]-x)/q.width,(point[1]-y)/q.height)
def anchors(s,b):
 if s['id']=='raven-rock-city' and b['id']=='bulwark':return []
 if b['roof']!='ship' and max(b['w']/b['h'],b['h']/b['w'])>2.35:
  horizontal=b['w']>b['h'];length=b['w'] if horizontal else b['h'];depth=b['h'] if horizontal else b['w'];count=3 if b.get('kind')=='palace' and length>=3*depth else max(2,round(length/(depth*1.35)))
  result=[]
  for i in range(count):
   start=round(length*i/count);end=round(length*(i+1)/count);part={**b,'id':b['id']+'-wing-'+str(i)}
   if horizontal:part.update(x=b['x']+start,w=end-start)
   else:part.update(y=b['y']+start,h=end-start)
   middle=i==count//2
   if b.get('kind')=='palace' and not middle:part.update(kind='house',roof='snow' if s['theme']=='windhelm' else 'stone')
   part['noPortal']=not middle
   if horizontal:part['dx']=part['x']+part['w']//2
   else:part['dy']=part['y']+part['h']//2
   result.extend(anchors(s,part))
  return result
 k=choose_roof(s,b)
 if k not in smoke and k not in windows and k not in extra_smoke and k not in extra_windows and k not in direct_smoke and k not in direct_windows:return []
 p=asset(k);a,y0,ww,hh=b['x']*S,b['y']*S,b['w']*S,b['h']*S;dx,dy=(b['dx']+.5)*S,(b['dy']+.5)*S
 rotation=180 if dy<y0 else 270 if dx<a else 90 if dx>=a+ww else 0
 pw,ph=p.size
 if rotation in (90,270):pw,ph=ph,pw
 margin=max(2,int(S*.08));W,H=max(1,ww-2*margin),max(1,hh-2*margin);ratio=min(W/pw,H/ph)
 tw,th=int(pw*ratio),int(ph*ratio)
 if not k.startswith(('telvanni-','markarth-','solitude-','riften-','raven-','riverwood-','dragon-bridge-','ivarstead-','anga-','nightgate-','loreius-')) and k!='windhelm-palace-kings':tw,th=max(tw,int(W*.93)),max(th,int(H*.93))
 x=a+(ww-tw)//2;y=y0+(hh-th)//2
 def point(pos,kind,extra=False):
  u,v=pos if extra==2 else extra_normalized(k,pos) if extra else normalized(k,pos)
  if not(0<=u<=1 and 0<=v<=1):return None
  # The manually measured pixel must actually be on the asset, not transparent
  # background. Exclude subtle windows outside the true source silhouette.
  alpha=p.getchannel('A');px=min(p.width-1,max(0,round(u*p.width)));py=min(p.height-1,max(0,round(v*p.height)))
  if alpha.getpixel((px,py))<96:return None
  if rotation==90:u,v=v,1-u
  elif rotation==180:u,v=1-u,1-v
  elif rotation==270:u,v=1-v,u
  return [kind,round((x+u*tw)/S,3),round((y+v*th)/S,3),round(min(tw,th)/S,2),b['id']]
 return [a for a in [point(smoke[k],'smoke') if k in smoke else None,*[point(v,'window') for v in windows.get(k,[])],*[point(v,'smoke',True) for v in extra_smoke.get(k,[])],*[point(v,'window',True) for v in extra_windows.get(k,[])],*[point(v,'smoke',2) for v in direct_smoke.get(k,[])],*[point(v,'window',2) for v in direct_windows.get(k,[])]] if a]
scenes=json.loads(subprocess.check_output(['node','-e',"global.window=global;require('./grid-core.js');require('./game-scene-data.js');require('./city-maps-data.js');console.log(JSON.stringify(MareCityMaps.scenes.filter(s=>!s.interior)));"],cwd=ROOT))
out={}
for s in scenes:
 items=[a for b in s['buildings'] for a in anchors(s,b)]
 if items:out[s['id']]=items
p=ROOT/'map-ambient-anchors.js';p.write_text('// Visual anchors from actual exterior artwork, rebuilt by tools/art/build-ambient-anchors.py.\nwindow.MareAmbientAnchors='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n')
print('scenes',len(out),'chimneys',sum(a[0]=='smoke' for l in out.values() for a in l),'windows',sum(a[0]=='window' for l in out.values() for a in l))
