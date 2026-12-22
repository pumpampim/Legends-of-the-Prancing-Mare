const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[a],H}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc;
 try {
  await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const initial=Number(sheet().skills[0]);
  const b=await H.openPage('index.html',{uid:'p1',email:'p1@x',displayName:'Бьорн'},{tag:'p1-phone'});
  await b.waitForFunction(()=>CloudSync.isDataReady());
  await S.wait(700);
  await b.evaluate(()=>{CloudSync.ackGmCmds=()=>Promise.resolve();});
  H.sleep(a);
  await a.evaluate(()=>{const db=firebase.firestore(),orig=db.runTransaction;
   db.runTransaction=function(fn){return orig.call(this,async tx=>{
    const set=tx.set.bind(tx);let prepared=false;
    tx.set=(ref,data,...args)=>{if(data.notes==='Правка ждёт'&&!window.localPaused)prepared=true;return set(ref,data,...args);};
    const r=await fn(tx);if(prepared){window.localPaused=true;await new Promise(resolve=>window.releaseLocal=resolve);}return r;
   });};
   document.getElementById('char-notes').value='Правка ждёт';saveLocalStorage(true);
  });
  await a.waitForFunction(()=>window.localPaused===true);
  const c={id:'receipt-race',ts:Date.now(),type:'skill',idx:0,delta:1};
  await gm.evaluate(c=>firebase.firestore().doc('characters/p1').update({gmCmds:firebase.firestore.FieldValue.arrayUnion(c)}),c);
  await S.until('other tab committed but ack delayed',()=>Number(sheet().skills[0])===initial+1&&sheet().gmCmdsApplied?.includes(c.id)&&sheet().gmCmds?.length);
  H.wake(a);await S.wait(800);
  const local=await a.evaluate(()=>Number(document.getElementById('skill-0').dataset.rawVal));
  console.log('Other tab committed skill',sheet().skills[0],'local after receipt with save in flight',local,'expected',initial+1);
  assert.equal(local,initial+1,'confirmed command must not apply again in this tab');
  await a.evaluate(()=>window.releaseLocal());
  await S.until('note and command',()=>sheet().notes==='Правка ждёт'&&Number(sheet().skills[0])===initial+1&&!sheet().gmCmds?.length);
  console.log('PASS server receipt prevents duplicate in-flight application');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
