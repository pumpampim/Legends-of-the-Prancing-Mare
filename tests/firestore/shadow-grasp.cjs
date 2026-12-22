'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),pc=await opener(browser,errors)('index.html');
 await pc.waitForFunction(()=>CloudSync.isDataReady());
 const id=await pc.evaluate(()=>{document.getElementById('char-name').value='Маг теней';finishCreation();learnSpellIntoBook('alter','Хватка теней');updateAll();saveLocalStorage(true);return customSpells.find(s=>s.name==='Хватка теней').id;});
 await pc.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));await pc.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
 await pc.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');
 const uid=await pc.evaluate(()=>firebase.auth().currentUser.uid),session='sessions/'+code,read=()=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),session);
 await gm.evaluate(([session,uid])=>{
  const grid={w:20,h:20,cells:{},tokens:{['p_'+GridCore.safe(uid)]:{kind:'p',ref:uid,x:1,y:3,size:1},e_a:{kind:'e',ref:'a',x:6,y:3,size:1}},runes:{},zones:{}};
  return firebase.firestore().doc(session).update({grid,enemies:[{id:'a',name:'Цель',curHp:500,maxHp:500,weaponDmg:1,resist:{physical:30}}]});
 },[session,uid]);
 await pc.waitForFunction(()=>CloudSync.getSessionData()?.grid?.tokens?.e_a?.x===6);
 await pc.evaluate(id=>{
  document.getElementById('cur-mp').value=900;renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='a';document.getElementById('attack-action-select').value='spell:'+id;
  const r=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():r();try{rollPlayerAttack();}finally{Math.random=r;}
  if(!pendingPlayerAttack)throw Error('промах');attackStepNext();applyPlayerAttackDamage();applyPlayerAttackDamage();
 },id);
 async function until(label,fn){const d=Date.now()+25000;while(!await fn()){if(Date.now()>d)throw Error(label);await sleep(250);}}
 const status=async()=>((await read()).enemies[0].statusEffects||[]).find(s=>s.name==='Хватка теней');
 await until('atomic damage, movement, armor',async()=>{const d=await read();return d.enemies[0].curHp===440&&d.grid.tokens.e_a.x===2&&d.enemies[0].statusEffects?.[0]?.ownTurnsRemaining===2;});
 await gm.evaluate(()=>gmAdvanceTurn('turn'));await gm.evaluate(()=>gmAdvanceTurn('turn'));
 assert.equal((await status()).ownTurnsRemaining,2);
 await gm.evaluate(()=>gmFinishEnemyTurn('a'));await until('first own turn',async()=>(await status())?.ownTurnsRemaining===1);
 await gm.evaluate(()=>gmFinishEnemyTurn('a'));assert.equal((await status()).ownTurnsRemaining,1);
 await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.enemies?.[0]?.statusEffects?.[0]?.ownTurnsRemaining===1);
 await gm.evaluate(()=>gmAdvanceTurn('turn'));await gm.evaluate(()=>gmFinishEnemyTurn('a'));
 await until('second own turn',async()=>!(await status()));
 assert.deepEqual(errors,[]);
 console.log('OK: настоящий каст, ХП/позиция/броня атомарно, общие ходы не расходуют статус, два собственных хода, повтор и перезагрузка');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
