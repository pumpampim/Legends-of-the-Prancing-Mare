const assert=require('node:assert/strict');const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc;
 try{
  await pc.evaluate(()=>{
   finishCreation();for(const n of ['Бальшой меч','Бальшой Тапор','Глиняная дробилка']){const p=uniqueWeaponsData.find(i=>i.name===n);playerInventory.push({...p,itemId:n,count:1,weaponDmg:p.damage});}
   applyItemToSlot(playerInventory.find(i=>i.name==='Бальшой меч'),'melee');saveLocalStorage(true);
  });
  await S.until('инвентарь сохранён',()=>sheet().inventory?.some(i=>i.itemId==='Бальшой меч'));
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:['a','b','c'].map(id=>({id,name:id,kind:'people',curHp:1,maxHp:1,resist:{}}))}),code);
  const hit=async (id,name)=>{
   await S.gmNextTurn(pc);
   assert.equal(await pc.evaluate(name=>{const ok=applyItemToSlot(playerInventory.find(i=>i.name===name),'melee');saveLocalStorage(true);return ok;},name),true);
   await S.gmNextTurn(pc);
   const result=await pc.evaluate(id=>{
    renderAttackTargetSelect();document.getElementById('attack-target-select').value=id;document.getElementById('attack-action-select').value='melee';
    const old=Math.random,d=[.99,0];Math.random=()=>d.length?d.shift():old();try{rollPlayerAttack();}finally{Math.random=old;}
    if(!pendingPlayerAttack)throw Error('промах');const dmg=pendingPlayerAttack.dmg;attackStepNext();applyPlayerAttackDamage();applyPlayerAttackDamage();return dmg;
   },id);await pc.waitForFunction(()=>pendingPlayerAttack===null);
   return result;
  };
  const damageA=await hit('a','Бальшой меч');await S.until('первый бонус',()=>sheet().inventory.find(i=>i.itemId==='Бальшой меч').killDamageBonus===2);
  const damageB=await hit('b','Бальшой меч');assert.equal(damageB,damageA+2);
  await S.until('второй бонус',()=>sheet().inventory.find(i=>i.itemId==='Бальшой меч').killDamageBonus===4);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  assert.equal(await pc.evaluate(()=>playerInventory.find(i=>i.itemId==='Бальшой меч').killDamageBonus),4);
  const day=await pc.evaluate(()=>gameDayKey());await pc.evaluate(([day])=>CloudSync.recordDailyWeaponKill({itemId:'Бальшой меч',day,amount:2},'b',1),[day]);
  assert.equal(sheet().inventory.find(i=>i.itemId==='Бальшой меч').killDamageBonus,4);
  await hit('c','Бальшой Тапор');await S.until('бонус топора',()=>sheet().inventory.find(i=>i.itemId==='Бальшой Тапор').killDamageBonus===2);assert.equal(sheet().inventory.find(i=>i.itemId==='Бальшой Тапор').killDamageBonus,2);
  await S.gmNextTurn(pc);
  const checks=await pc.evaluate(()=>{
   applyItemToSlot(playerInventory.find(i=>i.name==='Бальшой меч'),'melee');document.getElementById('active-combat-weapon').value='melee';updateCombat();const before=collectPlayerAttackInput().uniqueDailyDamage;
   gameDayNum++;updateCombat();const after=collectPlayerAttackInput().uniqueDailyDamage;
   combatMarks={};const idx=skillNames.indexOf('Кузнечное дело');document.getElementById('skill-'+idx).setAttribute('data-raw-val',100);
   applyItemToSlot(playerInventory.find(i=>i.name==='Глиняная дробилка'),'melee');updateAll();
   const inp=collectPlayerAttackInput();const base={...inp,uniqueSmithPowerDamage:0,isPowerAttack:true},boost={...inp,isPowerAttack:true};
   const n=window.StBonuses.computePlayerWeaponAttack({...inp,isPowerAttack:false}),n0=window.StBonuses.computePlayerWeaponAttack({...inp,isPowerAttack:false,uniqueSmithPowerDamage:0});
   return {before,after,skill:getSkillRawValue('Кузнечное дело'),plus:window.StBonuses.computePlayerWeaponAttack(boost).totalDmg-window.StBonuses.computePlayerWeaponAttack(base).totalDmg,normal:n.totalDmg-n0.totalDmg};
  });
  assert.deepEqual(checks,{before:4,after:0,skill:100,plus:10,normal:0});assert.deepEqual(H.issues,[]);
  console.log('OK: two kills +4, distinct axe +2, persisted, repeated receipt inert, new day resets, smithing only power');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
