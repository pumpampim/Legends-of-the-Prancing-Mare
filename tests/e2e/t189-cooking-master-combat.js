const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession();
 const sheet=()=>H.store['characters/p1'].doc, sess=()=>H.store['sessions/'+code].doc;
 try {
  await p.evaluate(()=>{
   finishCreation();const ch=allItems.find(i=>i.name==='Миска мамонтового сыра');
   addToInventory(ch.name,ch.name,1,ch.weight,ch.category,ch.effect,{price:ch.price});
   const r=recipes.find(x=>x.name==='Суп из молюсков');addToInventory(r.name,r.name,1,r.weight,'Блюдо',r.effect);
   eatAnyFood(ch.name);eatAnyFood(r.name);
   document.getElementById('cur-mp').value=10;updateAll();saveLocalStorage(true);
  });
  await S.until('сопротивление стрелам и поглощение переданы мастеру',()=>sheet().resistances?.arrow===10&&sheet().gearSpecial?.foodAbsorbPct===10&&+sheet().vitals[1]===10);
  const old=sheet().vitals.slice();
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[{id:'wizard',name:'Тестовый маг',curHp:100,maxHp:100,curMp:100,maxMp:100,int:20,weaponDmg:10,spells:[{name:'Молния',dmg:40,cost:10}]}]}),code);
  await gm.waitForFunction(()=>[...document.getElementById('gm-attack-attacker-select').options].some(o=>o.value==='wizard'));
  const strike=async(chance)=>{
   await gm.evaluate((chance)=>{
    const a=document.getElementById('gm-attack-attacker-select');a.value='wizard';onGmAttackAttackerPicked();document.getElementById('gm-attack-target-select').value='p1';document.getElementById('gm-attack-action-select').value='spell:0';
    const orig=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;
    try{rollGmAttack()}finally{Math.random=orig}
    if(!document.getElementById('gm-attack-roll-text').textContent.includes('Попадание'))throw Error('No hit');
    window.__cookRandom=orig;Math.random=()=>chance;applyGmAttackDamage();
   },chance);
  };
  await strike(.01);
  await S.until('мастер поглотил заклинание',()=>sess().combatLog?.some(x=>x.text.includes('Суп из молюсков: заклинание поглощено')));
  await gm.evaluate(()=>{Math.random=window.__cookRandom});
  assert.deepEqual(sheet().vitals.map(Number),old.map(Number),'нет потери ХП и начисления маны');
  await strike(.99);
  await S.until('вторая атака не была поглощена',()=>+sheet().vitals[0]<+old[0]);
  await S.until('завершение второй атаки',()=>sess().combatLog?.filter(x=>x.text.includes('Тестовый маг атакует')).length===2);
  await gm.evaluate(()=>{Math.random=window.__cookRandom});
  assert.equal(+sheet().vitals[1],+old[1]);
  // Effects decay once and survive a disconnected player's catch-up.
  await p.evaluate(()=>{activeTimedEffects.filter(e=>e.fromFood).forEach(e=>e.turnsRemaining=1);saveLocalStorage(true)});
  await S.until('один ход оставлен',()=>sheet().activeTimedEffects?.filter(e=>e.fromFood).every(e=>e.turnsRemaining===1));
  H.sleep(p);await gm.evaluate(()=>gmAdvanceTurn('turn'));H.wake(p);
  await p.waitForFunction(()=>!activeTimedEffects.some(e=>e.fromFood));
  await S.until('снятые эффекты у мастера',()=>sheet().resistances?.arrow===0&&sheet().gearSpecial?.foodAbsorbPct===0);
  // Tavern actually stocks recipe dishes at catalog prices.
  await gm.evaluate(()=>{
   document.getElementById('merchant-hold-select').value='Вайтран';renderMerchantTypeSelect();document.getElementById('merchant-type-select').value='innkeeper';refreshMerchantStock();
  });
  await S.until('торговец',()=>Object.values(sess().merchantStocks||{}).some(m=>JSON.stringify(m).includes('Блюдо (кулинария)')));
  const stock=sess().merchantStocks['innkeeper@Вайтран'], itemIndex=stock.items.findIndex(i=>i.category==='Блюдо (кулинария)');
  const purchased=stock.items[itemIndex];
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({enemies:[]}),code);
  await p.waitForFunction(()=>!inCombatNow()&&CloudSync.getSessionData()?.merchantStocks?.['innkeeper@Вайтран']?.items?.length);
  await p.evaluate(()=>{document.getElementById('char-gold').value=1000;saveLocalStorage(true)});
  await S.until('золото покупателя',()=>+sheet().gold===1000);
  await p.evaluate(i=>buyFromMerchant('innkeeper@Вайтран',i,1),itemIndex);
  await S.until('купленное блюдо',()=>sheet().inventory?.some(i=>i.name===purchased.name&&i.effect===purchased.effect)&&+sheet().gold<1000);
  await p.waitForFunction(n=>playerInventory.some(i=>i.name===n),purchased.name);
  await p.evaluate(n=>eatAnyFood(playerInventory.find(i=>i.name===n).itemId),purchased.name);
  await S.until('эффект купленного блюда',()=>sheet().activeTimedEffects?.some(e=>e.name===purchased.name&&e.fromFood&&e.turnsRemaining===75));
  assert.deepEqual(H.issues,[]);
  console.log('Мастер: сопротивление стрелам от сыра, реальное поглощение заклинания без восстановления маны, ассортимент таверны.');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
