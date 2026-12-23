const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[p],H}=await S.setupSession();
 try {
  const result=await p.evaluate(()=>{
   window.alert=()=>{};window.confirm=()=>true;
   const report=[];
   const vals=()=> {
     const d=_buildAndSaveData(false,false,false,true);
     const original=document.getElementById('active-combat-weapon').value;
     document.getElementById('active-combat-weapon').value='melee';
     const m=window.StBonuses.computePlayerWeaponAttack(collectPlayerAttackInput());
     document.getElementById('active-combat-weapon').value='ranged';
     const r=window.StBonuses.computePlayerWeaponAttack(collectPlayerAttackInput());
     document.getElementById('active-combat-weapon').value=original;
     return { ...getActiveEffectBonuses(),...Object.fromEntries(Object.entries(computeTotalResistances()).map(([k,v])=>['res_'+k,v])),pct:getActivePercentBonuses().weaponDamagePercent, spell:computeSpellDamage('Тест','destr',100,'frost').dmg,melee:m.totalDmg,ranged:r.totalDmg,trueDamage:m.trueDmg,absorb:d.gearSpecial.foodAbsorbPct,elo:getActiveSkillRollBonus('Красноречие'),stealth:getActiveSkillRollBonus('Скрытность'),illusion:getActiveSkillRollBonus('Иллюзия'),restor:getActiveSkillRollBonus('Восстановление')};
   };
   const give=(n,q)=>{const a=cookingIngredients[n];if(!a)throw Error('Missing '+n);addToInventory(n,n,q,a.weight,a.category,'',{price:a.price});};
   for(const rec of recipes) {
     playerInventory=[]; activeTimedEffects=[]; potSelections={}; updateAll();
     const before=vals();
     rec.ingredients.forEach(x=>give(x.name,x.qty));
     rec.ingredients.forEach(x=>setPotQty(x.name,x.qty,x.qty));
     cookFood();
     const dish=playerInventory.find(i=>i.name===rec.name);
     if(!dish)throw Error('Cooking '+rec.name+': '+document.getElementById('kitchen-result').innerText);
     const residue=rec.ingredients.reduce((n,x)=>n+countInInventory(x.name),0);
     const effect=dish.effect;
     // Both paths must consume food, not classify it as a potion.
     (report.length%2?useInventoryItem:eatAnyFood)(dish.itemId);
     updateAll();
     const after=vals(), diffs=Object.fromEntries(Object.keys(before).map(k=>[k,after[k]-before[k]]));
     report.push({name:rec.name,effect,remaining:playerInventory.filter(x=>x.name===rec.name).length,residue,known:knownCookRecipes[rec.name]?.finalEffect,food:activeTimedEffects.map(e=>({food:e.fromFood,turns:e.turnsRemaining})),diffs});
   }
   return report;
  });
  const expected=[
   ['hp',24],['spell',12],['melee',12],['hp',24],['res_poison',12],['speed',6],['armor',24],['mp',30],['absorb',12],['res_disease',30],['weight',24],['res_poison',24],['trueDamage',12],['res_magic',12],['pct',6],['res_fire',12],['res_frost',12],['res_shock',12],['hp',24],['mp',36],['speed',6],
   ['mp',24],['weight',24],['res_poison',18],['res_frost',12],['spell',12],['res_magic',18],['mp',24],['armor',24],['res_fire',12,'res_frost',12],['res_disease',30],['elo',1],['weight',36],['hp',24],['stealth',2],['res_frost',18],['melee',24],['hp',30],['pct',6],['mp',30],['res_poison',30],['res_magic',18],['armor',30],['illusion',1,'restor',1]
  ];
  assert.equal(result.length,44);
  result.forEach((v,i)=>{
    const ex=expected[i];assert.equal(v.diffs[ex[0]],ex[1],v.name+' '+ex[0]);
    if(ex[2])assert.equal(v.diffs[ex[2]],ex[3],v.name+' '+ex[2]);
    if(ex[0]==='melee')assert.equal(v.diffs.ranged,0,v.name+' не для дальнего боя');
    assert.equal(v.residue,0,v.name+' продукты');assert.equal(v.remaining,0,v.name+' съедено');
    assert.equal(v.known,v.effect,v.name+' запись рецепта');assert.deepEqual(v.food,[{food:true,turns:75}],v.name+' длительность');
  });
  assert.deepEqual(H.issues,[]);
  console.log('44/44 блюда: точный состав, расход, запись, употребление и фактический игровой бонус.');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
