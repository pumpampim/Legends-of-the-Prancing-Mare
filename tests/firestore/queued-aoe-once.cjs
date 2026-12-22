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
 const pc=await open('index.html',id);await pc.waitForFunction(()=>CloudSync.isDataReady());
 await pc.evaluate(()=>{document.getElementById('char-name').value='Цель зоны';finishCreation();updateAll();document.getElementById('cur-hp').value=50;document.getElementById('cur-mp').value=10;saveLocalStorage(true);});
 const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid),char='characters/'+uid,session='sessions/'+code;
 const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 const queue=async()=>((await read(session)).participants[uid]?.pendingStatusEffects||[]);
 const send=e=>gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,e]);
 async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
 await until('HP prepared',async()=>Number((await read(char))?.vitals?.[0])===50);
 const join=async p=>{await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');};
 await join(pc);
 // A closed window before transaction commits leaves the damage intact in the queue.
 await pc.evaluate(()=>{
  const db=firebase.firestore(),orig=db.runTransaction;
  db.runTransaction=function(fn){return orig.call(this,async tx=>{
   const update=tx.update.bind(tx);let prepared=false;
   tx.update=(ref,patch,...args)=>{if(Object.keys(patch).some(k=>k.endsWith('.instantEffectReceipts')))prepared=true;return update(ref,patch,...args);};
   const r=await fn(tx);if(prepared){window.aoePrepared=true;await new Promise(()=>{});}return r;
  });};
 });
 const e={id:'aoe-real-once',cmd:'aoeHit',dmg:10,dmgType:'physical',from:'Проверка руны'};
 await send(e);await pc.waitForFunction(()=>window.aoePrepared);
 await pc.close();assert.equal(Number((await read(char)).vitals[0]),50);assert.equal((await queue()).length,1);
 const [a,b]=await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
 await Promise.all([a,b].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));await Promise.all([a,b].map(join));
 await until('single committed area hit',async()=>Number((await read(char)).vitals[0])===40&&!(await queue()).length);
 await send(e);await until('duplicate cleared',async()=>!(await queue()).length);
 assert.equal(Number((await read(char)).vitals[0]),40);assert.equal((await read(session)).combatLog.filter(l=>l.id==='aoe:'+e.id).length,1);
 await b.close();await a.reload();await a.waitForFunction(()=>CloudSync.isDataReady()&&document.getElementById('cur-hp').value==='40');
 await a.evaluate(()=>{activeTimedEffects.push({id:'aoe-ward',effectName:'Оберег',name:'Оберег',ward:{left:50,absorb:50,manaGainPct:25},turnsRemaining:5});document.getElementById('cur-mp').value=10;saveLocalStorage(true);});
 await until('ward committed',async()=>(await read(char)).activeTimedEffects.some(e=>e.ward?.left===50));
 const w={id:'aoe-real-ward',cmd:'aoeHit',dmg:40,dmgType:'shock',from:'Молния'};
 await send(w);await until('ward and MP',async()=>{const c=await read(char);return Number(c.vitals[0])===40&&Number(c.vitals[1])===20&&c.activeTimedEffects.some(e=>e.ward?.left===10)&&!(await queue()).length;});
 await send(w);await until('ward duplicate',async()=>!(await queue()).length);
 assert.equal((await read(char)).activeTimedEffects.find(e=>e.ward).ward.left,10);
 assert.deepEqual(errors,[]);
 console.log('OK: площадной урон, закрытие до фиксации, две вкладки, один урон, повтор ID, перезагрузка, оберег/мана атомарно');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
