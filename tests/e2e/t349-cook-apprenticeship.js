const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({players:[{uid:'p1',name:'Опытный повар'},{uid:'p2',name:'Ученик'}]}),read=()=>H.store['sessions/'+code].doc,npcId='npc-047cb309dcea',dialogPath='sessions/'+code+'/npcDialogues/'+npcId,sheet=u=>H.store['characters/'+u].doc,recipe='Морковный пирог с глазурью';
 const q=u=>sheet(u).playerQuests?.find(x=>x.kind==='apprenticeship');
 try{
  const variant={ingredients:[{name:'Морковь',qty:2}],effect:'Старая удачная вариация',finalEffect:'Сохранить без изменений'};
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await p.evaluate(([recipe,variant])=>{knownCookRecipes[recipe]=variant;saveLocalStorage(true);},[recipe,variant]);await S.until('known variation saved',()=>sheet('p1').knownCookRecipes?.[recipe]);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.waitForFunction(id=>[...document.getElementById('gg-npc-select').options].some(o=>o.value===id),npcId);
  await gm.evaluate(id=>{document.getElementById('gg-npc-select').value=id;document.getElementById('gg-npc-select').dispatchEvent(new Event('change'));document.getElementById('gg-dialogue-load').click();},npcId);await gm.waitForFunction(()=>!document.getElementById('gg-dialogue-form').hidden);
  const ids=await gm.evaluate(recipe=>{const root=document.getElementById('gg-dialogue-choices');document.getElementById('gg-dialogue-apprentice').click();const start=root.children[root.children.length-2],reward=root.lastElementChild;start.querySelector('[data-field=workMinutes]').value='60';reward.querySelector('[data-field=teachRecipe]').value=recipe;document.getElementById('gg-dialogue-save').click();return{start:start.dataset.optionId,reward:reward.dataset.optionId};},recipe);
  await S.until('apprentice template published',()=>H.store[dialogPath]?.doc?.choices?.some(c=>c.id===ids.reward&&c.teachRecipe===recipe));
  assert.equal(H.store[dialogPath].doc.choices.find(c=>c.id===ids.start).quest.workMinutes,60);
  await gm.evaluate(()=>{document.getElementById('clock-start').value='12:00';return gmStartClock();});await S.until('clock started',()=>read().clockMinute===720);
  const positions=await p.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;},npcId);assert(positions.length>=2);
  await gm.evaluate(([code,positions])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':positions[0],'cityScenes.whiterun.positions.p2':positions[1]}),[code,positions]);for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  const talk=(a,id)=>a.evaluate(([npcId,id])=>{const v=CloudSync.sceneSnapshot();return CloudSync.npcDialogue({npcId,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,...(id?{choiceId:id,dialogueRev:1,choicePath:[]}:{})},!!id);},[npcId,id]);
  const initial=Object.fromEntries(['p1','p2'].map(u=>[u,JSON.stringify({gold:sheet(u).gold,inventory:sheet(u).inventory,skills:sheet(u).skills,progress:sheet(u).skillProgress,guilds:sheet(u).guildsData,rep:sheet(u).reputationByRegion})]));
  assert(!(await talk(k)).dialogue.choices.some(c=>c.id===ids.reward));await assert.rejects(talk(k,ids.reward),/Условия разговора/);
  await talk(p,ids.start);await talk(k,ids.start);await S.until('accepted',()=>q('p1')?.status==='active'&&q('p2')?.status==='active');assert.equal(q('p1').workMinutes,60);assert.equal(q('p1').workStartedMinute,720);
  await assert.rejects(k.evaluate(id=>CloudSync.requestWorkQuestClaim(id),q('p2').id),/Смена ещё не закончилась/);assert.equal(q('p2').status,'active');assert.equal((read().questClaims||[]).length,0);
  await assert.rejects(k.evaluate(id=>CloudSync.requestQuestClaim({questId:id,title:'Подделка'}),q('p2').id),/специальную заявку/);
  await gm.evaluate(()=>gmAdvanceClock(60));await S.until('shared clock moved',()=>read().clockMinute===780);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.actionbar button[data-action=quests]').click();await f.locator('button[data-look-key="'+q('p1').id+'"]').click();await f.getByRole('button',{name:'Отправить мастеру завершение ученичества'}).click();await k.evaluate(id=>Promise.all([CloudSync.requestWorkQuestClaim(id),CloudSync.requestWorkQuestClaim(id)]),q('p2').id);await S.until('two unique claims',()=>read().questClaims?.length===2&&q('p1').status==='review'&&q('p2').status==='review');
  await assert.rejects(talk(k,ids.reward),/Условия разговора/);
  const claims=read().questClaims;await gm.evaluate(id=>resolveQuestClaim(id,false),claims.find(c=>c.uid==='p1').id);await S.until('refused returns active',()=>q('p1').status==='active');assert.equal((sheet('p1').taughtCookRecipes||[]).length,0);
  await gm.evaluate(id=>resolveQuestClaim(id,true),claims.find(c=>c.uid==='p2').id);await S.until('master approved',()=>q('p2').status==='done');assert.equal((sheet('p2').taughtCookRecipes||[]).length,0); // conversation still required
  await p.evaluate(id=>CloudSync.requestWorkQuestClaim(id),q('p1').id);await S.until('resubmitted',()=>read().questClaims?.some(c=>c.uid==='p1'));
  await gm.evaluate(id=>resolveQuestClaim(id,true),read().questClaims.find(c=>c.uid==='p1').id);await S.until('master approved experienced',()=>q('p1').status==='done');
  assert((await talk(k)).dialogue.choices.some(c=>c.id===ids.reward));const learned=await talk(k,ids.reward);assert.deepEqual(learned.recipeKnowledge,{name:recipe,added:true});const replay=await talk(k,ids.reward);assert.equal(replay.repeat,true);assert.equal(replay.recipeKnowledge,undefined);assert.deepEqual(sheet('p2').taughtCookRecipes,[recipe]);
  const old=await talk(p,ids.reward);assert.equal(old.recipeKnowledge.added,false);assert.deepEqual(sheet('p1').knownCookRecipes[recipe],variant);assert.equal((sheet('p1').taughtCookRecipes||[]).length,0);
  for(const u of ['p1','p2'])assert.equal(JSON.stringify({gold:sheet(u).gold,inventory:sheet(u).inventory,skills:sheet(u).skills,progress:sheet(u).skillProgress,guilds:sheet(u).guildsData,rep:sheet(u).reputationByRegion}),initial[u]);
  await k.reload();await k.waitForFunction(recipe=>taughtCookRecipes.includes(recipe),recipe);assert.equal(sheet('p2').playerQuests.length,1);assert.deepEqual(H.issues,[]);console.log('PASS cook template, shared clock minimum, exclusive GM claim/denial/reapproval, conditional recipe knowledge, known variation preserved, zero pay/XP/items/rep and reload');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
