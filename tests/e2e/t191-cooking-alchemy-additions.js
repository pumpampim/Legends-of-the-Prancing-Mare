const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[p],H}=await S.setupSession();
 try{
  const result=await p.evaluate(()=>{
   window.alert=()=>{};window.confirm=()=>true;finishCreation();
   const r=recipes.find(x=>x.name==='Похлёбка из капусты и яблок');
   const all=[], kinds=new Set();
   const give=(n,q)=>{const a=cookingIngredients[n]||allItems.find(i=>i.name===n)||alchemyIngredients[n];addToInventory(n,n,q,a.weight,a.category||'Ингредиенты для алхимии','',{price:a.price});};
   for(const [name,item] of Object.entries(alchemyIngredients)){
    const prop=item.effects?.find(e=>alchemyBaseEffects[e]?.polarity==='positive');
    if(!prop)continue;const b=alchemyBaseEffects[prop];all.push({name,property:prop,actual:kitchenAlchemyFirstUseful(name),kind:b.kind});
    if(kinds.has(b.kind))continue;kinds.add(b.kind);
    playerInventory=[];activeTimedEffects=[];potSelections={};r.ingredients.forEach(x=>give(x.name,x.qty));give(name,1);r.ingredients.forEach(x=>setPotQty(x.name,x.qty,countInInventory(x.name)));
    window.perkBonuses={...window.perkBonuses,cookingAddAlchemyIngredient:true};document.getElementById('kitchen-alchemy-ing').value=name;
    cookFood();const dish=playerInventory.find(i=>i.name===r.name);
    if(!dish)throw Error('Missing dish '+name);
    const hp=document.getElementById('cur-hp'),mp=document.getElementById('cur-mp');hp.value=50;mp.value=10;
    if(b.kind==='cure_poison')activeTimedEffects.push({id:'poison-test',effectName:'Яд',isPoisonEffect:true,turnsRemaining:5});
    if(b.kind==='cure_disease')activeTimedEffects.push({id:'disease-test',effectName:'Болезнь: Атаксия',turnsRemaining:Infinity});
    eatAnyFood(dish.itemId);
    const e=activeTimedEffects.find(x=>x.fromFood&&x.name===r.name&&x.effectName===prop);
    all[all.length-1].test={bonus:dish.bonusAlchemy?.[0],remaining:countInInventory(name),effect:e,hp:+hp.value,mp:+mp.value,cured:!activeTimedEffects.some(x=>x.id==='poison-test'||x.id==='disease-test'),skill:b.skill?getPotionSkillBonusPercent(b.skill):null};
   }
   return {all,kinds:[...kinds]};
  });
  assert.equal(result.kinds.length,18);
  for(const entry of result.all) {
   assert.equal(entry.actual,entry.property,entry.name);
   if(!entry.test)continue;
   const t=entry.test,b=t.bonus;assert.equal(b.name,entry.property);assert.equal(b.kind,entry.kind);assert.equal(t.remaining,0,entry.name+' расход добавки');
   if(entry.kind==='heal_hp')assert.equal(t.hp,50+b.magnitude);
   else if(entry.kind==='heal_mp')assert.equal(t.mp,10+b.magnitude);
   else if(entry.kind==='cure_poison'||entry.kind==='cure_disease')assert.equal(t.cured,true);
   else {assert.ok(t.effect,entry.name+' активный эффект');assert.equal(t.effect.turnsRemaining,b.duration);assert.equal(t.effect.fromFood,true);
    const key={max_hp:'hp',max_mp:'mp',weight:'weight',speed:'speed'}[entry.kind];
    if(key)assert.equal(t.effect[key],b.magnitude);
    if(entry.kind.startsWith('res_')) assert.equal(t.effect.res[entry.kind==='res_phys'?'physical':entry.kind.slice(4)],b.magnitude);
    if(entry.kind==='dmg_pct') assert.deepEqual(t.effect.percentEffects,[{type:'weaponDamagePercent',value:b.magnitude}]);
    if(entry.kind==='invis'||entry.kind==='water') assert.equal(t.effect.statusFlag,entry.kind);
    if(entry.kind==='skill') {assert.equal(t.effect.value,b.magnitude);assert.ok(t.skill>=b.magnitude);}
   }
  }
  assert.deepEqual(H.issues,[]);
  console.log(result.all.length+' первых полезных свойств ингредиентов сверены; 18 типов добавок приготовлены и применены.');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
