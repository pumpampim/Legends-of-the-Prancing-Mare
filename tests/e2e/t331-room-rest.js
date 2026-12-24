const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Атронах',race:'nord',sign:'atronach'},{uid:'p2',name:'Бодрствующий',race:'nord',sign:'warrior'}]});
 const read=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,npcId='npc-047cb309dcea',bookPrefix='sessions/'+code+'/npcBookings/p1/orders/';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;addToInventory('Лечебная припарка','Лечебная припарка',2,.5,'Походное снаряжение');activeTimedEffects=[{id:'room-food',name:'Еда',effectName:'Сила',fromFood:true,turnsRemaining:15},{id:'room-potion',name:'Зелье',effectName:'Сила',fromAlchemy:true,turnsRemaining:15},{id:'room-permanent',name:'Статус',effectName:'Сила',turnsRemaining:15}];shortRestsUsed=2;scrollWisdomSpent=1;updateAll();document.getElementById('cur-hp').value=20;document.getElementById('cur-mp').value=10;saveLocalStorage(true);});
  await S.until('sheets saved',()=>['p1','p2'].every(u=>sheet(u).activeTimedEffects?.length===3&&Number(sheet(u).vitals[0])===20&&Number(sheet(u).vitals[1])===10));
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const loc=await p1.evaluate(id=>{const n=MareNpcCatalog.get(id),s=MareCityMaps.get(n.sceneId),G=GridCore,g=MareCityMaps.grid(n.sceneId),used=new Set(MareNpcSchedule.forScene(n.sceneId,1200).map(q=>G.key(q.x,q.y))),mk=(x,y,rev)=>({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev});let near=null,bed=null;
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++){if(!G.passable(g,x,y)||used.has(G.key(x,y)))continue;const view={mode:'city',pos:{x,y},grid:g,sceneId:n.sceneId,cityId:s.cityId,hero:{hp:20}};if(!near&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n)&&!MareNpcBooking.restSpot(view,{lodging:{cityId:s.cityId,sceneId:s.id}}))near=mk(x,y,1);if(!bed&&MareNpcBooking.restSpot(view,{lodging:{cityId:s.cityId,sceneId:s.id}}))bed=mk(x,y,2);}
   return{near,bed};},npcId);
  assert(loc.near&&loc.bed);
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':loc.near,clockMinute:1200,timePeriod:'Вечер',gameDayCounter:0,partyDateAnchor:{counter:0,year:201,month:6,date:10}}),[code,loc]);
  await gm.evaluate(id=>{let e=document.getElementById('gg-npc-select');e.value=id;e.dispatchEvent(new Event('change'));window.confirm=()=>true;document.getElementById('gg-service-publish-hold').click();},npcId);
  await S.until('published',()=>H.store['sessions/'+code+'/npcServiceOffers/'+npcId]?.doc?.rev===1);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p1.locator('#scene-entry').click();const f=p1.frameLocator('#scene-frame'),sel='[data-npc-id="'+npcId+'"]';
  await f.locator(sel).waitFor();await f.locator(sel).evaluate(el=>el.click());await f.locator('#scene-npc-service:enabled').click();await f.locator('[data-offer="room"]').click();await f.locator('#npc-book-confirm').click();
  await S.until('room paid',()=>sheet('p1').gold===90&&Object.keys(H.store).some(k=>k.startsWith(bookPrefix)));
  const [bookPath,b]=Object.entries(H.store).find(([k])=>k.startsWith(bookPrefix));const id=bookPath.split('/').pop();assert.deepEqual(b.doc.lodging,{cityId:'whiterun',sceneId:'whiterun-bannered-mare'});
  assert.equal(await f.locator('[data-room-rest]').count(),0);
  assert.match(await p1.evaluate(async id=>{try{const v=CloudSync.sceneSnapshot();await CloudSync.requestRoomRest({sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,bookingId:id,usePoultice:true});return 'wrong';}catch(e){return e.message;}},id),/Подойди/);
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':loc.bed}),[code,loc]);
  await f.locator('#scene-npc-close').evaluate(el=>el.click());await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);
  await p1.setViewportSize({width:390,height:844});await f.locator('[data-room-rest="'+id+'"]').waitFor();await f.locator('[data-rest-poultice="'+id+'"]').check();await p1.screenshot({path:path.join(__dirname,'out','room-rest-request-mobile.png')});await f.locator('[data-room-rest="'+id+'"]').click();
  await S.until('rest request',()=>H.store[bookPath].doc.restRequest?.usePoultice===true);assert.equal(Number(sheet('p1').vitals[1]),10);
  const old2=JSON.stringify({vitals:sheet('p2').vitals,inventory:sheet('p2').inventory,activeTimedEffects:sheet('p2').activeTimedEffects,shortRestsUsed:sheet('p2').shortRestsUsed,scrollWisdomSpent:sheet('p2').scrollWisdomSpent});const maxMp=Number(sheet('p1').vitals[3]),maxHp=Number(sheet('p1').vitals[2]),expected=10+Math.ceil((maxMp-10)/2);
  // Disconnect the guest before GM approval: the persistent sheet must get the benefit immediately.
  H.sleep(p1);
  await gm.evaluate(()=>{let e=document.getElementById('gg-service-refresh');for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;e.click();});
  const row=gm.locator('[data-booking-id="'+id+'"]');await row.locator('[data-room-approve]').waitFor({state:'attached'});assert.equal(await row.locator('[data-room-minutes]').inputValue(),'600');
  await row.locator('[data-room-approve]').evaluate(el=>{el.click();el.click();});
  await S.until('rest approved',()=>H.store[bookPath].doc.status==='completed'&&Number(sheet('p1').vitals[1])===expected);
  assert.equal(read().clockMinute,360);assert.equal(read().gameDayCounter,1);assert.equal(Number(sheet('p1').vitals[0]),maxHp);assert.equal(sheet('p1').inventory.find(i=>i.name==='Лечебная припарка')?.count,1);assert.deepEqual(sheet('p1').activeTimedEffects.map(e=>e.id),['room-permanent']);assert.equal(sheet('p1').shortRestsUsed,0);assert.equal(sheet('p1').scrollWisdomSpent,0);
  assert.equal(JSON.stringify({vitals:sheet('p2').vitals,inventory:sheet('p2').inventory,activeTimedEffects:sheet('p2').activeTimedEffects,shortRestsUsed:sheet('p2').shortRestsUsed,scrollWisdomSpent:sheet('p2').scrollWisdomSpent}),old2);
  H.wake(p1);await p1.reload();await p1.waitForFunction(mp=>CloudSync.isDataReady()&&Number(document.getElementById('cur-mp').value)===mp,expected);
  await S.until('shared calendar for both',()=>['p1','p2'].every(u=>sheet(u).worldCalendar?.counter===1&&Number(sheet(u).gameDayNum)===11));assert.equal(sheet('p1').inventory.find(i=>i.name==='Лечебная припарка')?.count,1);assert.equal(read().gameDayCounter,1);assert.deepEqual(H.issues,[]);
  console.log('PASS paid room, range check, explicit poultice consent, offline GM approval, Atronach half mana, food/potions removed, other hero unaffected, one calendar advance, reload');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
