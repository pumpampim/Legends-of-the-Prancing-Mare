const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Альфа',race:'nord'},{uid:'p2',name:'Бета',race:'nord'}]});
 const prefix='sessions/'+code,doc=p=>H.store[prefix+'/'+p]?.doc,party=()=>H.store[prefix].doc,meta=()=>doc('npcEconomyMeta/world'),
  events=()=>Object.entries(H.store).filter(([p])=>p.startsWith(prefix+'/npcWorldEvents/')).flatMap(([,v])=>v.doc.events);
 try{
  const catalog=await gm.evaluate(()=>MareNpcServices.profiles()),available=catalog.filter(p=>p.cityId&&!p.conditional),holds=[...new Set(available.map(p=>p.hold))];
  await gm.evaluate(()=>openWorldMerchants());assert.equal(Object.keys(party().merchantDirectory).length,available.length);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  assert.equal(party().worldMode,'individual');
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{const e=document.getElementById('gg-city-select');e.value='falkreath';e.dispatchEvent(new Event('change'));document.getElementById('gg-city-player').value='p1';document.getElementById('gg-city-area').value='falkreath-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='entry';return GmGrid.placeCityHero();});
  await S.until('independent player locations',()=>party().cityAssignments.p1.cityId==='falkreath'&&party().cityAssignments.p2.cityId==='whiterun');
  const plans=await gm.evaluate(()=>MareNpcEconomy.slots.map(m=>({m,plan:MareNpcEconomy.plan(GmBridge.data(),{},m)})));console.log(JSON.stringify(plans.map(v=>({m:v.m,n:v.plan.length,cities:[...new Set(v.plan.map(c=>c.cityId))]}))));
  assert(plans.some(v=>v.plan.some(c=>c.kind==='supply')),'workers present');assert(plans.some(v=>v.plan.some(c=>c.kind==='shop')),'shops visited');assert(plans.some(v=>v.plan.some(c=>c.kind==='meal')),'taverns visited');
  const sample=plans.find(x=>x.m===735).plan.find(x=>x.cityId==='whiterun');
  assert(sample);await gm.evaluate(([code,id])=>firebase.firestore().doc('sessions/'+code+'/npcMerchantStocks/'+id).update({items:[{name:'Соль',category:'Ингредиенты для алхимии',price:2,weight:.2,qty:3}]}),[code,sample.merchantId]);
  const storeBefore=Object.fromEntries(available.map(p=>[p.npcId,JSON.parse(JSON.stringify(doc('npcMerchantStocks/'+p.npcId)))]));
  const goldBefore=Object.fromEntries(['p1','p2'].map(u=>[u,H.store['characters/'+u].doc.gold]));
  await gm.evaluate(()=>{document.getElementById('clock-start').value='10:00';return gmStartClock();});
  await S.until('initialized world economy',()=>meta()?.cursor===600);
  // A genuinely independent browser context with the same GM account.
  const second=await H.openPage('gm.html',{uid:'gm1',email:'gm@x',displayName:'Мастер'},{tag:'GM2'});
  await second.evaluate(code=>localStorage.setItem('ttrpg_gm_session_code',code),code);await second.reload();
  await second.waitForFunction(code=>window.GmBridge?.code()===code,code);
  await Promise.all([gm.evaluate(()=>gmAdvanceClock(720)),second.evaluate(code=>MareNpcEconomyController.step(code,600),code)]);
  await S.until('all slots processed',()=>meta()?.cursor===1320,60000);
  const receipts=Object.keys(H.store).filter(p=>p.startsWith(prefix+'/npcWorldEvents/'));assert.equal(receipts.length,5);
  const ev=events();console.log(JSON.stringify(ev.map(e=>({kind:e.kind,npc:e.npcId,merchant:e.merchantId,city:e.cityId,item:e.item,gold:e.gold}))));
  assert(ev.some(e=>e.kind==='purchase'),'real purchases');assert(ev.some(e=>e.kind==='supply'),'real supplies');assert(ev.some(e=>!['whiterun','falkreath'].includes(e.cityId)),'world beyond both players');
  const orderEvent=ev.find(e=>e.merchantId===sample.merchantId&&e.ordersOpened?.includes('Соль'));
  assert(orderEvent,'low stock produced a real local request');assert(doc('npcMerchantStocks/'+sample.merchantId).worldOrders?.some(o=>o.item==='Соль'));
  // An ordinary source-backed NPC delivery can satisfy a request, while a
  // separate player-supplied stack is counted by the same reserve logic.
  const check=await gm.evaluate(()=>{const E=MareNpcEconomy,n=MareNpcCatalog.get('npc-462219d17fec'),stock={gold:1000,items:[{name:'Капуста',category:'Сырые продукты',price:2,weight:.25,qty:2}],worldOrders:[{item:'Капуста',target:3,createdMinute:735}]};
   const row={npcId:n.id,merchantId:'npc-example',cityId:'ivarstead',sceneId:'some-shop',originSceneId:n.sceneId,originCityId:'ivarstead',item:'Капуста'},r=E.supply(row,n,null||undefined,stock,2070,allItems);
   return {fill:E.orders(stock,r.stock,r.event,2070),delta:r.stock.gold-stock.gold,total:E.total([...stock.items,{...stock.items[0],qty:1,playerItem:{name:'Капуста',category:'Сырые продукты',price:2}}],'Капуста')};});
  assert.deepEqual(check.fill.filled,['Капуста']);assert.equal(check.delta,-2);assert.equal(check.total,3);
  assert.equal(meta().purchases,ev.filter(e=>e.kind==='purchase').length);assert.equal(meta().supplies,ev.filter(e=>e.kind==='supply').length);
  for(const e of ev)assert.equal(e.budgetBefore+e.shopGoldBefore,e.budgetAfter+e.shopGoldAfter);
  for(const p of available){const initial=storeBefore[p.npcId],current=doc('npcMerchantStocks/'+p.npcId),rows=ev.filter(e=>e.merchantId===p.npcId);
   assert.equal(current.gold,initial.gold+rows.reduce((sum,e)=>sum+(e.kind==='purchase'?e.gold:e.kind==='supply'?-e.gold:0),0));
   for(const i of initial.items){const n=rows.filter(e=>e.item===i.name),count=(i.qty||1)+n.filter(e=>e.kind==='supply').length-n.filter(e=>e.kind==='purchase').length;
    assert.equal(current.items.find(it=>it.name===i.name)?.qty||1,count);assert(count>=Math.min(i.qty||1,2));}
  }
  for(const u of ['p1','p2'])assert.equal(H.store['characters/'+u].doc.gold,goldBefore[u]);
  const frozen=JSON.stringify(ev);
  await Promise.all([gm.evaluate(code=>MareNpcEconomyController.step(code,600),code),second.evaluate(code=>MareNpcEconomyController.step(code,600),code)]);
  assert.equal(JSON.stringify(events()),frozen,'same clock cannot replay');
  await gm.evaluate(()=>MareNpcEconomyController.toggle());
  await S.until('pause',()=>meta().paused);await gm.evaluate(()=>gmAdvanceClock(1440));
  await S.wait(300);assert.equal(JSON.stringify(events()),frozen);
  await second.waitForFunction(()=>document.getElementById('gm-world-economy-toggle').textContent==='Возобновить жизнь мира');
  await second.evaluate(()=>MareNpcEconomyController.toggle());
  await S.until('resume',()=>meta()?.cursor===2760&&!meta().paused);
  assert.equal(JSON.stringify(events()),frozen);
  await gm.evaluate(()=>{window.gmDeskOpen('gm-world-economy');document.getElementById('gm-world-economy').open=true;});
  await gm.locator('#gm-world-economy').screenshot({path:path.join(__dirname,'out','world-economy-log.png')});
  assert.deepEqual(H.issues,[]);
  console.log('PASS autonomous purchase/supply by shared clock, receipts, paused days, actual stock balance and remote towns');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
