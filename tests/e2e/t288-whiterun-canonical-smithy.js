const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
const skaalCanonical=require('../../tools/art/skaal-canonical-1014.json');
const reachCities=require('../../tools/art/reach-village-revisions.json');
const eastmarchCities=require('../../tools/art/eastmarch-village-revisions.json');
const ruralCities=require('../../tools/art/rural-village-revisions.json');
const ivarsteadCity=require('../../tools/art/ivarstead-city-revision.json');
const dragonBridgeCity=require('../../tools/art/dragon-bridge-city-revision.json');
const riverwoodCity=require('../../tools/art/riverwood-city-revision.json');
const ravenCity=require('../../tools/art/raven-rock-city-revision.json');
const riftExteriors=require('../../tools/art/riften-exterior-revisions.json');
const solitudeCity=require('../../tools/art/solitude-city-revision.json');
const markarthCity=require('../../tools/art/markarth-city-revision.json');
const windhelmCity=require('../../tools/art/windhelm-city-revision.json');
const dawnstarCity=require('../../tools/art/dawnstar-city-revision.json');
const morthalCity=require('../../tools/art/morthal-city-revision.json');
const winterholdExteriors=require('../../tools/art/winterhold-exterior-revisions.json');
const falkreathCity=require('../../tools/art/falkreath-city-revision.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),S=require('./setup'),rev=require('../../tools/art/whiterun-city-revision.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession({players:[{uid:'p1',name:'Кузнец',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const city=await gm.evaluate(()=>MareCityMaps.cities.find(c=>c.id==='whiterun'));
  await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await S.until('arrived',()=>read().partyPos?.name===city.name);
  await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);
  const a=await p.evaluate(()=>{
   const M=MareCityMaps,S=MareStations,G=GridCore,C=MareNpcCatalog,R=MareNpcSchedule,id='whiterun-city',s=M.get(id),g=M.grid(id),stations=S.list(id),pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],entry=s.points[0],seen=G.reachable(g,entry,null,g.w*g.h*5),bad=[],collision=[],access=[];
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!seen.has(G.key(x,y)))bad.push([x,y]);
   for(let t=0;t<1440;t+=60){const used=new Set;for(const n of C.list){const p=R.effective(n,t);if(p.sceneId!==id)continue;const k=G.key(p.x,p.y);if(used.has(k)||!G.passable(g,p.x,p.y))collision.push([n.id,t,k]);used.add(k);}
    for(const st of stations){let ok=false;for(let y=0;y<g.h&&!ok;y++)for(let x=0;x<g.w;x++)if(seen.has(G.key(x,y))&&!used.has(G.key(x,y))&&S.nearby(g,{x,y},st)){ok=true;break;}if(!ok)access.push([st.id,t]);}
   }
   const adrianne=R.effective(C.get('npc-0bb5e975c1e7'),720),night=R.effective(C.get('npc-0bb5e975c1e7'),0),staleParty={status:'active',partyPos:{name:'Вайтран',hold:'Вайтран'},sceneControl:{id:'migration',rev:0,enabled:true,mode:'city',cityId:'whiterun',cityVersion:M.version},participants:{p:{name:'Игрок',curHp:100,maxHp:100,speed:30}},cityScenes:{whiterun:{positions:{p:{sceneId:id,mapVersion:1,x:8,y:47,rev:4}}}}},v=MareCitySession.view(staleParty,'p');
   const occupied=new Set(C.list.map(n=>R.effective(n,720)).filter(n=>n.sceneId===id).map(n=>G.key(n.x,n.y)));const st=stations.find(s=>s.id==='outside:forge');const near={x:5,y:49};
   const shop=s.buildings.find(b=>b.id==='warmaidens');return {id,version:M.sceneVersion(id),pack:pack(s),other:M.scenes.filter(n=>n.id!==id).map(pack),bad,collision,access,stations,shop,adrianne,night,near,validNear:!occupied.has(G.key(near.x,near.y))&&S.nearby(g,near,st),road:Array.from({length:8},(_,i)=>G.passable(g,4+i,47)),stale:{canEnter:v.canEnter,pos:v.pos,reason:v.reason,mapVersion:v.mapVersion},props:MareMapProps.create(s).map(x=>[x.type,x.x,x.y]),audit:M.audit(),npcAudit:C.audit()};
  });
  assert.equal(sha(rev.before),rev.beforeSha);assert.equal(sha(a.pack),rev.afterSha);assert.equal(sha(paleHistory.oldScenes(a.other).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>row[0]===skaalCanonical.id?skaalCanonical.before:row).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:winterholdExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===falkreathCity.id?falkreathCity.before:row)))),rev.otherSha);
  assert.deepEqual(a.bad,[]);assert.deepEqual(a.collision,[]);assert.deepEqual(a.access,[]);assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);
  assert.equal(a.version,2);assert.ok(a.road.every(Boolean));assert.deepEqual(a.pack[3],rev.before[3]);assert.deepEqual(a.pack[2].filter(x=>x.id!=='forge'),rev.before[2].filter(x=>x.id!=='forge'));
  const forge=a.stations.find(s=>s.id==='outside:forge');assert.deepEqual(forge.cells,[{x:6,y:49}]);assert.ok(forge.cells[0].x<a.shop.x&&forge.cells[0].y>=a.shop.y);
  assert.equal(a.stations.length,7);assert.ok(['anvil','workbench','grindstone','smelter','tanning'].every(t=>a.stations.some(s=>s.type===t)));
  assert.equal(a.adrianne.sceneId,a.id);assert.equal(a.night.sceneId,'whiterun-warmaidens');assert.equal(a.validNear,true);assert.ok(a.stale.canEnter&&!a.stale.pos&&a.stale.reason.includes('Карта обновлена'));
  await gm.evaluate(([code,a])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.whiterun.positions.p1']:{...a.near,sceneId:a.id,mapVersion:a.version,rev:1},clockMinute:720,timePeriod:'День'}),[code,a]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true][href*="whiterun-city-v3.webp"]').waitFor();await f.locator('[data-station="outside:forge"]').waitFor();
  await f.locator('#scene-center').click();for(let i=0;i<3;i++)await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();await p.screenshot({path:path.join(__dirname,'out','whiterun98-forge-player.png')});
  await f.locator('[data-station="outside:forge"]').click();await p.locator('#station-visit').waitFor();assert.match(await p.locator('#station-visit-title').innerText(),/Кузница/i);
  assert.deepEqual(H.issues,[]);console.log('PASS Warmaiden smithy moved west off road; five actual additional stations, all old doors retained, Adrianne day/night, old revision rejects stale position, all 24h and live craft visit, 243 other maps exact');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
