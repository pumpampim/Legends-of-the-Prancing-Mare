const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бард',race:'nord',sign:'warrior'},{uid:'p2',name:'Путник',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 const ids=['npc-f07f057e77ee','npc-aac345c48604'];
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Солитьюд (Хаафингар)|Солитьюд');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Солитьюд');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
  const locs=await p1.evaluate(ids=>ids.map(id=>{
   const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),M=MareCityMaps,G=GridCore,g=M.grid(n.sceneId),occupied=new Set(MareNpcSchedule.forScene(n.sceneId,720,{}).map(p=>p.x+'_'+p.y));assertPortrait(n);
   function assertPortrait(n){if(!n.hasPortrait)throw Error('Missing portrait '+n.id);}
   for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!occupied.has(x+'_'+y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:M.sceneVersion(n.sceneId),x,y,rev:1};
  }),ids);
  assert.ok(locs.every(Boolean));
  await gm.evaluate(([code,locs])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.solitude.positions.p1':locs[0],'cityScenes.solitude.positions.p2':locs[1],clockMinute:720,timePeriod:'День'}),[code,locs]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const sheets=['p1','p2'].map(uid=>JSON.stringify(H.store['characters/'+uid].doc));
  for(let i=0;i<ids.length;i++){
   const p=[p1,p2][i],id=ids[i],f=p.frameLocator('#scene-frame'),sel='[data-npc-id="'+id+'"]';await f.locator(sel).waitFor();await f.locator(sel).evaluate(el=>el.click());
   const img=f.locator('#scene-npc-portrait img');await img.waitFor();const proof=await img.evaluate(async el=>{await el.decode();return{src:el.getAttribute('src'),width:el.naturalWidth,height:el.naturalHeight};});
   assert.deepEqual(proof,{src:'img/npcs/'+id+'.webp',width:320,height:320});
   await f.locator('#scene-npc-talk:enabled').click();await f.locator('[data-choice]').first().waitFor();await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').waitFor();
   await p.screenshot({path:path.join(__dirname,'out','portrait90-'+id+'.png')});
  }
  assert.deepEqual(['p1','p2'].map(uid=>JSON.stringify(H.store['characters/'+uid].doc)),sheets);assert.deepEqual(H.issues,[]);
  console.log('PASS Jorn and Gulum-Ei actual session dialogue portrait images, 320x320, no character writes');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
