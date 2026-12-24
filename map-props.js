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
 'word-wall statue puzzle-pillar oculory ore-vein tent prison-cage lever training-dummy cave-fern moss-boulder',
 'mead-vat mead-vat-open fish-table fish-barrel',
 'shrine-azura shrine-boethiah shrine-mephala dunmer-lantern dunmer-urn redoran-banner',
 'telvanni-staff-table winterhold-focus winterhold-garden grave-marker earth-stone grain-mill ritual-font sleeping-tree canticle-tree wrecked-ship standing-stone moored-ship rowboat-dungeon sawmill-dungeon sun-goddess bromjunaar-shrine dagon-shrine falmer-sanctuary-statue azura-shrine atronach-forge daedric-gauntlet septimus-lockbox'
 ];
 const ru=[
 'Кузнечный горн|Наковальня|Точильный камень|Верстак кузнеца|Алхимическая лаборатория|Пентаграмма душ|Дубильная рама|Плавильня|Котелок|Очаг|Колода дровосека|Столярный верстак',
 'Кровать|Двуспальная кровать|Обеденный стол|Круглый стол|Стул|Скамья|Барная стойка|Прилавок|Сундук|Бочка|Ящики|Мешки|Книжный стеллаж|Шкаф|Трон|Ковёр',
 'Хвойное дерево|Берёза|Златолист|Куст|Камни|Колодец|Торговый лоток|Повозка|Сено|Святилище|Саркофаг|Жаровня',
 'Деревянный мост|Каменный мост|Каменная лестница|Деревянная лестница|Частокол|Низкая стена|Нордская колонна|Двемерская колонна|Фонарь|Знамя|Окно|Арочный вход',
 'Снежная ель|Заснеженные камни|Ледяные кристаллы|Трава тундры|Камни с мхом|Болотные корни|Камыши|Красная берёза|Вулканические камни|Куст пепельных земель|Пепельные грибы|Прибрежная трава',
 'Урны|Разбитая урна|Кости|Паутина|Пещерные грибы|Сталагмиты|Двемерский механизм|Двемерские трубы|Спальный мешок|Костёр|Ритуальный алтарь|Цепи',
 'Закрытая дверь|Открытая дверь|Закрытая решётка|Открытая решётка|Двемерская дверь закрыта|Двемерская дверь открыта|Сундук|Открытый сундук|Пустой сундук|Саркофаг|Открытый саркофаг|Пустая бочка',
 'Стена Слова|Статуя|Колонна головоломки|Окулярий|Рудная жила|Палатка|Клетка|Рычаг|Тренировочный манекен|Папоротник|Камень с корнями',
 'Закрытый чан медоварни|Открытый чан медоварни|Стол для обработки улова|Бочка с рыбой',
 'Святилище Азуры|Святилище Боэтии|Святилище Мефалы|Данмерский фонарь|Данмерская урна|Знамя Дома Редоран',
 'Стол зачарования посохов (сюжетный)|Магический фокус Коллегии|Сад архимага|Старая могильная плита|Камень Земли|Зерновая мельница|Каменная ритуальная чаша|Сонное Дерево|Певчее дерево|Разбитый корабль|Камень судьбы|Пришвартованный корабль|Лодка|Лесопильный стан|Статуя Меридии|Святилище Бромьюнар|Статуя Мерунеса Дагона|Статуя снежного эльфа|Статуя Азуры|Кузница атронахов|Даэдрическая перчатка|Двемерский куб Септимия'
 ];
 const labels={};groups.forEach((g,i)=>g.split(' ').forEach((k,j)=>labels[k]=ru[i].split('|')[j]));
 Object.assign(labels,{'stalhrim-deposit':'Древняя залежь сталгрима','ice-throne':'Ледяной трон','airship-wreck':'Обломки необычного судна'});
 const vectorProps=new Set(['stalhrim-deposit','ice-throne','airship-wreck']);
 const cache=new WeakMap(),byCellCache=new WeakMap(),key=(x,y)=>x+'_'+y;
 const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
 const door=(theme,open)=>'door-'+(theme==='dwemer'||theme==='markarth'?'dwemer':theme==='crypt'||theme==='fort'?'iron':'wood')+'-'+(open?'open':'closed');
 function url(type){return window.MareMapMaterials.artUrl('img/scenes/objects/'+type+(vectorProps.has(type)?'.svg':'.webp'));}
 function area(s,ch){
   const out=[],seen=new Set(),h=s.rows.length,w=s.rows[0].length;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     if(s.rows[y][x]!==ch||seen.has(key(x,y)))continue;
     const q=[{x,y}];seen.add(key(x,y));
     for(let i=0;i<q.length;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=q[i].x+dx,ny=q[i].y+dy,k=key(nx,ny);if(nx>=0&&ny>=0&&nx<w&&ny<h&&s.rows[ny][nx]===ch&&!seen.has(k)){seen.add(k);q.push({x:nx,y:ny});}}
     const x0=Math.min(...q.map(p=>p.x)),y0=Math.min(...q.map(p=>p.y));out.push({x:x0,y:y0,w:Math.max(...q.map(p=>p.x))-x0+1,h:Math.max(...q.map(p=>p.y))-y0+1,cells:q,char:ch});
   }return out;
 }

 // For city stairs/bridges, describe a real structure at tactical scale.
 // Water on opposite sides identifies a bridge even when the map author
 // used the stair character to represent its raised crossing.
 function structureSpec(s,p,type){
   if((s.dungeon&&!s.structuralDecks)||!/^stairs-|^bridge-/.test(type))return null;
   let wx=0,wy=0,ox=0,oy=0,waterSides=[0,0,0,0];
   const cells=new Set(p.cells.map(c=>key(c.x,c.y)));
   for(const c of p.cells)for(const [i,[dx,dy]] of [[-1,0],[1,0],[0,-1],[0,1]].entries()){
     const x=c.x+dx,y=c.y+dy;if(cells.has(key(x,y)))continue;
     const t=s.rows[y]?.[x];if(t==='W'){waterSides[i]++;if(dx)wx++;else wy++;}
     else if(['.','g','n','d','k','s','f'].includes(t)){if(dx)ox++;else oy++;}
   }
   const acrossWater=(waterSides[0]>0&&waterSides[1]>0)||(waterSides[2]>0&&waterSides[3]>0);
   const bridge=type.startsWith('bridge')||acrossWater;
   let axis='y';
   if(bridge&&wx!==wy)axis=wx>wy?'y':'x';
   else if(s.interior||s.structuralDecks)axis=p.w>p.h?'x':p.h>p.w?'y':ox>oy?'x':'y';
   else if(p.w===p.h&&ox>oy*1.6)axis='x';
   const material=type.endsWith('wood')?'wood':'stone';
   const run=axis==='x'?p.w:p.h,span=axis==='x'?p.h:p.w;
   return {kind:bridge?'bridge':'stairs',axis,material,run,span,treads:Math.max(3,Math.round(run*48/(bridge?(material==='wood'?10:22):(material==='wood'?11:13))))};
 }
 function structureUrl(p){
   const z=p.structure;if(!z)return url(p.type);
   const S=48,W=p.w*S,H=p.h*S,cross=z.span*S,run=z.run*S,wood=z.material==='wood',bridge=z.kind==='bridge';
   const rail=Math.min(S*.19,cross*.17),n=z.treads,step=run/n;
   const dark=wood?'#463525':'#575750',mid=wood?'#8f6947':'#9a9685',light=wood?'#b08a60':'#c3bca4';
   const transform=z.axis==='x'?'translate(0 '+H+') rotate(-90)':'';
   let a='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'"><g transform="'+transform+'">';
   a+='<rect x="1" y="1" width="'+(cross-2)+'" height="'+(run-2)+'" rx="2" fill="'+dark+'"/>';
   for(let i=0;i<n;i++){
     const y=i*step+1,hh=Math.max(1,step-1);
     a+='<rect x="'+rail+'" y="'+y+'" width="'+(cross-2*rail)+'" height="'+hh+'" fill="'+mid+'"/>';
     // Stagger the stone joint or wooden board across each tread.
     if(!wood)for(let x=rail+((i%2)?20:38);x<cross-rail;x+=38)a+='<path d="M'+x+' '+y+'v'+hh+'" stroke="'+dark+'" opacity=".65"/>';
     a+='<path d="M'+rail+' '+y+'H'+(cross-rail)+'" stroke="'+light+'" stroke-width="'+(bridge?1:1.6)+'"/>';
     a+='<path d="M'+rail+' '+(y+hh-.8)+'H'+(cross-rail)+'" stroke="'+dark+'" stroke-width="'+(bridge?1:2.1)+'"/>';
   }
   for(const x of [rail/2,cross-rail/2]){
     a+='<path d="M'+x+' 1V'+(run-1)+'" stroke="'+dark+'" stroke-width="'+rail+'" stroke-linecap="round"/>';
     a+='<path d="M'+(x-rail*.2)+' 2V'+(run-2)+'" stroke="'+light+'" stroke-width="2" stroke-linecap="round"/>';
     for(let y=rail;y<run;y+=S*1.4)a+='<rect x="'+(x-rail*.39)+'" y="'+(y-rail*.34)+'" width="'+(rail*.78)+'" height="'+(rail*.68)+'" rx="1" fill="'+mid+'" stroke="'+dark+'" stroke-width="1"/>';
   }
   a+='</g></svg>';
   return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(a);
 }
 function create(s){
   if(s.pairOf){if(cache.has(s))return cache.get(s);const b=window.MareDungeonMaps.get(s.pairOf),out=create(b).map(p=>{const x=s.w-p.x-p.w,y=s.h-p.y-p.h;return {...p,x,y,cells:p.cells.map(c=>({...c,x:s.w-1-c.x,y:s.h-1-c.y})),id:s.id+':'+p.type+':'+x+'_'+y};});cache.set(s,out);return out;}
   if(cache.has(s))return cache.get(s);if(Array.isArray(s.visualProps)){cache.set(s,s.visualProps);return s.visualProps;}
   const out=[],occupied=new Set(),kind=s.propKind||'',theme=s.theme||'',cold=['snow','winterhold','dawnstar','windhelm','ice'].includes(theme);
   const one=(p,ch)=>({...p,w:1,h:1,cells:[{x:p.x,y:p.y}],char:ch});
   function add(a,type){if(!labels[type]||a.cells.some(c=>occupied.has(key(c.x,c.y))))return false;const structure=structureSpec(s,a,type);out.push({...a,...(structure?{structure,stretch:false}:{}),id:s.id+':'+type+':'+a.x+'_'+a.y,type,label:labels[type]});for(const c of a.cells)occupied.add(key(c.x,c.y));return true;}
   for(const p of s.featureProps||[])if((p.cells||[p]).every(c=>s.rows[c.y]?.[c.x]===p.char))add(p.cells?{...p,stretch:p.stretch||p.type==='word-wall'}:one(p,p.char),p.type==='rocks-moss'&&p.decor&&['dungeon-auto-105mcbg','dungeon-auto-4m3xb5'].includes(s.id)?'cave-fern':p.type);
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
   for(const a of area(s,'k'))if(!((s.shipVisual||['dungeon-auto-1qbjkzo','dungeon-auto-1rfeieo'].includes(s.id))&&a.cells.length>20)&&(s.dungeon||a.cells.length<=9&&Math.max(a.w,a.h)<=5)&&(s.raisedDeck&&a.cells.every(p=>p.x>=s.raisedDeck.x&&p.x<s.raisedDeck.x+s.raisedDeck.w&&p.y>=s.raisedDeck.y&&p.y<s.raisedDeck.y+s.raisedDeck.h)||a.cells.some(p=>[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>['W',...(s.structuralDecks?['c']:[])].includes(s.rows[p.y+dy]?.[p.x+dx])))))add({...a,stretch:true},s.stoneBridge||theme==='markarth'||theme==='crypt'?'bridge-stone':'bridge-wood');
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
   // All atlas-adapted rooms now receive local small-scale accents, selected
   // from their authored tags. These are loose clutter, never new loot,
   // stations or collision objects. The two hand-curated rooms sets above
   // retain their individually placed compositions.
   const roomAccents=room=>{
     const tags=new Set(room.tags||[]),id=room.id;
     const palette={
       cave:['bones','mushrooms-blue','web','rocks-moss'],
       mine:['sacks','lantern','mushrooms-blue','bones'],
       ice:['ice-crystals','rocks-snow','bones','web'],
       fort:['sacks','lantern','urn-broken','chains'],
       crypt:tags.has('dunmer-crypt')?['dunmer-urn','dunmer-lantern','bones','urn-broken']:['urns','urn-broken','bones','web'],
       dwemer:['chains','dwemer-gear','dwemer-pipes','lantern']
     };
     const types=[];
     if(tags.has('bed')||tags.has('fire')||['camp','guard','expedition','guild'].includes(id))types.push('bedroll','sacks','lantern');
     if(tags.has('ore')||tags.has('forge'))types.push('sacks','crates','lantern');
     if(tags.has('crates')||['store','work','side'].includes(id))types.push('sacks','crates','barrel');
     if(tags.has('water'))types.push('rocks-moss','reeds','mushrooms-blue');
     if(tags.has('moss'))types.push('cave-fern','cave-fern','mushrooms-blue');
     if(tags.has('tombs')||tags.has('altar')||tags.has('wordwall'))types.push('urns','bones','urn-broken','urns');
     if(tags.has('web')||tags.has('bones'))types.push('web','bones','mushrooms-blue');
     if(tags.has('gear')||tags.has('pipes')||tags.has('oculory'))types.push('dwemer-gear','dwemer-pipes','chains');
     if(tags.has('prison')||id==='prison')types.push('chains','sacks','bones');
     if(tags.has('laboratory'))types.push('urns','sacks','lantern');
     if(tags.has('bar')||id==='guild')types.push('barrel','sacks','lantern','rug');
     const pool=palette[theme]||palette.cave;
     for(let i=0;i<Math.max(3,Math.min(7,Math.round(room.rx*room.ry/5)));i++)types.push(pool[(hash(s.id+id)+i)%pool.length]);
     return types.slice(0,12);
   };
   if(s.artRooms) for(const room of s.artRooms){
     const candidates=[];
     for(let y=room.y-room.ry;y<=room.y+room.ry;y++)for(let x=room.x-room.rx;x<=room.x+room.rx;x++){
       const k=key(x,y),ch=s.rows[y]?.[x];if(ch!=='.'||reserved.has(k)||occupied.has(k))continue;
       const near=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>['#','c','R','W'].includes(s.rows[y+dy]?.[x+dx])).length;
       if(near)candidates.push({x,y,score:near*2+hash(s.id+room.id+k)%100/100});
     }
     const used=[];for(const type of (rooms?rooms[room.id]||[]:roomAccents(room))){
       candidates.sort((a,b)=>(b.score+Math.min(4,...used.map(q=>Math.hypot(b.x-q.x,b.y-q.y))))-(a.score+Math.min(4,...used.map(q=>Math.hypot(a.x-q.x,a.y-q.y)))));
       const p=candidates.find(p=>!occupied.has(key(p.x,p.y))&&used.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>1.1));if(!p)break;
       used.push(p);add({...one(p,'.'),scale:rooms?(['bones','web','mushrooms-blue','urn-broken','reeds'].includes(type)?.74:.96):(['bones','web','mushrooms-blue','urn-broken','reeds','chains'].includes(type)?.55:.70),decor:true},type);
     }
   }

   for(let y=1;y<s.rows.length-1;y++)for(let x=1;x<s.rows[y].length-1;x++){
     const ch=s.rows[y][x],k=key(x,y);if(occupied.has(k)||reserved.has(k))continue;
     const n=hash(s.id+':'+k),near=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>['#','c','R','W'].includes(s.rows[y+dy]?.[x+dx])).length,adj=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>['.','d','g','n','k'].includes(s.rows[y+dy]?.[x+dx]));
     let type=null,scale=.65,isGround=false;
     if(s.dungeon){
       if(ch==='c'&&['cave','mine','ice','ash'].includes(theme)&&adj&&n%5===0){const pool=theme==='ice'?['ice-crystals','rocks-snow']:theme==='ash'?['rocks-ash','shrub-ash']:['stalagmites','moss-boulder','rocks'];type=pool[n%pool.length];scale=.85;}
       if(ch==='#'&&near>=2&&n%19===0)type=theme==='dwemer'?'pillar-dwemer':['crypt','fort'].includes(theme)?'pillar-nord':null;
       if(['.','d','g'].includes(ch)&&near&&n%12===0&&decor<35){const pool=theme==='crypt'?['bones','urn-broken','web','chains']:theme==='dwemer'?['chains','dwemer-pipes','dwemer-gear']:['cave','mine'].includes(theme)?['mushrooms-blue','web','bones','cave-fern']:['coast-grass','bedroll','tundra-grass'];type=pool[n%pool.length];scale=.43;isGround=true;decor++;}
     }else if(!s.interior){
       if(ch==='#'&&near&&n%25===0){type=theme==='markarth'?'pillar-dwemer':theme==='falkreath'?'fence-wood':'lantern';scale=.83;}
       if(ch==='g'&&['mor-khazgur-city','old-hroldan-city'].includes(s.id)&&n%17===0&&decor<45){type='cave-fern';scale=.6;isGround=true;decor++;}
       if(!type&&ch==='g'&&n%27===0&&decor<30){const pool=cold?['tundra-grass','rocks-snow']:theme==='ash'?['shrub-ash','rocks-ash','mushrooms-ash']:theme==='morthal'?['reeds','swamp-roots']:['tundra-grass','coast-grass','rocks-moss'];type=pool[n%pool.length];scale=.42;isGround=true;decor++;}
     }
     if(type)add({...one({x,y},ch),scale,decor:isGround,overlay:!isGround},type);
   }
   cache.set(s,out);return out;
 }
 function byCell(s,x,y){let m=byCellCache.get(s);if(!m){m=new Map();for(const o of create(s))for(const c of o.cells)m.set(key(c.x,c.y),o);byCellCache.set(s,m);}return m.get(key(x,y))||null;}
 function project(s,g,seen=null){if(!s)return [];const base=window.MareSceneData.makeGrid(s).grid;if(base.w!==g.w||base.h!==g.h)return [];const out=create(s).filter(p=>!['D','O'].includes(p.char)&&p.cells.every(c=>(!seen||seen.has(key(c.x,c.y)))&&g.cells[key(c.x,c.y)]===base.cells[key(c.x,c.y)]));for(const [k,v] of Object.entries(g.cells||{})){if(v!=='door'&&v!=='openDoor'||seen&&!seen.has(k))continue;const [x,y]=k.split('_').map(Number),type=door(s.theme,v==='openDoor');out.push({id:s.id+':door:'+k,x,y,w:1,h:1,cells:[{x,y}],type,label:labels[type],char:v==='door'?'D':'O'});}return out;}
 function terrainProp(type,theme){if(type==='door'||type==='openDoor')return door(theme,type==='openDoor');if(type==='tree')return ['ice','snow','winterhold','dawnstar','windhelm'].includes(theme)?'pine-snow':theme==='ash'?'shrub-ash':theme==='riften'?'birch-red':'pine';if(type==='rock')return theme==='ash'?'rocks-ash':theme==='ice'?'rocks-snow':['cave','mine'].includes(theme)?'stalagmites':'rocks';if(type==='bush')return 'shrub';return null;}
 window.MareMapProps={create,byCell,url,labels,terrainProp,project,door,structureUrl,structureSpec};
})();
