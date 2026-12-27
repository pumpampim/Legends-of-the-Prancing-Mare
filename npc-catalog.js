/* NPC presentation only. Stable IDs are the shared asset keys. No NPC is
 * added to GridCore's occupied set here; no schedules/actions are inferred. */
(function(){
 'use strict';
 const roster=(window.MareNpcRoster||[]).map(n=>Object.freeze(n));
 const landmarks=Object.freeze(roster.filter(n=>n.nonActor));
 // Thaer (Тир / Тэер) is one vanilla carriage driver. Keep the
 // original stable record/ID so authored dialogue, receipts and saves
 // remain valid; only npc-thaer is an active physical actor.
 const aliases=Object.freeze({'npc-3301301f8526':'npc-thaer'});
 const canonicalId=id=>aliases[id]||id,aliasesFor=id=>Object.keys(aliases).filter(a=>aliases[a]===canonicalId(id));
 const list=Object.freeze(roster.filter(n=>!n.nonActor));
 const active=Object.freeze(list.filter(n=>!aliases[n.id]).map(n=>n.id==='npc-thaer'?Object.freeze({...n,name:'Тир'}):n));
 const byId=new Map(),scenes=new Map();
 for(const n of list)byId.set(n.id,n);
 for(const n of active){byId.set(n.id,n);if(n.sceneId){if(!scenes.has(n.sceneId))scenes.set(n.sceneId,[]);scenes.get(n.sceneId).push(n);}}
 function forScene(id){return scenes.get(id)||[];}
 function get(id){return byId.get(id)||null;}
 function activeGet(id){return get(canonicalId(id));}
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
 window.MareNpcCatalog={list,active,aliases,canonicalId,aliasesFor,activeGet,landmarks,get,forScene,portraitUrl,animal,animalArt,visual,audit};
})();
