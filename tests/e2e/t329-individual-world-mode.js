const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const read=()=>H.store['sessions/'+code].doc;
 try{
  assert.equal(read().worldMode,'individual');assert.deepEqual(read().cityAssignments,{});
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await S.until('assigned',()=>read().cityAssignments?.p1?.cityId==='whiterun'&&read().cityAssignments?.p2?.cityId==='whiterun');
  for(const p of [p1,p2]){
   await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
   await p.locator('#scene-entry').click();await p.frameLocator('#scene-frame').locator('#scene-city-enter').click();
   await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  }
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');
  const previous=await p1.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev,fromX:v.pos.x,fromY:v.pos.y,action:'move',x:v.pos.x+1,y:v.pos.y,expectedCost:5};});
  const p2pos=JSON.stringify(read().cityScenes.whiterun.positions.p2);
  await gm.evaluate(()=>{const e=document.getElementById('gg-city-select');e.value='falkreath';e.dispatchEvent(new Event('change'));document.getElementById('gg-city-player').value='p1';document.getElementById('gg-city-area').value='falkreath-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='entry';return GmGrid.placeCityHero();});
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='falkreath');
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun');
  assert.equal(read().cityAssignments.p1.rev,2);assert.equal(read().cityAssignments.p2.rev,1);assert.equal(JSON.stringify(read().cityScenes.whiterun.positions.p2),p2pos);assert.equal(read().partyPos,undefined);
  assert.equal(await p1.evaluate(()=>CloudSync.heroLocation().name),'Фолкрит');assert.equal(await p2.evaluate(()=>CloudSync.heroLocation().name),'Вайтран');
  assert.equal(await p2.evaluate(()=>CloudSync.sceneSnapshot().tokens.some(t=>t.uid==='p1')),false);
  const moved=await p1.evaluate(async()=>{const v=CloudSync.sceneSnapshot();for(let y=v.pos.y-1;y<=v.pos.y+1;y++)for(let x=v.pos.x-1;x<=v.pos.x+1;x++){if(x===v.pos.x&&y===v.pos.y)continue;const cost=GridCore.pathFeet(v.grid,v.pos,{x,y},null,v.speed);if(cost){await CloudSync.actCityScene({sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev,fromX:v.pos.x,fromY:v.pos.y,action:'move',x,y,expectedCost:cost});return true;}}return false;});assert(moved);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);
  assert.match(await p1.evaluate(async command=>{try{await CloudSync.actCityScene(command);return 'incorrect';}catch(e){return e.message;}},previous),/Сцена изменилась/);
  const trade=await p1.evaluate(()=>MareScenePlayerTrade.proximity(CloudSync.getSessionData(),'p1','p2'));assert.equal(trade.ok,false);
  await f1.locator('image[data-art-loaded=true][href*="falkreath-city"]').waitFor();await f2.locator('image[data-art-loaded=true][href*="whiterun-city"]').waitFor();
  await p1.screenshot({path:path.join(__dirname,'out','individual-falkreath.png')});await p2.screenshot({path:path.join(__dirname,'out','individual-whiterun.png')});
  await p1.reload();await p1.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.sceneSnapshot()?.cityId==='falkreath');
  assert.equal(await p1.evaluate(()=>CloudSync.sceneSnapshot().positionRev),2);
  assert.equal(JSON.stringify(read().cityScenes.whiterun.positions.p2),p2pos);
  assert.deepEqual(H.issues,[]);
  console.log('PASS new GM-created individual world, two cities simultaneously, independent position/region, stale command rejection, remote trade rejection, persisted reload; legacy unchanged');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
