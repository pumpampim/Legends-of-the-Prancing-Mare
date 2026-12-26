/* Transient combat presentation. Existing committed combat-log events are
 * the only source; no new game action, resource write, roll or timer. */
(function(){
 'use strict';
 const G=()=>window.GridCore,types=new Set(['melee','ranged','fire','frost','shock','poison','magic','pure','miss','heal','ward','control','summon']);
 const colors={melee:['#e8c19a','#fff2c9'],ranged:['#e0c591','#fff0bc'],fire:['#ff8434','#fff0a0'],frost:['#81d8ff','#e1faff'],shock:['#a4a8ff','#f4e3ff'],poison:['#93bd4b','#ddf8a5'],magic:['#c895ed','#f5e1ff'],pure:['#eee0d5','#fff5dc'],miss:['#c9c4b8','#f2eee7'],heal:['#f5d477','#fff8c4'],ward:['#86cce9','#e9faff'],control:['#b9a2ff','#f3e7ff'],summon:['#af92e3','#e5d8ff']};
 const deliveries=new Set(['melee','ranged','spell','area']);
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
     out.events.push({i,kind:v.kind,target,...(deliveries.has(v.delivery)?{delivery:v.delivery}:{}),...(source&&safeLine(g,source,target,visible)?{source}:{}),...(amount===undefined?{}:{amount})});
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
 const travelKind=e=>e.delivery==='ranged'?'ranged':e.delivery==='melee'||e.delivery==='area'?null:flying.has(e.kind)?e.kind:null;
 function travelDelay(event){return event.source&&travelKind(event)&&(event.source.x!==event.target.x||event.source.y!==event.target.y)?Math.min(390,Math.max(145,Math.hypot(event.source.x-event.target.x,event.source.y-event.target.y)*50)):0;}
 function projectile(layer,event,color,light,delay){
   if(!delay)return;
   const [a,b]=xy(event.source),[x,y]=xy(event.target),angle=Math.atan2(y-b,x-a)*180/Math.PI;
   const travel=travelKind(event),flight=el('g',{'data-fx-projectile':travel,class:'fx-projectile'},layer);flight.style.setProperty('--from-x',a+'px');flight.style.setProperty('--from-y',b+'px');flight.style.setProperty('--to-x',x+'px');flight.style.setProperty('--to-y',y+'px');flight.style.setProperty('--travel',delay+'ms');
   const arrow=el('g',{transform:'rotate('+angle+')'},flight);
   if(travel==='ranged'){
     el('path',{d:'M -22 0 L 10 0',stroke:'#9a7548','stroke-width':2,'stroke-linecap':'round'},arrow);
     el('path',{d:'M 10 -3 L 16 0 L 10 3Z',fill:light,stroke:'#736b59','stroke-width':.5},arrow);
     el('path',{d:'M -22 -3 L -14 0 -22 3 -18 0Z',fill:'#e5d7bd'},arrow);
   }else{
     const trail=el('path',{d:'M -29 0 Q -13 -9 0 -5 Q 11 -3 13 0 Q 11 3 0 5 Q -13 9 -29 0Z',fill:color,opacity:.58},arrow);
     el('ellipse',{cx:3,cy:0,rx:10,ry:7,fill:color,opacity:.85},arrow);el('ellipse',{cx:5,cy:0,rx:5,ry:4,fill:light},arrow);
     if(event.kind==='frost')el('path',{d:'M -9 0 L 1 -6 12 0 1 6Z',fill:light,stroke:color,'stroke-width':1},arrow);
     if(event.kind==='poison')for(let i=0;i<3;i++)el('circle',{cx:-16-i*5,cy:(i%2?1:-1)*3,r:2,fill:color,opacity:.7},arrow);
   }
 }
 function burst(layer,event){
   const [x,y]=xy(event.target),[color,light]=colors[event.kind],g=el('g',{'data-combat-fx':event.kind,'data-fx-index':String(event.i),class:'fx-event'},layer);
   const id='combat-glow-'+(++seq),defs=el('defs',{},g),grad=el('radialGradient',{id},defs);
   el('stop',{offset:'0%', 'stop-color':light,'stop-opacity':'.76'},grad);el('stop',{offset:'48%', 'stop-color':color,'stop-opacity':'.46'},grad);el('stop',{offset:'100%', 'stop-color':color,'stop-opacity':'0'},grad);
   const delay=travelDelay(event);if(delay)projectile(g,event,color,light,delay);
   const inner=el('g',{transform:'translate('+x+' '+y+')',class:'fx-impact'},g);inner.style.setProperty('--impact-delay',delay+'ms');
   const isMiss=event.kind==='miss',soft=['heal','ward','summon','control'].includes(event.kind),physical=['melee','ranged','pure','miss'].includes(event.kind);
   if(event.source&&!['melee','ranged','area'].includes(event.delivery)&&['shock','pure'].includes(event.kind)){
     const [a,b]=xy(event.source);if(a!==x||b!==y){
       let path='M '+a+' '+b+' L '+x+' '+y;
       if(event.kind==='shock'){
         const dx=x-a,dy=y-b,len=Math.hypot(dx,dy)||1,points=[[a,b]],jitter=[5,-3,9,-7,4,-10,2];
         for(let i=1;i<=7;i++){const j=jitter[(i-1+(event.i%7))%7],f=i/8;points.push([a+dx*f+dy/len*j,b+dy*f-dx/len*j]);}
         points.push([x,y]);path=points.map(([u,v],i)=>(i?'L':'M')+u+' '+v).join(' ');
         for(const i of [2,5]){const [u,v]=points[i],side=i===2?1:-1;const branch='M'+u+' '+v+' L'+(u+dx*.045+dy/len*side*9)+' '+(v+dy*.045-dx/len*side*9)+' L'+(u+dx*.11+dy/len*side*13)+' '+(v+dy*.11-dx/len*side*13);
           el('path',{d:branch,stroke:light,'stroke-width':.85,fill:'none',opacity:.8,class:'fx-ray-glow'},g);
         }
       }
       el('path',{d:path,stroke:color,'stroke-width':event.kind==='ranged'?2:5,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none',opacity:'.35',class:'fx-ray-glow'},g);
       el('path',{d:path,stroke:light,'stroke-width':event.kind==='ranged'?1.4:2.1,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none',pathLength:'1',class:'fx-ray'},g);
     }
   }
   if(!isMiss){
     el('circle',{r:soft?30:28,fill:'url(#'+id+')',class:'fx-aura'},inner);
     el('circle',{r:soft?23:16,fill:'none',stroke:color,'stroke-width':soft?2.3:1.6,class:'fx-ring'},inner);
   }
   if(event.kind==='control'){
     for(let i=0;i<3;i++)el('path',{d:'M -20 -6 Q -10 -24 7 -15 Q 26 -6 15 13 Q 5 24 -9 16',stroke:light,'stroke-width':1.6,fill:'none',transform:'rotate('+(i*120)+')',class:'fx-cut'},inner);
   }
   if(event.delivery==='melee'||event.kind==='melee'||event.kind==='pure'){el('path',{d:'M -22 9 Q -2 -23 20 -13 M -13 16 Q 5 -11 23 -6',stroke:light,'stroke-width':'3.3','stroke-linecap':'round',fill:'none',class:'fx-cut'},inner);}
   if(!isMiss)for(let i=0;i<(physical?5:9);i++){
     const a=i*Math.PI*2/(physical?5:9)+.25,r=soft?19:15+3*(i%3);
     const dot=el('circle',{cx:Math.cos(a)*r,cy:Math.sin(a)*r,r:physical?1.4:2,fill:i%3===0?light:color,class:'fx-spark'},inner);
     dot.style.setProperty('--dx',Math.cos(a)*8+'px');dot.style.setProperty('--dy',Math.sin(a)*8+'px');
   }
   if(sprites.has(event.kind)){
     const size=event.kind==='ward'?64:event.kind==='summon'?74:82;
     el('image',{href:'img/scenes/fx/'+event.kind+'.webp',x:-size/2,y:-size/2,width:size,height:size,class:'fx-sprite','data-fx-sprite':event.kind},inner);
   }
   const label=isMiss?'Промах':event.kind==='heal'&&event.amount!=null?'+'+event.amount:event.amount!=null?event.amount===0?'0':'−'+event.amount:({ward:'Оберег',control:'Эффект',summon:'Призыв'}[event.kind]||'');
   if(label){const t=el('text',{x:0,y:-23,'text-anchor':'middle',fill:light,class:'fx-label','data-fx-label':label},inner);t.textContent=label;}
   while(layer.children.length>8)layer.firstElementChild.remove();
   setTimeout(()=>g.remove(),1150+delay);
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
         if(types.has(event.kind)&&validPoint(grid,event.target)){const safe={...event,...(!validPoint(grid,event.source)?{source:null}:{})};burst(layer,safe);onEvent?.(safe);}
       }
     }
   };
 }
 window.MareCombatFX={record,log,list,kind,project,tracker,travelDelay,zoneCells,projectZones,zonesRenderer};
})();
