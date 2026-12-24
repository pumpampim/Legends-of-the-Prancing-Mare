const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const read=()=>H.store['sessions/'+code].doc;
 try{
  const result=await gm.evaluate(()=>{
   const S=MareNpcSchedule,C=MareNpcCatalog,G=GridCore,M=MareCityMaps,D=MareDungeonMaps;
   const grids=new Map,errs=[],extra=new Set,old=new Set,moves=new Set,kind={};
   let chatter=null;
   for(let m=0;m<1440;m++){
    const occupied=new Set;
    for(const n of C.list){const now=S.effective(n,m);if(!now.sceneId||now.hidden)continue;
     if(!grids.has(now.sceneId))grids.set(now.sceneId,MareSceneData.makeGrid(D.get(now.sceneId)).grid);
     const key=now.sceneId+'|'+now.x+'|'+now.y;if(occupied.has(key)||!G.passable(grids.get(now.sceneId),now.x,now.y))errs.push([m,n.id,key]);occupied.add(key);
     if(now.x!==n.x||now.y!==n.y||now.sceneId!==n.sceneId)moves.add(n.id);
     if(now.routineKind){extra.add(n.id);if(S.defaults[n.id])old.add(n.id);kind[now.routineKind]=(kind[now.routineKind]||0)+1;}
    }
    if(!chatter&&m>=600&&m<=1320&&m%15===0){
     const scene='whiterun-bannered-mare',list=S.forScene(scene,m),g=M.grid(scene),talk=S.conversations(list,m,g);
     if(talk.length&&list.some(n=>n.routineKind==='tavern'))chatter={scene,m,talk,visitors:list.filter(n=>n.routineKind==='tavern').map(n=>n.id)};
    }
   }
   const merchantErrors=[];
   for(const p of MareNpcServices.profiles())if(p.cityId&&!p.conditional&&!S.defaults[p.npcId]&&!['innkeeper','courtWizard'].includes(p.type)){
    const n=C.get(p.npcId);if(n.child)continue;
    const day=S.effective(n,720),night=S.effective(n,0);
    if(day.scheduleSource!=='approximate'||day.available!==true||night.available!==false)merchantErrors.push(p.npcId);
   }
   const hulda=C.get('npc-047cb309dcea'),evening=S.effective(hulda,1200),closed=S.effective(hulda,300),override=S.effective(hulda,1200,{[hulda.id]:{hours:{from:0,to:60}}});
   const story=['npc-a02d0bc8137f','npc-1ffece3d26d4','npc-eb21556aaef9'].map(id=>S.effective(C.get(id),720).scheduleSource);
   return {errs,source:Object.keys(S.defaults).length,scheduled:C.list.filter(n=>S.effective(n,720).schedule).length,moves:moves.size,extra:extra.size,old:old.size,kind,chatter,sourceAudit:S.auditDestinations(),merchantErrors,evening:[evening.available,evening.scheduleSource,evening.sceneId],closed:closed.available,override:[override.available,override.scheduleSource],story};
  });
  console.log('Coverage:',JSON.stringify({scheduled:result.scheduled,extra:result.extra,old:result.old,moves:result.moves,kind:result.kind,merchantErrors:result.merchantErrors}));
  assert.deepEqual(result.merchantErrors,[]);assert.deepEqual(result.errs,[]);assert.deepEqual(result.sourceAudit,[]);assert.equal(result.source,275);assert.ok(result.scheduled>=500);assert.ok(result.extra>=155);assert.ok(result.old>=45);assert.ok(result.moves>=290);assert.ok(result.kind.shop>2000&&result.kind.tavern>4000&&result.kind.play>0);
  assert.deepEqual(result.evening,[true,'approximate','whiterun-bannered-mare']);assert.equal(result.closed,false);assert.deepEqual(result.override,[false,'master']);assert.deepEqual(result.story,[null,null,null]);assert(result.chatter);
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const loc=await p1.evaluate(id=>{const s=MareCityMaps.get(id),e=s.points.find(x=>x.id===s.entry);return{sceneId:id,mapVersion:MareCityMaps.sceneVersion(id),x:e.x,y:e.y,rev:1};},result.chatter.scene);
  await gm.evaluate(([code,loc,m])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':loc,'cityScenes.whiterun.positions.p2':loc,clockMinute:m,timePeriod:'Вечер'}),[code,loc,result.chatter.m]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='whiterun-bannered-mare');await p.locator('#scene-entry').click();}
  const frames=[p1,p2].map(p=>p.frameLocator('#scene-frame'));
  const readBubbles=f=>f.locator('.npc-chatter').evaluateAll(nodes=>nodes.map(n=>({speaker:n.parentNode.dataset.npcId,listener:n.dataset.listener,text:n.textContent})));
  for(const f of frames)await f.locator('.npc-chatter').first().waitFor({state:'attached'});
  assert.deepEqual(await readBubbles(frames[0]),await readBubbles(frames[1]));assert.deepEqual((await readBubbles(frames[0])).sort((a,b)=>a.speaker.localeCompare(b.speaker)),result.chatter.talk.sort((a,b)=>a.speaker.localeCompare(b.speaker)));
  const before=JSON.stringify(read()),gold=[H.store['characters/p1'].doc.gold,H.store['characters/p2'].doc.gold];
  await frames[0].locator('#scene-fit').click();await p1.screenshot({path:path.join(__dirname,'out','living-npcs-inn.png')});
  await p2.setViewportSize({width:390,height:844});await frames[1].locator('#scene-fit').click();await p2.screenshot({path:path.join(__dirname,'out','living-npcs-mobile.png')});
  assert.equal(JSON.stringify(read()),before);assert.deepEqual([H.store['characters/p1'].doc.gold,H.store['characters/p2'].doc.gold],gold);assert.deepEqual(H.issues,[]);
  console.log('PASS all 1440 minutes no collisions, '+result.scheduled+' resident schedules, '+result.old+' previously scheduled residents gained visits, '+result.extra+' extra routines, '+result.moves+' movers, identical original chatter on two live clients, no economic or session writes');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
