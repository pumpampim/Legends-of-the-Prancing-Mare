'use strict';
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scenario(browser){
 const errors=[],gm=await opener(await browser.newContext(),errors)('gm.html');
 await gm.waitForSelector('#no-session-block');await gm.evaluate(()=>createSession());
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),path='sessions/'+code;
 const read=()=>gm.evaluate(async path=>(await firebase.firestore().doc(path).get({source:'server'})).data(),path);
 async function until(label,fn){const end=Date.now()+35000;while(!await fn()){if(Date.now()>end)throw Error(label);await sleep(250);}}
 const players=[];
 for(const name of ['Игрок сцены А','Игрок сцены Б']){
  const p=await opener(browser,errors)('index.html');await p.waitForFunction(()=>CloudSync.isDataReady());
  await p.evaluate(n=>{document.getElementById('char-name').value=n;finishCreation();updateAll();saveLocalStorage(true);},name);
  await p.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));
  await p.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);
  await p.waitForFunction(()=>CloudSync.getSessionData()?.status==='active');
  players.push(p);
 }
 const [a,b]=players,[uidA,uidB]=await Promise.all(players.map(p=>p.evaluate(()=>firebase.auth().currentUser.uid)));
 const keyA=await a.evaluate(uid=>GridCore.tokenKey('p',uid),uidA),keyB=await b.evaluate(uid=>GridCore.tokenKey('p',uid),uidB);
 await until('оба игрока синхронизированы',async()=>{const d=await read();return d.participants[uidA]?.curHp>0&&d.participants[uidB]?.curHp>0;});
 await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='demo-courtyard';return GmGrid.enableScene();});
 await until('сцена включена',async()=>(await read()).sceneControl?.enabled);
 await gm.waitForFunction(()=>GmGrid._state().grid.w===16);
 await gm.evaluate(k=>GmGrid._place(k,3,10),keyA);
 await until('A поставлен',async()=>(await read()).grid.tokens[keyA]?.x===3);
 await gm.waitForFunction(k=>GmGrid._state().grid.tokens[k]?.x===3,keyA);
 await gm.evaluate(k=>GmGrid._place(k,4,10),keyB);
 await until('B поставлен',async()=>(await read()).grid.tokens[keyB]?.x===4);
 await gm.evaluate(uid=>GmGrid.setSceneActor(uid),uidA);
 await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
 await b.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos?.x===4);
 const command=(p,x,y)=>p.evaluate(([x,y])=>{const s=CloudSync.sceneSnapshot();return {sessionKey:s.sessionKey,id:s.id,rev:s.rev,tick:s.tick,fromX:s.pos.x,fromY:s.pos.y,used:s.used,x,y,expectedCost:GridCore.pathFeet(s.grid,s.pos,{x,y},(x,y)=>s.tokens.some(t=>!t.own&&!t.dead&&GridCore.footprint(t).some(p=>p.x===x&&p.y===y)),s.left)};},[x,y]);
 const denied=await command(b,4,9);
 assert.equal(await b.evaluate(c=>CloudSync.moveSceneHero(c).then(()=>false,()=>true),denied),true);
 await a.locator('#scene-entry').click();
 const f=a.frameLocator('#scene-frame');await f.locator('[data-cell="3_10"].current').waitFor();
 await f.locator('[data-cell="3_9"]').click();
 await until('клик применён',async()=>(await read()).grid.tokens[keyA].y===9);
 assert.equal((await read()).grid.tokens[keyA].mv.ft,5);
 await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos?.y===9);
 const c=await command(a,3,8);
 const dup=await a.evaluate(c=>Promise.all([CloudSync.moveSceneHero(c).then(()=>true,()=>false),CloudSync.moveSceneHero(c).then(()=>true,()=>false)]),c);
 assert.equal(dup.filter(Boolean).length,1);
 await until('одно движение принято',async()=>(await read()).grid.tokens[keyA].y===8);
 let d=await read();assert.equal(d.grid.tokens[keyA].mv.ft,10);assert.equal(d.grid.tokens[keyB].y,10);
 await a.reload();await a.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.sceneSnapshot()?.pos?.y===8);
 await gm.evaluate(uid=>GmGrid.setSceneActor(uid),uidB);
 await b.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
 await b.evaluate(async c=>CloudSync.moveSceneHero(c),await command(b,4,9));
 d=await read();assert.equal(d.grid.tokens[keyB].y,9);assert.equal(d.grid.tokens[keyA].y,8);
 await gm.evaluate(()=>GmGrid.disableScene());await until('сцена закрыта',async()=>!(await read()).sceneControl.enabled);
 assert.equal((await read()).grid.tokens[keyB].y,9);
 // Реальный городской режим не переписывает боевую сетку.
 await gm.evaluate(()=>{gmMapPickSettle('Солитьюд (Хаафингар)|Солитьюд');gmMapSetParty();});
 await until('прибытие в город',async()=>(await read()).partyPos?.name==='Солитьюд');
 const preCity=await read(),before=JSON.stringify({partyPos:preCity.partyPos,currentHold:preCity.currentHold,tick:preCity.sessionTickCounter,grid:preCity.grid,day:preCity.gameDayByUid});
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
 await until('город открыт',async()=>(await read()).sceneControl?.mode==='city');
 for(const p of [a,b])await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
 const cityCmd=(p,action,extra={})=>p.evaluate(([action,extra])=>{
  const v=CloudSync.sceneSnapshot(),q={action,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,sessionKey:v.sessionKey,positionRev:v.positionRev,fromX:v.pos?.x,fromY:v.pos?.y,...extra};
  if(action==='move')q.expectedCost=GridCore.pathFeet(v.grid,v.pos,{x:q.x,y:q.y},(x,y)=>v.tokens.some(t=>!t.own&&!t.dead&&t.x===x&&t.y===y),v.grid.w*v.grid.h*5);
  return q;
 },[action,extra]);
 for(const p of [a,b])await p.evaluate(c=>CloudSync.actCityScene(c),await cityCmd(p,'enter'));
 await a.waitForFunction(()=>{const v=CloudSync.sceneSnapshot();return v?.sceneId==='solitude-city'&&v.pos;});
 await b.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos);
 for(let i=0;i<20;i++){
  const step=await a.evaluate(()=>{
   const v=CloudSync.sceneSnapshot(),s=MareCityMaps.get(v.sceneId),portal=s.portals.find(q=>q.id==='door-winking-skeever');
   if(!portal)throw Error('На актуальной карте нет входа в таверну');
   if(v.portals.some(q=>q.id===portal.id))return null;
   const occupied=(x,y)=>v.tokens.some(t=>!t.own&&!t.dead&&t.x===x&&t.y===y);
   const routes=[];
   for(let y=portal.y-1;y<=portal.y+1;y++)for(let x=portal.x-1;x<=portal.x+1;x++){
     const target={x,y};if(GridCore.feet(target,portal)>5||!GridCore.passable(v.grid,x,y)||occupied(x,y)||!GridCore.losFigures(v.grid,target,portal))continue;
     const route=GridCore.pathRoute(v.grid,v.pos,target,occupied);
     if(route?.length)routes.push(route);
   }
   routes.sort((a,b)=>a.length-b.length);
   if(!routes.length)throw Error('На актуальной карте нет маршрута к входу в таверну');
   const route=routes[0];return route[Math.min(route.length-1,Math.floor(v.speed/5))];
  });
  if(!step)break;
  await a.evaluate(c=>CloudSync.actCityScene(c),await cityCmd(a,'move',step));
  await a.waitForFunction(t=>CloudSync.sceneSnapshot()?.pos?.x===t.x&&CloudSync.sceneSnapshot()?.pos?.y===t.y,step);
 }
 await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.portals?.some(q=>q.id==='door-winking-skeever'));
 const door=await cityCmd(a,'portal',{portalId:'door-winking-skeever'});
 await a.evaluate(c=>CloudSync.actCityScene(c),door);
 await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='solitude-winking-skeever');
 assert.equal(await a.evaluate(c=>CloudSync.actCityScene(c).then(()=>false,()=>true),door),true);
 d=await read();assert.equal(d.cityScenes.solitude.positions[uidB].sceneId,'solitude-city');
 assert.equal(d.cityScenes.solitude.positions[uidA].sceneId,'solitude-winking-skeever');
 assert.equal(JSON.stringify({partyPos:d.partyPos,currentHold:d.currentHold,tick:d.sessionTickCounter,grid:d.grid,day:d.gameDayByUid}),before);
 await a.reload();await a.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.sceneSnapshot()?.sceneId==='solitude-winking-skeever');
 await gm.evaluate(()=>GmGrid.disableScene());await until('город закрыт',async()=>(await read()).sceneControl?.enabled===false);
 // Open the existing battle field with individual persisted visibility.
 await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
 await until('туман открыт',async()=>(await read()).sceneControl?.enabled&&(await read()).sceneControl?.fog);
 await gm.evaluate(uid=>GmGrid.setSceneActor(uid),uidA);
 await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove&&CloudSync.sceneSnapshot()?.fog?.radius===15);
 const fogBefore=await read();assert.ok(fogBefore.grid.explored.byUid[uidA]);assert.ok(fogBefore.grid.explored.byUid[uidB]);
 const state=await a.evaluate(()=>CloudSync.sceneSnapshot());assert.ok(state.fog.explored.length<state.grid.w*state.grid.h);
 await a.evaluate(()=>{addToInventory('Факел','Факел',1,1,'Походное снаряжение','',{type:'misc'});updateAll();saveLocalStorage(true);});
 await until('факел в сводке',async()=>(await read()).participants[uidA].sceneLightProfile?.torchPresent);
 await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.lightActions?.torchAvailable);
 await a.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actSceneLight({sessionKey:v.sessionKey,id:v.id,rev:v.rev,action:'torch',lit:true});});
 await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.lightActions?.torchLit&&CloudSync.sceneSnapshot()?.fog?.radius>=30);
 await a.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actSceneLight({sessionKey:v.sessionKey,id:v.id,rev:v.rev,action:'torch',lit:false});});
 await a.waitForFunction(()=>!CloudSync.sceneSnapshot()?.lightActions?.torchLit);

 assert.equal(state.speed,fogBefore.participants[uidA].speed);
 // One actual visible movement, with exploration committed in the same transaction.
 const next=await a.evaluate(()=>{const v=CloudSync.sceneSnapshot(),visible=new Set(v.fog.visible),busy=(x,y)=>!visible.has(GridCore.key(x,y))||v.tokens.some(t=>!t.own&&!t.dead&&t.x===x&&t.y===y);return [...GridCore.reachable(v.grid,v.pos,busy,v.left)].map(k=>{const [x,y]=k.split('_').map(Number);return{x,y};}).find(t=>t.x!==v.pos.x||t.y!==v.pos.y);});
 assert.ok(next);await a.evaluate(c=>CloudSync.moveSceneHero(c),await command(a,next.x,next.y));
 await until('исследование сохранено',async()=>{const d=await read();return d.grid.tokens[keyA].x===next.x&&d.grid.tokens[keyA].y===next.y&&!!d.grid.explored.byUid[uidA]});
 const persisted=(await read()).grid.explored.byUid[uidA];await a.reload();await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored.length>0);
 assert.equal((await read()).grid.explored.byUid[uidA],persisted);
 await gm.evaluate(()=>GmGrid.disableScene());await until('туман закрыт',async()=>(await read()).sceneControl?.enabled===false);
 assert.deepEqual(errors,[]);
 console.log('OK: реальный Firebase Emulator, единая скорость, общая боевая сетка, города, туман войны, сохранение, повтор, reload, часы и закрытие');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
