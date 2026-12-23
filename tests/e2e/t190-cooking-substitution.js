const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[p],H}=await S.setupSession();
 try{
  const out=await p.evaluate(()=>{
   window.alert=()=>{};window.confirm=()=>true;
   const o={}, give=(n,q)=>{const a=cookingIngredients[n];addToInventory(n,n,q,a.weight,a.category,'',{price:a.price});};
   const prep=(map,extra={})=>{
    playerInventory=[];potSelections={};for(const [n,q] of Object.entries(extra))give(n,q);
    for(const [n,q] of Object.entries(map))give(n,q);
    for(const [n,q] of Object.entries(map))setPotQty(n,q,countInInventory(n));
    window.perkBonuses={...window.perkBonuses,cookingIngredientSubstitution:true};
   };
   const exact=[];for(const rec of recipes){prep(Object.fromEntries(rec.ingredients.map(x=>[x.name,x.qty])));cookFood();exact.push(playerInventory.some(x=>x.name===rec.name));}
   o.exact=exact.filter(Boolean).length;
   // Mushroom recipes have identical quantities for the interchangeable mushroom.
   const m={'Морковь':1,'Чеснок':1,'Кувшин молока':1};
   prep(m);cookFood();o.ambig={text:document.getElementById('kitchen-result').textContent,remaining:Object.keys(m).reduce((a,n)=>a+countInInventory(n),0)};
   cookWithSubstitution('Похлёбка из белянки');
   o.choice={known:knownCookRecipes['Похлёбка из белянки'].ingredients,remaining:Object.keys(m).reduce((a,n)=>a+countInInventory(n),0),dish:playerInventory.some(x=>x.name==='Похлёбка из белянки')};
   // Reported by a player: mora tapinella was caught by the earlier lютый гриб recipe.
   const mora=recipes.find(x=>x.name==='Похлёбка из мора тапинеллы');
   prep(Object.fromEntries(mora.ingredients.map(x=>[x.name,x.qty])));cookFood();
   let dish=playerInventory.find(i=>i.name===mora.name);activeTimedEffects=[];eatAnyFood(dish.itemId);
   o.moraExact={effect:dish.effect,speed:getActiveEffectBonuses().speed,hp:getActiveEffectBonuses().hp};
   prep(m);cookFood();cookWithSubstitution(mora.name);dish=playerInventory.find(i=>i.name===mora.name);activeTimedEffects=[];eatAnyFood(dish.itemId);
   o.moraSub={effect:dish.effect,speed:getActiveEffectBonuses().speed,hp:getActiveEffectBonuses().hp};
   // Explicitly loaded mora recipe, substitute white mushroom (a different exact recipe).
   // The selected dish must still give speed, not mana or HP.
   knownCookRecipes[mora.name]={ingredients:mora.ingredients,effect:mora.effect};
   prep({'Белянка':1,'Чеснок':1,'Кувшин молока':1});
   loadCookRecipe(mora.name);setPotQty('Белянка',1,1);cookFood();dish=playerInventory.find(i=>i.name===mora.name);
   activeTimedEffects=[];eatAnyFood(dish.itemId);o.moraIntent={effect:dish.effect,speed:getActiveEffectBonuses().speed,hp:getActiveEffectBonuses().hp};
   clearCookIntent();
   // Missing one type; same quantity, not another two types / fewer units.
   const r=recipes[0], base=Object.fromEntries(r.ingredients.map(i=>[i.name,i.qty]));delete base.Капуста;base.Морковь=2;
   prep(base);cookFood();o.one=playerInventory.some(i=>i.name===r.name);
   prep(base,{'Капуста':2});cookFood();o.originalAvailable=playerInventory.some(i=>i.name===r.name);
   prep({...base,Морковь:1});cookFood();o.wrongQty=playerInventory.some(i=>i.name===r.name);
   const two={...base};delete two['Лук-порей'];two.Тыква=2;prep(two);cookFood();o.two=playerInventory.some(i=>i.name===r.name);
   // Substitution perk absent.
   prep(base);window.perkBonuses={...window.perkBonuses,cookingIngredientSubstitution:false};cookFood();o.noPerk=playerInventory.some(i=>i.name===r.name);
   return o;
  });
  assert.equal(out.exact,44);
  assert.match(out.ambig.text,/нескольким рецептам/);assert.equal(out.ambig.remaining,3);
  assert.equal(out.choice.remaining,0);assert.equal(out.choice.dish,true);assert.ok(out.choice.known.some(x=>x.name==='Морковь'));
  assert.deepEqual(out.moraExact,{effect:'+6 к скорости на 75 ходов',speed:6,hp:0});
  assert.deepEqual(out.moraSub,out.moraExact);
  assert.deepEqual(out.moraIntent,out.moraExact);
  assert.equal(out.one,true);assert.equal(out.originalAvailable,false);assert.equal(out.wrongQty,false);assert.equal(out.two,false);assert.equal(out.noPerk,false);
  assert.deepEqual(H.issues,[]);
  console.log('Сочетание вкуса: все 44 точных рецепта, неоднозначная замена с выбором, неверное количество, две замены и отсутствие перка.');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
