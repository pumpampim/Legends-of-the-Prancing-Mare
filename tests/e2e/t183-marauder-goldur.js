const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 try{
  const a=await pc.evaluate(()=>{
   finishCreation(); const old={name:'Поглотитель сущности',itemId:'Поглотитель сущности#old',slot:'melee',weight:755};enrichItemFromDb(old);
   const names=GEAR_SETS['Мародёра'];const pieces=Object.entries(names).map(([slot,ns])=>{const p=allItems.find(i=>i.name===ns[0]);playerInventory.push({...p,itemId:p.name,count:1});equippedSlots[slot]=p.name;return [p.name,p.armor,p.weight,p.price];});
   const full=getEquipmentEnchantBonuses(),melee=getGearTextBonuses().melee;
   equippedSlots.boots=null; const partial=getEquipmentEnchantBonuses();
   const cold=uniqueWeaponsData.find(i=>i.name==='Чёрный лук Голдура'),mp=uniqueWeaponsData.find(i=>i.name==='Чёрный лук Голдира (Дрейнспелл)');
   const bow={...mp,itemId:mp.name,weaponDmg:mp.damage,count:1};playerInventory.push(bow,{itemId:'arrow-test',name:'Стрела для теста',count:10,ammoDmg:1,weight:0},{itemId:'quiver-test',name:'Колчан для стрел',count:1,sheathKind:'quiverArrows'});
   sheathEquip('belt1','quiver-test');equippedSlots.ammo='arrow-test';applyItemToSlot(bow,'ranged');document.getElementById('cur-mp').value=0;updateAll();saveLocalStorage(true);
   return {old,pieces,full,partial,melee,cold,mp};
  });
  assert.equal(a.old.weight,7.5); assert.deepEqual(a.pieces.map(p=>p.slice(1)),[[14,2,60],[30,2,125],[9,1,25],[9,1,20]]);
  assert.equal(a.full.armor,30);assert.equal(a.full.hp,40);assert.equal(a.full.speed,15);assert.equal(a.full.resistArrow,20);assert.equal(a.melee,16);
  for(const k of ['resistFire','resistFrost','resistShock'])assert.equal(a.full[k]-a.partial[k],20);
  assert.equal(a.cold.damage,13);assert.equal(a.cold.weight,4);assert.equal(a.cold.price,190);assert.equal(a.mp.damage,19);assert.equal(a.mp.manaStealHit,30);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'bow-target',name:'Цель',kind:'people',curHp:100,maxHp:100,curMp:18,maxMp:50,resist:{physical:100,magic:50}}]}),code);
  await S.gmNextTurn(pc);
  await pc.evaluate(()=>{renderAttackTargetSelect();document.getElementById('attack-target-select').value='bow-target';document.getElementById('attack-action-select').value='ranged';document.getElementById('cur-mp').value=0;const r=Math.random,d=[.99,0];Math.random=()=>d.length?d.shift():r();try{rollPlayerAttack();}finally{Math.random=r;}attackStepNext();applyPlayerAttackDamage();});
  await pc.waitForFunction(()=>pendingPlayerAttack===null);
  assert.equal(H.store['sessions/'+code].doc.enemies[0].curMp,3);assert.equal(+await pc.inputValue('#cur-mp'),15);
  const preset=await gm.evaluate(()=>{renderDungeonPresetSelect();const p=window.dungeonPresetsAuto.find(p=>p.name==='Место крушения Бегущего по льду');return p.id;});
  await gm.evaluate(id=>{document.getElementById('dungeon-preset-select').value=id;onDungeonPresetPicked();window.confirm=()=>true;deployDungeonToSession();},preset);
  await S.until('Диджа',()=>H.store['sessions/'+code].doc.enemies.some(e=>e.name==='Диджа'));
  const d=H.store['sessions/'+code].doc.enemies.find(e=>e.name==='Диджа');
  assert.equal(d.equip.worn.length,4);assert.equal(d.corpseLoot.items.filter(i=>i.name.endsWith('Мародёра')).length,4);assert.equal(d.resist.physical,9);assert.equal(d.resist.fire,20);assert.equal(d.weaponDamagePct,16);
  assert.deepEqual(H.issues,[]);
  console.log('OK: 7.5 weight, two bows, all Marauder values and set, bow resisted absorption, named carrier');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
