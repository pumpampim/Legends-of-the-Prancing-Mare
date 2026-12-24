const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 try{
  for(const hero of [p,p2])await hero.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const ids=await p.evaluate(()=>{
   addToInventory('test-armor','Железная кираса',1,5,'Тяжелая броня','',{slot:'chest',armorType:'heavy',armorValue:20});
   addToInventory('test-sword','Железный меч',1,2,'Оружие','',{slot:'melee',weaponType:'onehand:меч',weaponDmg:12});
   addToInventory('test-sword2','Стальной меч',1,2,'Оружие','',{slot:'melee',weaponType:'onehand:меч',weaponDmg:16});
   addToInventory('test-bow','Длинный лук',1,2,'Оружие','',{slot:'ranged',weaponType:'ranged:лук',weaponDmg:12});
   addToInventory('test-sheath1','Ножны для меча',1,1,'Снаряжение','',{sheathKind:'sword'});
   addToInventory('test-sheath2','Вторые ножны для меча',1,1,'Снаряжение','',{sheathKind:'sword'});
   const id=n=>playerInventory.find(i=>i.name===n).itemId;
   sheathSlots=normalizeSheathSlots({belt1:{id:id('Ножны для меча')},belt2:{id:id('Вторые ножны для меча')}});
   updateAll();saveLocalStorage(true);return {armor:id('Железная кираса'),sword:id('Железный меч'),other:id('Стальной меч'),bow:id('Длинный лук'),speed:Number(document.getElementById('val-speed').value)};
  });
  await S.until('inventory saved',()=>sheet().inventory?.some(i=>i.itemId===ids.armor)||sheet().playerInventory?.some(i=>i.itemId===ids.armor)||party().participants.p1?.speed===ids.speed);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('city',()=>party().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  for(const hero of [p,p2]){await hero.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await hero.locator('#scene-entry').click();await hero.frameLocator('#scene-frame').locator('#scene-city-enter').click();}
  const f=p.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),ally=f2.locator('[data-token-key="p_p1"]');
  await f.locator('[data-action=inventory]').click();
  await f.locator('[data-look-key]').filter({hasText:'Железная кираса'}).click();
  const old=await p.evaluate(id=>{const view=CloudSync.sceneSnapshot(),it=playerInventory.find(i=>i.itemId===id),h=MareSceneSheetActions.handsProject(view);return {action:'equipment',context:MareSceneSheetActions.context(view),itemId:id,name:it.name,pouch:false,slot:'chest',worn:false,stamp:h.stamp};},ids.armor);
  await f.getByRole('button',{name:'Надеть · Тело'}).click();await f.getByRole('button',{name:'Снять снаряжение'}).waitFor();
  await p.waitForFunction(id=>equippedSlots.chest===id,ids.armor);
  await S.until('heavy speed',()=>party().participants.p1.speed===ids.speed-10);
  await ally.locator('[data-actor-body="human-heavy"]').waitFor({state:'attached'});await f.locator('#scene-token [data-actor-body="human-heavy"]').waitFor({state:'attached'});
  assert.match(await p.evaluate(async r=>{try{await MareSceneSheetActions.execute(r,CloudSync.sceneSnapshot(),()=>{});return 'accepted';}catch(e){return e.message;}},old),/Снаряжение изменилось/);
  await f.getByRole('button',{name:'Снять снаряжение'}).click();await f.getByRole('button',{name:'Надеть · Тело'}).waitFor();await S.until('speed restored',()=>party().participants.p1.speed===ids.speed);
  await f.getByRole('button',{name:'В руках',exact:true}).click();
  await f.getByLabel('Правая рука',{exact:true}).selectOption(ids.sword);
  await f.getByLabel('Левая рука',{exact:true}).selectOption(ids.other);
  await f.getByRole('button',{name:'Подтвердить смену'}).click();
  await p.waitForFunction(id=>equippedSlots.meleeWeapon===id.sword&&equippedSlots.meleeWeaponOffhand===id.other,ids);
  await ally.locator('[data-actor-gear="sword"]').first().waitFor({state:'attached'});
  await f.getByRole('button',{name:/Убрать «Железный меч»/}).waitFor();
  await p.screenshot({path:path.join(__dirname,'out','equipment51-preview.png')});
  await p.setViewportSize({width:390,height:844});await f.getByRole('button',{name:'Подтвердить смену'}).waitFor();
  assert.equal(await f.locator('body').evaluate(()=>document.documentElement.scrollWidth),390);
  await f.getByLabel('Правая рука',{exact:true}).evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
  await p.screenshot({path:path.join(__dirname,'out','equipment51-mobile.png')});await p.setViewportSize({width:1400,height:900});

  // Enter a real battle. A sheath move is bonus only; backpack is main.
  for(const hero of [p,p2])await hero.locator('#scene-close').click();
  await gm.evaluate(()=>GmGrid.disableScene());await S.until('city closed',()=>!party().sceneControl?.enabled);
  await S.gmAddEnemy(gm,'Волк');
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();});
  await S.until('battle',()=>party().sceneControl?.enabled&&party().grid);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('deployed',()=>party().grid.tokens.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&inCombatNow());
  await p.locator('#scene-entry').click();await f.locator('[data-action=character]').click();await f.getByRole('button',{name:'В руках и ножнах'}).click();
  await f.getByRole('button',{name:/Убрать «Железный меч»/}).click();
  await p.waitForFunction(id=>sheathSlots.belt1.holds===id&&combatMarks.bonus===turnKeyNow(),ids.sword);
  assert.equal(await p.evaluate(()=>combatActionReason('swap')),'');
  await f.getByRole('button',{name:/Убрать «Стальной меч»/}).waitFor();assert.equal(await f.getByRole('button',{name:/Убрать «Стальной меч»/}).isDisabled(),true);
  assert.equal(await f.getByLabel('Правая рука',{exact:true}).locator('option[value="'+ids.sword+'"]').count(),0);
  // A new own turn allows drawing from sheath without spending main action.
  let tick=party().sessionTickCounter||0;await gm.evaluate(()=>gmAdvanceTurn('turn'));await S.until('next turn',()=>party().sessionTickCounter>tick);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&combatMarks.bonus!==turnKeyNow());
  await f.getByRole('button',{name:/Достать «Железный меч».*правая/}).click();
  await p.waitForFunction(id=>equippedSlots.meleeWeapon===id&&!sheathSlots.belt1.holds&&combatMarks.bonus===turnKeyNow(),ids.sword);
  assert.equal(await p.evaluate(()=>combatActionReason('swap')),'');
  // Choosing a bow automatically shows the left hand empty. Commit main action once.
  await f.getByLabel('Правая рука',{exact:true}).selectOption(ids.bow);
  assert.equal(await f.getByLabel('Левая рука',{exact:true}).isDisabled(),true);
  assert.equal(await f.getByLabel('Левая рука',{exact:true}).inputValue(),'');
  await f.getByRole('button',{name:'Подтвердить смену'}).click();
  await p.waitForFunction(id=>equippedSlots.rangedWeapon===id&&combatMarks.swap===turnKeyNow(),ids.bow);
  await f.getByRole('button',{name:'Подтвердить смену'}).waitFor();assert.equal(await f.getByRole('button',{name:'Подтвердить смену'}).isDisabled(),true);
  await S.until('persisted',()=>sheet().equippedSlots?.rangedWeapon===ids.bow&&sheet().combatMarks?.swap);
  await p.reload();await p.waitForFunction(id=>CloudSync.isDataReady()&&equippedSlots.rangedWeapon===id&&combatMarks.swap===turnKeyNow(),ids.bow);
  assert.equal(await p.evaluate(()=>playerHandsState().free),0);
  // Paralysis means no actions, including a bonus sheath action in the legacy UI.
  await p.evaluate(()=>{activeTimedEffects.push({effectName:'Паралич',statusFlag:'paralysis',turnsRemaining:2});});
  assert.match(await p.evaluate(()=>handsBonusReason()),/Паралич/);
  assert.deepEqual(H.issues,[]);
  console.log('PASS scene armor wear/remove and shared appearance, stale action rejected, two-handed backpack change and one bonus sheath operation, persisted combat cost and paralysis guard');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
