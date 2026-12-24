// Atmosphere is an entirely visual layer. Master/session time and weather
// stay authoritative; animation never changes sight, loot, turns or HP.
(function(){
 const labels={clear:'Ясно',cloudy:'Облачно',rain:'Дождь',storm:'Гроза',fog:'Туман',snow:'Снег',blizzard:'Метель'};
 const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
 const outdoors=s=>s.dungeon?!!s.outdoor||s.surface==='dirt'&&!s.interior:!s.interior;
 const tint={cloudy:['#53606c',.16],rain:['#415764',.19],storm:['#263a4d',.29],fog:['#a6b0ad',.19],snow:['#a8c6df',.13],blizzard:['#b8cee1',.25]};
 function render(art,state,svg,S){
   const {scene,grid}=state,visible=state.fog?state.visible:null,weather=outdoors(scene)?state.weather||'clear':'clear';
   const period=state.lightPeriod||'День',sig=JSON.stringify([scene.id,weather,period,!!scene.art,[...visible||[]],grid.cells]),old=art.querySelector('[data-world-atmosphere]');
   if(old?.dataset.sig===sig){art.append(old);return;}
   old?.remove();const g=svg('g',{'data-world-atmosphere':weather},art);g.dataset.sig=sig;g.classList.add('world-atmosphere');
   const defs=svg('defs',{},g),clip=visible?svg('clipPath',{id:'atmosphere-visible'},defs):null;
   if(clip)for(const r of window.MareMapLighting.runs([...visible]))svg('rect',{x:r.x*S,y:r.y*S,width:r.w*S,height:S},clip);
   const inner=svg('g',clip?{'clip-path':'url(#atmosphere-visible)'}:{},g),w=grid.w*S,h=grid.h*S;
   const shade=tint[weather];if(shade)svg('rect',{width:w,height:h,fill:shade[0],opacity:shade[1],'data-weather-tint':weather},inner);
   const rng=(()=>{let seed=hash(scene.id+weather);return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};})();
   const wet=['rain','storm'].includes(weather),snow=['snow','blizzard'].includes(weather);
   if(wet||snow){
     const layer=svg('g',{'data-weather-particles':weather,class:'weather-particles '+(wet?'rainfall':'snowfall')},inner);
     // A modest world-space repeating pattern fills the viewport even
     // when zoomed into a massive city; the moving sparse sprites add depth.
     const pattern=svg('pattern',{id:'weather-pattern',patternUnits:'userSpaceOnUse',width:170,height:170},defs),density=weather==='storm'||weather==='blizzard'?28:17;
     for(let i=0;i<density;i++){const x=rng()*170,y=rng()*170;if(wet)svg('line',{x1:x,y1:y,x2:x-5-rng()*8,y2:y+12+rng()*14,stroke:'#b1c9df','stroke-width':.7+rng()*.7,opacity:.25+rng()*.22,class:'world-particle p'+i%4},pattern);else svg('circle',{cx:x,cy:y,r:1+rng()*1.7,fill:'#ecf5f8',opacity:.34+rng()*.35,class:'world-particle p'+i%4},pattern);}
     svg('rect',{width:w,height:h,fill:'url(#weather-pattern)'},layer);
     const cells=visible?[...visible].map(k=>k.split('_').map(Number)):null,n=Math.min(weather==='storm'||weather==='blizzard'?180:110,Math.max(30,(cells?.length||grid.w*grid.h)));
     for(let i=0;i<n;i++){
       let x,y;if(cells?.length){const p=cells[Math.floor(rng()*cells.length)];x=(p[0]+rng())*S;y=(p[1]+rng())*S;}else{x=rng()*w;y=rng()*h;}
       if(wet)svg('line',{x1:x,y1:y,x2:x-4-rng()*8,y2:y+12+rng()*14,stroke:'#b4cfdf','stroke-width':.85+rng(),opacity:.25+rng()*.30,class:'world-particle p'+i%4},layer);
       else svg('circle',{cx:x,cy:y,r:1+rng()*2.2,fill:'#ecf5f8',opacity:.28+rng()*.5,class:'world-particle p'+i%4},layer);
     }
     if(weather==='storm')svg('rect',{width:w,height:h,fill:'#d9e8ff',opacity:0,class:'storm-flash'},inner);
   }
   if(weather==='fog'||weather==='blizzard'){const fog=svg('g',{class:'weather-fog'},inner);for(let i=0;i<5;i++)svg('ellipse',{cx:rng()*w,cy:rng()*h,rx:w*(.20+rng()*.35),ry:h*.14,fill:'#c1cfce',opacity:.06},fog);}
   // Rooftop anchors are measured on the very assets used by the baked map.
   // No glow/smoke on absent or modified fallback roofs. These effects have
   // no light radius in GridCore and are fully clipped to visible cells.
   const anchors=scene.art&&outdoors(scene)?window.MareAmbientAnchors?.[scene.id]||[]:[];
   const dark=period==='Ночь'||period==='Вечер';
   const glow=svg('radialGradient',{id:'world-window-glow'},defs);
   for(const [offset,color,opacity] of [[0,'#ffb963',.62],[.35,'#ffc075',.32],[1,'#ff923f',0]])svg('stop',{offset,'stop-color':color,'stop-opacity':opacity},glow);
   let chimneys=0,windows=0;
   for(const [kind,x,y,scale] of anchors){
     if(visible&&!visible.has(Math.floor(x)+'_'+Math.floor(y)))continue;
     const cx=x*S,cy=y*S,r=Math.min(S*.24,Math.max(S*.09,scale*S*.042));
     if(kind==='smoke'&&chimneys++<20&&weather!=='blizzard'){
       const plume=svg('g',{'data-chimney-smoke':'true'},inner);
       for(let i=0;i<3;i++)svg('circle',{cx,cy:cy-i*3,r:r*(.72+i*.24),fill:weather==='rain'||weather==='storm'?'#aab0ad':'#bcb7ab',opacity:.23-i*.04,class:'roof-smoke p'+i},plume);
     }
     if(kind==='window'&&dark&&windows++<64){
       const g=svg('g',{'data-window-glow':'true',class:'window-glow'},inner);
       svg('circle',{cx,cy,r:r*2.7,fill:'url(#world-window-glow)'},g);
       svg('ellipse',{cx,cy,rx:Math.max(1.7,r*.55),ry:Math.max(1.3,r*.4),fill:'#fbd59a',opacity:period==='Ночь'?.84:.58},g);
     }
   }
   if(dark&&scene.art&&outdoors(scene)){
     for(const b of (scene.buildings||[]).filter(b=>b.roof!=='ship'&&['tavern','shop','smith','palace','chapel'].includes(b.kind)).slice(0,22)){
       const x=b.dx+.5,y=b.dy+.5;if(visible&&!visible.has(Math.floor(x)+'_'+Math.floor(y)))continue;
       svg('circle',{cx:x*S,cy:y*S,r:S*.47,fill:'url(#world-window-glow)','data-door-glow':'true',opacity:.66},inner);
     }
   }
   // Slow-moving cloud shadow and occasional drifting leaves are atmosphere
   // only, never interactive terrain. Cap the count for low-powered mobiles.
   if(outdoors(scene)&&!dark&&['clear','cloudy'].includes(weather)){
     const cloud=svg('radialGradient',{id:'world-cloud-shadow'},defs);
     svg('stop',{offset:0,'stop-color':'#263530','stop-opacity':.14},cloud);
     svg('stop',{offset:1,'stop-color':'#263530','stop-opacity':0},cloud);
     const layer=svg('g',{'data-cloud-shadow':'true',class:'cloud-shadow'},inner);
     for(let i=0;i<3;i++)svg('ellipse',{cx:w*(.2+i*.29),cy:h*(.21+i*.23),rx:w*.42,ry:h*.21,fill:'url(#world-cloud-shadow)'},layer);
   }
   if(outdoors(scene)&&!['ash','snow','winterhold','dawnstar','windhelm'].includes(scene.theme)&&['clear','cloudy'].includes(weather)){
     const trees=window.MareMapProps.create(scene).filter(p=>['birch','birch-red','tree','pine','gildergreen','shrub'].includes(p.type)&&(!visible||visible.has(p.x+'_'+p.y))).slice(0,16);
     for(const [i,p] of trees.entries()){
       const cx=(p.x+.5)*S,cy=(p.y+.5)*S;
       for(let j=0;j<2;j++)svg('ellipse',{cx:cx+j*6,cy:cy-j*4,rx:1.55,ry:.9,fill:scene.theme==='riften'?'#d4a348':'#9eae61',opacity:.42,class:'world-leaf p'+(i+j)%4,'data-drifting-leaf':'true'},inner);
     }
   }
   // Known water gets subtle ripples, and only visible fire sources emit
   // tiny ember/smoke effects. Decorations confer no mechanical vision.
   let waterCount=0;for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++)if(scene.rows[y]?.[x]==='W'&&(!visible||visible.has(x+'_'+y))&&hash(scene.id+x+'_'+y)%4===0&&waterCount++<180){
     svg('path',{d:'M'+(x*S+8)+' '+(y*S+19)+'q8 -3 16 0t16 0',fill:'none',stroke:'#c8e1de','stroke-width':1,opacity:.24,class:'world-ripple p'+(waterCount%4)},inner);
   }
   for(const p of window.MareMapProps.create(scene)){
     if(visible&&!visible.has(p.x+'_'+p.y))continue;
     if(!['forge','hearth','cooking-pot','campfire','brazier','smelter','lantern','ritual-altar'].includes(p.type))continue;
     const x=(p.x+.5)*S,y=(p.y+.5)*S;
     svg('circle',{cx:x,cy:y,r:7,fill:'#ffb651',opacity:.22,class:'world-flame'},inner);
     if(p.type!=='lantern'&&p.type!=='ritual-altar')for(let i=0;i<3;i++)svg('circle',{cx:x+i*2,cy:y-2-i*5,r:4+i,fill:'#8e9794',opacity:.10,class:'world-smoke p'+i},inner);
     if(['forge','hearth','campfire','brazier','smelter'].includes(p.type))for(let i=0;i<3;i++)svg('circle',{cx:x-3+i*3,cy:y-2,r:.9+i*.23,fill:'#ffd294',opacity:.7,class:'world-ember p'+i,'data-world-ember':'true'},inner);
   }
 }
 function paintWeather(c,s,data,w,h){if(!outdoors(s))return;const a=tint[data?.currentWeather];if(a){c.save();c.globalAlpha=a[1];c.fillStyle=a[0];c.fillRect(0,0,w,h);c.restore();}}
 function paintCity(c,s,data,w,h){
   if(!s.art||!outdoors(s))return;const period=Number.isInteger(data?.clockMinute)?window.GameClock.period(data.clockMinute):data?.timePeriod||'День',ambient=window.MareMapLighting.ambient(s,period);
   if(ambient){c.save();c.fillStyle='rgba('+ambient.rgb.join(',')+','+ambient.opacity+')';c.fillRect(0,0,w,h);c.restore();}
   paintWeather(c,s,data,w,h);
   if(!['Ночь','Вечер'].includes(period))return;
   const scale=w/s.w;for(const [kind,x,y,size] of window.MareAmbientAnchors?.[s.id]||[]){
     if(kind!=='window')continue;const cx=x*scale,cy=y*scale,r=Math.max(2,size*scale*.12);
     const g=c.createRadialGradient(cx,cy,0,cx,cy,r);
     g.addColorStop(0,'rgba(255,195,112,.70)');g.addColorStop(1,'rgba(255,150,60,0)');c.fillStyle=g;c.fillRect(cx-r,cy-r,r*2,r*2);
   }
 }
 window.MareMapAtmosphere={render,paintWeather,paintCity,labels,outdoors};
})();
