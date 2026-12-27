const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'../..');
global.window=global;
for(const f of ['grid-core','game-scene-data','city-maps-data','world-map-catalog','dungeon-canonical-profiles','dungeon-maps-data'])require(path.join(ROOT,f+'.js'));
const source=JSON.parse(fs.readFileSync(path.join(__dirname,'npc-roster-source.json'),'utf8'));
const norm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]/g,'');
const aliases={
 'whiterun|Рынок и площадь':['whiterun-city','market'],
 'whiterun|Жители':['whiterun-city','residents'],
 'whiterun|Конюшни':['whiterun-stables'],
 'riverwood|Таверна':['riverwood-sleeping-giant'],
 'riverwood|Жители':['riverwood-city','bridge'],
 'riften|Буйная фляга':['dungeon-local-riften-canal-flagon'],
 'riften|Рынок и порт':['riften-city','market'],
 'riften|Район нищих':['riften-city','beggars'],
 'solitude|Бездомные':['solitude-city','homeless'],
 'karthwasten|Шахта Сануарах':['dungeon-local-karthwasten-city-sanuarach'],
 'windhelm|Бездомные':['windhelm-city','homeless'],
 'windhelm|Лодочник':['windhelm-docks','boatman'],
 'kynesgrove|Шахта Горячий Пар':['dungeon-local-kynesgrove-city-steamscorch'],
 'darkwater|Шахта Золотая Скала':['dungeon-local-darkwater-city-goldenrock'],
 'dawnstar|Ртутная шахта':['dungeon-local-dawnstar-city-quicksilver'],
 'dawnstar|Железорудная шахта':['dungeon-local-dawnstar-city-iron-breaker'],
 'markarth|Администрация':['markarth-understone'],
 'markarth|Шахта Сидна':['dungeon-local-markarth-city-cidna'],
 'raven-rock|Шахта Вороньей Скалы':['dungeon-local-raven-rock-city-mine'],
};
const custom={
 'Бьорлам':['whiterun-approach','carriage'],'Сигар':['riften-shore','stables'],'Альфаринн':['windhelm-docks','stables'],'Кибелл':['markarth-approach','carriage'],'Тэер':['solitude-harbor','carriage'],
 'Старый Хролдан':['old-hroldan-inn','rooms'],
 'Эйдис':['old-hroldan-inn','bar'],
 'Олава Немощная':['whiterun-olava'],
 'Ольфина Серая Грива':['whiterun-gray-mane'],
 'Авюльстейн Серая Грива':['whiterun-gray-mane'],
 'Амрен':['whiterun-amren'],'Брейт':['whiterun-amren'],'Саффир':['whiterun-amren'],
 'Алфильд Дочь Битвы':['whiterun-battle-born'],'Бергитта Дочь Битвы':['whiterun-battle-born'],'Идолаф Сын Битвы':['whiterun-battle-born'],'Йон Сын Битвы':['whiterun-battle-born'],'Ларс Сын Битвы':['whiterun-battle-born'],'Олфрид Сын Битвы':['whiterun-battle-born'],
 'Хеймскр':['whiterun-city','talos'],'Свен':['riverwood-sven'],'Хильде':['riverwood-sven'],'Фендрал':['riverwood-faendal'],
 'Из-Самых-Глубин':['riften-shore','pier'],'Титис Улен':['riften-fishery'],'Нилува Хлаалу':['riften-meadery'],'Мадези':['riften-city','market'],'Уэйл':['markarth-nepos','entry']
};
const chosen=new Map(),positions=new Map(),gridCache=new Map();
const unplaced=[],landmarks=[];function sceneOf(id){return MareCityMaps.get(id)||MareDungeonMaps.get(id);}
function resolve(n,l){
 const c=MareCityMaps.cities.find(c=>c.hold===l.hold&&c.name===l.settlement)||
 (l.hold==='Истмарк (Виндхельм)'&&['Порт Виндхельма','Пригород Виндхельма'].includes(l.settlement)?MareCityMaps.cities.find(c=>c.id==='windhelm'):null);
 if(!c)return null;
 if(custom[n.name]){const [id,point]=custom[n.name];return {scene:sceneOf(id),point,method:'authored'};}
 const scenes=MareCityMaps.scenes.filter(s=>s.cityId===c.id);
 const exact=scenes.filter(s=>norm(s.name)===norm(l.place));
 if(exact.length){const s=exact[0];return {scene:s,method:exact.length===1?'exact':'approximate'};}
 if(aliases[c.id+'|'+l.place]){const [id,point]=aliases[c.id+'|'+l.place];return {scene:sceneOf(id),point,method:'authored'};}
 for(const s of scenes.filter(s=>!s.interior)){const p=s.points.find(p=>norm(p.name)===norm(l.place));if(p)return {scene:s,point:p.id,method:'point'};}
 return null;
}
function getGrid(scene){
 if(gridCache.has(scene.id))return gridCache.get(scene.id);
 const {grid,entry}=MareSceneData.makeGrid(scene),reachable=GridCore.reachable(grid,entry,null,grid.w*grid.h*5),reserved=new Set([GridCore.key(entry.x,entry.y),...(scene.points||[]).map(p=>GridCore.key(p.x,p.y)),...(scene.portals||[]).map(p=>GridCore.key(p.x,p.y))]);
 const free=[];for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++){const k=GridCore.key(x,y);if(reachable.has(k)&&GridCore.passable(grid,x,y)&&!reserved.has(k))free.push({x,y,k});}
 const result={grid,entry,free};gridCache.set(scene.id,result);return result;
}
function anchor(n,s,point){
 const p=s.points||[];if(point&&p.some(a=>a.id===point))return p.find(a=>a.id===point);
 const role=n.role||'',patterns=/трактир|хозяин|хозяйка/i.test(role)?/bar|counter|hearth/:/торгов|продав|алхим/i.test(role)?/counter|bar|alchemy|market/:/кузнец/i.test(role)?/forge|anvil|counter/:/ярл/i.test(role)?/throne|court/:/маг|жрец|жриц/i.test(role)?/alchemy|enchanter|shrine|altar/:/страж|хускарл/i.test(role)?/entry|guard|court/:/конюх|перевозчик/i.test(role)?/carriage|stables|entry/:null;
 return patterns&&p.find(a=>patterns.test(a.id))||{x:(s.rows[0].length-1)/2,y:(s.rows.length-1)/2};
}
function hash(v){let h=2166136261;for(const c of v)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
for(const n of source){
 if(n.nonActor){landmarks.push({...n,sceneId:n.landmarkSceneId||null,placement:'landmark',hasPortrait:false});continue;}
 const target=(n.locations||[]).map(l=>resolve(n,l)).find(a=>a?.scene);
 if(!target){unplaced.push({...n,reason:'На карте нет соответствующего места'});continue;}
 const s=target.scene,{free}=getGrid(s),used=positions.get(s.id)||new Set(),p=anchor(n,s,target.point),h=hash(n.id);
 const ordered=free.filter(v=>!used.has(v.k)).sort((a,b)=>{
   const cost=v=>Math.max(Math.abs(v.x-p.x),Math.abs(v.y-p.y))+(hash(v.k+h)%127)/127*.7;
   return cost(a)-cost(b);
 });
 if(!ordered.length){unplaced.push({...n,reason:'Нет свободной клетки в этой сцене'});continue;}
 const {x,y,k}=ordered[0];used.add(k);positions.set(s.id,used);
 chosen.set(n.id,{...n,sceneId:s.id,x,y,placement:target.method,hasPortrait:fs.existsSync(path.join(ROOT,'img/npcs',n.id+'.webp'))});
}
const list=[...chosen.values(),...unplaced.map(n=>({...n,sceneId:null,hasPortrait:fs.existsSync(path.join(ROOT,'img/npcs',n.id+'.webp'))})),...landmarks];
const payload=JSON.stringify(list);
fs.writeFileSync(path.join(ROOT,'npc-catalog-data.js'),'// Static visual NPC roster from holds-data and stable portrait manifest.\nwindow.MareNpcRoster='+payload+';\n');
console.log('NPC total',list.length-landmarks.length,'landmarks',landmarks.length,'placed',chosen.size,'unplaced',unplaced.length,'scenes',positions.size,'portraits',list.filter(n=>n.hasPortrait).length);
console.log('Unplaced:',unplaced.map(n=>n.name+' / '+n.locations[0].place).join('; '));
