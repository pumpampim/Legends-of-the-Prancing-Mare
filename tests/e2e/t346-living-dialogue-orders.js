const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Поставщик'},{uid:'p2',name:'Путник'}]});
 const prefix='sessions/'+code,doc=x=>H.store[prefix+'/'+x]?.doc,meta=()=>doc('npcEconomyMeta/world'),sheet=u=>H.store['characters/'+u].doc,qs=u=>(sheet(u).playerQuests||[]).filter(q=>q.worldOrder);
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=1000;addToInventory('Кожа','Кожа',1,2,'Кузнечные ингредиенты','',{price:10});updateAll();saveLocalStorage(true);});
  await S.until('sheets saved',()=>['p1','p2'].every(u=>sheet(u).inventory?.some(i=>i.name==='Кожа'&&i.count===1)));
  await gm.evaluate(()=>{document.getElementById('merchant-hold-select').value='Вайтран';renderMerchantTypeSelect();return openHoldMerchants();});
  const sample=await gm.evaluate(()=>MareNpcEconomy.plan(GmBridge.data(),{},735).find(x=>x.cityId==='whiterun'));
  assert(sample);const id=sample.merchantId,stock=()=>doc('npcMerchantStocks/'+id);
  await gm.evaluate(([code,id])=>firebase.firestore().doc('sessions/'+code+'/npcMerchantStocks/'+id).update({items:[{name:'Кожа',category:'Кузнечные ингредиенты',price:10,weight:2,qty:3}]}),[code,id]);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.evaluate(()=>{document.getElementById('clock-start').value='11:00';return gmStartClock();});
  await S.until('cursor initialized',()=>meta()?.cursor===660);
  await gm.evaluate(()=>gmAdvanceClock(75));await S.until('stock shortage',()=>meta()?.cursor===735&&stock().worldOrders?.some(o=>o.item==='Кожа'));
  const spots=await p.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),735),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,735).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;},id);
  assert(spots.length>=2);
  await gm.evaluate(([code,spots])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':spots[0],'cityScenes.whiterun.positions.p2':spots[1]}),[code,spots]);
  const open=async a=>{await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await a.locator('#scene-entry').click();const f=a.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();await f.locator('[data-choice^="wq-"]').waitFor();return f;};
  const f=await open(p),g=await open(k),choice=await f.locator('[data-choice^="wq-"]').getAttribute('data-choice');
  const gold1=sheet('p1').gold,gold2=sheet('p2').gold,merchantGold=stock().gold,rep1=JSON.stringify(sheet('p1').reputationByRegion),rep2=JSON.stringify(sheet('p2').reputationByRegion);
  await f.locator('[data-choice="'+choice+'"]').click();await S.until('accepted p1',()=>qs('p1').length===1);assert.equal(qs('p1')[0].status,'active');
  await f.locator('#scene-npc-reply').filter({hasText:'Новое задание'}).waitFor();await f.locator('[data-choice="'+choice+'"]').waitFor({state:'detached'});
  await g.locator('[data-choice="'+choice+'"]').click();await S.until('accepted p2',()=>qs('p2').length===1);
  assert.equal(qs('p1')[0].id,qs('p2')[0].id);assert.equal(sheet('p1').gold,gold1);assert.equal(sheet('p2').gold,gold2);
  await p.waitForFunction(()=>playerQuests.some(q=>q.worldOrder));assert.equal(await p.evaluate(()=>{markQuestDone(playerQuests.find(q=>q.worldOrder).id);return playerQuests.find(q=>q.worldOrder).status}),'active');
  await f.locator('#scene-npc-trade:enabled').click();await p.waitForFunction(()=>!document.getElementById('npc-trade-world-orders').hidden);
  await p.evaluate(key=>{document.getElementById('sell-merchant-type').value='stock:'+key;onSellMerchantChanged();MareCartUi.addSell(playerInventory.find(i=>i.name==='Кожа').itemId,1);},stock().key);
  assert.equal(await p.evaluate(()=>MareCartUi.submit('sell')),true);
  await S.until('sale and quest atomic',()=>qs('p1')[0].status==='done'&&!sheet('p1').inventory.some(i=>i.name==='Кожа'));
  assert.equal(sheet('p1').gold+stock().gold,gold1+merchantGold);assert.match(qs('p1')[0].resolution,/Оплата получена обычной сделкой/);
  // P2's journal is reconciled from fresh stock even before the next economic slot.
  await g.locator('#scene-npc-close').click();await g.locator('#scene-npc-card').waitFor({state:'hidden'});await g.locator('.actionbar button[data-action=quests]').click();await S.until('external order closed from journal',()=>qs('p2')[0].status==='abandoned');await g.locator('#scene-look-close').click();await g.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await g.locator('#scene-npc-talk:enabled').click();await g.locator('#scene-npc-reply').filter({hasText:'Запас пополнен'}).waitFor();
  assert.equal(qs('p2').length,1);assert.equal(sheet('p2').gold,gold2);assert(sheet('p2').inventory.some(i=>i.name==='Кожа'));
  assert.equal(JSON.stringify(sheet('p1').reputationByRegion),rep1);assert.equal(JSON.stringify(sheet('p2').reputationByRegion),rep2);
  await g.locator('[data-choice="'+choice+'"]').waitFor({state:'detached'});
  const snap=await k.evaluate(()=>CloudSync.sceneSnapshot());const stale=await k.evaluate(([snap,id,code,choice])=>CloudSync.npcDialogue({npcId:id,sessionKey:code,id:snap.id,rev:snap.rev,positionRev:snap.positionRev,sceneId:snap.sceneId,choiceId:choice,dialogueRev:0,choicePath:[]},true),[snap,id,code,choice]);assert.match(stale.reply,/не требуется/);assert.equal(qs('p2').length,1);
  await k.reload();await k.waitForFunction(()=>playerQuests.some(q=>q.worldOrder&&q.status==='abandoned'));
  assert.deepEqual(H.issues,[]);console.log('PASS actual shortage → two players accept → one atomic sale completes, other sees fulfilled request, stale click/reload, no duplicate gold or reputation');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
