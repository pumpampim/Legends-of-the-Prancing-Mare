'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),id=randomUUID(),open=opener(browser,errors);
 const pc=await open('index.html',id);await pc.waitForFunction(()=>CloudSync.isDataReady());
 await pc.evaluate(()=>{document.getElementById('char-name').value='Цель урона';finishCreation();updateAll();saveLocalStorage(true);});
 await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid),char='characters/'+uid,session='sessions/'+code;
 const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 await pc.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
 await pc.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');
 await sleep(500);
 const before=await read(char),hp=Number(before.vitals[0]),stamp='ward:race-fixture',seq=Number(before.saveSeq)+1;
 await pc.evaluate(([stamp,seq])=>{const db=firebase.firestore(),orig=db.runTransaction;
   db.runTransaction=function(fn){return orig.call(this,async tx=>{
    const set=tx.set.bind(tx);let prepared=false;
    tx.set=(ref,data,...args)=>{if(data.saveBase===seq+':'+stamp&&!window.hpPaused)prepared=true;return set(ref,data,...args);};
    const r=await fn(tx);if(prepared){window.hpPaused=true;await new Promise(resolve=>window.releaseHp=resolve);}return r;
   });};
 },[stamp,seq]);
 await gm.evaluate(([char,stamp,seq])=>firebase.firestore().doc(char).update({saveBy:stamp,saveSeq:seq,saveHash:null}),[char,stamp,seq]);
 await sleep(500);
 await pc.evaluate(()=>{document.getElementById('char-notes').value='Правка во время удара';saveLocalStorage(true);});
 await pc.waitForFunction(()=>window.hpPaused===true);
 assert.equal((await read(char)).saveBy,stamp,'test precondition: same ward version');
 await gm.evaluate(([char,hp,stamp,seq])=>firebase.firestore().doc(char).get().then(d=>{const v=d.data().vitals.slice();v[0]=hp-32;return firebase.firestore().doc(char).update({vitals:v,gmHpDamage:{stamp:seq+':'+stamp,total:32,hp:hp-32}});}),[char,hp,stamp,seq]);
 await pc.evaluate(()=>window.releaseHp());await sleep(1500);
 const actual=await read(char);
 console.log('Same ward stamp: HP',hp,'expected',hp-32,'actual',actual.vitals[0],'note',actual.notes);
 assert.equal(Number(actual.vitals[0]),hp-32);
 assert.equal(actual.notes,'Правка во время удара');
 await pc.reload();await pc.waitForFunction(n=>CloudSync.isDataReady()&&Number(document.getElementById('cur-hp').value)===n,hp-32);
 await pc.evaluate(()=>{document.getElementById('char-notes').value='После удара';saveLocalStorage(true);});
 const deadline=Date.now()+15000;while((await read(char)).notes!=='После удара'){if(Date.now()>deadline)throw Error('note after damage');await sleep(250);}
 assert.equal(Number((await read(char)).vitals[0]),hp-32,'observed damage must not be deducted again');
 assert.deepEqual(errors,[]);
 console.log('PASS ward-stamped damage survives autosave and is not deducted twice');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
