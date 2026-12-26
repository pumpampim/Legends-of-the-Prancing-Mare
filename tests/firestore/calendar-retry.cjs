'use strict';
const assert=require('node:assert/strict');const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],open=opener(browser,errors),gm=await open('gm.html');await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>{document.getElementById('gm-world-mode').value='individual';createSession();});
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),path='sessions/'+code;
 const read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const a=await open('index.html');await a.waitForFunction(()=>CloudSync.isDataReady());await a.evaluate(()=>{document.getElementById('char-name').value='Дата';finishCreation();updateAll();saveLocalStorage(true);});await a.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));await a.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await a.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');
 const uid=await a.evaluate(()=>firebase.auth().currentUser.uid);
 await gm.evaluate(path=>firebase.firestore().doc(path).update({gameDayCounter:0,clockMinute:1430,timePeriod:'Ночь',partyDateAnchor:{counter:0,year:201,month:11,date:30}}),path);
 await a.waitForFunction(()=>gameDayNum===30&&gameMonth===11);
 const anchored=await read('characters/'+uid);assert.equal(JSON.parse(anchored.worldCalendar.anchorSig).date,30);assert.equal(anchored.worldCalendar.counter,0);
 await a.evaluate(()=>{const db=firebase.firestore(),original=db.runTransaction.bind(db);window.calendarContention=0;db.runTransaction=fn=>{if(fn.toString().includes('MareCalendar.plan')&&window.calendarContention<1){window.calendarContention++;const e=new Error('Synthetic final SDK contention');e.code='aborted';return Promise.reject(e);}return original(fn);};});
 await gm.evaluate(path=>firebase.firestore().doc(path).update({gameDayCounter:1,clockMinute:5,timePeriod:'Ночь'}),path);
 await a.waitForFunction(()=>gameDayNum===1&&gameYear===202);
 const sheet=await read('characters/'+uid);assert.equal(sheet.worldCalendar.counter,1);assert.equal(Number(sheet.gameMonth),0);assert.equal(await a.evaluate(()=>calendarContention),1);
 await a.reload();await a.waitForFunction(()=>CloudSync.isDataReady()&&gameDayNum===1&&gameYear===202);assert.equal((await read('characters/'+uid)).worldCalendar.counter,1);assert.deepEqual(errors,[]);
 console.log('OK real Firestore calendar recover after injected SDK aborted, fresh transaction and reload once');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
