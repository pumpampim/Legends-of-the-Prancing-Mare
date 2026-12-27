'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
  const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
  await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
  await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
  const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code'));
  const pc=await opener(browser,errors)('index.html');
  await pc.waitForFunction(()=>CloudSync.isDataReady());
  await pc.evaluate(()=>{
    document.getElementById('char-name').value='Контрудар';finishCreation();
    document.querySelector('.perk-checkbox[data-skillidx="0"][data-perkidx="5"][data-step="1"]').checked=true;
    applyPerks();updateAll();saveLocalStorage(true);
  });
  await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
  await pc.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');
  const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid), char='characters/'+uid,session='sessions/'+code;
  const read=path=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
  async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
  const enemy=async id=>(await read(session)).enemies.find(e=>e.id===id);
  await gm.evaluate(session=>firebase.firestore().doc(session).update({enemies:['a','b'].map(id=>({id,name:id,curHp:200,maxHp:200,weaponDmg:1,resist:{}}))}),session);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===2);
  await gm.waitForFunction(()=>document.querySelector('#gm-attack-attacker-select option[value="b"]'));
  async function hit(id,n){
    await gm.evaluate(([id,uid])=>{
      populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value=id;onGmAttackAttackerPicked();
      document.getElementById('gm-attack-target-select').value=uid;document.getElementById('gm-attack-action-select').value='weapon';
      const orig=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():orig();
      try{rollGmAttack();}finally{Math.random=orig;}
      if(!/Попадание/.test(document.getElementById('gm-attack-roll-text').innerText))throw Error('промах в контрольной атаке');return applyGmAttackDamage();
    },[id,uid]);
    // A hit receipt may reach the hero before the GM finishes mirroring HP.
    // Do not roll the next attack while the previous confirmation is open.
    await gm.waitForFunction(()=>getComputedStyle(document.getElementById('gm-attack-roll-result')).display==='none');
    await until('hit '+id+' '+n,async()=>Number((await read(char)).counterHits?.[id])===n);
  }
  await hit('a',1);await hit('a',2);await hit('b',1);
  const old=await read(session);
  await pc.evaluate(()=>firebase.firestore().disableNetwork());
  // Server changes twice at the same shared turn while target is disconnected.
  await gm.evaluate(()=>setEnemyField('a','curHp',0));
  await until('death',async()=>{const e=await enemy('a');return e.curHp===0&&e.deathSeq===1;});
  await gm.evaluate(()=>setEnemyField('a','curHp',200));
  await until('revive',async()=>{const e=await enemy('a');return e.curHp===200&&e.deathSeq===1;});
  assert.equal((await read(session)).sessionTurnCounter,old.sessionTurnCounter);
  await gm.evaluate(char=>firebase.firestore().doc(char).update({gmCmds:firebase.firestore.FieldValue.arrayUnion({id:'counter-obsolete',type:'hitTaken',enemyId:'a',enemyLife:0})}),char);
  await pc.evaluate(()=>firebase.firestore().enableNetwork());
  await until('persisted reset',async()=>{const c=await read(char);return c.counterHits?.a===0&&c.counterHits?.b===1&&!c.gmCmds?.some(x=>x.id==='counter-obsolete');});
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');
  assert.equal(await pc.evaluate(()=>counterHits.a||0),0);
  assert.equal(await pc.evaluate(()=>counterHits.b||0),1);
  await hit('a',1);await hit('a',2);
  assert.equal((await read(char)).counterLives.a,1);
  assert.deepEqual(errors,[]);
  console.log('OK: Контрудар — реальные попадания, смерть и возрождение за тот же ход без сети, устаревшая команда, перезагрузка, новая жизнь, другой враг');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
