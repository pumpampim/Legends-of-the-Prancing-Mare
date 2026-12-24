const assert=require('node:assert/strict');
const {walkCity}=require('./map-walk');
const S=require('./setup');
const person=(uid,name)=>({uid,name,race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}});
(async()=>{
 const {gm,players:[p1,p2],code,H}=await S.setupSession({players:[person('p1','Бьорн'),person('p2','Астрид')]});
 const path='sessions/'+code,read=()=>H.store[path].doc,pose=(u,c='solitude')=>read().cityScenes?.[c]?.positions?.[u];
 const until=S.until;
 const marker=async city=>{
  const hold=city==='Солитьюд'?'Солитьюд (Хаафингар)':'Фолкрит';
  await gm.evaluate(([h,n])=>{gmMapPickSettle(h+'|'+n);gmMapSetParty();},[hold,city]);
  await until('party marker '+city,()=>read().partyPos?.name===city);
 };
 const openCity=async id=>gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},id);
 const closeCity=()=>gm.evaluate(()=>GmGrid.disableScene());
 const command=(p,action,extra={})=>p.evaluate(([action,extra])=>{
  const v=CloudSync.sceneSnapshot(),q={action,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,sessionKey:v.sessionKey,positionRev:v.positionRev,fromX:v.pos?.x,fromY:v.pos?.y,...extra};
  if(action==='move')q.expectedCost=GridCore.pathFeet(v.grid,v.pos,{x:q.x,y:q.y},(x,y)=>v.tokens.some(t=>!t.own&&!t.dead&&t.x===x&&t.y===y),v.grid.w*v.grid.h*5);
  return q;
 },[action,extra]);
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await until('оба здоровы',()=>read().participants.p1.curHp>0&&read().participants.p2.curHp>0);
  await openCity('solitude');assert.ok(!read().sceneControl?.enabled,'не открывать город до прибытия');
  await marker('Солитьюд');
  const before=JSON.stringify({partyPos:read().partyPos,currentHold:read().currentHold,gameDayByUid:read().gameDayByUid,tick:read().sessionTickCounter,grid:read().grid});
  await openCity('solitude');await until('город открыт',()=>read().sceneControl?.mode==='city');
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');
  await f1.locator('#scene-city-enter').click();await until('p1 в городе',()=>pose('p1')?.sceneId==='solitude-city');
  await f2.locator('#scene-city-enter').click();await until('p2 в городе',()=>pose('p2')?.sceneId==='solitude-city');
  assert.notDeepEqual([pose('p1').x,pose('p1').y],[pose('p2').x,pose('p2').y]);
  // Arbitrary local cell, then a linked tavern, while p2 stays outside.
  await walkCity(f1,12,28);await until('p1 у таверны',()=>pose('p1').x===12&&pose('p1').y===28);
  const old=await command(p1,'portal',{portalId:'door-winking-skeever'});
  await f1.locator('[data-portal="door-winking-skeever"]').click();await until('p1 внутри',()=>pose('p1').sceneId==='solitude-winking-skeever');
  assert.equal(pose('p2').sceneId,'solitude-city');
  assert.equal(await p1.evaluate(c=>CloudSync.actCityScene(c).then(()=>false,()=>true),old),true,'stale portal must reject');
  await f1.locator('#scene-title').filter({hasText:'Таверна Смеющаяся крыса'}).waitFor();
  await p1.locator('#scene-close').click();await p1.reload();await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='solitude-winking-skeever');await p1.locator('#scene-entry').click();
  await f1.getByText('Таверна Смеющаяся крыса',{exact:true}).first().waitFor();
  // p2 takes the road to the harbor, independently of p1.
  await walkCity(f2,3,32);await until('p2 у ворот',()=>pose('p2').x===3&&pose('p2').y===32);
  await f2.locator('[data-portal="city-road"]').click();await until('p2 в доках',()=>pose('p2').sceneId==='solitude-harbor');
  assert.equal(pose('p1').sceneId,'solitude-winking-skeever');
  await p2.setViewportSize({width:390,height:844});
  const playerWidth=await f2.locator('body').evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollWidth]);
  assert.equal(Math.max(...playerWidth),playerWidth[0]);
  await p2.setViewportSize({width:1400,height:900});
  assert.equal(JSON.stringify({partyPos:read().partyPos,currentHold:read().currentHold,gameDayByUid:read().gameDayByUid,tick:read().sessionTickCounter,grid:read().grid}),before);
  // Master relocates one hero, then gathers both atomically.
  await gm.evaluate(()=>{document.getElementById('gg-city-player').value='p1';document.getElementById('gg-city-area').value='solitude-city';GmGrid.cityPoints();document.getElementById('gg-city-point').value='market';return GmGrid.placeCityHero();});
  await until('p1 на рынке',()=>pose('p1').sceneId==='solitude-city'&&pose('p1').x===23);
  assert.equal(pose('p2').sceneId,'solitude-harbor');
  // Арбитражная точка с карты мастера, а не только метка здания.
  await gm.evaluate(()=>openGmTab('scene'));
  const canvas=gm.locator('#gg-city-map');
  if(!await canvas.isVisible())await gm.locator('#gg-city-panel > h2').click();
  await canvas.waitFor({state:'visible'});await canvas.scrollIntoViewIfNeeded();const bounds=await canvas.boundingBox();
  await canvas.click({position:{x:bounds.width*(23.5/68),y:bounds.height*(30.5/46)}});
  assert.equal(await gm.locator('#gg-city-point').inputValue(),'cell:23:30');
  await gm.setViewportSize({width:390,height:844});
  const masterWidth=await gm.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollWidth]);
  assert.equal(Math.max(...masterWidth),masterWidth[0],'city master mobile width '+masterWidth);
  await gm.setViewportSize({width:1400,height:900});
  await gm.evaluate(()=>GmGrid.placeCityHero());
  await until('p1 в произвольной клетке',()=>pose('p1').x===23&&pose('p1').y===30);
  await gm.evaluate(()=>GmGrid.gatherCityParty());await until('сбор',()=>pose('p2').sceneId==='solitude-city');
  assert.notDeepEqual([pose('p1').x,pose('p1').y],[pose('p2').x,pose('p2').y]);
  const saved=structuredClone(pose('p1'));
  // Moving the party on the world map closes this local movement automatically.
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='solitude-city');
  const stale=await command(p1,'move',{x:15,y:27});
  await marker('Фолкрит');
  assert.equal(await p1.evaluate(c=>CloudSync.actCityScene(c).then(()=>false,()=>true),stale),true);
  await p1.waitForFunction(()=>!CloudSync.sceneSnapshot());await closeCity();await openCity('falkreath');
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.cityId==='falkreath');await f1.locator('#scene-city-enter').click();await until('p1 в Фолкрите',()=>pose('p1','falkreath')?.sceneId==='falkreath-city');
  assert.deepEqual(pose('p1'),saved,'other city saved separately');
  const inn=await p1.evaluate(()=>MareCityMaps.get('falkreath-city').portals.find(x=>x.id==='door-dead-mans-drink'));await walkCity(f1,inn.x,inn.y);await until('p1 у меда',()=>pose('p1','falkreath').x===inn.x&&pose('p1','falkreath').y===inn.y);
  await f1.locator('[data-portal="door-dead-mans-drink"]').click();await until('p1 в таверне',()=>pose('p1','falkreath').sceneId==='falkreath-dead-mans-drink');
  await closeCity();assert.deepEqual(pose('p1'),saved);
  assert.deepEqual(H.issues,[]);
  console.log('PASS separate city positions, no travel/time, doors, reload, stale, master relocate/gather, location gate and city switching');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
