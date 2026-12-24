const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const session=()=>H.store['sessions/'+code].doc;
 try{
  await pc.waitForFunction(()=>wolfClockReady());
  const r=await pc.evaluate(()=>{
   finishCreation();playerSupernaturalState={lycanthropy:true,vampirism:false,werewolf:{heartsEaten:0,totem:'Тотем Страха',transformsToday:0,isTransformed:false},vampire:{hungerStage:0,isLord:false,lordForm:false,lordPerks:{}}};
   for(const name of ['Кольцо инстинка','Кольцо охоты','Кольцо Луны']){const p=allItems.find(i=>i.name===name);playerInventory.push({...p,itemId:name,count:1});}
   equippedSlots.ring='Кольцо инстинка';updateAll();playerTransformWerewolf();saveLocalStorage(true);
   return {transformed:snWerewolfForm(),left:playerSupernaturalState.werewolf.instinctLeft};
  });
  assert.deepEqual(r,{transformed:true,left:3});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'beast-target',name:'Цель',kind:'people',level:4,curHp:1000,maxHp:1000,resist:{}}]}),code);
  const next=async()=>{const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));await pc.waitForFunction(n=>gameTurn===n,t.turn);await S.until('эффекты обработаны',()=>session().enemyTickDone===session().sessionTickCounter);};
  for(let i=0;i<4;i++){
   await next();
   const a=await pc.evaluate(()=>{
    renderAttackTargetSelect();renderAttackActionSelect();document.getElementById('attack-target-select').value='beast-target';document.getElementById('attack-action-select').value='claw';
    const old=Math.random,dice=[0,0.99];Math.random=()=>dice.length?dice.shift():old();
    try{rollPlayerAttack();}finally{Math.random=old;}
    const r={hit:!!pendingPlayerAttack,left:playerSupernaturalState.werewolf.instinctLeft,text:document.getElementById('attack-roll-text').textContent};
    if(pendingPlayerAttack)applyPlayerAttackDamage();return r;
   });
   assert.equal(a.hit,i<3,JSON.stringify(a));assert.equal(a.left,Math.max(0,2-i));
   if(i<3)assert.match(a.text,/без броска/);
   await pc.waitForFunction(()=>pendingPlayerAttack===null);await next();
  }
  const sheet=()=>H.store['characters/p1'].doc;
  await pc.evaluate(()=>{equippedSlots.ring='Кольцо охоты';document.getElementById('cur-hp').value=20;saveLocalStorage(true);});
  // Synthetic equipment/HP setup must be durable before the GM advances.
  await S.until('кольцо охоты и ХП сохранены',()=>sheet().equippedSlots.ring==='Кольцо охоты'&&Number(sheet().vitals[0])===20&&session().participants.p1.curHp===20);
  await pc.waitForFunction(()=>equippedSlots.ring==='Кольцо охоты'&&document.getElementById('cur-hp').value==='20'&&document.querySelector('#st-save-badge.st-save-saved'));
  await next();
  await S.until('ровно 10 ХП после хода',()=>Number(sheet().vitals[0])===30&&session().participants.p1.curHp===30);
  await pc.waitForFunction(()=>document.getElementById('cur-hp').value==='30');
  assert.equal(+await pc.inputValue('#cur-hp'),30);
  await pc.evaluate(()=>{equippedSlots.ring='Кольцо Луны';saveLocalStorage(true);});
  await S.until('кольцо Луны сохранено',()=>sheet().equippedSlots.ring==='Кольцо Луны');
  await pc.waitForFunction(()=>equippedSlots.ring==='Кольцо Луны'&&document.querySelector('#st-save-badge.st-save-saved'));
  await next();await pc.evaluate(()=>usePower('wolf_fear'));
  await S.until('вой с кольцом',()=>session().enemies[0].statusEffects?.some(s=>s.name==='Жуткий вой'&&s.ownTurnsRemaining===3));
  assert.deepEqual(H.issues,[]);
  console.log('OK: 3 guaranteed claw hits, fourth ordinary, hunt ring healing and moon fear duration');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
