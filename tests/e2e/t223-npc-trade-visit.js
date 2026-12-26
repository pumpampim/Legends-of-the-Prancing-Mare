const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const read=()=>H.store['sessions/'+code].doc,npcId='npc-4bfef109ad68',key='alchemist2@Вайтран';
 const ref='sessions/'+code;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=1000;updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('party arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.evaluate(async code=>{
    const ref=firebase.firestore().doc('sessions/'+code);
    await ref.update({clockMinute:720,timePeriod:'День'});
    document.getElementById('merchant-hold-select').value='Вайтран';window.renderMerchantTypeSelect();document.getElementById('merchant-type-select').value='alchemist2';await refreshMerchantStock();
  },code);
  await S.until('stock',()=>read().merchantStocks?.[key]?.items?.length);
  assert.equal(read().merchantStocks[key].npcId,npcId);
  const binding=await gm.evaluate(key=>{const s=GmGrid;const C=MareNpcServices;return {legacy:C.owner({hold:'Вайтран',label:'Алхимик: Аркадия · Котелок Аркадии · Вайтран'})?.id,wrong:C.owner({hold:'Рифт',label:'Алхимик: Аркадия · Котелок Аркадии · Вайтран'}),ambiguous:C.bindings({a:{hold:'Вайтран',npcId:'npc-4bfef109ad68'},b:{hold:'Вайтран',npcId:'npc-4bfef109ad68'}})['npc-4bfef109ad68'].length};},key);
  assert.equal(binding.legacy,npcId);assert.equal(binding.wrong,null);assert.equal(binding.ambiguous,2);
  // Place p1 next to Arcadia, p2 at the doorway far away.
  const places=await gm.evaluate(npcId=>{const n=MareNpcCatalog.get(npcId),g=MareCityMaps.grid(n.sceneId),G=GridCore;const all=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y))all.push({x,y});const near=all.find(p=>G.feet(p,n)===5&&G.losFigures(g,p,n)),far=all.find(p=>G.feet(p,n)>10);return {near,far,sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId)};},npcId);
  const placement=async (uid,p,rev)=>gm.evaluate(async ([code,uid,p,places,rev])=>{await firebase.firestore().doc('sessions/'+code).update({['cityScenes.whiterun.positions.'+uid]:{...p,sceneId:places.sceneId,mapVersion:places.mapVersion,rev}});},[code,uid,p,places,rev]);
  await placement('p1',places.near,1);await placement('p2',places.far,1);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1&&CloudSync.sceneSnapshot()?.clockMinute===720);await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');
  for(const p of [p1,p2])await p.locator('#scene-entry').click();
  for(const f of [f1,f2]){await f.locator('[data-npc-id="'+npcId+'"]').waitFor();await f.locator('[data-npc-id="'+npcId+'"]').evaluate(el=>el.click());}
  await f1.locator('#scene-npc-trade:enabled').waitFor();
  assert.equal(await f2.locator('#scene-npc-trade').isDisabled(),true);
  assert.match(await f2.locator('#scene-npc-trade-note').textContent(),/5 футов/);
  const old=JSON.stringify(read().cityScenes.whiterun.positions);
  await f1.locator('#scene-npc-trade').click();
  await p1.locator('#scene-sheet-dock #npc-trade-visit').waitFor();assert.equal(await p1.locator('#buy-merchant-type').inputValue(),key);assert.equal(await p1.locator('#sell-merchant-type').inputValue(),'stock:'+key);
  assert.equal(await p1.locator('#buy-merchant-type').isDisabled(),true);assert.equal(JSON.stringify(read().cityScenes.whiterun.positions),old);
  const source=read().merchantStocks[key].items[0],expected={name:source.name,price:source.price,sig:source.sig||''};
  const buy=()=>p1.evaluate(async ([key,expected])=>{try{await CloudSync.buyFromMerchantStock(key,0,10,1,expected,null,false);return 'OK';}catch(e){return e.message;}},[key,expected]);
  await S.until('gold sync',()=>H.store['characters/p1']?.doc?.gold===1000);
  const gold=()=>H.store['characters/p1'].doc.gold;
  const stockGold=read().merchantStocks[key].gold;
  assert.equal(await buy(),'OK');await S.until('atomic gold',()=>gold()===990&&read().merchantStocks[key].gold===stockGold+10);
  // A stale local visit must be rejected transactionally, even without reopening the game scene.
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:21*60,timePeriod:'Ночь'}),code);
  const before=JSON.stringify(read().merchantStocks);
  const blocked=await p1.evaluate(async key=>{const out=[];for(const op of [()=>CloudSync.sellToMerchantStock(key,{name:'test',price:1,playerItem:{itemId:'test'}},1,1),()=>CloudSync.investInMerchantStock(key,500,'p1','Бьорн'),()=>CloudSync.buyFromMerchantStock('wrong@Вайтран',0,10,1,{name:'test',price:1})])try{await op();out.push('OK');}catch(e){out.push(e.message);}return out;},key);assert.match(blocked[0],/не работает/);assert.match(blocked[1],/не работает/);assert.match(blocked[2],/Посещение лавки/);
  assert.match(await buy(),/не работает/);assert.equal(gold(),990);assert.equal(JSON.stringify(read().merchantStocks),before);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:720,timePeriod:'День'}),code);
  await placement('p1',places.far,2);assert.match(await buy(),/Позиция или сцена изменилась/);assert.equal(gold(),990);
  await p1.locator('#scene-sheet-dock-back').click();assert.equal(await p1.locator('#buy-merchant-type').isDisabled(),false);
  assert.deepEqual(H.issues,[]);
  console.log('PASS real NPC stock, legacy strict binding, 5ft range, shared stock, closed shop and moved hero rejected in payment transaction, old UI retained');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
