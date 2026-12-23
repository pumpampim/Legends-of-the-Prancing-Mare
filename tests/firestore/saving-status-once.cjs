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
  await pc.evaluate(()=>{
    document.getElementById('char-name').value='Цель спасброска';
    finishCreation();
    document.getElementById('stat-wis').setAttribute('data-raw-stat','12');
    updateAll();
    saveLocalStorage(true);
  });
  await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
  const join=async p=>{await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');};
  await join(pc);
  const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid), char='characters/'+uid,session='sessions/'+code;
  const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
  const send=e=>gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,e]);
  async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
  const status={id:'save-one',effectName:'Паралич',name:'Мастер',description:'Спасбросок',turnsRemaining:3,save:{stat:'con',dc:100},fromGm:true};
  await pc.evaluate(()=>{
    const db=firebase.firestore(),orig=db.runTransaction;
    db.runTransaction=function(fn){return orig.call(this,async tx=>{
      const update=tx.update.bind(tx);let prepared=false;
      tx.update=(ref,patch,...args)=>{if(Object.keys(patch).some(k=>k.endsWith('.instantEffectReceipts')))prepared=true;return update(ref,patch,...args);};
      const r=await fn(tx);if(prepared){window.statusPrepared=true;await new Promise(()=>{});}return r;
    });};
  });
  await send(status);await pc.waitForFunction(()=>window.statusPrepared===true);
  await pc.close();
  assert.ok(!(await read(char)).activeTimedEffects.some(e=>e.effectName==='Паралич'));
  assert.equal((await read(session)).participants[uid].pendingStatusEffects.length,1);
  const [a,b]=await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));
  await Promise.all([a,b].map(join));
  await until('one committed save and status',async()=>{
    const [c,s]=await Promise.all([read(char),read(session)]);
    return c.activeTimedEffects.filter(e=>e.effectName==='Паралич').length===1 && s.combatLog.filter(l=>l.id===status.id).length===1 && !(s.participants[uid].pendingStatusEffects||[]).length;
  });
  await send(status);
  await until('replay cleared',async()=>!(await read(session)).participants[uid].pendingStatusEffects?.length);
  assert.equal((await read(session)).combatLog.filter(l=>l.id===status.id).length,1);
  // При СЛ 1 даже минимальный d20 гарантирует успех только с неотрицательным модификатором.
  assert.ok(Number((await read(char)).effectiveStats.wis)>=10,'У контрольной цели неотрицательный модификатор Мудрости');
  const success={...status,id:'save-success',effectName:'Страх',save:{stat:'wis',dc:1}};
  await send(success);
  await until('successful save logged',async()=>(await read(session)).combatLog.some(l=>l.id===success.id));
  const successfulLogs=(await read(session)).combatLog.filter(l=>l.id===success.id);
  assert.equal(successfulLogs.length,1);
  assert.match(successfulLogs[0].text,/ — устоял\(а\)\.$/);
  assert.ok(!(await read(char)).activeTimedEffects.some(e=>e.effectName==='Страх'));
  await Promise.all([a,b].map(p=>p.reload()));
  for(const p of [a,b])await p.waitForFunction(()=>CloudSync.isDataReady()&&activeTimedEffects.some(e=>e.effectName==='Паралич')&&!activeTimedEffects.some(e=>e.effectName==='Страх'));
  assert.deepEqual(errors,[]);
  console.log('OK: один спасбросок — остановка до фиксации, две вкладки, повтор ID, успешный и неуспешный бросок, перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
