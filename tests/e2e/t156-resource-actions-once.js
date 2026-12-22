const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Первый',race:'nord',sign:'warrior'},{uid:'p2',name:'Второй',race:'nord',sign:'warrior'}]});
 const sess=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,gold=u=>Number(sheet(u).gold);
 const ingot=u=>sheet(u).inventory.find(i=>i.name==='Железный слиток')?.count||0;
 try {
  for(const p of [pc,p2])await p.evaluate(()=>{finishCreation();craftOrders.push({id:'o1',npc:'Кузнец',itemName:'Железный слиток',qty:1,reward:40,status:'active',shared:true},{id:'o2',npc:'Кузнец',itemName:'Железный слиток',qty:1,reward:40,status:'active',shared:true});addToInventory('Железный слиток','Железный слиток',2,1,'Материалы','',{});updateAll();saveLocalStorage(true);});
  await S.until('orders saved',()=>['p1','p2'].every(u=>sheet(u).craftOrders?.some(o=>o.id==='o2')&&ingot(u)>=2));
  const first=gold('p1'),second=gold('p2'),firstIng=ingot('p1'),secondIng=ingot('p2');
  await pc.evaluate(()=>{const fn=CloudSync.claimCraftOrder;CloudSync.claimCraftOrder=(...args)=>fn(...args).then(()=>{window.orderClaimed=true;return new Promise(()=>{});});deliverCraftOrder('o1');});
  await pc.waitForFunction(()=>window.orderClaimed);
  assert.equal(sess().craftOrderClaims.o1.uid,'p1');assert.equal(sheet('p1').craftOrders.find(o=>o.id==='o1').status,'done');assert.equal(gold('p1'),first+40);assert.equal(ingot('p1'),firstIng-1);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  const race=await Promise.all([pc,p2].map(p=>p.evaluate(async()=>{try{await CloudSync.claimCraftOrder('o2','Игрок');return 'ok';}catch(e){return e.message;}})));
  assert.equal(race.filter(x=>x==='ok').length,1);assert.equal(gold('p1')+gold('p2'),first+second+80);assert.equal(ingot('p1')+ingot('p2'),firstIng+secondIng-2);
  const enemy={id:'pocket',name:'Карманник',curHp:100,maxHp:100,corpseLoot:{gold:80,items:[{name:'Хлеб',qty:1,category:'Еда',weight:0.5,price:2}]}};
  await gm.evaluate(([code,enemy])=>firebase.firestore().doc('sessions/'+code).update({enemies:[enemy]}),[code,enemy]);
  await pc.evaluate(()=>{const fn=CloudSync.pickpocketEnemy;CloudSync.pickpocketEnemy=(...args)=>fn(...args).then(()=>{window.pocketDone=true;return new Promise(()=>{});});CloudSync.pickpocketEnemy('pocket',null);});
  await pc.waitForFunction(()=>window.pocketDone);assert.equal(sess().enemies[0].corpseLoot.gold,0);assert.equal(gold('p1')+gold('p2'),first+second+160);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  const theft=await Promise.all([pc,p2].map(p=>p.evaluate(async()=>{try{return await CloudSync.pickpocketEnemy('pocket','Хлеб');}catch(e){return {error:e.message};}})));
  assert.equal(theft.filter(x=>x.item?.name==='Хлеб').length,1);
  const stolen=['p1','p2'].flatMap(u=>sheet(u).inventory.filter(i=>i.itemId==='Хлеб#stolen'));
  assert.equal(stolen.length,1);assert.equal(stolen[0].count,1);assert.equal(stolen[0].stolen,true);assert.equal(sess().enemies[0].corpseLoot.items.length,0);
  console.log('PASS craft claim and payout, race, interrupted response, purse and stolen item exactly once');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
