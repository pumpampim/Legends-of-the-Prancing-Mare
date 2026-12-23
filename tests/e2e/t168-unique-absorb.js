const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 try{
  await pc.evaluate(()=>{
   finishCreation();for(const n of ['Поглотитель сущности','Кошмар']){const p=uniqueWeaponsData.find(x=>x.name===n);playerInventory.push({...p,itemId:n,count:1,weaponDmg:p.damage});}
   if(!applyItemToSlot(playerInventory.find(x=>x.name==='Поглотитель сущности'),'melee'))throw Error('equip');
   document.getElementById('cur-hp').value=10;document.getElementById('cur-mp').value=10;saveLocalStorage(true);
  });
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'target',name:'Цель',kind:'people',curHp:100,maxHp:100,curMp:8,maxMp:50,resist:{physical:100,magic:50}}]}),code);
  const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));await pc.waitForFunction(n=>gameTurn===n,t.turn);
  await S.until('эффекты обработаны',()=>H.store['sessions/'+code].doc.enemyTickDone===H.store['sessions/'+code].doc.sessionTickCounter);
  const r=await pc.evaluate(()=>{
   renderAttackTargetSelect();document.getElementById('attack-target-select').value='target';document.getElementById('attack-action-select').value='melee';
   document.getElementById('cur-hp').value=10;document.getElementById('cur-mp').value=10;
   const orig=Math.random,dice=[0.99,0];Math.random=()=>dice.length?dice.shift():orig();try{rollPlayerAttack();}finally{Math.random=orig;}
   attackStepNext();const preview=document.getElementById('attack-preview-line').textContent;applyPlayerAttackDamage();applyPlayerAttackDamage();return preview;
  });
  assert.match(r,/останется ~85/);await pc.waitForFunction(()=>pendingPlayerAttack===null);
  const e=H.store['sessions/'+code].doc.enemies[0];assert.equal(e.curHp,85);assert.equal(e.curMp,0);
  assert.equal(+await pc.inputValue('#cur-hp'),25);assert.equal(+await pc.inputValue('#cur-mp'),18);
  await S.until('поглощение сохранено',()=>+H.store['characters/p1'].doc.vitals[0]===25&&+H.store['characters/p1'].doc.vitals[1]===18);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  assert.equal(+await pc.inputValue('#cur-hp'),25);assert.equal(+await pc.inputValue('#cur-mp'),18);
  assert.deepEqual(H.issues,[]);
  console.log('OK actual absorption is resisted and capped, repeated confirm and reload do not double apply');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
