const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),id='npc-56c03d88b7b9';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const coverage=await p.evaluate(()=>{
   const ids=Object.keys(MareNpcDialogueDefaults),errors=[];
   for(const id of ids){const n=MareNpcCatalog.get(id),d=MareNpcDialogue.baseline(id);if(!n||d.choices.filter(c=>c.id.startsWith('opt-base-')).length!==2||d.choices.filter(c=>c.id.startsWith('opt-base-')).some(c=>c.delta||c.quest)||d.choices.some(c=>!c.id.startsWith('opt-base-')&&!c.id.startsWith('opt-story-'))||d.rev!==0)errors.push(id);}
   const groups=['Ривервуд','Рорикстед','Винтерхолд'].map(settlement=>{const roster=MareNpcCatalog.list.filter(n=>n.locations.some(l=>l.settlement===settlement));return{count:roster.length,missing:roster.filter(n=>!ids.includes(n.id)).map(n=>n.id)};});
   return {total:ids.length,groups,errors};
  });
  assert.ok(coverage.total>=400);assert.deepEqual(coverage.groups.map(g=>g.count),[13,9,13]);assert.ok(coverage.groups.every(g=>!g.missing.length));assert.deepEqual(coverage.errors,[]);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Ривервуд');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Ривервуд');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='riverwood';return GmGrid.openCity();});
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.riverwood.positions.p1':loc}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();
  await f.locator('[data-choice]').first().waitFor();assert.match(await f.locator('#scene-npc-greeting').textContent(),/Спящий великан/);
  const old=JSON.stringify(H.store['characters/p1'].doc);
  await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').filter({hasText:'Еду и напитки'}).waitFor();
  await f.locator('[data-choice]').nth(1).click();await f.locator('[data-choice]').filter({hasText:'Ты хозяин Спящего великана?'}).click();await f.locator('#scene-npc-reply').filter({hasText:'Хозяйка Дельфина'}).waitFor();
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);assert.deepEqual(H.issues,[]);
  console.log('PASS 35 more unique NPC dialogues, 400 baseline, no automatic gold/quest/XP/rep, real Riverwood conversation');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
