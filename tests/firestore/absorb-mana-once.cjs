'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],open=opener(browser,errors);
 const gm=await open('gm.html');await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const pc=await open('index.html');await pc.waitForFunction(()=>CloudSync.isDataReady());
 await pc.evaluate(()=>{finishCreation();document.getElementById('char-name').value='Маг поглощения';document.getElementById('cur-mp').value=80;learnSpellIntoBook('alter','Поглощение магии');updateAll();saveLocalStorage(true);});
 await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
 await pc.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await pc.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');
 const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid),session='sessions/'+code,char='characters/'+uid,read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 await gm.evaluate(path=>firebase.firestore().doc(path).update({enemies:[{id:'mag',name:'Тестовый маг',curHp:100,maxHp:100,curMp:100,maxMp:100,level:4,dmg:10,speed:30}]}),session);
 await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===1);
 const result=await pc.evaluate(()=>{
  renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='mag';document.getElementById('attack-action-select').value='control:'+customSpells.find(s=>s.name==='Поглощение магии').id;
  const old=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;
  try{rollPlayerAttack();}finally{Math.random=old;}
  if(pendingPlayerAttack?.controlStatus?.absorbMp!==10)throw Error('Каст не подготовлен.');
  const afterCost=Number(document.getElementById('cur-mp').value);attackStepNext();applyPlayerAttackDamage();applyPlayerAttackDamage();return afterCost;
 });
 const deadline=Date.now()+25000;let c,s;
 for(;;){[c,s]=await Promise.all([read(char),read(session)]);if(c.enemyManaReceipts?.length===1&&s.enemies[0].curMp===90&&Number(c.vitals[1])===result+10)break;if(Date.now()>deadline)assert.fail(JSON.stringify({c:c.vitals,receipts:c.enemyManaReceipts,mp:s.enemies[0].curMp,result}));await new Promise(r=>setTimeout(r,200));}
 const receipt=c.enemyManaReceipts[0].id;
 await pc.reload();await pc.waitForFunction(([expected,code])=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active'&&Number(document.getElementById('cur-mp').value)===expected,[result+10,code]);
 const duplicate=await pc.evaluate(receipt=>CloudSync.absorbEnemyMana('mag',10,receipt,'Маг поглощения'),receipt);assert.equal(duplicate.gained,10);
 [c,s]=await Promise.all([read(char),read(session)]);assert.equal(c.enemyManaReceipts.length,1);assert.equal(Number(c.vitals[1]),result+10);assert.equal(s.enemies[0].curMp,90);assert.equal(s.participants[uid].curMp,result+10);assert.deepEqual(errors,[]);
 console.log('OK: real Firestore atomic enemy MP drain and player MP credit, duplicate apply, reload and receipt repeat');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
