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
 const initial=Number((await read(char)).skills[0]);
 const command={id:'audit-skill-once',ts:Date.now(),type:'skill',idx:0,delta:1};
 const send=e=>gm.evaluate(([char,e])=>firebase.firestore().doc(char).update({gmCmds:firebase.firestore.FieldValue.arrayUnion(e)}),[char,e]);
 await pc.evaluate(()=>{
  const db=firebase.firestore(),orig=db.runTransaction;
  db.runTransaction=function(fn){return orig.call(this,async tx=>{
   const set=tx.set.bind(tx);let prepared=false;
   tx.set=(ref,data,...args)=>{if(data.gmCmdsApplied?.includes('audit-skill-once'))prepared=true;return set(ref,data,...args);};
   const r=await fn(tx);if(prepared){window.cmdPrepared=true;await new Promise(()=>{});}return r;
  });};
 });
 await send(command);await pc.waitForFunction(()=>window.cmdPrepared);await sleep(400);
 const pre=await read(char);assert.ok(pre.gmCmds.some(e=>e.id===command.id));assert.equal(Number(pre.skills[0]),initial);
 await pc.close();
 const [a,b]=await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
 await Promise.all([a,b].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));await Promise.all([a,b].map(join));
 await until('command committed exactly once',async()=>{const c=await read(char);return Number(c.skills[0])===initial+1&&c.gmCmdsApplied?.includes(command.id)&&!c.gmCmds?.length;});
 await send(command);await until('duplicate cleared',async()=>!(await read(char)).gmCmds?.length);assert.equal(Number((await read(char)).skills[0]),initial+1);
 const fresh={...command,id:'second-skill',ts:Date.now()};
 await send(fresh);await until('second command',async()=>{const c=await read(char);return Number(c.skills[0])===initial+2&&!c.gmCmds?.length;});
 await Promise.all([a,b].map(p=>p.reload()));
 for(const p of [a,b])await p.waitForFunction(n=>CloudSync.isDataReady()&&Number(document.getElementById('skill-0').dataset.rawVal)===n,initial+2);
 assert.deepEqual(errors,[]);
 console.log('OK: команда мастера переживает закрытие до сохранения, две вкладки, повтор ID и отдельная награда, перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
