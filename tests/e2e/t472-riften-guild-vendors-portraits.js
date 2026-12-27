const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 const ids=["npc-ba53e13f3d7b", "npc-bcf8f844a59f", "npc-d9680960b9b7", "npc-f1a0e7366ad0"], scene='dungeon-local-riften-canal-flagon';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Рифт|Рифтен');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Рифтен');
  await gm.evaluate(id=>{document.getElementById('gg-scene-template').value=id;document.getElementById('gg-fog').checked=false;return GmGrid.enableScene();},scene);
  await S.until('dungeon scene opened',()=>read().sceneControl?.templateId===scene);
  await gm.evaluate(()=>GmGrid.autoPlace()); await S.until('hero deployed',()=>read().grid.tokens.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));
  const all=await p.evaluate(()=>MareNpcCatalog.list.filter(n=>n.hasPortrait).map(n=>MareNpcCatalog.portraitUrl(n)));
  assert.equal(new Set(all).size,all.length);
  assert.deepEqual(all.map(v=>path.basename(v)).sort(),fs.readdirSync(path.join(__dirname,'../../img/npcs')).filter(v=>v.endsWith('.webp')).sort());
  const locs=await p.evaluate(([ids,scene])=>ids.map(id=>{const G=GridCore,n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareSceneData.makeGrid(MareDungeonMaps.get(scene)).grid,used=new Set(MareNpcSchedule.forScene(scene,720,{}).map(q=>G.key(q.x,q.y)));if(!n.hasPortrait||n.sceneId!==scene)throw Error(id);
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{x,y};
  }),[ids,scene]);
  assert.ok(locs.every(Boolean),JSON.stringify(locs));
  const baseline=JSON.stringify(H.store['characters/p1'].doc);
  let dialogueAvailable=0;
  for(let i=0;i<ids.length;i++){
   await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'grid.tokens.p_p1.x':loc.x,'grid.tokens.p_p1.y':loc.y,clockMinute:720,timePeriod:'День'}),[code,locs[i]]);
   await p.waitForFunction(loc=>CloudSync.sceneSnapshot()?.pos?.x===loc.x&&CloudSync.sceneSnapshot()?.pos?.y===loc.y,locs[i]);
   if(!await p.locator('#scene-frame').isVisible())await p.locator('#scene-entry').click();
   const f=p.frameLocator('#scene-frame'),sel='[data-npc-id="'+ids[i]+'"]';await f.locator(sel).waitFor();await f.locator(sel).evaluate(el=>el.click());
   const img=f.locator('#scene-npc-portrait img');await img.waitFor();assert.deepEqual(await img.evaluate(async el=>{await el.decode();return [el.getAttribute('src'),el.naturalWidth,el.naturalHeight];}),['img/npcs/'+ids[i]+'.webp',320,320]);
   if(await f.locator('#scene-npc-talk').isEnabled()){
     await f.locator('#scene-npc-talk').click();await f.locator('[data-choice]').first().waitFor();await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').waitFor();dialogueAvailable++;
   }
   console.log('actual dungeon portrait image OK',ids[i]);
  }
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),baseline);assert.deepEqual(H.issues,[]);
  console.log('PASS 4 actual Ragged Flagon portrait assets and complete catalog, 320x320 and no character modifications; dialogue availability '+dialogueAvailable+'/4 (interaction path assessed separately)');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
