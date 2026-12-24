const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc;
 const participant=()=>H.store['sessions/'+code].doc.participants.p1;
 try {
  await pc.evaluate(()=>{finishCreation();updateAll();document.getElementById('cur-hp').value=10;saveLocalStorage(true);});
  await S.until('исходные ХП',()=>Number(sheet().vitals[0])===10&&participant().curHp===10);
  // Реальный обработчик очереди проходит пять конфликтующих commit подряд.
  // Эффект сохраняется в очереди; следующий чистый commit обязан применить его ровно один раз.
  await pc.evaluate(()=>{
   const call=window.__fsCall;
   window.instantConflicts=0;window.instantRetryWarnings=0;
   const warn=console.warn;console.warn=(...args)=>{if(String(args[0]).includes('Конфликт транзакции мгновенных эффектов'))window.instantRetryWarnings++;warn(...args);};
   window.__fsCall=async(op,args)=>{
    const queueWrite=op==='commit'&&args.ops.some(([kind,entry])=>kind==='update'&&entry.path.startsWith('sessions/')&&Object.keys(entry.data||{}).some(k=>k==='participants.p1.pendingStatusEffects'));
    if(queueWrite&&window.instantConflicts<5){window.instantConflicts++;return false;}
    return call(op,args);
   };
  });
  const effect={id:'contention-retry',instant:true,hp:20,effectName:'Исцеляющие руки'};
  await gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,effect]);
  await pc.waitForFunction(()=>window.instantRetryWarnings===1);
  assert.equal(await pc.evaluate(()=>window.instantConflicts),5);
  assert.equal(Number(sheet().vitals[0]),10);
  assert.equal(participant().pendingStatusEffects.length,1);
  await S.until('восстановление без потери',()=>Number(sheet().vitals[0])===30&&participant().curHp===30&&!participant().pendingStatusEffects.length);
  await pc.waitForFunction(()=>document.getElementById('cur-hp').value==='30');
  await gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,effect]);
  await S.until('повтор очищен',()=>!participant().pendingStatusEffects.length);
  assert.equal(Number(sheet().vitals[0]),30);
  assert.deepEqual(H.issues,[]);
  console.log('OK: five rejected commits, bounded application retry, durable pending queue, exactly-once healing');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
