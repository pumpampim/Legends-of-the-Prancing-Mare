const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Вор',race:'nord'},{uid:'p2',name:'Спутник',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,arc='npc-4bfef109ad68',resident=()=>H.store['sessions/'+code+'/npcWorldResidents/'+arc]?.doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;updateAll();saveLocalStorage(true);window.stForceSave();});
  await S.until('gold saved',()=>sheet('p1').gold===100&&sheet('p2').gold===100);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const positions=await p.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;},arc);assert(positions.length>=2);
  await gm.evaluate(([code,positions,id])=>{const db=firebase.firestore(),ref=db.doc('sessions/'+code);return Promise.all([ref.update({'cityScenes.whiterun.positions.p1':positions[0],'cityScenes.whiterun.positions.p2':positions[1],clockMinute:720,timePeriod:'День'}),ref.collection('npcWorldResidents').doc(id).set({...MareNpcEconomy.state(MareNpcCatalog.get(id)),budget:17})]);},[code,positions,arc]);
  for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  const item=await p.evaluate(id=>(window.allItems||[]).find(i=>MareNpcTheft.allowedItem(MareNpcCatalog.get(id),i,'trinket')&&i.name==='Хлеб')?.name||(window.allItems||[]).find(i=>MareNpcTheft.allowedItem(MareNpcCatalog.get(id),i,'trinket'))?.name,arc);assert(item);
  await gm.waitForFunction(id=>[...document.getElementById('gg-npc-select').options].some(o=>o.value===id),arc);
  const authored=await gm.evaluate(async ([id,it])=>{document.getElementById('gg-npc-select').value=id;document.getElementById('gg-npc-pocket-item').value=it;document.getElementById('gg-npc-pocket-qty').value=1;return gmNpcPocket(true);},[arc,item]);assert.equal(authored,true);assert.equal(resident().pantry[item],1);
  const reject=await gm.evaluate(async()=>{document.getElementById('gg-npc-pocket-item').value='Несуществующая вещь';return gmNpcPocket(true);});assert.equal(reject,false);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+arc+'"]').evaluate(e=>e.click());await f.locator('#scene-npc-theft-kind').selectOption('trinket');await f.locator('#scene-npc-theft:enabled').click();await p.locator('#skill-challenge').waitFor();
  await p.evaluate(()=>{Math.random=()=>.99;});await p.locator('#skill-challenge-plain').click();
  await S.until('pending item',()=>party().npcTheftRequests?.length===1);const r=party().npcTheftRequests[0];assert.equal(r.kind,'trinket');assert.equal(r.dc,9);assert.equal(r.requestedGold,0);
  const results=await gm.evaluate(id=>Promise.all([resolveNpcTheft(id,'success'),resolveNpcTheft(id,'success')]),r.id);assert.equal(results.filter(Boolean).length,1);
  await S.until('actual item moved',()=>sheet('p1').inventory?.some(i=>i.name===item&&i.stolen&&i.count===1)&&!resident().pantry[item]);assert.equal(resident().budget,17);assert.equal(sheet('p1').gold,100);assert.equal(sheet('p1').skillProgress._practice.c['Карманные кражи'],1);
  await f.locator('#scene-npc-theft-note').filter({hasText:item}).waitFor();await p.reload();await p.waitForFunction(it=>playerInventory.some(i=>i.name===it&&i.stolen&&i.count===1),item);
  const c=await k.evaluate(id=>{const v=CloudSync.sceneSnapshot();return {npcId:id,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,attemptId:'pocket-empty-1234567',kind:'trinket'};},arc);
  const empty=await k.evaluate(c=>CloudSync.requestNpcTheft(c,{roll:20,mod:0,boost:0,precision:0,rolls:[]}),c);assert.equal(empty.status,'pending');
  assert.equal(await gm.evaluate(id=>resolveNpcTheft(id,'success'),empty.id),true);await S.until('empty result',()=>party().npcTheftRequests.find(r=>r.id===empty.id).status==='empty');assert(!sheet('p2').inventory?.some(i=>i.name===item&&i.stolen));assert.equal(sheet('p2').skillProgress?._practice?.c?.['Карманные кражи']||0,0);
  assert.deepEqual(H.issues,[]);console.log('PASS actual authored personal goods, tier-specific hybrid, stolen mark, one transaction and no duplicate item or XP for empty pocket');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
