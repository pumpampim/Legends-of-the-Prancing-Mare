const assert=require('node:assert/strict');
const S=require('./setup');
const person=(uid,name)=>({uid,name,race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}});
(async()=>{
 const {gm,players:[p1,p2],code,H}=await S.setupSession({players:[person('p1','Бьорн'),person('p2','Астрид')]});
 const path='sessions/'+code,read=()=>H.store[path].doc,token=u=>read().grid?.tokens?.['p_'+u];
 const command=(p,x,y)=>p.evaluate(([x,y])=>{const s=CloudSync.sceneSnapshot();return {sessionKey:s.sessionKey,id:s.id,rev:s.rev,tick:s.tick,fromX:s.pos.x,fromY:s.pos.y,used:s.used,x,y,expectedCost:GridCore.pathFeet(s.grid,s.pos,{x,y},(x,y)=>s.tokens.some(t=>!t.own&&!t.dead&&GridCore.footprint(t).some(p=>p.x===x&&p.y===y)),s.left)};},[x,y]);
 const until=S.until;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true)});
  await until('оба здоровы',()=>read().participants.p1.curHp>0&&read().participants.p2.curHp>0);
  await p1.evaluate(()=>{
    addToInventory('scene-test-sword','Стальной меч',1,10,'Оружие','',{slot:'melee',weaponDmg:9});
    const actual=playerInventory.find(i=>i.name==='Стальной меч');
    equippedSlots.meleeWeapon=actual.itemId;updateAll();saveLocalStorage(true);
  });
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';return GmGrid.enableScene()});
  await until('сцена включилась',()=>read().sceneControl?.enabled&&read().grid.w===30);
  for(const p of [p1,p2]){await p.locator('#scene-entry').click();await p.frameLocator('#scene-frame').getByText('ИГРОВАЯ СЕССИЯ',{exact:true}).waitFor();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');
  assert.match(await f1.locator('#scene-message').textContent(),/не поставил/);
  const place=(u,x,y)=>gm.evaluate(([u,x,y])=>GmGrid._place('p_'+u,x,y),[u,x,y]);
  await place('p1',15,22);await until('первый размещён',()=>token('p1')?.x===15);
  await gm.waitForFunction(()=>GmGrid._state().grid.tokens.p_p1?.x===15);
  await place('p2',16,22);await until('второй размещён',()=>token('p2')?.x===16);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
  await f1.locator('[data-cell="15_22"].current').waitFor();await f2.locator('[data-cell="16_22"].current').waitFor();
  assert.equal(await f1.locator('.other-token').count(),1);
  await f1.locator('#scene-character-btn').click();
  assert.match(await f1.locator('#scene-gear').textContent(),/Стальной меч/);
  assert.match(await f1.locator('#scene-hero-name').textContent(),/Бьорн/);
  await f1.locator('#scene-panel-close').click();
  assert.equal(await f1.locator('#scene-next').isDisabled(),true);
  const initialTick=read().sessionTickCounter||0,initialDate=JSON.stringify(read().gameDayByUid||{}),beforeP2=structuredClone(token('p2'));
  // Чужое место занято, ход второго закрыт, часы не меняются.
  await f1.locator('[data-cell="16_22"]').click();assert.equal(token('p1').x,15);
  await f2.locator('[data-cell="16_21"]').click();assert.deepEqual(token('p2'),beforeP2);
  const c2=await command(p2,16,21);
  const deny=await p2.evaluate(c=>CloudSync.moveSceneHero(c).then(()=>false,()=>true),c2);assert.equal(deny,true);
  // Один настоящий клик, общая позиция и тот же mv у мастера.
  await f1.locator('[data-cell="15_21"].reachable').click();
  await until('перемещение в облако',()=>token('p1').y===21);
  await f1.locator('[data-cell="15_21"].current').waitFor();
  await gm.waitForFunction(()=>GmGrid._state().grid.tokens.p_p1?.y===21);
  assert.equal(token('p1').mv.ft,5);assert.equal(token('p1').mv.tick,initialTick);
  assert.equal(JSON.stringify(read().gameDayByUid||{}),initialDate);
  assert.equal(read().sessionTickCounter||0,initialTick);
  const stale={...await command(p1,15,20),targetUid:'p2'};
  // Одно и то же действие из двух вкладок/повторная доставка: один успех.
  const dup=await p1.evaluate(c=>Promise.allSettled([CloudSync.moveSceneHero(c),CloudSync.moveSceneHero(c)]),stale);
  assert.equal(dup.filter(r=>r.status==='fulfilled').length,1);assert.equal(token('p1').mv.ft,10);
  assert.deepEqual(token('p2'),beforeP2);
  await f1.locator('[data-cell="15_20"].current').waitFor();
  // Сохранение позиции после закрытия и полного обновления страницы.
  await p1.locator('#scene-close').click();await p1.reload();
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos?.y===20);
  await p1.locator('#scene-entry').click();await f1.locator('[data-cell="15_20"].current').waitFor();
  // Передача хода и новый общий тик. Старый запрос не проходит.
  const old=await command(p1,15,19);await gm.evaluate(()=>GmGrid.setSceneActor('p2'));
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
  assert.equal(await p1.evaluate(c=>CloudSync.moveSceneHero(c).then(()=>false,()=>true),old),true);
  await f2.locator('[data-cell="16_21"].reachable').click();await until('движение второго',()=>token('p2').y===21);
  assert.equal(token('p2').mv.ft,5);
  await gm.evaluate(()=>gmAdvanceTurn('turn'));await until('новый тик',()=>read().sessionTickCounter===initialTick+1);
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.used===0);
  const offlineMove=await command(p2,16,20);await p2.context().setOffline(true);
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove===false);
  assert.equal(await p2.evaluate(c=>CloudSync.moveSceneHero(c).then(()=>false,()=>true),offlineMove),true);
  assert.equal(token('p2').y,21);await p2.context().setOffline(false);
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
  // Старая операция мастера не затирает новое движение.
  await gm.waitForFunction(()=>GmGrid._state().grid.tokens.p_p2?.y===21);
  const c=await command(p2,16,20), release=H.holdReads(gm,path);
  const gmPaint=gm.evaluate(()=>GmGrid._paint(13,20,'wall'));
  await S.wait(100);await p2.evaluate(c=>CloudSync.moveSceneHero(c),c);release();await gmPaint;
  assert.equal(token('p2').y,20);assert.equal(read().grid.cells['13_20'],undefined);
  await gm.waitForFunction(()=>GmGrid._state().grid.tokens.p_p2?.y===20);
  await gm.evaluate(()=>GmGrid._paint(13,20,'wall'));
  await until('новая правка мастера сохранена',()=>read().grid.cells['13_20']==='wall');
  assert.equal(token('p2').y,20);
  // Выход из сцены выключает только новый вид, не стирает карту.
  await gm.evaluate(()=>GmGrid.disableScene());await until('закрытие',()=>!read().sceneControl.enabled);
  await p2.waitForFunction(()=>!CloudSync.sceneSnapshot());
  await f2.locator('#scene-awaiting').waitFor({state:'visible'});assert.equal(await f2.locator('.scene-play').isVisible(),false);
  assert.equal(token('p2').y,20);assert.equal(read().grid.cells['13_20'],'wall');
  // Повторное открытие той же сцены не заменяет правки и фигуры.
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-whiterun';return GmGrid.enableScene()});
  await until('сцена повторно открыта',()=>read().sceneControl.enabled);
  assert.equal(token('p2').y,20);assert.equal(read().grid.cells['13_20'],'wall');
  assert.equal(read().sceneControl.activeUid,'');
  await gm.evaluate(()=>GmGrid.disableScene());
  assert.deepEqual(H.issues,[]);
  console.log('PASS master+two players: shared grid, movement ownership, stale/duplicate, reload, tick, GM race, close');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
