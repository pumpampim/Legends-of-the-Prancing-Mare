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
 await pc.evaluate(()=>{document.getElementById('char-name').value='Цель концентрации';finishCreation();updateAll();saveLocalStorage(true);});
 const initialUid=await pc.evaluate(()=>firebase.auth().currentUser.uid),initialPath='characters/'+initialUid;
 const initialDeadline=Date.now()+25000;
 for(;;){const d=await gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),initialPath);if(d?.name==='Цель концентрации'&&d?.creationState?.locked!==false)break;if(Date.now()>initialDeadline)throw Error('character not established');await sleep(250);}
 await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 const indices=await pc.evaluate(()=>{

  addToInventory('Железная кираса','Железная кираса',1,5,'Тяжелая броня','',{slot:'chest',armorType:'heavy',armorValue:20});
  addToInventory('Кожаные сапоги','Кожаные сапоги',1,2,'Легкая броня','',{slot:'boots',armorType:'light',armorValue:10});
  applyItemToSlot(playerInventory.find(x=>x.itemId==='Железная кираса'),'chest');applyItemToSlot(playerInventory.find(x=>x.itemId==='Кожаные сапоги'),'boots');
  activeTimedEffects.push({id:'conc-test',name:'Концентрация',effectName:'Концентрация',concentration:true,concSchool:'alter',concTier:1,concSpell:'Тестовая концентрация',turnsRemaining:5});
  const ids=['Тяжелая броня','Легкая броня'].map(n=>skillNames.indexOf(n));for(const i of ids)skillProgress[i]=0;updateAll();saveLocalStorage(true);return ids;
 });
 const preparedUid=await pc.evaluate(()=>firebase.auth().currentUser.uid),preparedPath='characters/'+preparedUid;
 const preparedDeadline=Date.now()+25000;
 for(;;){
   const d=await gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),preparedPath);
   if(d?.equippedSlots?.chest==='Железная кираса'&&d?.equippedSlots?.boots==='Кожаные сапоги'&&d.activeTimedEffects?.some(e=>e.id==='conc-test'))break;
   if(Date.now()>preparedDeadline)throw Error('fixture not committed before combat '+JSON.stringify({equip:d?.equippedSlots,inventory:d?.inventory}));
   await sleep(250);
 }
 await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 const join=async p=>{await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');};
 await join(pc);
 const joined=await gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),preparedPath);assert.equal(joined.equippedSlots.chest,'Железная кираса','prepared gear remains equipped after joining');
 const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid),char='characters/'+uid,session='sessions/'+code;
 const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 const queue=async()=>((await read(session)).participants[uid].pendingStatusEffects||[]);
 await gm.evaluate(char=>{window.damageTimeline=[];firebase.firestore().doc(char).onSnapshot(doc=>{const c=doc.data();if(c)window.damageTimeline.push({seq:c.saveSeq,by:c.saveBy,progress:c.skillProgress,inventory:c.inventory?.map(i=>[i.itemId,i.armorType]),equip:c.equippedSlots,hash:c.saveHash});});},char);
 async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d){const c=await read(char),s=await read(session);console.log("TIMELINE",JSON.stringify(await gm.evaluate(()=>window.damageTimeline)));console.log("DEBUG",JSON.stringify({inventory:c.inventory,equip:c.equippedSlots,skills:c.skills,progress:c.skillProgress,level:c.levelUpProgress,effects:c.activeTimedEffects,saveBy:c.saveBy,queue:s.participants[uid].pendingStatusEffects,logs:s.combatLog?.slice(-10),errors}));throw Error(label);}await sleep(250);}}
 await gm.evaluate(session=>firebase.firestore().doc(session).update({enemies:[{id:'m',name:'Враг',curHp:200,maxHp:200,weaponDmg:5}]}),session);
 await gm.waitForFunction(()=>document.querySelector('#gm-attack-attacker-select option[value="m"]'));
 await pc.evaluate(()=>firebase.firestore().disableNetwork());
 await gm.evaluate(uid=>{
  populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value='m';onGmAttackAttackerPicked();document.getElementById('gm-attack-target-select').value=uid;document.getElementById('gm-attack-action-select').value='weapon';
  const r=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():r();try{rollGmAttack();}finally{Math.random=r;}
  if(!/Попадание/.test(document.getElementById('gm-attack-roll-text').innerText))throw Error('промах');applyGmAttackDamage();
 },uid);
 await until('actual damage queued',async()=>(await queue()).some(e=>e.cmd==='damaged'));
 const effect=(await queue()).find(e=>e.cmd==='damaged');
 const second=await open('index.html',id,true);await second.waitForFunction(()=>CloudSync.isDataReady());await join(second);
 await pc.evaluate(()=>firebase.firestore().enableNetwork());
 await until('one check and one XP',async()=>{const c=await read(char),s=await read(session);return !(s.participants[uid].pendingStatusEffects||[]).length&&indices.every(i=>c.skillProgress[i]===.5)&&s.combatLog.filter(l=>l.id===effect.id).length===1;});
 const result=(await read(session)).combatLog.find(l=>l.id===effect.id);
 assert.equal(!!(await read(char)).activeTimedEffects.some(e=>e.id==='conc-test'),result.text.includes('удержал(а)'));
 await gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,effect]);
 await until('duplicate cleared',async()=>!(await queue()).length);
 const after=await read(char);assert.ok(indices.every(i=>after.skillProgress[i]===.5));
 assert.equal(after.equippedSlots.chest,'Железная кираса');assert.equal(after.equippedSlots.boots,'Кожаные сапоги');
 assert.equal((await read(session)).combatLog.filter(l=>l.id===effect.id).length,1);
 await Promise.all([pc,second].map(p=>p.reload()));
 for(const p of [pc,second])await p.waitForFunction(ids=>CloudSync.isDataReady()&&ids.every(i=>skillProgress[i]===.5),indices);
 assert.deepEqual(errors,[]);
 console.log('OK: реальный удар мастера, две вкладки, один спасбросок концентрации и 0.5 опыта каждой брони, повтор и перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
