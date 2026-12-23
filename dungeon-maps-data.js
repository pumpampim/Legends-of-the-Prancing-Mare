// Named, original tactical adaptations. Stable preset IDs, no enemy/loot
// changes. Full floor plan is never passed to a fog-limited player.
(function(){
 const G=window.GridCore,D=window.MareSceneData,catalog=window.MareWorldMapCatalog||[],cached=new Map();
 const canon=window.MareDungeonCanonicalProfiles||{};
 const hash=s=>{let h=2166136261;for(const c of s){h=Math.imul(h^c.charCodeAt(0),16777619);}return h>>>0;};
 const rockTheme=new Set(['cave','mine','ice','ash']);
 function infer(rec){
   const f=new Set(rec.features||[]),c=rec.category.toLowerCase(),name=rec.name.toLowerCase();
   if(/подъ[её]мник/.test(name))return 'lift';
   if(/камни.*(судьб|хранител|стихий)|камен[ьи] судьб/.test(c)||/камень (ритуала|тени|солнца|башни|любовника|змея|земли|воды|ветра|зверя|дерева)/.test(name))return 'stone';
   if(/логова дракон|драконьи захорон/.test(c))return 'dragon';
   if(/лагеря великанов/.test(c))return 'giant';
   if(/корабл|пристан|доки/.test(c))return 'ship';
   if(/маяк/.test(c))return 'lighthouse';
   if(/башн/.test(c))return 'tower';
   if(/хижин/.test(c)&&!f.has('cave')&&!f.has('large'))return 'hut';
   if(/ферма|лесопил/.test(c))return 'farm';
   if(/рощ|полян|достопримечательн|святилища/.test(c))return 'landmark';
   if(/лагер/.test(c)&&!f.has('shaft')&&!f.has('cave'))return 'camp';
   if(/шахт/.test(c)||f.has('shaft')&&/лагер|шахта|рудник/.test(name))return 'mine';
   if(/двемер/.test(c))return 'dwemer';
   if(/нордские руины|храмы/.test(c))return 'crypt';
   if(/форты|руины|убежища/.test(c))return f.has('cave')&&f.has('small')?'cave':'fort';
   return (f.has('single')||f.has('small')&&!f.has('large'))&&(rec.sectionCount||0)<=1?'den':'cave';
 }
 function defaultPlan(rec,rnd){
   const mode=infer(rec),f=new Set(rec.features||[]),large=f.has('large')||rec.sectionCount>=3,small=f.has('small'),ice=rec.ice||f.has('icy'),ash=rec.ash&&rec.hold==='Схолстейм';
   const surface=ice?'snow':'dirt',outdoor=['stone','dragon','giant','ship','landmark','camp','farm'].includes(mode);
   let theme=mode==='crypt'?'crypt':mode==='dwemer'||mode==='lift'?'dwemer':mode==='mine'?'mine':mode==='fort'||mode==='tower'||mode==='lighthouse'?'fort':ice?'ice':ash?'ash':outdoor?'wild':'cave';
   let w=outdoor?34:mode==='den'||mode==='hut'?20:mode==='lift'?17:large?48:32,h=outdoor?30:mode==='den'||mode==='hut'?18:mode==='lift'?17:large?52:34;
   w+=rnd(5);h+=rnd(5);
   const cx=Math.floor(w/2),cy=Math.floor(h/2),n=[],e=[];
   const node=(id,label,x,y,rx,ry,shape='oval',tags=[])=>n.push([id,label,Math.max(rx+2,Math.min(w-rx-3,Math.round(x))),Math.max(ry+2,Math.min(h-ry-3,Math.round(y))),rx,ry,shape,tags]);
   const link=(a,b)=>e.push([a,b]);
   const entry=(x=cx,y=h-4)=>node('entry','Вход',x,y,2,2,outdoor?'oval':['crypt','fort','dwemer'].includes(theme)?'box':'oval');
   const end=(x=cx,y=5,tags=[],r=4,shape='oval')=>node('encounter','Основная зона',x,y,r,Math.min(4,r),shape,tags);
   const extras=[];
   // Each landscape has its own topology. Explicitly small lairs and
   // landmarks are not expanded into sprawling generic corridor puzzles.
   if(mode==='den'){
    entry();node('den','Пещера',cx-2,cy,6,4,'oval',f.has('water')?['water']:['bones']);end(cx+2,5,f.has('shaft')?['ore']:['bones'],3);link('entry','den');link('den','encounter');
   }else if(mode==='hut'){
    theme='fort';entry();end(cx,cy,f.has('forge')?['forge','bed']:['bed','fire'],5,'box');link('entry','encounter');
   }else if(mode==='lift'){
    entry();end(cx,cy,['gear','lift'],4,'box');link('entry','encounter');
   }else if(mode==='tower'||mode==='lighthouse'){
    entry();node('base','Нижняя площадка',cx,cy+3,5,4,'box',['fire']);end(cx,cy-5,['stairs',...(mode==='lighthouse'?['fire']:['tower'])],4,'oval');link('entry','base');link('base','encounter');
   }else if(mode==='stone'||mode==='landmark'||mode==='dragon'){
    entry();const tags=[mode==='dragon'?'wordwall':mode==='stone'?'statue':'altar'];if(f.has('stairs')||mode==='dragon')tags.push('stairs');if(f.has('water'))tags.push('water');end(cx,cy-3,tags,mode==='dragon'?7:5);link('entry','encounter');
   }else if(mode==='giant'||mode==='camp'||mode==='farm'){
    entry();end(cx,cy-1,['fire',mode==='farm'?'crop':'bed'],7);link('entry','encounter');
    if(f.has('water')||rec.water){node('pool','Берег водоёма',w-8,cy-5,4,3,'oval',['water']);link('encounter','pool');}
    if(f.has('tower')||rec.tower){node('watch','Сторожевая площадка',6,cy-5,3,3,'box',['tower']);link('encounter','watch');}
    if(f.has('cave')){node('cave-mouth','Устье пещеры',cx,5,4,3,'oval',['bones']);link('encounter','cave-mouth');}
    if(mode==='farm'){node('farmstead','Двор',6,cy+3,4,3,'box',['bed']);link('encounter','farmstead');}
   }else if(mode==='ship'){
    entry(6,h-5);node('shore','Берег или причал',10,cy,5,4,'oval',['water','bridge']);node('deck','Палуба',cx+5,cy+3,4,7,'box',['bed']);end(cx+5,5,['crates'],4,'box');link('entry','shore');link('shore','deck');link('deck','encounter');
   }else if(mode==='mine'){
    entry(8,h-4);node('works','Основная выработка',12,cy+5,5,4,'oval',['ore']);node('vein-a','Боковая жила',5,cy-2,3,3,'oval',['ore']);node('vein-b','Вторая выработка',w-7,cy+3,4,3,'oval',['ore']);end(cx,7,[f.has('forge')?'forge':'ore',...(f.has('water')?['water','bridge']:[])],5);
    link('entry','works');link('works','vein-a');link('works','vein-b');link('works','encounter');if(f.has('bridge'))link('vein-b','encounter');
    if(f.has('prison')){node('prison','Клетки',w-7,8,3,3,'box',['prison']);link('encounter','prison');}
   }else if(mode==='fort'){
    entry();node('court','Караульный двор',cx,cy+4,7,5,'box',['fire']);node('barracks','Казармы',6,cy+1,4,4,'box',['bed']);node('store','Кладовая',w-7,cy+1,4,4,'box',['crates']);end(cx,7,[f.has('forge')?'forge':'bed'],5,'box');
    link('entry','court');link('court','barracks');link('court','store');link('court','encounter');
    if(large||f.has('prison')){node('prison','Нижние камеры',w-8,7,4,3,'box',['prison']);link('store','prison');}
   }else if(mode==='crypt'||mode==='dwemer'){
    const box='box';entry();node('ante','Входная галерея',cx,h-11,6,3,box,mode==='crypt'?['tombs']:['gear']);node('west','Боковой зал',Math.floor(w*.24),cy+1,5,4,box,mode==='crypt'?['tombs']:['pipes']);node('east','Вторая галерея',Math.floor(w*.75),cy+1,5,4,box,f.has('laboratory')?['laboratory']:mode==='crypt'?['tombs']:['gear']);
    node('central',f.has('puzzle')?'Зал головоломки':'Главный зал',cx,cy-5,6,4,box,f.has('puzzle')?['pillars']:mode==='crypt'?['altar']:['gear']);
    end(cx,5,[mode==='crypt'?'tombs':'gear',...(f.has('wordwall')?['wordwall']:[]),...(f.has('altar')?['altar']:[])],6,box);
    link('entry','ante');link('ante','west');link('ante','east');link('west','central');link('central','encounter');
    if(large||f.has('exit')||f.has('secret'))link('east','encounter');else link('east','central');
    if(large){node('depth','Глубинный зал',Math.floor(w*.23),10,5,4,mode==='crypt'?'box':'oval',[mode==='crypt'?'tombs':'gear']);link('west','depth');link('depth','encounter');}
   }else{
    entry(cx-5,h-4);node('first','Входная пещера',cx-5,cy+6,5,4,'oval',['bones']);
    const style=rnd(3);
    node('wide','Большой грот',style===0?cx+5:cx,cy,7,5,'oval',f.has('water')?['water','bridge']:['bones']);
    node('side','Боковая пещера',style===0?6:w-7,cy-3,4,3,'oval',f.has('laboratory')?['laboratory']:['bones']);
    end(style===1?cx-5:cx+4,5,[f.has('altar')?'altar':f.has('forge')?'forge':'bones'],5);
    link('entry','first');link('first','wide');link('wide','side');link('wide','encounter');if(large||f.has('exit')||style===2)link('side','encounter');
    if(large){node('deep','Глубокая пещера',7,8,4,4,'oval',f.has('waterfall')?['water']:['bones']);link('first','deep');link('deep','encounter');}
   }
   for(const [flag,tag] of [['forge','forge'],['laboratory','laboratory'],['altar','altar'],['wordwall','wordwall'],['stairs','stairs'],['gate','pillars'],['statue','statue'],['puzzle','pillars'],['waterfall','water'],['bridge','bridge'],['shaft','ore'],['hearth','fire']]){
     if(f.has(flag)&&!n.some(a=>a[7]?.includes(tag))) {const t=n.find(a=>a[0]==='encounter')||n[n.length-1];t[7].push(tag);}
   }
   if((f.has('secret')||f.has('exit'))&&!outdoor&&!['den','hut','lift'].includes(mode)&&!n.some(a=>a[0]==='exit')){
      node('exit','Боковой выход',w-5,h-7,2,2,'oval');link('encounter','exit');
   }
   // Deterministic plan variation around the original topological graph.
   // Keep major landmarks and size; only local room spacing varies.
   for(const a of n)if(!['entry','encounter'].includes(a[0])){
    a[2]=Math.max(a[4]+2,Math.min(w-a[4]-3,a[2]+rnd(5)-2));a[3]=Math.max(a[5]+2,Math.min(h-a[5]-3,a[3]+rnd(5)-2));
   }
   return {theme,size:[w,h],nodes:n,edges:e,outdoor,surface:outdoor?(theme==='ice'?'snow':'dirt'):'stone',layoutKind:mode};
 }
 function make(id){
   if(cached.has(id))return cached.get(id);
   const rec=catalog.find(c=>'dungeon-'+c.id===id);if(!rec)return null;
   let seed=hash(rec.id);const rnd=n=>{let t=seed=(seed+0x6D2B79F5)>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)%n;};
   const plan=canon[rec.id]||defaultPlan(rec,rnd),[W,H]=plan.size,theme=plan.theme;
   const outside=!!plan.outdoor,base=outside?(plan.layoutKind==='ship'?'W':'g'):'c',rows=Array.from({length:H},()=>Array(W).fill(base));
   const s={id,name:rec.name,subtitle:rec.hold+' · '+rec.category+' · '+(plan.source?'адаптация по атласу Skyrim':'адаптация по описанию места'),hold:rec.hold,category:rec.category,dungeon:true,outdoor:outside,interior:!outside,theme,w:W,h:H,surface:plan.surface||'stone',entry:'entry',speedFt:30,rows,points:[],portals:[],buildings:[],featureProps:[],layoutKind:plan.layoutKind||'atlas',layoutSource:plan.source||'project-description',sections:plan.sections||[],layoutRevision:2};
   const put=(x,y,ch)=>{if(x>0&&y>0&&x<W-1&&y<H-1)rows[y][x]=ch;};
   const disk=(x,y,rx,ry,ch,shape='oval')=>{for(let j=y-ry;j<=y+ry;j++)for(let i=x-rx;i<=x+rx;i++)if(shape==='box'||Math.pow((i-x)/Math.max(1,rx),2)+Math.pow((j-y)/Math.max(1,ry),2)<=1.05)put(i,j,ch);};
   const nodes=new Map(plan.nodes.map(a=>[a[0],{id:a[0],name:a[1],x:a[2],y:a[3],rx:a[4],ry:a[5],shape:a[6],tags:a[7]||[]}]));
   const detailed={'auto-1gp7eri':'bleak-falls','auto-14nlua8':'mzulft'}[rec.id];
   if(detailed){s.detailArt='img/scenes/dungeons/'+detailed+'.webp';s.artRooms=[...nodes.values()];}
   if(outside)for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(x===0||y===0||x===W-1||y===H-1)rows[y][x]='o';
   const path=(a,b,r=1,ch='.',organic=rockTheme.has(theme))=>{
      const dx=b.x-a.x,dy=b.y-a.y,n=Math.max(1,Math.abs(dx),Math.abs(dy))*2;
      if(organic||outside){const bend=Math.min(3,Math.hypot(dx,dy)*.20)*(hash(rec.id+a.id+b.id)%2?1:-1);for(let i=0;i<=n;i++){const t=i/n,wiggle=Math.sin(t*Math.PI)*bend;const x=Math.round(a.x+dx*t+wiggle*dy/Math.max(1,Math.hypot(dx,dy))),y=Math.round(a.y+dy*t-wiggle*dx/Math.max(1,Math.hypot(dx,dy)));disk(x,y,r,r,ch);}}
      else {const horizontal=hash(rec.id+a.id+b.id)%2===0,m=horizontal?{x:b.x,y:a.y}:{x:a.x,y:b.y};for(const [p,q] of [[a,m],[m,b]]){const k=Math.max(1,Math.abs(q.x-p.x),Math.abs(q.y-p.y));for(let i=0;i<=k;i++)disk(Math.round(p.x+(q.x-p.x)*i/k),Math.round(p.y+(q.y-p.y)*i/k),r,r,ch,'box');}}
   };
   for(const [a,b] of plan.edges){const from=nodes.get(a),to=nodes.get(b);if(from&&to)path(from,to,1,outside?'d':'.');}
   for(const v of nodes.values()){disk(v.x,v.y,v.rx,v.ry,plan.layoutKind==='ship'&&['deck','encounter'].includes(v.id)?'k':'.',v.shape);s.points.push({id:v.id,name:v.name,x:v.x,y:v.y});}
   // Architecture uses masonry only at the exposed edge of cut stone rooms.
   if(!outside&&['crypt','fort','dwemer'].includes(theme)){
     const old=rows.map(r=>r.slice());for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(old[y][x]==='c'&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>old[y+dy][x+dx]==='.'))rows[y][x]='#';
     for(const [a,b] of plan.edges){const p=nodes.get(a),q=nodes.get(b);if(!p||!q)continue;const dx=Math.sign(q.x-p.x),dy=Math.sign(q.y-p.y),x=p.x+(dx?dx*(p.rx+1):0),y=p.y+(!dx?dy*(p.ry+1):0);if(rows[y]?.[x]==='.')put(x,y,'O');}
   }
   const feature=(v,tag,index)=>{
      const isDecor=['bones','web'].includes(tag);
      const points=s.points.map(p=>p.x+'_'+p.y),blocked=new Set(s.featureProps.flatMap(p=>p.cells.map(c=>c.x+'_'+c.y)));
      const free=(x,y)=>rows[y]?.[x]==='.'&&!points.includes(x+'_'+y)&&!blocked.has(x+'_'+y);
      const candidates=[];for(let y=v.y-v.ry;y<=v.y+v.ry;y++)for(let x=v.x-v.rx;x<=v.x+v.rx;x++)if(free(x,y)&&Math.abs(x-v.x)+Math.abs(y-v.y)>1)candidates.push({x,y,score:Math.abs(x-v.x)+Math.abs(y-v.y)+hash(rec.id+tag+x+'_'+y)%17/20});
      candidates.sort((a,b)=>b.score-a.score);let p=candidates[index%Math.max(1,candidates.length)];if(!p)return;
      if(tag==='water'){
        // Water is shaped like a short natural channel when the room
        // includes a bridge. A later bridge spans those very water cells.
        const paired=v.tags.includes('bridge'),x=v.x+Math.max(1,Math.floor(v.rx/3)),y=v.y-1;
        const center=paired?{x,y}:p;v.waterCenter=center;
        for(let dy=-1;dy<=1;dy++)for(let dx=-(paired?2:1);dx<=(paired?2:1);dx++)if(free(center.x+dx,center.y+dy))put(center.x+dx,center.y+dy,'W');
      }else if(tag==='bridge'){
        const center=v.waterCenter||p;
        for(let i=-2;i<=2;i++)if(rows[center.y+i]?.[center.x]==='W'||rows[center.y+i]?.[center.x]==='.')put(center.x,center.y+i,'k');
      }else if(tag==='stairs'){put(p.x,p.y,'s');}
      else if(tag==='crop'){put(p.x,p.y,'f');}
      else{
       const types={fire:'campfire',forge:'forge',tombs:'sarcophagus-closed',bones:'bones',web:'web',ore:'ore-vein',gear:'dwemer-gear',pipes:'dwemer-pipes',bed:'bedroll',crates:'crates',prison:'prison-cage',pit:'chains',pillars:'puzzle-pillar',wordwall:'word-wall',statue:'statue',altar:'ritual-altar',oculory:'oculory',lift:'dwemer-gear',tower:'pillar-nord',ice:'ice-crystals',laboratory:'alchemy',bar:'bar'};
       const prop=types[tag];if(!prop)return;
       const char=isDecor?'.':tag==='fire'||tag==='forge'?'F':tag==='ore'?'R':'Q';
       function stamp(at,offsets){
         if(!free(at.x,at.y))return;
         const cells=[{x:at.x,y:at.y}];for(const [dx,dy] of offsets){const x=at.x+dx,y=at.y+dy;if(free(x,y))cells.push({x,y});}
         for(const c of cells){put(c.x,c.y,char);blocked.add(c.x+'_'+c.y);}
         const x=Math.min(...cells.map(c=>c.x)),y=Math.min(...cells.map(c=>c.y)),w=Math.max(...cells.map(c=>c.x))-x+1,h=Math.max(...cells.map(c=>c.y))-y+1;
         s.featureProps.push({x,y,w,h,cells,type:prop,char,...(isDecor?{decor:true,scale:.7}:{})});
       }
       if(tag==='wordwall'){
         p=candidates.find(c=>[-2,-1,1,2].every(dx=>free(c.x+dx,c.y)))||p;
         stamp(p,[[-2,0],[-1,0],[1,0],[2,0]]);
       }else if(tag==='oculory'){
         p=candidates.find(c=>[[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]].every(([dx,dy])=>free(c.x+dx,c.y+dy)))||p;
         stamp(p,[[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]);
       }else if(['tombs','pillars','gear','ore','web','bones','prison'].includes(tag)){
         const count=tag==='tombs'?Math.min(5,Math.max(2,Math.floor(v.rx/2))):tag==='pillars'?3:tag==='ore'||tag==='prison'?3:2,used=[];
         for(let i=0;i<count;i++){
           const p=candidates.find(c=>free(c.x,c.y)&&used.every(q=>Math.max(Math.abs(q.x-c.x),Math.abs(q.y-c.y))>=3));if(!p)break;
           used.push(p);stamp(p,tag==='tombs'?[[0,1]]:[]);
         }
       }else stamp(p,tag==='altar'?[[1,0],[0,1],[1,1]]:[]);
      }
   };
   for(const v of nodes.values())v.tags.forEach((tag,i)=>feature(v,tag,i));
   if(outside){
     for(let i=0;i<Math.floor(W*H/24);i++){const x=2+rnd(W-4),y=2+rnd(H-4);if(rows[y][x]==='g'&&!s.points.some(p=>Math.max(Math.abs(p.x-x),Math.abs(p.y-y))<=2))put(x,y,theme==='ice'||theme==='ash'?'R':rnd(3)?'p':'R');}
   }
   // Ensure the landmarks remain walkable and the entire graph is connected
   // after visual objects. No automatic trap/lock, loot or enemy changes.
   for(const p of s.points)put(p.x,p.y,'.');
   s.rows=rows.map(r=>r.join(''));
   let grid=D.makeGrid(s).grid;
   const entry=s.points.find(p=>p.id==='entry'),end=s.points.find(p=>p.id==='encounter');
   for(const p of s.points){if(G.pathFeet(grid,entry,p,null,W*H*5)===null){path(entry,p,1,'.',true);s.rows=rows.map(r=>r.join(''));grid=D.makeGrid(s).grid;}}
   s.featureProps=s.featureProps.filter(p=>p.cells.every(c=>s.rows[c.y]?.[c.x]===p.char));
   if(G.pathFeet(grid,entry,end,null,W*H*5)===null)throw Error('Разорван маршрут '+s.name);
   cached.set(id,s);return s;
 }
 const list=catalog.map(c=>({id:'dungeon-'+c.id,presetId:c.id,name:c.name,hold:c.hold,category:c.category,citySceneId:c.citySceneId,pointId:c.pointId}));
 function byPreset(id){return make('dungeon-'+id);}
 function get(id){return D.scenes.find(s=>s.id===id)||make(id);}
 function audit(){const errors=[],ids=new Set();for(const d of list){if(ids.has(d.id))errors.push(d.id+' duplicate');ids.add(d.id);try{const s=make(d.id),{grid,entry}=D.makeGrid(s);for(const p of s.points)if(!G.passable(grid,p.x,p.y)||G.pathFeet(grid,entry,p,null,grid.w*grid.h*5)===null)errors.push(d.id+' '+p.id);}catch(e){errors.push(d.id+' '+e.message);}}return errors;}
 const linked=(sceneId,pointId)=>list.find(d=>d.citySceneId===sceneId&&d.pointId===pointId)||null;
 window.MareDungeonMaps={list,make,get,byPreset,linked,audit};
})();
