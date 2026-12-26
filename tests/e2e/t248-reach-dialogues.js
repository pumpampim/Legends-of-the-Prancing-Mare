const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),id='npc-858c53a66683';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const coverage=await p.evaluate(()=>{
   const ids=Object.keys(MareNpcDialogueDefaults),errors=[];
   for(const id of ids){const n=MareNpcCatalog.get(id),d=MareNpcDialogue.baseline(id);if(!n||d.choices.filter(c=>c.id.startsWith('opt-base-')).length!==2||d.choices.filter(c=>c.id.startsWith('opt-base-')).some(c=>c.delta||c.quest)||d.choices.some(c=>!c.id.startsWith('opt-base-')&&!c.id.startsWith('opt-story-'))||d.rev!==0)errors.push(id);}
   const roster=MareNpcCatalog.list.filter(n=>n.locations.some(l=>l.hold==='Маркарт (Предел)'&&['Маркарт','Картвастен','Шахта Левая Рука','Мор Казгур','Старый Хролдан'].includes(l.settlement)));
   return {total:ids.length,ids:roster.filter(n=>ids.includes(n.id)).length,missing:roster.filter(n=>!ids.includes(n.id)).map(n=>n.id),errors,dog:MareNpcDialogue.baseline('npc-df75d5ab456d'),ghost:MareNpcCatalog.get('npc-1ffece3d26d4').sceneId};
  });
  assert.ok(coverage.total>=365);assert.equal(coverage.ids,92);assert.deepEqual(coverage.missing,[]);assert.deepEqual(coverage.errors,[]);
  assert.match(coverage.dog.greeting,/Тором поднимает голову/);assert.equal(coverage.ghost,'old-hroldan-inn','ghost has canonical room');
  await gm.evaluate(()=>{gmMapPickSettle('Маркарт (Предел)|Маркарт');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Маркарт');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='markarth';return GmGrid.openCity();});
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.markarth.positions.p1':loc}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();
  await f.locator('[data-choice]').first().waitFor();assert.match(await f.locator('#scene-npc-greeting').textContent(),/Серебряную Кровь/);
  const old=JSON.stringify(H.store['characters/p1'].doc);
  await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').filter({hasText:'держим таверну'}).waitFor();
  await f.locator('[data-choice]').nth(1).click();await f.locator('[data-choice]').filter({hasText:'Зачем нужен очаг в каменной таверне?'}).click();await f.locator('#scene-npc-reply').filter({hasText:'Камень долго сохраняет холод'}).waitFor();
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);
  assert.deepEqual(H.issues,[]);
  console.log('PASS 92 Reach NPC dialogues, neutral interaction with Klepp follow-up, source ghost placed');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
