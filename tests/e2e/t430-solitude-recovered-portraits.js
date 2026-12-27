const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),read=()=>H.store['sessions/'+code].doc;
 const ids=["npc-628d3c16da27", "npc-3a54703b2516", "npc-3752bd7f235e", "npc-5cd57bdda662", "npc-d8915ed4389f", "npc-ea557d344a36", "npc-11a5c2f68360", "npc-38f66c786c75", "npc-cb5b54948b28", "npc-9e83e5cad7c5", "npc-a373dd83a016", "npc-c407d1a4ded8", "npc-33248366b55d", "npc-3d2aac3fc4f4", "npc-fb950eaf1d30", "npc-45400b454a9d"];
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
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),baseline);assert.deepEqual(H.issues,[]);console.log('PASS 16 Solitude dialog portrait assets and complete catalog, 320x320 and no character modifications');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
