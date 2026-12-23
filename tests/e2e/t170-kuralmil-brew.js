const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {players:[pc],H}=await S.setupSession();
 try{
  const c=await pc.evaluate(()=>{
   finishCreation(); const p=allItems.find(i=>i.name==='Амулет Куралмила');playerInventory.push({...p,itemId:p.name,count:1});equippedSlots.neck=p.name;
   const good=['Белянка','Вересковое сердце','Ветка чертополоха'];
   const other=['Абесинский окунь','Маленькие рога',''];
   for(const name of new Set([...good,...other,'Лаванда'].filter(Boolean)))addToInventory(name,name,20,0.1,'Ингредиенты для алхимии');
   const count=()=>Object.values(knownBrewRecipes).reduce((n,r)=>n+(+r.kuralmilBrews||0),0);
   const pots=()=>playerInventory.filter(i=>i.category==='Зелье').reduce((n,i)=>n+i.count,0);
   // Choose valid recipes using the game compute function, not output previews.
   const recipes=[good,other].filter(ings=>computeBrewEffects(getSharedAlchemyEffects(...ings.filter(Boolean)),'potion').effects.length);
   if(recipes.length<2)throw Error('need two recipes');
   const rows=[];
   for(let i=0;i<4;i++){const r=brewFromIngredients(recipes[i%2],'potion');if(!r.ok)throw Error('brew');rows.push([count(),pots()]);}
   saveLocalStorage(true);
   return {rows,recipes};
  });
  assert.deepEqual(c.rows,[[1,1],[2,2],[3,3],[4,4]]);
  await S.until('счётчик сохранён',()=>Object.values(H.store['characters/p1'].doc.knownBrewRecipes||{}).reduce((n,r)=>n+(+r.kuralmilBrews||0),0)===4);
  await pc.reload();await pc.waitForFunction(()=>CloudSync.isDataReady());
  const r=await pc.evaluate(recipes=>{
   const potCount=()=>playerInventory.filter(i=>i.category==='Зелье').reduce((n,i)=>n+i.count,0);
   const outcome=brewFromIngredients(recipes[1],'potion');
   const after=potCount();equippedSlots.neck=null;
   const unlinked=brewFromIngredients(recipes[0],'potion');
   return {after,last:potCount(),outcome:outcome.html,unlinked, count:Object.values(knownBrewRecipes).reduce((n,r)=>n+(+r.kuralmilBrews||0),0)};
  },c.recipes);
  assert.equal(r.after,6);assert.equal(r.last,7);assert.equal(r.count,5);assert.match(r.outcome,/изготовлено 2/);assert.ok(r.unlinked.ok);
  assert.deepEqual(H.issues,[]);
  console.log('OK: Kuralmil successful potions across two recipes, fifth doubled after reload, unequipped not counted');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
