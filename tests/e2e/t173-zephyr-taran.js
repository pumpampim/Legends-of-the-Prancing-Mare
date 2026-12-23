const assert = require('node:assert/strict');
const S = require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 try{
  const result=await pc.evaluate(()=>{
   finishCreation();
   const z=window.uniqueWeaponsData.find(i=>i.name==='Зефир');
   const old={name:'Зефир',itemId:'Зефир#test',slot:'ranged',count:1,weight:8,price:temperValue(1350,2),basePrice:1350,weaponDmg:temperValue(16,2),baseWeaponDmg:16,temperTier:2,effect:'Стреляет значительно быстрее обычного лука.'};
   const custom={...old,price:1000,weight:2,weaponDmg:22};
   enrichItemFromDb(old);enrichItemFromDb(custom);
   const blood=window.uniqueWeaponsData.find(i=>i.name==='Клинок Скала (Bloodskal Blade)');
   const oldBlade={name:blood.name,itemId:blood.name+'#test',slot:'melee',count:1,weaponType:'onehand:меч',weight:8,price:400,weaponDmg:14,baseWeaponDmg:14,effect:'Силовая атака выпускает дальнюю волну энергии'};
   enrichItemFromDb(oldBlade);
   const p=window.uniqueWeaponsData.find(i=>i.name==='Таран');
   playerInventory.push({...p,itemId:p.name,count:1,weaponDmg:p.damage});
   const str=document.getElementById('stat-str');
   updateAll();str.setAttribute('data-raw-stat',String(+str.getAttribute('data-raw-stat')+20-(+str.value)));updateAll();
   if(!applyItemToSlot(playerInventory.find(i=>i.name===p.name),'melee'))throw Error('equip');
   saveLocalStorage(true);
   return {z,old,custom,blood,oldBlade,wanted:{price:temperValue(347,2),dmg:temperValue(14,2)}};
  });
  assert.equal(result.z.damage,14);assert.equal(result.z.location,'Аркнтамз');assert.equal(result.z.weight,4);
  assert.equal(result.old.basePrice,347);assert.equal(result.old.baseWeaponDmg,14);assert.equal(result.old.price,result.wanted.price);assert.equal(result.old.weaponDmg,result.wanted.dmg);assert.equal(result.old.weight,4);
  assert.equal(result.blood.sourceCell,'F29');assert.equal(result.oldBlade.weaponDmg,21);assert.equal(result.oldBlade.weaponType,'twohand_sword');assert.equal(result.oldBlade.weight,5);assert.equal(result.oldBlade.price,500);
  assert.equal(result.custom.price,1000);assert.equal(result.custom.weight,2);assert.equal(result.custom.weaponDmg,22);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'pike-target',name:'Цель',kind:'people',curHp:100,maxHp:100,resist:{}}]}),code);
  const t=await gm.evaluate(()=>gmAdvanceTurn('turn'));await pc.waitForFunction(n=>gameTurn===n,t.turn);
  await S.until('эффекты обработаны',()=>H.store['sessions/'+code].doc.enemyTickDone===H.store['sessions/'+code].doc.sessionTickCounter);
  const r=await pc.evaluate(()=>{
   renderAttackTargetSelect();document.getElementById('attack-target-select').value='pike-target';document.getElementById('attack-action-select').value='melee';
   const orig=Math.random,dice=[0.99,0];Math.random=()=>dice.length?dice.shift():orig();try{rollPlayerAttack();}finally{Math.random=orig;}
   return {str:collectPlayerAttackInput().str,base:window.lastWeaponCombatCalc.hitModifier,log:pendingPlayerAttack?.logText};
  });
  assert.equal(r.str,20);assert.equal(r.base,5);
  assert.match(r.log,/Таран»: -2 к кубам/);
  assert.match(r.log,/к20 20\+3\)/);
  assert.deepEqual(H.issues,[]);
  console.log('OK: Zephyr table and legacy temper, Taran additive -2 to +5 attack modifier');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
