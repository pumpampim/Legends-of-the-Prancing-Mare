const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2,p3],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Путник',race:'nord'},{uid:'p2',name:'Спутник',race:'nord'},{uid:'p3',name:'Оставшийся',race:'nord'}]});
 const read=()=>H.store['sessions/'+code].doc,npcId='npc-bjorlam',prefix='sessions/'+code+'/npcTrips/',book=(uid,id)=>H.store['sessions/'+code+'/npcBookings/'+uid+'/orders/book-'+id]?.doc;
 try{
  for(const p of [p1,p2,p3])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;updateAll();saveLocalStorage(true);});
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
  await row.locator('[data-trip-minutes]').evaluate(e=>e.value='60');await gm.evaluate(()=>window.openGmTab('scene'));await gm.screenshot({path:path.join(__dirname,'out','group-carriage-gm.png')});
  const left=JSON.stringify(read().cityScenes.whiterun.positions.p3);
  await row.locator('[data-trip-depart]').evaluate(el=>{el.click();el.click();});
  await S.until('arrived',()=>H.store[tripPath].doc.status==='completed'&&read().cityAssignments.p1.cityId==='solitude'&&read().cityAssignments.p2.cityId==='solitude');
  assert.equal(read().clockMinute,780);assert.equal(read().cityAssignments.p3.cityId,'whiterun');assert.equal(JSON.stringify(read().cityScenes.whiterun.positions.p3),left);
  assert.equal(book('p1',tripId).status,'completed');assert.equal(book('p2',tripId).status,'completed');assert.equal(book('p3',tripId),undefined);
  assert.deepEqual(H.store[tripPath].doc.arrivedPassengers,['p1','p2']);
  for(const p of [p1,p2])await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='solitude');
  await p3.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun');
  assert.notDeepEqual(read().cityScenes.solitude.positions.p1,read().cityScenes.solitude.positions.p2);
  // Independent 50-gold journey: cancellation returns the exact fare without advancing time.
  await open(frames[2]);await frames[2].locator('[data-offer="morthal"]').click();await frames[2].locator('#npc-book-confirm').click();
  await S.until('solo 50',()=>H.store['characters/p3'].doc.gold===50&&Object.values(H.store).some(x=>x.doc.creator==='p3'&&x.doc.status==='open'));
  const [cancelPath]=Object.entries(H.store).find(([k,v])=>k.startsWith(prefix)&&v.doc.creator==='p3'&&v.doc.status==='open'),cancelId=cancelPath.split('/').pop();
  await gm.evaluate(()=>document.getElementById('gg-service-refresh').click());const cancelRow=gm.locator('[data-trip-id="'+cancelId+'"]');await cancelRow.waitFor({state:'attached'});await cancelRow.locator('[data-trip-cancel]').evaluate(el=>{el.click();el.click();});
  await S.until('cancelled refund',()=>H.store[cancelPath].doc.status==='cancelled'&&H.store['characters/p3'].doc.gold===100);
  assert.equal(book('p3',cancelId).status,'refunded');assert.equal(read().clockMinute,780);assert.equal(JSON.stringify(read().cityScenes.whiterun.positions.p3),left);
  assert.deepEqual(H.issues,[]);
  console.log('PASS group invitation, per-seat payment exactly once, unselected refusal, master execution once, two moved/third untouched, shared 60 minutes');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
