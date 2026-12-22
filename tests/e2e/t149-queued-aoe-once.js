const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const sess=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 const queue=()=>sess().participants.p1.pendingStatusEffects||[];
 const hp=()=>Number(sheet().vitals[0]),mp=()=>Number(sheet().vitals[1]);
 const send=e=>gm.evaluate(([code,e])=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.pendingStatusEffects':firebase.firestore.FieldValue.arrayUnion(e)}),[code,e]);
 const cleared=()=>S.until('queue cleared',()=>!queue().length);
 const ward=()=>sheet().activeTimedEffects?.find(e=>e.ward);
 const pet=id=>sheet().pets?.find(p=>p.id===id);
 const summon=id=>sheet().activeSummons?.find(p=>p.id===id);
 try{
  await pc.evaluate(()=>{finishCreation();updateAll();document.getElementById('cur-hp').value=50;document.getElementById('cur-mp').value=10;saveLocalStorage(true);
   const p=Object.getPrototypeOf(firebase.firestore().doc('sessions/test')),orig=p.update;
   p.update=function(patch,...args){if(Object.keys(patch).some(k=>k.endsWith('.pendingStatusEffects')))return new Promise(r=>setTimeout(r,3000)).then(()=>orig.call(this,patch,...args));return orig.call(this,patch,...args);};
  });
  await S.until('fixture HP/MP',()=>hp()===50&&mp()===10);
  const a={id:'area-first',cmd:'aoeHit',dmg:10,dmgType:'physical',from:'Проверка площадного урона'};
  await send(a);await S.until('atomic HP and queue',()=>hp()===40&&!queue().length);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  await send(a);await cleared();assert.equal(hp(),40);
  await pc.evaluate(()=>{activeTimedEffects.push({id:'area-ward',effectName:'Малый оберег',name:'Оберег',turnsRemaining:5,ward:{absorb:50,left:50,manaGainPct:25}});saveLocalStorage(true);});
  await S.until('ward saved',()=>ward()?.ward.left===50);
  const b={id:'area-ward-hit',cmd:'aoeHit',dmg:40,dmgType:'shock',from:'Молния'};
  await send(b);await S.until('ward consumption atomic',()=>ward()?.ward.left===10&&mp()===20&&!queue().length);assert.equal(hp(),40);
  await send(b);await cleared();assert.equal(ward().ward.left,10);assert.equal(mp(),20);
  // Remove ward, set mount and a combat summon. Remote AoE now splits correctly.
  await pc.evaluate(()=>{
   activeTimedEffects=activeTimedEffects.filter(e=>!e.ward);
   playerPets=[{id:'horse',name:'Конь',hp:30,maxHp:30,rideable:true,dead:false,icon:'🐎'}];playerRiding=true;
   activeSummons=[{id:'bone',name:'Скелет',category:'skeleton',curHp:20,maxHp:100,turnsRemaining:50,dmg:10,permanent:true,curseArmor:{bonus:50,ownTurnsRemaining:4}}];
   updateAll();document.getElementById('cur-hp').value=50;saveLocalStorage(true);
  });
  await S.until('mount and summon',()=>hp()===50&&pet('horse')?.hp===30&&summon('bone')?.curHp===20);
  const horse={id:'area-horse-share',cmd:'aoeHit',dmg:20,dmgType:'physical',from:'Волна'};
  await send(horse);await S.until('mounted split',()=>hp()===44&&pet('horse')?.hp===16&&!queue().length);
  await send(horse);await cleared();assert.equal(hp(),44);assert.equal(pet('horse').hp,16);
  const sm={id:'area-summon-hit',cmd:'aoeHit',summonId:'bone',dmg:20,dmgType:'physical',from:'Волна'};
  await send(sm);await S.until('summon armor included',()=>summon('bone')?.curHp===1&&!queue().length);
  const kill={...sm,id:'area-summon-kill',dmg:10,final:true};
  const bones=()=>sheet().inventory.find(i=>i.name==='Кучка костей')?.count||0;
  const before=bones();await send(kill);await S.until('dead summon and bone return',()=>!summon('bone')&&bones()===before+1&&!queue().length);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());await send(kill);await cleared();assert.equal(bones(),before+1);
  // Damage a pet as a direct target, not its owner.
  await send({...sm,id:'area-pet-hit',summonId:'horse',dmg:16});
  await S.until('pet death and dismount',()=>pet('horse').dead&&sheet().riding===false&&!queue().length);
  assert.equal(hp(),44);
  await send({id:'area-knock',cmd:'aoeHit',knock:true,from:'Гейзер'});
  await S.until('knock status committed',()=>sheet().activeTimedEffects.some(e=>e.id==='eff-knock')&&!queue().length);
  await pc.evaluate(()=>{
   addToInventory('Перчатки Хранителя','Перчатки Хранителя',1,1,'Тяжелая броня','',{slot:'gloves',armorType:'heavy',armorValue:5});
   applyItemToSlot(playerInventory.find(x=>x.itemId==='Перчатки Хранителя'),'gloves');
   document.getElementById('chk-defensive-stance').checked=true;keeperBarrierLeft=20;updateAll();saveLocalStorage(true);
  });
  await S.until('keeper equipped',()=>sheet().keeperBarrierLeft===20&&sheet().gearSpecial?.keeperBarrier===20);
  const oldHp=hp();const k={id:'area-keeper',cmd:'aoeHit',dmg:40,dmgType:'shock',from:'Шок'};
  await send(k);await S.until('keeper consumed',()=>sheet().keeperBarrierLeft===0&&hp()<oldHp&&!queue().length);
  const keeperHp=hp();await send(k);await cleared();assert.equal(hp(),keeperHp);assert.equal(sheet().keeperBarrierLeft,0);
  console.log('PASS HP once after reload, ward MP and capacity, horse split, summon defense/death/return item, pet death, knock, keeper barrier');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
