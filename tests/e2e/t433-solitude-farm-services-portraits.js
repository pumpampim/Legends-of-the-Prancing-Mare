const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 const ids=["npc-8f7af720dcfd", "npc-ee66bfb1c57b", "npc-46db39dd336c", "npc-31285a8a49e4", "npc-c0612240ae12", "npc-e596b59af79f", "npc-ed25aca46168", "npc-thaer"];
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Солитьюд (Хаафингар)|Солитьюд');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Солитьюд');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
  const locs=await p.evaluate(ids=>ids.map((id,i)=>{const M=MareCityMaps,G=GridCore,n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=M.grid(n.sceneId),used=new Set(MareNpcSchedule.forScene(n.sceneId,720,{}).map(q=>G.key(q.x,q.y)));if(!n.hasPortrait)throw Error(id);
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:M.sceneVersion(n.sceneId),x,y,rev:i+1};
  }),ids);
  assert.ok(locs.every(Boolean),JSON.stringify(locs));
  const all=await p.evaluate(()=>MareNpcCatalog.list.filter(n=>n.hasPortrait).map(n=>MareNpcCatalog.portraitUrl(n)));
  assert.equal(new Set(all).size,all.length);
  assert.deepEqual(all.map(v=>path.basename(v)).sort(),fs.readdirSync(path.join(__dirname,'../../img/npcs')).filter(v=>v.endsWith('.webp')).sort());
  const baseline=JSON.stringify(H.store['characters/p1'].doc);
  for(let i=0;i<ids.length;i++){
   await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.solitude.positions.p1':loc,clockMinute:720,timePeriod:'День'}),[code,locs[i]]);
   await p.waitForFunction(i=>CloudSync.sceneSnapshot()?.positionRev===i+1,i);
   if(!await p.locator('#scene-frame').isVisible())await p.locator('#scene-entry').click();
   const f=p.frameLocator('#scene-frame'),sel='[data-npc-id="'+ids[i]+'"]';await f.locator(sel).waitFor();await f.locator(sel).evaluate(el=>el.click());
   const img=f.locator('#scene-npc-portrait img');await img.waitFor();assert.deepEqual(await img.evaluate(async el=>{await el.decode();return [el.getAttribute('src'),el.naturalWidth,el.naturalHeight];}),['img/npcs/'+ids[i]+'.webp',320,320]);
   await f.locator('#scene-npc-talk:enabled').click();await f.locator('[data-choice]').first().waitFor();await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').waitFor();
   console.log('dialog image and reply OK',ids[i]);
  }
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),baseline);assert.deepEqual(H.issues,[]);console.log('PASS 8 newly generated Solitude farm and services dialog portrait assets and complete catalog, 320x320 and no character modifications');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
