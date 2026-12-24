const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Алхимик',race:'nord',sign:'warrior'},{uid:'p2',name:'Кузнец',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const city=await gm.evaluate(()=>MareCityMaps.cities.find(c=>c.id==='raven-rock'));
  await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await S.until('arrived',()=>read().partyPos?.name===city.name);
  await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);
  const a=await p1.evaluate(()=>{
    const M=MareCityMaps,S=MareStations,G=GridCore,C=MareNpcCatalog,sceneId='raven-rock-city',g=M.grid(sceneId),s=S.list(sceneId);
    const occupied=new Set(C.list.map(n=>MareNpcSchedule.effective(n,720)).filter(n=>n.sceneId===sceneId).map(n=>n.x+'_'+n.y));
    const at=type=>{const station=s.find(st=>st.type===type);let near;for(let y=0;y<g.h&&!near;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!occupied.has(x+'_'+y)&&S.nearby(g,{x,y},station)){near={x,y};break;}return {station,near};};
    return{sceneId,mapVersion:M.sceneVersion(sceneId),alchemy:at('alchemy'),forge:at('forge'),count:s.length,types:s.map(st=>st.type),far:M.get(sceneId).points.find(p=>p.id==='entry'),old:MareStations.list('raven-rock-glover').map(s=>s.type)};
  });
  assert.equal(a.count,8);assert.ok(a.alchemy.near&&a.forge.near);assert.ok(['forge','anvil','workbench','grindstone','smelter','alchemy','tanning'].every(x=>a.types.includes(x)));assert.ok(['forge','anvil','tanning','workbench','grindstone'].every(x=>a.old.includes(x)));
  await gm.evaluate(([code,a,id])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p1']:{...a.alchemy.near,sceneId:a.sceneId,mapVersion:a.mapVersion,rev:1},['cityScenes.'+id+'.positions.p2']:{...a.forge.near,sceneId:a.sceneId,mapVersion:a.mapVersion,rev:1},clockMinute:720,timePeriod:'День'}),[code,a,city.id]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),s1='[data-station="'+a.alchemy.station.id+'"]',s2='[data-station="'+a.forge.station.id+'"]';
  await f1.locator(s1).waitFor();await f2.locator(s2).waitFor();assert.equal(await f1.locator(s2).count(),0);assert.equal(await f2.locator(s1).count(),0);
  await f1.locator('#scene-center').click();await f2.locator('#scene-center').click();await p1.screenshot({path:path.join(__dirname,'out','raven-rock86-outdoor-alchemy.png')});await p2.screenshot({path:path.join(__dirname,'out','raven-rock86-outdoor-forge.png')});
  await f1.locator(s1).click();await p1.locator('#station-visit').waitFor();assert.match(await p1.locator('#station-visit-title').innerText(),/Алхимический стол/i);
  await f2.locator(s2).click();await p2.locator('#station-visit').waitFor();assert.match(await p2.locator('#station-visit-title').innerText(),/Кузница/i);
  await p1.evaluate(()=>smeltItem(0));assert.match(await p1.locator('#station-visit-message').textContent(),/другой станок/);
  await gm.evaluate(([code,a,id])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p1']:{x:a.far.x,y:a.far.y,sceneId:a.sceneId,mapVersion:a.mapVersion,rev:2}}),[code,a,city.id]);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);await p1.evaluate(()=>brewPotion());assert.match(await p1.locator('#station-visit-message').textContent(),/Позиция у станка изменилась/);
  assert.deepEqual(H.issues,[]);
  console.log('PASS 8 physical open-air Raven Rock stations; actual alchemy and forge visits, wrong profession and stale position denied, old Glover stations retained');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
