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
  const pc=await open('index.html',id);
  await pc.waitForFunction(()=>CloudSync.isDataReady());
  await pc.evaluate(()=>{document.getElementById('char-name').value='Цель спасброска';finishCreation();updateAll();saveLocalStorage(true);});
  await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
  const join=async p=>{await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');};
  await join(pc);
  const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid), char='characters/'+uid,session='sessions/'+code;
  const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
  async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
  await pc.evaluate(()=>{playerQuests.push({id:'resident-one',title:'Помощь',kind:'resident',status:'review'},{id:'guild-a',title:'A',guild:'Гильдия воров',status:'review'},{id:'guild-b',title:'B',guild:'Гильдия воров',status:'review'},{id:'reject',title:'Отказ',kind:'resident',status:'review'});saveLocalStorage(true);});
  const status=async id=>(await read(char)).playerQuests.find(q=>q.id===id)?.status;
  await until('quests saved',async()=>await status('guild-b')==='review');
  await gm.evaluate(char=>firebase.firestore().doc(char).update({guildsData:{'Гильдия воров':{member:true,orders:4}}}),char);
  const gold=Number((await read(char)).gold);
  const send=ds=>gm.evaluate(([session,ds])=>firebase.firestore().doc(session).update({questDecisions:firebase.firestore.FieldValue.arrayUnion(...ds)}),[session,ds]);
  const decision=(questId,id=questId,ok=true)=>({uid,questId,id,ok,ts:123});
  const a=decision('resident-one'),b=decision('guild-a'),c=decision('guild-b');
  await pc.evaluate(()=>{
    const db=firebase.firestore(),orig=db.runTransaction;
    db.runTransaction=function(fn){return orig.call(this,async tx=>{
      const update=tx.update.bind(tx);let prepared=false;
      tx.update=(ref,patch,...args)=>{if(Object.keys(patch).some(k=>k.endsWith('.questDecisionReceipts')))prepared=true;return update(ref,patch,...args);};
      const r=await fn(tx);if(prepared){window.statusPrepared=true;await new Promise(()=>{});}return r;
    });};
  });
  await send([a,b,c]);await pc.waitForFunction(()=>window.statusPrepared===true);
  await pc.close();assert.equal(await status('resident-one'),'review');assert.equal(Number((await read(char)).gold),gold);
  assert.equal((await read(session)).questDecisions.length,3);
  const [p1,p2]=await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
  await Promise.all([p1,p2].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));
  await Promise.all([p1,p2].map(join));
  await until('quest decisions processed',async()=>!(await read(session)).questDecisions.length&&await status('guild-b')==='done');
  let sheet=await read(char);
  assert.equal(sheet.guildsData['Гильдия воров'].orders,6);assert.equal(Number(sheet.gold),gold+500);
  assert.equal(sheet.inventory.filter(i=>i.name.includes('Умелого вора')).length,4);
  await send([a,b,c,{...b,id:'new-id-done'}]);await until('duplicate decisions cleared',async()=>!(await read(session)).questDecisions.length);
  sheet=await read(char);assert.equal(sheet.guildsData['Гильдия воров'].orders,6);assert.equal(Number(sheet.gold),gold+500);
  assert.ok(sheet.inventory.filter(i=>i.name.includes('Умелого вора')).every(i=>i.count===1));
  const reject=decision('reject','reject-old',false);await send([reject]);await until('rejected',async()=>await status('reject')==='active'&&!(await read(session)).questDecisions.length);
  await p1.evaluate(()=>{playerQuests.find(q=>q.id==='reject').status='review';saveLocalStorage(true);});
  await until('review again',async()=>await status('reject')==='review');
  await send([reject]);await until('old rejection cleared',async()=>!(await read(session)).questDecisions.length);assert.equal(await status('reject'),'review');
  await send([decision('reject','reject-new')]);await until('new approval',async()=>await status('reject')==='done');
  await Promise.all([p1,p2].map(p=>p.reload()));
  for(const p of [p1,p2])await p.waitForFunction(n=>CloudSync.isDataReady()&&Number(document.getElementById('char-gold').value)===n&&playerQuests.find(q=>q.id==='guild-b')?.status==='done',gold+500);
  assert.deepEqual(errors,[]);
  console.log('OK: подтверждение квеста, две вкладки, прерванная запись, 2 заказа и один порог, повтор решения, отказ/новое подтверждение');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
