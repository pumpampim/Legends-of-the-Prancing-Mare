const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),party=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{
   finishCreation();document.getElementById('cur-hp').value=10;
   const ch=allItems.find(i=>i.name==='Миска мамонтового сыра');
   addToInventory(ch.name,ch.name,2,ch.weight,ch.category,ch.effect,{price:ch.price});
   addCustomSpell('restor',{id:'scene-test-heal',school:'restor',name:'Лечение',baseCost:10,desc:'',favorite:true});
   saveSpellsAndRefresh();updateAll();saveLocalStorage(true);
  });
  await S.until('sheet and actor',()=>party().participants.p1.curHp>0&&H.store['characters/p1']?.doc?.inventory?.some(i=>i.name==='Миска мамонтового сыра'));
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>party().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
  await f.locator('[data-action=inventory]').click();await f.locator('.look-search').fill('Миска мамонтового сыра');await f.getByText('Миска мамонтового сыра',{exact:true}).first().waitFor();
  const before=await p.evaluate(()=>countInInventory('Миска мамонтового сыра'));
  await f.getByRole('button',{name:'Поесть',exact:true}).click();
  await p.waitForFunction(before=>countInInventory('Миска мамонтового сыра')===before-1,before);
  await f.locator('#scene-look-status').filter({hasText:'Предмет израсходован'}).waitFor();
  assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);
  await f.locator('#scene-look-close').click();
  await f.locator('[data-action=favorites]').click();await f.getByText('Лечение',{exact:true}).first().waitFor();
  const hp=await p.locator('#cur-hp').inputValue(),mp=await p.locator('#cur-mp').inputValue();
  const cast=f.getByRole('button',{name:'Каст',exact:true});await cast.waitFor();await cast.click();
  await p.waitForFunction(([hp,mp])=>Number(document.getElementById('cur-hp').value)>Number(hp)&&Number(document.getElementById('cur-mp').value)<Number(mp),[hp,mp]);
  await f.locator('#scene-look-status').filter({hasText:'Проверка каста'}).waitFor();
  // Exact card navigation changes no combat resources and leaves original card selected.
  await f.getByRole('button',{name:'Открыть заклинание в листе'}).click();await p.locator('#scene-sheet-dock #tab4').waitFor();assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);
  assert.equal(await p.locator('#tab4').evaluate(e=>e.classList.contains('active')),true);
  await p.locator('#card-scene-test-heal').waitFor();await p.locator('#scene-sheet-dock-back').click();await p.locator('#scene-close').click();
  // Attack preparation uses existing target/action controls, no roll or damage.
  await gm.evaluate(()=>GmGrid.disableScene());await S.until('city closed',()=>!party().sceneControl?.enabled);
  await gm.evaluate(async code=>{
    const ref=firebase.firestore().doc('sessions/'+code);await ref.update({enemies:[{id:'scene-foe',name:'Бандит',curHp:100,maxHp:100,speed:30,dmg:10,curMp:0,maxMp:0}]});
    document.getElementById('gg-scene-template').value='demo-whiterun';document.getElementById('gg-fog').checked=false;await GmGrid.enableScene();
  },code);
  await S.until('battle enabled',()=>party().sceneControl?.enabled&&party().grid);
  await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data();await ref.update({grid:{...d.grid,tokens:{'p_p1':{kind:'p',ref:'p1',x:15,y:22,size:1},'e_scene-foe':{kind:'e',ref:'scene-foe',x:15,y:21,size:1}}}});await GmGrid.setSceneActor('p1');},code);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&CloudSync.sceneSnapshot().tokens.length===2);
  await p.locator('#scene-entry').click();await f.locator('[data-action=attack]').click();await f.getByRole('button',{name:'Перейти к броску'}).waitFor();
  await f.getByLabel('Боевое действие').selectOption('melee');await f.getByLabel('Противник',{exact:true}).selectOption('scene-foe');
  await f.locator('#scene-power-choice').check();await f.getByRole('button',{name:'Перейти к броску'}).click();
  await p.locator('#scene-sheet-dock #tab6').waitFor();assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p.locator('#attack-target-select').inputValue(),'scene-foe');
  assert.equal(await p.locator('#attack-action-select').inputValue(),'melee');assert.equal(await p.locator('#chk-power-attack').isChecked(),true);
  assert.equal(party().enemies[0].curHp,100);assert.equal(await p.locator('#attack-roll-result').isVisible(),false);
  assert.deepEqual(H.issues,[]);
  console.log('PASS scene item consumption, existing self-cast, exact card navigation, visible target and power attack preparation without auto-roll');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
