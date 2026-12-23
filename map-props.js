// Stable visual props on existing terrain. No independent collision/loot.
(function(){
 const groups=[
 'forge anvil grindstone workbench alchemy enchanter tanning smelter cooking-pot hearth chopping-block carpenter',
 'bed-single bed-double table-long table-round chair bench bar counter chest barrel crates sacks bookshelf wardrobe throne rug',
 'pine birch gildergreen shrub rocks well stall cart hay shrine sarcophagus brazier',
 'bridge-wood bridge-stone stairs-stone stairs-wood fence-wood wall-stone pillar-nord pillar-dwemer lantern banner window arch-door',
 'pine-snow rocks-snow ice-crystals tundra-grass rocks-moss swamp-roots reeds birch-red rocks-ash shrub-ash mushrooms-ash coast-grass',
 'urns urn-broken bones web mushrooms-blue stalagmites dwemer-gear dwemer-pipes bedroll campfire ritual-altar chains',
 'door-wood-closed door-wood-open door-iron-closed door-iron-open door-dwemer-closed door-dwemer-open chest-closed chest-open chest-empty sarcophagus-closed sarcophagus-open barrel-empty',
 'word-wall statue puzzle-pillar oculory ore-vein tent prison-cage lever'
 ];
 const ru=[
 'Кузнечный горн|Наковальня|Точильный камень|Верстак кузнеца|Алхимическая лаборатория|Пентаграмма душ|Дубильная рама|Плавильня|Котелок|Очаг|Колода дровосека|Столярный верстак',
 'Кровать|Двуспальная кровать|Обеденный стол|Круглый стол|Стул|Скамья|Барная стойка|Прилавок|Сундук|Бочка|Ящики|Мешки|Книжный стеллаж|Шкаф|Трон|Ковёр',
 'Хвойное дерево|Берёза|Златолист|Куст|Камни|Колодец|Торговый лоток|Повозка|Сено|Святилище|Саркофаг|Жаровня',
 'Деревянный мост|Каменный мост|Каменная лестница|Деревянная лестница|Частокол|Низкая стена|Нордская колонна|Двемерская колонна|Фонарь|Знамя|Окно|Арочный вход',
 'Снежная ель|Заснеженные камни|Ледяные кристаллы|Трава тундры|Камни с мхом|Болотные корни|Камыши|Красная берёза|Вулканические камни|Куст пепельных земель|Пепельные грибы|Прибрежная трава',
 'Урны|Разбитая урна|Кости|Паутина|Пещерные грибы|Сталагмиты|Двемерский механизм|Двемерские трубы|Спальный мешок|Костёр|Ритуальный алтарь|Цепи',
 'Закрытая дверь|Открытая дверь|Закрытая решётка|Открытая решётка|Двемерская дверь закрыта|Двемерская дверь открыта|Сундук|Открытый сундук|Пустой сундук|Саркофаг|Открытый саркофаг|Пустая бочка',
 'Стена Слова|Статуя|Колонна головоломки|Окулярий|Рудная жила|Палатка|Клетка|Рычаг'
 ];
 const labels={};groups.forEach((g,i)=>g.split(' ').forEach((k,j)=>labels[k]=ru[i].split('|')[j]));
 const cache=new WeakMap(),byCellCache=new WeakMap(),key=(x,y)=>x+'_'+y;
 const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
 const door=(theme,open)=>'door-'+(theme==='dwemer'||theme==='markarth'?'dwemer':theme==='crypt'||theme==='fort'?'iron':'wood')+'-'+(open?'open':'closed');
 function url(type){return window.MareMapMaterials.artUrl('img/scenes/objects/'+type+'.webp');}
 function area(s,ch){
   const out=[],seen=new Set(),h=s.rows.length,w=s.rows[0].length;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     if(s.rows[y][x]!==ch||seen.has(key(x,y)))continue;
     const q=[{x,y}];seen.add(key(x,y));
     for(let i=0;i<q.length;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=q[i].x+dx,ny=q[i].y+dy,k=key(nx,ny);if(nx>=0&&ny>=0&&nx<w&&ny<h&&s.rows[ny][nx]===ch&&!seen.has(k)){seen.add(k);q.push({x:nx,y:ny});}}
     const x0=Math.min(...q.map(p=>p.x)),y0=Math.min(...q.map(p=>p.y));out.push({x:x0,y:y0,w:Math.max(...q.map(p=>p.x))-x0+1,h:Math.max(...q.map(p=>p.y))-y0+1,cells:q,char:ch});
   }return out;
 }
 function create(s){
   if(cache.has(s))return cache.get(s);if(Array.isArray(s.visualProps)){cache.set(s,s.visualProps);return s.visualProps;}
   const out=[],occupied=new Set(),kind=s.propKind||'',theme=s.theme||'',cold=['snow','winterhold','dawnstar','windhelm','ice'].includes(theme);
   const one=(p,ch)=>({...p,w:1,h:1,cells:[{x:p.x,y:p.y}],char:ch});
   function add(a,type){if(!labels[type]||a.cells.some(c=>occupied.has(key(c.x,c.y))))return false;out.push({...a,id:s.id+':'+type+':'+a.x+'_'+a.y,type,label:labels[type]});for(const c of a.cells)occupied.add(key(c.x,c.y));return true;}
   for(const p of s.featureProps||[])if((p.cells||[p]).every(c=>s.rows[c.y]?.[c.x]===p.char))add(p.cells?{...p,stretch:p.type==='word-wall'}:one(p,p.char),p.type);
   const q=area(s,'Q').flatMap(a=>a.cells.some(c=>occupied.has(key(c.x,c.y)))?a.cells.filter(c=>!occupied.has(key(c.x,c.y))).map(c=>one(c,'Q')):[a]);
   if(s.id==='whiterun-warmaidens'){
     const a=q.find(v=>v.w===2&&v.h===2);if(a)q.splice(q.indexOf(a),1,...[a.y,a.y+1].map(y=>({x:a.x,y,w:a.w,h:1,char:'Q',cells:a.cells.filter(c=>c.y===y)})));
   }
   function next(type,point){
     const p=s.points?.find(v=>v.id===point);
     if(p)q.sort((a,b)=>Math.min(...a.cells.map(c=>Math.abs(c.x-p.x)+Math.abs(c.y-p.y)))-Math.min(...b.cells.map(c=>Math.abs(c.x-p.x)+Math.abs(c.y-p.y))));
     if(q.length)add(q.shift(),type);
   }
   if(s.dungeon)for(const a of q.splice(0))add(a,theme==='crypt'?['sarcophagus-closed','urns','sarcophagus','ritual-altar'][hash(a.x+'_'+a.y)%4]:theme==='dwemer'?'dwemer-gear':theme==='fort'?'chest-closed':'crates');
   else{
     for(const [type,pt] of ({smith:[['counter','counter'],['workbench'],['grindstone'],['tanning'],['anvil']],alchemy:[['alchemy','alchemy'],['counter','counter'],['bookshelf'],['wardrobe'],['chest']],tavern:[['bar','bar'],...(s.points?.some(p=>p.id==='kitchen')?[['cooking-pot','kitchen']]:[]),...(s.points?.some(p=>p.id==='alchemy')?[['alchemy','alchemy']]:[]),['table-long'],['bench'],['table-round'],['table-long'],['bench'],['barrel'],['sacks']],palace:[['throne','throne'],['enchanter','court-wizard'],['alchemy','court-wizard'],['table-long'],['chair'],['bookshelf']],chapel:[['shrine','altar'],['bench'],['bed-single']],shop:[['counter','counter'],['bookshelf'],['crates'],['barrel'],['chest']],warehouse:[...(/(?:sawmill|deadwood|-mill)$/.test(s.id)?[['carpenter'],['chopping-block']]:[]),['crates'],['barrel'],['sacks'],['chest']],ship:[['crates'],['barrel'],['sacks']],house:[['bed-single'],['table-round'],['wardrobe'],['chest'],['chair']],farm:[['hay'],['cart'],['bed-single'],['sacks']]}[kind]||[]))next(type,pt);
     for(const a of q.splice(0))add(a,a.w>a.h?'table-long':a.cells.length===1?'chest':'table-round');
   }
   for(const a of area(s,'F'))add(a,s.dungeon?(theme==='dwemer'?'brazier':'campfire'):s.interior?(kind==='smith'?'forge':'hearth'):(s.points||[]).some(v=>v.id==='smelter'&&Math.abs(v.x-a.x)+Math.abs(v.y-a.y)<=2)?'smelter':'forge');
   for(const a of area(s,'m'))add(a,'stall');for(const a of area(s,'Y'))add(a,'gildergreen');
   const plant=cold?'pine-snow':theme==='ash'?'mushrooms-ash':theme==='riften'?'birch-red':theme==='morthal'?'swamp-roots':'pine';
   for(const ch of ['p','T'])for(const a of area(s,ch))for(const p of a.cells)add(one(p,ch),plant);
   for(const a of area(s,'R'))for(const p of a.cells){
     const well=!s.dungeon&&(s.cityId&&!s.interior||(s.points||[]).some(v=>v.id==='well'&&Math.abs(v.x-p.x)+Math.abs(v.y-p.y)<=2));
     add(one(p,'R'),well?'well':theme==='ice'?(p.x%2?'ice-crystals':'rocks-snow'):cold?'rocks-snow':theme==='ash'?'rocks-ash':theme==='morthal'||theme==='falkreath'?'rocks-moss':s.dungeon&&['cave','mine'].includes(theme)?'stalagmites':'rocks');
   }
   for(const a of area(s,'v'))for(const p of a.cells)add(one(p,'v'),'sarcophagus');
   for(const ch of ['D','O'])for(const a of area(s,ch))for(const p of a.cells)add(one(p,ch),door(theme,ch==='O'));
   for(const a of area(s,'s'))add({...a,stretch:true},s.surface==='wood'?'stairs-wood':'stairs-stone');
   for(const a of area(s,'k'))if(a.cells.some(p=>[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>s.rows[p.y+dy]?.[p.x+dx]==='W')))add({...a,stretch:true},theme==='markarth'||theme==='crypt'?'bridge-stone':'bridge-wood');
   const reserved=new Set((s.points||[]).map(p=>key(p.x,p.y)));let decor=0;
   // Curated scenery on already-existing cells, not new obstacles/loot.
   const rooms={
     'dungeon-auto-1gp7eri':{
       entry:['statue','urns','brazier','urn-broken'], 'bandit-hall':['bedroll','table-long','chair','barrel','sacks','crates','lantern','bedroll'],
       pillars:['puzzle-pillar','urns','brazier','bones','urn-broken','web'],spider:['web','web','bones','mushrooms-blue','stalagmites','web','rocks-moss','mushrooms-blue'],
       embalming:['urns','sarcophagus','urns','table-long','urn-broken','bones','urns','sarcophagus','brazier','urns'],
       waterfall:['mushrooms-blue','rocks-moss','stalagmites','mushrooms-blue','reeds','rocks','mushrooms-blue'],sanctum:['pillar-nord','urns','brazier','urn-broken','bones','pillar-nord','urns'],
       claw:['statue','brazier','urns','chains','urn-broken'],encounter:['pillar-nord','brazier','urns','sarcophagus','ritual-altar','pillar-nord','urns','bones','brazier','urns','urn-broken'],exit:['mushrooms-blue','web','bones']},
     'dungeon-auto-14nlua8':{
       entry:['pillar-dwemer','dwemer-pipes','dwemer-gear','brazier','pillar-dwemer'],research:['table-long','bookshelf','chair','bedroll','crates','barrel','lantern','sacks','table-round','alchemy'],
       cavern:['stalagmites','mushrooms-blue','rocks-moss','ore-vein','mushrooms-blue','stalagmites','rocks','web'],pistons:['pillar-dwemer','dwemer-pipes','dwemer-gear','dwemer-pipes','chains','dwemer-gear','pillar-dwemer','dwemer-pipes','brazier','dwemer-gear'],
       boilery:['dwemer-pipes','dwemer-gear','dwemer-pipes','chains','dwemer-gear','brazier','dwemer-pipes','dwemer-gear','pillar-dwemer','dwemer-pipes','dwemer-gear','crates'],
       falmer:['stalagmites','mushrooms-blue','bones','tent','web','mushrooms-blue','bedroll','rocks','web','bones'],aedrome:['pillar-dwemer','dwemer-gear','dwemer-pipes','brazier','pillar-dwemer','dwemer-gear','chains','pillar-dwemer','dwemer-pipes','brazier','dwemer-gear','pillar-dwemer'],
       'key-room':['dwemer-gear','dwemer-pipes','pillar-dwemer','crates','dwemer-gear','chains'],encounter:['pillar-dwemer','dwemer-pipes','dwemer-gear','bookshelf','table-long','brazier','pillar-dwemer','dwemer-gear','lantern','dwemer-pipes'],exit:['pillar-dwemer','dwemer-pipes','dwemer-gear']}
   }[s.id];
   if(rooms) for(const room of s.artRooms||[]){
     const candidates=[];
     for(let y=room.y-room.ry;y<=room.y+room.ry;y++)for(let x=room.x-room.rx;x<=room.x+room.rx;x++){
       const k=key(x,y),ch=s.rows[y]?.[x];if(ch!=='.'||reserved.has(k)||occupied.has(k))continue;
       const near=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>['#','c','R','W'].includes(s.rows[y+dy]?.[x+dx])).length;
       if(near)candidates.push({x,y,score:near*2+hash(s.id+room.id+k)%100/100});
     }
     const used=[];for(const type of rooms[room.id]||[]){
       candidates.sort((a,b)=>(b.score+Math.min(4,...used.map(q=>Math.hypot(b.x-q.x,b.y-q.y))))-(a.score+Math.min(4,...used.map(q=>Math.hypot(a.x-q.x,a.y-q.y)))));
       const p=candidates.find(p=>!occupied.has(key(p.x,p.y))&&used.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>1.1));if(!p)break;
       used.push(p);add({...one(p,'.'),scale:['bones','web','mushrooms-blue','urn-broken','reeds'].includes(type)?.74:.96,decor:true},type);
     }
   }

   for(let y=1;y<s.rows.length-1;y++)for(let x=1;x<s.rows[y].length-1;x++){
     const ch=s.rows[y][x],k=key(x,y);if(occupied.has(k)||reserved.has(k))continue;
     const n=hash(s.id+':'+k),near=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>['#','c','R','W'].includes(s.rows[y+dy]?.[x+dx])).length,adj=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>['.','d','g','n','k'].includes(s.rows[y+dy]?.[x+dx]));
     let type=null,scale=.65,isGround=false;
     if(s.dungeon){
       if(ch==='c'&&['cave','mine','ice','ash'].includes(theme)&&adj&&n%5===0){const pool=theme==='ice'?['ice-crystals','rocks-snow']:theme==='ash'?['rocks-ash','shrub-ash']:['stalagmites','rocks-moss','rocks'];type=pool[n%pool.length];scale=.85;}
       if(ch==='#'&&near>=2&&n%19===0)type=theme==='dwemer'?'pillar-dwemer':['crypt','fort'].includes(theme)?'pillar-nord':null;
       if(['.','d','g'].includes(ch)&&near&&n%12===0&&decor<35){const pool=theme==='crypt'?['bones','urn-broken','web','chains']:theme==='dwemer'?['chains','dwemer-pipes','dwemer-gear']:['cave','mine'].includes(theme)?['mushrooms-blue','web','bones']:['coast-grass','bedroll','tundra-grass'];type=pool[n%pool.length];scale=.43;isGround=true;decor++;}
     }else if(!s.interior){
       if(ch==='#'&&near&&n%25===0){type=theme==='markarth'?'pillar-dwemer':theme==='falkreath'?'fence-wood':'lantern';scale=.83;}
       if(ch==='g'&&n%27===0&&decor<30){const pool=cold?['tundra-grass','rocks-snow']:theme==='ash'?['shrub-ash','rocks-ash','mushrooms-ash']:theme==='morthal'?['reeds','swamp-roots']:['tundra-grass','coast-grass','rocks-moss'];type=pool[n%pool.length];scale=.42;isGround=true;decor++;}
     }
     if(type)add({...one({x,y},ch),scale,decor:isGround,overlay:!isGround},type);
   }
   cache.set(s,out);return out;
 }
 function byCell(s,x,y){let m=byCellCache.get(s);if(!m){m=new Map();for(const o of create(s))for(const c of o.cells)m.set(key(c.x,c.y),o);byCellCache.set(s,m);}return m.get(key(x,y))||null;}
 function project(s,g,seen=null){if(!s)return [];const base=window.MareSceneData.makeGrid(s).grid;if(base.w!==g.w||base.h!==g.h)return [];const out=create(s).filter(p=>!['D','O'].includes(p.char)&&p.cells.every(c=>(!seen||seen.has(key(c.x,c.y)))&&g.cells[key(c.x,c.y)]===base.cells[key(c.x,c.y)]));for(const [k,v] of Object.entries(g.cells||{})){if(v!=='door'&&v!=='openDoor'||seen&&!seen.has(k))continue;const [x,y]=k.split('_').map(Number),type=door(s.theme,v==='openDoor');out.push({id:s.id+':door:'+k,x,y,w:1,h:1,cells:[{x,y}],type,label:labels[type],char:v==='door'?'D':'O'});}return out;}
 function terrainProp(type,theme){if(type==='door'||type==='openDoor')return door(theme,type==='openDoor');if(type==='tree')return ['ice','snow','winterhold','dawnstar','windhelm'].includes(theme)?'pine-snow':theme==='ash'?'shrub-ash':theme==='riften'?'birch-red':'pine';if(type==='rock')return theme==='ash'?'rocks-ash':theme==='ice'?'rocks-snow':['cave','mine'].includes(theme)?'stalagmites':'rocks';if(type==='bush')return 'shrub';return null;}
 window.MareMapProps={create,byCell,url,labels,terrainProp,project,door};
})();
