const paleHistory=require('./pale-history');
const telCanonical=require('../../tools/art/tel-canonical-1015.json');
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
const whiterunCity=require('../../tools/art/whiterun-city-revision.json');
const winterholdRooms=require('../../tools/art/winterhold-interior-revisions.json');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path'),S=require('./setup'),rev=require('../../tools/art/tel-mithryn-interior-revisions.json');
const skaalRooms=require('../../tools/art/skaal-interior-revisions.json'),skaalCity=require('../../tools/art/skaal-city-revision.json');
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Зачарователь',race:'nord',sign:'warrior'},{uid:'p2',name:'Повар',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const ids=rev.scenes.map(x=>x.id);
  const a=await p1.evaluate(async ids=>{
   const M=MareCityMaps,G=GridCore,S=MareStations,C=MareNpcCatalog,R=MareNpcSchedule,P=MareMapProps,pack=s=>[s.id,s.rows,s.points,s.portals,s.featureProps,s.geometryRevision,s.art],data=[],collisions=[];
   for(const id of ids){
    const s=M.get(id),g=M.grid(id),entry=s.points.find(x=>x.id==='entry'),reachable=G.reachable(g,entry,null,g.w*g.h*5),bad=[];
    for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++)if(G.passable(g,x,y)&&!reachable.has(G.key(x,y)))bad.push([x,y]);
    const im=new Image();im.src=MareMapMaterials.artUrl(s.art);await im.decode();
    const stations=S.list(id),occupied=new Set(C.list.map(n=>R.effective(n,720)).filter(n=>n.sceneId===id).map(n=>n.x+'_'+n.y));
    const at=type=>{const station=stations.find(st=>st.type===type);if(!station)return null;let near;for(let y=0;y<g.h&&!near;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!occupied.has(x+'_'+y)&&S.nearby(g,{x,y},station)){near={x,y};break;}return {station,near,sceneId:id,mapVersion:M.sceneVersion(id)}};
    data.push({id,pack:pack(s),version:M.sceneVersion(id),bad,skipped:s.layoutSkipped,decode:im.naturalWidth===s.w*48&&im.naturalHeight===s.h*48,props:P.create(s).map(x=>x.type),stations:stations.map(x=>x.id),enchant:at('enchanter'),cook:at('cooking-pot'),alchemy:at('alchemy'),entry});
   }
   for(let t=0;t<1440;t+=60){const occupied=new Set();for(const n of C.list){const p=R.effective(n,t);if(!ids.includes(p.sceneId))continue;const k=p.sceneId+'|'+p.x+'_'+p.y;if(occupied.has(k)||!G.passable(M.grid(p.sceneId),p.x,p.y))collisions.push([n.id,t,k]);occupied.add(k);}}
   return {data,collisions,others:M.scenes.filter(s=>!ids.includes(s.id)).map(pack),stationCount:M.scenes.flatMap(x=>S.list(x.id)).length,audit:M.audit(),npcAudit:C.audit()};
  },ids);
  // Only the four explicitly reauthored rooms and the separate art-only
  // revision of the exterior may differ from the verified 9.3 source.
  assert.equal(sha(paleHistory.oldScenes(a.others).map(row=>row[0]===telCanonical.id?telCanonical.before:row).map(row=>reachCities.scenes.some(x=>x.id===row[0])?reachCities.scenes.find(x=>x.id===row[0]).before:eastmarchCities.scenes.some(x=>x.id===row[0])?eastmarchCities.scenes.find(x=>x.id===row[0]).before:ruralCities.scenes.some(x=>x.id===row[0])?ruralCities.scenes.find(x=>x.id===row[0]).before:row[0]===ivarsteadCity.id?ivarsteadCity.before:row[0]===dragonBridgeCity.id?dragonBridgeCity.before:row[0]===riverwoodCity.id?riverwoodCity.before:row[0]===ravenCity.id?ravenCity.before:riftExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===solitudeCity.id?solitudeCity.before:row[0]===markarthCity.id?markarthCity.before:row[0]===windhelmCity.id?windhelmCity.before:row[0]===dawnstarCity.id?dawnstarCity.before:row[0]===morthalCity.id?morthalCity.before:winterholdExteriors.scenes.find(x=>x.id===row[0])?.before||(row[0]===falkreathCity.id?falkreathCity.before:row[0]===whiterunCity.id?whiterunCity.before:winterholdRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]==='tel-mithryn-city'?[...row.slice(0,6),'img/scenes/tel-mithryn-city-v3.webp']:skaalRooms.scenes.find(x=>x.id===row[0])?.before||(row[0]===skaalCity.id?skaalCity.before:row)))))),rev.otherSha);
  for(const [i,d] of a.data.entries()){
   assert.equal(sha(rev.scenes[i].before),rev.scenes[i].beforeSha);assert.equal(sha(d.pack),rev.scenes[i].afterSha);
   assert.equal(d.version,rev.scenes[i].version);assert.ok(d.decode&&!d.bad.length&&!d.skipped.length);
  }
  assert.deepEqual(a.audit,[]);assert.deepEqual(a.npcAudit,[]);assert.deepEqual(a.collisions,[]);assert.equal(a.stationCount,234);
  assert.ok(a.data[0].props.includes('telvanni-staff-table')&&!a.data[0].props.includes('throne')&&a.data[0].stations.length===2);
  assert.ok(a.data[1].props.includes('mushrooms-ash')&&a.data[1].stations.includes('alchemy:9:4'));
  assert.ok(a.data[2].props.includes('bookshelf')&&a.data[2].stations.length===0);
  assert.ok(a.data[3].props.includes('cooking-pot')&&!a.data[3].props.includes('bed-single')&&a.data[3].stations.length===2);
  const city=await gm.evaluate(()=>MareCityMaps.cities.find(c=>c.id==='tel-mithryn'));
  await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await S.until('arrived',()=>read().partyPos?.name===city.name);
  await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);
  const en=a.data[0].enchant,cook=a.data[3].cook;assert.ok(en.near&&cook.near);
  await gm.evaluate(([code,id,en,cook])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p1']:{...en.near,sceneId:en.sceneId,mapVersion:en.mapVersion,rev:1},['cityScenes.'+id+'.positions.p2']:{...cook.near,sceneId:cook.sceneId,mapVersion:cook.mapVersion,rev:1},clockMinute:720,timePeriod:'День'}),[code,city.id,en,cook]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),s1='[data-station="'+en.station.id+'"]',s2='[data-station="'+cook.station.id+'"]';
  await f1.locator(s1).waitFor();await f2.locator(s2).waitFor();
  await f1.locator('#scene-fit').click();await f2.locator('#scene-fit').click();await p1.screenshot({path:path.join(__dirname,'out','tel94-tower.png')});await p2.screenshot({path:path.join(__dirname,'out','tel94-kitchen.png')});
  await f1.locator(s1).click();await p1.locator('#station-visit').waitFor();assert.match(await p1.locator('#station-visit-title').innerText(),/Пентаграмма душ/i);
  await f2.locator(s2).click();await p2.locator('#station-visit').waitFor();assert.match(await p2.locator('#station-visit-title').innerText(),/Котелок/i);
  await p1.evaluate(()=>smeltItem(0));assert.match(await p1.locator('#station-visit-message').textContent(),/другой станок/);
  await gm.evaluate(([code,id,a])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p1']:{x:a.entry.x,y:a.entry.y,sceneId:a.id,mapVersion:a.version,rev:2}}),[code,city.id,a.data[0]]);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);await p1.evaluate(()=>createStaff());assert.match(await p1.locator('#station-visit-message').textContent(),/Позиция у станка изменилась/);
  assert.deepEqual(H.issues,[]);
  console.log('PASS four individual Telvanni interiors, 234 real stations, old alchemy ID and NPC roster, real enchant/cook visits, invalid/stale action denied, staff table scenic only');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
