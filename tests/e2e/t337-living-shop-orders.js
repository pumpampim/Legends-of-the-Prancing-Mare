const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual'});
 const prefix='sessions/'+code,doc=x=>H.store[prefix+'/'+x]?.doc,meta=()=>doc('npcEconomyMeta/world'),sheet=()=>H.store['characters/p1'].doc;
 try{
  await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=1000;addToInventory('Кожа','Кожа',1,2,'Кузнечные ингредиенты','',{price:10});updateAll();saveLocalStorage(true);});
  await S.until('player salt',()=>sheet().inventory?.some(i=>i.name==='Кожа'&&i.count===1));
  await gm.evaluate(()=>{document.getElementById('merchant-hold-select').value='Вайтран';renderMerchantTypeSelect();return openHoldMerchants();});
  const sample=await gm.evaluate(()=>MareNpcEconomy.plan(GmBridge.data(),{},735).find(x=>x.cityId==='whiterun'));
  assert(sample);
  const id=sample.merchantId,stock=()=>doc('npcMerchantStocks/'+id);
  await gm.evaluate(([code,id])=>firebase.firestore().doc('sessions/'+code+'/npcMerchantStocks/'+id).update({items:[{name:'Кожа',category:'Кузнечные ингредиенты',price:10,weight:2,qty:3}]}),[code,id]);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.evaluate(()=>{document.getElementById('clock-start').value='11:00';return gmStartClock();});
  await S.until('cursor initialized',()=>meta()?.cursor===660);
  await gm.evaluate(()=>gmAdvanceClock(75));await S.until('stock shortage',()=>meta()?.cursor===735&&stock().worldOrders?.some(o=>o.item==='Кожа'));
  assert.equal(stock().items[0].qty,2);
  const pos=await p.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),735),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,735).map(n=>G.key(n.x,n.y)));for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  assert(pos);await gm.evaluate(([code,pos])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':pos}),[code,pos]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();
  const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-trade:enabled').click();
  await p.waitForFunction(()=>!document.getElementById('npc-trade-world-orders').hidden);assert.match(await p.locator('#npc-trade-world-orders').innerText(),/Кожа — нужно ещё 1/);
  await p.screenshot({path:path.join(__dirname,'out','world-shop-need.png')});
  const gold=sheet().gold,shopGold=stock().gold,key=stock().key;
  await p.evaluate(key=>{document.getElementById('sell-merchant-type').value='stock:'+key;onSellMerchantChanged();MareCartUi.addSell(playerInventory.find(i=>i.name==='Кожа').itemId,1);},key);
  assert.equal(await p.evaluate(()=>MareCartUi.submit('sell')),true);
  await S.until('sale persisted',()=>!sheet().inventory.some(i=>i.name==='Кожа')&&stock().items.filter(i=>i.name==='Кожа').reduce((n,i)=>n+(i.qty||1),0)===3);
  assert.equal(sheet().gold+stock().gold,gold+shopGold);assert(sheet().gold>gold,JSON.stringify({before:gold,after:sheet().gold,shopBefore:shopGold,shopAfter:stock().gold}));
  await p.waitForFunction(()=>document.getElementById('npc-trade-world-orders').hidden);
  assert(stock().worldOrders.length,'receipt is retained until next world slot');
  await gm.evaluate(()=>gmAdvanceClock(450));await S.until('persistent request closed',()=>meta()?.cursor===1185&&!stock().worldOrders.length);
  assert(doc('npcWorldEvents/slot-1185').events.some(e=>e.merchantId===id&&e.ordersFilled?.includes('Кожа')));
  assert.deepEqual(H.issues,[]);
  console.log('PASS autonomous shortage → actual local player sale → persistent order satisfied, no extra reward');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
