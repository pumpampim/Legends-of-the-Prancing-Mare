const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),npcId='npc-047cb309dcea';
 const party=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc,offerPath='sessions/'+code+'/npcServiceOffers/'+npcId,bookPrefix='sessions/'+code+'/npcBookings/p1/orders/';
 try{
  await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;updateAll();saveLocalStorage(true);});
  await S.until('gold',()=>sheet().gold===100);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('party arrived',()=>party().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.waitForFunction(id=>[...document.getElementById('gg-npc-select').options].some(o=>o.value===id),npcId);
  await gm.evaluate(id=>{document.getElementById('gg-npc-select').value=id;document.getElementById('gg-npc-select').dispatchEvent(new Event('change'));document.getElementById('gg-service-load').click();},npcId);
  await gm.waitForFunction(()=>!document.getElementById('gg-service-form').hidden);
  assert.equal(await gm.locator('#gg-service-rows [data-field="price"]').inputValue(),'10');
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return {sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},npcId);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':loc,clockMinute:720,timePeriod:'День'}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-npc-id="'+npcId+'"]').waitFor();await f.locator('[data-npc-id="'+npcId+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-service:enabled').click();
  await f.locator('[data-offer="room"]').waitFor();assert.equal(await f.locator('[data-offer="room"]').isDisabled(),true);assert.equal(sheet().gold,100);
  await gm.evaluate(()=>document.getElementById('gg-service-save').click());await S.until('published',()=>H.store[offerPath]?.doc?.rev===1);
  await f.locator('#scene-npc-service').click();await f.locator('[data-offer="room"]:enabled').click();await f.locator('#npc-book-confirm').waitFor();
  assert.equal(sheet().gold,100);
  const old=JSON.stringify(party().cityScenes),clock=party().clockMinute,day=party().gameDayCounter;
  await f.locator('#npc-book-confirm').click();await S.until('booking and payment',()=>sheet().gold===90&&Object.entries(H.store).some(([k,v])=>k.startsWith(bookPrefix)&&v.doc.status==='reserved'));
  const [bookPath,book]=Object.entries(H.store).find(([k,v])=>k.startsWith(bookPrefix)&&v.doc.status==='reserved');
  assert.equal(book.doc.price,10);assert.equal(JSON.stringify(party().cityScenes),old);assert.equal(party().clockMinute,clock);assert.equal(party().gameDayCounter,day);
  await p.waitForFunction(()=>Number(document.getElementById('char-gold').value)===90);
  assert.equal(await p.evaluate(([npcId,bookingId])=>{const v=CloudSync.sceneSnapshot();return CloudSync.bookNpcService({sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,npcId,bookingId,offerId:'room',offerRev:1,price:10});},[npcId,bookPath.split('/').pop()]),true);
  assert.equal(sheet().gold,90);
  await gm.evaluate(()=>document.getElementById('gg-service-refresh').click());
  await gm.locator('[data-booking-id="'+bookPath.split('/').pop()+'"]').waitFor({state:'attached'});
  await gm.locator('[data-booking-id="'+bookPath.split('/').pop()+'"] button').last().evaluate(b=>{window.confirm=()=>true;b.click();});
  await S.until('refund once',()=>sheet().gold===100&&H.store[bookPath].doc.status==='refunded');
  assert.equal(JSON.stringify(party().cityScenes),old);assert.equal(party().clockMinute,clock);await p.waitForFunction(()=>Number(document.getElementById('char-gold').value)===100);await f.locator('#scene-npc-service').click();await f.locator('#scene-npc-offers').getByText(/возвращено/).waitFor();assert.deepEqual(H.issues,[]);
  console.log('PASS source room tariff, master publication, explicit payment, durable idempotency, exact refund, shared time/location untouched');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
