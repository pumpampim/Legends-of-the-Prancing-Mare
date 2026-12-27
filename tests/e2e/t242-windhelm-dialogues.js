const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),id='npc-18392f5c8549';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const coverage=await p.evaluate(()=>{const ids=Object.keys(MareNpcDialogueDefaults),errors=[];for(const id of ids){const n=MareNpcCatalog.get(id),d=MareNpcDialogue.baseline(id);if(!n||d.choices.filter(c=>c.id.startsWith('opt-base-')).length!==2||d.choices.filter(c=>c.id.startsWith('opt-base-')).some(c=>c.delta||c.quest)||d.choices.some(c=>!c.id.startsWith('opt-base-')&&!c.id.startsWith('opt-story-'))||d.rev!==0)errors.push(id);}const roster=MareNpcCatalog.list.filter(n=>n.locations.some(l=>l.hold==='Истмарк (Виндхельм)'&&['Виндхельм','Порт Виндхельма','Пригород Виндхельма'].includes(l.settlement)));return {ids:roster.filter(n=>ids.includes(n.id)).length,missing:roster.filter(n=>!ids.includes(n.id)).map(n=>n.id),errors};});
  assert.equal(coverage.ids,58);assert.deepEqual(coverage.missing,[]);assert.deepEqual(coverage.errors,[]);
  await gm.evaluate(()=>{gmMapPickSettle('Истмарк (Виндхельм)|Виндхельм');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Виндхельм');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='windhelm';return GmGrid.openCity();});
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return {sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.windhelm.positions.p1':loc}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();
  await f.locator('[data-choice]').first().waitFor();assert.match(await f.locator('#scene-npc-greeting').textContent(),/Очаг и свечу/);
  const old=JSON.stringify(H.store['characters/p1'].doc);
  await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').filter({hasText:'Десять золотых'}).waitFor();
  await f.locator('[data-choice]').nth(1).click();await f.locator('[data-choice]').filter({hasText:'Почему в таверне так тепло?'}).click();await f.locator('#scene-npc-reply').filter({hasText:'Без постоянного очага зимой'}).waitFor();
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);
  // The source roster includes a farm dog, not a human-shaped placeholder.
  const dog='npc-7a0178920351',dogLoc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId);for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(GridCore.passable(g,x,y)&&GridCore.feet({x,y},n)===5&&GridCore.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:2};},dog);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.windhelm.positions.p1':loc}),[code,dogLoc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);
  await f.locator('[data-npc-id="'+dog+'"] .npc-animal img').waitFor();
  await f.locator('[data-npc-id="'+dog+'"]').evaluate(el=>el.click());
  assert.equal(await f.locator('#scene-npc-portrait img').getAttribute('src'),'img/npcs/'+dog+'.webp');await f.locator('#scene-npc-portrait img').evaluate(i=>i.decode());
  await f.locator('#scene-npc-talk:enabled').click();await f.locator('#scene-npc-greeting').filter({hasText:'Собака Исграмор'}).waitFor();
  assert.equal(await f.locator('[data-choice]').count(),2);
  assert.deepEqual(H.issues,[]);
  console.log('PASS 58 Windhelm city, port and suburb original defaults all match canonical roster, two neutral choices, real default dialogue no gold/XP/quest/reputation changes');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
