const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Астрид',race:'nord'},{uid:'p2',name:'Свидетель',race:'nord'}]});
 const state=()=>H.store['sessions/'+code].doc,character=()=>H.store['characters/p1'].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await p1.evaluate(()=>{
   document.getElementById('char-gender').value='female';
   const put=(name,slot,extra)=>{addToInventory('visual-'+slot+'-'+name,name,1,1,'Броня','',{slot,...extra});equippedSlots[slot==='melee'?'meleeWeapon':slot]=playerInventory.find(i=>i.name===name).itemId;};
   put('Двемерская броня','chest',{armorType:'Тяжёлая',armorValue:20,price:200});
   put('Двемерский шлем','helmet',{armorType:'Тяжёлая',armorValue:10,price:100});
   put('Двемерские перчатки','gloves',{armorType:'Тяжёлая',armorValue:5,price:50});
   put('Двемерские сапоги','boots',{armorType:'Тяжёлая',armorValue:5,price:50});
   put('Железное копьё','melee',{weaponType:'onehand:копьё',weaponDmg:10,price:50,category:'Одноручное'});
   document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);
  });
  await S.until('shared appearance',()=>state().participants.p1.sceneActorProfile?.gender==='female'&&state().participants.p1.sceneActorProfile?.equipment.some(i=>i.visualKind==='spear'));
  assert.equal(character().gender,'female');
  const profile=state().participants.p1.sceneActorProfile;
  assert.equal(profile.equipment.find(i=>i.id==='chest').variant,'dwarven-chest');
  assert(profile.equipment.some(i=>i.id==='gloves'));assert(profile.equipment.some(i=>i.id==='boots'));
  assert.doesNotMatch(JSON.stringify(profile),/Двемер|Железное копьё|visual-.*броня|armorValue|weaponDmg|price/);
  const images=await p1.evaluate(async()=>{
   const entries=[{name:'Двемерская броня',slot:'chest',armorType:'Тяжёлая',category:'Броня'},{name:'Стеклянная броня',slot:'chest',armorType:'Лёгкая',category:'Броня'},{name:'Железное копьё',slot:'melee',weaponType:'onehand:копьё',category:'Одноручное'},{name:'Железная пика',slot:'melee',weaponType:'twohand:пика',category:'Двуручное'},{name:'Рукавицы Мастера',slot:'melee',weaponType:'onehand:кастет',category:'Оружие'}];
   const uris=entries.map(i=>itemArtUrl(i));const err=[];
   for(const u of uris){const im=new Image();im.src=u;try{await im.decode();}catch(e){err.push(u);}}
   return {uris,err};
  });
  assert.deepEqual(images.err,[]);assert(images.uris.every(u=>u.includes('/gear/')));assert.equal(new Set(images.uris).size,5);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();await p.frameLocator('#scene-frame').locator('#scene-city-enter').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),ally=f2.locator('[data-token-key="p_p1"]');
  await f1.locator('#scene-token [data-actor-body="human-heavy-female"]').waitFor({state:'attached'});
  await ally.locator('[data-actor-body="human-heavy-female"]').waitFor({state:'attached'});
  for(const root of [f1.locator('#scene-token'),ally]){
   assert.equal(await root.locator('[data-actor-worn="chest"][data-actor-material="dwarven"]').count(),1);
   assert.equal(await root.locator('[data-actor-worn="gloves"]').count(),2);assert.equal(await root.locator('[data-actor-worn="boots"]').count(),2);
   assert.equal(await root.locator('[data-actor-gear="spear"]').count(),1);
  }
  await f1.locator('#scene-character-btn').click();await p1.screenshot({path:path.join(__dirname,'out','hero-dwarven-equipment.png')});
  assert.equal(await f1.locator('#scene-gear img[src*="gear/dwarven-chest"]').count(),1);
  // Switch real cuirass and weapon type while other player remains on map.
  await p1.evaluate(()=>{
   addToInventory('visual-glass','Стеклянная броня',1,5,'Броня','',{slot:'chest',armorType:'Лёгкая',armorValue:15,price:200});equippedSlots.chest=playerInventory.find(i=>i.name==='Стеклянная броня').itemId;
   addToInventory('visual-pike','Железная пика',1,5,'Двуручное','',{slot:'melee',weaponType:'twohand:пика',weaponDmg:23,price:70});equippedSlots.meleeWeapon=playerInventory.find(i=>i.name==='Железная пика').itemId;
   updateAll();saveLocalStorage(true);
  });
  await ally.locator('[data-actor-body="human-light-female"]').waitFor({state:'attached'});await ally.locator('[data-actor-gear="pike"]').waitFor({state:'attached'});
  assert.equal(await ally.locator('[data-actor-material="glass"][data-actor-worn="chest"]').count(),1);
  await p1.screenshot({path:path.join(__dirname,'out','hero-glass-equipment.png')});
  await p1.reload();await p1.waitForFunction(()=>CloudSync.isDataReady()&&document.getElementById('char-gender').value==='female');assert.equal(character().gender,'female');
  assert.deepEqual(H.issues,[]);
  console.log('PASS saved cosmetic appearance, actual material-specific body/head/limbs/weapons and icons, two player scenes, reload, no private gear fields');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
