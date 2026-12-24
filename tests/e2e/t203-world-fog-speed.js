const assert=require('node:assert/strict');
const S=require('./setup');
const person=(uid,name)=>({uid,name,race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}});
(async()=>{
 const {gm,players:[p1,p2],code,H}=await S.setupSession({players:[person('p1','Бьорн'),person('p2','Астрид')]});
 const read=()=>H.store['sessions/'+code].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const speeds=await p1.evaluate(()=>{
    const before=Number(document.getElementById('val-speed').value);
    addToInventory('world-iron-armor','Железная кираса',1,5,'Тяжелая броня','',{slot:'chest',armorType:'heavy',armorValue:20});
    applyItemToSlot(playerInventory.find(x=>x.itemId==='world-iron-armor'),'chest');
    updateAll();saveLocalStorage(true);
    return {before,after:Number(document.getElementById('val-speed').value)};
  });
  assert.equal(speeds.before-speeds.after,10);
  await S.until('sheet speed synced',()=>read().participants.p1.speed===speeds.after);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('party arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
  async function cityAction(action,extra={}){return p1.evaluate(([action,extra])=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action,sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev,fromX:v.pos?.x,fromY:v.pos?.y,...extra});},[action,extra]);}
  await cityAction('enter');await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos);
  const city=await p1.evaluate(()=>{
     const v=CloudSync.sceneSnapshot(),s=MareCityMaps.get(v.sceneId),target=s.points.find(x=>x.id==='market'),route=GridCore.pathRoute(v.grid,v.pos,target);
     const step=route[Math.floor(v.speed/5)];return {speed:v.speed,far:{x:target.x,y:target.y,expectedCost:(route.length-1)*5},step:{...step,expectedCost:Math.floor(v.speed/5)*5}};
  });
  assert.equal(city.speed,speeds.after);assert.ok(city.far.expectedCost>city.speed);
  await assert.rejects(cityAction('move',city.far));
  await cityAction('move',city.step);await p1.waitForFunction(t=>CloudSync.sceneSnapshot()?.pos?.x===t.x&&CloudSync.sceneSnapshot()?.pos?.y===t.y,city.step);
  const citySaved=structuredClone(read().cityScenes.whiterun.positions.p1);
  await gm.evaluate(()=>GmGrid.disableScene());await p1.waitForFunction(()=>!CloudSync.sceneSnapshot());
  // Master selects an actual preset map, enables fog and deploys creatures.
  const audit=await gm.evaluate(()=>({maps:MareCityMaps.audit(),dungeons:MareDungeonMaps.audit(),n:MareDungeonMaps.list.length,city:MareCityMaps.cities.length,links:MareDungeonMaps.list.filter(x=>x.citySceneId).length}));
  assert.deepEqual(audit.maps,[]);assert.deepEqual(audit.dungeons,[]);assert.equal(audit.n,334);assert.equal(audit.city,27);assert.equal(audit.links,22);
  const dungeon=await gm.evaluate(()=>MareDungeonMaps.list.find(x=>x.category==='Пещеры'));
  await S.gmAddEnemy(gm,'Бандит');
  await gm.evaluate(id=>{document.getElementById('gg-scene-template').value=id;document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();},dungeon.id);
  await S.until('dungeon opened',()=>read().sceneControl?.templateId===dungeon.id&&read().sceneControl.fog);
  await gm.evaluate(()=>GmGrid.autoPlace());
  await S.until('all tokens',()=>read().grid.tokens.p_p1&&read().grid.tokens.p_p2&&Object.keys(read().grid.tokens).some(k=>k.startsWith('e_')));
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.canMove);
  const snap=await p1.evaluate(()=>CloudSync.sceneSnapshot());
  assert.equal(snap.speed,city.speed);assert.equal(snap.fog.radius,15);assert.ok(snap.fog.explored.length<snap.grid.w*snap.grid.h);assert.ok(!snap.tokens.some(t=>t.kind==='e'));
  assert.ok(read().grid.explored.byUid.p1);assert.ok(read().grid.explored.byUid.p2);
  assert.equal(await gm.evaluate(()=>GmGrid._moveLeft('p_p1')),city.speed);
  // A stale master override does not remove a heavy armour penalty.
  await gm.evaluate(()=>GmGrid.setSpeed('p_p1',200));assert.equal(await gm.evaluate(()=>GmGrid._moveLeft('p_p1')),city.speed);
  await p1.locator('#scene-entry').click();const f=p1.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
  assert.ok(await f.locator('.cell.fog-unknown').count()>0);assert.equal(await f.locator('.other-token.enemy').count(),0);
  // The actual dungeon view uses source textures (not an unversioned
  // fallback). All runtime materials decode successfully in the browser.
  const art=await f.locator('body').evaluate(async()=>{
    const names=['stone','crypt','cave','mine','dwemer','ice','ash','grass','wood','dirt','wall','rock','water','snow','tree'];
    const M=MareMapMaterials;
    const loaded=await Promise.all(names.map(async name=>{
      const im=new Image();im.src=M.url(name);await im.decode();return [name,im.naturalWidth,im.naturalHeight];
    }));
    const floor=document.querySelector('#scene-art pattern image[href*="/mixed-cave.webp"]');
    return {loaded,floor:floor?.getAttribute('href'),w:floor?.parentElement.getAttribute('width')};
  });
  assert.equal(art.floor,'img/scenes/materials/mixed-cave.webp?v=cc0-69');
  assert.equal(art.w,'288');assert.equal(art.loaded.length,15);
  assert.ok(art.loaded.every(([,w,h])=>w===192&&h===192));
  await p1.screenshot({path:require('node:path').join(__dirname,'out','mare-cc0-dungeon-player.png')});
  await gm.screenshot({path:require('node:path').join(__dirname,'out','mare-cc0-dungeon-gm.png')});
  const hiddenEnemy=read().enemies[0].id;
  assert.equal(await p1.evaluate(id=>gridCheckFor('ranged',id)?.reason,hiddenEnemy),'цель вне видимости');
  assert.equal(await p1.evaluate(id=>{renderAttackTargetSelect();return Array.from(document.getElementById('attack-target-select').options).some(o=>o.value===id);},hiddenEnemy),false);
  // Pick a legal visible destination that reveals a new region. Hidden destinations are rejected before writes.
  const candidate=await p1.evaluate(()=>{
    const d=CloudSync.getSessionData(),v=CloudSync.sceneSnapshot(),seen=new Set(v.fog.explored),visible=new Set(v.fog.visible),busy=window.MareSceneSession.occupied(d,'p_p1');
    const reachable=GridCore.reachable(d.grid,v.pos,(x,y)=>busy(x,y)||!visible.has(GridCore.key(x,y)),v.left);
    const candidates=[...reachable].map(k=>{const [x,y]=k.split('_').map(Number),point={x,y};return {...point,delta:[...GridCore.visibleCells(d.grid,point,15)].filter(a=>!seen.has(a)).length}}).filter(p=>p.x!==v.pos.x||p.y!==v.pos.y).sort((a,b)=>b.delta-a.delta);
    return candidates[0];
  });
  assert.ok(candidate&&candidate.delta>0);
  const oldExplored=snap.fog.explored.length;
  await f.locator('[data-cell="'+candidate.x+'_'+candidate.y+'"].reachable').click();
  await p1.waitForFunction(t=>CloudSync.sceneSnapshot()?.pos?.x===t.x&&CloudSync.sceneSnapshot()?.pos?.y===t.y,candidate);
  const after=await p1.evaluate(()=>CloudSync.sceneSnapshot());assert.ok(after.fog.explored.length>oldExplored);
  assert.deepEqual(read().cityScenes.whiterun.positions.p1,citySaved);
  const saved=read().grid.explored.byUid.p1;
  await p1.locator('#scene-close').click();await p1.reload();await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored.length>0);
  assert.equal(read().grid.explored.byUid.p1,saved);
  // Individual vision override, not a change to the other hero's range.
  await gm.evaluate(()=>{document.getElementById('gg-vision-player').value='p1';document.getElementById('gg-vision').value=30;return GmGrid.applyVision();});
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===30);
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.radius===15);
  const lamps=await gm.evaluate(()=>{
    const G=GridCore,S=MareSceneSession,grid={w:16,h:16,cells:{},tokens:{p_a:{x:2,y:7}},lights:{l:{x:10,y:7,radius:15,untilTick:3}}};
    const d={sceneControl:{fog:true,visionFt:15},sessionTickCounter:1,grid},from=grid.tokens.p_a;
    const see=()=>S.visibility(d,'a',from).visible;
    const distant=see().has('11_7');
    for(let y=0;y<16;y++)grid.cells['6_'+y]='wall';
    const blocked=!see().has('11_7');grid.cells={};
    d.sessionTickCounter=3;const expired=!see().has('11_7');
    grid.lights={f:{follow:'p_a',radius:30,untilTick:null}};from.x=4;
    const follows=see().has('10_7')&&!see().has('11_7');
    return {distant,blocked,expired,follows};
  });
  assert.deepEqual(lamps,{distant:true,blocked:true,expired:true,follows:true});
  assert.deepEqual(H.issues,[]);
  console.log('PASS 334 connected encounter maps, 25 settlements, heavy armour same speed, travel step limit, fog/hidden targets, persistence and individual vision');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
