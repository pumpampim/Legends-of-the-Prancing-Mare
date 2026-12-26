const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2,p3],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Путник',race:'nord'},{uid:'p2',name:'Спутник',race:'nord'},{uid:'p3',name:'Оставшийся',race:'nord'}]});
 const read=()=>H.store['sessions/'+code].doc,npcId='npc-bjorlam',prefix='sessions/'+code+'/npcTrips/',book=(uid,id)=>H.store['sessions/'+code+'/npcBookings/'+uid+'/orders/book-'+id]?.doc;
 try{
  for(const p of [p1,p2,p3])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;for(const name of ['Палатка (15x15 футов)','Набор для костра','Полено'])addToInventory(name,name,1,1,'Походное снаряжение');updateAll();document.getElementById('cur-mp').value=0;updateVitalBars();saveLocalStorage(true);});
  await S.until('all initial balances saved',()=>['p1','p2','p3'].every(u=>H.store['characters/'+u].doc.gold===100));
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const locations=await p1.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(q=>G.key(q.x,q.y))),out=[];for(let y=n.y-1;y<=n.y+1;y++)for(let x=n.x-1;x<=n.x+1;x++){if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});}return out.slice(0,3);},npcId);
  assert.equal(locations.length,3);
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':loc[0],'cityScenes.whiterun.positions.p2':loc[1],'cityScenes.whiterun.positions.p3':loc[2],clockMinute:720,timePeriod:'День'}),[code,locations]);
  await gm.evaluate(id=>{let e=document.getElementById('gg-npc-select');e.value=id;e.dispatchEvent(new Event('change'));window.confirm=()=>true;document.getElementById('gg-service-publish-hold').click();},npcId);
  await S.until('published',()=>H.store['sessions/'+code+'/npcServiceOffers/'+npcId]?.doc?.rev===1);
  for(const p of [p1,p2,p3]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const frames=[p1,p2,p3].map(p=>p.frameLocator('#scene-frame')),sel='[data-npc-id="'+npcId+'"]';
  const open=async f=>{await f.locator(sel).waitFor();await f.locator(sel).evaluate(el=>el.click());await f.locator('#scene-npc-service:enabled').click();};
  await open(frames[0]);await frames[0].locator('[data-offer="solitude"]').click();
  await frames[0].locator('[data-passenger="p2"]').check();assert.equal(await frames[0].locator('[data-passenger="p3"]').isChecked(),false);
  await p1.screenshot({path:path.join(__dirname,'out','group-carriage-choice.png')});
  await frames[0].locator('#npc-book-confirm').click();await S.until('trip and creator payment',()=>Object.keys(H.store).some(k=>k.startsWith(prefix))&&H.store['characters/p1'].doc.gold===80);
  const [tripPath,t]=Object.entries(H.store).find(([k])=>k.startsWith(prefix)),tripId=tripPath.split('/').pop();assert.deepEqual(t.doc.passengers,['p1','p2']);assert.equal(book('p1',tripId).status,'reserved');assert.equal(H.store['characters/p2'].doc.gold,100);assert.equal(H.store['characters/p3'].doc.gold,100);
  await p2.setViewportSize({width:390,height:844});await open(frames[1]);await frames[1].locator('[data-trip-invite="'+tripId+'"]').click();await p2.screenshot({path:path.join(__dirname,'out','group-carriage-invite-mobile.png')});await frames[1].locator('#npc-trip-accept').click();await S.until('seat p2',()=>H.store['characters/p2'].doc.gold===80&&book('p2',tripId)?.status==='reserved');
  const retry=async p=>p.evaluate(async ([id,tripId])=>{const v=CloudSync.sceneSnapshot();try{return await CloudSync.bookNpcService({sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,npcId:id,offerId:'solitude',offerRev:1,price:20,tripId,bookingId:'book-'+tripId});}catch(e){return e.message;}},[npcId,tripId]);
  assert.equal(await retry(p2),true);assert.equal(H.store['characters/p2'].doc.gold,80);
  assert.match(await retry(p3),/Приглашение/);assert.equal(H.store['characters/p3'].doc.gold,100);
  await gm.evaluate(()=>{let e=document.getElementById('gg-service-refresh');for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;e.click();});
  const row=gm.locator('[data-trip-id="'+tripId+'"]');await row.waitFor({state:'attached'});assert.match(await row.textContent(),/Спутник ✓ оплатил/);
  await gm.evaluate(()=>{crypto.randomUUID=()=> 'qa-road-2';});
  await row.locator('[data-trip-minutes]').evaluate(e=>e.value='600');const oldPositions=JSON.stringify(read().cityScenes.whiterun.positions);const before3=JSON.stringify(read().cityAssignments.p3);
  await row.locator('[data-trip-depart]').evaluate(el=>{el.click();el.click();});
  const journeyPath='sessions/'+code+'/roadJourneys/'+tripId;
  await S.until('journey pauses at 8h',()=>H.store[journeyPath]?.doc.progress.status==='encounter');
  const j=H.store[journeyPath].doc;assert.equal(j.progress.elapsed,480);assert.equal(j.progress.checks.length,1);assert.ok(j.progress.checks[0].roll>=5);assert.equal(read().clockMinute,1200);assert.equal(H.store[tripPath].doc.status,'open');assert.equal(JSON.stringify(read().cityScenes.whiterun.positions),oldPositions);assert.equal(JSON.stringify(read().cityAssignments.p3),before3);assert.equal(read().roadByUid.p1.id,tripId);assert.equal(read().roadByUid.p2.id,tripId);assert.equal(read().roadByUid.p3,undefined);
  for(const p of [p1,p2]){await p.locator('#scene-road-info').waitFor();await p.waitForFunction(()=>CloudSync.getSessionData()?.roadByUid?.[CloudSync.getCurrentUid()]?.waiting===true);assert.equal(await p.evaluate(()=>CloudSync.sceneSnapshot()),null);}
  await p3.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun');
  const stable=JSON.stringify(j.progress);await gm.evaluate(()=>document.getElementById('gg-service-refresh').click());await row.locator('[data-road-skip]').waitFor({state:'attached'});assert.equal(JSON.stringify(H.store[journeyPath].doc.progress),stable);
  await row.locator('[data-road-skip]').evaluate(e=>{e.click();e.click();});await S.until('resolved',()=>H.store[journeyPath].doc.progress.status==='travel');assert.equal(read().clockMinute,1200);assert.equal(H.store[journeyPath].doc.progress.checks.length,1);
  await p1.locator('#scene-road-camp').waitFor();await p1.locator('#scene-road-camp').evaluate(e=>{e.click();e.click();});await S.until('camp deployed',()=>read().campState?.active&&read().campState.roadJourneyId===tripId);const s1=H.store['characters/p1'].doc,inv=s1.inventory;assert(!inv.some(i=>i.name==='Набор для костра'));assert(!inv.some(i=>i.name==='Полено'));assert(inv.some(i=>i.name==='Палатка (15x15 футов)'));
  await assert.rejects(p3.evaluate(()=>CloudSync.setCampState({active:false})),/другой группы/);const day=read().gameDayCounter||0;await gm.evaluate(async()=>{const rnd=Math.random;Math.random=()=>.99;try{await Promise.all([resolveCampNight(),resolveCampNight()]);}finally{Math.random=rnd;}});await S.until('rest finished once',()=>!read().campState.active&&read().gameDayCounter===day+1);assert.equal(read().clockMinute,1200);assert.equal(H.store[journeyPath].doc.progress.elapsed,480);for(const uid of ['p1','p2'])assert(H.store['characters/'+uid].doc.activeTimedEffects.some(e=>e.campRest));assert(!H.store['characters/p3'].doc.activeTimedEffects.some(e=>e.campRest));
  await gm.evaluate(()=>document.getElementById('gg-service-refresh').click());await row.locator('[data-trip-depart]').waitFor({state:'attached'});await row.locator('[data-trip-depart]').evaluate(e=>{e.click();e.click();});await S.until('arrived',()=>H.store[tripPath].doc.status==='completed');
  assert.equal(read().clockMinute,1320);assert.equal(read().cityAssignments.p1.cityId,'solitude');assert.equal(read().cityAssignments.p2.cityId,'solitude');assert.notDeepEqual(read().cityScenes.solitude.positions.p1,read().cityScenes.solitude.positions.p2);assert.equal(read().cityAssignments.p3.cityId,'whiterun');assert.deepEqual(read().roadByUid,{});assert.deepEqual(read().roadActiveTrips,{});assert.equal(H.store[journeyPath],undefined);assert.equal(Object.values(read().roadCarry)[0].minutes,120);
  assert.equal(book('p1',tripId).status,'completed');assert.equal(book('p2',tripId).status,'completed');assert.equal(H.store['characters/p1'].doc.gold,80);assert.equal(H.store['characters/p2'].doc.gold,80);assert.equal(H.store['characters/p3'].doc.gold,100);
  for(const p of [p1,p2])await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='solitude');
  assert.deepEqual(H.issues,[]);
  console.log('PASS road camp atomic supplies, only travelers rest, separate common day, 8h+2h travel and no extra charge');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
