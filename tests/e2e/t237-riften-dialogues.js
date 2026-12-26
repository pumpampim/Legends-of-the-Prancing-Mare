const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),id='npc-93f5ad343fe1';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const coverage=await p.evaluate(()=>{const ids=Object.keys(MareNpcDialogueDefaults),errors=[];for(const id of ids){const n=MareNpcCatalog.get(id),d=MareNpcDialogue.baseline(id);if(!n||d.choices.filter(c=>c.id.startsWith('opt-base-')).length!==2||d.choices.filter(c=>c.id.startsWith('opt-base-')).some(c=>c.delta||c.quest)||d.choices.some(c=>!c.id.startsWith('opt-base-')&&!c.id.startsWith('opt-story-'))||d.rev!==0)errors.push(id);}const roster=MareNpcCatalog.list.filter(n=>n.locations.some(l=>l.hold==='Рифт'&&l.settlement==='Рифтен'));return {ids:roster.filter(n=>ids.includes(n.id)).length,missing:roster.filter(n=>!ids.includes(n.id)).map(n=>n.id),errors};});
  assert.equal(coverage.ids,72);assert.deepEqual(coverage.missing,[]);assert.deepEqual(coverage.errors,[]);
  await gm.evaluate(()=>{gmMapPickSettle('Рифт|Рифтен');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Рифтен');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='riften';return GmGrid.openCity();});
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return {sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.riften.positions.p1':loc}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();
  await f.locator('[data-choice]').first().waitFor();assert.match(await f.locator('#scene-npc-greeting').textContent(),/Пчеле и Жале/);
  const old=JSON.stringify(H.store['characters/p1'].doc);
  await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').filter({hasText:'Посмотри'}).waitFor();
  await f.locator('[data-choice]').nth(1).click();await f.locator('[data-choice]').filter({hasText:'Когда в таверне больше всего гостей?'}).click();await f.locator('#scene-npc-reply').filter({hasText:'К вечеру после рынка и работы'}).waitFor();
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);
  assert.deepEqual(H.issues,[]);
  console.log('PASS 72 Riften original defaults all match canonical roster, two neutral choices and Kirava follow-up, real default dialogue no gold/XP/quest/reputation changes');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
