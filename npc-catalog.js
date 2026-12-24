/* NPC presentation only. Stable IDs are the shared asset keys. No NPC is
 * added to GridCore's occupied set here; no schedules/actions are inferred. */
(function(){
 'use strict';
 const roster=(window.MareNpcRoster||[]).map(n=>Object.freeze(n));
 const landmarks=Object.freeze(roster.filter(n=>n.nonActor));
 const list=Object.freeze(roster.filter(n=>!n.nonActor));
 const byId=new Map(),scenes=new Map();
 for(const n of list){byId.set(n.id,n);if(n.sceneId){if(!scenes.has(n.sceneId))scenes.set(n.sceneId,[]);scenes.get(n.sceneId).push(n);}}
 function forScene(id){return scenes.get(id)||[];}
 function get(id){return byId.get(id)||null;}
 function portraitUrl(n){return n?.hasPortrait&&/^npc-[a-z0-9-]+$/.test(n.id)?'img/npcs/'+n.id+'.webp':'';}
 function animal(n){return /^собака$/i.test(String(n?.role||'').trim())?'Собака':null;}
 function animalArt(n,map=false){const name=animal(n);return name?(window.MareEnemyActor?.sprite(name)||window.enemyArtUrl?.(name))||'':'';}
 function visual(n){
  const gear=n.outfit==='robe'?[{id:'robe'}]:n.outfit==='heavy'?[{id:'chest',armorType:'Тяжёлая'}]:n.outfit==='light'?[{id:'chest',armorType:'Лёгкая'}]:[];
  return {raceId:n.race||'nord',gender:n.gender,child:n.child===true,equipment:gear,name:n.name};
 }
 function audit(){const errs=[],ids=new Set(),cells=new Set();for(const n of list){
   if(ids.has(n.id))errs.push(['duplicate-id',n.id]);ids.add(n.id);
   if(!n.sceneId)continue;const s=window.MareDungeonMaps.get(n.sceneId),k=n.sceneId+'|'+n.x+'_'+n.y;
   if(!s||!window.GridCore.passable(window.MareSceneData.makeGrid(s).grid,n.x,n.y))errs.push(['position',n.id]);
   if(cells.has(k))errs.push(['duplicate-cell',n.id]);cells.add(k);
 }return errs;}
 window.MareNpcCatalog={list,landmarks,get,forScene,portraitUrl,animal,animalArt,visual,audit};
})();
