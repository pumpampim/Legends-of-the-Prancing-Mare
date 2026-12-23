const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc,ally],H,code}=await S.setupSession({players:[
  {uid:'p1',name:'Маг',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:16,wis:14,cha:10}},
  {uid:'p2',name:'Союзник',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}
 ]});
 const session=()=>H.store['sessions/'+code].doc;
 try{
  await pc.evaluate(()=>{
   finishCreation();for(const n of ['Магическая броня','Магическая броня на цель','Барьер'])learnSpellIntoBook('alter',n);learnSpellIntoBook('restor','Малый оберег');
   for(const name of ['Амулет Гремучих Змей','Кольцо Кадака Мезальфа','Перст Забытых Рун']){
    const p=allItems.find(i=>i.name===name);if(!p)throw Error(name);
    playerInventory.push({...p,itemId:name,count:1,weaponDmg:p.damage??p.weaponDmg,effect:name==='Амулет Гремучих Змей'?'Змей 10 урона ядом 5 футов скорости передвижения':name==='Кольцо Кадака Мезальфа'?'+10% сопротивления магии • +40 ХП • +60 бронит стоимость заклинаний на 10%':p.effect});
   }
   playerInventory.push({itemId:'Железный меч',name:'Железный меч',count:1,slot:'melee',weaponType:'onehand:меч',weaponDmg:12,weight:1});
   equippedSlots.ring='Кольцо Кадака Мезальфа';
   updateAll();saveLocalStorage(true);
  });
  assert.equal(await pc.evaluate(()=>getGearSpellCostCut().all),10);
  assert.equal(await pc.evaluate(()=>getEquipmentEnchantBonuses().armor),60);
  const cast=async(name,ring,target='self')=>{
   await S.gmNextTurn(pc);
   return pc.evaluate(([name,ring,target])=>{
    activeTimedEffects=[];equippedSlots.ring=ring;updateAll();
    const id=customSpells.find(s=>s.name===name).id;
    const sel=document.querySelector('#card-'+id+' .spell-target-select');populateSpellTargetSelect(sel);sel.value=target;
    document.getElementById('cur-mp').value=900;
    castCustomSpell(id,false);
    const e=activeTimedEffects.find(x=>x.effectName===name);
    return e?{armor:e.armor??0,ward:e.ward??null,barrier:e.barrier??null}:null;
   },[name,ring,target]);
  };
  const oldArmor=await cast('Магическая броня',null),newArmor=await cast('Магическая броня','Перст Забытых Рун');
  assert.ok(oldArmor.armor>0);assert.equal(newArmor.armor,Math.round(oldArmor.armor*1.2));
  const oldWard=await cast('Малый оберег',null),newWard=await cast('Малый оберег','Перст Забытых Рун');
  assert.ok(oldWard.ward.left>0);assert.equal(newWard.ward.left,Math.round(oldWard.ward.left*1.2));
  assert.equal(newWard.armor,Math.round(oldWard.armor*1.2));
  const oldBarrier=await cast('Барьер',null),newBarrier=await cast('Барьер','Перст Забытых Рун');
  assert.equal(oldBarrier.barrier.pct,20);assert.equal(newBarrier.barrier.pct,24);assert.equal(oldBarrier.barrier.rate,newBarrier.barrier.rate);
  await cast('Магическая броня на цель','Перст Забытых Рун','ally:p2');
  await S.until('на союзника пришла магическая броня',()=>H.store['characters/p2'].doc.activeTimedEffects?.some(e=>e.effectName==='Магическая броня на цель' && e.armor===newArmor.armor));
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[
   {id:'near',name:'Цель',kind:'people',curHp:100,maxHp:100,resist:{physical:100,poison:50}},
   {id:'miss',name:'Промах',kind:'people',curHp:100,maxHp:100,resist:{physical:100,poison:50}}
  ]}),code);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.enemies?.length===2);
  await pc.evaluate(()=>{
   activeTimedEffects=[];equippedSlots.ring=null;equippedSlots.neck='Амулет Гремучих Змей';
   applyItemToSlot(playerInventory.find(i=>i.itemId==='Железный меч'),'melee');updateAll();saveLocalStorage(true);
  });
  for(const [id,miss] of [['near',false],['miss',true]]){
   await S.gmNextTurn(pc);
   const p=await pc.evaluate(([id,miss])=>{
    renderAttackTargetSelect();document.getElementById('attack-target-select').value=id;document.getElementById('attack-action-select').value='melee';
    const old=Math.random,dice=miss?[0,0.99]:[0.99,0,0.2,0.99];Math.random=()=>dice.length?dice.shift():old();
    try{rollPlayerAttack();}finally{Math.random=old;}
    if(!pendingPlayerAttack)return null;attackStepNext();return pendingPlayerAttack.intrinsicHit?.components||[];
   },[id,miss]);
   if(miss){assert.equal(p,null);continue;}
   assert.deepEqual(p,[{type:'poison',dmg:10}]);
   await pc.evaluate(()=>applyPlayerAttackDamage());await pc.waitForFunction(()=>pendingPlayerAttack===null);
  }
  assert.equal(session().enemies[0].curHp,95);assert.equal(session().enemies[1].curHp,100);assert.deepEqual(H.issues,[]);
  console.log('OK: old item text, spell cost, armor to self/ally, ward, barrier, typed poison hit/miss');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
