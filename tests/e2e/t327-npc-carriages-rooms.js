const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Путник',race:'nord'},{uid:'p2',name:'Спутник',race:'nord'}]}),read=()=>H.store['sessions/'+code].doc;
 const id='npc-thaer',roomId='npc-77797afa0779',prefix='sessions/'+code+'/npcServiceOffers/',bookPrefix='sessions/'+code+'/npcBookings/p1/orders/';
 try{
  const catalog=await gm.evaluate(()=>{const B=MareNpcBooking,C=MareNpcCatalog,drivers=['npc-bjorlam','npc-thaer','npc-2f40d2d223e6','npc-d355e8b5fe6a','npc-12f6f117f718'],origins=['whiterun','solitude','markarth','windhelm','riften'];return {count:B.providers().length,offers:B.providers().reduce((n,id)=>n+Object.keys(B.baseline(id).offers).length,0),rooms:B.providers().filter(id=>B.baseline(id).offers.room).length,drivers:drivers.map((id,i)=>{const n=C.get(id),o=B.baseline(id).offers;return {id,scene:n.sceneId,own:!!o[origins[i]],total:Object.keys(o).length,prices:Object.values(o).map(v=>v.price).sort(),valid:Object.keys(B.sanitize({version:1,rev:1,offers:o}).offers).length};}),noRooms:['npc-e02cd3b760c6','npc-c0ae152823e4','npc-e68a389799de'].every(id=>!B.baseline(id)?.offers.room),audit:C.audit()};});
  assert.equal(catalog.count,26);assert.equal(catalog.offers,67);assert.equal(catalog.rooms,17);assert(catalog.noRooms);assert.deepEqual(catalog.audit,[]);
  for(const d of catalog.drivers){assert.equal(d.own,false);assert.equal(d.total,8);assert.equal(d.valid,8);assert.deepEqual(d.prices,[20,20,20,20,50,50,50,50]);}
  assert.deepEqual(catalog.drivers.map(d=>d.scene),['whiterun-approach','solitude-harbor','markarth-approach','windhelm-docks','riften-shore']);
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Солитьюд (Хаафингар)|Солитьюд');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Солитьюд');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
  const select=async id=>gm.evaluate(id=>{const el=document.getElementById('gg-npc-select');el.value=id;el.dispatchEvent(new Event('change'));},id);
  await gm.waitForFunction(id=>[...document.getElementById('gg-npc-select').options].some(o=>o.value===id),id);await gm.evaluate(()=>{let e=document.getElementById('gg-service-editor');e.open=true;for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});await select(id);await gm.evaluate(()=>document.getElementById('gg-service-load').click());await gm.waitForFunction(()=>!document.getElementById('gg-service-form').hidden);
  assert.equal(await gm.locator('#gg-service-rows fieldset').count(),8);
  const loc=await p1.evaluate(id=>{const C=MareCityMaps,G=GridCore,n=MareNpcCatalog.get(id),g=C.grid(n.sceneId),used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(q=>G.key(q.x,q.y)));for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:C.sceneVersion(n.sceneId),x,y,rev:1};},id);
  assert(loc);await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.solitude.positions.p1':loc,'cityScenes.solitude.positions.p2':loc,clockMinute:720,timePeriod:'День'}),[code,loc]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  await p2.setViewportSize({width:390,height:844});const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),sel='[data-npc-id="'+id+'"]';
  const open=async f=>{await f.locator(sel).waitFor();await f.locator(sel).evaluate(el=>el.click());await f.locator('#scene-npc-service:enabled').click();};
  await open(f1);await f1.locator('[data-offer="whiterun"]').waitFor();assert(await f1.locator('[data-offer="whiterun"]').isDisabled());assert.equal(H.store['characters/p1'].doc.gold,100);
  // Publish a custom inn tariff, then bulk-publish the remaining hold defaults.
  await select(roomId);await gm.evaluate(()=>document.getElementById('gg-service-load').click());await gm.waitForFunction(()=>!document.getElementById('gg-service-form').hidden);
  await gm.locator('#gg-service-rows [data-field="price"]').evaluate(el=>{el.value='12';el.dispatchEvent(new Event('input',{bubbles:true}));});await gm.evaluate(()=>document.getElementById('gg-service-save').click());await S.until('room published',()=>H.store[prefix+roomId]?.doc?.rev===1);
  await select(id);await gm.evaluate(()=>{window.confirm=()=>true;document.getElementById('gg-service-publish-hold').click();});await S.until('driver published',()=>H.store[prefix+id]?.doc?.rev===1);
  assert.equal(H.store[prefix+roomId].doc.offers.room.price,12);assert.equal(H.store[prefix+roomId].doc.rev,1);assert.equal(Object.keys(H.store[prefix+id].doc.offers).length,8);
  await gm.evaluate(()=>document.getElementById('gg-service-publish-hold').click());await gm.waitForFunction(()=>document.getElementById('gg-service-status').textContent.includes('Опубликовано: 0'));assert.equal(H.store[prefix+id].doc.rev,1);
  await f1.locator('#scene-npc-service').click();await f1.locator('[data-offer="whiterun"]:enabled').waitFor();await open(f2);await f2.locator('[data-offer="falkreath"]:enabled').waitFor();
  await p1.screenshot({path:path.join(__dirname,'out','carriage-desktop.png')});await p2.screenshot({path:path.join(__dirname,'out','carriage-mobile.png')});
  await f1.locator('[data-offer="whiterun"]').click();await f1.locator('#npc-book-confirm').waitFor();await f2.locator('[data-offer="falkreath"]').click();await f2.locator('#npc-book-confirm').waitFor();
  // Close the carrier after opening the confirmation; rejection must be fresh.
  await gm.evaluate(async ([code,id])=>firebase.firestore().doc('sessions/'+code+'/npcState/world').set({version:1,overrides:{[id]:{hours:{from:0,to:60}}}},{merge:true}),[code,id]);
  await S.until('closed',()=>H.store['sessions/'+code+'/npcState/world']?.doc?.overrides?.[id]?.hours?.to===60);
  await f2.locator('#npc-book-confirm').click();await f2.locator('#scene-npc-offers').getByText(/не принимает/i).waitFor();assert.equal(H.store['characters/p2'].doc.gold,100);
  // Restore hours and buy from the same existing published offer.
  await gm.evaluate(async ([code,id])=>firebase.firestore().doc('sessions/'+code+'/npcState/world').update({['overrides.'+id]:firebase.firestore.FieldValue.delete()}),[code,id]);
  await S.until('reopened',()=>!H.store['sessions/'+code+'/npcState/world']?.doc?.overrides?.[id]);await f1.locator('#scene-npc-service').click();await f1.locator('[data-offer="whiterun"]:enabled').click();
  const clock=read().clockMinute,positions=JSON.stringify(read().cityScenes),p2gold=H.store['characters/p2'].doc.gold;
  await f1.locator('#npc-book-confirm').click();await S.until('booking and payment',()=>H.store['characters/p1'].doc.gold===80&&Object.entries(H.store).some(([k,v])=>k.startsWith(bookPrefix)&&v.doc.status==='reserved'));
  const [bookPath,book]=Object.entries(H.store).find(([k,v])=>k.startsWith(bookPrefix)&&v.doc.status==='reserved');assert.equal(book.doc.kind,'carriage');assert.equal(book.doc.price,20);assert.equal(read().clockMinute,clock);assert.equal(JSON.stringify(read().cityScenes),positions);assert.equal(H.store['characters/p2'].doc.gold,p2gold);
  assert.equal(await p1.evaluate(([id,bookingId])=>{const v=CloudSync.sceneSnapshot();return CloudSync.bookNpcService({sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,npcId:id,bookingId,offerId:'whiterun',offerRev:1,price:20});},[id,bookPath.split('/').pop()]),true);
  assert.equal(H.store['characters/p1'].doc.gold,80);
  await p1.reload();await p1.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.sceneSnapshot()?.positionRev===1);await p1.locator('#scene-entry').click();await open(f1);await f1.locator('#scene-npc-offers').getByText(/До Вайтрана.*оплачено/).waitFor();assert.equal(H.store['characters/p1'].doc.gold,80);
  await gm.evaluate(()=>document.getElementById('gg-service-refresh').click());await gm.locator('[data-booking-id="'+bookPath.split('/').pop()+'"]').waitFor({state:'attached'});await gm.locator('[data-booking-id="'+bookPath.split('/').pop()+'"] button').last().evaluate(b=>{window.confirm=()=>true;b.click();});await S.until('refunded',()=>H.store[bookPath].doc.status==='refunded'&&H.store['characters/p1'].doc.gold===100);
  assert.equal(JSON.stringify(read().cityScenes),positions);assert.equal(read().clockMinute,clock);assert.deepEqual(H.issues,[]);
  console.log('PASS 5 carriage operators/8 destinations each and 17 lodging providers, bulk publish preserves custom tariff, closed refusal, exact charge, repeat, reload, refund and unchanged shared time/positions');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
