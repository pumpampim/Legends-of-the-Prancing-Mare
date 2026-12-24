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
 function make(id,legacy=false){
   const cacheKey=legacy?id+':legacy':id;if(cached.has(cacheKey))return cached.get(cacheKey);
   const rec=catalog.find(c=>'dungeon-'+c.id===id);if(!rec)return null;
   let seed=hash(rec.id);const rnd=n=>{let t=seed=(seed+0x6D2B79F5)>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)%n;};
   const plan=(!legacy&&canon[rec.id])||defaultPlan(rec,rnd);
   if(plan.pairView&&!legacy){
     const base=make('dungeon-'+plan.pairView),s=JSON.parse(JSON.stringify(base)),W=base.w,H=base.h;
     const flipCell=c=>({...c,x:W-1-c.x,y:H-1-c.y});
     const flipPoint=p=>{const out=flipCell(p);if(p.id==='entry'){out.id='exit';out.name=p.name.replace(/вход/ig,'выход').replace(/подход/ig,'выход');}else if(p.id==='exit'){out.id='entry';out.name=p.name.replace(/вход\/выход|выход/ig,'вход');}return out;};
     s.id=id;s.name=rec.name;s.hold=rec.hold;s.category=rec.category;s.subtitle=rec.hold+' · '+rec.category+' · другой вход того же прохода';
     s.layoutSource=plan.source;s.sections=plan.sections||[];s.layoutKind='paired-atlas';s.pairOf=base.id;s.pairGroup=plan.pairGroup;s.pairTransform='rotate180';
     s.rows=base.rows.slice().reverse().map(r=>[...r].reverse().join(''));
     s.points=base.points.map(flipPoint).sort((a,b)=>(b.id==='entry')-(a.id==='entry'));
     s.featureProps=base.featureProps.map(p=>({...p,x:W-p.x-p.w,y:H-p.y-p.h,cells:p.cells.map(flipCell)}));
     s.artRooms=base.artRooms.map(p=>({...flipPoint(p),...(p.waterCenter?{waterCenter:flipCell(p.waterCenter)}:{})}));
     if(base.raisedDeck)s.raisedDeck={...base.raisedDeck,x:W-base.raisedDeck.x-base.raisedDeck.w,y:H-base.raisedDeck.y-base.raisedDeck.h};
     s.detailArt='img/scenes/dungeons/'+rec.id+'.webp';cached.set(cacheKey,s);return s;
   }
   const [W,H]=plan.size,theme=plan.theme;
   const outside=!!plan.outdoor,base=outside?(plan.ridgeTerrain?'c':plan.islandTerrain||plan.layoutKind==='ship'?'W':'g'):'c',rows=Array.from({length:H},()=>Array(W).fill(base));
   const s={id,name:rec.name,subtitle:rec.hold+' · '+rec.category+' · '+(plan.source==='project-author-approved'?'авторская локация':plan.source?'адаптация по атласу Skyrim':'адаптация по описанию места'),hold:rec.hold,category:rec.category,dungeon:true,outdoor:outside,interior:!outside,theme,w:W,h:H,surface:plan.surface||'stone',entry:'entry',speedFt:30,rows,points:[],portals:[],buildings:[],featureProps:[],layoutKind:plan.layoutKind||'atlas',layoutSource:plan.source||'project-description',sections:plan.sections||[],layoutRevision:2};
   const put=(x,y,ch)=>{if(x>0&&y>0&&x<W-1&&y<H-1)rows[y][x]=ch;};
   const disk=(x,y,rx,ry,ch,shape='oval')=>{for(let j=y-ry;j<=y+ry;j++)for(let i=x-rx;i<=x+rx;i++)if(shape==='box'||Math.pow((i-x)/Math.max(1,rx),2)+Math.pow((j-y)/Math.max(1,ry),2)<=1.05)put(i,j,ch);};
   const nodes=new Map(plan.nodes.map(a=>[a[0],{id:a[0],name:a[1],x:a[2],y:a[3],rx:a[4],ry:a[5],shape:a[6],tags:a[7]||[]}]));
   const detailed=!legacy&&canon[rec.id]&&({'auto-1gp7eri':'bleak-falls','auto-14nlua8':'mzulft'}[rec.id]||rec.id);
   if(plan.scenicGround)s.scenicGround=true;
   if(plan.pairGroup)s.pairGroup=plan.pairGroup;
   if(plan.breaches)s.breaches=plan.breaches;
   if(plan.authorRooms)s.authorRooms=plan.authorRooms;
   if(plan.solBiome)s.solBiome=plan.solBiome;
   if(plan.ridgeTerrain)s.ridgeTerrain=true;
   if(plan.shipVisual)s.shipVisual={...plan.shipDeck,piers:plan.harbor?.decks||[]};
   if(plan.structuralDecks)s.structuralDecks=true;
   if(plan.stoneBridge)s.stoneBridge=true;
   if(plan.raisedDeck)s.raisedDeck=plan.raisedDeck;
   if(plan.submergedProps)s.submergedProps=plan.submergedProps;
   if(plan.voids)s.voids=plan.voids;
   if(plan.shallowCauseway)s.shallowCauseway=plan.shallowCauseway;
   if(plan.subsurface)s.subsurface=plan.subsurface;
   if(plan.lavaPools)s.lavaPools=plan.lavaPools;
   if(detailed){s.detailArt='img/scenes/dungeons/'+detailed+'.webp';s.artRooms=[...nodes.values()];}
   if(outside)for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(x===0||y===0||x===W-1||y===H-1)rows[y][x]='o';
   const path=(a,b,r=1,ch='.',organic=rockTheme.has(theme))=>{
      const dx=b.x-a.x,dy=b.y-a.y,n=Math.max(1,Math.abs(dx),Math.abs(dy))*2;
      if(organic||outside){const bend=Math.min(3,Math.hypot(dx,dy)*.20)*(hash(rec.id+a.id+b.id)%2?1:-1);for(let i=0;i<=n;i++){const t=i/n,wiggle=Math.sin(t*Math.PI)*bend;const x=Math.round(a.x+dx*t+wiggle*dy/Math.max(1,Math.hypot(dx,dy))),y=Math.round(a.y+dy*t-wiggle*dx/Math.max(1,Math.hypot(dx,dy)));disk(x,y,r,r,ch);}}
      else {const horizontal=hash(rec.id+a.id+b.id)%2===0,m=horizontal?{x:b.x,y:a.y}:{x:a.x,y:b.y};for(const [p,q] of [[a,m],[m,b]]){const k=Math.max(1,Math.abs(q.x-p.x),Math.abs(q.y-p.y));for(let i=0;i<=k;i++)disk(Math.round(p.x+(q.x-p.x)*i/k),Math.round(p.y+(q.y-p.y)*i/k),r,r,ch,'box');}}
   };
   for(const [a,b] of plan.edges){const from=nodes.get(a),to=nodes.get(b);if(from&&to)path(from,to,1,outside?'d':'.');}
   for(const v of nodes.values()){disk(v.x,v.y,v.rx,v.ry,plan.layoutKind==='ship'&&['deck','encounter'].includes(v.id)?'k':'.',v.shape);s.points.push({id:v.id,name:v.name,x:plan.pointPositions?.[v.id]?.x??v.x,y:plan.pointPositions?.[v.id]?.y??v.y});}
   for(const p of plan.extraPoints||[])s.points.push({...p});
   // Authored exterior ruins have physical walls with deliberate openings.
   if(plan.scenicGround)for(const v of nodes.values()){
    const style=v.tags.find(t=>['tower-room','cabin-room','ruin-room','cave-room'].includes(t));if(!style)continue;
    const neighbors=plan.edges.filter(e=>e.includes(v.id)).map(e=>nodes.get(e[0]===v.id?e[1]:e[0])).filter(Boolean);
    const inside=(x,y)=>v.shape==='box'?Math.abs(x-v.x)<=v.rx&&Math.abs(y-v.y)<=v.ry:Math.pow((x-v.x)/v.rx,2)+Math.pow((y-v.y)/v.ry,2)<=1.05;
    for(let y=v.y-v.ry;y<=v.y+v.ry;y++)for(let x=v.x-v.rx;x<=v.x+v.rx;x++){
      if(!inside(x,y)||![[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>!inside(x+dx,y+dy)))continue;
      const rx=x-v.x,ry=y-v.y,opening=neighbors.some(n=>{const nx=n.x-v.x,ny=n.y-v.y,len=Math.max(1,Math.hypot(nx,ny));return rx*nx+ry*ny>0&&Math.abs(rx*ny-ry*nx)/len<1.6;});
      if(opening){put(x,y,'O');continue;}
      if(style==='ruin-room'&&hash(rec.id+x+'_'+y)%4===0)continue;
      put(x,y,style==='cave-room'?'c':'#');
    }
   }
   // Architecture uses masonry only at the exposed edge of cut stone rooms.
   if(!outside&&['crypt','fort','dwemer'].includes(theme)){
     const old=rows.map(r=>r.slice());for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(old[y][x]==='c'&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>old[y+dy][x+dx]==='.'))rows[y][x]='#';
     for(const [a,b] of plan.edges){const p=nodes.get(a),q=nodes.get(b);if(!p||!q)continue;const dx=Math.sign(q.x-p.x),dy=Math.sign(q.y-p.y),x=p.x+(dx?dx*(p.rx+1):0),y=p.y+(!dx?dy*(p.ry+1):0);if(rows[y]?.[x]==='.')put(x,y,'O');}
   }
   // A damaged stone wall is an irregular open break, not an ordinary door.
   for(const gap of plan.breaches||[]){for(let y=gap.y-gap.ry;y<=gap.y+gap.ry;y++)for(let x=gap.x-gap.rx;x<=gap.x+gap.rx;x++){
     const d=((x-gap.x)/gap.rx)**2+((y-gap.y)/gap.ry)**2;
     if(d<=1.05&&(d<.72||hash(rec.id+x+'_'+y)%3!==0))put(x,y,'.');
   }}
   const feature=(v,tag,index)=>{
      const isDecor=['bones','web','moss','mushrooms','pebbles'].includes(tag)||plan.finalSpecific&&tag==='rug';
      const points=s.points.map(p=>p.x+'_'+p.y),blocked=new Set(s.featureProps.flatMap(p=>p.cells.map(c=>c.x+'_'+c.y)));
      const free=(x,y)=>rows[y]?.[x]==='.'&&!points.includes(x+'_'+y)&&!blocked.has(x+'_'+y);
      const candidates=[];for(let y=v.y-v.ry;y<=v.y+v.ry;y++)for(let x=v.x-v.rx;x<=v.x+v.rx;x++)if(free(x,y)&&Math.abs(x-v.x)+Math.abs(y-v.y)>1)candidates.push({x,y,score:Math.abs(x-v.x)+Math.abs(y-v.y)+hash(rec.id+tag+x+'_'+y)%17/20});
      candidates.sort((a,b)=>b.score-a.score);let p=candidates[index%Math.max(1,candidates.length)];if(!p)return;
      if(tag==='water'){
        // Water is shaped like a short natural channel when the room
        // includes a bridge. A later bridge spans those very water cells.
        const paired=v.tags.includes('bridge'),x=v.x+Math.max(1,Math.floor(v.rx/3)),y=v.y-1;
        const widePool=!legacy&&['auto-g3f3my','auto-10119ud','auto-vpos0m','auto-12b9ec8','auto-1x73rm','auto-lks1kf','auto-fu6udm','auto-yfnkf7','auto-1htwrwy','auto-1iuglcq','auto-1vsjdzs','auto-gb0r1r','auto-ouylmu','auto-ruzjtj','auto-76zbfl','auto-961itm','auto-1q2dfeh','auto-wg8onk','local-winterhold-college-midden','auto-10dt3tx','auto-5t9emq','auto-p0mqiq','auto-129744m','auto-d709dj','auto-1fqvb4d','auto-1wjgvxa','auto-ectgcr','auto-dd1iw','auto-1tv3h95','auto-tfenjq','auto-6k8fxf','auto-fh21mg','auto-r4tsin','auto-b6bjqj','auto-4zhm4e','auto-1isihms','auto-1g1i6ac','auto-390cjc','auto-q8dx0o','auto-3zn6qn','auto-1gfgyxt','auto-hzccfw','auto-y6gkkq','auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly'].concat(['auto-17xgyvx','auto-19f07v0','auto-54q3y8','auto-szlmt7']).concat(['auto-sll8cq']).includes(rec.id)&&v.tags.includes('reservoir');
        // Broad side pools leave a dry path and room centre for the tactical map.
        const center=widePool?{x:v.x+Math.ceil(v.rx*.43),y:v.y}:paired?{x,y}:p;v.waterCenter=center;
        const lake=v.tags.includes('lake')||widePool,reservoir=v.tags.includes('reservoir'),rx=widePool?Math.max(3,Math.floor(v.rx*.40)):reservoir?Math.max(4,Math.floor(v.rx*.60)):lake?4:paired?2:1,ry=widePool?Math.max(3,Math.floor(v.ry*.68)):reservoir?Math.max(2,Math.floor(v.ry*.58)):lake?2:1;v.waterRadius=ry;
        for(let dy=-ry;dy<=ry;dy++)for(let dx=-rx;dx<=rx;dx++)if((!lake||dx*dx/(rx*rx)+dy*dy/(ry*ry)<=1.2)&&free(center.x+dx,center.y+dy))put(center.x+dx,center.y+dy,'W');
      }else if(tag==='bridge'){
        const center=v.waterCenter||p;
        const span=v.tags.includes('reservoir')?v.waterRadius+1:2;
        for(let i=-span;i<=span;i++)if(rows[center.y+i]?.[center.x]==='W'||rows[center.y+i]?.[center.x]==='.')put(center.x,center.y+i,'k');
      }else if(!legacy&&plan.solSpecific&&['maker-stone','brodir-ring','stalhrim-ring','ice-throne','airship','horker-boat'].includes(tag)){
        const mark=(x,y,type,ch='Q',w=1,h=1)=>{const cells=[];for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(free(i,j))cells.push({x:i,y:j});if(cells.length!==w*h)return;for(const c of cells)put(c.x,c.y,ch);s.featureProps.push({x,y,w,h,cells,type,char:ch});};
        if(tag==='maker-stone'||tag==='brodir-ring'){
          if(tag==='maker-stone')mark(v.x,v.y-2,'earth-stone','Q',2,2);
          for(let k=0;k<6;k++){const a=k*Math.PI/3+Math.PI/6,x=v.x+Math.round(Math.cos(a)*Math.min(7,v.rx-2)),y=v.y+Math.round(Math.sin(a)*Math.min(5,v.ry-1));mark(x,y,tag==='maker-stone'?'pillar-nord':'standing-stone');}
        }else if(tag==='stalhrim-ring'){
          for(let k=0;k<10;k++){const a=k*Math.PI/5,x=v.x+Math.round(Math.cos(a)*9),y=v.y+Math.round(Math.sin(a)*5);mark(x,y,'stalhrim-deposit','R');}
        }else if(tag==='ice-throne'){mark(v.x-1,v.y-3,'ice-throne','Q',3,2);mark(v.x-4,v.y-2,'ice-crystals');mark(v.x+4,v.y-2,'ice-crystals');}
        else if(tag==='horker-boat'){mark(v.x-4,v.y+1,'rowboat-dungeon','Q',4,2);}
        else {mark(v.x-6,v.y-2,'airship-wreck','Q',4,5);}
      }else if(tag==='monument-ring'&&!legacy&&['auto-7kgidi','auto-1pcwm1o'].includes(rec.id)){
        const stones=[{x:v.x+1,y:v.y,type:'pillar-nord'},...[[0,-4],[4,-2],[4,2],[0,4],[-4,2],[-4,-2]].map(([dx,dy])=>({x:v.x+dx,y:v.y+dy,type:'rocks'}))];
        for(const c of stones){if(!free(c.x,c.y))continue;put(c.x,c.y,'Q');s.featureProps.push({x:c.x,y:c.y,w:1,h:1,cells:[{x:c.x,y:c.y}],type:c.type,char:'Q'});}
      }else if(tag==='log-bridge'&&!legacy&&!plan.logSpan){for(let dx=-1;dx<=2;dx++)if(free(p.x+dx,p.y))put(p.x+dx,p.y,'k');}
      else if(tag==='stairs'){put(p.x,p.y,'s');}
      else if(tag==='crop'){put(p.x,p.y,'f');}
      else{
       const types={'big-rock':'rocks','eld-tree':'gildergreen','eld-root':'swamp-roots','sacrifice-pillar':'pillar-nord','shrine-boethiah':'shrine-boethiah','grave-marker':'grave-marker','banner':'banner','cooking-pot':'cooking-pot','lexicon-stand':'dwemer-gear','four-pillars':'puzzle-pillar','tonal-lock':'dwemer-gear','spectral-cairn':'rocks','central-font':'ritual-font','single-cage':'prison-cage',barrel:'barrel',fire:'campfire',forge:'forge',tombs:'sarcophagus-closed',bones:'bones',web:'web',ore:'ore-vein','ore-single':'ore-vein',gear:'dwemer-gear',pipes:'dwemer-pipes',bed:'bedroll',crates:'crates',prison:'prison-cage',pit:'chains',pillars:'puzzle-pillar',wordwall:'word-wall',statue:'statue',altar:'ritual-altar',oculory:'oculory',lift:'dwemer-gear',tower:'pillar-nord',ice:'ice-crystals',laboratory:'alchemy',bar:'bar',moss:'rocks-moss',mushrooms:'mushrooms-blue',pebbles:'rocks',tent:'tent',enchanter:'enchanter',table:'table-round',grindstone:'grindstone',lever:'lever','four-levers':'lever',throne:'throne',training:'training-dummy','grove-tree':'birch','dunmer-urns':'dunmer-urn','ash-pyre':'brazier','sacred-cart':'cart',bookshelf:'bookshelf','evidence-chest':'chest-closed'};
       const prop=(!legacy&&plan.finalSpecific&&({'bed-single':'bed-single',bench:'bench',hearth:'hearth',rug:'rug',wardrobe:'wardrobe',chair:'chair',urn:'urns',crate:'crates','three-handles':'lever'}[tag]))||(!legacy&&plan.solSpecific&&({tanning:'tanning',sacks:'sacks','shrub-ash':'shrub-ash',crate:'crates','dwemer-pipes':'dwemer-pipes'}[tag]))||(!legacy&&plan.riftSpecific&&({'aether-forge':'forge',shrine:'shrine',chair:'chair'}[tag]))||types[tag]||(!legacy&&['auto-lks1kf','auto-a3pdi6','auto-7kgidi','auto-vnr1ok','auto-50a6u3','auto-pn2qrd','auto-fu6udm','auto-dqkim6','auto-1bzs2ab','auto-15fxh3x','auto-1cnxvyi','auto-yfnkf7','auto-1htwrwy','auto-18f7oxg','auto-15qctv4','auto-177pwta','auto-1fqoc4u','auto-tc2isn','auto-1hnsipw','auto-yrc03y','auto-9mvjd7','auto-15rmd37','auto-vahz3x','auto-1e34jyf','auto-1f62r37','auto-1lxainm','auto-1g35hob','auto-k2mbwe','auto-1qog8ye','auto-1x13ord','auto-1101lt8','auto-gduhfw','auto-udoyf8','auto-1iuglcq','auto-1vsjdzs','auto-gb0r1r','auto-mpoh1g','auto-ithr28','auto-ouylmu','auto-1nyv518','auto-18my29l','auto-76zbfl','auto-18f9j27','auto-ruzjtj','auto-q0h1ge','auto-j2wi5x','auto-1cknpl8','auto-3fyn57','auto-961itm','auto-1q2dfeh','auto-aa5hv1','auto-15bn73g','auto-1pchlt3','auto-13156bd','auto-gbppl7','auto-1vlearo','auto-1cp93xb','auto-xnnkix','auto-boohb','auto-8h2hv1','auto-p4pmkl','auto-7u3z11','auto-2ldhqv','auto-sdtr4d','auto-1nu52sv','auto-lxma8r','auto-1p30y0a','auto-wg8onk','auto-pbh9tz','auto-nb33cd','auto-yjsad1','auto-13igsfw','auto-1pcwm1o','auto-1vlwrrd','local-dawnstar-city-quicksilver','local-dawnstar-city-iron-breaker','auto-3zk7s7','auto-yl1k3k','auto-17bmrnm','auto-1hnwp9g','auto-1cnhnk8','auto-r2ay5q','auto-59xttb','auto-c7bibt','auto-reoo28','auto-1tgcmi8','auto-4ek11j','auto-2p52js','auto-67tu7q','auto-iq1eag','auto-1yc1bp','auto-t0wmli','auto-onmoyx','auto-1qbjkzo','auto-1rfeieo','auto-str39w','auto-mb1swv','local-winterhold-college-midden','auto-10dt3tx','auto-5t9emq','auto-p0mqiq','auto-129744m','auto-d709dj','auto-1fqvb4d','auto-1wjgvxa','auto-ectgcr','auto-dd1iw','auto-1tv3h95','auto-tfenjq','auto-6k8fxf','auto-fh21mg','auto-r4tsin','auto-b6bjqj','auto-4zhm4e','auto-1isihms','auto-1g1i6ac','auto-390cjc','auto-q8dx0o','auto-3zn6qn','auto-1gfgyxt','auto-hzccfw','auto-y6gkkq','auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly'].includes(rec.id)&&({'septimus-lockbox':'septimus-lockbox','azura-shrine':'azura-shrine','atronach-forge':'atronach-forge','daedric-gauntlet':'daedric-gauntlet','falmer-sanctuary-statue':'falmer-sanctuary-statue','dagon-shrine':'dagon-shrine','bromjunaar-shrine':'bromjunaar-shrine','sun-goddess':'sun-goddess','standing-stone':'standing-stone','sawmill':'sawmill-dungeon','grave-marker':'grave-marker','chopping-block':'chopping-block','tanning':'tanning','workbench':'workbench','smelter':'smelter'}[tag]))||(!legacy&&['auto-12j7cwl','auto-vpos0m','auto-14g1ode','auto-z7t73p','auto-1puurjm','auto-1apripo','auto-tkluue','auto-12b9ec8','auto-1w72ia0','auto-1hg9dbd','auto-uawizl','auto-1m4dalw','auto-1x73rm','auto-x0yf9f','auto-1xh5nu1'].includes(rec.id)&&({'canticle-tree':'canticle-tree','henge':'arch-door','sleeping-tree':'sleeping-tree','rocks':'rocks','tanning':'tanning','workbench':'workbench'}[tag]))||(!legacy&&rec.id==='auto-53i0z5'&&['tanning','workbench','hay'].includes(tag)?tag:null)||(!legacy&&['auto-n016u','auto-12yn4me','auto-1cb4ry9','auto-g3f3my','auto-2jrlfr','auto-1c7v5kz','auto-10119ud'].includes(rec.id)&&['tanning','workbench','hay','smelter','anvil','hearth'].includes(tag)?tag:null);if(!prop)return;
       const char=isDecor?'.':tag==='fire'||tag==='forge'||tag==='ash-pyre'||plan.finalSpecific&&tag==='hearth'?'F':['ore','ore-single'].includes(tag)?'R':'Q';
       function stamp(at,offsets){
         if(!free(at.x,at.y))return;
         const cells=[{x:at.x,y:at.y}];for(const [dx,dy] of offsets){const x=at.x+dx,y=at.y+dy;if(free(x,y))cells.push({x,y});}
         for(const c of cells){put(c.x,c.y,char);blocked.add(c.x+'_'+c.y);}
         const x=Math.min(...cells.map(c=>c.x)),y=Math.min(...cells.map(c=>c.y)),w=Math.max(...cells.map(c=>c.x))-x+1,h=Math.max(...cells.map(c=>c.y))-y+1;
         s.featureProps.push({x,y,w,h,cells,type:prop,char,...(isDecor?{decor:true,scale:tag==='rug'&&plan.authorRooms ? .97 : .7}:{})});
       }
       const authorFurniture=plan.authorRooms&&v.id==='entry'&&({hearth:[18,48,2,1],'cooking-pot':[19,47,1,1],table:[17,43,2,2],'bed-single':[10,47,1,2],bench:[16,46,2,1],bookshelf:[10,41,2,1],crates:[19,41,1,1],barrel:[20,42,1,1],rug:[13,46,2,2],wardrobe:[10,43,1,2],chair:[19,44,1,1]}[tag]);
       if(authorFurniture){const [x,y,w,h]=authorFurniture,offsets=[];for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(i||j)offsets.push([i,j]);stamp({x,y},offsets);}
       else if(tag==='three-handles'&&!legacy&&plan.finalSpecific){for(const dx of [-3,0,3]){const q={x:v.x+dx,y:v.y-2};if(free(q.x,q.y))stamp(q,[]);}}
       else if(tag==='aether-forge'&&!legacy){
         const q={x:v.x-2,y:v.y-4};const offsets=[];for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)if(dx||dy)offsets.push([dx,dy]);stamp(q,offsets);
       }else if(tag==='big-rock'&&!legacy){
         const q=candidates.find(c=>[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]].every(([dx,dy])=>free(c.x+dx,c.y+dy)))||p;stamp(q,[[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]);
       }else if(tag==='eld-tree'&&!legacy){
         const q={x:v.x-2,y:v.y-5};const offsets=[];for(let dy=0;dy<5;dy++)for(let dx=0;dx<5;dx++)if(dx||dy)offsets.push([dx,dy]);stamp(q,offsets);
       }else if(tag==='eld-root'&&!legacy){stamp(p,[[1,0],[0,1],[1,1]]);
       }else if(tag==='four-pillars'&&!legacy){
         for(const dx of [-6,-2,2,6]){const q={x:v.x+dx,y:v.y-3};if(free(q.x,q.y))stamp(q,[]);}
       }else if(tag==='tonal-lock'&&!legacy){
         for(const [dx,dy] of [[-5,-2],[0,-2],[5,-2],[-3,1],[3,1]]){const q={x:v.x+dx,y:v.y+dy};if(free(q.x,q.y))stamp(q,[]);}
       }else if(tag==='wordwall'){
         p=candidates.find(c=>[-2,-1,1,2].every(dx=>free(c.x+dx,c.y)))||p;
         stamp(p,[[-2,0],[-1,0],[1,0],[2,0]]);
       }else if(tag==='oculory'){
         p=candidates.find(c=>[[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]].every(([dx,dy])=>free(c.x+dx,c.y+dy)))||p;
         stamp(p,[[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]);
       }else if(['tombs','pillars','gear','ore','web','bones','prison','moss','mushrooms','pebbles','grove-tree','four-levers','dunmer-urns'].includes(tag)){
         const count=tag==='four-levers'?4:tag==='tombs'?Math.min(5,Math.max(2,Math.floor(v.rx/2))):tag==='pillars'?3:tag==='ore'||tag==='prison'||tag==='moss'||tag==='mushrooms'||tag==='pebbles'||tag==='dunmer-urns'?3:tag==='grove-tree'?5:2,used=[];
         for(let i=0;i<count;i++){
           const p=candidates.find(c=>free(c.x,c.y)&&used.every(q=>Math.max(Math.abs(q.x-c.x),Math.abs(q.y-c.y))>=3));if(!p)break;
           used.push(p);stamp(p,tag==='tombs'?[[0,1]]:[]);
         }
       }else if(rec.id==='auto-q3isp4'&&tag==='training'){const q={x:v.x+2,y:v.y-2};if(free(q.x,q.y))stamp(q,[]);else stamp(p,[]);}
       else if(!legacy&&rec.id==='auto-brwd9w'&&tag==='laboratory'){const q={x:v.x+2,y:v.y+1};if(free(q.x,q.y))stamp(q,[]);else stamp(p,[]);}
       else if(!legacy&&tag==='septimus-lockbox'){const q={x:v.x-2,y:v.y-3};stamp(q,[[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]]);}
       else if(!legacy&&tag==='azura-shrine'){const q={x:v.x-2,y:v.y-5};const offsets=[];for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)if(dx||dy)offsets.push([dx,dy]);stamp(q,offsets);}
       else if(!legacy&&tag==='atronach-forge'){const q={x:v.x-3,y:v.y-3};stamp(q,[[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]]);}
       else if(!legacy&&tag==='daedric-gauntlet'){const q={x:v.x-2,y:v.y-2};stamp(q,[[1,0],[0,1],[1,1]]);}
       else if(!legacy&&tag==='falmer-sanctuary-statue'){const q={x:v.x-2,y:v.y-4};const offsets=[];for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)if(dx||dy)offsets.push([dx,dy]);stamp(q,offsets);}
       else if(!legacy&&tag==='dagon-shrine'){const q={x:v.x-2,y:v.y-5};const offsets=[];for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)if(dx||dy)offsets.push([dx,dy]);stamp(q,offsets);}
       else if(!legacy&&tag==='bromjunaar-shrine'){const q={x:v.x-3,y:v.y+1};stamp(q,[[1,0],[0,-1],[1,-1],[2,-1],[3,-1],[4,-1],[5,-1],[6,-1],[5,0],[6,0],[1,-2],[2,-2],[3,-2],[4,-2],[5,-2],[2,-3],[3,-3],[4,-3]]);}
       else if(!legacy&&tag==='sun-goddess'){const q={x:v.x-1,y:v.y-5};const offsets=[];for(let dy=0;dy<4;dy++)for(let dx=0;dx<3;dx++)if(dx||dy)offsets.push([dx,dy]);stamp(q,offsets);}
       else if(!legacy&&tag==='standing-stone'){const q=candidates.find(c=>[[0,0],[1,0],[0,1],[1,1]].every(([dx,dy])=>free(c.x+dx,c.y+dy)))||p;stamp(q,[[0,1],[1,0],[1,1]]);}
       else if(!legacy&&tag==='sawmill'){const q=candidates.find(c=>[0,1].every(dy=>[0,1,2,3].every(dx=>free(c.x+dx,c.y+dy))))||p;stamp(q,[[1,0],[2,0],[3,0],[0,1],[1,1],[2,1],[3,1]]);}
       else if(!legacy&&tag==='sleeping-tree'&&rec.id==='auto-1x73rm'){
        // A genuine island of trunk cells in the water; no walkable shortcut.
        const q=v.waterCenter||p,cells=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(rows[q.y+dy]?.[q.x+dx]==='W')cells.push({x:q.x+dx,y:q.y+dy});
        if(cells.length===9){for(const c of cells)put(c.x,c.y,'Q');s.featureProps.push({x:q.x-1,y:q.y-1,w:3,h:3,cells,type:prop,char:'Q'});}else stamp(p,[]);
       }
       else if(!legacy&&tag==='canticle-tree'){
        const picks=[];for(let i=0;i<3;i++){const q=candidates.find(c=>[[0,0],[1,0],[0,1],[1,1]].every(([dx,dy])=>free(c.x+dx,c.y+dy))&&picks.every(a=>Math.abs(a.x-c.x)+Math.abs(a.y-c.y)>4));if(!q)break;picks.push(q);stamp(q,[[1,0],[0,1],[1,1]]);}
       }
       else if(tag==='spectral-cairn'){const q={x:v.x+1,y:v.y+1};if(free(q.x,q.y))stamp(q,[[1,0],[0,1],[1,1]]);else stamp(p,[]);}
       else if(tag==='central-font'){const q={x:v.x+1,y:v.y+1};if(free(q.x,q.y))stamp(q,[[1,0],[0,1],[1,1]]);else stamp(p,[]);}
       else if(tag==='ash-pyre'){p=candidates.find(c=>c.x===v.x&&c.y===v.y-2)||p;stamp(p,[]);}
       else if(tag==='sacred-cart'){p=candidates.find(c=>free(c.x+1,c.y)&&free(c.x,c.y+1)&&free(c.x+1,c.y+1))||p;stamp(p,[[1,0],[0,1],[1,1]]);}
       else stamp(p,tag==='altar'?[[1,0],[0,1],[1,1]]:[]);
      }
   };
   for(const v of nodes.values())v.tags.forEach((tag,i)=>feature(v,tag,i));
   for(const c of plan.extraOre||[])if(rows[c.y]?.[c.x]==='.'&&!s.points.some(p=>p.x===c.x&&p.y===c.y)){put(c.x,c.y,'R');s.featureProps.push({x:c.x,y:c.y,w:1,h:1,cells:[c],type:'ore-vein',char:'R'});}
   if(plan.shoreSpan){for(let y=1;y<H-1;y++){const left=plan.shoreSpan.from+Math.round(Math.sin(y*.29)*2+Math.cos(y*.14));for(let x=left;x<W-1;x++)put(x,y,'W');}}
   if(plan.coastGround){const {fromY,coastX}=plan.coastGround;for(let y=fromY;y<H-1;y++){const edge=coastX+Math.round(2.2*Math.sin(y*.25)+1.2*Math.cos(y*.18));for(let x=1;x<W-1;x++){if(['c','#'].includes(rows[y][x]))put(x,y,x<edge?'g':'W');}}}
   if(plan.harbor){
    const prior=plan.solSpecific?rows.map(r=>r.slice()):null;
    if(plan.harbor.openSeaFrom){for(let y=1;y<H-1;y++){const edge=plan.harbor.openSeaFrom+Math.round(2.4*Math.sin(y*.19)+1.4*Math.cos(y*.28));for(let x=edge;x<W-1;x++)put(x,y,'W');}}
    for(const pool of plan.harbor.pools)for(let y=pool.y-pool.ry;y<=pool.y+pool.ry;y++)for(let x=pool.x-pool.rx;x<=pool.x+pool.rx;x++)if(((x-pool.x)/pool.rx)**2+((y-pool.y)/pool.ry)**2<=1.05)put(x,y,'W');
    for(const island of plan.harbor.islands||[])for(let y=island.y-island.ry;y<=island.y+island.ry;y++)for(let x=island.x-island.rx;x<=island.x+island.rx;x++)if(((x-island.x)/island.rx)**2+((y-island.y)/island.ry)**2<=1.05)put(x,y,prior&&prior[y]?.[x]&&!['W','c','#'].includes(prior[y][x])?prior[y][x]:'g');
    if(plan.harbor.ford){const {x,y,w,h}=plan.harbor.ford;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)put(i,j,'d');}
    if(plan.solSpecific&&plan.shipDeck){const {x,y,rx,ry}=plan.shipDeck;for(let j=y-ry;j<=y+ry;j++)for(let i=x-rx;i<=x+rx;i++)if(((i-x)/rx)**2+((j-y)/ry)**2<=1.05)put(i,j,['Q','R','F','s'].includes(prior[j]?.[i])?prior[j][i]:'k');}
    for(const deck of plan.harbor.decks)for(let y=deck.y;y<deck.y+deck.h;y++)for(let x=deck.x;x<deck.x+deck.w;x++)put(x,y,'k');
    for(const fixture of plan.harbor.fixtures||[]){const {x,y,type}=fixture;if(!['.','k','g'].includes(rows[y]?.[x])||s.points.some(p=>p.x===x&&p.y===y))continue;put(x,y,'Q');s.featureProps.push({x,y,w:1,h:1,cells:[{x,y}],type,char:'Q'});}
    for(const boat of plan.harbor.boats){
     const cells=[];for(let y=boat.y;y<boat.y+boat.h;y++)for(let x=boat.x;x<boat.x+boat.w;x++)if(rows[y]?.[x]==='W')cells.push({x,y});
     if(cells.length!==boat.w*boat.h)continue;
     for(const c of cells)put(c.x,c.y,'Q');s.featureProps.push({...boat,cells,char:'Q'});
    }
   }
   if(outside){
     if(plan.scenicGround){
       // A pine canopy spans four real cells, not a dot repeated per square.
       // Open tundra leaves room for giants/dragons; forest sites have denser clumps.
       const dense=['auto-1puurjm','auto-12b9ec8','auto-1hg9dbd','auto-uawizl','auto-z7t73p','auto-dqkim6','auto-1bzs2ab','auto-15fxh3x','auto-9mvjd7','auto-mpoh1g','auto-ithr28','auto-1nyv518','auto-ruzjtj','auto-j2wi5x','auto-pbh9tz'].includes(rec.id),snow=['auto-z7t73p','auto-yrc03y','auto-15rmd37','auto-vahz3x','auto-1f62r37','auto-k2mbwe','auto-1x13ord','auto-1101lt8','auto-gduhfw','auto-18my29l','auto-aa5hv1','auto-15bn73g','auto-1pchlt3','auto-13156bd','auto-sdtr4d','auto-nb33cd','auto-13igsfw','auto-1pcwm1o','auto-1vlwrrd','auto-reoo28','auto-1tgcmi8','auto-4ek11j','auto-1yc1bp','auto-t0wmli','auto-onmoyx','auto-str39w','auto-mb1swv'].includes(rec.id);
       const placed=[],target=plan.solSpecific&&(plan.islandTerrain||['auto-cqlrqz','auto-bybvs3'].includes(rec.id)||plan.solBiome==='ash'&&rec.id!=='auto-1wyl513')?0:Math.max(3,Math.floor(W*H/(dense?135:300)));
       for(let i=0;i<target*55&&placed.length<target;i++){
         const x=2+rnd(W-5),y=2+rnd(H-5),cells=[{x,y},{x:x+1,y},{x,y:y+1},{x:x+1,y:y+1}];
         if(!cells.every(c=>rows[c.y]?.[c.x]==='g')||s.points.some(p=>Math.hypot(p.x-x-.5,p.y-y-.5)<5)||placed.some(p=>Math.hypot(p.x-x,p.y-y)<4))continue;
         const type=snow||plan.solBiome==='snow'?'pine-snow':'pine';for(const c of cells)put(c.x,c.y,'p');s.featureProps.push({x,y,w:2,h:2,cells,type,char:'p'});placed.push({x,y});
       }
       for(let i=0;i<Math.floor(W*H/105);i++){const x=2+rnd(W-4),y=2+rnd(H-4);if(rows[y][x]==='g'&&!s.points.some(p=>Math.hypot(p.x-x,p.y-y)<3))put(x,y,'R');}
     }else for(let i=0;i<Math.floor(W*H/24);i++){const x=2+rnd(W-4),y=2+rnd(H-4);if(rows[y][x]==='g'&&!s.points.some(p=>Math.max(Math.abs(p.x-x),Math.abs(p.y-y))<=2))put(x,y,theme==='ice'||theme==='ash'?'R':rnd(3)?'p':'R');}
   }
   // The Valtheim crossing spans the entire river band; only its actual two-cell deck is walkable.
   if(plan.riverSpan){const {x,top,bottom,meander}=plan.riverSpan;if(meander){for(let i=1;i<W-1;i++){const near=Math.abs(i-x)<=2,dy=near?0:Math.round(3*Math.sin((i-x)*.12)),fat=near?0:Math.round(1.5*(1+Math.cos(i*.36)));for(let y=top+dy-fat;y<=bottom+dy+fat;y++)put(i,y,i===x||i===x+1?'k':'W');}}else for(let y=top;y<=bottom;y++)for(let i=1;i<W-1;i++)put(i,y,i===x||i===x+1?'k':'W');for(let i=1;i<W-1;i++){if(Math.abs(i-x)<4)continue;const a=1+Math.round((1+Math.sin(i*.35))*1.6),b=1+Math.round((1+Math.cos(i*.29))*1.4);for(let n=1;n<=a;n++)if(rows[top-n]?.[i]==='c')put(i,top-n,'W');for(let n=1;n<=b;n++)if(rows[bottom+n]?.[i]==='c')put(i,bottom+n,'W');}}
   // The Bloodlet rope crossing spans the actual dark gap, not a painted overlay.
   if(plan.raisedDeck){const {x,y,w,h}=plan.raisedDeck;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)put(i,j,'k');}
   if(plan.chasmSpan){const {x,top,bottom,left,right}=plan.chasmSpan;for(let y=top;y<=bottom;y++)for(let i=left;i<=right;i++)put(i,y,i===x||i===x+1?'k':'c');}
   if(plan.logSpan){const {left,right,y,top,bottom}=plan.logSpan;for(let j=top;j<=bottom;j++)for(let x=left;x<=right;x++)put(x,j,j===y||j===y+1?'k':'c');}
   // Arkngthamz's earthquake fissure is real impassable terrain, not a decal.
   if(plan.fracture){const {center,top,bottom,crossings}=plan.fracture;for(let y=top;y<=bottom;y++){const c=center+Math.round(Math.sin((y-top)*.22)*2),width=3+Math.round(Math.sin(y*.19)**2);for(let x=c-width;x<=c+width;x++)put(x,y,crossings.some(v=>y===v||y===v+1)?'k':Math.abs(x-c)<1?'W':'c');}}
   for(const {x,y,rx,ry} of plan.lavaPools||[])disk(x,y,rx,ry,'W','oval');
   if(plan.subsurface){const {x,y,w,h}=plan.subsurface;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)put(i,j,'.');}
   for(const {x,y,rx,ry} of plan.voids||[])disk(x,y,rx,ry,'c','oval');
   for(const {x,y,rx,ry,half} of plan.shipDecks||(plan.shipDeck?[plan.shipDeck]:[])){
    for(let j=y-ry-3;j<=y+ry+3;j++)for(let i=x-rx-4;i<=x+rx+4;i++){const ch=rows[j]?.[i];if(ch==='c'||ch==='#')put(i,j,'W');else if(ch==='.'&&((i-x)/rx)**2+((j-y)/ry)**2<=1.05)put(i,j,'k');}
    if(half){ // Actual tapered hull and splintered break on the far end of each wreck half.
      for(let j=y-ry;j<=y+ry;j++)for(let i=x-rx;i<=x+rx;i++){
        const ch=rows[j]?.[i];if(['Q','R','F','s'].includes(ch)||s.points.some(p=>p.x===i&&p.y===j))continue;
        const t=(j-y+ry)/(2*ry),shape=half==='bow'?t:1-t,wide=Math.max(1,Math.round(rx*(.18+.82*Math.sqrt(Math.min(1,shape*1.65)))));
        const broken=(half==='bow'?j===y+ry:j===y-ry)&&hash(rec.id+i+'_'+j)%3===0;
        if(Math.abs(i-x)<=wide&&!broken)put(i,j,'k');else if(ch==='k')put(i,j,'W');
      }
    }
   }
   for(const c of plan.extraFloor||[])if(['c','#'].includes(rows[c.y]?.[c.x]))put(c.x,c.y,'.');
   // Ensure the landmarks remain walkable and the entire graph is connected
   // after visual objects. No automatic trap/lock, loot or enemy changes.
   for(const p of s.points)if(!((plan.riverSpan||plan.chasmSpan||plan.logSpan||plan.harbor||plan.raisedDeck)&&rows[p.y]?.[p.x]==='k'))put(p.x,p.y,'.');
   s.rows=rows.map(r=>r.join(''));
   let grid=D.makeGrid(s).grid;
   const entry=s.points.find(p=>p.id==='entry'),end=s.points.find(p=>p.id==='encounter');
   for(const p of s.points){if(G.pathFeet(grid,entry,p,null,W*H*5)===null){path(entry,p,1,'.',true);s.rows=rows.map(r=>r.join(''));grid=D.makeGrid(s).grid;}}
   // Trim disconnected single-cell floor slivers only for explicitly
   // opted-in new layouts (e.g. behind a prop at the Haemar ramp).
   if(plan.trimIsolated){
    const reached=G.reachable(grid,entry,null,W*H*5);
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(G.passable(grid,x,y)&&!reached.has(G.key(x,y)))put(x,y,'c');
    s.rows=rows.map(r=>r.join(''));grid=D.makeGrid(s).grid;
   }
   s.featureProps=s.featureProps.filter(p=>p.cells.every(c=>s.rows[c.y]?.[c.x]===p.char));
   if(G.pathFeet(grid,entry,end,null,W*H*5)===null)throw Error('Разорван маршрут '+s.name);
   cached.set(cacheKey,s);return s;
 }
 const list=catalog.map(c=>({id:'dungeon-'+c.id,presetId:c.id,name:c.name,hold:c.hold,category:c.category,citySceneId:c.citySceneId,pointId:c.pointId}));
 function byPreset(id){return make('dungeon-'+id);}
 function get(id){return D.scenes.find(s=>s.id===id)||make(id);}
 // These newly adapted maps formerly used the descriptive generator.
 // A session with that stored grid keeps its old template and placements.
 const priorGeneric=new Set(["auto-18snypt", "auto-ncwerw", "auto-sll8cq", "auto-rpbifs", "auto-gktjeu", "auto-1tv9pv3", "auto-d3low2", "auto-9g42m3", "auto-qkn6p9", "auto-1x43zpq", "local-falkreath-city-catacombs"].concat(["auto-17xgyvx", "auto-bybvs3", "auto-1wyl513", "auto-1jmndyy", "auto-17785y1", "auto-oh9xrp", "auto-d4lk4", "auto-1qfv72i", "auto-1dgb1p2", "auto-1uoxkkz", "auto-13vlh85", "auto-54q3y8", "auto-15bc1j", "auto-pzdfm0", "auto-wrfhnq", "auto-1repa6i", "auto-tlcrsa", "auto-1i7kiro", "auto-1qcefp8", "auto-1hoz81t", "auto-12x60g9", "auto-ettpyc", "auto-szlmt7", "auto-zmap4n", "auto-19f07v0", "auto-gm0b8f", "auto-uszyjr", "auto-cqlrqz"].concat(['auto-105mcbg','auto-4m3xb5','auto-8arczo','auto-jyiwp0','auto-1x1wxl4','auto-ius1dq','auto-1pig8nj','auto-1khjjcz','auto-1axraqc','auto-kuly0s','auto-1i2hr0x','auto-ug3rw6','auto-1cme3in','auto-merhd8','auto-u5wfz6','auto-1nwl2n7','auto-cic5k1','auto-1smefwc','auto-hqostp','auto-29xk9h','auto-14xx7mv','auto-1o7rx8f','auto-h2artz','auto-1oxr5um','auto-yh97te','auto-1leflpm','auto-26pmpy','auto-1u0qa8l','auto-18fbxl5','auto-3fxjvo','auto-1uvmr2v','auto-1y64a6m','auto-1yt8scc','auto-1m2l125','auto-e2e75k','auto-f9b0iv','auto-mja535','auto-1sz9wz8','auto-yjkv7a','local-raven-rock-city-morvayn-tomb','local-raven-rock-city-ulen-tomb','local-raven-rock-city-prison','local-whiterun-city-underforge','local-whiterun-city-dungeon','auto-c5g162','auto-9whrmd','auto-q3isp4','auto-129p8i','auto-avisp','auto-12tfql8','auto-1w5j85t','auto-1w6xym9','auto-brwd9w','auto-53i0z5','auto-1xif3qq','auto-n016u','auto-12yn4me','auto-1cb4ry9','auto-g3f3my','auto-2jrlfr','auto-1c7v5kz','auto-10119ud','auto-12j7cwl','auto-vpos0m','auto-14g1ode','auto-z7t73p','auto-1puurjm','auto-1apripo','auto-tkluue','auto-12b9ec8','auto-1w72ia0','auto-1hg9dbd','auto-uawizl','auto-1m4dalw','auto-1x73rm','auto-x0yf9f','auto-1xh5nu1','auto-lks1kf','auto-a3pdi6','auto-7kgidi','auto-vnr1ok','auto-50a6u3','auto-pn2qrd','auto-fu6udm','auto-dqkim6','auto-1bzs2ab','auto-15fxh3x','auto-1cnxvyi','auto-yfnkf7','auto-1htwrwy','auto-18f7oxg','auto-15qctv4','auto-177pwta','auto-1fqoc4u','auto-tc2isn','auto-1hnsipw','auto-yrc03y','auto-9mvjd7','auto-15rmd37','auto-vahz3x','auto-1e34jyf','auto-1f62r37','auto-1lxainm','auto-1g35hob','auto-k2mbwe','auto-1qog8ye','auto-1x13ord','auto-1101lt8','auto-gduhfw','auto-udoyf8','auto-1iuglcq','auto-1vsjdzs','auto-gb0r1r','auto-mpoh1g','auto-ithr28','auto-ouylmu','auto-1nyv518','auto-18my29l','auto-76zbfl','auto-18f9j27','auto-ruzjtj','auto-q0h1ge','auto-j2wi5x','auto-1cknpl8','auto-3fyn57','auto-961itm','auto-1q2dfeh','local-solitude-city-catacombs','auto-aa5hv1','auto-15bn73g','auto-1pchlt3','auto-13156bd','auto-gbppl7','auto-1vlearo','auto-1cp93xb','auto-xnnkix','auto-boohb','auto-8h2hv1','auto-p4pmkl','auto-7u3z11','auto-2ldhqv','auto-sdtr4d','auto-1nu52sv','auto-lxma8r','auto-1p30y0a','auto-wg8onk','auto-pbh9tz','auto-nb33cd','auto-yjsad1','auto-13igsfw','auto-1pcwm1o','auto-1vlwrrd','local-dawnstar-city-quicksilver','local-dawnstar-city-iron-breaker','auto-3zk7s7','auto-yl1k3k','auto-17bmrnm','auto-1hnwp9g','auto-1cnhnk8','auto-r2ay5q','auto-59xttb','auto-c7bibt','auto-reoo28','auto-1tgcmi8','auto-4ek11j','auto-2p52js','auto-67tu7q','auto-iq1eag','auto-1yc1bp','auto-t0wmli','auto-onmoyx','auto-1qbjkzo','auto-1rfeieo','auto-str39w','auto-mb1swv','local-winterhold-college-midden','auto-10dt3tx','auto-5t9emq','auto-p0mqiq','auto-129744m','auto-d709dj','auto-1fqvb4d','auto-1wjgvxa','auto-ectgcr','auto-dd1iw','auto-1tv3h95','auto-tfenjq','auto-6k8fxf','auto-fh21mg','auto-r4tsin','auto-b6bjqj','auto-4zhm4e','auto-1isihms','auto-1g1i6ac','auto-390cjc','auto-q8dx0o','auto-3zn6qn','auto-1gfgyxt','auto-hzccfw','auto-y6gkkq','auto-pj9wev','auto-1psdiid','auto-zs1m2c','auto-1gyigys','auto-1w7gms0','auto-16e5uvu','auto-n0vgmr','auto-1r5yajq','auto-1difbtv','auto-r5wq34','auto-rqevl7','local-karthwasten-city-left-hand','local-karthwasten-city-sanuarach','auto-s05o1r','auto-2myyya','auto-3ug4aa','auto-1192s7r','auto-1qcr7t8','auto-1djziy1','local-darkwater-city-goldenrock','local-kynesgrove-city-steamscorch','auto-1ys9nee','auto-1jjheau','auto-1l6f1wx','auto-oulxpg','auto-1ct09wz','auto-hbf2le','auto-zz1ggi','auto-18hltvq','auto-1tkk2hg','auto-137w9l4','auto-1rafrpn','auto-1fdz2aq','auto-kdoran','auto-176gzkg','auto-priiml','auto-1z3swt','auto-1dauap6','auto-miynq2','auto-iobr05','auto-b5gpg9','auto-z1i62f','auto-1ol0hmr','auto-fncpfp','auto-1mhug6i','auto-tylmo6','auto-hcj1e7','auto-1fxcrxb','auto-1on62id','auto-138zctc','auto-hv3lz4','auto-kgr1x0','auto-m395yv','auto-1xqwffi','auto-1ghc423','auto-bxqz1q','auto-1uhvdix','auto-lgxz5n','auto-6fglwv','auto-vkmz77','auto-39dm1v','auto-17mn6v3','auto-rp39ng','auto-157tiak','auto-1v0susy','auto-jbi7lh','auto-coikof','auto-mkcq7g','auto-117mkto','local-riften-city-jail','local-shors-stone-city-redbelly'])));
 function forGrid(id,grid){const s=get(id);if(!s||!grid)return null;if(s.w===grid.w&&s.h===grid.h)return s;if((s.rows||[]).length===grid.h&&s.rows[0]?.length===grid.w)return s;if(priorGeneric.has(id.replace(/^dungeon-/,''))){const old=make(id,true);if(old?.w===grid.w&&old.h===grid.h)return old;}return null;}
 function audit(){const errors=[],ids=new Set();for(const d of list){if(ids.has(d.id))errors.push(d.id+' duplicate');ids.add(d.id);try{const s=make(d.id),{grid,entry}=D.makeGrid(s);for(const p of s.points)if(!G.passable(grid,p.x,p.y)||G.pathFeet(grid,entry,p,null,grid.w*grid.h*5)===null)errors.push(d.id+' '+p.id);}catch(e){errors.push(d.id+' '+e.message);}}return errors;}
 const linked=(sceneId,pointId)=>list.find(d=>d.citySceneId===sceneId&&d.pointId===pointId)||null;
 window.MareDungeonMaps={list,make,get,forGrid,byPreset,linked,audit};
})();
