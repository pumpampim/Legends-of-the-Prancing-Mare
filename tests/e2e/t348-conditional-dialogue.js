const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({players:[{uid:'p1',name:'Доверенный'},{uid:'p2',name:'Незнакомец'}]}),read=()=>H.store['sessions/'+code].doc,npcId='npc-4bfef109ad68',dialogPath='sessions/'+code+'/npcDialogues/'+npcId,sheet=u=>H.store['characters/'+u].doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.waitForFunction(id=>[...document.getElementById('gg-npc-select').options].some(o=>o.value===id),npcId);
  await gm.evaluate(id=>{document.getElementById('gg-npc-select').value=id;document.getElementById('gg-npc-select').dispatchEvent(new Event('change'));document.getElementById('gg-dialogue-load').click();},npcId);
  await gm.waitForFunction(()=>!document.getElementById('gg-dialogue-form').hidden);
  const ids=await gm.evaluate(()=>{
   const root=document.getElementById('gg-dialogue-choices'),add=()=>{document.getElementById('gg-dialogue-add').click();return root.lastElementChild;},get=(box,key)=>[...box.querySelectorAll('[data-field="'+key+'"]')].find(e=>e.closest('fieldset')===box),set=(box,data)=>{for(const [k,v] of Object.entries(data)){const el=get(box,k);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));}};
   for(const b of root.querySelectorAll(':scope > fieldset > button'))b.click();document.getElementById('gg-dialogue-greeting').value='Есть дело.';
   const neutral=add();set(neutral,{label:'Здравствуйте',reply:'Добрый день'});
   const offer=add();set(offer,{label:'Доверительное поручение',reply:'Принеси травы',title:'Проверочные травы',desc:'Помощь',requirement:'Принести ингредиент',reward:'По решению мастера',minRep:2,conditionState:'absent'});set(offer,{conditionOption:offer.dataset.optionId});
   const follow=add();set(follow,{label:'Обсудить принятое поручение',reply:'Расскажи о своих поисках',minRep:2,conditionState:'active',conditionOption:offer.dataset.optionId});
   follow.querySelector('[data-add-child]').click();const child=follow.querySelector('.npc-dialogue-children').children[0];set(child,{label:'Поделиться полезной подсказкой',reply:'Благодарю',delta:1,minRep:2});
   const done=add();set(done,{label:'Рассказать о завершении',reply:'Ты заслужил доверие',delta:2,conditionState:'done',conditionOption:offer.dataset.optionId});
   const low=add();set(low,{label:'Попросить прощения',reply:'Сначала докажи это',maxRep:-1});
   document.getElementById('gg-dialogue-save').click();return Object.fromEntries(Object.entries({neutral,offer,follow,child,done,low}).map(([k,b])=>[k,b.dataset.optionId]));
  });
  await S.until('published conditions',()=>H.store[dialogPath]?.doc?.choices?.length===5);const published=H.store[dialogPath].doc;assert.equal(published.choices[1].when.quest.optionId,ids.offer);assert.equal(published.choices[4].when.maxRep,-1);
  // Reopen the editor: its stable selected quest and bounds remain intact.
  await gm.evaluate(()=>document.getElementById('gg-dialogue-load').click());await gm.waitForFunction(()=>!document.getElementById('gg-dialogue-form').hidden);assert.equal(await gm.locator('#gg-dialogue-choices > fieldset').nth(1).locator('select[data-field=conditionOption]').inputValue(),ids.offer);
  const reject=await gm.evaluate(()=>{const D=MareNpcDialogue,c={id:'opt-xxxxxxxx',label:'x',reply:'y',delta:0};function bad(when){try{D.sanitize({version:1,rev:1,greeting:'x',choices:[{...c,when}]});return false;}catch{return true;}}return [bad({minRep:5,maxRep:1}),bad({minRep:1.5}),bad({quest:{state:'wrong',id:'a'}}),bad({quest:{state:'done',optionId:'opt-noquestxx'}})];});assert.deepEqual(reject,[true,true,true,true]);
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore,out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return out;},npcId);assert(loc.length>=2);
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':loc[0],'cityScenes.whiterun.positions.p2':loc[1],clockMinute:720,timePeriod:'День'}),[code,loc]);
  await gm.evaluate(()=>Promise.all([firebase.firestore().doc('characters/p1').update({'reputationByRegion.Вайтран':2}),firebase.firestore().doc('characters/p2').update({'reputationByRegion.Вайтран':-1})]));
  for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  const call=(a,id,path=[])=>a.evaluate(([npcId,id,path])=>{const v=CloudSync.sceneSnapshot();return CloudSync.npcDialogue({npcId,sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,...(id?{choiceId:id,dialogueRev:1,choicePath:path}:{})},!!id);},[npcId,id,path]);
  const choices=d=>d.dialogue.choices.map(c=>c.id);assert.deepEqual(choices(await call(p)),[ids.neutral,ids.offer]);assert.deepEqual(choices(await call(k)),[ids.neutral,ids.low]);
  await assert.rejects(call(k,ids.offer),/Условия разговора/);assert.equal(sheet('p2').playerQuests?.length||0,0);
  // Use real UI for visible offer and immediate root refresh after accepting it.
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+npcId+'"]').waitFor();await f.locator('[data-npc-id="'+npcId+'"]').evaluate(e=>e.click());await f.locator('#scene-npc-talk:enabled').click();
  await f.locator('[data-choice="'+ids.offer+'"]').click();await f.locator('[data-choice="'+ids.follow+'"]').waitFor();await f.locator('[data-choice="'+ids.offer+'"]').waitFor({state:'detached'});await S.until('quest accepted',()=>sheet('p1').playerQuests?.some(q=>q.title==='Проверочные травы'));
  await f.locator('[data-choice="'+ids.follow+'"]').click();await f.locator('[data-choice="'+ids.child+'"]').waitFor();
  // Master changes reputation while dialogue is open; stale child cannot enter.
  await gm.evaluate(()=>firebase.firestore().doc('characters/p1').update({'reputationByRegion.Вайтран':0}));await f.locator('[data-choice="'+ids.child+'"]').click();await f.locator('#scene-npc-reply').filter({hasText:'Условия разговора изменились'}).waitFor();assert.equal(sheet('p1').reputationByRegion.Вайтран,0);
  await gm.evaluate(()=>firebase.firestore().doc('characters/p1').update({'reputationByRegion.Вайтран':2}));await f.locator('#scene-npc-talk').click();await f.locator('[data-choice="'+ids.follow+'"]').click();await f.locator('[data-choice="'+ids.child+'"]').click();await S.until('one decision',()=>sheet('p1').reputationByRegion.Вайтран===3);
  await f.locator('#scene-npc-reply').filter({hasText:'(+1)'}).waitFor();await call(p,ids.child,[ids.follow]);assert.equal(sheet('p1').reputationByRegion.Вайтран,3);
  await p.waitForFunction(()=>playerQuests.some(q=>q.title==='Проверочные травы'));await p.evaluate(()=>markQuestDone(playerQuests.find(q=>q.title==='Проверочные травы').id));await S.until('quest done',()=>sheet('p1').playerQuests.some(q=>q.title==='Проверочные травы'&&q.status==='done'));
  assert.deepEqual(choices(await call(p)),[ids.neutral,ids.done]);await call(p,ids.done);await call(p,ids.done);assert.equal(sheet('p1').reputationByRegion.Вайтран,5);assert.equal(sheet('p2').reputationByRegion.Вайтран,-1);assert.equal(sheet('p1').playerQuests.length,1);
  // Ancestor quest gate is no longer active even if an old child ID is known.
  await assert.rejects(call(p,ids.child,[ids.follow]),/Условия разговора/);
  const questId=sheet('p1').playerQuests[0].id;await gm.evaluate(()=>[...document.querySelectorAll('.npc-dialogue-conditions button')].find(e=>e.textContent==='Загрузить задания партии').click());await gm.waitForFunction(id=>[...document.querySelectorAll('#gg-dialogue-quest-ids option')].some(o=>o.value===id),questId);
  const exact=await gm.evaluate(([questId,code])=>{const D=MareNpcDialogue,c={id:'opt-other-quest',label:'Из другого задания',reply:'Да',delta:0,quest:null,when:{quest:{id:questId,state:'done'}}},d=D.sanitize({version:1,rev:1,greeting:'x',choices:[c]});return [D.projection(d,{playerQuests:[{id:questId,status:'done'}]},'npc-example',{},code).choices.length,D.projection(d,{playerQuests:[{id:questId+'x',status:'done'}]},'npc-example',{},code).choices.length];},[questId,code]);assert.deepEqual(exact,[1,0]);assert.deepEqual(H.issues,[]);console.log('PASS GM conditional editor, min/max reputation, exact quest state, stale parent, fresh root refresh, repeat and two independent players');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
