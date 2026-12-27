/* Transient combat presentation. Existing committed combat-log events are
 * the only source; no new game action, resource write, roll or timer. */
(function(){
 'use strict';
 const G=()=>window.GridCore,types=new Set(['melee','ranged','fire','frost','shock','poison','magic','pure','miss','heal','ward','control','summon']);
 const colors={melee:['#e8c19a','#fff2c9'],ranged:['#e0c591','#fff0bc'],fire:['#ff8434','#fff0a0'],frost:['#81d8ff','#e1faff'],shock:['#a4a8ff','#f4e3ff'],poison:['#93bd4b','#ddf8a5'],magic:['#c895ed','#f5e1ff'],pure:['#eee0d5','#fff5dc'],miss:['#c9c4b8','#f2eee7'],heal:['#f5d477','#fff8c4'],ward:['#86cce9','#e9faff'],control:['#b9a2ff','#f3e7ff'],summon:['#af92e3','#e5d8ff']};
 const deliveries=new Set(['melee','ranged','spell','area']);
 // A cosmetic hint only: resolve the weapon family from the already-visible
 // held equipment, never from combat prose, enemy names or hidden inventories.
 // The committed FX record and rules are deliberately unchanged.
 const weaponFamilies={sword:'slash',greatsword:'cleave',axe:'cleave',battleaxe:'cleave',dagger:'thrust',spear:'thrust',pike:'thrust',mace:'crush',warhammer:'crush',staff:'crush',kastet:'fist',gauntlets:'fist',bow:'arrow',crossbow:'bolt'};
 const physicalStyles=new Set(['slash','cleave','thrust','crush','fist','double','strike','arrow','bolt']);
 function equipmentStyle(gear,delivery,kind){
   const held=(Array.isArray(gear)?gear:[]).filter(g=>g&&g.held!==false),main=held.find(g=>g.id==='meleeWeapon'),off=held.find(g=>g.id==='meleeWeaponOffhand'),ranged=held.find(g=>g.id==='rangedWeapon');
   if(delivery==='ranged'||kind==='ranged')return ranged?.visualKind==='crossbow'?'bolt':'arrow';
   if(delivery==='spell'||delivery==='area')return null;
   if(delivery!=='melee'&&kind!=='melee'&&kind!=='miss')return null;
   if(kind==='miss'&&!delivery&&!main&&ranged)return ranged.visualKind==='crossbow'?'bolt':'arrow';
   if(main&&off&&weaponFamilies[main.visualKind]&&weaponFamilies[off.visualKind])return 'double';
   return weaponFamilies[main?.visualKind]||(!main&&Array.isArray(gear)&&!ranged?'fist':'strike');
 }
 function sourceStyle(d,v,allowed){
   const t=d?.grid?.tokens?.[v.from];if(!t)return null;
   const actor=allowed?allowed.find(a=>a.key===v.from)?.actor:t.kind==='p'?window.MareSharedActor?.sanitize(d.participants?.[t.ref]?.sceneActorProfile):null;
   return equipmentStyle(actor?.equipment,v.delivery,v.kind);
 }
 const validPoint=(g,p)=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<g.w&&p.y<g.h;
 const kind=(damage,weapon)=>({'fire':'fire','frost':'frost','shock':'shock','poison':'poison','magic':'magic','true':'pure','pure':'pure'}[damage]||(weapon==='ranged'?'ranged':['area','spell'].includes(weapon)?'magic':'melee'));
 function record(d,from,to,k,amount,delivery){
   const c=d?.sceneControl,g=d?.grid;if(!c?.enabled||c.mode==='city'||!g||!types.has(k)||!validPoint(g,g.tokens?.[to]))return null;
   // IDs are only keys already present on the grid, no extra coordinates,
   // raw spell descriptions or names. A hidden origin is discarded in view.
   return {scene:String(c.id||''),from:validPoint(g,g.tokens?.[from])?String(from):'',to:String(to),kind:k,...(deliveries.has(delivery)?{delivery}:{}),...(Number.isFinite(amount)?{amount:Math.max(0,Math.min(99999,Math.round(amount)))}:{})};
 }
 function log(d,from,to,k,amount,delivery){const fx=record(d,from,to,k,amount,delivery);return fx?{fx}:{};}
 function list(d,events){const fxList=events.slice(0,12).map(e=>record(d,e.from,e.to,e.kind,e.amount,e.delivery)).filter(Boolean);return fxList.length?{fxList}:{};}
 function point(t,g,visible){
   if(!validPoint(g,t))return null;
   return G().footprint(t).find(p=>validPoint(g,p)&&(!visible||visible.has(G().key(p.x,p.y))))||null;
 }
 function safeLine(g,a,b,visible){
   if(!a||!b||!G().lineOfSight(g,a,b))return false;
   if(!visible)return true;
   // Conservative sampling: never create a visible ray across unexplored space.
   const n=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))*2;
   for(let i=0;i<=n;i++){const f=n?i/n:0,x=Math.round(a.x+(b.x-a.x)*f),y=Math.round(a.y+(b.y-a.y)*f);if(!visible.has(G().key(x,y)))return false;}
   return true;
 }
 function project(d,allowed,visible){
   const rows=Array.isArray(d?.combatLog)?d.combatLog:[],count=rows.length,c=d?.sceneControl,g=d?.grid;
   const out={count,events:[]};if(!c?.enabled||c.mode==='city'||!g)return out;
   const allowedKeys=allowed?new Set(allowed.map(t=>t.key)):null;
   for(let i=Math.max(0,count-32);i<count;i++){
     const variants=Array.isArray(rows[i]?.fxList)?rows[i].fxList.slice(0,12):[rows[i]?.fx];
     for(const v of variants){if(!v||v.scene!==String(c.id||'')||!types.has(v.kind)||typeof v.to!=='string'||allowedKeys&&!allowedKeys.has(v.to))continue;
     const target=point(g.tokens?.[v.to],g,visible);if(!target)continue;
     const source=(!allowedKeys||allowedKeys.has(v.from))?point(g.tokens?.[v.from],g,visible):null;
     const amount=Number.isFinite(v.amount)?Math.max(0,Math.min(99999,Math.round(v.amount))):undefined;
     const visibleSource=source&&safeLine(g,source,target,visible)?source:null,style=visibleSource?sourceStyle(d,v,allowed):null;
     out.events.push({i,kind:v.kind,target,...(deliveries.has(v.delivery)?{delivery:v.delivery}:{}),...(visibleSource?{source:visibleSource}:{}),...(style?{style}:{}),...(amount===undefined?{}:{amount})});
     }
   }
   return out;
 }
 // Exactly the master's pre-existing display geometry: wall cells or
 // Chebyshev radius around the token, minus the follower's own footprint.
 function zoneCells(z,g){
   if(!g||!z)return [];
   if(z.kind==='wall')return (Array.isArray(z.cells)?z.cells:[]).map(c=>({x:c?.[0],y:c?.[1]})).filter(p=>validPoint(g,p));
   const center=z.follow?g.tokens?.[z.follow]:{x:z.x,y:z.y};if(!validPoint(g,center))return [];
   const rc=Math.max(0,Math.floor((Number(z.radiusFt)||5)/5)),n=G().size(center),out=[];
   for(let x=Math.max(0,center.x-rc);x<Math.min(g.w,center.x+n+rc);x++)for(let y=Math.max(0,center.y-rc);y<Math.min(g.h,center.y+n+rc);y++){
     if(z.follow&&x>=center.x&&x<center.x+n&&y>=center.y&&y<center.y+n)continue;
     out.push({x,y});
   }
   return out;
 }
 function zoneKind(z){
   if(z.holyBan||z.who==='undead'&&/свят|солнц|защит/i.test(z.spell||''))return 'heal';
   if(z.dmgType)return kind(z.dmgType,'area');
   if(/оберег|барьер|защит/i.test(z.spell||''))return 'ward';
   return 'magic';
 }
 function projectZones(d,uid,visible){
   const g=d?.grid,c=d?.sceneControl,out={zones:[],runes:[]};if(!g||!c?.enabled||c.mode==='city')return out;
   const known=p=>validPoint(g,p)&&(!visible||visible.has(G().key(p.x,p.y)));
   for(const z of Object.values(g.zones||{}).slice(0,40)){
     const cells=zoneCells(z,g).filter(known);if(!cells.length)continue;
     out.zones.push({kind:zoneKind(z),wall:z.kind==='wall',cells,label:String(z.spell||'Магическая зона').slice(0,80)});
   }
   // Enemy/master runes and any other player's unknown traps are private.
   for(const r of Object.values(g.runes||{}).slice(0,80)){
     if(!uid||r.uid!==uid||!known(r))continue;
     const k=/огнен/i.test(r.spell||'')?'fire':/морозн/i.test(r.spell||'')?'frost':/грозов/i.test(r.spell||'')?'shock':/ядовит/i.test(r.spell||'')?'poison':/солнц/i.test(r.spell||'')?'heal':'magic';
     out.runes.push({x:r.x,y:r.y,kind:k,label:String(r.spell||'Руна').slice(0,80)});
   }
   return out;
 }
 const ns='http://www.w3.org/2000/svg',el=(name,attrs,parent)=>{const a=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v);if(parent)parent.append(a);return a;};
 const S=48,xy=p=>[(p.x+.5)*S,(p.y+.5)*S];let seq=0;
 const sprites=new Set(['fire','frost','shock','poison','magic','heal','ward','summon']);let preloaded=false;
 function preload(){if(preloaded)return;preloaded=true;for(const k of sprites){const i=new Image();i.src='img/scenes/fx/'+k+'.webp';}}
 const flying=new Set(['ranged','fire','frost','poison','magic']);
 const travelKind=e=>e.delivery==='ranged'?'ranged':e.delivery==='melee'||e.delivery==='area'?null:e.kind==='miss'&&['arrow','bolt'].includes(e.style)?'ranged':flying.has(e.kind)?e.kind:null;
 const different=(a,b)=>a&&b&&(a.x!==b.x||a.y!==b.y);
 const isPhysical=e=>e.delivery==='melee'||e.delivery==='ranged'||['melee','ranged','miss'].includes(e.kind);
 const isArrow=e=>travelKind(e)==='ranged';
 const styleFor=e=>physicalStyles.has(e.style)?e.style:isArrow(e)?'arrow':e.delivery==='melee'||e.kind==='melee'||e.kind==='pure'?'strike':null;
 const compact=()=>matchMedia('(max-width:760px), (pointer:coarse)').matches;
 // Synchronize the contact flash and target receipt with the existing source
 // gesture. Durations are purely visual and never participate in a turn.
 function cue(e){
   if(!different(e.source,e.target))return {launch:0,flight:0,impact:0};
   const style=styleFor(e),range=Math.hypot(e.source.x-e.target.x,e.source.y-e.target.y),travel=travelKind(e);
   if(travel){const launch=travel==='ranged'?(style==='bolt'?75:110):105,flight=Math.round(Math.min(410,Math.max(145,range*(travel==='ranged'?42:48))));return {launch,flight,impact:launch+flight};}
   if(isPhysical(e)||style){const contact=style==='crush'?205:style==='cleave'?195:style==='thrust'?145:style==='fist'?125:style==='double'?155:165;return {launch:0,flight:0,impact:contact};}
   if(e.kind==='shock'||e.kind==='pure')return {launch:105,flight:0,impact:185};
   return {launch:0,flight:0,impact:0};
 }
 // Kept under its old exported name for the scene's target-gesture callback.
 function travelDelay(e){return cue(e).impact;}
 const path=(host,d,attrs={})=>el('path',{d,fill:'none','stroke-linecap':'round','stroke-linejoin':'round',...attrs},host);
 function projectile(layer,event,color,light,timing){
   if(!timing.flight)return;
   const [a,b]=xy(event.source),target=xy(event.target),dx=target[0]-a,dy=target[1]-b,len=Math.hypot(dx,dy)||1;
   // A miss stops a little short and off-centre, still inside the visible
   // target cell. It must not suggest a hit or travel into hidden space.
   const miss=event.kind==='miss',x=target[0]-(miss?dx/len*13+dy/len*9:0),y=target[1]-(miss?dy/len*13-dx/len*9:0),angle=Math.atan2(y-b,x-a)*180/Math.PI;
   const travel=travelKind(event),style=styleFor(event),flight=el('g',{'data-fx-projectile':travel,'data-fx-flight-style':travel==='ranged'?(style==='bolt'?'bolt':'arrow'):travel,class:'fx-projectile'},layer);flight.style.setProperty('--from-x',a+'px');flight.style.setProperty('--from-y',b+'px');flight.style.setProperty('--to-x',x+'px');flight.style.setProperty('--to-y',y+'px');flight.style.setProperty('--travel',timing.flight+'ms');flight.style.setProperty('--launch',timing.launch+'ms');
   const art=el('g',{transform:'rotate('+angle+')'},flight);
   if(travel==='ranged'){
     const short=style==='bolt',tail=short?-13:-23,nose=short?11:15;
     el('path',{d:'M '+(tail-10)+' 0 L '+(nose-3)+' 0',stroke:light,'stroke-width':1.3,opacity:.32,fill:'none','stroke-linecap':'round'},art);
     path(art,'M '+tail+' 0 L '+(nose-4)+' 0',{stroke:short?'#aab0a7':'#9e7b4d','stroke-width':short?2.8:1.75});
     el('path',{d:'M '+(nose-7)+' -3.2 L '+nose+' 0 L '+(nose-7)+' 3.2 Z',fill:light,stroke:'#736b59','stroke-width':.45},art);
     el('path',{d:'M '+tail+' -3.6 L '+(tail+8)+' 0 L '+tail+' 3.6 L '+(tail+3)+' 0Z',fill:short?'#b8b2a1':'#e5d7bd'},art);
     if(!['ranged','miss','melee'].includes(event.kind))el('circle',{cx:nose-4,cy:0,r:3.5,fill:color,opacity:.8},art);
   }else if(travel==='fire'){
     el('path',{d:'M -34 0 Q -23 -10 -11 -4 Q -3 -12 7 -6 Q 19 0 7 6 Q -5 12 -12 4 Q -22 9 -34 0Z',fill:color,opacity:.76},art);
     el('path',{d:'M -16 0 Q -4 -6 5 -4 Q 13 0 5 4 Q -4 6 -16 0Z',fill:light,opacity:.94},art);
     for(const [cx,cy] of [[-26,-5],[-31,5],[-15,8]])el('circle',{cx,cy,r:1.4,fill:light,opacity:.8},art);
   }else if(travel==='frost'){
     path(art,'M -29 -5 L -9 -5 M -24 5 L -9 5 M -34 0 L -13 0',{stroke:color,'stroke-width':1.25,opacity:.68});
     el('path',{d:'M -13 0 L -4 -6 8 -4 16 0 8 4 -4 6 Z',fill:color,stroke:light,'stroke-width':1.2},art);
     path(art,'M -10 0 L 13 0 M -4 -5 L 3 0 -4 5',{stroke:light,'stroke-width':.65,opacity:.85});
   }else if(travel==='poison'){
     el('path',{d:'M -26 0 Q -14 -7 -3 -5 Q 11 -9 15 0 Q 10 8 -3 5 Q -15 7 -26 0Z',fill:color,opacity:.57},art);
     for(const [cx,cy,r] of [[7,0,6],[1,-3,3],[-13,3,2],[-20,-3,1.3]])el('circle',{cx,cy,r,fill:cx>=1?light:color,opacity:.8},art);
   }else{
     el('path',{d:'M -27 0 Q -12 -9 4 -6 Q 13 -4 15 0 Q 13 4 4 6 Q -12 9 -27 0Z',fill:color,opacity:.55},art);
     el('circle',{cx:6,cy:0,r:6.5,fill:color,opacity:.9},art);
     el('circle',{cx:6,cy:0,r:3,fill:light},art);
     path(art,'M -10 -7 Q 6 -12 12 0 Q 6 12 -10 7',{stroke:light,'stroke-width':1.15,opacity:.8});
   }
 }
 function physicalMark(inner,event,color,light){
   const miss=event.kind==='miss',style=miss&&['spell','area'].includes(event.delivery)?'spell':styleFor(event)||'strike',a=event.source?[event.target.x-event.source.x,event.target.y-event.source.y]:[1,0],angle=Math.atan2(a[1],a[0])*180/Math.PI;
   const g=el('g',{'data-fx-mark':miss?'miss-'+style:style,class:'fx-physical-mark',transform:'rotate('+angle+')'},inner);
   const accent={stroke:miss?'#bfc4bf':light,'stroke-width':miss?1.7:1.9,opacity:.92,class:'fx-streak'};
   if(miss){
     if(style==='spell'){el('circle',{r:22,fill:'none',stroke:'#c2b3d0','stroke-width':1.4,'stroke-dasharray':'3 6',class:'fx-streak'},g);path(g,'M -8 -2 L -3 -8 M 7 3 L 2 9',{...accent,'stroke-dasharray':'3 4'});}
     else if(!['arrow','bolt'].includes(style))path(g,'M -14 -18 Q 6 -15 18 -5 M -18 13 Q -5 22 15 12',{...accent,'stroke-dasharray':'4 5'});
     else path(g,'M -19 -12 L -1 -5',{...accent,'stroke-dasharray':'3 5'});
     return;
   }
   if(style==='cleave'){
     el('path',{d:'M -20 -21 Q 9 -25 24 -5 Q 20 18 -7 23 Q 12 2 -20 -21 Z',fill:color,opacity:.66,class:'fx-sweep'},g);
     path(g,'M -19 -20 Q 15 -18 23 -4 Q 19 16 -7 22',{...accent,'stroke-width':2.8});
     path(g,'M -14 -16 Q 8 -13 16 -3',{stroke:light,'stroke-width':1,opacity:.55,class:'fx-streak'});
   }else if(style==='slash'||style==='double'){
     const cut=(rotate=0,secondary=false)=>{const arc=el('g',{transform:'rotate('+rotate+')',class:'fx-sweep'+(secondary?' fx-secondary':'')},g);
       el('path',{d:'M -22 -12 Q 8 -25 21 -10 Q 13 8 -15 21 Q 0 6 8 -5 Q -2 -12 -22 -12Z',fill:color,opacity:.6},arc);
       path(arc,'M -22 -12 Q 9 -20 21 -10 Q 14 8 -15 20',{...accent,'stroke-width':2.4});
     };
     cut(style==='double'?-32:0);if(style==='double')cut(56,true);
   }else if(style==='thrust'){
     el('path',{d:'M -23 0 L -9 -4 13 -1 20 0 13 1 -9 4Z',fill:color,opacity:.68,class:'fx-thrust'},g);
     path(g,'M -24 0 L 20 0 M -20 -5 L -1 -2 M -20 5 L -1 2',{...accent,'stroke-width':1.7,class:'fx-thrust'});
     path(g,'M 13 -5 L 20 0 13 5',{stroke:light,'stroke-width':1.9,opacity:.9,class:'fx-streak'});
   }else if(style==='crush'||style==='fist'){
     const r=style==='crush'?18:12;
     el('circle',{r:r*.6,fill:color,opacity:.28,class:'fx-contact-flash'},g);
     el('circle',{r:r,fill:'none',stroke:light,'stroke-width':style==='crush'?2.9:1.75,class:'fx-shock-ring'},g);
     for(let i=0;i<5;i++){const a=i*Math.PI*2/5+.1;path(g,'M '+(Math.cos(a)*r*.58)+' '+(Math.sin(a)*r*.58)+' L '+(Math.cos(a)*r*1.25)+' '+(Math.sin(a)*r*1.25),{stroke:light,'stroke-width':style==='crush'?2:1,opacity:.8,class:'fx-streak'});}
   }else if(style==='arrow'||style==='bolt'){
     el('path',{d:'M -14 0 L -3 -2 9 0 -3 2Z',fill:color,opacity:.82,class:'fx-thrust'},g);
     path(g,'M -5 -8 L 2 -2 7 -5 M -5 8 L 2 2 7 5',{stroke:light,'stroke-width':1.5,class:'fx-streak'});
   }else{
     path(g,'M -16 -12 Q 3 -22 17 -8 Q 7 8 -14 16',{...accent,'stroke-width':2.3});
     path(g,'M -11 15 L 17 -6',{stroke:color,'stroke-width':2.6,class:'fx-streak',opacity:.8});
   }
 }
 function ritualMark(inner,kind,color,light){
   const g=el('g',{'data-fx-mark':kind,class:'fx-ritual-mark'},inner),stroke={stroke:light,'stroke-width':1.3,opacity:.85,class:'fx-streak'};
   if(kind==='frost'){
     for(let i=0;i<6;i++)path(g,'M 0 0 L 0 -22 M 0 -14 L -4 -18 M 0 -14 L 4 -18',{...stroke,transform:'rotate('+(i*60)+')'});
   }else if(kind==='fire'){
     for(let i=0;i<4;i++){const r=i*72;el('path',{d:'M -6 -16 Q -14 -31 -3 -30 Q -4 -23 7 -17 Q 4 -7 -6 -16Z',fill:color,opacity:.75,transform:'rotate('+r+')',class:'fx-flame'},g);}
   }else if(kind==='poison'){
     for(const [x,y,r] of [[-15,-9,4],[12,-12,3],[-12,12,2.7],[15,11,4.4]])el('circle',{cx:x,cy:y,r,fill:color,stroke:light,'stroke-width':.75,class:'fx-poison-bubble'},g);
   }else if(kind==='shock'){
     for(let i=0;i<4;i++)path(g,'M 1 -7 L -7 -13 2 -14 -1 -24',{...stroke,transform:'rotate('+(i*90)+')'});
   }else if(kind==='ward'){
     path(g,'M -23 -4 Q -22 -21 0 -24 Q 22 -21 23 -4 Q 18 17 0 25 Q -18 17 -23 -4 Z',{stroke:color,'stroke-width':2.2,opacity:.9,class:'fx-ward-mark'});
     path(g,'M -15 -3 Q -13 -14 0 -16 Q 13 -14 15 -3 Q 10 10 0 17 Q -10 10 -15 -3Z',{...stroke,'stroke-width':.9});
   }else if(kind==='heal'){
     for(let i=0;i<4;i++)el('path',{d:'M 0 -21 Q 8 -16 0 -4 Q -8 -16 0 -21Z',fill:light,opacity:.72,transform:'rotate('+(i*90)+')',class:'fx-rise'},g);
     path(g,'M -8 0 H8 M0 -8 V8',{stroke:light,'stroke-width':2,class:'fx-streak'});
   }else if(kind==='summon'||kind==='magic'){
     el('circle',{r:23,fill:'none',stroke:color,'stroke-width':1.2,'stroke-dasharray':'4 5',class:'fx-ritual-ring'},g);
     for(let i=0;i<4;i++)path(g,'M 0 -21 L 5 -14 0 -9 -5 -14Z',{...stroke,transform:'rotate('+(i*90+(kind==='summon'?45:0))+')'});
   }else if(kind==='control'){
     for(let i=0;i<3;i++)path(g,'M -20 -6 Q -10 -24 7 -15 Q 26 -6 15 13 Q 5 24 -9 16',{...stroke,transform:'rotate('+(i*120)+')'});
   }
 }
 function burst(layer,event){
   const [x,y]=xy(event.target),[color,light]=colors[event.kind],timing=cue(event),lifetime=timing.impact+1050,g=el('g',{'data-combat-fx':event.kind,'data-fx-index':String(event.i),class:'fx-event'},layer);
   g.style.setProperty('--fx-life',lifetime+'ms');
   const id='combat-glow-'+(++seq),defs=el('defs',{},g),grad=el('radialGradient',{id},defs);
   el('stop',{offset:'0%','stop-color':light,'stop-opacity':'.65'},grad);el('stop',{offset:'46%','stop-color':color,'stop-opacity':'.34'},grad);el('stop',{offset:'100%','stop-color':color,'stop-opacity':'0'},grad);
   if(timing.flight)projectile(g,event,color,light,timing);
   const inner=el('g',{transform:'translate('+x+' '+y+')',class:'fx-impact'},g);inner.style.setProperty('--impact-delay',timing.impact+'ms');
   const isMiss=event.kind==='miss',soft=['heal','ward','summon','control'].includes(event.kind),physical=isPhysical(event)||event.kind==='pure',physicalContact=physical&&event.delivery!=='area'&&event.delivery!=='spell';
   if(different(event.source,event.target)&&!['melee','ranged','area'].includes(event.delivery)&&['shock','pure'].includes(event.kind)){
     const [a,b]=xy(event.source),dx=x-a,dy=y-b,len=Math.hypot(dx,dy)||1,points=[[a,b]],jitter=[4,-2,7,-6,3,-8,2];
     if(event.kind==='shock'){
       for(let i=1;i<=7;i++){const j=jitter[(i-1+(event.i%7))%7],f=i/8;points.push([a+dx*f+dy/len*j,b+dy*f-dx/len*j]);}
     }
     points.push([x,y]);const d=points.map(([u,v],i)=>(i?'L':'M')+u+' '+v).join(' ');
     const ray=el('g',{'data-fx-ray':event.kind,class:'fx-ray-group'},g);ray.style.setProperty('--ray-delay',timing.launch+'ms');
     path(ray,d,{stroke:color,'stroke-width':event.kind==='shock'?4:2.8,opacity:.34,class:'fx-ray-glow'});
     path(ray,d,{stroke:light,'stroke-width':event.kind==='shock'?1.65:1.4,pathLength:1,class:'fx-ray'});
   }
   // Physical contacts use a compact glint, not the magical omnidirectional
   // burst. Elemental damage layered on a weapon adds its own mark.
   if(!isMiss){
     el('circle',{r:physicalContact?15:soft?28:25,fill:'url(#'+id+')',class:physicalContact?'fx-contact-flash':'fx-aura'},inner);
     if(!physicalContact&&soft)el('circle',{r:22,fill:'none',stroke:color,'stroke-width':1.9,class:'fx-ring'},inner);
   }
   if(physicalContact||isMiss)physicalMark(inner,event,color,light);
   if(!isMiss&&(!physicalContact||sprites.has(event.kind)))ritualMark(inner,event.kind,color,light);
   if(!isMiss){
     const n=compact()?(physicalContact?3:4):(physicalContact?5:7);
     for(let i=0;i<n;i++){const a=i*Math.PI*2/n+.25,r=soft?19:12+3*(i%3);
       const dot=el('circle',{cx:Math.cos(a)*r,cy:Math.sin(a)*r,r:physicalContact?1.3:1.75,fill:i%3===0?light:color,class:'fx-spark'},inner);
       dot.style.setProperty('--dx',Math.cos(a)*9+'px');dot.style.setProperty('--dy',Math.sin(a)*9+'px');
     }
   }
   if(sprites.has(event.kind)){
     const size=event.kind==='ward'?64:event.kind==='summon'?72:physicalContact?49:72;
     el('image',{href:'img/scenes/fx/'+event.kind+'.webp',x:-size/2,y:-size/2,width:size,height:size,class:'fx-sprite','data-fx-sprite':event.kind},inner);
   }
   const label=isMiss?'Промах':event.kind==='heal'&&event.amount!=null?'+'+event.amount:event.amount!=null?event.amount===0?'0':'−'+event.amount:({ward:'Оберег',control:'Эффект',summon:'Призыв'}[event.kind]||'');
   if(label){const t=el('text',{x:0,y:-25,'text-anchor':'middle',fill:light,class:'fx-label','data-fx-label':label},inner);t.textContent=label;}
   while(layer.children.length>8)layer.firstElementChild.remove();
   setTimeout(()=>g.remove(),lifetime+80);
 }
 function zonesRenderer(layer){
   let signature='';
   return {reset(){signature='';layer.replaceChildren();},update(grid,projection){
     if(!grid||!projection){this.reset();return;}
     layer.setAttribute('viewBox','0 0 '+grid.w*S+' '+grid.h*S);
     const sig=JSON.stringify(projection);if(sig===signature)return;signature=sig;layer.replaceChildren();
     for(const z of projection.zones||[]){
       const cells=(z.cells||[]).filter(p=>validPoint(grid,p));if(!cells.length||!colors[z.kind])continue;
       const [color,light]=colors[z.kind],g=el('g',{'data-spell-zone':z.kind,'data-zone-cells':String(cells.length),class:'fx-zone'},layer),def=el('title',{},g);def.textContent=z.label;
       const set=new Set(cells.map(p=>G().key(p.x,p.y))),fill=[],edge=[];
       const sorted=cells.slice().sort((a,b)=>a.y-b.y||a.x-b.x);
       // One coherent path rather than individual tinted square sprites.
       for(const p of sorted){const x=p.x*S,y=p.y*S;fill.push('M'+x+' '+y+'h'+S+'v'+S+'h-'+S+'z');
        for(const [dx,dy,x1,y1,x2,y2] of [[-1,0,x,y,x,y+S],[1,0,x+S,y,x+S,y+S],[0,-1,x,y,x+S,y],[0,1,x,y+S,x+S,y+S]])if(!set.has(G().key(p.x+dx,p.y+dy)))edge.push('M'+x1+' '+y1+'L'+x2+' '+y2);
       }
       const id='zone-paint-'+(++seq),defs=el('defs',{},g),grad=el('linearGradient',{id,x1:'10%',y1:'0%',x2:'90%',y2:'100%'},defs);
       el('stop',{offset:'0%','stop-color':color,'stop-opacity':z.wall?.36:.18},grad);el('stop',{offset:'48%','stop-color':light,'stop-opacity':z.wall?.20:.09},grad);el('stop',{offset:'100%','stop-color':color,'stop-opacity':z.wall?.34:.22},grad);
       el('path',{d:fill.join(' '),fill:'url(#'+id+')'},g);
       el('path',{d:edge.join(' '),fill:'none',stroke:'#0b1415','stroke-width':4,opacity:'.45'},g);
       el('path',{d:edge.join(' '),fill:'none',stroke:color,'stroke-width':2,opacity:'.9','stroke-linecap':'round'},g);
       el('path',{d:edge.join(' '),fill:'none',stroke:light,'stroke-width':.8,'stroke-dasharray':'5 11',opacity:'.85',class:'fx-zone-shimmer'},g);
       // Small runic motes only inside actual visible covered cells.
       const step=Math.max(1,Math.ceil(sorted.length/12));
       for(let i=0;i<sorted.length;i+=step){const [x,y]=xy(sorted[i]);el('path',{d:'M'+x+' '+(y-5)+'l3 5 -3 5 -3 -5z',fill:'none',stroke:light,opacity:'.65','stroke-width':1},g);}
     }
     for(const r of projection.runes||[]){if(!validPoint(grid,r)||!colors[r.kind])continue;const [x,y]=xy(r),[color,light]=colors[r.kind],g=el('g',{'data-spell-rune':r.kind,'data-rune-cell':G().key(r.x,r.y),transform:'translate('+x+' '+y+')'},layer),title=el('title',{},g);title.textContent=r.label;
       el('circle',{r:17,fill:color,opacity:'.16'},g);el('circle',{r:15,fill:'none',stroke:color,'stroke-width':2},g);el('circle',{r:12,fill:'none',stroke:light,'stroke-width':.8,'stroke-dasharray':'2 4'},g);
       el('path',{d:'M 0 -12 L 10 6 L -10 6 Z M 0 12 L 10 -6 L -10 -6 Z',fill:'none',stroke:light,'stroke-width':1.2,'stroke-linejoin':'round'},g);
     }
   }};
 }
 function tracker(layer,onEvent){
   let key='',cursor=null;return {
     reset(){key='';cursor=null;layer.replaceChildren();},
     update(identity,grid,projection){
       if(!grid||!projection){this.reset();return;}
       layer.setAttribute('viewBox','0 0 '+grid.w*S+' '+grid.h*S);preload();
       const n=Number(projection.count);
       if(key!==identity||cursor===null||!Number.isSafeInteger(n)||n<cursor){key=identity;cursor=Number.isSafeInteger(n)?n:0;layer.replaceChildren();return;}
       const previous=cursor;cursor=n;
       for(const event of (projection.events||[]).filter(e=>e.i>=previous&&e.i<n).slice(-8)){
         if(types.has(event.kind)&&validPoint(grid,event.target)){const safe={...event,...(!validPoint(grid,event.source)?{source:null,style:null}:{})};burst(layer,safe);onEvent?.(safe);}
       }
     }
   };
 }
 window.MareCombatFX={record,log,list,kind,project,tracker,travelDelay,equipmentStyle,zoneCells,projectZones,zonesRenderer};
})();
