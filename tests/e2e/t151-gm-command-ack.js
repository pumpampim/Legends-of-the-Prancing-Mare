const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc;
 try {
  await pc.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const initial=Number(sheet().skills[0]);
  await pc.evaluate(()=>{
   const db=firebase.firestore(),orig=db.runTransaction;
   db.runTransaction=function(fn){return orig.call(this,async tx=>{
    const set=tx.set.bind(tx);let prepared=false;
    tx.set=(ref,data,...args)=>{if(data.gmCmdsApplied?.includes('audit-skill-once'))prepared=true;return set(ref,data,...args);};
    const r=await fn(tx);if(prepared){window.cmdPrepared=true;await new Promise(()=>{});}return r;
   });};
  });
  const command={id:'audit-skill-once',ts:Date.now(),type:'skill',idx:0,delta:1};
  await gm.evaluate(e=>firebase.firestore().doc('characters/p1').update({gmCmds:firebase.firestore.FieldValue.arrayUnion(e)}),command);
  await pc.waitForFunction(()=>window.cmdPrepared);
  await S.wait(700);
  const pending=(sheet().gmCmds||[]).some(e=>e.id===command.id);
  console.log('Command still queued before character commit:',pending,'raw skill',sheet().skills[0]);
  assert.ok(pending);assert.equal(Number(sheet().skills[0]),initial);
  const ctx=pc.context();await pc.close();
  const next=await ctx.newPage();next.on('dialog',d=>d.accept());await next.goto('http://localhost:'+process.env.PORT+'/index.html');await next.waitForFunction(()=>CloudSync.isDataReady());
  await S.until('command committed after reopening',()=>Number(sheet().skills[0])===initial+1&&!(sheet().gmCmds||[]).length);
  assert.ok(sheet().gmCmdsApplied.includes(command.id));
  await gm.evaluate(e=>firebase.firestore().doc('characters/p1').update({gmCmds:firebase.firestore.FieldValue.arrayUnion(e)}),command);
  await S.until('duplicate cleared',()=>!(sheet().gmCmds||[]).length);
  assert.equal(Number(sheet().skills[0]),initial+1);
  console.log('PASS command survives closed tab, persisted receipt, duplicate rejected');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
