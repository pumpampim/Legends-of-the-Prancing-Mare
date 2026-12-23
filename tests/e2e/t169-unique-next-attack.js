const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const session=()=>H.store['sessions/'+code].doc;
 const enemy=()=>session().enemies[0];
 const penalty=()=>enemy().statusEffects?.find(x=>x.nextOwnAttackPenalty===-1);
 try{
  await pc.evaluate(()=>{finishCreation();const p=window.uniqueWeaponsData.find(i=>i.name==='Громадина');
    playerInventory.push({...p,itemId:p.name,count:1,weaponDmg:p.damage});
    if(!applyItemToSlot(playerInventory.find(i=>i.name===p.name),'melee'))throw Error('equip');
    saveLocalStorage(true);
  });
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'hammer-target',name:'Цель',kind:'people',curHp:150,maxHp:150,resist:{},weaponDmg:5,hands:'one'}]}),code);
  const next=async()=>{const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));assert.equal(t.skipped,false);await pc.waitForFunction(n=>gameTurn===n,t.turn);await S.until('эффекты обработаны',()=>session().enemyTickDone===session().sessionTickCounter);};
  await next();
  const hit=async hit=>{
   const r=await pc.evaluate(hit=>{
     renderAttackTargetSelect();document.getElementById('attack-target-select').value='hammer-target';
     document.getElementById('attack-action-select').value='melee';
     const random=Math.random,dice=hit?[0.99,0]:[0,0.99];Math.random=()=>dice.length?dice.shift():random();
     try{rollPlayerAttack();}finally{Math.random=random;}
     if(!pendingPlayerAttack)return {hit:false,roll:document.getElementById('attack-roll-text').textContent};
     attackStepNext();return {hit:true,preview:document.getElementById('attack-preview-line').textContent};
   },hit);
   assert.equal(r.hit,hit);
   if(hit){await pc.evaluate(()=>{applyPlayerAttackDamage();applyPlayerAttackDamage();});await pc.waitForFunction(()=>pendingPlayerAttack===null);}
   else assert.doesNotMatch(r.roll,/Громадина.*-1/);
  };
  await hit(false);assert.equal(penalty(),undefined);
  await next();await hit(true);await S.until('штраф',()=>!!penalty());
  const id=penalty().id;
  await next();await hit(false);assert.equal(penalty().id,id);
  await gm.evaluate(()=>gmSetEnemyHands('hammer-target','free'));await S.until('руки свободны',()=>enemy().hands==='free');assert.equal(penalty().id,id);
  await gm.evaluate(()=>gmSetEnemyHands('hammer-target','one'));await S.until('одноручное',()=>enemy().hands==='one');assert.equal(penalty().id,id);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());assert.equal(penalty().id,id);
  const r=await gm.evaluate(()=>{
   populateGmAttackSelects();document.getElementById('gm-attack-attacker-select').value='hammer-target';onGmAttackAttackerPicked();
   document.getElementById('gm-attack-target-select').value='p1';document.getElementById('gm-attack-action-select').value='weapon';
   const random=Math.random,dice=[0,0.99];Math.random=()=>dice.length?dice.shift():random();
   try{rollGmAttack();}finally{Math.random=random;}
   return document.getElementById('gm-attack-roll-text').textContent;
  });
  assert.match(r,/Громадина: -1 к кубам следующей атаки/);assert.equal(penalty().id,id);
  await gm.evaluate(()=>applyGmAttackDamage());await S.until('применена атака',()=>!penalty());
  assert.deepEqual(H.issues,[]);
  console.log('OK: Громадина only next attack, survives defender roll, unrelated turn, hand change, reload, consumed on miss');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
