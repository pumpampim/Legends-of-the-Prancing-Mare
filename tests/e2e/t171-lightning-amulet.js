const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 try{
  const c=await pc.evaluate(()=>{
   finishCreation(); const p=allItems.find(i=>i.name==='Высвобожденное Электричество');playerInventory.push({...p,itemId:p.name,count:1});equippedSlots.neck=p.name;
   for(const n of ['Молния','Пламя'])learnSpellIntoBook('destr',n);updateAll();saveLocalStorage(true);
   const id=customSpells.find(s=>s.name==='Молния').id;
   const oldRand=Math.random;let calls=0;Math.random=()=>{calls++;return 0;};
   try{
    const a=lightningCastCost('Молния',100),b=lightningCastCost('Пламя',100),d=lightningCastCost('Вызов грозового атронаха',100);
    return {id,a,b,d,calls};
   }finally{Math.random=oldRand;}
  });
  assert.deepEqual({a:c.a,b:c.b,d:c.d,calls:c.calls},{a:25,b:100,d:100,calls:1});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'target',name:'Цель',kind:'people',curHp:100,maxHp:100,resist:{}}]}),code);
  const turn=async()=>{const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));await pc.waitForFunction(n=>gameTurn===n,t.turn);await S.until('эффекты обработаны',()=>H.store['sessions/'+code].doc.enemyTickDone===H.store['sessions/'+code].doc.sessionTickCounter);};
  for(const proc of [true,false]){
   await turn();
   const r=await pc.evaluate(([id,proc])=>{
    document.getElementById('cur-mp').value=100;renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='target';document.getElementById('attack-action-select').value='spell:'+id;
    const cost=+document.querySelector('#card-'+id+' .spell-final-cost').value;
    const orig=Math.random,dice=[proc?0.1:0.9,0.99,0];Math.random=()=>dice.length?dice.shift():orig();
    try{rollPlayerAttack();}finally{Math.random=orig;}
    const paid=100-(+document.getElementById('cur-mp').value);
    if(pendingPlayerAttack){applyPlayerAttackDamage();}
    return {cost,paid};
   },[c.id,proc]);
   assert.equal(r.paid,proc?Math.round(r.cost/4):r.cost);
   await pc.waitForFunction(()=>pendingPlayerAttack===null);
   await turn();
  }
  assert.deepEqual(H.issues,[]);
  console.log('OK: 25% chance only lightning cast, consumes quarter cost once; nonlightning and summon excluded');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
