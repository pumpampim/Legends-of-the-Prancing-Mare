const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await p1.evaluate(()=>{
    document.getElementById('char-race').value='khajiit';
    addToInventory('secret-suit','Личная уникальная броня',1,10,'Броня','секретное описание',{slot:'chest',armorType:'Тяжёлая',armorValue:20});
    addToInventory('secret-axe','Стальной топор',1,5,'Оружие','секретное описание',{slot:'melee',weaponType:'onehand:топор',weaponDmg:10});
    equippedSlots.chest=playerInventory.find(i=>i.name==='Личная уникальная броня').itemId;
    equippedSlots.meleeWeapon=playerInventory.find(i=>i.name==='Стальной топор').itemId;
    document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);
  });
  await S.until('cosmetic sync',()=>party().participants.p1.sceneActorProfile?.raceId==='khajiit'&&party().participants.p1.sceneActorProfile?.equipment.some(i=>i.visualKind==='axe'));
  const packed=JSON.stringify(party().participants.p1.sceneActorProfile);assert.doesNotMatch(packed,/секретное|secret-|Личная|Стальной топор/);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>party().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();await p.frameLocator('#scene-frame').locator('#scene-city-enter').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),ally=f2.locator('[data-token-key="p_p1"]');
  await ally.locator('[data-actor-body="khajiit-heavy"]').waitFor();assert.equal(await ally.locator('[data-actor-gear="axe"]').count(),1);
  // Conjuration actually replaces weapon, including visual feedback for both clients.
  await p1.evaluate(()=>{performSummon(summonTemplates.find(x=>x.name==='Призванный меч'),false);saveLocalStorage(true);});
  await f1.locator('#scene-token [data-actor-bound="true"][data-actor-gear="sword"]').waitFor({state:'attached'});
  await ally.locator('[data-actor-bound="true"][data-actor-gear="sword"]').waitFor({state:'attached'});
  assert.equal(await ally.locator('[data-actor-gear="axe"]').count(),0);
  await p1.evaluate(()=>{const s=activeSummons.find(x=>x.name==='Призванный меч');dismissSummon(s.id);saveLocalStorage(true);});
  await ally.locator('[data-actor-gear="axe"]').waitFor({state:'attached'});assert.equal(await ally.locator('[data-actor-bound]').count(),0);
  assert.deepEqual(H.issues,[]);
  console.log('PASS actual race and armor, shared active weapon, bound weapon glow / restoration in own and other scene, no private item data');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
