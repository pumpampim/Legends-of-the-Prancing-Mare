'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),open=opener(browser,errors);
 const p=await open('index.html'),q=await open('index.html');
 for(const pc of [p,q]){
  await pc.waitForFunction(()=>CloudSync.isDataReady());
  await pc.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
  await pc.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');
 }
 const uid=await Promise.all([p,q].map(pc=>pc.evaluate(()=>firebase.auth().currentUser.uid)));
 const ref='sessions/'+code,read=()=>gm.evaluate(async r=>(await firebase.firestore().doc(r).get({source:'server'})).data(),ref);
 await gm.evaluate(([ref,uid])=>{const tokens={};uid.forEach((id,i)=>tokens[GridCore.tokenKey('p',id)]={kind:'p',ref:id,x:4,y:5+i,size:1});
  tokens.e_foe={kind:'e',ref:'foe',x:6,y:5,size:1};tokens.e_hidden={kind:'e',ref:'hidden',x:17,y:17,size:1};
  return firebase.firestore().doc(ref).update({sceneControl:{id:'emulator-fx-1',enabled:true,mode:'combat',activeUid:uid[0],templateId:'',fog:true,visionFt:15,rev:1},grid:{w:20,h:20,cells:{},tokens,runes:{},zones:{}},enemies:[{id:'foe',name:'Бандит',curHp:100,maxHp:100},{id:'hidden',name:'Скрытый враг',curHp:100,maxHp:100}]});
 },[ref,uid]);
 for(const pc of [p,q]){await pc.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens.some(t=>t.key==='e_foe'));await pc.locator('#scene-entry').click();await pc.frameLocator('#scene-frame').locator('.cell.current').waitFor();}
 const f=q.frameLocator('#scene-frame');assert.equal(await f.locator('[data-combat-fx]').count(),0);
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('foe',20,'Игрок','Подтверждённое пламя','fire',0));
 await f.locator('[data-combat-fx=fire]').waitFor({state:'attached'});
 const d=await read();assert.equal(d.enemies[0].curHp,80);const entry=d.combatLog.find(x=>x.text==='Подтверждённое пламя');assert.deepEqual(entry.fx,{scene:'emulator-fx-1',from:await gm.evaluate(uid=>GridCore.tokenKey('p',uid),uid[0]),to:'e_foe',kind:'fire',amount:20});
 await p.evaluate(()=>CloudSync.applyDamageToEnemy('hidden',10,'Игрок','Проверка скрытой цели','shock',0));
 await q.waitForFunction(()=>CloudSync.getSessionData()?.enemies.find(e=>e.id==='hidden')?.curHp===90);
 assert.ok(!(await q.evaluate(()=>CloudSync.sceneSnapshot().combatFx.events)).some(x=>x.kind==='shock'));assert.equal(await f.locator('[data-combat-fx=shock]').count(),0);
 await q.reload();await q.waitForFunction(()=>CloudSync.sceneSnapshot()?.tokens.some(t=>t.key==='e_foe'));await q.locator('#scene-entry').click();await f.locator('.cell.current').waitFor();assert.equal(await f.locator('[data-combat-fx]').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS real Firebase committed impact, exact HP, two clients, hidden target excluded, no replay');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
