'use strict';
// Actual production client + deployed-rule candidate in isolated Firebase emulator.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],open=opener(browser,errors),gm=await open('gm.html',randomUUID());
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>{document.getElementById('gm-world-mode').value='individual';createSession();});
 await gm.waitForFunction(()=>window.GmBridge?.data()?.worldMode==='individual'&&document.getElementById('merchant-hold-select').options.length>1);
 const code=await gm.evaluate(()=>GmBridge.code());
 const profiles=await gm.evaluate(()=>MareNpcServices.profiles().filter(p=>p.cityId&&!p.conditional));
 assert.ok(profiles.length>=100);const holds=[...new Set(profiles.map(p=>p.hold))];assert.equal(holds.length,10);
 for(const hold of holds){
  const result=await gm.evaluate(async h=>{document.getElementById('merchant-hold-select').value=h;renderMerchantTypeSelect();await openHoldMerchants();return document.getElementById('merchant-gen-result').textContent;},hold);
  console.log(hold,result);assert(!result.includes('Пропущено:'),result);assert(!/permission|прав доступа/i.test(result),result);
 }
 const dir=await gm.evaluate(async code=>(await firebase.firestore().doc('sessions/'+code).get({source:'server'})).data().merchantDirectory,code);
 assert.equal(Object.keys(dir).length,profiles.length);
 const proof=await gm.evaluate(async code=>(await firebase.firestore().collection('sessions/'+code+'/npcMerchantStocks').get({source:'server'})).docs.map(d=>({id:d.id,gold:d.data().gold,n:d.data().items.length})),code);
 assert.equal(proof.length,profiles.length);assert(proof.every(p=>p.n>0&&Number.isSafeInteger(p.gold)&&p.gold>=0));assert.deepEqual(errors,[]);
 console.log('PASS real rules: '+proof.length+' merchants across all 10 holds; no permissions errors and complete directory');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
