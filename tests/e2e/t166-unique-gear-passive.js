const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[pc],H}=await S.setupSession();
 try{
  const r=await pc.evaluate(()=>{
   finishCreation(); const put=name=>{const p=allItems.find(i=>i.name===name);if(!p)throw Error(name);const i={...p,itemId:name,count:1};playerInventory.push(i);equippedSlots[p.slot==='amulet'?'neck':p.slot]=i.itemId;return i;};
   const names=['Шлем дезертира Стражи Рассвета','Броня дезертира Стражи Рассвета','Перчатки дезертира Стражи Рассвета','Сапоги дезертира Стражи Рассвета','Щит дезертира Стражи Рассвета'];
   const parts=names.map(put), key='дезертира Стражи Рассвета',rows=[];
   for(const p of parts){equippedSlots[p.slot]=null;rows.push({active:gearSetActive(key),count:gearSetCount(key),cut:getGearSpellCostCut().restor});equippedSlots[p.slot]=p.itemId;}
   const test=name=>{const p=put(name);const s={text:getGearTextBonuses(),special:getGearSpecialBonuses(),bon:getEquipmentEnchantBonuses(),cut:getGearSpellCostCut()};equippedSlots[p.slot==='amulet'?'neck':p.slot]=null;return s;};
   for(const p of parts)equippedSlots[p.slot]=null;
   return {rows,brurid:test('Кольцо Брурида'),gauldur:test('Амулет Голдура'),knowledge:test('Оберег Знаний'),eye:test('Око Войны'),battle:test('Зов Битвы'),rune:test('Перст Забытых Рун'),maestro:test('Головоломка Мзарка'),snake:test('Амулет Гремучих Змей'),kadak:test('Кольцо Кадака Мезальфа'),hood:test('Капюшон Черного стража'),robe:test('Рваный Балахон отшельника')};
  });
  assert.equal(r.rows.length,5);for(const q of r.rows){assert.equal(q.active,true);assert.equal(q.count,4);assert.ok(q.cut>=25);}
  console.log(JSON.stringify(r));
  assert.equal(r.brurid.bon.hp,50);assert.equal(r.brurid.bon.mp,50);
  assert.equal(r.gauldur.bon.hp,50);assert.equal(r.gauldur.bon.mp,50);assert.equal(r.gauldur.bon.resistArrow,20);assert.equal(r.gauldur.special.weaponBaseFlat,10);
  assert.equal(r.knowledge.text.stat.wis,4);assert.equal(r.knowledge.bon.mp,75);assert.equal(r.knowledge.special.spellPowerPct,15);
  assert.equal(r.eye.text.stat.con,2);assert.equal(r.eye.bon.speed,5);assert.equal(r.eye.bon.armor,50);
  assert.equal(r.battle.text.stat.str,3);assert.equal(r.battle.bon.hp,20);assert.equal(r.battle.special.reflectMeleePct,10);
  assert.equal(r.rune.text.stat.int,3);assert.equal(r.rune.cut.all,10);
  assert.equal(r.maestro.bon.mp,110);assert.equal(r.maestro.bon.armor,100);assert.equal(r.maestro.text.skillPts['изменения'],15);
  assert.equal(r.snake.bon.speed,5);assert.equal(r.kadak.bon.armor,60);assert.equal(r.kadak.bon.hp,40);assert.equal(r.kadak.bon.resistMagic,10);
  assert.equal(r.hood.special.pricesPct,25);assert.equal(r.robe.bon.hp,-100);assert.equal(r.robe.cut.destr,25);
  assert.deepEqual(H.issues,[]);
  console.log('OK: shield substitutes every piece, source jewelry and robe effects');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
