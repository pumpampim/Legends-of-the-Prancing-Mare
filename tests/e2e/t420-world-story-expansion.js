const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Первый'},{uid:'p2',name:'Второй'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,meta=()=>H.store['sessions/'+code+'/npcEconomyMeta/world']?.doc,slot=m=>H.store['sessions/'+code+'/npcWorldEvents/slot-'+m]?.doc;
 try{
  const coverage=await gm.evaluate(()=>{const D=MareNpcDialogue,C=MareNpcCatalog,M=MareCityMaps,S=MareNpcSchedule,ids=D.loreStories.map(r=>r[0]),errors=[];const holds=new Set();
   for(const [id,slug,title] of D.loreStories){const n=C.get(id),d=D.baseline(id),quest=D.sharedOptions(d).find(c=>c.id==='opt-story-'+slug);if(!n||quest?.quest.title!==title||!quest.quest.requirement||d.choices.length>8)errors.push(id);else holds.add(n.locations[0].hold);}
   for(const row of D.communityStories){const [id,helper,city,,,]=row,n=C.get(id),b=C.get(helper),option=D.communityOption(row),d=D.baseline(id);if(!n||!b||n.child||b.child||C.animal(n)||C.animal(b)||M.get(n.sceneId)?.cityId!==city||M.get(b.sceneId)?.cityId!==city||!D.sharedOptions(d).some(c=>c.id===option))errors.push(row);}
   const always={status:'active',worldMode:'individual',gmUid:'master'},state={};const log=[];
   for(let day=0;day<25;day++)for(const local of [630,735,1185]){const rows=D.communityPlan({...always,npcStoryState:state},{},day*1440+local,2);for(const a of rows){state[a.key]=a.record;log.push(a);}}
   const optional=D.communityStories.find(r=>r[3]==='inn-tables'),key=D.sharedKey(optional[0],D.communityOption(optional)),root=D.communityOption(optional)+'-ask',d=D.baseline(optional[0]),view={cityId:'whiterun'},ctx=records=>({uid:'p1',party:{...always,npcStoryState:records}}),fakeSheet={playerQuests:[]};
   const opts=(records,t)=>D.projection(d,fakeSheet,optional[0],view,'ABC',t,ctx(records)).choices.map(c=>c.id);
   const opened={state:'available',npcId:optional[0],optionId:D.communityOption(optional),openedMinute:630};
   const hiddenHelper={ [optional[1]]:{hidden:true} };const seeded={...state,[key]:opened};
   return {lore:ids.length,community:D.communityStories.length,holds:[...holds],errors,opened:log.filter(a=>a.kind==='communityOpened').length,closed:log.filter(a=>a.kind==='communityClosed').length,names:log.map(a=>a.title),dormant:opts({},630).includes(root),early:opts({[key]:opened},629).includes(root),current:opts({[key]:opened},630).includes(root),closedOffer:opts({[key]:{...opened,state:'closed'}},5000).includes(root),hiddenHelperClosed:D.communityPlan({...always,npcStoryState:seeded},hiddenHelper,3510,2).some(a=>a.key===key&&a.kind==='communityClosed')};
  });
  console.log('Coverage',JSON.stringify({lore:coverage.lore,community:coverage.community,holds:coverage.holds,opened:coverage.opened,closed:coverage.closed,names:coverage.names}));
  assert.equal(coverage.lore,29);assert.equal(coverage.community,22);assert.equal(coverage.holds.length,10);assert.deepEqual(coverage.errors,[]);assert.equal(coverage.opened,22);assert.equal(coverage.closed,22);assert.equal(coverage.dormant,false);assert.equal(coverage.early,false);assert.equal(coverage.current,true);assert.equal(coverage.closedOffer,false);assert.equal(coverage.hiddenHelperClosed,false);
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
  // Use two known, ordinary local errands. All other tasks are closed by the
  // master fixture so the autonomous opening is predictable and fast.
  const [unclaimed,claimed,fixture]=await gm.evaluate(()=>{const D=MareNpcDialogue,rows=D.communityStories,one=rows.find(r=>r[3]==='temple-linen'),two=rows.find(r=>r[3]==='inn-tables'),closed=Object.fromEntries(rows.filter(r=>r!==one&&r!==two).map(r=>[D.sharedKey(r[0],D.communityOption(r)),{state:'closed',npcId:r[0],optionId:D.communityOption(r)}]));return [one,two,closed];});
  const key=r=>r[0]+'|opt-story-community-'+r[3],offer=r=>'opt-story-community-'+r[3],storyKey='npc-f0682f06cb84|opt-story-ysolda-tusk';
  await gm.evaluate(([code,fixture])=>firebase.firestore().doc('sessions/'+code).update({npcStoryState:fixture}),[code,fixture]);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.evaluate(()=>{document.getElementById('clock-start').value='10:00';return gmStartClock();});await S.until('cursor initialized',()=>meta()?.cursor===600);
  // Open the innkeeper's local offer directly using master editor; do not
  // publish or edit a new document.
  await gm.evaluate(id=>{document.getElementById('gg-npc-select').value=id;document.getElementById('gg-npc-select').dispatchEvent(new Event('change'));document.getElementById('gg-dialogue-load').click();},claimed[0]);await gm.waitForFunction(()=>!document.getElementById('gg-dialogue-form').hidden);
  assert.equal(await gm.locator('[data-story-reopen="'+offer(claimed)+'"]').isEnabled(),true);assert.equal(await gm.evaluate(id=>MareNpcStoryManager.change(id,'available'),offer(claimed)),true);assert.equal(party().npcStoryState[key(claimed)].state,'available');
  // A local hero claims the civic errand through the normal conversation.
  const positions=async(id,time)=>p.evaluate(([id,time])=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),time%1440),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,time%1440).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y});return out;},[id,time]);
  let rev=0;const locate=async(id,time)=>{const spots=await positions(id,time);assert(spots.length>=2,id);rev++;await gm.evaluate(([code,spots,rev])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':{...spots[0],rev},'cityScenes.whiterun.positions.p2':{...spots[1],rev}}),[code,spots,rev]);for(const a of [p,k])await a.waitForFunction(rev=>CloudSync.sceneSnapshot()?.positionRev===rev,rev);};
  const talk=(a,id,choice,path=[])=>a.evaluate(([id,choice,path])=>{const v=CloudSync.sceneSnapshot();return CloudSync.npcDialogue({npcId:id,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,...(choice?{choiceId:choice,dialogueRev:0,choicePath:path}:{})},!!choice);},[id,choice,path]);
  await locate(claimed[0],600);const initial=Object.fromEntries(['p1','p2'].map(u=>[u,JSON.stringify({gold:sheet(u).gold,inventory:sheet(u).inventory,reputationByRegion:sheet(u).reputationByRegion,skills:sheet(u).skills})]));
  const ask=offer(claimed)+'-ask';for(const a of [p,k])assert((await talk(a,claimed[0])).dialogue.choices.some(c=>c.id===ask));
  const race=await Promise.allSettled([talk(p,claimed[0],offer(claimed),[ask]),talk(k,claimed[0],offer(claimed),[ask])]);assert.equal(race.filter(x=>x.status==='fulfilled').length,1);const winner=party().npcStoryState[key(claimed)].uid;
  assert.equal(party().npcStoryState[key(claimed)].state,'claimed');
  // The other task is initially dormant; since the manual opening already
  // occupied this town today it appears next day, from the clock alone.
  await gm.evaluate(()=>gmAdvanceClock(1470));await S.until('new civic request',()=>meta()?.cursor===2070&&party().npcStoryState[key(unclaimed)]?.state==='available',40000);assert(slot(2070).events.some(e=>e.kind==='communityOpened'&&e.key===key(unclaimed)));
  await locate(unclaimed[0],2070);assert((await talk(p,unclaimed[0])).dialogue.choices.some(c=>c.id===offer(unclaimed)+'-ask'));
  // Pausing discards skipped time and does not auto-resolve offers.
  await gm.evaluate(()=>MareNpcEconomyController.toggle());await S.until('paused',()=>meta()?.paused);await gm.evaluate(()=>gmAdvanceClock(2880));await S.until('common time advanced',()=>party().gameDayCounter>=3);assert.equal(party().npcStoryState[key(unclaimed)].state,'available');
  await gm.waitForFunction(()=>GameClock.now(GmBridge.data())>=4950);await gm.waitForFunction(()=>document.getElementById('gm-world-economy-toggle').textContent==='Возобновить жизнь мира');await gm.evaluate(()=>MareNpcEconomyController.toggle());await S.until('resumed',()=>meta()?.paused===false&&meta().cursor>=4950);
  await gm.evaluate(()=>gmAdvanceClock(105));await S.until('local resident resolved',()=>party().npcStoryState[key(unclaimed)]?.state==='closed',40000);assert.equal(party().npcStoryState[key(unclaimed)].finishedByNpcId,unclaimed[1]);assert.equal(party().npcStoryState[key(claimed)].state,'claimed');
  assert(sheet(winner).playerQuests.some(q=>q.sharedStory?.key===key(claimed)&&q.status==='active'));
  const now=await p.evaluate(()=>GameClock.heroNow(CloudSync.getSessionData(),CloudSync.getCurrentUid()));await locate(unclaimed[0],now);
  const after=await talk(p,unclaimed[0]);assert(!after.dialogue.choices.some(c=>c.id===offer(unclaimed)+'-ask'));assert.match(after.dialogue.worldNotice,/уже решено/);await assert.rejects(talk(p,unclaimed[0],offer(unclaimed),[offer(unclaimed)+'-ask']),/Условия|поручение/);
  // A lore-grounded quest stays available despite days of autonomous civic work.
  await locate('npc-f0682f06cb84',now);const lore=await talk(k,'npc-f0682f06cb84');assert(lore.dialogue.choices.some(c=>c.id==='opt-story-ysolda-tusk-ask'));const branch=await talk(k,'npc-f0682f06cb84','opt-story-ysolda-tusk-ask');assert.match(branch.reply,/Бивень мамонта/i);await talk(k,'npc-f0682f06cb84','opt-story-ysolda-tusk',['opt-story-ysolda-tusk-ask']);assert.equal(party().npcStoryState[storyKey].uid,'p2');
  for(const u of ['p1','p2'])assert.equal(JSON.stringify({gold:sheet(u).gold,inventory:sheet(u).inventory,reputationByRegion:sheet(u).reputationByRegion,skills:sheet(u).skills}),initial[u]);
  await k.reload();await k.waitForFunction(()=>CloudSync.isDataReady()&&playerQuests.some(q=>q.title==='Урок торговли'));assert.deepEqual(H.issues,[]);
  console.log('PASS 29 lore stories, 22 civic errands verified across holds; GM open, player race, autonomous clock opening, pause, unclaimed closure by actual resident, accepted task protected, stale choice rejection, canonical quest stays available, exact journal and reload without invented rewards.');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
