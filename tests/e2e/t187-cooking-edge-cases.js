const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[p,ally],H}=await S.setupSession({players:[{uid:'p1',name:'Повар',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}},{uid:'p2',name:'Друг',race:'nord',sign:'warrior',stats:{str:10,dex:12,con:14,int:10,wis:10,cha:10}}]});
 const sheet=()=>H.store['characters/p1'].doc;
 try {
  const values=await p.evaluate(()=>{
   window.alert=()=>{};window.confirm=()=>true;finishCreation();
   const o={}, r=recipes[0], give=(n,q,stolen=false)=>{
     const a=cookingIngredients[n]||allItems.find(i=>i.name===n)||alchemyIngredients[n];
     if(!a)throw Error(n);
     addToInventory(n+(stolen?'#stolen':''),n,q,a.weight,a.category||'Ингредиенты для алхимии',a.effect||'',{price:a.price,stolen});
   };
   const setRec=(rec)=>{potSelections={};rec.ingredients.forEach(x=>setPotQty(x.name,x.qty,countInInventory(x.name)));};
   const idx=skillNames.indexOf('Кулинария'); document.getElementById('skill-'+idx).dataset.rawVal='30';
   // partially missing after selection: never consume vanished goods or make exact recipe for free.
   r.ingredients.forEach(x=>give(x.name,x.qty));setRec(r);
   removeFromInventoryByName('Капуста',2);cookFood();o.missing=!playerInventory.some(i=>i.name===r.name);
   // Exact recipe beats another recipe with one substitutable ingredient. Run with only the exact ingredients.
   playerInventory=[]; activeTimedEffects=[];potSelections={};
   const exact=recipes.find(x=>x.name==='Похлёбка из белянки');
   exact.ingredients.forEach(x=>give(x.name,x.qty));
   window.perkBonuses={...window.perkBonuses,cookingIngredientSubstitution:true};setRec(exact);cookFood();
   o.exact=playerInventory.some(x=>x.name===exact.name);
   // Stolen and clean count as ingredients from the same pot.
   playerInventory=[];r.ingredients.forEach(x=>give(x.name,x.qty,true));setRec(r);
   window.perkBonuses={...window.perkBonuses,cookingDishPowerPercent:0.75,cookingDurationBonus:1.5,cookingExtraDishChance:0.5};
   const rand=Math.random;Math.random=()=>0.1;try{cookFood()}finally{Math.random=rand;}
   const enhanced=playerInventory.find(i=>i.name===r.name);o.enhanced={effect:enhanced.effect,qty:enhanced.count,remaining:r.ingredients.reduce((a,x)=>a+countInInventory(x.name),0)};
   // Food limit: third dish not consumed; repeats refresh same effect, potions stay separate.
   activeTimedEffects=[]; playerInventory=[];
   const food=(n,e)=>{addToInventory(n,n,2,.5,'Блюдо',e);return n};
   const one=food('Капустный суп с картошкой','+24 хп на 75 ходов'), two=food('Томатный суп','+12 урона заклинаний на 75 ходов'),three=food('Похлёбка из оленины','+6 к скорости на 75 ходов');
   eatAnyFood(one);useInventoryItem(two); const pre=playerInventory.find(i=>i.itemId===three).count;
   useInventoryItem(three);o.limit={before:pre,after:playerInventory.find(i=>i.itemId===three).count,n:activeTimedEffects.length};
   const hp=+document.getElementById('cur-hp').value;eatAnyFood(one);o.refresh={n:activeTimedEffects.length,hpBefore:hp,hpAfter:+document.getElementById('cur-hp').value};
   // Food and potion having same effect name must not replace each other.
   applyAlchemyEffectsToSelf([{name:'Запас здоровья',magnitude:8,duration:10,kind:'max_hp'}],'Зелье');
   shortRestsUsed=0;shortRest();o.short=activeTimedEffects.map(e=>({food:e.fromFood,turns:e.turnsRemaining,name:e.name}));
   applyLongRest();o.long=activeTimedEffects.filter(e=>e.fromFood||e.fromAlchemy||e.fromItem).length;
   // Raw fish with descriptive text and stolen raw fish both deal 10, not a fake buff.
   const fish='Серебристый окунь',hpEl=document.getElementById('cur-hp');
   give(fish,1,true);const rawBefore=+hpEl.value;eatAnyFood(fish+'#stolen');o.raw={loss:rawBefore-(+hpEl.value),food:activeTimedEffects.filter(e=>e.fromFood).length};
   give('Морковь',1,true);const beforeHp=+hpEl.value;eatAnyFood('Морковь#stolen');o.veg=+hpEl.value-beforeHp;
   // Hunger only grows after a completed day without food.
   daysWithoutFood=2;give('Хлеб',1);eatAnyFood('Хлеб');nextDay();o.hunger1=daysWithoutFood;nextDay();o.hunger2=daysWithoutFood;
   // Store cooked dish effects and recipe, then close/reload.
   addToInventory('Томатный суп','Томатный суп',1,.5,'Блюдо','+12 урона заклинаний на 75 ходов');
   eatAnyFood('Томатный суп');saveLocalStorage(true);
   return o;
  });
  assert.equal(values.missing,true);assert.equal(values.exact,true);
  assert.deepEqual(values.enhanced,{effect:'+42 хп на 188 ходов',qty:2,remaining:0});
  assert.deepEqual(values.limit,{before:2,after:2,n:2});assert.equal(values.refresh.n,2);assert.equal(values.refresh.hpBefore,values.refresh.hpAfter);
  assert.equal(values.short.length,2);assert.ok(values.short.every(x=>x.food&&x.turns===37));assert.equal(values.long,0);
  assert.deepEqual(values.raw,{loss:10,food:0});assert.equal(values.veg,0);
  assert.equal(values.hunger1,0);assert.equal(values.hunger2,1);
  await S.until('эффект блюда сохранён',()=>sheet().activeTimedEffects?.some(e=>e.foodSpellFlat===12));
  assert.equal(sheet().lastMealDay,[sheet().gameYear,sheet().gameMonth,sheet().gameDayNum].join('-'));
  await p.reload();await p.waitForFunction(()=>CloudSync.isDataReady()&&activeTimedEffects.some(e=>e.foodSpellFlat===12));
  assert.equal(await p.evaluate(()=>computeSpellDamage('Тест','destr',100,'frost').dmg),112);
  // Legacy saves: the old «Исп.» button stored a food effect as a potion.
  await p.evaluate(()=>{
    activeTimedEffects=[{id:'legacy-mora',name:'Похлёбка из мора тапинеллы',effectName:'Похлёбка из мора тапинеллы',description:'6 к скорости на 75 ходов',turnsRemaining:37,fromItem:true}];
    saveLocalStorage(true);
  });
  await S.until('старый эффект записан',()=>sheet().activeTimedEffects?.some(e=>e.id==='legacy-mora'&&!e.fromFood));
  await p.reload();await p.waitForFunction(()=>CloudSync.isDataReady()&&activeTimedEffects.some(e=>e.id==='legacy-mora'&&e.fromFood&&e.speed===6));
  assert.deepEqual(await p.evaluate(()=>{let e=activeTimedEffects.find(x=>x.id==='legacy-mora');return [e.turnsRemaining,getActiveEffectBonuses().speed,getActiveEffectBonuses().hp]}),[37,6,0]);
  // GM teaching is knowledge only, and only recipient receives it.
  await gm.evaluate(()=>{document.getElementById('cook-teach-player').value='p2';document.getElementById('cook-teach-search').value='Морковный пирог';gmFindCookingRecipes();document.getElementById('cook-teach-recipe').value='Морковный пирог с глазурью';});
  await gm.evaluate(()=>gmTeachCookingRecipe());
  await ally.waitForFunction(()=>document.getElementById('kitchen-known-recipes').textContent.includes('Морковный пирог'));
  assert.equal(await ally.evaluate(()=>countInInventory('Морковный пирог с глазурью')),0);
  await gm.evaluate(()=>gmTeachCookingRecipe());
  assert.deepEqual(H.store['characters/p2'].doc.taughtCookRecipes,['Морковный пирог с глазурью']);
  assert.ok(!(sheet().taughtCookRecipes||[]).includes('Морковный пирог с глазурью'));
  assert.deepEqual(H.issues,[]);
  console.log('Крайние случаи: пропавшие продукты, точный рецепт, краденые продукты, перки, 2 блюда, отдых, сырьё, голод, перезагрузка, выдача мастером.');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
