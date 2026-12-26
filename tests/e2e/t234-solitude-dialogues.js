const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),id='npc-77797afa0779';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const coverage=await p.evaluate(()=>{const ids=Object.keys(MareNpcDialogueDefaults),errors=[];for(const id of ids){const n=MareNpcCatalog.get(id),d=MareNpcDialogue.baseline(id);if(!n||d.choices.filter(c=>c.id.startsWith('opt-base-')).length!==2||d.choices.filter(c=>c.id.startsWith('opt-base-')).some(c=>c.delta||c.quest)||d.choices.some(c=>!c.id.startsWith('opt-base-')&&!c.id.startsWith('opt-story-'))||d.rev!==0)errors.push(id);}const roster=MareNpcCatalog.list.filter(n=>n.locations.some(l=>l.hold==='Солитьюд (Хаафингар)'&&l.settlement==='Солитьюд'));return {ids:roster.filter(n=>ids.includes(n.id)).length,missing:roster.filter(n=>!ids.includes(n.id)).map(n=>n.id),errors};});
  assert.ok(coverage.ids>=76); // Includes the subsequently added canonical carriage driver Thaer.
  assert.deepEqual(coverage.missing,[]);assert.deepEqual(coverage.errors,[]);
  await gm.evaluate(()=>{gmMapPickSettle('Солитьюд (Хаафингар)|Солитьюд');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Солитьюд');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return {sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.solitude.positions.p1':loc}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();
  await f.locator('[data-choice]').first().waitFor();assert.match(await f.locator('#scene-npc-greeting').textContent(),/у стойки/);
  const old=JSON.stringify(H.store['characters/p1'].doc);
  await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').filter({hasText:'десять золотых'}).waitFor();
  await f.locator('[data-choice]').nth(1).click();await f.locator('[data-choice]').filter({hasText:'Дети помогают тебе в делах?'}).click();await f.locator('#scene-npc-reply').filter({hasText:'Сорекс уже многое делает'}).waitFor();
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);
  assert.deepEqual(H.issues,[]);
  console.log('PASS complete Solitude source-group original defaults all match canonical roster, two neutral roots and personal follow-up, real dialogue no gold/XP/quest/reputation changes');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
