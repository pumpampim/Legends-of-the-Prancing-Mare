const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[p],H}=await S.setupSession();
 try{
  const out=await p.evaluate(()=>{
   window.alert=()=>{};window.confirm=()=>true;
   const o={}, r=recipes[0], give=(n,q)=>{
    const a=allItems.find(i=>i.name===n)||cookingIngredients[n]||alchemyIngredients[n];
    addToInventory(n,n,q,a.weight,a.category||'Ингредиенты для алхимии',a.effect||'',{price:a.price,slot:a.slot,armorValue:a.armor});
   };
   const rec=()=>{potSelections={};r.ingredients.forEach(x=>setPotQty(x.name,x.qty,countInInventory(x.name)));};
   const idx=skillNames.indexOf('Кулинария'); document.getElementById('skill-'+idx).dataset.rawVal='80';
   // Check the actual manifest and aggregation, not only mocked flags.
   for(const [j,step] of [[0,5],[1,1],[2,1],[3,1],[4,1],[5,1]]) {
    const el=document.querySelector('#perk-'+idx+'-'+j+'-'+step);if(!el)throw Error('Missing perk '+j);el.checked=true;
   }
   applyPerks();o.flags={power:perkBonuses.cookingDishPowerPercent,duration:perkBonuses.cookingDurationBonus,sub:perkBonuses.cookingIngredientSubstitution,extra:perkBonuses.cookingExtraDishChance,alchemy:perkBonuses.cookingAddAlchemyIngredient};
   r.ingredients.forEach(i=>give(i.name,i.qty));
   // Ingredient with a real positive alchemy effect, not part of base recipe.
   const ingredient=Object.keys(alchemyIngredients).find(n=>kitchenAlchemyFirstUseful(n)&&!r.ingredients.some(x=>x.name===n));
   give(ingredient,1);rec();
   // Avoid random extra here to assert one portion.
   const random=Math.random;Math.random=()=>0.99;try{
    document.getElementById('kitchen-alchemy-ing').value=ingredient;const prop=kitchenAlchemyFirstUseful(ingredient);
    cookFood();let dish=playerInventory.find(i=>i.name===r.name);
    o.added={effect:dish.effect,added:dish.bonusAlchemy,ingredient:countInInventory(ingredient),prop};
    eatAnyFood(dish.itemId);o.addEffects=activeTimedEffects.filter(e=>e.fromFood).map(e=>e.effectName);
   }finally{Math.random=random;}
   // Hat: exactly two daily uses with full physical recipe; the third consumes ingredients.
   playerInventory=[];activeTimedEffects=[];potSelections={};powersUsedToday={};
   give('Колпак повара',1);applyItemToSlot(playerInventory.find(x=>x.name==='Колпак повара'));r.ingredients.forEach(x=>give(x.name,x.qty));rec();
   const rem=()=>r.ingredients.reduce((a,x)=>a+countInInventory(x.name),0);
   Math.random=()=>0.99;try{cookFood();o.hat1=rem();cookFood();o.hat2=rem();cookFood();o.hat3=rem();}finally{Math.random=random;}
   o.hatUses=powersUsedToday.cook_hat_free;
   nextDay();o.reset=powersUsedToday.cook_hat_free||0;
   // Author confirmed the two free dishes can be cooked from an empty pantry.
   playerInventory=playerInventory.filter(x=>x.name==='Колпак повара');potSelections={};renderKitchenPot();
   const dishes=()=>playerInventory.filter(x=>x.name===r.name).reduce((a,x)=>a+x.count,0);
   o.hatButton=document.getElementById('kitchen-known-recipes').textContent.includes('Колпак: бесплатно');
   Math.random=()=>0.99;try{
    cookHatRecipe(r.name);o.empty1=dishes();cookHatRecipe(r.name);o.empty2=dishes();
    cookHatRecipe(r.name);o.empty3=dishes();
   }finally{Math.random=random;}
   o.emptyUses=powersUsedToday.cook_hat_free;
   return o;
  });
  assert.deepEqual(out.flags,{power:.75,duration:1.5,sub:true,extra:.5,alchemy:true});
  assert.equal(out.added.ingredient,0);assert.equal(out.added.added[0].name,out.added.prop);
  assert.match(out.added.effect,/\+42 хп на 188 ходов/);
  assert.ok(out.addEffects.includes('Капустный суп с картошкой'));
  assert.deepEqual([out.hat1,out.hat2,out.hat3,out.hatUses,out.reset],[9,9,0,2,0]);
  assert.equal(out.hatButton,true);
  assert.deepEqual([out.empty1,out.empty2,out.empty3,out.emptyUses],[1,2,2,2]);
  assert.deepEqual(H.issues,[]);
  console.log('Шесть перков кулинарии, алхимическая добавка и дневные лимиты колпака.');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
