const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),id='npc-0975caa1b7a8';
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const coverage=await p.evaluate(()=>{
   const ids=Object.keys(MareNpcDialogueDefaults),errors=[];
   for(const id of ids){const n=MareNpcCatalog.get(id),d=MareNpcDialogue.baseline(id);if(!n||d.choices.filter(c=>c.id.startsWith('opt-base-')).length!==2||d.choices.filter(c=>c.id.startsWith('opt-base-')).some(c=>c.delta||c.quest)||d.choices.some(c=>!c.id.startsWith('opt-base-')&&!c.id.startsWith('opt-story-'))||d.rev!==0)errors.push(id);}
   const groups=['Роща Кин','Чёрный Брод','Данстар','Таверна Ночные Ворота','Ферма Лорея','Лесопилка Анги'].map(settlement=>{const roster=MareNpcCatalog.list.filter(n=>n.locations.some(l=>l.settlement===settlement));return{count:roster.length,missing:roster.filter(n=>!ids.includes(n.id)).map(n=>n.id)};});
   return {total:ids.length,groups,errors,source:MareNpcRoster.length,actors:MareNpcCatalog.list.length,landmarks:MareNpcCatalog.landmarks.map(n=>n.id),shipActor:MareNpcCatalog.get('npc-3167dd76c3c8'),shipDialogue:MareNpcDialogue.baseline('npc-3167dd76c3c8')};
  });
  assert.ok(coverage.total>=491);assert.deepEqual(coverage.groups.map(g=>g.count),[7,6,29,2,2,0]);assert.ok(coverage.groups.every(g=>!g.missing.length));assert.deepEqual(coverage.errors,[]);assert.ok(coverage.actors>=539);assert.equal(coverage.source,coverage.actors+1);assert.deepEqual(coverage.landmarks,['npc-3167dd76c3c8']);assert.equal(coverage.shipActor,null);assert.equal(coverage.shipDialogue,null);
  await gm.evaluate(()=>{gmMapPickSettle('Белый берег (Данстар)|Данстар');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Данстар');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='dawnstar';return GmGrid.openCity();});
  const loc=await p.evaluate(id=>{const n=MareNpcCatalog.get(id),g=MareCityMaps.grid(n.sceneId),G=GridCore;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};},id);
  await gm.evaluate(async ([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.dawnstar.positions.p1':loc}),[code,loc]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');
  await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-talk:enabled').click();
  await f.locator('[data-choice]').first().waitFor();assert.match(await f.locator('#scene-npc-greeting').textContent(),/Пик ветров/);
  const old=JSON.stringify(H.store['characters/p1'].doc);
  await f.locator('[data-choice]').first().click();await f.locator('#scene-npc-reply').filter({hasText:'еда и напитки'}).waitFor();
  await f.locator('[data-choice]').nth(1).click();await f.locator('[data-choice]').filter({hasText:'Когда в Пике ветров оживлённее всего?'}).click();await f.locator('#scene-npc-reply').filter({hasText:'После смен в шахтах и прихода судов'}).waitFor();
  assert.equal(JSON.stringify(H.store['characters/p1'].doc),old);
  const harbor=await p.evaluate(()=>{const s=MareCityMaps.get('dawnstar-city'),g=MareCityMaps.grid(s.id),p=s.points.find(x=>x.id==='harbor');return {sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x:p.x,y:p.y,rev:2,water:Array.from({length:6},(_,i)=>s.rows[i+7].slice(14,18)).every(row=>row==='WWWW'),pass:GridCore.passable(g,15,9)};});
  assert.equal(harbor.water,true);assert.equal(harbor.pass,false);
  const {water,pass,...pos}=harbor;
  await gm.evaluate(([code,pos])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.dawnstar.positions.p1':pos}),[code,pos]);
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===2);await f.locator('#scene-title').filter({hasText:'Данстар'}).waitFor();
  await f.locator('image[data-art-loaded=true]').waitFor();await f.locator('#scene-fit').click();assert.equal(await f.locator('[data-npc-id="npc-3167dd76c3c8"]').count(),0);
  await p.screenshot({path:path.join(__dirname,'out','dawnstar65-harbor.png')});assert.deepEqual(H.issues,[]);
  console.log('PASS 46 more unique NPC dialogues, 491 baseline, no automatic gold/quest/XP/rep, real Dawnstar conversation and non-interactive ship, unchanged water collision');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
