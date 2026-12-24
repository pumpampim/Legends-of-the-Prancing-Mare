const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'}]});const state=()=>H.store['sessions/'+code].doc;
try{
 await p.setViewportSize({width:1440,height:900});
 const result=await p.evaluate(async()=>{
  const slots={'Шлема':'helmet','Доспехи':'chest','Наручи и перчатки':'gloves','Сапоги и ботинки':'boots','Щиты':'shield'};
  const gear=[...window.armorRecipes.map(i=>({...i,slot:slots[i.slot],category:i.armorType})),...window.armorNonCraftable.map(i=>({...i,category:i.armorType})),...window.weaponRecipes,...window.weaponsNonCraftable,...window.thrownRecipes,...window.uniqueWeaponsData,...window.uniqueGearData];
  const entries=[...allItems,...gear,...Object.keys(alchemyIngredients).map(name=>({name,category:'Ингредиенты для алхимии'})),...Object.keys(cookingIngredients).map(name=>({name,category:'Продукты'})),...recipes.map(r=>({name:r.name,category:'Блюдо'}))];
  const map=new Map(),bad=[];
  for(const entry of entries){const art=itemArtUrl(entry,classifyItemBroad(entry));if(!/^img\/items(?:\/gear)?\/[a-z0-9-]+\.webp$/.test(art||''))bad.push([entry.name,art]);else map.set(art,entry.name);}
  await Promise.all([...map.keys()].map(async art=>{const im=new Image();im.src=art;try{await im.decode();if(!im.naturalWidth)bad.push([map.get(art),art]);}catch{bad.push([map.get(art),art]);}}));
  const names=['Железный меч','Стеклянный меч','Двемерский меч','Рубин','Сапфир','Золотой слиток','Серебряный слиток','Огненная соль','Морозная соль','Алый корень Нирна','Корень Нирна','Мора тапинелла','Мухомор','Яблочный пирог','Печёный картофель'];
  return {count:entries.length,paths:map.size,custom:[...map.keys()].filter(a=>a.includes('/gear/')).length,bad,examples:names.map(name=>[name,itemArtUrl(entries.find(i=>i.name===name)||{name})]),safe:MareItemVisual.url('../../bad')};
 });
 console.log("catalog result",JSON.stringify(result));
 assert.deepEqual(result.bad,[]);assert.equal(result.safe,null);assert.equal(new Set(result.examples.map(x=>x[1])).size,result.examples.length);assert.ok(result.examples.every(x=>x[1].includes('/gear/')));

 await p.evaluate(()=>{
  finishCreation();document.getElementById('char-gender').value='female';updateAll();saveLocalStorage(true);
  const slots={'Шлема':'helmet','Доспехи':'chest','Наручи и перчатки':'gloves','Сапоги и ботинки':'boots','Щиты':'shield'},catalog=[...allItems,...window.armorRecipes.map(i=>({...i,slot:slots[i.slot],category:i.armorType,armorValue:i.resistance})),...window.weaponRecipes,...window.weaponsNonCraftable];
  for(const name of ['Двемерская броня','Двемерские перчатки','Двемерские сапоги','Двемерский шлем','Стеклянный меч','Железное копьё','Сапфир','Рубин','Золотой слиток','Огненная соль','Алый корень Нирна','Мора тапинелла','Яблочный пирог','Печёный картофель']){
   const it=catalog.find(i=>i.name===name);if(!it)continue;const id='visual-catalog-'+name;addToInventory(id,name,1,it.weight,it.category,it.effect||'',it);
   if(it.slot&&['chest','gloves','boots','helmet'].includes(it.slot))equippedSlots[it.slot]=playerInventory.find(i=>i.name===name).itemId;
   if(name==='Стеклянный меч')equippedSlots.meleeWeapon=playerInventory.find(i=>i.name===name).itemId;
  }
  document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);
 });
 await S.until('equipped',()=>state().participants.p1.sceneActorProfile?.equipment.some(i=>i.variant==='glass-sword'));
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();
 await f.locator('#scene-token [data-actor-material=dwarven][data-actor-worn=chest]').waitFor({state:'attached'});
 await f.locator('#scene-token [href$="glass-sword.webp"]').waitFor({state:'attached'});
 await f.locator('#scene-zoom-in').click();await f.locator('#scene-zoom-in').click();await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();
 await p.waitForTimeout(500);await p.screenshot({path:path.join(__dirname,'out','hero-tactical-map.png')});
 await f.locator('[data-action=inventory]').click();await f.locator('#scene-look-panel').waitFor();
 const icons=await f.locator('.look-row img').evaluateAll(async images=>{for(const image of images)await image.decode();return images.map(i=>i.getAttribute('src'));});
 assert(icons.includes('img/items/gear/gem-sapphire.webp'));assert(icons.includes('img/items/gear/herb-crimson-nirnroot.webp'));assert(icons.includes('img/items/gear/glass-sword.webp'));
 await p.screenshot({path:path.join(__dirname,'out','inventory-material-icons.png')});
 assert.deepEqual(H.issues,[]);console.log('PASS entire catalogue and recipes resolve to valid item art, original material icons and actual map/inventory');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
