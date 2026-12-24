const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),party=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);
   addToInventory('scene-combat-axe','Стальной топор',1,5,'Оружие','',{slot:'melee',weaponType:'onehand:топор',weaponDmg:12});
   equippedSlots.meleeWeapon=playerInventory.find(i=>i.name==='Стальной топор').itemId;
   document.getElementById('active-combat-weapon').value='melee';updateAll();saveLocalStorage(true);
  });
  await S.until('sheet and actor',()=>party().participants.p1.curHp>0&&party().participants.p1.sceneActorProfile?.equipment?.some(i=>i.visualKind==='axe'));
  await gm.evaluate(async code=>{
    const ref=firebase.firestore().doc('sessions/'+code);await ref.update({enemies:[{id:'scene-foe',name:'Бандит',curHp:100,maxHp:100,speed:30,dmg:10,curMp:0,maxMp:0,armor:0,physRes:0}]});
    document.getElementById('gg-scene-template').value='whiterun-city';document.getElementById('gg-fog').checked=false;await GmGrid.enableScene();
  },code);
  await S.until('battle enabled',()=>party().sceneControl?.enabled&&party().grid);
  await gm.evaluate(async code=>{const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data(),center=MareCityMaps.get('whiterun-city').points.find(v=>v.id==='market');let a,b;for(let y=center.y-3;y<=center.y+3&&!b;y++)for(let x=center.x-4;x<=center.x+4&&!b;x++)if(GridCore.passable(d.grid,x,y)&&GridCore.passable(d.grid,x,y+1)){a={x,y};b={x,y:y+1};}await ref.update({grid:{...d.grid,tokens:{'p_p1':{kind:'p',ref:'p1',...a,size:1},'e_scene-foe':{kind:'e',ref:'scene-foe',...b,size:1}}}});await GmGrid.setSceneActor('p1');},code);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&CloudSync.sceneSnapshot().tokens.length===2);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true]').waitFor();await f.getByRole('button',{name:'Выбрать противника: Бандит'}).click();
  await f.getByLabel('Боевое действие').selectOption('melee');assert.equal(await f.getByLabel('Противник',{exact:true}).inputValue(),'scene-foe');assert.equal(await f.locator('[data-token-key="e_scene-foe"].picked-target').count(),1);
  await f.locator('#scene-power-choice').check();
  await p.evaluate(()=>{window.realRollRandom=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;});
  await f.getByRole('button',{name:'Бросить кубы'}).click();await f.locator('.look-combat-result').waitFor();
  await p.evaluate(()=>{Math.random=window.realRollRandom;});
  assert.match(await f.locator('.look-combat-text').first().textContent(),/Попадание/);
  assert.equal(party().enemies[0].curHp,100);assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);
  await f.getByRole('button',{name:/показать урон/i}).click();await f.getByRole('button',{name:'Применить урон к цели'}).waitFor();
  assert.match(await f.locator('.look-preview').textContent(),/Ожидаемый урон/);
  await p.screenshot({path:path.join(__dirname,'out','combat46-preview.png')});
  await p.evaluate(()=>{window.sceneDamageCalls=0;const original=CloudSync.applyDamageToEnemy;CloudSync.applyDamageToEnemy=function(...args){window.sceneDamageCalls++;return original.apply(this,args);};});
  const apply=f.getByRole('button',{name:'Применить урон к цели'});
  await apply.evaluate(b=>{b.click();b.click();}); // rapid duplicate event
  await S.until('damage',()=>party().enemies[0].curHp<100);
  await p.waitForFunction(()=>pendingPlayerAttack===null);
  const hp=party().enemies[0].curHp;
  assert.ok(hp<100&&hp>=0);
  assert.equal(await p.evaluate(()=>window.sceneDamageCalls),1);
  assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);
  // A later roll is invalidated if the master changes the turn before damage.
  const tick=party().sessionTickCounter||0;await gm.evaluate(()=>gmAdvanceTurn('turn'));await S.until('next tick',()=>party().sessionTickCounter>tick);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&!combatActionReason('attack'));
  await f.locator('#scene-power-choice').uncheck();
  await p.evaluate(()=>{window.realRollRandom=Math.random;let i=0;Math.random=()=>i++%2===0?.99:.01;});
  await f.getByRole('button',{name:'Бросить кубы'}).click();await f.getByRole('button',{name:/показать урон/i}).waitFor();await p.evaluate(()=>{Math.random=window.realRollRandom;});
  await f.getByRole('button',{name:/показать урон/i}).click();await f.getByRole('button',{name:'Применить урон к цели'}).waitFor();
  const next=party().sessionTickCounter;await gm.evaluate(()=>gmAdvanceTurn('turn'));await S.until('stale tick',()=>party().sessionTickCounter>next);
  await f.getByText('Ход или позиция изменились.',{exact:false}).waitFor();
  assert.equal(await f.getByRole('button',{name:'Применить урон к цели'}).count(),0);assert.equal(party().enemies[0].curHp,hp);
  assert.deepEqual(H.issues,[]);
  console.log('PASS existing roll, hit, preview and apply inside scene; rapid duplicate click single attack, no pre-apply damage');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
