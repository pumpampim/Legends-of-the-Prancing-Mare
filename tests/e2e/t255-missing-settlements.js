const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc,npcPath='sessions/'+code+'/npcState/world',ghost='npc-1ffece3d26d4';
 const go=async(name,id)=>{if(read().sceneControl?.enabled){await gm.evaluate(()=>GmGrid.disableScene());await S.until('closed previous scene',()=>!read().sceneControl.enabled);}await gm.evaluate(n=>{gmMapPickSettle('Маркарт (Предел)|'+n);gmMapSetParty();},name);await S.until('arrived '+name,()=>read().partyPos?.name===name);await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},id);await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.cityId===id,id);};
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await p.evaluate(ghost=>{
   const M=MareCityMaps,C=MareNpcCatalog,N=MareNpcSchedule,D=MareDungeonMaps,G=GridCore;
   const roster=name=>C.list.filter(n=>n.locations.some(l=>l.hold==='Маркарт (Предел)'&&l.settlement===name));
   const sh=C.get('npc-6c63c4af21e3'),g=C.get(ghost),grid=M.grid(g.sceneId),entry=M.get(g.sceneId).portals.find(p=>p.id==='exit');
   return {orc:roster('Мор Казгур').map(n=>[n.name,n.race,n.gender,n.sceneId]),inn:roster('Старый Хролдан').map(n=>n.name),ghost:g,ghostPath:G.pathFeet(grid,entry,g),station:MareStations.list('mor-khazgur-city').map(s=>s.type).sort(),mine:D.linked('mor-khazgur-city','mine')?.id,sh:[N.effective(sh,600).sceneId,N.effective(sh,120).sceneId],hidden:[N.effective(g,720).hidden,N.effective(g,720,{[ghost]:{hidden:false}}).hidden],audits:[M.audit(),C.audit(),D.audit()]};
  },ghost);
  assert.equal(data.orc.length,5);assert.ok(data.orc.every(o=>o[1]==='orc'&&o[3]==='mor-khazgur-longhouse'));assert.equal(data.inn.length,4);assert.equal(data.ghost.sceneId,'old-hroldan-inn');assert.ok(data.ghost.y<=3&&data.ghost.x>=11);assert.ok(data.ghostPath>0);assert.deepEqual(data.station,['alchemy','forge','grindstone','smelter']);assert.equal(data.mine,'dungeon-local-mor-khazgur-city-mine');assert.deepEqual(data.sh,['mor-khazgur-city','mor-khazgur-longhouse']);assert.deepEqual(data.hidden,[true,false]);assert.deepEqual(data.audits,[[],[],[]]);
  await go('Мор Казгур','mor-khazgur');
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:600,timePeriod:'День'}),code);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
  await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev});});
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('[data-npc-id="npc-6c63c4af21e3"]').waitFor();await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','mor67-player.png')});
  await go('Старый Хролдан','old-hroldan');
  const loc=await p.evaluate(ghost=>{const n=MareNpcCatalog.get(ghost),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=1;y<=3;y++)for(let x=11;x<=15;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},ghost);assert.ok(loc);
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.old-hroldan.positions.p1':loc}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1&&CloudSync.sceneSnapshot()?.sceneId==='old-hroldan-inn');
  if(!await p.locator('#scene-frame').isVisible())await p.locator('#scene-entry').click();
  await f.locator('image[data-art-loaded=true][href*="old-hroldan-inn"]').waitFor();
  assert.equal(await f.locator('[data-npc-id="'+ghost+'"]').count(),0);
  // The legacy arrival diary is debounced. Wait for that intended write
  // before measuring the neutral dialogue's side effects.
  await S.until('arrival diary stored',()=>H.store['characters/p1'].doc.diary?.some(e=>e.auto==='travel'&&e.title.includes('Старый Хролдан')));
  const old=JSON.stringify(H.store['characters/p1'].doc),tick=read().sessionTickCounter,clock=read().clockMinute;
  await gm.waitForFunction(()=>document.getElementById('gg-npc-status').textContent.includes('подключена'));
  const select=()=>gm.evaluate(id=>{const e=document.getElementById('gg-npc-select');e.value=id;e.dispatchEvent(new Event('change'));},ghost);
  await select();assert.equal(await gm.locator('#gg-npc-hidden').isChecked(),true);
  await gm.evaluate(()=>{document.getElementById('gg-npc-hidden').checked=false;document.getElementById('gg-npc-save').click();});
  await S.until('ghost revealed',()=>H.store[npcPath]?.doc?.overrides?.[ghost]?.hidden===false);
  await f.locator('[data-npc-id="'+ghost+'"].npc-ghost').waitFor();
  await f.locator('#scene-fit').click();await p.screenshot({path:path.join(__dirname,'out','hroldan67-ghost.png')});
  await f.locator('[data-npc-id="'+ghost+'"]').evaluate(e=>e.click());await f.locator('#scene-npc-talk:enabled').click();await f.locator('[data-choice]').first().waitFor();await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').waitFor();
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);assert.equal(read().sessionTickCounter,tick);assert.equal(read().clockMinute,clock);
  await select();await gm.evaluate(()=>document.getElementById('gg-npc-reset').click());await S.until('ghost reset',()=>!H.store[npcPath]?.doc?.overrides?.[ghost]);await f.locator('[data-npc-id="'+ghost+'"]').waitFor({state:'detached'});
  assert.deepEqual(H.issues,[]);
  console.log('PASS source-backed Mor Khazgur and Old Hroldan, nine residents, reachable private guest room, stations, mine, shared-hours NPC destination and conditional GM ghost with no automatic quest/reward');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
