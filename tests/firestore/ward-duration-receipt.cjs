'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')), open=opener(browser,errors);
 const id=randomUUID(),target=await open('index.html',id),mage=await open('index.html');
 const ready=async p=>p.waitForFunction(()=>CloudSync.isDataReady());
 await Promise.all([ready(target),ready(mage)]);
 await target.evaluate(()=>{document.getElementById('char-name').value='Цель оберега';finishCreation();updateAll();document.getElementById('cur-mp').value=10;saveLocalStorage(true);});
 const spell=await mage.evaluate(()=>{
  document.getElementById('char-name').value='Заклинатель оберега';finishCreation();learnSpellIntoBook('restor','Малый оберег');
  const i=skillNames.indexOf('Восстановление'),j=fullPerksManifest['Восстановление'].findIndex(p=>p.name==='Двойное восстановление');
  document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;applyPerks();updateAll();saveLocalStorage(true);
  return customSpells.find(s=>s.name==='Малый оберег').id;
 });
 await Promise.all([target,mage].map(p=>p.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'))));
 async function join(p){await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');}
 await join(target);await join(mage);
 const uid=await target.evaluate(()=>firebase.auth().currentUser.uid),char='characters/'+uid,session='sessions/'+code;
 const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 const queue=async()=>((await read(session)).participants[uid].pendingStatusEffects||[]);
 const ward=async()=>((await read(char)).activeTimedEffects||[]).find(e=>e.ward);
 async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
 await gm.evaluate(session=>firebase.firestore().doc(session).update({enemies:[{id:'m',name:'Враг',curHp:200,maxHp:200,curMp:1000,maxMp:1000,spells:[{name:'Молния',dmg:40,cost:10}]}]}),session);
 await mage.waitForFunction(()=>inCombatNow());
 await target.evaluate(()=>firebase.firestore().disableNetwork());
 const verified=await mage.evaluate(([id,uid])=>{
  const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);
  const listed=[...sel.options].some(o=>o.value==='ally:'+uid);sel.add(new Option('Старая цель','ally:'+uid));sel.value='ally:'+uid;
  document.getElementById('cur-mp').value=200;castCustomSpell(id,true);
  const rejected=+document.getElementById('cur-mp').value===200;sel.value='self';castCustomSpell(id,true);
  const effect=activeTimedEffects.find(e=>e.ward);return {listed,rejected,effect};
 },[spell,uid]);
 assert.equal(verified.listed,false);assert.equal(verified.rejected,true);assert.equal((await queue()).length,0);
 const effect={...verified.effect,id:'legacy-ward-'+randomUUID()};
 await gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,effect]);
 await until('legacy ward queued',async()=>(await queue()).some(e=>e.ward));
 assert.equal(effect.ward.left,88);assert.equal(effect.turnsRemaining,1);
 // Two online clients for the same receiving hero, one with the original tab offline.
 const second=await open('index.html',id,true);await ready(second);await join(second);
 await target.evaluate(()=>firebase.firestore().enableNetwork());
 await until('ward committed exactly once',async()=>(await ward())?.ward.left===88&&!(await queue()).length);
 await Promise.all([target,second].map(p=>p.waitForFunction(()=>activeTimedEffects.some(e=>e.ward?.left===88))));
 // A real GM hit consumes the shield. Replaying the same queued payload must not refill it.
 await gm.waitForFunction(()=>document.querySelector('#gm-attack-attacker-select option[value="m"]'));
 await gm.evaluate(uid=>{
  populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value='m';onGmAttackAttackerPicked();
  document.getElementById('gm-attack-target-select').value=uid;document.getElementById('gm-attack-action-select').value='spell:0';
  const r=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():r();try{rollGmAttack();}finally{Math.random=r;}
  if(!/Попадание/.test(document.getElementById('gm-attack-roll-text').innerText))throw Error('промах в контрольной атаке');applyGmAttackDamage();
 },uid);
 await until('ward 48',async()=>(await ward())?.ward.left===48);
 await gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,uid,effect]);
 await until('duplicate cleared',async()=>!(await queue()).length);
 assert.equal((await ward()).ward.left,48);
 await Promise.all([target,second].map(p=>p.reload()));
 await Promise.all([target,second].map(p=>p.waitForFunction(()=>CloudSync.isDataReady()&&activeTimedEffects.some(e=>e.ward?.left===48))));
 await gm.evaluate(()=>gmAdvanceTurn('turn'));
 await until('ward expires',async()=>!(await ward()));
 assert.deepEqual(errors,[]);
 console.log('OK: союзный каст запрещён, получение старого оберега, две вкладки, поглощение 40, повтор ID не пополняет запас, перезагрузка, следующий ход');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
