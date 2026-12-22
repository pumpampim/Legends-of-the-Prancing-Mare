const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 try {
  await pc.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const gold=Number(sheet().gold);
  await pc.evaluate(()=>{
   const db=firebase.firestore(),orig=db.runTransaction;
   db.runTransaction=function(fn){return orig.call(this,async tx=>{
    const update=tx.update.bind(tx);let prepared=false;
    tx.update=(ref,data,...args)=>{if(Object.keys(data).some(k=>k.endsWith('.instantEffectReceipts')))prepared=true;return update(ref,data,...args);};
    const r=await fn(tx);if(prepared){window.lootPrepared=true;await new Promise(()=>{});}return r;
   });};
  });
  const loot={id:'audit-dungeon-loot',cmd:'dungeonLoot',label:'Сундук',gold:75,items:[{name:'Хлеб',qty:2,weight:0.5,category:'Еда'}],fromGm:true};
  await gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,loot]);
  await pc.waitForFunction(()=>window.lootPrepared);
  await S.wait(700);
  const pending=(sess().participants.p1.pendingStatusEffects||[]).length;
  console.log('До фиксации листа очередь=',pending,'золото=',sheet().gold,'ожидание=',gold);
  assert.equal(Number(sheet().gold),gold);
  assert.equal(pending,1,'Loot must not be acknowledged before saved');
  const ctx=pc.context();await pc.close();const next=await ctx.newPage();next.on('dialog',d=>d.accept());await next.goto('http://localhost:'+process.env.PORT+'/index.html');await next.waitForFunction(()=>CloudSync.isDataReady());
  const receipts=()=>sess().participants.p1.instantEffectReceipts||[];
  const deliver=async e=>{await gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,e]);await S.until('receipt '+e.id,()=>!sess().participants.p1.pendingStatusEffects?.length&&receipts().includes(e.id));};
  await S.until('loot saved',()=>Number(sheet().gold)===gold+75&&receipts().includes(loot.id));
  const bread=()=>sheet().inventory.find(i=>i.name==='Хлеб')?.count;
  const count=bread();assert.ok(count>=2);
  await deliver(loot);assert.equal(Number(sheet().gold),gold+75);assert.equal(bread(),count);
  await deliver({...loot,id:'fresh-loot'});assert.equal(Number(sheet().gold),gold+150);assert.equal(bread(),count+2);
  const order={id:'craft-reward-once',cmd:'craftOrder',orderId:'smith-one',npc:'Кузнец',itemName:'Железный слиток',qty:3,reward:25,fromGm:true,shared:true};
  await deliver(order);assert.equal(sheet().craftOrders.filter(o=>o.id===order.orderId).length,1);
  await deliver(order);await deliver({...order,id:'craft-repeated'});assert.equal(sheet().craftOrders.filter(o=>o.id===order.orderId).length,1);
  await next.reload();await next.waitForFunction(()=>CloudSync.isDataReady()&&craftOrders.some(o=>o.id==='smith-one'));
  console.log('PASS loot survives closure, repeat ID, fresh loot, craft order persists and never doubles');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
