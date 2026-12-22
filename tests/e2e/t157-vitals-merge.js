const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[a],H}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc;
 try {
  await a.evaluate(()=>{finishCreation();updateAll();document.getElementById('cur-hp').value=70;document.getElementById('cur-mp').value=20;saveLocalStorage(true);});
  await S.until('initial hp',()=>Number(sheet().vitals[0])===70);
  const b=await H.openPage('index.html',{uid:'p1',email:'p1@x',displayName:'Бьорн'},{tag:'p1-phone'});
  await b.waitForFunction(()=>CloudSync.isDataReady()&&document.getElementById('cur-hp').value==='70');
  await S.wait(1000);
  H.sleep(a);
  const newMax=await b.evaluate(()=>{const el=document.getElementById('stat-int');el.setAttribute('data-raw-stat',(Number(el.getAttribute('data-raw-stat'))||10)+5);updateAll();saveLocalStorage(true);return Number(document.getElementById('max-mp').value);});
  await S.until('new maximum',()=>Number(sheet().vitals[3])===newMax);
  await a.evaluate(()=>{document.getElementById('cur-hp').value=10;saveLocalStorage(true);});
  H.wake(a);
  await S.until('combined vitals',()=>Number(sheet().vitals[0])===10&&Number(sheet().vitals[3])===newMax);
  for(const p of [a,b])await p.waitForFunction(n=>document.getElementById('cur-hp').value==='10'&&Number(document.getElementById('max-mp').value)===n,newMax);
  H.sleep(a);
  await b.evaluate(()=>{document.getElementById('cur-hp').value=30;saveLocalStorage(true);});
  await S.until('remote hp',()=>Number(sheet().vitals[0])===30);
  await a.evaluate(()=>{document.getElementById('cur-hp').value=15;document.getElementById('cur-mp').value=25;saveLocalStorage(true);});
  H.wake(a);
  await S.until('different mp and conflicting hp',()=>Number(sheet().vitals[0])===30&&Number(sheet().vitals[1])===25&&Number(sheet().vitals[3])===newMax);
  await a.reload();await a.waitForFunction(()=>CloudSync.isDataReady()&&document.getElementById('cur-hp').value==='30'&&document.getElementById('cur-mp').value==='25');
  console.log('PASS independent vitality fields merge; same-index conflict cloud-first');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
