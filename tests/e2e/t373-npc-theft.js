const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Вор',race:'nord'},{uid:'p2',name:'Спутник',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,arc='npc-4bfef109ad68',resident=()=>H.store['sessions/'+code+'/npcWorldResidents/'+arc]?.doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;updateAll();saveLocalStorage(true);window.stForceSave();});
  await S.until('gold saved',()=>sheet('p1').gold===100&&sheet('p2').gold===100);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const positions=await p.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;},arc);
  assert(positions.length>=2);
  await gm.evaluate(([code,positions,id])=>{const db=firebase.firestore(),ref=db.doc('sessions/'+code);return Promise.all([ref.update({'cityScenes.whiterun.positions.p1':positions[0],'cityScenes.whiterun.positions.p2':positions[1],clockMinute:720,timePeriod:'День'}),ref.collection('npcWorldResidents').doc(id).set({...MareNpcEconomy.state(MareNpcCatalog.get(id)),budget:7})]);},[code,positions,arc]);
  for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  const c=await p.evaluate(id=>{const v=CloudSync.sceneSnapshot();return {npcId:id,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId};},arc);
  const mk=(attemptId,roll=20)=>({...c,attemptId}),check=(roll=20)=>({roll,mod:0,boost:0,precision:0,rolls:[10,10,10],sleeperKeeps:false});
  await assert.rejects(p.evaluate(([c,check])=>CloudSync.requestNpcTheft(c,check),[{...mk('pocket-wrongscene-0000'),sceneId:'wrong'},check()]),/сцена|Позиция/i);
  await p.setViewportSize({width:1920,height:1080});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+arc+'"]').evaluate(e=>e.click());await f.locator('#scene-npc-theft:enabled').click();await p.locator('#skill-challenge').waitFor();const challenge=p.locator('#skill-challenge');assert.match(await challenge.locator('.skill-challenge-target').textContent(),/Аркадия/);assert.match(await challenge.locator('.skill-challenge-readout').textContent(),/Свидетели рядом/);await challenge.locator('.skill-theft-portrait').evaluate(i=>i.decode());await challenge.locator('.skill-theft-large-item').evaluate(i=>i.decode());await p.screenshot({path:path.join(__dirname,'out','npc-pickpocket-desktop.png')});
  await p.evaluate(()=>{const original=CloudSync.requestNpcTheft.bind(CloudSync);CloudSync.requestNpcTheft=(cmd,check)=>{window.savedNpcTheft=[cmd,check];return original(cmd,check);};Math.random=()=>.99;});
  await p.locator('#skill-challenge-plain').click();
  await S.until('pending request',()=>party().npcTheftRequests?.length===1);
  const r=party().npcTheftRequests[0];assert.equal(r.status,'pending');assert.equal(r.roll,20);assert.equal(r.requestedGold,40);assert.equal(sheet('p1').gold,100);assert.equal(resident().budget,7);
  const retry=await p.evaluate(()=>CloudSync.requestNpcTheft(...window.savedNpcTheft));assert.equal(retry.id,r.id);assert.equal(party().npcTheftRequests.length,1);
  const kc=await k.evaluate(id=>{const v=CloudSync.sceneSnapshot();return {npcId:id,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,attemptId:'pocket-other-player-1234'};},arc);
  await assert.rejects(k.evaluate(([c,check])=>CloudSync.requestNpcTheft(c,check),[kc,check()]),/проверяется/);
  const results=await gm.evaluate(id=>Promise.all([resolveNpcTheft(id,'success'),resolveNpcTheft(id,'success')]),r.id);
  assert.equal(results.filter(Boolean).length,1);await S.until('purse transfer once',()=>sheet('p1').gold===107&&resident().budget===0&&party().npcTheftRequests[0].status==='success');assert.equal(sheet('p1').skillProgress._practice.c['Карманные кражи'],1);
  await f.locator('#scene-npc-theft-note').filter({hasText:'7 зол.'}).waitFor();
  const caught=await k.evaluate(([c,check])=>CloudSync.requestNpcTheft(c,check),[kc,check(1)]);assert.equal(caught.status,'caught');assert.equal(party().theftCases.at(-1).uid,'p2');assert.equal(party().npcTheftState.people[arc].alert,true);
  await assert.rejects(p.evaluate(([c,check])=>CloudSync.requestNpcTheft(c,check),[mk('pocket-alert-123456789'),check()]),/настороже/);assert.equal(sheet('p2').gold,100);
  assert.deepEqual(H.issues,[]);console.log('PASS actual NPC hybrid purse, no distant theft, shared pending/alert, real resident budget debit and player gold/XP once, player result, caught fine');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
