'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
  const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
  await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
  await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
  const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')), id=randomUUID(),open=opener(browser,errors);
  const pc=await open('index.html',id);
  await pc.waitForFunction(()=>CloudSync.isDataReady());
  await pc.evaluate(()=>{document.getElementById('char-name').value='Цель спасброска';finishCreation();updateAll();saveLocalStorage(true);});
  await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
  const join=async p=>{await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');};
  await join(pc);
  const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid), char='characters/'+uid,session='sessions/'+code;
  const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
  const send=e=>gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,e]);
  async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
  const gold=Number((await read(char)).gold), oldBread=(await read(char)).inventory.find(i=>i.name==='Хлеб')?.count||0;
  const loot={id:'loot-one',cmd:'dungeonLoot',label:'Сундук',gold:75,items:[{name:'Хлеб',qty:2,weight:0.5,category:'Еда'}],fromGm:true};
  const deliver=async e=>{await send(e);await until('receipt '+e.id,async()=>{const p=(await read(session)).participants[uid];return !p.pendingStatusEffects?.length && p.instantEffectReceipts?.includes(e.id);});};
  await pc.evaluate(()=>{
    const db=firebase.firestore(),orig=db.runTransaction;
    db.runTransaction=function(fn){return orig.call(this,async tx=>{
      const update=tx.update.bind(tx);let prepared=false;
      tx.update=(ref,patch,...args)=>{if(Object.keys(patch).some(k=>k.endsWith('.instantEffectReceipts')))prepared=true;return update(ref,patch,...args);};
      const r=await fn(tx);if(prepared){window.statusPrepared=true;await new Promise(()=>{});}return r;
    });};
  });
  await send(loot);await pc.waitForFunction(()=>window.statusPrepared===true);
  await pc.close();assert.equal(Number((await read(char)).gold),gold);
  assert.equal((await read(session)).participants[uid].pendingStatusEffects.length,1);
  const [a,b]=await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));
  await Promise.all([a,b].map(join));
  await until('loot received',async()=>{const p=(await read(session)).participants[uid];return !p.pendingStatusEffects?.length&&Number((await read(char)).gold)===gold+75;});
  let c=await read(char);assert.equal(c.inventory.find(i=>i.name==='Хлеб').count,oldBread+2);
  await deliver(loot);c=await read(char);assert.equal(Number(c.gold),gold+75);assert.equal(c.inventory.find(i=>i.name==='Хлеб').count,oldBread+2);
  await deliver({...loot,id:'fresh-loot'});c=await read(char);assert.equal(Number(c.gold),gold+150);assert.equal(c.inventory.find(i=>i.name==='Хлеб').count,oldBread+4);
  const order={id:'craft-one',cmd:'craftOrder',orderId:'smith-one',npc:'Кузнец',itemName:'Железный слиток',qty:3,reward:25,fromGm:true,shared:true};
  await deliver(order);await deliver({...order,id:'craft-repeated'});assert.equal((await read(char)).craftOrders.filter(o=>o.id===order.orderId).length,1);
  await Promise.all([a,b].map(p=>p.reload()));
  for(const p of [a,b])await p.waitForFunction(n=>CloudSync.isDataReady()&&Number(document.getElementById('char-gold').value)===n&&craftOrders.some(o=>o.id==='smith-one'),gold+150);
  assert.deepEqual(errors,[]);
  console.log('OK: выдача контейнера переживает закрытие до фиксации, две вкладки, повтор, отдельная выдача, заказ, перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
