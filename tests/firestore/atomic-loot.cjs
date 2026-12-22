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
  const send=e=>gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,e]);
  async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
  const gold=Number((await read(char)).gold),bread=()=>read(char).then(c=>c.inventory.find(i=>i.name==='Хлеб')?.count||0),baseBread=await bread();
  const loot={gold:75,items:[{name:'Хлеб',qty:2,weight:0.5,category:'Еда'}]};
  const dg={name:'Тест',items:[{id:'one',label:'Сундук',...loot},{id:'two',label:'Второй сундук',...loot}],lootTaken:[]};
  const enemies=[{id:'live',name:'Живой',curHp:100,maxHp:100,corpseLoot:loot},{id:'corpse',name:'Труп',curHp:0,maxHp:100,corpseLoot:loot},{id:'gmloot',name:'Труп 2',curHp:0,maxHp:100,corpseLoot:loot,killedBy:uid}];
  await gm.evaluate(([session,dg,enemies])=>firebase.firestore().doc(session).update({currentDungeon:dg,enemies}),[session,dg,enemies]);
  await pc.evaluate(()=>{
    const db=firebase.firestore(),orig=db.runTransaction;
    db.runTransaction=function(fn){return orig.call(this,async tx=>{
      const update=tx.update.bind(tx);let prepared=false;
      tx.update=(ref,patch,...args)=>{if(Object.keys(patch).includes('currentDungeon.lootTaken'))prepared=true;return update(ref,patch,...args);};
      const r=await fn(tx);if(prepared){window.lootPrepared=true;await new Promise(()=>{});}return r;
    });};CloudSync.takeFromDungeon('one').catch(()=>{});
  });
  await pc.waitForFunction(()=>window.lootPrepared);await pc.close();
  assert.ok(!(await read(session)).currentDungeon.lootTaken.includes('one'));assert.equal(Number((await read(char)).gold),gold);
  const [a,b]=await Promise.all([open('index.html',id,true),open('index.html',id,true)]);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));
  await Promise.all([a,b].map(join));
  const results=await Promise.all([a,b].map(p=>p.evaluate(async()=>{try{await CloudSync.takeFromDungeon('one');return 'ok';}catch(e){return e.message;}})));
  assert.equal(results.filter(x=>x==='ok').length,1);assert.equal(Number((await read(char)).gold),gold+75);assert.equal(await bread(),baseBread+2);
  await a.evaluate(()=>{const fn=CloudSync.takeFromDungeon;CloudSync.takeFromDungeon=id=>fn(id).then(r=>{window.lootClaimed=true;return new Promise(()=>{});});CloudSync.takeFromDungeon('two');});
  await a.waitForFunction(()=>window.lootClaimed);await a.close();
  assert.equal(Number((await read(char)).gold),gold+150);assert.equal(await bread(),baseBread+4);
  const live=await b.evaluate(async()=>{try{await CloudSync.lootCorpseForSelf('live');return 'ok';}catch(e){return e.message;}});
  assert.match(live,/жив/);
  await b.evaluate(()=>CloudSync.lootCorpseForSelf('corpse'));assert.equal(Number((await read(char)).gold),gold+225);
  await gm.waitForFunction(()=>document.getElementById('gm-enemies-list').innerHTML.includes('gmloot'));
  await gm.evaluate(()=>{lootCorpse('gmloot');lootCorpse('gmloot');});
  await until('gm loot once',async()=>Number((await read(char)).gold)===gold+300&&(await read(session)).enemies.find(e=>e.id==='gmloot').looted);
  await sleep(500);assert.equal(Number((await read(char)).gold),gold+300);assert.equal(await bread(),baseBread+8);
  await b.reload();await b.waitForFunction(n=>CloudSync.isDataReady()&&Number(document.getElementById('char-gold').value)===n,gold+300);
  assert.deepEqual(errors,[]);
  console.log('OK: атомарный обыск до/после фиксации, две вкладки, живой враг отказ, мастер двойной клик, перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
