const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[pc],H,code}=await S.setupSession();
 const session=()=>H.store['sessions/'+code].doc;
 try{
  const result=await pc.evaluate(()=>{
   finishCreation();for(const n of ['Могильный холод','Кольцо Беглеца','Фамильное кольцо Серебряной Крови','Вампирическое кольцо Сильда']){
    const p=allItems.find(i=>i.name===n);playerInventory.push({...p,itemId:n,count:1});
   }
   playerCrimeState={bounties:{'Вайтран':{amount:2000},'Рифт':{amount:3000},'Предел':{amount:1999}}};
   equippedSlots.ring='Кольцо Беглеца';const speed=getEquipmentEnchantBonuses().speed;
   equippedSlots.ring='Фамильное кольцо Серебряной Крови';const sale=isSellProfileMatch({name:'Железный меч',slot:'melee',category:'Оружие'},'jeweler'),stolen=isSellProfileMatch({name:'Железный меч',slot:'melee',category:'Оружие',stolen:true},'jeweler');
   activeSummons.push({id:'s',name:'Скелет',kind:'undead',category:'skeleton',curHp:50,maxHp:100,permanent:true});
   equippedSlots.ring='Могильный холод';updateAll();const buff={hp:activeSummons[0].curHp,max:activeSummons[0].maxHp,res:summonDefense(activeSummons[0]).res.frost};
   equippedSlots.ring=null;updateAll();const clean={hp:activeSummons[0].curHp,max:activeSummons[0].maxHp,res:summonDefense(activeSummons[0]).res.frost};
   equippedSlots.ring='Вампирическое кольцо Сильда';updateAll();document.getElementById('cur-hp').value=20;saveLocalStorage(true);
   return {speed,sale,stolen,buff,clean};
  });
  assert.equal(result.speed,10);assert.equal(result.sale,true);assert.equal(result.stolen,false);
  assert.deepEqual(result.buff,{hp:50,max:110,res:20});assert.deepEqual(result.clean,{hp:50,max:100,res:0});
  await S.until('кольцо сохранено',()=>H.store['characters/p1'].doc.equippedSlots.ring==='Вампирическое кольцо Сильда'&&+H.store['characters/p1'].doc.vitals[0]===20);
  const grid={w:10,h:10,cells:{},runes:{},zones:{},tokens:{p_p1:{kind:'p',ref:'p1',x:2,y:2,size:1},e_near:{kind:'e',ref:'near',x:3,y:2,size:1},e_near2:{kind:'e',ref:'near2',x:2,y:3,size:1},e_far:{kind:'e',ref:'far',x:6,y:2,size:1}}};
  await gm.evaluate(([code,grid])=>firebase.firestore().doc('sessions/'+code).update({grid,enemies:[{id:'near',name:'Рядом',kind:'people',curHp:100,maxHp:100,resist:{}},{id:'near2',name:'Рядом 2',kind:'people',curHp:2,maxHp:100,resist:{}},{id:'far',name:'Далеко',kind:'people',curHp:100,maxHp:100,resist:{}}]}),[code,grid]);
  await pc.waitForFunction(()=>CloudSync.getSessionData()?.grid?.tokens?.e_near);
  for(let i=1;i<=3;i++){
   await S.gmNextTurn(pc);
   const tick=session().sessionTickCounter;await S.until('Кольцо Сильда обработано',()=>session().participants.p1.sildRingTick?.tick===tick);
   if(i<3)assert.equal(session().enemies[0].curHp,100);
  }
  assert.equal(session().enemies[0].curHp,95);assert.equal(session().enemies[1].curHp,0);assert.equal(session().enemies[2].curHp,100);
  await S.until('ХП поглощения',()=>+H.store['characters/p1'].doc.vitals[0]===27);
  await pc.evaluate(()=>CloudSync.applySildRingTick(CloudSync.getSessionData().sessionTickCounter));
  assert.equal(session().enemies[0].curHp,95);assert.equal(+H.store['characters/p1'].doc.vitals[0],27);
  assert.deepEqual(H.issues,[]);
  console.log('OK: bounty speed, merchant ring no stolen bypass, cold summon HP/resist, Sild third turn radius and exactly once');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
