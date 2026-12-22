const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const session=()=>H.store['sessions/'+code].doc;
 const sheet=()=>H.store['characters/p1'].doc;
 const summon=id=>sheet().activeSummons?.find(s=>s.id===id);
 const projected=id=>session().participants.p1.summons?.find(s=>s.id===id);
 const queue=()=>session().participants.p1.pendingStatusEffects||[];
 const send=e=>gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,e]);
 try {
  await pc.evaluate(()=>{
   finishCreation();activeSummons=[{id:'bone',name:'Скелет',category:'skeleton',curHp:10,maxHp:150,dmg:10,turnsRemaining:100,speed:30},{id:'other',name:'Атронах',category:'atronach',curHp:10,maxHp:150,dmg:10,turnsRemaining:100,speed:30},{id:'sword',name:'Призванный меч',category:'weapon',curHp:10,maxHp:150,dmg:10,turnsRemaining:100}];updateAll();saveLocalStorage(true);
  });
  await S.until('summons saved',()=>projected('bone')?.curHp===10&&projected('other')?.curHp===10);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'e',name:'Враг',curHp:500,maxHp:500,weaponDmg:1}]}),code);
  await pc.waitForFunction(()=>inCombatNow());
  const effect={id:'curse-once',cmd:'curseSummon',summonIds:['bone','sword'],enhanced:false};
  await send(effect);
  await S.until('normal curse received',()=>summon('bone').curHp===70&&projected('bone').armor===50&&!queue().length);
  assert.equal(projected('bone').res.physical,5);assert.equal(summon('bone').curseArmor.ownTurnsRemaining,4);assert.equal(summon('sword').curHp,10);
  await send(effect);await S.until('repeated id acknowledged',()=>!queue().length);
  assert.equal(summon('bone').curHp,70);
  await S.gmNextTurn(pc);assert.equal(summon('bone').curseArmor.ownTurnsRemaining,4);
  // A different summon performs its action. The buff is specific to the named summon.
  await pc.evaluate(()=>markCombatAction('summon:other'));
  assert.equal(await pc.evaluate(()=>activeSummons.find(s=>s.id==='bone').curseArmor.ownTurnsRemaining),4);
  // Actual attack by the buffed summon consumes exactly one own turn.
  await pc.evaluate(()=>{
   renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='e';document.getElementById('attack-action-select').value='summon:bone';
   const orig=Math.random,dice=[.99,0];Math.random=()=>dice.length?dice.shift():orig();try{rollPlayerAttack();}finally{Math.random=orig;}
   if(pendingPlayerAttack){attackStepNext();applyPlayerAttackDamage();}
  });
  await S.until('own action',()=>summon('bone').curseArmor.ownTurnsRemaining===3);
  await pc.evaluate(()=>finishSummonCurseTurn('bone'));assert.equal(summon('bone').curseArmor.ownTurnsRemaining,3);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  for(const n of [2,1,0]){
   await S.gmNextTurn(pc);await pc.evaluate(()=>finishSummonCurseTurn('bone'));
   await S.until('manual own end '+n,()=>n?summon('bone').curseArmor?.ownTurnsRemaining===n:!summon('bone').curseArmor&&projected('bone').armor===0);
  }
  await send({...effect,id:'curse-enhance',summonIds:['bone','other'],enhanced:true});
  await S.until('enhanced curse',()=>summon('bone').curHp===150&&summon('other').curHp===100&&projected('bone').armor===70&&projected('other').armor===70);
  assert.equal(projected('bone').res.physical,7);assert.equal(summon('bone').curseArmor.ownTurnsRemaining,4);
  console.log('PASS individual summoned unit: atomic normal/enhanced heal and armor, duplicate id, own attack, other actor/shared turn, manual end, reload, weapons excluded');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
