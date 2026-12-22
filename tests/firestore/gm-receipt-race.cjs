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
 await pc.evaluate(()=>{document.getElementById('char-name').value='Цель обучения';finishCreation();updateAll();saveLocalStorage(true);});
 const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid),char='characters/'+uid,session='sessions/'+code;
 const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
 await until('established character',async()=>(await read(char))?.name==='Цель обучения');
 await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 const join=async p=>{await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');};
 await join(pc);await until('link to session',async()=>(await read(char)).sessionCode===code);
 const initial=Number((await read(char)).skills[0]),b=await open('index.html',id,true);
 await b.waitForFunction(()=>CloudSync.isDataReady());await join(b);
 await b.evaluate(()=>{CloudSync.ackGmCmds=()=>Promise.resolve();});
 // A is temporarily receiving a delayed command stream, but can save its own note.
 await pc.evaluate(()=>{
  const apply=window.applyGmControlledFields;
  window.applyGmControlledFields=data=>apply(data?.gmCmds?.some(c=>c.id==='receipt-race')&&!data.gmCmdsApplied?.includes('receipt-race')?{...data,gmCmds:[]}:data);
  const db=firebase.firestore(),orig=db.runTransaction;
  db.runTransaction=function(fn){return orig.call(this,async tx=>{
   const set=tx.set.bind(tx);let prepared=false;
   tx.set=(ref,data,...args)=>{if(data.notes==='Правка ждёт'&&!window.localPaused)prepared=true;return set(ref,data,...args);};
   const r=await fn(tx);if(prepared){window.localPaused=true;await new Promise(resolve=>window.releaseLocal=resolve);}return r;
  });};
  document.getElementById('char-notes').value='Правка ждёт';saveLocalStorage(true);
 });
 await pc.waitForFunction(()=>window.localPaused===true);
 const command={id:'receipt-race',ts:Date.now(),type:'skill',idx:0,delta:1};
 await gm.evaluate(([char,command])=>firebase.firestore().doc(char).update({gmCmds:firebase.firestore.FieldValue.arrayUnion(command)}),[char,command]);
 await until('other tab committed before ack',async()=>{const c=await read(char);return Number(c.skills[0])===initial+1&&c.gmCmdsApplied?.includes(command.id);});
 await pc.waitForFunction(n=>Number(document.getElementById('skill-0').dataset.rawVal)>=n,initial+1);await sleep(600);
 const local=await pc.evaluate(()=>Number(document.getElementById('skill-0').dataset.rawVal));
 assert.equal(local,initial+1,'confirmed ID must not reapply during in-flight save');
 await pc.evaluate(()=>window.releaseLocal());
 await until('confirmed command and note saved',async()=>{const c=await read(char);return c.notes==='Правка ждёт'&&Number(c.skills[0])===initial+1&&!c.gmCmds?.length;});
 await Promise.all([pc,b].map(p=>p.reload()));
 for(const p of [pc,b])await p.waitForFunction(n=>CloudSync.isDataReady()&&Number(document.getElementById('skill-0').dataset.rawVal)===n,initial+1);
 assert.deepEqual(errors,[]);
 console.log('OK: подтверждённая команда другой вкладки не повторяется при сохранении; заметка и навык после reload');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
