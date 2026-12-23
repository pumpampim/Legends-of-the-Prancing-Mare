const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const session=()=>H.store['sessions/'+code].doc;
 const status=()=>session().enemies[0].statusEffects?.find(i=>i.name==='Щит инквизитора');
 try{
  await pc.evaluate(()=>{
   finishCreation();const p=allItems.find(i=>i.name==='Щит инквизитора');playerInventory.push({...p,itemId:p.name,count:1,armorValue:p.armor});if(!applyItemToSlot(playerInventory.find(i=>i.name===p.name),'shield'))throw Error('shield equip');updateAll();saveLocalStorage(true);
  });
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'shield-target',name:'Цель',kind:'people',curHp:100,maxHp:100,resist:{physical:50}}]}),code);
  const next=async()=>{const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));await pc.waitForFunction(n=>gameTurn===n,t.turn);await S.until('эффекты обработаны',()=>session().enemyTickDone===session().sessionTickCounter);};
  for(const dice of [[0,0.99],[0.99,0,0.9],[0.99,0,0.1]]){
   await next();
   const r=await pc.evaluate(dice=>{
    renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='shield-target';document.getElementById('attack-action-select').value='bash_basic';
    const old=Math.random;Math.random=()=>dice.length?dice.shift():old();
    try{rollPlayerAttack();}finally{Math.random=old;}
    if(!pendingPlayerAttack)return {hit:false,roll:document.getElementById('attack-roll-text').textContent,action:document.getElementById('attack-action-select').value,armor:document.getElementById('slot-shield-armor').value};
    attackStepNext();const preview=document.getElementById('attack-preview-line').textContent;applyPlayerAttackDamage();applyPlayerAttackDamage();return {hit:true,preview};
   },dice);
   await pc.waitForFunction(()=>pendingPlayerAttack===null);
   if(dice[0]===0){assert.equal(r.hit,false);assert.equal(status(),undefined);}
   else if(dice[2]===0.9){assert.equal(r.hit,true,JSON.stringify(r));assert.equal(status(),undefined);}
   else{assert.match(r.preview,/−50 брони/);assert.equal(status()?.armorBreak,50);assert.equal(status()?.ownTurnsRemaining,2);}
   await next();
  }
  assert.equal(status()?.ownTurnsRemaining,2);
  await gm.evaluate(()=>gmFinishEnemyTurn('shield-target'));await S.until('1 свой ход',()=>status()?.ownTurnsRemaining===1);
  await next();assert.equal(status()?.ownTurnsRemaining,1);
  await gm.evaluate(()=>gmFinishEnemyTurn('shield-target'));await S.until('2 свой ход',()=>!status());
  assert.deepEqual(H.issues,[]);
  console.log('OK: shield chance only on successful bash, two target-owned turns, no duplicate confirmation');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
