const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),party=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();document.getElementById('cur-mp').value=80;addCustomSpell('alter',{id:'absorb-test',school:'alter',name:'Поглощение магии',baseCost:35,desc:'',favorite:false});saveSpellsAndRefresh();updateAll();saveLocalStorage(true);});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'mag',name:'Тестовый маг',curHp:100,maxHp:100,curMp:100,maxMp:100,level:4,dmg:10,speed:30}]}),code);
  await p.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===1);
  const cast=await p.evaluate(()=>{
   renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='mag';document.getElementById('attack-action-select').value='control:absorb-test';
   const old=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;
   try{rollPlayerAttack();}finally{Math.random=old;}
   return pendingPlayerAttack?.controlStatus?.absorbMp;
  });
  assert.equal(cast,10);
  const afterCost=Number(await p.locator('#cur-mp').inputValue());
  await p.evaluate(()=>{window.absorbCalls=0;const original=CloudSync.absorbEnemyMana;window.originalAbsorb=original;CloudSync.absorbEnemyMana=function(...args){window.absorbCalls++;window.absorbArgs=args;return original.apply(this,args);};attackStepNext();applyPlayerAttackDamage();applyPlayerAttackDamage();});
  await S.until('one absorb',()=>party().enemies[0].curMp<100);
  await p.waitForFunction(()=>pendingPlayerAttack===null);
  const calls=await p.evaluate(()=>window.absorbCalls);assert.equal(calls,1,'rapid control application must submit once');
  assert.equal(party().enemies[0].curMp,90);
  await S.until('credit saved',()=>Number(H.store['characters/p1'].doc.vitals[1])===afterCost+10);
  assert.equal(await p.evaluate(async()=>{const r=await window.originalAbsorb(...window.absorbArgs);return r.gained;}),10);
  assert.equal(party().enemies[0].curMp,90);assert.equal(Number(H.store['characters/p1'].doc.vitals[1]),afterCost+10);
  await p.reload();await p.waitForFunction(mp=>Number(document.getElementById('cur-mp').value)===mp,afterCost+10);assert.deepEqual(H.issues,[]);
  console.log('PASS double application of Поглощение магии consumes only 10 enemy MP');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
