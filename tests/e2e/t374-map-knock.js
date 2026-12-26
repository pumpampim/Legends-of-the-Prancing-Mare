const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],code,H}=await S.setupSession({players:[{uid:'p1',name:'Маг',race:'nord',sign:'mage'},{uid:'p2',name:'Спутник',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,mp=u=>Number(sheet(u).vitals[1]);
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();document.getElementById('manual-mp-lock').checked=true;document.getElementById('max-mp').value=500;document.getElementById('cur-mp').value=500;updateAll();saveLocalStorage(true);window.stForceSave();});
  const spell=(rank)=>({id:'knock-card-'+rank,school:'alter',name:'Стук '+rank,baseCost:[0,90,90,110,130][rank],desc:'',favorite:false});
  await p.evaluate(s=>{addCustomSpell('alter',s);saveSpellsAndRefresh();updateAll();saveLocalStorage(true);window.stForceSave();},spell(1));
  await S.until('spell saved',()=>sheet('p1').customSpells?.some(s=>s.name==='Стук 1')&&mp('p1')===500);
  const template=await gm.evaluate(()=>MareDungeonMaps.list.find(x=>x.name==='Ветреный пик'));
  const dg={presetId:template.id.slice('dungeon-'.length),name:template.name,openedAt:45555,lootTaken:[],items:[{id:'expert',label:'Сундук (Эксперт)',gold:18,items:[]},{id:'novice',label:'Ящик (Новичок)',gold:1,items:[]}]};
  await gm.evaluate(([code,dg])=>firebase.firestore().doc('sessions/'+code).update({currentDungeon:dg}),[code,dg]);await gm.evaluate(id=>{document.getElementById('gg-scene-template').value=id;return GmGrid.enableScene();},template.id);
  await S.until('containers',()=>party().grid?.mapContainers?.positions.length===2);
  const pos=async id=>{const spot=party().grid.mapContainers.positions.find(x=>x.id===id);const slots=await gm.evaluate(([g,s])=>{const out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(GridCore.passable(g,x,y)&&GridCore.feet({x,y},s)<=5&&GridCore.losFigures(g,{x,y},s))out.push({x,y});return out;},[party().grid,spot]);assert(slots.length);await gm.evaluate(q=>GmGrid._place('p_p1',q.x,q.y),slots[0]);await p.waitForFunction(id=>CloudSync.sceneSnapshot()?.containers.some(c=>c.id===id&&c.inRange&&c.locked),id);};
  await pos('expert');
  const f=p.frameLocator('#scene-frame');await p.locator('#scene-entry').click();await f.locator('[data-knock-container=expert]').waitFor();
  const first=await p.evaluate(()=>MareMapLockUi.knockQuote());assert.equal(first.rank,1);
  await p.evaluate(()=>{const orig=CloudSync.castMapKnock.bind(CloudSync);CloudSync.castMapKnock=c=>{window.knockRequest=c;return orig(c);};});
  const before=mp('p1');
  await f.locator('[data-knock-container=expert]').click();await S.until('weak rank spent',()=>party().currentDungeon.lockAttempts?.length===1);const r=party().currentDungeon.lockAttempts[0];assert.equal(r.success,false);assert.equal(r.cost,first.cost);assert.equal(mp('p1'),before-first.cost);assert.equal(party().currentDungeon.unlocked?.includes('expert')||false,false);
  if(first.freeReason==='mage')assert.equal(sheet('p1').mageSignFreeUsed,true);
  await f.locator('#scene-message').filter({hasText:'слишком слабое'}).waitFor();
  const retry=await p.evaluate(()=>CloudSync.castMapKnock(window.knockRequest));assert.deepEqual(retry,r);assert.equal(mp('p1'),before-first.cost);
  await p.waitForFunction(()=>Number(document.getElementById('cur-mp').value)===500-MareMapLockUi.knockQuote().cost||MareMapLockUi.knockQuote().cost>0);
  await p.evaluate(s=>{addCustomSpell('alter',s);saveSpellsAndRefresh();updateAll();saveLocalStorage(true);window.stForceSave();},spell(4));
  await S.until('expert spell saved',()=>sheet('p1').customSpells?.some(s=>s.name==='Стук 4'));await f.locator('[data-knock-container=expert]').filter({hasText:'Стук 4'}).waitFor();
  const second=await p.evaluate(()=>MareMapLockUi.knockQuote());assert.equal(second.rank,4);const pre=mp('p1');
  const bad=await p.evaluate(()=>({...window.knockRequest,attemptId:'knock-wrong-target-1234567',containerId:'bogus'}));await assert.rejects(p.evaluate(c=>CloudSync.castMapKnock(c),bad),/Замок/);assert.equal(mp('p1'),pre);
  await f.locator('[data-knock-container=expert]').click();await S.until('expert open',()=>party().currentDungeon.unlocked?.includes('expert'));assert.equal(mp('p1'),pre-second.cost);assert.equal(party().currentDungeon.lockAttempts.length,2);
  await f.locator('[data-loot-container=expert][data-locked=false]').waitFor();await p.reload();await p.waitForFunction(m=>Number(document.getElementById('cur-mp').value)===m&&CloudSync.sceneSnapshot()?.containers.some(c=>c.id==='expert'&&!c.locked),pre-second.cost);
  assert.deepEqual(H.issues,[]);console.log('PASS real map Knock uses known spell and actual price, free cast consumed, weak rank paid, invalid target free, receipt retry once, shared unlock persists');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
