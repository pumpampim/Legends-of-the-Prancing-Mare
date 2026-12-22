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
  const read=path=>gm.evaluate(path=>{
    const db=firebase.firestore();
    return db.runTransaction(async tx=>(await tx.get(db.doc(path))).data());
  },path);
  const send=e=>gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,e]);
  async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
  const slow={id:'slow-one',effectName:'Замедление',name:'Мастер',speed:-10,turnsRemaining:3,fromGm:true};
  const get=async n=>(await read(char)).activeTimedEffects.find(e=>e.effectName===n);
  const deliver=async e=>{
    await send(e);
    let confirmed;
    await until('receipt '+e.id,async()=>{
      confirmed=await gm.evaluate(([session,char,uid])=>{
        const db=firebase.firestore();
        return db.runTransaction(async tx=>{
          const participant=(await tx.get(db.doc(session))).data().participants[uid];
          const sheet=(await tx.get(db.doc(char))).data();
          return {participant,sheet};
        });
      },[session,char,uid]);
      const p=confirmed.participant;
      return !p.pendingStatusEffects?.length&&p.instantEffectReceipts?.includes(e.id);
    });
    return confirmed.sheet;
  };
  await pc.evaluate(()=>{
    const db=firebase.firestore(),orig=db.runTransaction;
    db.runTransaction=function(fn){return orig.call(this,async tx=>{
      const update=tx.update.bind(tx);let prepared=false;
      tx.update=(ref,patch,...args)=>{if(Object.keys(patch).some(k=>k.endsWith('.instantEffectReceipts')))prepared=true;return update(ref,patch,...args);};
      const r=await fn(tx);if(prepared){window.statusPrepared=true;await new Promise(()=>{});}return r;
    });};
  });
  await send(slow);await pc.waitForFunction(()=>window.statusPrepared===true);
  await pc.close();assert.equal(await get(slow.effectName),undefined);
  assert.equal((await read(session)).participants[uid].pendingStatusEffects.length,1);
  const [a,b]=await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));
  await Promise.all([a,b].map(join));
  await until('slow received',async()=>{const p=(await read(session)).participants[uid];return !p.pendingStatusEffects?.length&&(await get(slow.effectName))?.turnsRemaining===3;});
  await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code);await ref.update({sessionTickCounter:firebase.firestore.FieldValue.increment(1)});},code);
  await until('duration two',async()=>(await get(slow.effectName))?.turnsRemaining===2);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>sessionTurnSync.tick===1&&activeTimedEffects.some(e=>e.effectName==='Замедление'&&e.turnsRemaining===2))));
  const duration=sheet=>sheet.activeTimedEffects.find(e=>e.effectName===slow.effectName)?.turnsRemaining;
  assert.equal(duration(await deliver(slow)),2);
  const fresh={...slow,id:'fresh-slow'};assert.equal(duration(await deliver(fresh)),3);
  const buff={id:'buff-one',effectName:'Прирост ХП',name:'Союзник',hp:20,turnsRemaining:5,sustainKey:'test'};
  const before=(await read(char)).vitals.map(Number);
  await deliver(buff);await until('hp max',async()=>Number((await read(char)).vitals[2])===before[2]+20);
  assert.equal(Number((await read(char)).vitals[0]),before[0]+20);
  await deliver(buff);assert.equal(Number((await read(char)).vitals[0]),before[0]+20);
  const remove={id:'remove-one',effectName:buff.effectName,remove:true,sustainKey:'test'};
  await deliver(remove);assert.equal(await get(buff.effectName),undefined);
  await deliver(buff);assert.equal(await get(buff.effectName),undefined);
  await deliver({...buff,id:'buff-new'});assert.ok(await get(buff.effectName));
  await deliver(remove);assert.ok(await get(buff.effectName));
  await Promise.all([a,b].map(p=>p.reload()));
  for(const p of [a,b])await p.waitForFunction(()=>CloudSync.isDataReady()&&activeTimedEffects.some(e=>e.effectName==='Прирост ХП'));
  assert.deepEqual(errors,[]);
  console.log('OK: один статус — остановка до фиксации, две вкладки, длительность, повтор ID, новый бафф, снятие поддержания, перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
