// Offline catalog audit / concise roadmap status. No Firebase calls.
'use strict';
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
global.window=global;
for(const f of ['grid-core','game-scene-data','city-maps-data','world-map-catalog','dungeon-canonical-profiles','dungeon-maps-data','map-props','npc-catalog-data','npc-catalog','npc-schedule','npc-dialogue-defaults','npc-dialogue','npc-booking'])require(path.join(root,f+'.js'));
const D=MareDungeonMaps,C=MareCityMaps,N=MareNpcCatalog,S=MareNpcSchedule,G=GridCore,A=MareSceneData;
const fileExists=p=>!!p&&fs.existsSync(path.join(root,p));
let links=0,unreachable=[],linkErrors=[];
for(const s of C.scenes){const grid=A.makeGrid(s).grid,entry=s.points.find(p=>p.id===s.entry)||s.points[0];if(!entry)continue;const reach=G.reachable(grid,entry,null,grid.w*grid.h*5);for(const p of s.points){if(!reach.has(G.key(p.x,p.y)))unreachable.push([s.id,p.id]);const d=D.linked(s.id,p.id);if(d){links++;if(!D.get(d.id))linkErrors.push([s.id,p.id]);}}}
for(const d of D.list){if(d.citySceneId){const c=C.get(d.citySceneId);if(!c||!c.points.some(p=>p.id===d.pointId))linkErrors.push([d.id,'missing city link']);}}
let moving=0,scheduled=0,visibleStationaryNoSchedule=0;
for(const n of N.list){const hours=Array.from({length:24},(_,h)=>S.effective(n,h*60));const positions=new Set(hours.map(p=>[p.sceneId,p.x,p.y].join('|')));if(hours[0].schedule)scheduled++;if(positions.size>1)moving++;else if(!hours[0].schedule&&!n.defaultHidden)visibleStationaryNoSchedule++;}
let choices=0,quest=0,delta=0;
for(const id of Object.keys(MareNpcDialogueDefaults)){const d=MareNpcDialogue.baseline(id),walk=cs=>{for(const c of cs||[]){choices++;if(c.quest)quest++;if(c.delta)delta++;walk(c.children)}};walk(d?.choices);}
const providers=N.list.filter(n=>MareNpcBooking.baseline(n.id));
const scenes={cityGroups:C.cities.length,city:C.scenes.length,dungeons:D.list.length,cityDungeonLinks:links,atlas:D.list.filter(n=>D.get(n.id).layoutSource.startsWith('https://primagames.com/')).length,author:D.list.filter(n=>D.get(n.id).layoutSource==='project-author-approved').length,unreachable,linkErrors,missingCityArt:C.scenes.filter(s=>!fileExists(s.art)).map(s=>s.id),missingDungeonArt:D.list.filter(n=>!fileExists(D.get(n.id).detailArt)).map(n=>n.id)};
const npc={count:N.list.length,portraitFiles:N.list.filter(n=>n.hasPortrait).length,missingPortraitFiles:N.list.filter(n=>n.hasPortrait&&!fileExists(N.portraitUrl(n))).map(n=>n.id),scheduled,moving,visibleStationaryNoSchedule,dialogues:Object.keys(MareNpcDialogueDefaults).length,deeperBranches:Object.keys(MareNpcDialogueBranches).length,choices,defaultQuests:quest,defaultReputationEffects:delta,serviceProviders:providers.length,offers:providers.reduce((s,n)=>s+Object.keys(MareNpcBooking.baseline(n.id).offers).length,0)};
const audits={city:C.audit(),dungeon:D.audit(),npc:N.audit(),schedules:S.auditDestinations()};
console.log(JSON.stringify({scenes,npc,audits},null,2));
if([unreachable,linkErrors,scenes.missingCityArt,scenes.missingDungeonArt,npc.missingPortraitFiles,...Object.values(audits)].some(a=>a.length))process.exitCode=1;
