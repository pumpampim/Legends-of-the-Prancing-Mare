const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 const queue=()=>sess().questDecisions||[],status=id=>sheet().playerQuests.find(q=>q.id===id)?.status;
 const decision=(questId,id=questId,ok=true)=>({uid:'p1',questId,id,ok,ts:123});
 const send=ds=>gm.evaluate(([code,ds])=>firebase.firestore().doc('sessions/'+code).update({questDecisions:firebase.firestore.FieldValue.arrayUnion(...ds)}),[code,ds]);
 try {
  await pc.evaluate(()=>{finishCreation();playerQuests.push({id:'resident-one',title:'Помощь',kind:'resident',status:'review'},{id:'guild-a',title:'A',guild:'Гильдия воров',status:'review'},{id:'guild-b',title:'B',guild:'Гильдия воров',status:'review'},{id:'reject',title:'Отказ',kind:'resident',status:'review'});updateAll();saveLocalStorage(true);});
  await S.until('quest persisted',()=>status('resident-one')==='review');
  await gm.evaluate(()=>firebase.firestore().doc('characters/p1').update({guildsData:{'Гильдия воров':{member:true,orders:4}}}));
  const gold=Number(sheet().gold);
  await pc.evaluate(()=>{
   const db=firebase.firestore(),orig=db.runTransaction;
   db.runTransaction=function(fn){return orig.call(this,async tx=>{
    const update=tx.update.bind(tx);let prepared=false;
    tx.update=(ref,data,...args)=>{if(Object.keys(data).some(k=>k.endsWith('.questDecisionReceipts')))prepared=true;return update(ref,data,...args);};
    const r=await fn(tx);if(prepared){window.questPrepared=true;await new Promise(()=>{});}return r;
   });};
  });
  const a=decision('resident-one'),b=decision('guild-a'),c=decision('guild-b');
  await send([a,b,c]);await pc.waitForFunction(()=>window.questPrepared);
  assert.equal(queue().length,3);assert.equal(status('resident-one'),'review');assert.equal(Number(sheet().gold),gold);
  const ctx=pc.context();await pc.close();const next=await ctx.newPage();next.on('dialog',d=>d.accept());await next.goto('http://localhost:'+process.env.PORT+'/index.html');await next.waitForFunction(()=>CloudSync.isDataReady());
  await S.until('all quest decisions committed',()=>!queue().length&&status('resident-one')==='done'&&status('guild-b')==='done');
  const orders=()=>sheet().guildsData['Гильдия воров'].orders;
  assert.equal(orders(),6);assert.equal(Number(sheet().gold),gold+500);
  const rewards=()=>sheet().inventory.filter(i=>i.name.includes('Умелого вора'));
  assert.equal(rewards().length,4);assert.ok(rewards().every(i=>i.count===1));
  await send([a,b,c,{...b,id:'new-id-already-done'}]);await S.until('repeated decisions clear',()=>!queue().length);
  assert.equal(orders(),6);assert.equal(Number(sheet().gold),gold+500);assert.ok(rewards().every(i=>i.count===1));
  const reject=decision('reject','reject-old',false);await send([reject]);await S.until('rejected active',()=>status('reject')==='active'&&!queue().length);
  await next.evaluate(()=>{playerQuests.find(q=>q.id==='reject').status='review';saveLocalStorage(true);});
  await S.until('review again',()=>status('reject')==='review');
  await send([reject]);await S.until('old reject cleared',()=>!queue().length);assert.equal(status('reject'),'review');
  await send([decision('reject','reject-new')]);await S.until('new approval',()=>status('reject')==='done'&&!queue().length);
  await next.reload();await next.waitForFunction(()=>CloudSync.isDataReady()&&playerQuests.find(q=>q.id==='guild-a')?.status==='done');
  console.log('PASS quests survive interrupted commit, two guild approvals, one milestone reward, replay, rejection and new approval');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
