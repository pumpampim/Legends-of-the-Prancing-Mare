'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],open=opener(browser,errors);
 const gm=await open('gm.html');await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),path='sessions/'+code;
 const read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const ready=p=>p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');
 async function join(name,login){
  const p=await open('index.html',login);await p.waitForFunction(()=>CloudSync.isDataReady());
  await p.evaluate(name=>{document.getElementById('char-name').value=name;finishCreation();document.getElementById('char-gold').value=100;updateAll();saveLocalStorage(true);},name);
  await p.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await ready(p);return p;
 }
 const login=randomUUID(),p1=await join('Передающий',login),p2=await join('Получатель',randomUUID()),uid1=await p1.evaluate(()=>firebase.auth().currentUser.uid),uid2=await p2.evaluate(()=>firebase.auth().currentUser.uid);
 const char1='characters/'+uid1,char2='characters/'+uid2;
 const itemId=await p1.evaluate(()=>{addToInventory('test-real-scene-ingot','Железный слиток',3,1,'Материалы','',{});saveLocalStorage(true);return playerInventory.find(i=>i.name==='Железный слиток').itemId;});
 await p1.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 const wait=async(label,check)=>{const end=Date.now()+25000;for(;;){if(await check())return;if(Date.now()>end)assert.fail(label);await new Promise(r=>setTimeout(r,200));}};
 const qty=(s)=>(s.inventory||[]).filter(i=>i.name==='Железный слиток').reduce((a,b)=>a+b.count,0);
 await wait('initial inventory',async()=>qty(await read(char1))===3);
 // Use existing authoritative battle scene state with three known free cells.
 const positions={from:{kind:'p',ref:uid1,x:4,y:4,size:1},near:{kind:'p',ref:uid2,x:5,y:4,size:1},far:{kind:'p',ref:uid2,x:10,y:4,size:1}};
 await gm.evaluate(async ([path,pos,uid1,uid2])=>{const tokens={};tokens[GridCore.tokenKey('p',uid1)]=pos.from;tokens[GridCore.tokenKey('p',uid2)]=pos.near;await firebase.firestore().doc(path).update({sceneControl:{enabled:true,id:'trade-real',rev:1,templateId:'demo-whiterun',activeUid:uid1,fog:false},grid:{w:20,h:20,cells:{},tokens,runes:{},zones:{}}});},[path,positions,uid1,uid2]);
 await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.id==='trade-real'&&CloudSync.sceneSnapshot()?.pos);await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.id==='trade-real'&&CloudSync.sceneSnapshot()?.pos);
 const offer='t-scene-real-near';
 await p1.evaluate(async ([id,to,itemId])=>{const v=CloudSync.sceneSnapshot();return CloudSync.createTrade(id,{id,from:firebase.auth().currentUser.uid,fromName:'Передающий',to,toName:'Получатель',give:{items:[{itemId,count:2,name:'Железный слиток'}],gold:10},want:{gold:20,note:''},status:'pending',ts:Date.now(),sceneTrade:true,sceneControlId:v.id,sceneControlRev:v.rev,sceneId:v.templateId});},[offer,uid2,itemId]);
 await wait('escrow',async()=>{const s=await read(char1);return s.gold===90&&qty(s)===1&&(await read(path)).trades?.[offer]?.status==='pending';});
 // GM moves the recipient away on the server. Acceptance is rejected by
 // the transaction even if the client projection has not been refreshed.
 const place=pos=>gm.evaluate(([path,uid,pos])=>firebase.firestore().doc(path).update({['grid.tokens.'+GridCore.tokenKey('p',uid)]:pos}),[path,uid2,pos]);
 await place(positions.far);
 const away=await p2.evaluate(async id=>{try{await CloudSync.respondTrade(id,['pending'],'accepted');return 'accepted';}catch(e){return e.message;}},offer);
 assert.match(away,/5 футов/);assert.equal((await read(path)).trades[offer].status,'pending');assert.equal((await read(char2)).gold,100);
 // Sender leaves, recipient approaches and accepts. Reconnecting applies
 // the original settlement receipt, with no second credit or debit.
 await p1.close();
 await place(positions.near);
 await p2.evaluate(id=>CloudSync.respondTrade(id,['pending'],'accepted'),offer);
 await wait('recipient paid once',async()=>{const s=await read(char2);return s.gold===90&&qty(s)===2;});
 const returning=await open('index.html',login,true);await returning.waitForFunction(()=>CloudSync.isDataReady());await returning.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await ready(returning);
 await wait('sender settled after reconnect',async()=>{const s=await read(char1);return s.gold===110&&qty(s)===1;});
 assert.equal((await read(char2)).gold,90);assert.equal(qty(await read(char2)),2);
 await p2.evaluate(id=>CloudSync.settleTrade(id),offer);
 await returning.evaluate(async ([id,to,itemId])=>{const v=CloudSync.sceneSnapshot();return CloudSync.createTrade(id,{id,from:firebase.auth().currentUser.uid,fromName:'Передающий',to,toName:'Получатель',give:{items:[{itemId,count:2,name:'Железный слиток'}],gold:10},want:{gold:20,note:''},status:'pending',ts:Date.now(),sceneTrade:true,sceneControlId:v.id,sceneControlRev:v.rev,sceneId:v.templateId});},[offer,uid2,itemId]);
 assert.equal((await read(char1)).gold,110);assert.equal(qty(await read(char1)),1);assert.equal((await read(path)).trades?.[offer]?.status==='pending',false);
 assert.equal((await read(path)).combatLog.filter(m=>m.id==='scene-trade-'+offer).length,1);
 assert.equal((await read(char2)).gold,90);assert.equal(qty(await read(char2)),2);
 // A legacy-sheet offer is visible and actionable on the new map.
 const legacy='t-legacy-cross-mode',legacyOffer=(id,to)=>returning.evaluate(async([id,to])=>{try{return await CloudSync.createTrade(id,{id,from:firebase.auth().currentUser.uid,fromName:'Передающий',to,toName:'Получатель',give:{items:[],gold:5},want:{gold:0,note:'Старый лист'},status:'pending',ts:Date.now()});}catch(e){return e.message;}},[id,to]);
 await place(positions.far);assert.match(await legacyOffer('t-legacy-far',uid2),/5 футов/);assert.equal((await read(char1)).gold,110);
 await place(positions.near);assert.equal(await legacyOffer(legacy,uid2),true);await wait('legacy escrow',async()=>(await read(char1)).gold===105);
 await place(positions.far);assert.match(await p2.evaluate(async id=>{try{await CloudSync.respondTrade(id,['pending'],'accepted');return 'accepted';}catch(e){return e.message;}},legacy),/5 футов/);assert.equal((await read(char2)).gold,90);
 await place(positions.near);await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos?.x===5);
 await p2.locator('#scene-entry').click();const f=p2.frameLocator('#scene-frame');await f.locator('[data-action=inventory]').click();await f.getByRole('button',{name:'Обмен',exact:true}).click();
 await f.getByRole('button',{name:'Принять',exact:true}).click();
 // The two recipients may settle and remove the finished offer before the
 // polling read sees its transient accepted status. Check durable balances
 // and final cleanup instead; never accept an absent offer alone as proof.
 await wait('legacy offer settled from map',async()=>(await read(char2)).gold===95&&(await read(char1)).gold===105&&!(await read(path)).trades?.[legacy]);
 await assert.rejects(p2.evaluate(id=>CloudSync.respondTrade(id,['pending'],'accepted'),legacy),/закрыто/);
 await Promise.all([returning.reload(),p2.reload()]);await Promise.all([ready(returning),ready(p2)]);
 assert.equal((await read(char1)).gold,105);assert.equal((await read(char2)).gold,95);assert.equal(qty(await read(char1)),1);assert.equal(qty(await read(char2)),2);
 assert.deepEqual(errors,[]);
 console.log('OK: real Firestore scene trade — server-fresh distance rejection, escrow, offline sender reconnect, exact settlement');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
