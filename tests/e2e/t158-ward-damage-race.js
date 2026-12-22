const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc;
 try {
  await pc.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await S.wait(800);
  const hp=Number(sheet().vitals[0]),stamp='ward:race-fixture',seq=Number(sheet().saveSeq)+1;
  await pc.evaluate(([stamp,seq])=>{const db=firebase.firestore(),orig=db.runTransaction;
   db.runTransaction=function(fn){return orig.call(this,async tx=>{
    const set=tx.set.bind(tx);let prepared=false;
    tx.set=(ref,data,...args)=>{if(data.saveBase===seq+':'+stamp&&!window.hpPaused)prepared=true;return set(ref,data,...args);};
    const r=await fn(tx);if(prepared){window.hpPaused=true;await new Promise(resolve=>window.releaseHp=resolve);}return r;
   });};
  },[stamp,seq]);
  await gm.evaluate(([stamp,seq])=>firebase.firestore().doc('characters/p1').update({saveBy:stamp,saveSeq:seq,saveHash:null}),[stamp,seq]);
  await S.wait(500);
  await pc.evaluate(()=>{document.getElementById('char-notes').value='Правка во время удара';saveLocalStorage(true);});
  await pc.waitForFunction(()=>window.hpPaused===true);
  assert.equal(sheet().saveBy,stamp);
  H.sleep(pc);
  await gm.evaluate(([hp,stamp,seq])=>firebase.firestore().doc('characters/p1').get().then(d=>{const v=d.data().vitals.slice();v[0]=hp-32;return firebase.firestore().doc('characters/p1').update({vitals:v,gmHpDamage:{stamp:seq+':'+stamp,total:32,hp:hp-32}});}),[hp,stamp,seq]);
  await pc.evaluate(()=>window.releaseHp());
  await S.wait(1500);
  console.log('Same ward stamp: HP',hp,'expected',hp-32,'actual',sheet().vitals[0],'note',sheet().notes);
  assert.equal(Number(sheet().vitals[0]),hp-32);
  H.wake(pc);await S.until('note saved',()=>sheet().notes==='Правка во время удара');
  assert.equal(Number(sheet().vitals[0]),hp-32);
  await pc.reload();await pc.waitForFunction(n=>CloudSync.isDataReady()&&Number(document.getElementById('cur-hp').value)===n,hp-32);
  console.log('PASS ward-stamped damage survives autosave with missed snapshots');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
