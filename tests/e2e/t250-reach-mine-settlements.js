const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 const oldMine='dungeon-local-karthwasten-city-left-hand',fenn='dungeon-local-karthwasten-city-fenn-gulch';
 const enter=()=>p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev});});
 const go=async(name,id)=>{if(read().sceneControl?.enabled){await gm.evaluate(()=>GmGrid.disableScene());await S.until('closed previous scene',()=>!read().sceneControl.enabled);}await gm.evaluate(n=>{gmMapPickSettle('Маркарт (Предел)|'+n);gmMapSetParty();},name);await S.until('arrived '+name,()=>read().partyPos?.name===name);await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},id);await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.cityId===id,id);};
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(()=>{
   const M=MareCityMaps,C=MareNpcCatalog,D=MareDungeonMaps,old=['Дэре','Эрит','Тором (собака)','Эннок','Виллем','Скагги Меченый','Созия Тремеллия'];
   const ids=C.list.filter(n=>old.includes(n.name));
   const src=holdsData['Маркарт (Предел)'].settlements;
   return {
    residents:ids.map(n=>[n.name,n.locations[0].settlement,M.get(n.sceneId)?.cityId,n.sceneId]),
    bel:C.list.find(n=>n.name==='Белхимах').sceneId,
    source:src.find(s=>s.name==='Шахта Левая Рука').places.flatMap(p=>p.people).map(n=>n.name),
    oldMines:M.get('karthwasten-city').buildings.map(b=>b.id),
    leftMines:M.get('left-hand-mine-city').buildings.map(b=>b.id),
    linkOld:D.linked('karthwasten-city','left-hand'),linkCorrect:D.linked('left-hand-mine-city','left-hand')?.id,linkFenn:D.linked('karthwasten-city','fenn-gulch')?.id,
    stale:MareCitySession.validPos('karthwasten',{sceneId:'karthwasten-city',mapVersion:1,x:2,y:24,rev:7}),
    oldInterior:MareCitySession.validPos('karthwasten',{sceneId:'karthwasten-dae',mapVersion:M.sceneVersion('karthwasten-dae'),x:5,y:6,rev:7}),
    audits:[M.audit(),C.audit(),D.audit()]
   };
  });
  assert.equal(data.residents.length,7);assert.ok(data.residents.every(n=>n[1]==='Шахта Левая Рука'&&n[2]==='left-hand-mine'&&n[3].startsWith('karthwasten-')));
  assert.equal(data.source.length,7);assert.equal(data.bel,'karthwasten-miners-two');
  assert.deepEqual(data.oldMines,['fenn-gulch','hall','sanuarach','miners-two','enmon']);assert.deepEqual(data.leftMines,['left-hand','dae','miners-one','skaggi']);assert.equal(data.linkOld,null);assert.equal(data.linkCorrect,oldMine);assert.equal(data.linkFenn,fenn);
  assert.equal(data.stale,false);assert.equal(data.oldInterior,false);assert.deepEqual(data.audits,[[],[],[]]);assert.deepEqual(await p.evaluate(()=>MareStations.list('left-hand-mine-city').map(s=>s.type)),['smelter']);
  await go('Картвастен','karthwasten');
  const stale={sceneId:'karthwasten-city',mapVersion:1,x:2,y:24,rev:7};
  await gm.evaluate(([code,stale])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.karthwasten.positions.p1':stale}),[code,stale]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.reason?.includes('Карта обновлена'));
  assert.deepEqual(read().cityScenes.karthwasten.positions.p1,stale);
  const tick=read().sessionTickCounter,clock=read().clockMinute;
  await enter();await S.until('re-entered after map revision',()=>read().cityScenes.karthwasten.positions.p1.mapVersion===3);
  assert.equal(read().cityScenes.karthwasten.positions.p1.rev,8);
  await p.locator('#scene-entry').click();let f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('#scene-fit').click();
  await p.screenshot({path:path.join(__dirname,'out','reach63-karthwasten.png')});
  await go('Шахта Левая Рука','left-hand-mine');await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await enter();
  const loc=await p.evaluate(()=>{
   const M=MareCityMaps,G=GridCore,S=MareStations,scene=M.get('left-hand-mine-city'),g=M.grid(scene.id),station=S.list(scene.id)[0],pts=[];
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y))pts.push({x,y});
   return {near:pts.find(p=>S.nearby(g,p,station)),far:pts.find(p=>!S.nearby(g,p,station)),station,sceneId:scene.id,mapVersion:M.sceneVersion(scene.id)};
  });
  const position=(pt,rev)=>gm.evaluate(([code,pt,loc,rev])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.left-hand-mine.positions.p1':{...pt,sceneId:loc.sceneId,mapVersion:loc.mapVersion,rev}}),[code,pt,loc,rev]);
  await position(loc.near,2);await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);
  if(!await p.locator('#scene-frame').isVisible())await p.locator('#scene-entry').click();
  f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('#scene-message').filter({hasText:'Выбери доступную клетку.'}).waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','reach63-left-hand.png')});
  await f.locator('[data-station="'+loc.station.id+'"]').click();await p.locator('#scene-sheet-dock #station-visit').waitFor();
  assert.match(await p.locator('#station-visit-title').innerText(),/Плавильня/i);
  const baseline=await p.evaluate(()=>{addToInventory('Железная руда','Железная руда',2,1,'Кузнечные ингредиенты','',{price:1});saveLocalStorage(true);return{ore:countInInventory('Железная руда'),bar:countInInventory('Железный слиток')};});
  await p.evaluate(()=>smeltItem(0));await p.waitForFunction(b=>countInInventory('Железный слиток')===b.bar+1&&countInInventory('Железная руда')===b.ore-1,baseline);
  await position(loc.far,3);await p.evaluate(()=>smeltItem(0));assert.match(await p.locator('#station-visit-message').textContent(),/Позиция у станка изменилась/);
  assert.equal(await p.evaluate(()=>countInInventory('Железная руда')),baseline.ore-1);
  await p.locator('#scene-sheet-dock-back').click();
  const saved=structuredClone(read().cityScenes['left-hand-mine'].positions.p1);
  await gm.evaluate(()=>{document.getElementById('gg-city-area').value='left-hand-mine-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='left-hand';return GmGrid.openCityDungeon();});
  await S.until('stable dungeon opened',()=>read().sceneControl?.templateId===oldMine);
  assert.deepEqual(read().cityScenes['left-hand-mine'].positions.p1,saved);
  await gm.evaluate(()=>GmGrid.returnToCity());await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='left-hand-mine'&&CloudSync.sceneSnapshot()?.pos);
  assert.deepEqual(read().cityScenes['left-hand-mine'].positions.p1,saved);
  await gm.evaluate(()=>GmGrid.clearAll());await S.until('cleared',()=>Object.keys(read().grid.cells).length===0);
  await go('Картвастен','karthwasten');
  await gm.evaluate(()=>{document.getElementById('gg-city-area').value='karthwasten-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='fenn-gulch';return GmGrid.openCityDungeon();});
  await S.until('Fenn distinct dungeon',()=>read().sceneControl?.templateId===fenn);
  assert.equal(read().sessionTickCounter,tick);assert.equal(read().clockMinute,clock);
  assert.deepEqual(H.issues,[]);
  console.log('PASS source-backed split, seven relocated NPCs, stable interior and dungeon IDs, map v3 stale rejection, distinct Fenn link, actual iron smelting, position guard, no automatic time/position changes');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
