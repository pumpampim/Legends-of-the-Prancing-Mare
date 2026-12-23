const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[pc],H}=await S.setupSession();
 try{
  const result=await pc.evaluate(()=>{
   finishCreation();const p=allItems.find(i=>i.name==='Амулет Кин');playerInventory.push({...p,itemId:p.name,count:1});equippedSlots.neck=p.name;updateAll();
   learnSpellIntoBook('conj','Аура боец');const id=customSpells.find(i=>i.name==='Аура боец').id;
   activeSummons.push({id:'living',category:'pet',name:'Волк',kind:'animal',curHp:10,maxHp:100,permanent:true},{id:'dead',category:'skeleton',name:'Убитый',curHp:0,maxHp:100,permanent:true},{id:'weapon',category:'weapon',name:'Меч',curHp:10,maxHp:100,permanent:true});
   document.getElementById('cur-mp').value=900;
   castCustomSpell(id,false);
   const v=getSummonAuras();
   tickActiveSummons();
   const health=activeSummons.map(s=>[s.id,s.curHp]);
   equippedSlots.neck=null;tickActiveSummons();const after=activeSummons.map(s=>[s.id,s.curHp]);
   return {v,health,after};
  });
  assert.equal(result.v.dmgPct,15);
  assert.deepEqual(result.health,[['living',15],['dead',0],['weapon',10]]);
  assert.deepEqual(result.after,result.health);
  assert.deepEqual(H.issues,[]);
  console.log('OK: Kin amulet aura x1.5 and 5 HP to living summoned creature, excludes dead/weapon, stops unequipped');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
