'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),id=randomUUID(),open=opener(browser,errors);
 const a=await open('index.html',id);await a.waitForFunction(()=>CloudSync.isDataReady());
 await a.evaluate(()=>{document.getElementById('char-name').value='Цель слияния';finishCreation();updateAll();document.getElementById('cur-hp').value=70;document.getElementById('cur-mp').value=20;saveLocalStorage(true);});
 await a.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 const uid=await a.evaluate(()=>firebase.auth().currentUser.uid),char='characters/'+uid,session='sessions/'+code;
 const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
 await until('established',async()=>Number((await read(char)).vitals[0])===70);
 const join=async p=>{await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');};
 await join(a);
 const b=await open('index.html',id,true);await b.waitForFunction(()=>CloudSync.isDataReady());await join(b);
 await b.waitForFunction(()=>document.getElementById('cur-hp').value==='70');
 await a.evaluate(()=>{const db=firebase.firestore(),orig=db.runTransaction;
   db.runTransaction=function(fn){return orig.call(this,async tx=>{
    const set=tx.set.bind(tx);let prepared=false;
    tx.set=(ref,data,...args)=>{if(data.notes==='first save in flight'&&!window.hpPaused)prepared=true;return set(ref,data,...args);};
    const r=await fn(tx);if(prepared){window.hpPaused=true;await new Promise(resolve=>window.releaseHp=resolve);}return r;
   });};
   document.getElementById('char-notes').value='first save in flight';saveLocalStorage(true);
 });
 await a.waitForFunction(()=>window.hpPaused===true);
 await a.evaluate(()=>{document.getElementById('cur-hp').value=10;saveLocalStorage(true);});
 const newMax=await b.evaluate(()=>{const el=document.getElementById('stat-int');el.setAttribute('data-raw-stat',(Number(el.getAttribute('data-raw-stat'))||10)+5);updateAll();saveLocalStorage(true);return Number(document.getElementById('max-mp').value);});
 await until('remote max committed',async()=>{const c=await read(char);return Number(c.vitals[0])===70&&Number(c.vitals[3])===newMax;});
 await a.evaluate(()=>window.releaseHp());
 await until('queued local hp saved',async()=>{const v=(await read(char)).vitals;return Number(v[0])===10&&Number(v[3])===newMax;});
 const c=await read(char);
 console.log('After second queued local HP edit',c.vitals,'notes',c.notes,'notice',await a.evaluate(()=>document.getElementById('sync-notice')?.textContent));
 assert.equal(Number(c.vitals[0]),10,'newer queued HP edit must survive merge response');
 assert.equal(Number(c.vitals[3]),newMax);
 assert.equal(c.notes,'first save in flight');
 await a.reload();await a.waitForFunction(n=>CloudSync.isDataReady()&&document.getElementById('cur-hp').value==='10'&&Number(document.getElementById('max-mp').value)===n,newMax);
 assert.deepEqual(errors,[]);
 console.log('PASS queued HP edit survives response to earlier write');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
