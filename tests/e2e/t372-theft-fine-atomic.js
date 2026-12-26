const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{const {gm,players:[p],code,H}=await S.setupSession({players:[{uid:'p1',name:'Путник',race:'nord'}]});const read=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
try{
 await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await p.evaluate(()=>CloudSync.reportTheftCaught({victim:'Бренуин',what:'кошелёк',fine:25,hold:'Вайтран'}));await S.until('case',()=>read().theftCases?.length===1);const id=read().theftCases[0].id;
 await gm.locator('#theft-fine-'+id).waitFor({state:'attached'});
 const outcome=await gm.evaluate(id=>Promise.all([resolveTheftCase(id,true),resolveTheftCase(id,true)]),id);
 assert.equal(outcome.filter(Boolean).length,1);await S.until('fine once',()=>sheet().crimeState?.bounties?.['Вайтран']?.amount===25&&read().theftCases.length===0);assert.equal(read().combatLog.filter(l=>String(l.text).includes('штраф 25 септимов')).length,1);
 const missing={id:'missing-test',uid:'no-character',name:'Отсутствующий',victim:'Бренуин',what:'кошелёк',fine:30,hold:'Вайтран'};
 await gm.evaluate(([code,c])=>firebase.firestore().doc('sessions/'+code).update({theftCases:[c]}),[code,missing]);await gm.locator('#theft-fine-'+missing.id).waitFor({state:'attached'});
 assert.equal(await gm.evaluate(id=>resolveTheftCase(id,true),missing.id),false);assert.equal(read().theftCases[0].id,missing.id);assert.equal(sheet().crimeState.bounties.Вайтран.amount,25);
 assert.equal(await gm.evaluate(id=>resolveTheftCase(id,false),missing.id),true);assert.equal(read().theftCases.length,0);assert.equal(sheet().crimeState.bounties.Вайтран.amount,25);assert.equal(read().combatLog.filter(l=>String(l.text).includes('отпущен(а) без штрафа')).length,1);
 assert.deepEqual(H.issues,[]);console.log('PASS theft fine, case and log in one transaction, duplicate attempt once, missing character preserves case, dismissal costs nothing');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
