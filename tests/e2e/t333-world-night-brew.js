const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc,party=()=>H.store['sessions/'+code].doc;
 try{
  // Opt into individual world for this synthetic, otherwise untouched party.
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({worldMode:'individual',cityAssignments:{},gameDayCounter:0,clockMinute:1430,timePeriod:'Ночь'}),code);
  await S.until('calendar initialized',()=>sheet().worldCalendar?.counter===0);
  const ingredients=['Белянка','Вересковое сердце','Ветка чертополоха'];
  await p.evaluate(ns=>{for(const n of ns)addToInventory(n,n,3,.1,'Ингредиенты для алхимии');craftQueue=[{id:'world-queue-one',type:'alchemy',params:{ingredients:ns,mode:'potion'},status:'queued'}];saveLocalStorage(true);},ingredients);
  await S.until('queued',()=>sheet().craftQueue?.length===1);
  const second=await H.openPage('index.html',{uid:'p1',displayName:'Бьорн'},{tag:'night-brew-second-tab'});
  await second.waitForFunction(()=>CloudSync.isDataReady());
  await second.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
  await second.waitForFunction(()=>CloudSync.getSessionData()?.worldMode==='individual');
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({gameDayCounter:1,clockMinute:10,timePeriod:'Ночь'}),code);
  await S.until('one queued brew committed',()=>sheet().worldCalendar?.counter===1&&sheet().craftQueue?.length===0&&sheet().gmCmdsApplied?.includes('world-night-'+code+'-1')&&!sheet().gmCmds?.length);
  assert.deepEqual(ingredients.map(n=>sheet().inventory.find(i=>i.name===n).count),[2,2,2]);assert.equal(sheet().inventory.filter(i=>i.craftKind==='alch').reduce((n,i)=>n+i.count,0),1);
  await p.reload();await p.waitForFunction(()=>CloudSync.isDataReady()&&craftQueue.length===0);assert.deepEqual(ingredients.map(n=>sheet().inventory.find(i=>i.name===n).count),[2,2,2]);assert.deepEqual(H.issues,[]);
  console.log('PASS new shared night processes captured alchemy queue once, two clients, preserved original brewing mechanics');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
