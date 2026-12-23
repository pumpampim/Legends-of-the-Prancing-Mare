const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,H,code}=await S.setupSession();
 try{
  const result=await gm.evaluate(()=>{
   renderDungeonPresetSelect();
   const cases=[['Сосновая застава','Ригель Сильная Рука','Таран'],['Грот сломанное весло','Капитан Харгар','Эльфийская секира Харгара']];
   return cases.map(([where,who,what])=>{
    const p=window.dungeonPresetsAuto.find(i=>i.name===where);
    if(!p)throw Error(where);
    return {where,who,what,preset:p.id,fixed:p.enemies.find(e=>e.name===who),loose:p.loot.flatMap(i=>i.items).filter(i=>i.name===what),quest:p.loot.flatMap(i=>i.items).filter(i=>i.name==='Алый Закат')};
   });
  });
  for(const r of result){
   assert.deepEqual(r.fixed.fixedGear,[r.what]);assert.equal(r.loose.length,0);assert.equal(r.quest.length,0);
   await gm.evaluate(id=>{document.getElementById('dungeon-preset-select').value=id;onDungeonPresetPicked();window.confirm=()=>true;deployDungeonToSession();},r.preset);
   await S.until('пресет развёрнут '+r.where,()=>H.store['sessions/'+code].doc.enemies?.some(e=>e.name===r.who));
   const enemies=H.store['sessions/'+code].doc.enemies,e=enemies.find(i=>i.name===r.who);
   assert.equal(enemies.filter(i=>i.name===r.who).length,1);
   assert.deepEqual(e.equip.hands,[r.what]);assert.equal(e.corpseLoot.items.filter(i=>i.name===r.what).length,1);
   assert.equal(enemies.filter(i=>i.name!==r.who).flatMap(i=>i.corpseLoot?.items||[]).filter(i=>i.name===r.what).length,0);
   if(r.what==='Таран')assert.equal(e.weaponDmg,28);
  }
  assert.deepEqual(H.issues,[]);
  console.log('OK: named dungeon boss equips source weapon, drops it once and not from chest or random bandit; quest weapon excluded');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
