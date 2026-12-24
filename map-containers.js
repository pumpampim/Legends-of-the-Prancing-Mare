// Spatial projection of existing currentDungeon items. Single loot/reward
// source; positions only, no second inventory or reward queue.
(function(){
 const G=()=>window.GridCore,key=(x,y)=>G().key(x,y),identity=d=>d?JSON.stringify([d.presetId||'',d.openedAt||0,d.name||'']):'';
 const items=d=>Array.isArray(d?.items)?d.items:[],inBounds=(g,p)=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<g.w&&p.y<g.h;
 function mapActive(d,ctl=d.sceneControl){const dg=d.currentDungeon;if(!dg||!ctl?.enabled||ctl.mode==='city'||!d.grid&&!ctl.templateId)return false;const id=String(ctl.templateId||'');if(id&&!id.startsWith('dungeon-'))return false;if(id&&dg.presetId&&id!=='dungeon-'+dg.presetId)return false;return true;}
 function positions(d,g=d.grid){if(!g||g.mapContainers?.dungeonKey!==identity(d.currentDungeon))return [];const ids=new Set(items(d.currentDungeon).map(c=>String(c.id)));return (g.mapContainers.positions||[]).filter(p=>ids.has(p.id)&&inBounds(g,p)&&(p.ground===true?!g.cells?.[key(p.x,p.y)]:g.cells?.[key(p.x,p.y)]==='container'));}
 function clear(g){if(!g)return g;const next={...g,cells:{...(g.cells||{})}};for(const k of Object.keys(next.cells))if(next.cells[k]==='container')delete next.cells[k];delete next.mapContainers;return next;}
 function kind(label){const s=String(label||'').toLowerCase();return /урна|горшок/.test(s)?'urns':/саркофаг/.test(s)?'sarcophagus-closed':/бочк/.test(s)?'barrel':/мешок|мешки|сумк/.test(s)?'sacks':/ящик/.test(s)?'crates':/полк|стеллаж/.test(s)?'bookshelf':/останки|кости/.test(s)?'bones':'chest-closed';}
 function groundItem(c){return Number(c?.gold||0)===0&&Array.isArray(c?.items)&&c.items.length===1&&c.items[0]?.name?c.items[0]:null;}
 function groundArt(it){const url=window.itemArtUrl?.(it);return /^img\/items(?:\/gear)?\/[a-z0-9-]+\.webp$/.test(url||'')?url:'img/items/misc.webp';}
 function sprite(p){return p.searched?({'chest-closed':'chest-empty','sarcophagus-closed':'sarcophagus-open',barrel:'barrel-empty'}[p.kind]||p.kind):p.kind;}
 function occupied(g,p){return Object.values(g.tokens||{}).some(t=>G().footprint(t).some(c=>c.x===p.x&&c.y===p.y));}
 const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
 function templatePoints(d,g){const t=window.MareDungeonMaps?.get(d.sceneControl?.templateId||g.templateId||'');return t?.dungeon&&t.rows?.length===g.h&&t.rows[0].length===g.w?t.points||[]:[];}
 function anchor(d,g){const e=templatePoints(d,g).find(p=>p.id==='entry');if(inBounds(g,e)&&G().passable(g,e.x,e.y))return e;const hero=Object.values(g.tokens||{}).find(t=>t.kind==='p'&&inBounds(g,t)&&G().passable(g,t.x,t.y));if(hero)return hero;const c={x:Math.floor(g.w/2),y:Math.floor(g.h/2)};if(G().passable(g,c.x,c.y))return c;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G().passable(g,x,y))return {x,y};return null;}
 function free(d,g,p){return inBounds(g,p)&&!g.cells?.[key(p.x,p.y)]&&!occupied(g,p)&&!positions(d,g).some(q=>q.ground&&q.x===p.x&&q.y===p.y)&&!templatePoints(d,g).some(q=>q.x===p.x&&q.y===p.y)&&!Object.values(g.runes||{}).some(q=>q.x===p.x&&q.y===p.y)&&!Object.values(g.lights||{}).some(q=>!q.follow&&q.x===p.x&&q.y===p.y);}
 // Check potential connectivity with doors open as well as current route.
 function reachable(g,a,open=false){if(!a)return new Set();if(open){g={...g,cells:{...g.cells}};for(const k in g.cells)if(g.cells[k]==='door')g.cells[k]='openDoor';}return G().reachable(g,a,null,g.w*g.h*5);}
 function tryPlace(d,g,p,a,before,now){if(!free(d,g,p)||!a||!before.has(key(p.x,p.y))||key(p.x,p.y)===key(a.x,a.y))return false;const k=key(p.x,p.y);g.cells[k]='container';const after=reachable(g,a,true),live=reachable(g,a);if(after.size!==before.size-1||live.size!==now.size-(now.has(k)?1:0)){delete g.cells[k];return false;}return true;}
 function reconcile(d,g=d.grid,ctl=d.sceneControl,force=false){
   if(!g)return g;const dg=d.currentDungeon,wanted=identity(dg),same=g.mapContainers?.dungeonKey===wanted,ctx={...d,grid:g,sceneControl:ctl};
   if(!dg||!same&&g.mapContainers)g=clear(g);if(!mapActive({...ctx,grid:g},ctl))return g;
   const next={...g,cells:{...(g.cells||{})}},old=positions({...d,grid:next},next).map(p=>({...p})),kept=new Set(old.map(p=>key(p.x,p.y)));
   for(const k of Object.keys(next.cells))if(next.cells[k]==='container'&&!kept.has(k))delete next.cells[k];
   const manualOnly=same&&g.mapContainers?.manualOnly&&!force,placed=new Set(old.map(p=>p.id)),a=anchor({...ctx,grid:next},next);
   if(!manualOnly&&a)for(const c of items(dg)){
    const id=String(c.id);if(!id||placed.has(id))continue;
    const before=reachable(next,a,true),now=reachable(next,a),candidates=[];
    for(const k of before){const [x,y]=k.split('_').map(Number),p={x,y};if(!free({...ctx,grid:next},next,p)||k===key(a.x,a.y))continue;const near=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dy])=>!G().passable(next,x+dx,y+dy)).length,spread=old.length?Math.min(...old.map(q=>G().feet(q,p))):30;candidates.push({...p,score:near*90+Math.min(40,spread)*3+Math.min(35,G().feet(a,p))+hash(wanted+id+k)%29});}
    candidates.sort((a,b)=>b.score-a.score||a.y-b.y||a.x-b.x);const p=candidates.find(p=>tryPlace({...ctx,grid:next},next,p,a,before,now));if(p){old.push({id,x:p.x,y:p.y,kind:kind(c.label)});placed.add(id);}
   }
   next.mapContainers={dungeonKey:wanted,positions:old,...(manualOnly?{manualOnly:true}:{})};return next;
 }
 function needsInit(d){return mapActive(d)&&d.grid?.mapContainers?.dungeonKey!==identity(d.currentDungeon);}
 function move(d,id,x,y){if(!mapActive(d))throw Error('Открой карту текущего данжа.');const dg=d.currentDungeon,c=items(dg).find(c=>String(c.id)===String(id));if(!c)throw Error('Контейнер не найден.');const base=d.grid?.mapContainers?.dungeonKey===identity(dg)?d.grid:clear(d.grid),next={...base,cells:{...base.cells}};let list=positions(d,next).map(p=>({...p}));const old=list.find(p=>p.id===String(id));if(old&&old.x===x&&old.y===y)return next;if(old){delete next.cells[key(old.x,old.y)];list=list.filter(p=>p.id!==String(id));}
 next.mapContainers={dungeonKey:identity(dg),positions:list};const a=anchor(d,next),p={x,y};const isGround=old?.ground===true&&!!groundItem(c);if(isGround?(!free(d,next,p)||!reachable(next,a,true).has(key(x,y))):!tryPlace(d,next,p,a,reachable(next,a,true),reachable(next,a)))throw Error('Нужна свободная достижимая клетка, не перекрывающая проход.');list.push({id:String(id),x,y,kind:kind(c.label),...(isGround?{ground:true}:{})});return next;}
 function setGround(d,id,on){if(!mapActive(d))throw Error('Открой карту текущего данжа.');const dg=d.currentDungeon,c=items(dg).find(c=>String(c.id)===String(id)),g=d.grid;
 if(!groundItem(c))throw Error('На пол можно положить только один вид предмета без золота.');
 if((dg.lootTaken||[]).map(String).includes(String(id)))throw Error('Добыча уже забрана.');
 const list=positions(d,g).map(p=>({...p})),p=list.find(p=>p.id===String(id));if(!p)throw Error('Сначала размести предмет.');
 if(!!p.ground===!!on)return g;const next={...g,cells:{...g.cells},mapContainers:{...g.mapContainers,positions:list}},k=key(p.x,p.y);
 if(on){delete next.cells[k];p.ground=true;}else{const a=anchor(d,next);delete p.ground;next.mapContainers.positions=list.filter(q=>q.id!==p.id);if(!tryPlace(d,next,p,a,reachable(next,a,true),reachable(next,a)))throw Error('Здесь контейнер перекроет проход.');next.mapContainers.positions=list;}
 return next;}
 function canSearch(d,uid,id){const ctl=d.sceneControl||{},dg=d.currentDungeon;if(!ctl.enabled||!dg)return {ok:true};if(!mapActive(d))return {ok:false,reason:'Сейчас открыта другая сцена. Вернись в карту данжа.'};const p=positions(d).find(v=>v.id===String(id));if(!p)return {ok:false,reason:'Мастер ещё не разместил контейнер на карте.'};const t=d.grid?.tokens?.[G().tokenKey('p',uid)],hero=d.participants?.[uid];if(!t||!hero||hero.fallen||Number(hero.curHp)<=0)return {ok:false,reason:'Герой не находится на поле.'};if(G().feet(t,p)>5||!G().losFigures(d.grid,t,p))return {ok:false,reason:'Подойди к контейнеру на расстояние до 5 фт в прямой видимости.'};if(window.MareSceneSession&&!window.MareSceneSession.isMember(d,uid))return {ok:false,reason:'Нет доступа к активной сессии.'};if(ctl.fog&&window.MareSceneSession&&!window.MareSceneSession.visibility(d,uid,t)?.visible.has(key(p.x,p.y)))return {ok:false,reason:'Контейнер вне текущей видимости.'};return {ok:true};}
 function assertSearch(d,uid,id){const a=canSearch(d,uid,id);if(!a.ok)throw Error(a.reason);}
 function visible(d,uid,seen,current=seen){if(!mapActive(d))return [];const dg=d.currentDungeon,taken=new Set((dg.lootTaken||[]).map(String)),byId=new Map(items(dg).map(c=>[String(c.id),c]));return positions(d).flatMap(p=>{const k=key(p.x,p.y),c=byId.get(p.id),searched=taken.has(p.id);if(seen&&!seen.has(k))return [];if(p.ground){const it=groundItem(c);if(!it||searched||current&&!current.has(k))return [];return [{...p,label:String(it.name).slice(0,100),art:groundArt(it),searched:false,inRange:uid?canSearch(d,uid,p.id).ok:false}];}return [{...p,label:String(c?.label||'Контейнер').slice(0,100),searched,inRange:uid?canSearch(d,uid,p.id).ok:false}];});}

 window.MareMapContainers={identity,mapActive,positions,clear,reconcile,needsInit,move,setGround,groundItem,kind,sprite,canSearch,assertSearch,visible};
})();
