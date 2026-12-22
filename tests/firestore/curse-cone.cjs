'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')), open=opener(browser,errors);
 const [pc,ally]=await Promise.all([open('index.html'),open('index.html')]);
 await Promise.all([pc,ally].map(p=>p.waitForFunction(()=>CloudSync.isDataReady())));
 const spell=await pc.evaluate(()=>{
  document.getElementById('char-name').value='Некромант конуса';finishCreation();learnSpellIntoBook('conj','Проклятие ужаса');
  const i=skillNames.indexOf('Колдовство'),j=fullPerksManifest['Колдовство'].findIndex(p=>p.name==='Двойное колдовство');document.querySelector('#perk-'+i+'-'+j+'-1').checked=true;applyPerks();
  activeSummons=[{id:'own',name:'Скелет',category:'skeleton',curHp:10,maxHp:250,dmg:10,turnsRemaining:100,speed:30}];
  updateAll();saveLocalStorage(true);return customSpells.find(s=>s.name==='Проклятие ужаса').id;
 });
 await ally.evaluate(()=>{document.getElementById('char-name').value='Союзник конуса';finishCreation();activeSummons=['ally','far'].map(id=>({id,name:id,category:'skeleton',curHp:10,maxHp:250,dmg:10,turnsRemaining:100,speed:30}));updateAll();saveLocalStorage(true);});
 await Promise.all([pc,ally].map(p=>p.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'))));
 for(const p of [pc,ally]){await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await p.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');}
 const ids=await Promise.all([pc,ally].map(p=>p.evaluate(()=>firebase.auth().currentUser.uid)));
 await Promise.all([pc,ally].map(p=>p.evaluate(()=>saveLocalStorage(true))));
 const session='sessions/'+code,read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 const readyDeadline=Date.now()+20000;while(true){const s=await read(session);if(s.participants[ids[0]]?.summons?.some(s=>s.id==='own')&&s.participants[ids[1]]?.summons?.some(s=>s.id==='ally'))break;if(Date.now()>readyDeadline)throw Error('summon mirror not ready '+JSON.stringify(s.participants));await sleep(250);}
 await gm.evaluate(([session,ids])=>{
  const grid={w:20,h:20,cells:{},tokens:{},runes:{},zones:{}};
  grid.tokens[GridCore.tokenKey('p',ids[0])]={kind:'p',ref:ids[0],x:1,y:3,size:1};
  grid.tokens[GridCore.tokenKey('p',ids[1])]={kind:'p',ref:ids[1],x:3,y:3,size:1};
  for(const [owner,id,x,y] of [[ids[0],'own',2,3],[ids[1],'ally',4,4],[ids[1],'far',5,5]])grid.tokens[GridCore.tokenKey('s',id,owner)]={kind:'s',ref:id,owner,x,y,size:1};
  for(const [id,x,y] of [['a',4,3],['b',3,4],['out',5,3]])grid.tokens['e_'+id]={kind:'e',ref:id,x,y,size:1};
  return firebase.firestore().doc(session).update({grid,enemies:['a','b','out'].map(id=>({id,name:id,curHp:200,maxHp:200,weaponDmg:1,resist:{physical:30}}))});
 },[session,ids]);
 await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===3);
 // Off-line recipient must not lose queued heal and armor.
 await ally.evaluate(()=>firebase.firestore().disableNetwork());
 await pc.evaluate(spell=>{
    document.getElementById('cur-mp').value=900;renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='a';document.getElementById('attack-action-select').value='spell:'+spell;document.getElementById('chk-enhanced-cast').checked=true;
    const r=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():r();try{rollPlayerAttack();}finally{Math.random=r;}
    if(!pendingPlayerAttack)throw Error('промах');attackStepNext();applyPlayerAttackDamage();applyPlayerAttackDamage();
 },spell);
 async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d){const s=await read(session);console.log("DEBUG",JSON.stringify({enemies:s.enemies,participants:s.participants,logs:s.combatLog?.slice(-5),errors}));throw Error(label);}await sleep(250);}}
 await until('cone and remote queue committed',async()=>{const s=await read(session);return s.enemies[0].curHp===150&&s.enemies[1].curHp===150&&s.enemies[2].curHp===200&&s.participants[ids[1]].pendingStatusEffects?.some(e=>e.cmd==='curseSummon');});
 const pending=(await read(session)).participants[ids[1]].pendingStatusEffects.find(e=>e.cmd==='curseSummon');assert.deepEqual(pending.summonIds,['ally']);
 await ally.evaluate(()=>firebase.firestore().enableNetwork());
 await until('owner-specific ally effects',async()=>{
   const [c,d,s]=await Promise.all([read('characters/'+ids[0]),read('characters/'+ids[1]),read(session)]);
   return c.activeSummons[0].curHp===100&&d.activeSummons[0].curHp===100&&d.activeSummons[1].curHp===10&&s.participants[ids[1]].summons.find(x=>x.id==='ally').armor===70&&!(s.participants[ids[1]].pendingStatusEffects||[]).length;
 });
 await gm.evaluate(([session,uid,e])=>firebase.firestore().doc(session).update({['participants.'+uid+'.pendingStatusEffects']:firebase.firestore.FieldValue.arrayUnion(e)}),[session,ids[1],pending]);
 await until('same ID cleared',async()=>!(await read(session)).participants[ids[1]].pendingStatusEffects?.length);
 assert.equal((await read('characters/'+ids[1])).activeSummons[0].curHp,100);
 await ally.reload();await ally.waitForFunction(()=>CloudSync.isDataReady()&&activeSummons.find(s=>s.id==='ally')?.curseArmor?.ownTurnsRemaining===4);
 await gm.evaluate(()=>gmAdvanceTurn('turn'));await gm.evaluate(()=>gmFinishEnemyTurn('a'));
 await until('enemy own duration',async()=>(await read(session)).enemies[0].statusEffects[0].ownTurnsRemaining===3);
 assert.equal((await read(session)).enemies[1].statusEffects[0].ownTurnsRemaining,4);
 await ally.evaluate(()=>finishSummonCurseTurn('ally'));await until('summon own duration',async()=>(await read('characters/'+ids[1])).activeSummons[0].curseArmor.ownTurnsRemaining===3);
 assert.deepEqual(errors,[]);
 console.log('OK: настоящий усиленный конус, несколько игроков, очередь офлайн, 50 урона/90 лечения/70 брони, повтор и перезагрузка, отдельные собственные ходы');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
