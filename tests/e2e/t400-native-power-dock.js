const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Аргонианин',race:'argonian'},{uid:'p2',name:'Спутник'}]}),party=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();document.getElementById('char-race').value='argonian';document.getElementById('char-sign').value='lover';updateAll();document.getElementById('cur-hp').value=10;saveLocalStorage(true);window.stForceSave();});
  await k.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.mode==='city');
  await p.setViewportSize({width:390,height:844});await p.locator('#scene-entry').click();
  const f=p.frameLocator('#scene-frame'),dock=p.locator('#scene-sheet-dock');
  await f.locator('[data-action=spells]').click();await f.getByRole('button',{name:'Особые способности',exact:true}).click();await dock.locator('#powers-panel').waitFor();
  const skin=dock.locator('button[onclick="usePower(\'histskin\')"]');const hp=await p.evaluate(()=>+document.getElementById('cur-hp').value);await skin.click();await p.waitForFunction(h=>+document.getElementById('cur-hp').value>h&&powersUsedToday.histskin,hp);
  assert.equal(await skin.isDisabled(),true);assert.equal(await dock.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  await p.keyboard.press('Escape');await dock.waitFor({state:'hidden'});assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);
  await f.getByRole('button',{name:'Ветви судьбы · управление'}).click();await dock.locator('#supernatural-status-player').waitFor();await dock.locator('#scene-sheet-dock-back').click();await dock.waitFor({state:'hidden'});
  const enemies=[{id:'near',name:'Бандит рядом',kind:'people',curHp:50,maxHp:50,wis:10},{id:'far',name:'Дальний бандит',kind:'people',curHp:50,maxHp:50,wis:10},{id:'wall',name:'За стеной',kind:'people',curHp:50,maxHp:50,wis:10}];
  await gm.evaluate(async ([code,enemies])=>{await firebase.firestore().doc('sessions/'+code).update({enemies});document.getElementById('gg-city-area').value='whiterun-city';GmGrid.cityPoints();await GmGrid.startCityBattle();},[code,enemies]);await S.until('grid active',()=>party().sceneControl?.enabled&&party().grid);
  await gm.evaluate(async code=>{const r=firebase.firestore().doc('sessions/'+code),d=(await r.get()).data();await r.update({grid:{...d.grid,cells:{'3_8':'wall'},tokens:{p_p1:{kind:'p',ref:'p1',x:3,y:7,size:1},p_p2:{kind:'p',ref:'p2',x:2,y:7,size:1},e_near:{kind:'e',ref:'near',x:4,y:7,size:1},e_far:{kind:'e',ref:'far',x:7,y:7,size:1},e_wall:{kind:'e',ref:'wall',x:3,y:9,size:1}}}});await GmGrid.setSceneActor('p1');},code);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos?.x===3&&CloudSync.sceneSnapshot()?.pos?.y===7&&CloudSync.sceneSnapshot()?.canMove);
  await f.getByRole('button',{name:'Особые способности',exact:true}).click();await dock.locator('#pow-tgt-lover_kiss').waitFor();
  assert.deepEqual(await dock.locator('#pow-tgt-lover_kiss option').evaluateAll(ns=>ns.map(n=>n.value)),['','near']);
  await gm.evaluate(()=>GmGrid.setSceneActor('p2'));await p.waitForFunction(()=>!CloudSync.sceneSnapshot()?.canMove);
  await p.evaluate(()=>{window.__powerAlerts=[];window.alert=s=>window.__powerAlerts.push(String(s));usePower('lover_kiss');});assert.equal(await p.evaluate(()=>!!powersUsedToday.lover_kiss),false);assert.match(await p.evaluate(()=>window.__powerAlerts.at(-1)),/ход другого/);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
  // Even an injected stale option cannot spend the original daily use.
  await p.evaluate(()=>{const sel=document.getElementById('pow-tgt-lover_kiss');sel.append(new Option('Дальний','far'));sel.value='far';usePower('lover_kiss');});assert.equal(await p.evaluate(()=>!!powersUsedToday.lover_kiss),false);assert.match(await p.evaluate(()=>window.__powerAlerts.at(-1)),/дальности/);
  await p.evaluate(()=>{renderPowersPanel();Math.random=()=>0;});await dock.locator('#pow-tgt-lover_kiss').selectOption('near');await dock.locator('button[onclick="usePower(\'lover_kiss\')"]').click();await S.until('actual effect',()=>party().enemies.find(e=>e.id==='near')?.statusEffects?.some(s=>s.name?.includes('Поцелуй')));assert.equal(await p.evaluate(()=>!!powersUsedToday.lover_kiss),true);assert.equal(party().enemies.find(e=>e.id==='far').statusEffects?.length||0,0);
  await dock.locator('#scene-sheet-dock-back').click();assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p.locator('#tab4').evaluate(e=>e.closest('#scene-shell')===null),true);assert.deepEqual(H.issues,[]);
  console.log('PASS native race power and Fate reference, same actual power use, range/LOS and turn rejection before daily use, real effect on selected target');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
