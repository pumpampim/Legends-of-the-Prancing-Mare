const assert=require('node:assert/strict');
const S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});await S.until('здоров',()=>read().participants.p1.curHp>0);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('город',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
  await gm.evaluate(()=>{document.getElementById('gg-city-player').value='p1';document.getElementById('gg-city-area').value='whiterun-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='underforge';return GmGrid.placeCityHero();});
  await S.until('герой у входа',()=>read().cityScenes.whiterun?.positions?.p1);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.entrances?.some(e=>e.id==='underforge'));
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.getByRole('button',{name:'Запросить вход: Нижняя кузница',exact:true}).click();await f.getByRole('button',{name:'Запрос отправлен: Нижняя кузница',exact:true}).waitFor();assert.equal(read().sceneControl.mode,'city');
  const first=structuredClone(read().cityScenes.whiterun.positions.p1),tick=read().sessionTickCounter;
  await gm.evaluate(()=>GmGrid.startCityBattle());
  await S.until('бой открыт на месте',()=>read().sceneControl?.mode==='battle'&&read().sceneControl.returnCity?.syncPositions&&read().grid.tokens.p_p1);
  assert.deepEqual({x:read().grid.tokens.p_p1.x,y:read().grid.tokens.p_p1.y},{x:first.x,y:first.y});
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
  const target=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot(),s=MareCityMaps.get('whiterun-city'),point=s.points.find(x=>x.id==='underforge');return [...GridCore.reachable(v.grid,v.pos,null,5)].map(k=>{const [x,y]=k.split('_').map(Number);return{x,y};}).find(t=>(t.x!==v.pos.x||t.y!==v.pos.y)&&GridCore.feet(t,point)<=5);});
  assert.ok(target);
  await p.evaluate(t=>{const v=CloudSync.sceneSnapshot();return CloudSync.moveSceneHero({id:v.id,rev:v.rev,sessionKey:v.sessionKey,tick:v.tick,used:v.used,fromX:v.pos.x,fromY:v.pos.y,x:t.x,y:t.y,expectedCost:5});},target);
  await gm.evaluate(()=>GmGrid.returnToCity());await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun'&&CloudSync.sceneSnapshot()?.pos);
  const saved=structuredClone(read().cityScenes.whiterun.positions.p1);
  assert.deepEqual({x:saved.x,y:saved.y},target);assert.ok(saved.rev>first.rev);
  // Clear the completed tactical grid explicitly, not implicitly via a new map.
  await gm.evaluate(()=>GmGrid.clearAll());await S.until('поле очищено',()=>Object.keys(read().grid.cells).length===0&&Object.keys(read().grid.tokens).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-city-area').value='whiterun-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='underforge';});
  await gm.evaluate(()=>GmGrid.openCityDungeon());
  await S.until('данж открыт',()=>read().sceneControl?.mode==='battle'&&read().sceneControl.templateId==='dungeon-local-whiterun-city-underforge');
  await gm.evaluate(()=>GmGrid.autoPlace());
  await S.until('герой установлен',()=>read().grid.tokens.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog&&CloudSync.sceneSnapshot()?.canMove);
  assert.deepEqual(read().cityScenes.whiterun.positions.p1,saved);assert.equal(read().sessionTickCounter,tick);
  const local=await gm.evaluate(()=>{const G=GridCore,g={w:12,h:12,cells:{'5_5':'door','6_6':'wall'},tokens:{}};return {closed:!G.passable(g,5,5),blocks:!G.lineOfSight(g,{x:4,y:5},{x:7,y:5}),opened:(g.cells['5_5']='openDoor',G.passable(g,5,5)&&G.lineOfSight(g,{x:4,y:5},{x:7,y:5}))};});
  assert.deepEqual(local,{closed:true,blocks:true,opened:true});
  await gm.evaluate(()=>GmGrid.returnToCity());
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='whiterun'&&CloudSync.sceneSnapshot()?.pos);
  assert.deepEqual(read().cityScenes.whiterun.positions.p1,saved);
  const explored=read().grid.explored.byUid.p1;
  await gm.evaluate(()=>{document.getElementById('gg-city-area').value='whiterun-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='underforge';return GmGrid.openCityDungeon();});
  await S.until('возобновлён данж',()=>read().sceneControl?.mode==='battle'&&read().sceneControl?.templateId==='dungeon-local-whiterun-city-underforge');
  assert.equal(read().grid.explored.byUid.p1,explored);assert.deepEqual(H.issues,[]);
  console.log('PASS city entrance to dungeon, master control, door LOS, city coordinates retained');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
