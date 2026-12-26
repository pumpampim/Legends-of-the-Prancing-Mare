const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Работник один'},{uid:'p2',name:'Ученик'}]}),party=()=>H.store['sessions/'+code].doc,npcId='npc-047cb309dcea',sheet=u=>H.store['characters/'+u].doc,job=u=>sheet(u).playerQuests?.find(q=>q.jobRequestId);
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=100;updateAll();saveLocalStorage(true);window.stForceSave();});await S.until('gold saved',()=>sheet('p1').gold===100&&sheet('p2').gold===100);
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await gm.evaluate(()=>{document.getElementById('clock-start').value='12:00';return gmStartClock();});await S.until('clock',()=>party().clockMinute===720);
  const positions=await p.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;},npcId);assert(positions.length>=2);
  await gm.evaluate(([code,positions])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':positions[0],'cityScenes.whiterun.positions.p2':positions[1]}),[code,positions]);for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  const talk=(a,id)=>a.evaluate(([npcId,id])=>{const v=CloudSync.sceneSnapshot();return CloudSync.npcDialogue({npcId,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,...(id?{choiceId:id,dialogueRev:0,choicePath:[]}:{})},!!id);},[npcId,id]),choices=async a=>(await talk(a)).dialogue.choices;
  assert((await choices(p)).some(c=>c.id==='job-ask-paidWork'));assert((await choices(k)).some(c=>c.id==='job-ask-apprenticeship'));
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+npcId+'"]').evaluate(e=>e.click());await f.locator('#scene-npc-talk').click();await f.getByRole('button',{name:'Спросить, есть ли подработка'}).click();await S.until('pending work',()=>party().npcJobRequests?.length===1);const paid=party().npcJobRequests[0];assert.equal(paid.status,'pending');assert(!job('p1'));assert.equal(sheet('p1').gold,100);
  await assert.rejects(talk(p,'job-ask-paidWork'),/условия|изменились/);await talk(k,'job-ask-apprenticeship');await S.until('pending apprenticeship',()=>party().npcJobRequests.length===2);
  const apprentice=party().npcJobRequests.find(r=>r.kind==='apprenticeship'),recipe=await k.evaluate(()=>window.recipes.find(r=>!Object.hasOwn(knownCookRecipes,r.name)&&!taughtCookRecipes.includes(r.name)).name);
  assert.equal(await gm.evaluate(id=>resolveResidentJob(id,true,{title:'Работа на кухне',task:'Помочь Хульде',minutes:60,wage:45}),paid.id),true);
  assert.equal(await gm.evaluate(([id,recipe])=>resolveResidentJob(id,true,{title:'Ученичество',task:'Помочь повару',minutes:60,recipe}),[apprentice.id,recipe]),true);
  assert((await choices(p)).some(c=>c.id==='job-accept-'+paid.id&&c.label.includes('45 зол.')));assert((await choices(k)).some(c=>c.id==='job-accept-'+apprentice.id&&c.label.includes(recipe)));
  const races=await Promise.allSettled([talk(p,'job-accept-'+paid.id),talk(p,'job-accept-'+paid.id)]);assert.equal(races.filter(x=>x.status==='fulfilled').length,1);await talk(k,'job-accept-'+apprentice.id);await S.until('actual work quests',()=>job('p1')?.status==='active'&&job('p2')?.status==='active');
  assert.equal(job('p1').workWage,45);assert.equal(job('p2').jobRecipe,recipe);assert.equal(sheet('p1').gold,100);
  await assert.rejects(p.evaluate(id=>CloudSync.requestWorkQuestClaim(id),job('p1').id),/ещё не закончилась/);
  assert(!(await choices(k)).some(c=>c.id.startsWith('job-recipe-')));await gm.evaluate(()=>gmAdvanceClock(60));await S.until('time',()=>party().clockMinute===780);
  for(const [a,u] of [[p,'p1'],[k,'p2']])await a.evaluate(id=>CloudSync.requestWorkQuestClaim(id),job(u).id);
  await S.until('review two',()=>party().questClaims.length===2);for(const c of party().questClaims.slice())await gm.evaluate(id=>resolveQuestClaim(id,true),c.id);
  await S.until('paid and learned eligibility',()=>sheet('p1').gold===145&&job('p1').status==='done'&&job('p2').status==='done');
  assert.equal(sheet('p2').gold,100);assert((await choices(k)).some(c=>c.id==='job-recipe-'+apprentice.id));
  const result=await talk(k,'job-recipe-'+apprentice.id);assert.equal(result.recipeKnowledge.name,recipe);await S.until('recipe recorded',()=>sheet('p2').taughtCookRecipes?.includes(recipe));assert(!(await choices(k)).some(c=>c.id==='job-recipe-'+apprentice.id));
  await k.reload();await k.waitForFunction(r=>taughtCookRecipes.includes(r),recipe);assert.deepEqual(H.issues,[]);
  console.log('PASS player-initiated work and apprenticeship, master offers real terms, one acceptance, time and claim, exact gold and recipe knowledge, reload');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
