const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const read=()=>H.store['sessions/'+code].doc,npcId='npc-4bfef109ad68',dialogPath='sessions/'+code+'/npcDialogues/'+npcId,sheet=()=>H.store['characters/p1'].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.waitForFunction(id=>[...document.getElementById('gg-npc-select').options].some(o=>o.value===id),npcId);
  await gm.evaluate(npcId=>{document.getElementById('gg-npc-select').value=npcId;document.getElementById('gg-npc-select').dispatchEvent(new Event('change'));document.getElementById('gg-dialogue-load').click();},npcId);
  await gm.waitForFunction(()=>!document.getElementById('gg-dialogue-form').hidden);
  await gm.evaluate(()=>{
   document.getElementById('gg-dialogue-greeting').value='Тестовое приветствие мастера.';
   for(const b of document.querySelectorAll('#gg-dialogue-choices fieldset>button'))b.click();
   for(const [i,choice] of [{label:'Здравствуйте',reply:'Добрый день',delta:0},{label:'Я согласен помочь',reply:'Благодарю за решение',delta:1,title:'Проверочное поручение',desc:'Описание мастера',requirement:'Принести ингредиент',reward:'По решению мастера'}].entries()){
    document.getElementById('gg-dialogue-add').click();const row=document.getElementById('gg-dialogue-choices').children[i];for(const [k,v] of Object.entries(choice))row.querySelector('[data-field="'+k+'"]').value=v;
   }
   document.getElementById('gg-dialogue-save').click();
  });
  await S.until('published',()=>H.store[dialogPath]?.doc?.rev===1);
  const doc=H.store[dialogPath].doc;assert.equal(doc.choices.length,2);
  const loc=await p1.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore,all=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y))all.push({x,y});return {near:all.find(p=>G.feet(p,n)===5&&G.losFigures(g,p,n)),far:all.find(p=>G.feet(p,n)>10),sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId)};},npcId);
  const position=(uid,p,rev)=>gm.evaluate(async ([code,uid,p,loc,rev])=>{await firebase.firestore().doc('sessions/'+code).update({['cityScenes.whiterun.positions.'+uid]:{...p,sceneId:loc.sceneId,mapVersion:loc.mapVersion,rev}});},[code,uid,p,loc,rev]);
  await position('p1',loc.near,1);await position('p2',loc.far,1);
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');
  for(const [p,f] of [[p1,f1],[p2,f2]]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();await f.locator('[data-npc-id="'+npcId+'"]').waitFor();await f.locator('[data-npc-id="'+npcId+'"]').evaluate(el=>el.click());}
  await f1.locator('#scene-npc-talk:enabled').waitFor();
  assert.equal(await f2.locator('#scene-npc-talk').isDisabled(),true);
  await f1.locator('#scene-npc-talk').click();await f1.locator('[data-choice]').first().waitFor();
  assert.match(await f1.locator('#scene-npc-greeting').textContent(),/Тестовое приветствие/);
  await p1.screenshot({path:path.join(__dirname,'out','npc39-dialogue.png')});
  const rep=()=>sheet().reputationByRegion?.Вайтран||0,old=rep(),gold=sheet().gold;
  await f1.locator('[data-choice="'+doc.choices[0].id+'"]').click();await f1.locator('#scene-npc-reply').filter({hasText:'Добрый день'}).waitFor();assert.equal(rep(),old);
  await f1.locator('[data-choice="'+doc.choices[1].id+'"]').click();
  await S.until('quest and rep',()=>sheet().playerQuests?.some(q=>q.title==='Проверочное поручение')&&rep()===old+1);
  const receipt=sheet().npcDialogueReceipts[0];assert.ok(receipt.includes(doc.choices[1].id));assert.equal(sheet().gold,gold);
  await f1.locator('[data-choice="'+doc.choices[1].id+'"]').click();
  await f1.locator('#scene-npc-reply').filter({hasText:'Решение уже учтено'}).waitFor();
  assert.equal(rep(),old+1);assert.equal(sheet().playerQuests.filter(q=>q.title==='Проверочное поручение').length,1);assert.equal(H.store['characters/p2'].doc.playerQuests?.length||0,0);
  // Change revision of published dialogue, then reject stale selection.
  await gm.evaluate(()=>{document.getElementById('gg-dialogue-greeting').value='Новое приветствие';document.getElementById('gg-dialogue-save').click();});
  await S.until('new rev',()=>H.store[dialogPath]?.doc?.rev===2);
  await f1.locator('[data-choice="'+doc.choices[1].id+'"]').click();await f1.locator('#scene-npc-reply').filter({hasText:'Мастер изменил разговор'}).waitFor();
  assert.equal(rep(),old+1);assert.equal(sheet().gold,gold);assert.deepEqual(H.issues,[]);
  console.log('PASS GM authored public dialogue, near/far, greeting no reputation, meaningful choice once with quest, no automatic reward, stale revision rejected');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
